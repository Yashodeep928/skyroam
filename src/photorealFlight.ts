import * as T from 'three'
import { TilesRenderer } from '3d-tiles-renderer/three'
import {
  GLTFExtensionsPlugin,
} from '3d-tiles-renderer/three/plugins'
import {
  GoogleCloudAuthPlugin,
  ImplicitTilingPlugin,
} from '3d-tiles-renderer/core/plugins'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { projection, type Region } from './geo'
import { Player, bindInput } from './Player'
import { Character } from './Character'
import { Environment, type Settings } from './Environment'
import { Ambience } from './Audio'
import { dispose } from './world'
import type { Photorealistic3DTilesProvider } from './providers'
import type { DiagnosticsReporter } from './diagnostics'

// Google tiles are Earth-centred/Earth-fixed. The renderer group converts them
// to SkyRoam's local east/up/south metre frame around the selected location.
function localFrame(tiles: TilesRenderer, world: Region) {
  const enu = tiles.ellipsoid
    .getEastNorthUpFrame(
      T.MathUtils.degToRad(world.place.lat),
      T.MathUtils.degToRad(world.place.lon),
      0,
      new T.Matrix4(),
    )
    .invert()
  const enuToSkyRoam = new T.Matrix4().set(
    1,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    -1,
    0,
    0,
    0,
    0,
    0,
    1,
  )
  tiles.group.matrix.copy(enuToSkyRoam.multiply(enu))
  tiles.group.matrixAutoUpdate = false
  tiles.group.updateMatrixWorld(true)
}

