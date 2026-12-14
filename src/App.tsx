import { lazy, Suspense, useEffect, useState } from 'react'
import { regions } from './geo'
import GameScene from './components/GameScene'
import { home, search, region, type Region } from './geo'
import { elevation } from './terrain'
import {
  selectProvider,
  type RenderingMode,
} from './providers'

const MapScene = lazy(() => import('./components/MapScene'))
export default function App() {
  const [streaming, setStreaming] = useState(true)
  const [world, setWorld] = useState<Region>()
  const [query, setQuery] = useState({ text: home.name })
  const [message, setMessage] = useState('Loading region…')
  const [mode, setMode] = useState<RenderingMode>('auto')
  useEffect(() => {
    const request = new AbortController()
    const signal = request.signal
    async function load() {
      setMessage('Loading region…')
      try {
        const place = await search(query.text, signal)
        if (signal.aborted) return
        const result = await region(place, signal)
        result.floor = await elevation(place, signal)
        if (signal.aborted) return
        setWorld(result)
        setMessage('')
      } catch (e) {
        if (!signal.aborted)
          setMessage(e instanceof Error ? e.message : 'Search failed')
      }
    }
    void load()
    return () => request.abort()
  }, [query])
  const searchForm = (
    <form
      className="mt-6 flex max-w-md border-b border-white/60 py-2"
      onSubmit={(e) => {
        e.preventDefault()
        setQuery({ text: String(new FormData(e.currentTarget).get('place')) })
      }}
    >
      <input
        aria-label="City, village or coordinates"
        name="place"
        className="min-w-0 flex-1 bg-transparent placeholder:text-white/70"
        placeholder="City, village or latitude, longitude"
      />
      <button className="font-semibold">Search ↗</button>
    </form>
  )
  const selector = (
    <div
      aria-label="Offline locations"
      role="group"
      className="mt-5 flex flex-wrap gap-2 self-start text-sm"
    >
      {regions.map((place, i) => (
        <button
          key={place.file}
          aria-pressed={world?.place.name === place.name}
          onClick={() => setQuery({ text: place.name })}
          className="rounded-full bg-black/45 px-4 py-2 hover:bg-black/65 aria-pressed:bg-white aria-pressed:text-slate-950"
        >
          {i === 0 ? 'Sambhajinagar' : place.name}
        </button>
      ))}
    </div>
  )
  const modeSelector = (
    <div className="mt-5 max-w-xl">
      <p className="mb-2 text-xs uppercase tracking-widest">Geography renderer</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Rendering mode">
        {(
          [
            ['auto', 'Auto'],
            ['photorealistic', 'Photoreal 3D'],
            ['satellite', 'Satellite + DEM'],
            ['standard', 'Standard map'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className="rounded-full border border-white/35 px-3 py-1.5 text-sm aria-pressed:bg-amber-300 aria-pressed:text-slate-950"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        className="mt-2 text-xs underline"
        onClick={() => setQuery({ text: '50.0890, 14.4196' })}
      >
        Prague coverage test location
      </button>
    </div>
  )
  const selection = world ? selectProvider(mode, world.place) : undefined
  return (
    <div className="h-dvh bg-slate-900 text-white">
      {world && streaming && selection ? (
        <Suspense fallback={<p>Loading map renderer…</p>}>
          <MapScene
            key={[world.place.lat, world.place.lon, selection.provider.id].join(',')}
            world={world}
            selection={selection}
            menu={
              <>
                {selector}
                {modeSelector}
                {searchForm}
              </>
            }
            message={message}
            offline={() => setStreaming(false)}
          />
        </Suspense>
      ) : world ? (
        <GameScene
          key={[world.place.lat, world.place.lon].join(',')}
          selector={selector}
          world={world}
          message={message}
          searchForm={
            <>
              {searchForm}
              {modeSelector}
              <button
                className="mt-2 self-start underline"
                onClick={() => setStreaming(true)}
              >
                Use streaming map
              </button>
            </>
          }
          home={() => setQuery({ text: home.name })}
        />
      ) : (
        <div className="grid h-full place-content-center">
          <h1 className="text-5xl">SkyRoam</h1>
          {selector}
          {modeSelector}
          {searchForm}
          <p role="status">{message}</p>
        </div>
      )}
      {(!streaming || !world) && (
        <>
          <a
            className="absolute right-1 bottom-0 bg-black/55 px-2 text-xs text-white"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors · ODbL
          </a>
          <a
            className="absolute bottom-0 left-0 bg-black/55 px-2 text-xs"
            target="_blank"
            rel="noreferrer"
            href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
          >
            Terrain · Mapzen / USGS
          </a>
        </>
      )}
    </div>
  )
}
