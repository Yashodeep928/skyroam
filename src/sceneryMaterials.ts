import * as T from 'three'

type Surface = {
  color: number
  roughness: number
  metalness?: number
  grain?: number
  lines?: number
  scale?: number
  weathering?: number
  rust?: number
}

const surfaces: Record<string, Surface> = {
  'plaster-cream': { color: 0xe6dfca, roughness: 0.88, grain: 13, weathering: 0.25 },
  'plaster-off-white': { color: 0xeeece4, roughness: 0.9, grain: 8, weathering: 0.18 },
  'plaster-sand': { color: 0xd9c09d, roughness: 0.92, grain: 17, weathering: 0.32 },
  'plaster-pink': { color: 0xd1a49e, roughness: 0.9, grain: 12, weathering: 0.25 },
  'plaster-blue': { color: 0xa5b9c6, roughness: 0.88, grain: 10, weathering: 0.22 },
  'plaster-green': { color: 0xb9bf9c, roughness: 0.91, grain: 12, weathering: 0.3 },
  'weathered-plaster': { color: 0xb3a99a, roughness: 0.97, grain: 28, weathering: 0.8 },
  concrete: { color: 0xb4b3ad, roughness: 0.94, grain: 9, weathering: 0.28 },
  brick: { color: 0x985f45, roughness: 0.9, grain: 20, lines: 8, scale: 1.15, weathering: 0.25 },
  stone: { color: 0x887d68, roughness: 0.96, grain: 27, lines: 12, scale: 1.8 },
  basalt: { color: 0x595955, roughness: 0.98, grain: 24, lines: 12, scale: 1.8 },
  terracotta: { color: 0xa55d42, roughness: 0.86, grain: 12, lines: 6, scale: 1.4 },
  cement: { color: 0x96918a, roughness: 0.95, grain: 8, weathering: 0.45 },
  'corrugated-metal': { color: 0x777d7c, roughness: 0.58, metalness: 0.55, lines: 4, scale: 1.2, rust: 0.45 },
  aluminium: { color: 0x737e87, roughness: 0.38, metalness: 0.72, lines: 8, rust: 0.08 },
  glass: { color: 0x6f8d9b, roughness: 0.22, metalness: 0.12, grain: 2 },
  asphalt: { color: 0x3f4547, roughness: 0.9, grain: 24 },
  'road-concrete': { color: 0x9d9990, roughness: 0.91, grain: 10 },
  dirt: { color: 0x9d7c55, roughness: 1, grain: 28 },
  railbed: { color: 0x66584b, roughness: 0.98, grain: 25 },
  metal: { color: 0x555b60, roughness: 0.48, metalness: 0.65, rust: 0.22 },
  wood: { color: 0x594536, roughness: 0.92, grain: 18 },
  foliage: { color: 0x2f6540, roughness: 0.94, grain: 16 },
  'ac-unit': { color: 0xd7d5cc, roughness: 0.74, grain: 9, weathering: 0.22 },
  'drain-pipe': { color: 0x777b77, roughness: 0.66, metalness: 0.18, weathering: 0.35 },
}

function surfaceMaps(surface: Surface) {
  const size = 128
  const albedo = new Uint8Array(size * size * 4)
  const normal = new Uint8Array(size * size * 4)
  const roughness = new Uint8Array(size * size * 4)
  const heights = new Float32Array(size * size)
  const base = new T.Color(surface.color)
  const weathering = surface.weathering || 0.18
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const index = 4 * (y * size + x)
      const hash = (Math.imul(x + 37, 73856093) ^ Math.imul(y + 11, 19349663)) >>> 0
      const noise = (((hash >>> 8) & 255) / 255 - 0.5)
      const broad = Math.sin(x * 0.17 + y * 0.071) * 0.5 + 0.5
      const groove = Boolean(surface.lines && (x % surface.lines === 0 || y % (surface.lines * 2) === 0))
      const runoff = Math.max(0, Math.sin(x * 0.31 + (hash & 7)) * 0.5 + 0.5 - y / size) * weathering
      const dust = Math.pow(y / size, 5) * weathering
      const crack = (hash & 4095) === 0 ? 0.15 : 0
      const rust = (surface.rust || 0) * Math.max(0, noise + 0.35) * (0.25 + dust)
      const shade = (groove ? 0.72 : 1) - runoff * 0.11 - dust * 0.12 - crack + noise * (surface.grain || 4) / 255
      albedo[index] = Math.max(0, Math.min(255, base.r * 255 * shade + rust * 55))
      albedo[index + 1] = Math.max(0, Math.min(255, base.g * 255 * shade + rust * 17))
      albedo[index + 2] = Math.max(0, Math.min(255, base.b * 255 * shade - rust * 8))
      albedo[index + 3] = 255
      heights[y * size + x] = noise * 0.16 + broad * 0.035 - (groove ? 0.34 : 0) - crack * 0.5
      const r = Math.max(0, Math.min(255, 255 * (surface.roughness + dust * 0.08 - rust * 0.12 + noise * 0.025)))
      roughness[index] = roughness[index + 1] = roughness[index + 2] = r
      roughness[index + 3] = 255
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const index = 4 * (y * size + x)
      const left = heights[y * size + ((x + size - 1) % size)]
      const right = heights[y * size + ((x + 1) % size)]
      const up = heights[((y + size - 1) % size) * size + x]
      const down = heights[((y + 1) % size) * size + x]
      const n = new T.Vector3((left - right) * 2.2, (up - down) * 2.2, 1).normalize()
      normal[index] = (n.x * 0.5 + 0.5) * 255
      normal[index + 1] = (n.y * 0.5 + 0.5) * 255
      normal[index + 2] = n.z * 255
      normal[index + 3] = 255
    }
  const make = (data: Uint8Array, colorSpace: T.ColorSpace = T.NoColorSpace) => {
    const texture = new T.DataTexture(data, size, size)
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.repeat.setScalar(1 / (surface.scale || 2.5))
    texture.colorSpace = colorSpace
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.magFilter = T.LinearFilter
    texture.anisotropy = 8
    texture.generateMipmaps = true
    texture.needsUpdate = true
    return texture
  }
  return { map: make(albedo, T.SRGBColorSpace), normalMap: make(normal), roughnessMap: make(roughness) }
}

