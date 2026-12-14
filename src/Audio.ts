import type { Settings, Environment } from './Environment'
import type { surroundings } from './registry'
import type { Player } from './Player'

export class Ambience {
  context = new AudioContext()
  master = this.context.createGain()
  layers: GainNode[] = []
  bird = this.context.createOscillator()

  constructor() {
    const ctx = this.context
    this.master.gain.value = 0
    this.master.connect(ctx.destination)
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    // Filter independent loops of noise for air, rain, thunder, city, leaves, fields and water.
    for (const hz of [390, 5200, 75, 145, 1900, 2900, 760, 0]) {
      const gain = ctx.createGain()
      this.layers.push(gain)
      gain.gain.value = 0
      gain.connect(this.master)
      if (!hz) {
        this.bird.connect(gain)
        this.bird.start()
        continue
      }
      const source = ctx.createBufferSource()
      source.loop = true
      source.buffer = buffer
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = hz
      source.connect(filter).connect(gain)
      source.start(0, Math.random() * 2)
    }
  }
  update(
    p: Player,
    agl: number,
    nearby: ReturnType<typeof surroundings>,
    env: Environment,
    s: Settings,
  ) {
    const now = this.context.currentTime
    const { city, trees, fields, water } = nearby
    const local = s.ambient * Math.exp(-agl / 100)
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.volume, now, 0.07)
    this.bird.frequency.setTargetAtTime(
      2200 + 600 * Math.sin(now * 34),
      now,
      0.025,
    )
    const values = [
      (env.wind / 45 + p.velocity.length() / 90) * s.air,
      env.rain * s.weatherVolume * 0.25,
      env.thunder * s.weatherVolume * 2,
      city * local * 0.35,
      trees * local * 0.14,
      fields * local * 0.08,
      water * local * 0.3,
      (trees + fields) *
        local *
        (1 - env.night) *
        Math.pow(Math.max(0, Math.sin(now * 1.2)), 34) *
        0.035,
    ]
    this.layers.forEach((gain, i) =>
      gain.gain.setTargetAtTime(values[i], now, i === 2 ? 0.09 : 0.24),
    )
  }
  dispose() {
    void this.context.close()
  }
}
