import * as T from 'three'

import { dispose } from './world.ts'

export const presets = {
  Clear: [0, 2, 0.06, 0.01],
  Cloudy: [0, 5, 0.85, 0.12],
  'Light rain': [0.3, 5, 0.65, 0.15],
  'Heavy rain': [1, 9, 0.95, 0.4],
  Windy: [0, 18, 0.35, 0.05],
  Fog: [0, 1, 0.6, 0.95],
  Thunderstorm: [1, 15, 1, 0.55],
}
export const defaults = {
  time: 16,
  auto: false,
  rain: 0,
  wind: 2,
  direction: 80,
  cloud: 0.06,
  fog: 0.01,
  flash: false,
  weather: 'Clear',
  volume: 0.4,
  air: 0.55,
  weatherVolume: 0.6,
  ambient: 0.45,
  mute: false,
  quality: 1.5,
  sceneryQuality: 'High',
  range: 3,
}
export type Settings = typeof defaults
export class Environment {
  sky = new T.Color()
  sun = new T.DirectionalLight()
  fill = new T.HemisphereLight(0xcdeaff, 0xffdfba)
  root = new T.Group()
  clouds = new T.Group()
  moon = new T.Mesh(
    new T.SphereGeometry(7),
    new T.MeshBasicMaterial({ color: 0xfff4dc }),
  )
  stars = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      fog: false,
    }),
  )
  drops = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color: 0xb5deff,
      transparent: true,
      opacity: 0.6,
    }),
  )
  rain = 0
  wind = 0
  cloud = 0
  fog = 0
  night = 0
  thunder = 0
  timer = 8
  elapsed = 0
  urban = 0
  nature = 0
  constructor(scene: T.Scene) {
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, {
      left: -95,
      right: 95,
      top: 95,
      bottom: -95,
      near: 1,
      far: 400,
    })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.bias = -0.00025
    this.sun.shadow.normalBias = 0.12
    scene.background = this.sky
    scene.fog = new T.FogExp2(this.sky)
    this.root.add(
      this.sun,
      this.fill,
      this.sun.target,
      this.moon,
      this.stars,
      this.clouds,
      this.drops,
    )
    scene.add(this.root)
    const starPositions = []
    for (let i = 0; i < 800; i++)
      starPositions.push(
        ...new T.Vector3().randomDirection().multiplyScalar(440).toArray(),
      )
    this.stars.geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(starPositions, 3),
    )
    this.drops.geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(new Float32Array(1800 * 6), 3),
    )
    this.drops.frustumCulled = false
    for (let i = 0; i < 60; i++) {
      const puff = new T.Mesh(
        new T.IcosahedronGeometry(1, 1),
        new T.MeshLambertMaterial({ transparent: true, depthWrite: false }),
      )
      puff.scale.set(42 + (i % 4) * 12, 10 + (i % 3) * 4, 37)
      puff.position.set(
        ((i * 127) % 700) - 350,
        95 + (i % 6) * 11,
        ((i * 293) % 700) - 350,
      )
      this.clouds.add(puff)
    }
  }
  update(dt: number, p: T.Vector3, s: Settings, scene: T.Scene, city: T.Group) {
    this.elapsed += dt
    if (s.auto) s.time = (s.time + dt * 0.1) % 24
    for (const key of ['rain', 'wind', 'fog', 'cloud'] as const)
      this[key] = T.MathUtils.damp(this[key], s[key], 1.6, dt)
    const angle = ((s.time - 6) * Math.PI) / 12
    const daylight = T.MathUtils.smoothstep(Math.sin(angle), -0.15, 0.3)
    this.night = 1 - daylight
    const warm = 1 - T.MathUtils.smoothstep(Math.abs(Math.sin(angle)), 0, 0.45)
    this.timer -= dt
    if (this.timer < 0) {
      this.timer = 9 + Math.random() * 12
      if (s.weather === 'Thunderstorm') this.thunder = 1
    }
    this.thunder *= Math.exp(-dt * 6)
    const lightning = s.flash ? this.thunder : 0
    this.sky
      .set(0x102039)
      .lerp(new T.Color(0x87ccff), daylight)
      .lerp(new T.Color(0xffb478), warm * 0.65)
      .lerp(new T.Color(0x88969f), this.cloud * 0.65 * (0.25 + 0.75 * daylight))
      .multiplyScalar(1 + lightning)
    const fog = scene.fog as T.FogExp2
    fog.color.copy(this.sky)
    fog.density = 0.0018 + this.fog * 0.014 + this.rain * 0.002
    this.sun.position
      .set(Math.cos(angle), Math.sin(angle), 0.3)
      .multiplyScalar(200)
      .add(p)
    this.sun.target.position.copy(p)
    this.sun.castShadow = daylight > 0.15
    this.sun.color.set(0xfff7e3).lerp(new T.Color(0xff8844), warm)
    this.sun.intensity = daylight * (2 - this.cloud * 1.6)
    this.fill.intensity = 0.33 + this.urban * 0.12 + daylight + lightning * 3
    this.moon.position.copy(p).multiplyScalar(2).sub(this.sun.position)
    if (this.night > 0.9 && this.nature > 0) {
      this.sun.position.y = p.y + Math.abs(Math.sin(angle)) * 200
      this.sun.color.lerp(new T.Color(0x99caff), this.night)
      this.sun.intensity += this.night * 0.34 * this.nature
    }
    this.moon.visible = this.night > 0.1
    this.stars.position.copy(p)
    this.stars.material.opacity = this.night * (1 - this.cloud)
    const dx = this.wind * Math.sin((s.direction * Math.PI) / 180),
      dz = -this.wind * Math.cos((s.direction * Math.PI) / 180)
    this.clouds.position.set(p.x, 0, p.z)
    for (const object of this.clouds.children) {
      const puff = object as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>
      puff.position.x = ((puff.position.x + dx * dt + 1050) % 700) - 350
      puff.position.z = ((puff.position.z + dz * dt + 1050) % 700) - 350
      puff.material.opacity = this.cloud * 0.78
    }
    const drops = this.drops.geometry.attributes.position
    const count = Math.round(1800 * this.rain)
    this.drops.position.copy(p)
    for (let i = 0; i < count; i++) {
      const t = (i * 0.317 + this.elapsed) % 1
      const x = ((i * 13.71) % 36) - 18 + dx * (t - 0.5),
        y = 14 - 28 * t,
        z = ((i * 7.17) % 36) - 18 + dz * (t - 0.5)
      drops.setXYZ(i * 2, x, y, z)
      drops.setXYZ(i * 2 + 1, x + dx * 0.03, y - 0.86, z + dz * 0.03)
    }
    drops.needsUpdate = true
    this.drops.geometry.setDrawRange(0, count * 2)
    city.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return
      if (obj.name === 'facade' && obj.material instanceof T.ShaderMaterial) {
        obj.material.uniforms.night.value = this.night
        obj.material.uniforms.rain.value = this.rain
      }
      if (obj.name === 'lights' && obj.material instanceof T.MeshStandardMaterial) {
        obj.material.emissive
          .set(0xffbc64)
          .multiplyScalar(this.night * 2)
      }
      if (obj.name === 'trees')
        obj.position.x = Math.sin(this.elapsed * 2) * dx * 0.015
      if (obj.name === 'water')
        obj.position.y = Math.sin(this.elapsed * (1 + this.wind * 0.1)) * 0.05
      if (obj.material instanceof T.MeshStandardMaterial)
        obj.material.roughness = Math.max(
          0.2,
          obj.material.roughness - this.rain * 0.08,
        )
    })
  }
  dispose() {
    for (const obj of [this.stars, this.drops]) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
    this.sun.dispose()
    dispose(this.root)
  }
}