function facadeMaterial() {
  const size = 128
  const albedo = new Uint8Array(size * size * 4)
  const normal = new Uint8Array(size * size * 4)
  const roughness = new Uint8Array(size * size * 4)
  const emissive = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x)
      const u = x / size,
        v = y / size
      const reveal = u > 0.09 && u < 0.91 && v > 0.12 && v < 0.88
      const frame = reveal && (u < 0.145 || u > 0.855 || v < 0.18 || v > 0.82)
      const grill = reveal && (Math.abs(u - 0.35) < 0.012 || Math.abs(u - 0.65) < 0.012 || Math.abs(v - 0.5) < 0.012)
      const glass = reveal && !frame && !grill
      const dust = Math.pow(v, 5) * 0.12
      const color = new T.Color(glass ? 0x36505c : frame || grill ? 0x34383a : 0x6d675e).multiplyScalar(1 - dust)
      albedo[i] = color.r * 255
      albedo[i + 1] = color.g * 255
      albedo[i + 2] = color.b * 255
      albedo[i + 3] = 255
      normal[i] = normal[i + 1] = 128
      normal[i + 2] = glass ? 255 : 235
      normal[i + 3] = 255
      const r = glass ? 74 : frame || grill ? 145 : 220
      roughness[i] = roughness[i + 1] = roughness[i + 2] = r
      roughness[i + 3] = 255
      emissive[i] = glass ? 255 : 0
      emissive[i + 1] = glass ? 184 : 0
      emissive[i + 2] = glass ? 92 : 0
      emissive[i + 3] = 255
    }
  const texture = (data: Uint8Array, srgb = false) => {
    const result = new T.DataTexture(data, size, size)
    result.wrapS = result.wrapT = T.RepeatWrapping
    result.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
    result.anisotropy = 8
    result.minFilter = T.LinearMipmapLinearFilter
    result.magFilter = T.LinearFilter
    result.generateMipmaps = true
    result.needsUpdate = true
    return result
  }
  const material = new T.MeshStandardMaterial({
    name: 'facade',
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    map: texture(albedo, true),
    normalMap: texture(normal),
    roughnessMap: texture(roughness),
    emissiveMap: texture(emissive, true),
    emissive: 0xffb45c,
    emissiveIntensity: 0,
    roughness: 0.62,
    metalness: 0.08,
  })
  material.normalScale.set(0.18, 0.18)
  material.userData.proceduralTextures = [material.map, material.normalMap, material.roughnessMap, material.emissiveMap]
  return material
}

export class SceneryMaterialLibrary {
  private materials = new Map<string, T.Material>()
  private textures = new Set<T.Texture>()

  surface(name: string) {
    const found = this.materials.get(name)
    if (found) return found
    const spec = surfaces[name] || { color: Number('0x' + name.replace('#', '')), roughness: 0.84 }
    const maps = surfaceMaps(spec)
    this.textures.add(maps.map).add(maps.normalMap).add(maps.roughnessMap)
    const material = new T.MeshStandardMaterial({
      name,
      color: 0xffffff,
      ...maps,
      normalScale: new T.Vector2(0.16, 0.16),
      roughness: spec.roughness,
      metalness: spec.metalness || 0,
      side: T.DoubleSide,
    })
    material.userData.proceduralMap = maps.map
    material.userData.proceduralNormalMap = maps.normalMap
    material.userData.proceduralRoughnessMap = maps.roughnessMap
    this.materials.set(name, material)
    return material
  }

  facade() {
    const found = this.materials.get('facade')
    if (found) return found
    const material = facadeMaterial()
    for (const texture of material.userData.proceduralTextures as T.Texture[])
      if (texture) this.textures.add(texture)
    this.materials.set('facade', material)
    return material
  }

  update(night: number, rain: number) {
    const facade = this.materials.get('facade') as T.MeshStandardMaterial | undefined
    if (facade) {
      facade.emissiveIntensity = night * 1.25
      facade.roughness = Math.max(0.28, 0.62 - rain * 0.28)
    }
    for (const material of this.materials.values())
      if (material instanceof T.MeshStandardMaterial && material !== facade)
        material.roughness = Math.max(0.22, (surfaces[material.name]?.roughness || 0.84) - rain * 0.36)
  }

  setBaseline(enabled: boolean) {
    for (const material of this.materials.values()) {
      if (!(material instanceof T.MeshStandardMaterial)) continue
      const spec = surfaces[material.name]
      material.map = enabled ? null : material.userData.proceduralMap || material.map
      material.normalMap = enabled ? null : material.userData.proceduralNormalMap || material.normalMap
      material.roughnessMap = enabled ? null : material.userData.proceduralRoughnessMap || material.roughnessMap
      material.color.set(enabled ? spec?.color || 0x9d9d94 : 0xffffff)
      material.needsUpdate = true
    }
  }

  dispose() {
    for (const material of this.materials.values()) material.dispose()
    for (const texture of this.textures) texture.dispose()
    this.materials.clear()
    this.textures.clear()
  }
}
