import { useEffect, useRef, useState, type ReactNode } from 'react'
import { mountFlight } from '../mapFlight'
import { Player } from '../Player'
import { defaults } from '../Environment'
import type { Region } from '../geo'
import Options from './Settings'
import { mountPhotorealFlight } from '../photorealFlight'
import {
  Photorealistic3DTilesProvider,
  type ProviderSelection,
} from '../providers'
import type { FlightDiagnostics } from '../diagnostics'

export default function MapScene({
  world,
  menu,
  message,
  offline,
  selection,
}: {
  world: Region
  menu: ReactNode
  message: string
  offline: () => void
  selection: ProviderSelection
}) {
  const host = useRef<HTMLDivElement>(null)
  const flight = useRef<ReturnType<typeof mountFlight> | null>(null)
  const [player] = useState(() => new Player())
  const [settings] = useState(() => ({ ...defaults }))
  const [screen, setScreen] = useState<'start' | 'flight' | 'pause'>('start')
  const [status, setStatus] = useState('')
  const [hidden, hide] = useState(false)
  const [improvedBuildings, setImprovedBuildings] = useState(true)
  const [diagnostics, setDiagnostics] = useState<FlightDiagnostics>(() => ({
    imageryProvider: selection.provider.label,
    terrainProvider: 'Loading real DEM…',
    latitude: world.place.lat,
    longitude: world.place.lon,
    imageryTiles: 0,
    terrainTiles: 0,
    vectorTiles: 0,
    failedRequests: 0,
    fallbackActive:
      selection.requested !== 'auto' &&
      selection.requested !== selection.provider.mode,
    photorealisticAvailable: false,
    imageryReady: false,
    terrainReady: false,
    lastError: '',
    buildingRenderer: 'MapLibre OSM placeholders',
    detailedBuildingCount: 0,
  }))
  useEffect(() => {
    const provider = selection.provider
    const args = [
      host.current!,
      world,
      settings,
      player,
      setStatus,
      () => setScreen('pause'),
      (next: FlightDiagnostics) =>
        setDiagnostics({
          ...next,
          fallbackActive:
            next.fallbackActive ||
            (selection.requested !== 'auto' &&
              selection.requested !== selection.provider.mode),
        }),
    ] as const
    const session =
      provider instanceof Photorealistic3DTilesProvider
        ? mountPhotorealFlight(...args, provider)
        : mountFlight(...args, provider)
    flight.current = session
    function toggle(e: KeyboardEvent) {
      if (player.active && e.code === 'KeyU' && !e.repeat) hide((v) => !v)
    }
    window.addEventListener('keydown', toggle)
    return () => {
      window.removeEventListener('keydown', toggle)
      flight.current = null
      session.dispose()
    }
  }, [player, selection, settings, world])
  function start() {
    flight.current?.start()
    setScreen('flight')
  }
  return (
    <main className="relative h-dvh overflow-hidden">
      <div className="h-full w-full" ref={host} />
      {screen === 'start' && (
        <section className="absolute inset-0 flex flex-col justify-center-safe overflow-y-auto bg-linear-to-r from-slate-950/90 via-slate-950/45 to-transparent px-[7vw] py-9">
          <p className="text-xs uppercase tracking-[.27em]">
            Streaming map · Preview
          </p>
          <h1 className="mt-2 text-7xl font-semibold tracking-tighter">
            SkyRoam
          </h1>
          <p className="mt-4 text-xl">{world.place.name}</p>
          <p className="text-sm">{selection.provider.label}</p>
          <p className="text-xs opacity-80">
            Geometry: {selection.provider.geometry}
          </p>
          {menu}
          <p className="text-xs mt-2" role="status">
            {status}
          </p>
          <p role="status">{message}</p>
          {selection.notice && (
            <p className="mt-2 max-w-lg text-sm text-amber-200" role="status">
              {selection.notice}
            </p>
          )}
          <button
            className="primary mt-5 self-start"
            disabled={message === 'Loading region…'}
            onClick={start}
          >
            Start Flying →
          </button>
          <p className="mt-3 text-sm">
            WASD to fly · Mouse to steer · P to pause
          </p>
          <button
            className="mt-2 self-start text-sm underline"
            onClick={offline}
          >
            Use procedural regional view (not satellite)
          </button>
        </section>
      )}
      {screen === 'flight' && !hidden && (
        <div className="pointer-events-none absolute inset-5 whitespace-pre-line text-sm font-semibold drop-shadow-[0_1px_3px_black]">
          {status}
          <button
            className="pointer-events-auto absolute top-0 right-0 rounded-full bg-black/65 px-4 py-2"
            onClick={() => flight.current?.stop()}
          >
            Pause · P
          </button>
          <button
            className="pointer-events-auto absolute top-12 right-0 rounded-full bg-black/65 px-4 py-2"
            onClick={() => {
              const improved = flight.current?.toggleBuildings()
              if (improved !== undefined) setImprovedBuildings(improved)
            }}
          >
            Buildings: {improvedBuildings ? 'Improved' : 'Original'} · B
          </button>
          <p className="absolute bottom-5">
            Space / Ctrl altitude · Shift boost · V camera · B buildings · H hover · U hide
          </p>
        </div>
      )}
      {screen === 'pause' && (
        <aside className="absolute inset-y-0 left-0 w-88 max-w-full space-y-4 overflow-y-auto bg-slate-950/90 p-6 pb-12 text-sm">
          <button className="primary" onClick={start}>
            Resume →
          </button>
          <div className="flex flex-wrap gap-4 underline">
            <button onClick={() => flight.current?.reset()}>
              Reset player
            </button>
            <button
              onClick={() => {
                flight.current?.preview()
                setScreen('start')
              }}
            >
              Change location
            </button>
            <button onClick={offline}>Procedural regional view</button>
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
                const improved = flight.current?.toggleBuildings()
                if (improved !== undefined) setImprovedBuildings(improved)
              }}
            >
              Compare buildings: {improvedBuildings ? 'improved' : 'original'}
            </button>
          </div>
          <Options
            p={player}
            s={settings}
            streaming
            resize={() => flight.current?.resize()}
          />
        </aside>
      )}
      {!hidden && (
        <aside className="pointer-events-none absolute right-3 bottom-3 z-20 w-80 max-w-[calc(100%-1.5rem)] rounded-lg border border-white/20 bg-slate-950/85 p-3 font-mono text-[11px] leading-5 text-slate-100 shadow-xl">
          <p className="mb-1 font-sans text-xs font-semibold uppercase tracking-[.18em] text-cyan-200">
            Geographical data diagnostics
          </p>
          <p>Imagery: {diagnostics.imageryProvider}</p>
          <p>Terrain: {diagnostics.terrainProvider}</p>
          <p>
            Position: {diagnostics.latitude.toFixed(5)}, {' '}
            {diagnostics.longitude.toFixed(5)}
          </p>
          <p>
            Tile events: imagery {diagnostics.imageryTiles} · DEM {' '}
            {diagnostics.terrainTiles} · OSM {diagnostics.vectorTiles}
          </p>
          <p>
            Ready: imagery {diagnostics.imageryReady ? 'yes' : 'no'} · terrain {' '}
            {diagnostics.terrainReady ? 'yes' : 'no'}
          </p>
          <p>
            Failed requests: {diagnostics.failedRequests} · fallback {' '}
            {diagnostics.fallbackActive ? 'ACTIVE' : 'off'}
          </p>
          <p>
            Photoreal mesh: {' '}
            {diagnostics.photorealisticAvailable ? 'available' : 'not available'}
          </p>
          <p>Buildings: {diagnostics.buildingRenderer}</p>
          <p>Detailed OSM buildings: {diagnostics.detailedBuildingCount}</p>
          {diagnostics.lastError && (
            <p className="mt-1 text-red-300">Last error: {diagnostics.lastError}</p>
          )}
        </aside>
      )}
    </main>
  )
}
