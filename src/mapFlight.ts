import {
  Map as LibreMap,
  LngLat,
  MercatorCoordinate,
  type CustomLayerInterface,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as T from 'three'
import { advance, cameraAngles } from './flightGeo'
import { flightStyle } from './mapStyle'
import { maqbara } from './maqbara'
import { Player, bindInput } from './Player'
import { Character } from './Character'
import { Ambience } from './Audio'
import { Environment, type Settings } from './Environment'
import { projection, type Region } from './geo'
import { building, dispose, features, generate } from './world'
import { surroundings } from './registry'
import type { GeographicalRenderingProvider } from './providers'
import type { DiagnosticsReporter, FlightDiagnostics } from './diagnostics'
import { SceneryMaterialLibrary } from './sceneryMaterials'

export function mountFlight(
  container: HTMLDivElement,
  world: Region,
  settings: Settings,
  player: Player,
  report: (text: string) => void,
  pause: () => void,
  reportDiagnostics: DiagnosticsReporter,
  provider: GeographicalRenderingProvider,
) {
  const map = new LibreMap({
    container,
    style: flightStyle(provider),
    center: [world.place.lon, world.place.lat],
    zoom: 15.5,
    pitch: 46,
    maxPitch: 80,
    maxZoom: 22,
    centerClampedToGround: true,
    interactive: false,
    canvasContextAttributes: { antialias: false },
    pixelRatio: Math.min(devicePixelRatio, settings.quality),
    maxTileCacheSize: 100,
    attributionControl: { compact: false },
  })
  map.setVerticalFieldOfView(55)
  map.getCanvas().style.transition = 'filter .5s'
  const canvas = map.getCanvas()
  const input = new AbortController()
  const opts = { signal: input.signal }
  bindInput(canvas, player, input.signal)
  const scene = new T.Scene(),
    camera = new T.Camera(),
    character = new Character()
  const env = new Environment(scene)
  scene.background = null
  scene.add(character.model)
  const landmarks = [maqbara].map((site) => ({
    site,
    center: MercatorCoordinate.fromLngLat([site.lon, site.lat]),
    model: undefined as T.Group | undefined,
    elevation: 0,
  }))
  const empty = new T.Group()
  const items = features(world)
  const buildingItems = items.filter((item) => building(item.t))
  const buildingMaterials = new SceneryMaterialLibrary()
  let detailedBuildings: T.Group | undefined
  let detailedReplacementActive = false
  let improvedBuildings = true
  let previousSky = ''
  const origin = projection(world.place)
  let near = surroundings(items, 0, 0)
  let audio: Ambience | undefined, renderer: T.WebGLRenderer | undefined
  let position = { lat: world.place.lat, lon: world.place.lon }
  let ground = world.floor?.(0, 0) ?? 0
  let elevationReady = false,
    started = false,
    firstFrame = true,
    vectorTiles = 0,
    imageryTiles = 0,
    terrainTiles = 0,
    failedRequests = 0,
    lastError = ''
  let last = performance.now(),
    lastInfo = -Infinity,
    lastColor = -Infinity
  let bearing = 0,
    pitch = 66
  function reset() {
    Object.assign(player, new Player())
    player.pitch = -0.32
    position = { lat: world.place.lat, lon: world.place.lon }
    ground = world.floor?.(0, 0) ?? 0
    player.position.set(0, ground + 70, 0)
    firstFrame = true
    elevationReady = false
    lastInfo = -Infinity
  }
  reset()
  const layer: CustomLayerInterface = {
    id: 'skyroam',
    type: 'custom',
    renderingMode: '3d',
    onAdd(_, gl) {
      renderer = new T.WebGLRenderer({
        canvas,
        context: gl as WebGL2RenderingContext,
      })
      renderer.autoClear = false
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFSoftShadowMap
      renderer.outputColorSpace = T.SRGBColorSpace
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.02
    },
    render(_, args) {
      if (!renderer || !started) return
      // Local east, up, south axes in MapLibre's normalized Mercator space.
      // The player stays at local zero to avoid precision loss over long trips.
      const anchor = MercatorCoordinate.fromLngLat(
        [position.lon, position.lat],
        ground,
      )
      const unit = anchor.meterInMercatorCoordinateUnits()
      for (const entry of landmarks) {
        const { site, center } = entry
        const x = (center.x - anchor.x) / unit,
          z = (center.y - anchor.y) / unit
        if (Math.hypot(x, z) > 2500) {
          if (entry.model) entry.model.visible = false
          continue
        }
        if (!entry.model) {
          entry.model = site.build()
          entry.model.rotation.y = site.yaw
          scene.add(entry.model)
        }
        entry.elevation =
          map.queryTerrainElevation([site.lon, site.lat]) || entry.elevation
        entry.model.visible = true
        entry.model.position.set(x, (entry.elevation || ground) - ground, z)
      }
      const model = new T.Matrix4()
        .makeTranslation(anchor.x, anchor.y, anchor.z)
        .scale(new T.Vector3(unit, -unit, unit))
        .multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
      camera.updateMatrixWorld()
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(model)
        .multiply(camera.matrixWorld)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      renderer.resetState()
      renderer.render(scene, camera)
      renderer.resetState()
    },
    onRemove() {
      renderer?.dispose()
      renderer = undefined
    },
  }
  function diagnostics(): FlightDiagnostics {
    const satellite = provider.mode === 'satellite'
    return {
      imageryProvider: satellite ? provider.label : 'None (vector basemap)',
      terrainProvider: 'Mapzen Terrarium / AWS elevation tiles',
      latitude: position.lat,
      longitude: position.lon,
      imageryTiles,
      terrainTiles,
      vectorTiles,
      failedRequests,
      fallbackActive: provider.fallback,
      photorealisticAvailable: false,
      imageryReady: satellite && map.isSourceLoaded('imagery'),
      terrainReady: map.isSourceLoaded('heights') && elevationReady,
      lastError,
      buildingRenderer: detailedReplacementActive
        ? 'Three.js procedural LOD'
        : 'MapLibre OSM placeholders',
      detailedBuildingCount: detailedBuildings ? buildingItems.length : 0,
    }
  }
  map.on('error', (event) => {
    failedRequests++
    lastError = event.error?.message || 'Map tile request failed'
    reportDiagnostics(diagnostics())
    if (!started) report('Geographical tile request failed: ' + lastError)
  })
  map.on('sourcedata', (e) => {
    if (e.sourceId === 'heights' && map.isSourceLoaded('heights'))
      prepareDetailedBuildings()
    if (!e.tile) return
    if (e.sourceId === 'osm') vectorTiles++
    if (e.sourceId === 'imagery') imageryTiles++
    if (e.sourceId === 'heights') {
      terrainTiles++
    }
  })
  map.on('idle', () => reportDiagnostics(diagnostics()))
  function prepareDetailedBuildings() {
    if (detailedBuildings || !map.isSourceLoaded('heights')) return
    try {
      const floorCache = new Map<string, number>()
      const terrainFloor = (x: number, z: number) => {
        const key = `${Math.round(x / 4)},${Math.round(z / 4)}`
        const cached = floorCache.get(key)
        if (cached !== undefined) return cached
        const point = origin.geo(x, z)
        const value =
          map.queryTerrainElevation([point.lon, point.lat]) ??
          world.floor?.(x, z) ??
          0
        floorCache.set(key, value)
        return value
      }
      // First prove the expensive architectural treatment in one bounded,
      // real neighbourhood. Wider rings retain the cheaper city-scale LODs.
      const showcase = buildingItems.filter((item) => item.center.length() <= 240)
      const near = buildingItems.filter(
        (item) => item.center.length() > 240 && item.center.length() <= 520,
      )
      const medium = buildingItems.filter(
        (item) => item.center.length() > 520 && item.center.length() <= 900,
      )
      const far = buildingItems.filter((item) => item.center.length() > 900)
      detailedBuildings = new T.Group()
      detailedBuildings.name = 'sambhajinagar-detailed-buildings'
      detailedBuildings.add(
        generate(showcase, terrainFloor, items, 3, 7, buildingMaterials),
        generate(near, terrainFloor, items, 2, 7, buildingMaterials),
        generate(medium, terrainFloor, items, 1, 7, buildingMaterials),
        generate(far, terrainFloor, items, 0, 7, buildingMaterials),
      )
      detailedBuildings.userData.source = 'OSM footprints'
      detailedBuildings.userData.detailCounts = {
        showcase: showcase.length,
        near: near.length,
        medium: medium.length,
        far: far.length,
      }
      scene.add(detailedBuildings)
      // Hide placeholders only while the custom flight layer is rendering.
      if (started) {
        // The custom layer's Mercator anchor is already placed at `ground`.
        // Building vertices contain absolute DEM elevations, so convert them
        // back to anchor-relative metres instead of adding elevation twice.
        detailedBuildings.position.y = -ground
        setDetailedReplacement(true)
      }
    } catch (error) {
      detailedBuildings = undefined
      map.setLayoutProperty('buildings', 'visibility', 'visible')
      if (map.getLayer('building-roofs'))
        map.setLayoutProperty('building-roofs', 'visibility', 'visible')
      lastError =
        error instanceof Error ? error.message : 'Detailed building generation failed'
    }
  }
  map.on('idle', prepareDetailedBuildings)
  function setBuildingPlaceholders(visible: boolean) {
    map.setLayoutProperty('buildings', 'visibility', visible ? 'visible' : 'none')
    if (map.getLayer('building-roofs'))
      map.setLayoutProperty(
        'building-roofs',
        'visibility',
        visible ? 'visible' : 'none',
      )
  }
  function setDetailedReplacement(active: boolean) {
    if (!detailedBuildings || detailedReplacementActive === active) return
    detailedReplacementActive = active
    detailedBuildings.visible = active
    setBuildingPlaceholders(!active)
  }
  function toggleBuildings() {
    improvedBuildings = !improvedBuildings
    setDetailedReplacement(improvedBuildings)
    reportDiagnostics(diagnostics())
    map.triggerRepaint()
    return improvedBuildings
  }
  map.on('style.load', () => {
    if (!map.getLayer(layer.id)) map.addLayer(layer)
  })
  function stop() {
    player.active = false
    player.keys.clear()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    void audio?.context.suspend()
    pause()
  }
  window.addEventListener(
    'blur',
    () => {
      if (player.active) stop()
    },
    opts,
  )
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (player.active && !document.pointerLockElement) stop()
    },
    opts,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (!player.active || e.repeat) return
      if (e.code === 'Escape' || e.code === 'KeyP') stop()
      if (e.code === 'KeyV' && player.mode > 1) player.mode = 0
      if (e.code === 'KeyB' && detailedBuildings) {
        toggleBuildings()
      }
    },
    opts,
  )

  function update() {
    if (!started) {
      if (!failedRequests)
        report(vectorTiles || imageryTiles ? '' : 'Loading map tiles…')
      return
    }
    if (!player.active) return
    const now = performance.now(),
      dt = Math.min(0.12, (now - last) / 1000)
    last = now
    player.update(dt, ground)
    position = advance(position, player.position.x, player.position.z)
    player.position.x = player.position.z = 0
    const local = origin.local(position)
    const dem = map.queryTerrainElevation([position.lon, position.lat])
    // MapLibre may return zero while its DEM source is still loading.
    if (
      dem !== null &&
      Number.isFinite(dem) &&
      (dem !== 0 ||
        (!world.floor && map.isSourceLoaded('heights')) ||
        (elevationReady &&
          Math.abs(ground) < 10 &&
          map.isSourceLoaded('heights')))
    ) {
      if (!elevationReady || Math.abs(dem - ground) > 20)
        player.position.y += dem - ground
      ground = dem
      elevationReady = true
    }
    if (detailedBuildings) {
      // X/Z follow the moving geographic anchor. Y removes the anchor's
      // absolute elevation because generated building geometry already uses
      // absolute DEM heights.
      detailedBuildings.position.set(-local.x, -ground, -local.z)
      setDetailedReplacement(
        improvedBuildings && Math.hypot(local.x, local.z) <= 1050,
      )
    }
    player.position.y = Math.max(player.position.y, ground + 1.2)
    const agl = player.position.y - ground
    const first = player.mode === 1
    character.update(player, dt, agl)
    character.model.position.y = agl
    character.model.visible = !first
    const weight = firstFrame ? 1 : 1 - Math.exp(-12 * dt)
    const angles = cameraAngles(
      player.heading,
      bearing,
      pitch,
      player.pitch,
      weight,
    )
    bearing = angles.bearing
    pitch = angles.pitch
    firstFrame = false
    const angle = T.MathUtils.degToRad(bearing),
      tilt = T.MathUtils.degToRad(pitch)
    const direction = new T.Vector3(
      Math.sin(angle) * Math.sin(tilt),
      -Math.cos(tilt),
      -Math.cos(angle) * Math.sin(tilt),
    )
    const boom = first ? 0 : 8 + player.velocity.length() * 0.045
    camera.position
      .set(0, agl + (first ? 0.62 : 1.45), 0)
      .addScaledVector(direction, -boom)
    camera.lookAt(camera.position.clone().add(direction))
    const localMap = projection(position)
    const eye = localMap.geo(camera.position.x, camera.position.z)
    const aim = camera.position.clone().addScaledVector(direction, 125)
    const target = localMap.geo(aim.x, aim.z)
    // A short virtual sightline keeps the near clipping plane behind the avatar.
    const options = map.calculateCameraOptionsFromTo(
      new LngLat(eye.lon, eye.lat),
      ground + camera.position.y,
      new LngLat(target.lon, target.lat),
      ground + aim.y,
    )
    if (!map.getLayer('buildings')) {
      map.triggerRepaint()
      return
    }
    if (
      map.getCenter().distanceTo(options.center as LngLat) > 0.005 ||
      Math.abs(map.getPitch() - pitch) > 0.005 ||
      Math.abs(map.getCameraTargetElevation() - (options.elevation ?? 0)) >
        0.005
    )
      map.jumpTo(options)
    else map.triggerRepaint()
    if (now - lastInfo > 500) {
      lastInfo = now
      near = surroundings(items, local.x, local.z)
      const visible = map.getLayer('buildings')
        ? map.queryRenderedFeatures({
            layers: ['buildings', 'water', 'cover', 'districts', 'roads'],
          })
        : []
      let buildings = 0
      for (const feature of visible) {
        if (feature.layer.id === 'buildings') buildings++
        if (feature.layer.id === 'water')
          near.water = Math.max(near.water, 0.35)
        if (feature.properties.class === 'wood')
          near.trees = Math.max(near.trees, 0.35)
        if (feature.properties.class === 'farmland')
          near.fields = Math.max(near.fields, 0.35)
      }
      near.city = Math.max(near.city, Math.min(0.7, buildings / 100))
      reportDiagnostics(diagnostics())
      report(
        [
          position.lat.toFixed(5) +
            '   ' +
            position.lon.toFixed(5) +
            '   ' +
            Math.round(player.heading) +
            '°',
          Math.round(player.velocity.length() * 3.6) +
            ' km/h   ' +
            agl.toFixed(1) +
            ' m AGL   ' +
            (elevationReady
              ? '~' + Math.round(player.position.y) + ' m ASL'
              : world.floor
                ? 'Local DEM'
                : 'Elevation pending'),
          (first ? 'First person' : 'Follow') +
            (player.hover ? ' · Hover' : '') +
            ' · ' +
            settings.weather +
            ' · ' +
            Math.floor(settings.time) +
            ':' +
            String(Math.floor((settings.time % 1) * 60)).padStart(2, '0'),
          provider.label + ' · ' + provider.geometry,
          detailedBuildings
            ? `${buildingItems.length} OSM buildings · ${detailedReplacementActive ? 'improved procedural LOD' : 'original MapLibre placeholders'} · B compare`
            : 'OSM building placeholders · detailed geometry loading',
          failedRequests
            ? `${failedRequests} geographical request(s) failed · no fictional fallback`
            : !(vectorTiles || imageryTiles)
              ? 'Loading map tiles…'
              : !document.pointerLockElement
                ? 'Drag to steer'
                : '',
        ].join('\n'),
      )
    }
    env.urban = near.city
    env.nature = near.trees
    env.update(dt, new T.Vector3(0, agl, 0), settings, scene, empty)
    buildingMaterials.update(env.night, env.rain)
    audio?.update(player, agl, near, env, settings)
    if (now - lastColor > 500 && map.getLayer('buildings')) {
      lastColor = now
      // Satellite pixels stay visible at every time of day. Night is a visual
      // filter only; it never swaps in procedural/vector ground.
      canvas.style.filter =
        'brightness(' +
        (1 - env.night * 0.59 - env.rain * 0.12) +
        ') contrast(' +
        (1 - env.fog * 0.36) +
        ')'
      const skyKey = [
        env.sky.getHexString(),
        env.fog.toFixed(2),
        settings.time.toFixed(1),
      ].join('/')
      if (skyKey === previousSky) return
      previousSky = skyKey
      map.setSky({
        'sky-color': '#' + env.sky.getHexString(),
        'fog-color': '#' + env.sky.getHexString(),
        'horizon-color': '#' + env.sky.getHexString(),
        'fog-ground-blend': 0.3 + env.fog * 0.6,
        'sky-horizon-blend': 0.5,
        'horizon-fog-blend': 0.5,
      })
      map.setLight({
        anchor: 'map',
        position: [1.5, settings.time * 15, 40],
        intensity: 0.35 + 0.3 * env.night,
        color: env.night > 0.5 ? '#8fa8cb' : '#fff2da',
      })
    }
  }
  map.on('render', update)
  return {
    start() {
      map.setCenterClampedToGround(false)
      started = player.active = true
      if (detailedBuildings) {
        detailedBuildings.position.y = -ground
        setDetailedReplacement(true)
      }
      last = performance.now()
      if (window.AudioContext) {
        audio ??= new Ambience()
        void audio.context.resume()
      }
      canvas.requestPointerLock()?.catch(() => {})
      map.triggerRepaint()
    },
    stop,
    reset,
    preview() {
      reset()
      started = false
      setDetailedReplacement(false)
      canvas.style.filter = ''
      map.setCenterClampedToGround(true)
      map.jumpTo({
        center: [position.lon, position.lat],
        pitch: 46,
        bearing: 0,
        zoom: 15.5,
      })
    },
    resize() {
      map.setPixelRatio(Math.min(devicePixelRatio, settings.quality))
    },
    toggleBuildings,
    dispose() {
      input.abort()
      map.off('render', update)
      map.off('idle', prepareDetailedBuildings)
      map.remove()
      renderer?.dispose()
      audio?.dispose()
      env.dispose()
      buildingMaterials.dispose()
      if (detailedBuildings) dispose(detailedBuildings)
      dispose(character.model)
      for (const entry of landmarks) if (entry.model) dispose(entry.model)
    },
  }
}
