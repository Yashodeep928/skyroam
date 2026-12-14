import * as T from 'three'
import { projection, regions, type Place } from './geo.ts'
import { classify, surfaceColors } from './registry.ts'
import type { Feature, Floor } from './world'

export function sample(data: Uint8ClampedArray, u: number, v: number) {
  const x = T.MathUtils.clamp(u, 0, 254.999)
  const y = T.MathUtils.clamp(v, 0, 254.999)
  function row(j: number) {
    const i = (Math.floor(x) + 256 * j) * 4
    const read = (k: number) =>
      data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768
    return T.MathUtils.lerp(read(i), read(i + 4), x % 1)
  }
  return T.MathUtils.lerp(row(Math.floor(y)), row(Math.floor(y) + 1), y % 1)
}
export async function elevation(
  place: Place,
  signal: AbortSignal,
): Promise<Floor | undefined> {
  const x = ((place.lon + 180) / 360) * 8192
  const y =
    (1 - Math.asinh(Math.tan((place.lat * Math.PI) / 180)) / Math.PI) * 4096
  const tileX = Math.floor(x),
    tileY = Math.floor(y)
  const local = regions.find((r) => r.tile[0] === tileX && r.tile[1] === tileY)
  const base = import.meta.env?.VITE_TERRARIUM_BASE
  if (!local && !base) return
  const map = projection(place)
  function pixel(x: number, z: number) {
    const { lat, lon } = map.geo(x, z)
    return [
      (((lon + 180) / 360) * 8192 - tileX) * 256 - 0.5,
      ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 4096 -
        tileY) *
        256 -
        0.5,
    ]
  }
  if (pixel(0, 0).some((a) => a < 0 || a >= 255)) return
  try {
    const url = local
      ? '/' + local.dem + '.png'
      : base + '/13/' + tileX + '/' + tileY + '.png'
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    })
    if (!response.ok) return
    const image = await createImageBitmap(await response.blob(), {
      colorSpaceConversion: 'none',
    })
    if (image.width !== 256 || image.height !== 256) {
      image.close()
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    image.close()
    const data = ctx.getImageData(0, 0, 256, 256).data
    return (x, z) => {
      const [u, v] = pixel(x, z)
      return sample(data, u, v)
    }
  } catch {
    return
  }
}
export function terrain(
  floor: Floor,
  x: number,
  z: number,
  size: number,
  resolution: number,
  items: Feature[] = [],
) {
  const plane = new T.PlaneGeometry(size, size, resolution, resolution)
  plane.rotateX(-Math.PI / 2).translate(x, 0, z)
  const pos = plane.attributes.position
  plane.computeBoundingSphere()
  const colors = []
  const map = landCover(items, x, z, size, resolution === 24 ? 256 : 128)
  const base = map ? 0xffffff : 0x8ba266
  const origin = floor(0, 0)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    const step = size / 12
    // All borders use the same coarse samples, including fine-to-coarse joins.
    const h =
      Math.abs(x - plane.boundingSphere!.center.x) === size / 2 &&
      resolution === 24 &&
      Math.abs(z % step) > 0
        ? (floor(x, z - step / 2) + floor(x, z + step / 2)) / 2
        : Math.abs(z - plane.boundingSphere!.center.z) === size / 2 &&
            resolution === 24 &&
            Math.abs(x % step) > 0
          ? (floor(x - step / 2, z) + floor(x + step / 2, z)) / 2
          : floor(x, z)
    pos.setY(i, h)
    colors.push(
      ...new T.Color(base)
        .multiplyScalar(T.MathUtils.clamp(1 + (h - origin) * 0.002, 0.7, 1.25))
        .toArray(),
    )
  }
  plane.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  plane.computeBoundingSphere()
  plane.computeVertexNormals()
  const tile = new T.Mesh(
    plane,
    new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      roughness: 0.93,
      metalness: 0,
    }),
  )
  tile.receiveShadow = true
  return tile
}

// Paint the source polygon directly onto the terrain. Even/odd scanlines
// preserve inner rings. DataTexture row zero is the southern edge.
export function landCover(
  items: Feature[],
  x: number,
  z: number,
  size: number,
  n: number,
) {
  const areas = items.filter(
    (f) =>
      f.path.length >= 4 &&
      f.path[0].equals(f.path.at(-1)!) &&
      classify(f.t) in surfaceColors,
  )
  if (!areas.length) return null
  const priority = (f: Feature) =>
    classify(f.t) === 'water'
      ? 3
      : classify(f.t) === 'district'
        ? 0
        : classify(f.t) === 'forest'
          ? 1
          : 2
  const bytes = new Uint8Array(n * n * 4)
  function fill(
    row: number,
    from: number,
    to: number,
    color: number,
    stripes = false,
  ) {
    for (let col = from; col < to; col++) {
      const k = 4 * (row * n + col)
      const hash =
        (Math.imul(col + 13, 73856093) ^ Math.imul(row + 29, 19349663)) >>> 0
      const grain = (((hash >>> 9) & 31) / 31 - 0.5) * 0.1
      const scale = (stripes && col % 6 === 0 ? 0.78 : 1) + grain
      bytes[k] = (color >> 16) * scale
      bytes[k + 1] = ((color >> 8) & 255) * scale
      bytes[k + 2] = (color & 255) * scale
      bytes[k + 3] = 255
    }
  }
  for (let row = 0; row < n; row++) fill(row, 0, n, 0x8ba266)
  for (const f of areas.sort((a, b) => priority(a) - priority(b))) {
    const kind = classify(f.t) as keyof typeof surfaceColors
    const color =
      kind === 'farm' && f.id % 2
        ? 0xb7bc55
        : parseInt(surfaceColors[kind].slice(1), 16)
    const column = (v: number) =>
      T.MathUtils.clamp(Math.ceil(((v - x) * n) / size + n / 2 - 0.5), 0, n)
    for (let row = 0; row < n; row++) {
      const y = z + size * (0.5 - (row + 0.5) / n)
      const cuts: number[] = []
      for (const ring of [f.path, ...f.holes])
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1],
            b = ring[i]
          if (a.y > y !== b.y > y)
            cuts.push(column(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)))
        }
      cuts.sort((a, b) => a - b)
      for (let i = 1; i < cuts.length; i += 2)
        fill(row, cuts[i - 1], cuts[i], color, kind === 'farm')
    }
  }
  const texture = new T.DataTexture(bytes, n, n)
  texture.colorSpace = T.SRGBColorSpace
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
