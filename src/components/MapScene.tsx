import { useEffect, useRef, useState, type ReactNode } from 'react'
import { mountFlight } from '../mapFlight'
import { Player } from '../Player'
import { defaults } from '../Environment'
import type { Region } from '../geo'
import Options from './Settings'

export default function MapScene({
  world,
  menu,
  message,
  offline,
}: {
  world: Region
  menu: ReactNode
  message: string
  offline: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const flight = useRef<ReturnType<typeof mountFlight> | null>(null)
  const [player] = useState(() => new Player())
  const [settings] = useState(() => ({ ...defaults }))
  const [screen, setScreen] = useState<'start' | 'flight' | 'pause'>('start')
  const [status, setStatus] = useState('')
  const [hidden, hide] = useState(false)
  useEffect(() => {
    const session = mountFlight(
      host.current!,
      world,
      settings,
      player,
      setStatus,
      () => setScreen('pause'),
    )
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
  }, [player, settings, world])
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
          <p className="text-sm">
            OSM vector tiles · Estimated building heights
          </p>
          {menu}
          <p className="text-xs mt-2" role="status">
            {status}
          </p>
          <p role="status">{message}</p>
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
            Use regional Three.js view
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
          <p className="absolute bottom-5">
            Space / Ctrl altitude · Shift boost · V camera · H hover · U hide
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
            <button onClick={offline}>Regional Three.js view</button>
            <button
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              Fullscreen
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
    </main>
  )
}