export function mountPhotorealFlight(
  container: HTMLDivElement,
  world: Region,
  settings: Settings,
  player: Player,
  report: (text: string) => void,
  pause: () => void,
  reportDiagnostics: DiagnosticsReporter,
  provider: Photorealistic3DTilesProvider,
) {
  const canvas = document.createElement('canvas')
  canvas.className = 'h-full w-full'
  container.replaceChildren(canvas)
  const renderer = new T.WebGLRenderer({ canvas, antialias: false })
  renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(55, 1, 0.2, 250000)
  const character = new Character()
  const environment = new Environment(scene)
  const empty = new T.Group()
  scene.add(character.model)

  const tiles = new TilesRenderer()
  tiles.registerPlugin(
    new GoogleCloudAuthPlugin({
      apiToken: provider.apiKey,
      autoRefreshToken: true,
      useRecommendedSettings: true,
    }),
  )
  tiles.registerPlugin(new ImplicitTilingPlugin())
  const draco = new DRACOLoader()
  draco.setDecoderPath('/draco/')
  tiles.registerPlugin(
    new GLTFExtensionsPlugin({ dracoLoader: draco, autoDispose: false }),
  )
  tiles.setCamera(camera)
  tiles.lruCache.maxSize = 180
  tiles.lruCache.maxBytesSize = 384 * 1024 * 1024
  localFrame(tiles, world)
  scene.add(tiles.group)

  const input = new AbortController()
  const opts = { signal: input.signal }
  bindInput(canvas, player, input.signal)
  const origin = projection(world.place)
  const raycaster = new T.Raycaster()
  const down = new T.Vector3(0, -1, 0)
  let position = { lat: world.place.lat, lon: world.place.lon }
  let ground = world.floor?.(0, 0) ?? 0
  let started = false
  let failed = ''
  let audio: Ambience | undefined
  let frame = 0
  let previous = performance.now()
  let lastInfo = -Infinity
  let lastGround = -Infinity

  tiles.addEventListener('load-error', ({ error }) => {
    failed = error.message || '3D tile request failed'
    report('Photorealistic tiles unavailable: ' + failed)
  })

  function reset() {
    Object.assign(player, new Player())
    player.pitch = -0.22
    position = { lat: world.place.lat, lon: world.place.lon }
    ground = world.floor?.(0, 0) ?? 0
    player.position.set(0, ground + 90, 0)
    lastInfo = -Infinity
  }
  reset()

  function stop() {
    player.active = false
    player.keys.clear()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    void audio?.context.suspend()
    pause()
  }
  window.addEventListener('blur', () => player.active && stop(), opts)
  document.addEventListener(
    'pointerlockchange',
    () => player.active && !document.pointerLockElement && stop(),
    opts,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      if (player.active && !event.repeat && (event.code === 'KeyP' || event.code === 'Escape'))
        stop()
      if (event.code === 'KeyV' && player.mode > 1) player.mode = 0
    },
    opts,
  )

  function resize() {
    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    tiles.setResolutionFromRenderer(camera, renderer)
  }
  window.addEventListener('resize', resize, opts)
  resize()

  function sampleSurface(now: number) {
    if (now - lastGround < 220 || !tiles.visibleTiles.size) return
    lastGround = now
    raycaster.set(new T.Vector3(player.position.x, 12000, player.position.z), down)
    raycaster.near = 0
    raycaster.far = 24000
    const hit = raycaster.intersectObject(tiles.group, true)[0]
    if (!hit || !Number.isFinite(hit.point.y)) return
    const next = hit.point.y
    if (Math.abs(next - ground) > 20) player.position.y += next - ground
    ground = next
  }

  function render(now: number) {
    frame = requestAnimationFrame(render)
    const dt = Math.min(0.1, (now - previous) / 1000)
    previous = now
    if (started && player.active) {
      player.update(dt, ground)
      position = origin.geo(player.position.x, player.position.z)
      sampleSurface(now)
    }
    const agl = player.position.y - ground
    const first = player.mode === 1
    character.update(player, dt, agl)
    character.model.visible = !first
    const direction = new T.Vector3(0, 0, -1).applyQuaternion(player.rotation)
    const boom = first ? 0 : 8 + player.velocity.length() * 0.045
    camera.position
      .copy(player.position)
      .add(new T.Vector3(0, first ? 0.62 : 1.45, 0))
      .addScaledVector(direction, -boom)
    camera.lookAt(camera.position.clone().add(direction))
    camera.updateMatrixWorld()
    tiles.update()

    environment.urban = 0.35
    environment.nature = 0.35
    environment.update(dt, player.position, settings, scene, empty)
    audio?.update(
      player,
      agl,
      { label: 'photorealistic mesh', city: 0.35, trees: 0.35, fields: 0.1, water: 0 },
      environment,
      settings,
    )
    renderer.render(scene, camera)

    if (now - lastInfo > 500) {
      lastInfo = now
      reportDiagnostics({
        imageryProvider: 'Google Photorealistic 3D Tiles',
        terrainProvider: 'Google Photorealistic 3D mesh',
        latitude: position.lat,
        longitude: position.lon,
        imageryTiles: tiles.visibleTiles.size,
        terrainTiles: tiles.visibleTiles.size,
        vectorTiles: 0,
        failedRequests: failed ? 1 : 0,
        fallbackActive: false,
        photorealisticAvailable: Boolean(tiles.root && tiles.visibleTiles.size),
        imageryReady: Boolean(tiles.visibleTiles.size),
        terrainReady: Boolean(tiles.visibleTiles.size),
        lastError: failed,
        buildingRenderer: 'Google photorealistic mesh',
        detailedBuildingCount: tiles.visibleTiles.size,
      })
      const credits = tiles
        .getAttributions()
        .filter((item) => item.type === 'string')
        .map((item) => String(item.value))
        .filter(Boolean)
        .join(' · ')
      const credit = container.querySelector<HTMLElement>('[data-photo-credit]')
      if (credit)
        credit.textContent = 'Google Maps' + (credits ? ' · ' + credits : '')
      report(
        [
          `${position.lat.toFixed(5)}   ${position.lon.toFixed(5)}   ${Math.round(player.heading)}°`,
          `${Math.round(player.velocity.length() * 3.6)} km/h   ${agl.toFixed(1)} m clearance`,
          `${first ? 'First person' : 'Follow'} · ${settings.weather} · baked imagery lighting`,
          `Photorealistic 3D Tiles · scanned mesh · ${tiles.visibleTiles.size} visible tiles`,
          failed || (!tiles.root ? 'Loading 3D Tiles…' : ''),
        ].join('\n'),
      )
    }
  }
  const credit = document.createElement('div')
  credit.dataset.photoCredit = ''
  credit.className =
    'pointer-events-none absolute right-2 bottom-1 max-w-[70%] bg-black/70 px-2 py-1 text-right text-[11px] text-white'
  credit.textContent = 'Google Maps · loading data credits…'
  container.append(credit)
  frame = requestAnimationFrame(render)

  return {
    start() {
      started = player.active = true
      previous = performance.now()
      if (window.AudioContext) {
        audio ??= new Ambience()
        void audio.context.resume()
      }
      canvas.requestPointerLock()?.catch(() => {})
    },
    stop,
    reset,
    preview() {
      reset()
      started = false
    },
    resize,
    toggleBuildings() {
      return true
    },
    dispose() {
      cancelAnimationFrame(frame)
      input.abort()
      tiles.dispose()
      draco.dispose()
      renderer.dispose()
      audio?.dispose()
      environment.dispose()
      dispose(character.model)
      container.replaceChildren()
    },
  }
}
