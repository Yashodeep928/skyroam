import { presets, type Settings } from '../Environment'
import { modes } from '../Camera'
import type { Player } from '../Player'

export default function Options({
  s,
  p,
  resize,
  streaming = false,
}: {
  s: Settings
  p: Player
  resize: () => void
  streaming?: boolean
}) {
  function slider(
    label: string,
    value: number,
    max: number,
    change: (v: number) => void,
    step = 0.01,
    min = 0,
  ) {
    return (
      <label className="flex justify-between gap-3">
        {label}
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          defaultValue={value}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
      </label>
    )
  }
  return (
    <>
      <label>
        Camera{' '}
        <select
          defaultValue={p.mode}
          onChange={(e) => (p.mode = +e.target.value)}
        >
          {modes.slice(0, streaming ? 2 : 4).map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
      </label>
      {slider(
        'Sensitivity',
        p.sensitivity,
        0.006,
        (v) => (p.sensitivity = v),
        0.0001,
        0.0002,
      )}
      <h3>Simulated weather</h3>
      {slider('Hour', s.time, 23.99, (v) => (s.time = v))}
      <label>
        <input
          type="checkbox"
          defaultChecked={s.auto}
          onChange={(e) => (s.auto = e.target.checked)}
        />{' '}
        Cycle automatically
      </label>
      <select
        aria-label="Weather"
        defaultValue={s.weather}
        onChange={(e) => {
          s.weather = e.target.value
          const values = presets[s.weather as keyof typeof presets]
          ;[s.rain, s.wind, s.cloud, s.fog] = values
          e.target
            .parentElement!.querySelectorAll<HTMLInputElement>(
              '[data-weather] input',
            )
            .forEach((input, i) => (input.value = String(values[i])))
        }}
      >
        {Object.keys(presets).map((w) => (
          <option key={w}>{w}</option>
        ))}
      </select>
      <div data-weather className="space-y-2">
        {slider('Rain', s.rain, 1, (v) => (s.rain = v))}
        {slider('Wind · m/s', s.wind, 25, (v) => (s.wind = v))}
        {slider('Cloud cover', s.cloud, 1, (v) => (s.cloud = v))}
        {slider('Fog', s.fog, 1, (v) => (s.fog = v))}
      </div>
      {slider('Direction · °', s.direction, 360, (v) => (s.direction = v), 1)}
      <label>
        <input
          type="checkbox"
          defaultChecked={s.flash}
          onChange={(e) => (s.flash = e.target.checked)}
        />{' '}
        Lightning flashes
      </label>
      <h3>Sound</h3>
      {slider('Master', s.volume, 1, (v) => (s.volume = v))}
      {slider('Wind', s.air, 1, (v) => (s.air = v))}
      {slider('Weather', s.weatherVolume, 1, (v) => (s.weatherVolume = v))}
      {slider('Ambience', s.ambient, 1, (v) => (s.ambient = v))}
      <label>
        <input
          type="checkbox"
          defaultChecked={s.mute}
          onChange={(e) => (s.mute = e.target.checked)}
        />{' '}
        Mute
      </label>
      <h3>Graphics</h3>
      {!streaming && (
        <label>
          Scenery detail{' '}
          <select
            defaultValue={s.sceneryQuality}
            onChange={(e) => (s.sceneryQuality = e.target.value)}
          >
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
      )}
      {slider(
        'Pixel ratio cap',
        s.quality,
        2,
        (v) => {
          s.quality = v
          resize()
        },
        0.25,
        0.75,
      )}
      {!streaming &&
        slider('Tile radius', s.range, 4, (v) => (s.range = v), 1, 2)}
    </>
  )
}
