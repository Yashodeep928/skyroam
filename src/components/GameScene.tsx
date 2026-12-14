import { drawOverlay } from '../mapOverlay'
import { surroundings } from '../registry'
import { Ambience } from '../Audio'
import { Character } from '../Character'
import { Environment, defaults } from '../Environment'
import { Chunks } from '../Chunks'
import { features, dispose } from '../world'
import { CameraRig } from '../Camera'
import { Player, bindInput } from '../Player'
import Options from './Settings'
import { contains, projection, type Region } from '../geo'
import { modes } from '../Camera'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export default function GameScene({
  selector,
  world,
  message,
  searchForm,
  home,
}: {
  selector: ReactNode
  world: Region
  message: string
  searchForm: ReactNode
  home: () => void
}) {
  const [screen, setScreen] = useState<'start' | 'flight' | 'pause'>('start')
  const [hidden, setHidden] = useState(false)
  const mapped = !!world.data.elements.length
  const [settings] = useState(() => ({ ...defaults }))
  const [labels, setLabels] = useState(false)
  const [compare, setCompare] = useState(false)
  const [baseline, setBaseline] = useState(false)
  const baselineRef = useRef(false)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [player] = useState(() => new Player())
  const hud = useRef<HTMLDivElement>(null)
  const preview = useRef(true)
  const start = useRef<() => void>(() => {})
  function pause() {
    player.active = false
    player.keys.clear()
    if (document.pointerLockElement) document.exitPointerLock()
    setScreen('pause')
  }
  function reset() {
    Object.assign(player, new Player())
    preview.current = true
    player.position.set(0, 55, 0)
    player.position.y +=
      world.floor?.(player.position.x, player.position.z) ?? 0
  }
  const containerRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<OrbitControls | null>(null)

  function toggleBaseline(value = !baselineRef.current) {
    baselineRef.current = value
    setBaseline(value)
  }

  function resetCamera() {
    const controls = controlsRef.current
    if (!controls) return

    // Consume any remaining drag momentum before restoring the saved view.
    controls.enableDamping = false
    controls.update()
    controls.reset()
    controls.enableDamping = true
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // The scene holds the world. One unit represents approximately one meter.
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x9bd8ff)

    // Vertical field of view, initial aspect ratio, near and far clipping distances.
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000)
    camera.position.set(7, 6, 13)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    container.appendChild(renderer.domElement)

    function resize() {
      const width = window.innerWidth
      const height = window.innerHeight
      // Cap the drawing resolution to limit GPU work on high-density screens.
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, settings.quality),
      )
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }

    resize()
    window.addEventListener('resize', resize)

    const floor = world.floor ?? (() => 0)
    const character = new Character()
    scene.add(character.model)

    const controls = new OrbitControls(camera, renderer.domElement)
    controlsRef.current = controls
    controls.target.set(0, floor(0, 0) + 28, 0)
    controls.enableDamping = true
    controls.dampingFactor = 0.09
    controls.rotateSpeed = 0.7
    controls.zoomSpeed = 1.1
    controls.panSpeed = 0.8
    controls.minDistance = 3
    controls.maxDistance = 120
    // Pan parallel to the ground and limit the orbit to the upper hemisphere.
    controls.screenSpacePanning = false
    controls.minPolarAngle = 0.05
    controls.maxPolarAngle = Math.PI / 2
    controls.update()
    controls.saveState()

    const items = features(world)
    const chunks = new Chunks(items)
    const city = chunks.root
    scene.add(city)
    const environment = new Environment(scene)
    // Draw directly to the canvas without re-rendering the React component.
    const rig = new CameraRig()
    Object.assign(player, new Player())
    player.position.set(0, 55, 0)
    player.position.y += floor(player.position.x, player.position.z)
    const project = projection(world.place)
    const input = new AbortController()
    bindInput(renderer.domElement, player, input.signal)
    let audio: Ambience | undefined
    const enableAudio = () => {
      if (!window.AudioContext) return
      audio ??= new Ambience()
      void audio.context.resume()
    }
    renderer.domElement.addEventListener('click', enableAudio, {
      signal: input.signal,
    })
    const opts = { signal: input.signal }
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden && player.active) pause()
      },
      opts,
    )
    start.current = () => {
      preview.current = false
      player.active = true
      setScreen('flight')
      enableAudio()
      if (player.mode !== 3)
        renderer.domElement.requestPointerLock()?.catch(() => {})
    }
    window.addEventListener(
      'blur',
      () => {
        if (player.active) pause()
      },
      opts,
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (player.active && player.mode !== 3 && !document.pointerLockElement)
          pause()
      },
      opts,
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (!player.active || e.repeat) return
        if (e.code === 'Escape' || e.code === 'KeyP') pause()
        if (e.code === 'KeyU') setHidden((v) => !v)
        if (e.code === 'KeyL') setLabels((v) => !v)
        if (e.code === 'KeyM') setCompare((v) => !v)
        if (e.code === 'KeyB') toggleBaseline()
        if (e.code === 'KeyV' && player.mode === 0)
          renderer.domElement.requestPointerLock()?.catch(() => {})
      },
      opts,
    )
    let lastOverlay = 0
    let lastHud = 0
    let lastLocal = -Infinity
    let nearby = surroundings(items, 0, 0)
    let last = performance.now()
    let frameId: number
    function render() {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last) / 1000)
      if (player.active) {
        // Small substeps keep clearance stable on slower devices.
        let remaining = dt
        while (remaining > 0) {
          const step = Math.min(1 / 60, remaining)
          player.update(step, floor(player.position.x, player.position.z))
          remaining -= step
        }
      }
      player.position.y = Math.max(
        player.position.y,
        floor(player.position.x, player.position.z) + 1.2,
      )
      last = now
      chunks.update(
        player.position,
        player.velocity,
        settings.range,
        floor,
        items,
        settings.sceneryQuality === 'High'
          ? 2
          : settings.sceneryQuality === 'Medium'
            ? 1
            : 0,
      )
      chunks.setBaseline(baselineRef.current)
      character.update(
        player,
        dt,
        player.position.y - floor(player.position.x, player.position.z),
      )
      if (player.active)
        rig.update(
          player,
          dt,
          character.model,
          controls,
          chunks.obstacles,
          floor,
        )
      else controls.enabled = false
      if (!player.active && preview.current) {
        rig.last = -1
        const y = floor(0, 0)
        const clearance = Math.max(y + 105, floor(65, 125) + 40)
        camera.position.set(65, clearance, 125)
        camera.lookAt(0, y + 8, 0)
        character.model.visible = false
      }
      environment.root.position.y = floor(0, 0)
      if (now - lastLocal > 250) {
        nearby = surroundings(items, player.position.x, player.position.z)
        lastLocal = now
      }
      environment.urban = THREE.MathUtils.damp(
        environment.urban,
        nearby.city,
        2,
        dt,
      )
      environment.nature = THREE.MathUtils.damp(
        environment.nature,
        Math.max(nearby.trees, nearby.water),
        2,
        dt,
      )
      environment.update(
        dt,
        player.position.clone().sub(environment.root.position),
        settings,
        scene,
        city,
      )
      chunks.materials.update(environment.night, environment.rain)
      const { x, y, z } = player.position
      const agl = y - floor(x, z)
      if (audio && player.active)
        audio.update(player, agl, nearby, environment, settings)
      else if (audio?.context.state === 'running') void audio.context.suspend()
      if (hud.current && now - lastHud > 150) {
        lastHud = now
        const point = project.geo(x, z)
        const heading = Math.round(player.heading) % 360
        const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
          Math.round(heading / 45) % 8
        ]
        const clock = Math.floor(settings.time * 60)
        const format = (n: number) => String(n).padStart(2, '0')
        const coverage = !contains(world.bounds, point)
        hud.current.innerText = [
          world.place.name +
            ' · ' +
            (!mapped
              ? world.source
              : coverage
                ? 'Outside mapped region'
                : nearby.label + ' · ' + world.source),
          point.lat.toFixed(5) +
            '   ' +
            point.lon.toFixed(5) +
            '   ' +
            compass +
            ' ' +
            heading +
            '°',
          Math.round(player.velocity.length() * 3.6) +
            ' km/h   ' +
            agl.toFixed(1) +
            ' m AGL' +
            (mapped && world.floor && !coverage
              ? '   ~' + Math.round(y) + ' m ASL'
              : world.floor
                ? ''
                : '   Flat fallback'),
          format(Math.floor(clock / 60)) +
            ':' +
            format(clock % 60) +
            '   ' +
            settings.weather +
            ' (simulated)   ' +
            modes[player.mode] +
            (player.hover ? ' · Hover' : ''),
          baselineRef.current
            ? 'Map-style baseline · B to show enhanced scenery'
            : 'Enhanced Maharashtra scenery · B for baseline',
          chunks.failed
            ? 'Some geometry unavailable'
            : chunks.queue.length
              ? 'Loading terrain…'
              : player.mode === 3
                ? 'Drag to orbit · Right drag to pan'
                : document.pointerLockElement
                  ? ''
                  : 'Drag to steer · Click for mouse capture',
        ].join('\n')
      }
      renderer.render(scene, camera)
      const layer = overlay.current
      if (layer && now - lastOverlay > 60) {
        lastOverlay = now
        drawOverlay(
          layer,
          items,
          floor,
          camera,
          player.position,
          player.heading,
          layer.dataset.labels === 'true',
          layer.dataset.compare === 'true',
        )
      }
      frameId = requestAnimationFrame(render)
    }
    render()

    // StrictMode also runs this cleanup before mounting the effect again.
    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
      audio?.dispose()
      input.abort()
      controls.dispose()
      controlsRef.current = null
      environment.dispose()
      chunks.dispose()
      dispose(character.model)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [world, settings, player, mapped])

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />
      {screen === 'start' && (
        <section className="absolute inset-0 flex flex-col justify-center-safe overflow-y-auto py-5 bg-linear-to-r from-slate-950/85 via-slate-950/35 to-transparent px-[8vw]">
          <p className="mb-4 text-xs font-semibold tracking-[.28em] uppercase">
            Free flight · Regional preview
          </p>
          <h1 className="text-6xl font-semibold tracking-tighter sm:text-8xl">
            SkyRoam
          </h1>
          {selector}
          <p className="mt-5 text-xl">{world.place.name}</p>
          <p className="mt-1 text-sm">
            {world.source} ·{' '}
            {world.floor ? 'Mapzen elevation' : 'Flat terrain fallback'}
          </p>
          {searchForm}
          <p role="status" className="mt-2 text-sm">
            {message}
          </p>
          {!mapped && (
            <button className="self-start underline" onClick={home}>
              Return to bundled city
            </button>
          )}
          <button
            className="primary mt-6 self-start"
            disabled={message === 'Loading region…'}
            onClick={() => start.current()}
          >
            Start Flying →
          </button>
          <p className="mt-3 text-sm">
            WASD to fly · Mouse to steer · Esc for settings
          </p>
        </section>
      )}
      {screen === 'flight' && !hidden && (
        <div className="pointer-events-none absolute inset-5 text-sm font-medium drop-shadow-[0_1px_3px_black]">
          {(labels || compare) && (
            <canvas
              ref={overlay}
              data-labels={labels}
              data-compare={compare}
              className="absolute inset-0 h-full w-full"
              aria-label="Geographic overlays"
            />
          )}
          <div ref={hud} className="whitespace-pre-line tabular-nums" />
          <button
            className="pointer-events-auto absolute top-0 right-0 rounded-full bg-black/60 px-4 py-2"
            onClick={pause}
          >
            Pause · P
          </button>
          <p className="absolute bottom-2">
            V camera · B baseline · L labels · M source map · U hide
          </p>
        </div>
      )}
      {screen === 'pause' && (
        <aside className="absolute inset-y-0 left-0 w-88 max-w-full space-y-4 overflow-y-auto bg-slate-950/90 p-6 pb-12 text-sm">
          <button className="primary" onClick={() => start.current()}>
            Resume →
          </button>
          <p>
            WASD move · Space rise · Ctrl descend · Shift boost · H hover · V
            camera · U HUD · P pause
          </p>
          <div className="flex flex-wrap gap-4 underline">
            <button onClick={reset}>Reset player</button>
            <button onClick={resetCamera}>Reset orbit</button>
            <button
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              Fullscreen
            </button>
            <button
              onClick={() => {
                reset()
                setScreen('start')
              }}
            >
              Change location
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={labels}
              onChange={(e) => setLabels(e.target.checked)}
            />{' '}
            Geographical labels · L
          </label>
          <label>
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
            />{' '}
            Compare OSM geometry · M
          </label>
          <label>
            <input
              type="checkbox"
              checked={baseline}
              onChange={(e) => toggleBaseline(e.target.checked)}
            />{' '}
            Map-style material/geometry baseline · B
          </label>
          <Options
            p={player}
            s={settings}
            resize={() => window.dispatchEvent(new Event('resize'))}
          />
        </aside>
      )}
    </main>
  )
}
