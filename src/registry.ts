import type { Feature, Tags } from './world.ts'

// Order matters. A school building keeps its footprint, a school campus gets a surface.
export function classify(t: Tags, point = false) {
  if (point) {
    if (t.highway === 'traffic_signals') return 'signal'
    if (t.highway === 'street_lamp') return 'lamp'
    if (t.man_made === 'water_well') return 'well'
    if (t.natural === 'tree') return 'tree'
    if (
      t.amenity ||
      t.healthcare ||
      t.place ||
      t.shop ||
      t.tourism ||
      t.historic ||
      t.natural === 'peak' ||
      t.natural === 'hill' ||
      t.building
    )
      return 'marker'
    return 'unknown'
  }
  if (
    (t.building && t.building !== 'no') ||
    (t['building:part'] && t['building:part'] !== 'no')
  )
    return 'building'
  if (t.amenity === 'parking' || (t.highway && t.area === 'yes'))
    return 'paving'
  if (
    t.highway &&
    !['proposed', 'construction', 'abandoned'].includes(t.highway)
  )
    return 'road'
  if (
    ['rail', 'light_rail', 'tram', 'narrow_gauge', 'subway'].includes(t.railway)
  )
    return 'rail'
  if (
    t.natural === 'water' ||
    t.water ||
    ['river', 'stream', 'riverbank', 'canal', 'drain', 'ditch'].includes(
      t.waterway,
    ) ||
    t.landuse === 'reservoir'
  )
    return 'water'
  if (t.natural === 'wood' || t.landuse === 'forest') return 'forest'
  if (
    t.leisure === 'park' ||
    t.leisure === 'nature_reserve' ||
    t.boundary === 'national_park'
  )
    return 'park'
  if (['farmland', 'orchard', 'vineyard', 'farmyard'].includes(t.landuse))
    return 'farm'
  if (
    ['grass', 'meadow', 'village_green'].includes(t.landuse) ||
    ['grassland', 'scrub'].includes(t.natural)
  )
    return 'grass'
  if (['industrial', 'commercial', 'retail', 'residential'].includes(t.landuse))
    return 'district'
  if (t.shop || t.amenity || t.tourism || t.historic) return 'site'
  return 'unknown'
}

export const surfaceColors = {
  paving: '#adaead',
  forest: '#477747',
  park: '#6d9951',
  farm: '#d4b060',
  grass: '#87ac53',
  district: '#b9b29d',
  site: '#d2ba98',
  water: '#388eba',
}

export function inside(x: number, z: number, path: Feature['path']) {
  let hit = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i],
      b = path[j]
    if (
      a.y > z !== b.y > z &&
      x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x
    )
      hit = !hit
  }
  return hit
}

// Nearest point on a line, or zero distance within a mapped polygon.
export function distance(f: Feature, x: number, z: number) {
  const { path, holes } = f
  if (path.length === 1) return Math.hypot(path[0].x - x, path[0].y - z)
  const closed = path[0].equals(path[path.length - 1])
  if (closed && inside(x, z, path) && !holes.some((h) => inside(x, z, h)))
    return 0
  let nearest = Infinity
  for (const ring of [path, ...holes])
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1],
        b = ring[i],
        dx = b.x - a.x,
        dz = b.y - a.y
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - a.x) * dx + (z - a.y) * dz) / (dx * dx + dz * dz || 1),
        ),
      )
      nearest = Math.min(
        nearest,
        (a.x + t * dx - x) ** 2 + (a.y + t * dz - z) ** 2,
      )
    }
  return Math.sqrt(nearest)
}
export function surroundings(items: Feature[], x: number, z: number) {
  let city = 0,
    trees = 0,
    fields = 0,
    water = 0,
    roads = 0
  for (const f of items) {
    const { t } = f
    const weight = Math.max(0, 1 - distance(f, x, z) / 180)
    if (!weight) continue
    const kind = classify(t, f.path.length === 1)
    if (kind === 'building') city += weight / 16
    if (kind === 'district' || t.place === 'city' || t.place === 'town')
      city += weight * (t.landuse === 'residential' ? 0.24 : 0.65)
    if (kind === 'road') roads += weight * 0.04
    if (
      kind === 'forest' ||
      kind === 'park' ||
      kind === 'grass' ||
      t.natural === 'peak'
    )
      trees = Math.max(trees, weight)
    if (kind === 'farm' || t.place === 'village' || t.place === 'hamlet')
      fields = Math.max(fields, weight)
    if (kind === 'water' && !t.tunnel) water = Math.max(water, weight)
  }
  city = Math.min(1, city + Math.min(0.25, roads))
  const label =
    fields > 0.55
      ? 'Rural'
      : city > 0.65
        ? 'Built-up'
        : fields > 0.22
          ? 'Rural'
          : Math.max(trees, water) > 0.18
            ? 'Natural'
            : city > 0.2
              ? 'Settlement'
              : 'Open'
  return { label, city, trees, fields, water }
}
