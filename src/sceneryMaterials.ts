import * as T from 'three'

type Surface = {
  color: number
  roughness: number
  metalness?: number
  grain?: number
  lines?: number
}

const surfaces: Record<string, Surface> = {
  'plaster-cream': { color: 0xe6dfca, roughness: 0.88, grain: 13 },
  'plaster-off-white': { color: 0xeeece4, roughness: 0.9, grain: 8 },
  'plaster-sand': { color: 0xd9c09d, roughness: 0.92, grain: 17 },
  'plaster-pink': { color: 0xd1a49e, roughness: 0.9, grain: 12 },
  'plaster-blue': { color: 0xa5b9c6, roughness: 0.88, grain: 10 },
  'plaster-green': { color: 0xb9bf9c, roughness: 0.91, grain: 12 },
  'weathered-plaster': { color: 0xb3a99a, roughness: 0.97, grain: 28 },
  concrete: { color: 0xb4b3ad, roughness: 0.94, grain: 9 },
  brick: { color: 0x985f45, roughness: 0.9, grain: 20, lines: 8 },
  stone: { color: 0x887d68, roughness: 0.96, grain: 27, lines: 12 },
  basalt: { color: 0x595955, roughness: 0.98, grain: 24, lines: 12 },
  terracotta: { color: 0xa55d42, roughness: 0.86, grain: 12, lines: 6 },
  cement: { color: 0x96918a, roughness: 0.95, grain: 8 },
  'corrugated-metal': {
    color: 0x777d7c,
    roughness: 0.58,
    metalness: 0.55,
    lines: 4,
  },
  aluminium: { color: 0x737e87, roughness: 0.38, metalness: 0.72, lines: 8 },
  glass: { color: 0x6f8d9b, roughness: 0.22, metalness: 0.12, grain: 2 },
  asphalt: { color: 0x3f4547, roughness: 0.9, grain: 24 },
  'road-concrete': { color: 0x9d9990, roughness: 0.91, grain: 10 },
  dirt: { color: 0x9d7c55, roughness: 1, grain: 28 },
  railbed: { color: 0x66584b, roughness: 0.98, grain: 25 },
  metal: { color: 0x555b60, roughness: 0.48, metalness: 0.65 },
  wood: { color: 0x594536, roughness: 0.92, grain: 18 },
  foliage: { color: 0x2f6540, roughness: 0.94, grain: 16 },
}

function noiseTexture(surface: Surface, normal = false) {
  const size = 64
  const bytes = new Uint8Array(size * size * 4)
  const base = new T.Color(surface.color)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const index = 4 * (y * size + x)
      const hash = (Math.imul(x + 37, 73856093) ^ Math.imul(y + 11, 19349663)) >>> 0
      const variation = (((hash >>> 8) & 255) / 255 - 0.5) * (surface.grain || 4)
      const groove = surface.lines && (x % surface.lines === 0 || y % (surface.lines * 2) === 0)
      if (normal) {
        bytes[index] = 128 + variation
        bytes[index + 1] = 128 + variation
        bytes[index + 2] = groove ? 218 : 255
      } else {
        const shade = (groove ? 0.78 : 1) + variation / 255
        bytes[index] = base.r * 255 * shade
        bytes[index + 1] = base.g * 255 * shade
        bytes[index + 2] = base.b * 255 * shade
      }
      bytes[index + 3] = 255
    }
  const texture = new T.DataTexture(bytes, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(1 / 3, 1 / 3)
  texture.colorSpace = normal ? T.NoColorSpace : T.SRGBColorSpace
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function facadeMaterial() {
  return new T.ShaderMaterial({
    name: 'procedural-facade',
    side: T.DoubleSide,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
      {
        night: { value: 0 },
        rain: { value: 0 },
        warmMix: { value: 0.58 },
      },
    ]),
    vertexShader: `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float night;
      uniform float rain;
      uniform float warmMix;
      #include <fog_pars_fragment>
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        vec2 cell = floor(vUv);
        vec2 tile = fract(vUv);
        float frame = step(.11, tile.x) * step(tile.x, .89) *
          step(.14, tile.y) * step(tile.y, .86);
        float mullion = 1.0 - step(.47, tile.x) * step(tile.x, .53);
        float glass = frame * mullion;
        float lit = step(.57, hash(cell + vec2(17.0, 41.0))) * night;
        vec3 cool = vec3(.42, .62, .78);
        vec3 warm = vec3(1.0, .66, .29);
        vec3 lamp = mix(cool, warm, step(warmMix, hash(cell + 3.7)));
        vec3 daylight = mix(vec3(.08, .13, .16), vec3(.21, .31, .36), tile.y);
        vec3 color = mix(vec3(.22, .21, .19), daylight + rain * .05, glass);
        color += lamp * lit * glass * 1.45;
        gl_FragColor = vec4(color, 1.0);
        #include <fog_fragment>
      }
    `,
  })
}

export class SceneryMaterialLibrary {
  private materials = new Map<string, T.Material>()
  private textures = new Set<T.Texture>()

  surface(name: string) {
    const found = this.materials.get(name)
    if (found) return found
    const spec = surfaces[name] || { color: Number('0x' + name.replace('#', '')), roughness: 0.84 }
    const map = noiseTexture(spec)
    const normalMap = noiseTexture(spec, true)
    this.textures.add(map).add(normalMap)
    const material = new T.MeshStandardMaterial({
      name,
      color: 0xffffff,
      map,
      normalMap,
      normalScale: new T.Vector2(0.16, 0.16),
      roughness: spec.roughness,
      metalness: spec.metalness || 0,
      side: T.DoubleSide,
    })
    material.userData.proceduralMap = map
    material.userData.proceduralNormalMap = normalMap
    this.materials.set(name, material)
    return material
  }

  facade() {
    const found = this.materials.get('facade')
    if (found) return found
    const material = facadeMaterial()
    this.materials.set('facade', material)
    return material
  }

  update(night: number, rain: number) {
    const facade = this.materials.get('facade') as T.ShaderMaterial | undefined
    if (facade) {
      facade.uniforms.night.value = night
      facade.uniforms.rain.value = rain
    }
    for (const material of this.materials.values())
      if (material instanceof T.MeshStandardMaterial)
        material.roughness = Math.max(0.22, (surfaces[material.name]?.roughness || 0.84) - rain * 0.42)
  }

  setBaseline(enabled: boolean) {
    for (const material of this.materials.values()) {
      if (!(material instanceof T.MeshStandardMaterial)) continue
      const spec = surfaces[material.name]
      material.map = enabled ? null : material.userData.proceduralMap
      material.normalMap = enabled ? null : material.userData.proceduralNormalMap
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
