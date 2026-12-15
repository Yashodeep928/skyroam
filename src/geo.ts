export type Point = { lat: number; lon: number }
export type Place = Point & { name: string }
export const home = {
  lat: 19.876,
  lon: 75.341,
  name: 'Chhatrapati Sambhajinagar',
}
export const regions = [
  {
    ...home,
    file: 'region',
    dem: 'terrain',
    tile: [5810, 3634],
    bounds: [75.335, 19.871, 75.347, 19.881],
  },
  {
    name: 'Ellora',
    lat: 20.0231431,
    lon: 75.1630821,
    file: 'khuldabad',
    dem: 'khuldabad',
    tile: [5806, 3630],
    bounds: [75.157, 20.021, 75.171, 20.033],
  },
  {
    name: 'Bhushi Dam',
    lat: 18.7203,
    lon: 73.3985,
    file: 'lonavala',
    dem: 'lonavala',
    tile: [5766, 3662],
    bounds: [73.395, 18.712, 73.409, 18.724],
  },
]
export function contains(bounds: number[], p: Point) {
  return (
    p.lon >= bounds[0] &&
    p.lat >= bounds[1] &&
    p.lon <= bounds[2] &&
    p.lat <= bounds[3]
  )
}
export function projection(origin: Point) {
  const m = (6371008.8 * Math.PI) / 180
  const east = m * Math.cos((origin.lat * Math.PI) / 180)
  return {
    local: (p: Point) => ({
      x: (p.lon - origin.lon) * east,
      z: (origin.lat - p.lat) * m,
    }),
    geo: (x: number, z: number) => ({
      lat: origin.lat - z / m,
      lon: origin.lon + x / east,
    }),
  }
}
type Element = Point & {
  id: number
  type: string
  tags?: Record<string, string>
  nodes?: number[]
  members?: { type: string; role: string; ref: number }[]
}
export type MapData = { elements: Element[] }
export type Region = {
  bounds: number[]
  floor?: (x: number, z: number) => number
  place: Place
  data: MapData
  source: string
}
const cache = new Map<string, MapData>()
const places = new Map<string, Place>()
let next = 0
async function json(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })
  if (!response.ok) throw Error('Provider unavailable')
  return response.json()
}
export async function search(
  text: string,
  signal: AbortSignal,
): Promise<Place> {
  const key = text.trim().toLowerCase()
  if (key === 'bibi ka maqbara')
    return { name: 'Bibi Ka Maqbara', lat: 19.90038, lon: 75.32005 }
  if (!key || key === home.name.toLowerCase() || key === 'aurangabad')
    return home
  const preset = regions.find((r) => r.name.toLowerCase() === key)
  if (preset) return preset
  if (key === 'bushi dam reservoir' || key === 'bhushi dam reservoir')
    return regions[2]
  const parts = key.split(/[,\s]+/).map(Number)
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    const [lat, lon] = parts
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180)
      throw Error('Coordinates outside supported range')
    return { lat, lon, name: key }
  }
  const saved = places.get(key)
  if (saved) return saved
  if (Date.now() < next) throw Error('Wait a moment before searching again')
  next = Date.now() + 1500
  const result = await json(
    'https://photon.komoot.io/api/?limit=1&q=' + encodeURIComponent(key),
    signal,
  )
  const item = result.features?.[0]
  if (!item) throw Error('Place not found')
  const [lon, lat] = item.geometry.coordinates
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 85 ||
    Math.abs(lon) > 180
  )
    throw Error('Invalid place coordinates')
  const place = { lat, lon, name: item.properties.name || text }
  if (places.size >= 64) places.delete(places.keys().next().value!)
  places.set(key, place)
  return place
}
let nextMap = 0
export async function region(
  place: Place,
  signal: AbortSignal,
): Promise<Region> {
  const bundled = regions.find((r) => contains(r.bounds, place))
  const bounds = bundled?.bounds ?? [
    place.lon - 0.006,
    place.lat - 0.005,
    place.lon + 0.006,
    place.lat + 0.005,
  ]
  const [w, s, e, n] = bounds
  const bbox = [s, w, n, e].join(',')
  // Only explicit location loads may use a configured Overpass service.
  const endpoint = import.meta.env?.VITE_OVERPASS_URL
  const query =
    '[out:json][timeout:12];(way(' +
    bbox +
    ');node[~"^(natural|highway|place|shop|tourism|amenity|historic|man_made|railway)$"~"."](' +
    bbox +
    ');relation[type=multipolygon](' +
    bbox +
    '););(._;>;);out body;'
  const url = bundled
    ? '/' + bundled.file + '.json'
    : endpoint
      ? endpoint + '?data=' + encodeURIComponent(query)
      : ''
  const empty = {
    place,
    bounds,
    data: { elements: [] },
    source: 'No OSM coverage',
  }
  if (!url) return empty
  try {
    signal.throwIfAborted()
    let data = cache.get(url)
    if (!data) {
      if (!bundled) {
        if (Date.now() < nextMap)
          return { ...empty, source: 'Map request limit · retry shortly' }
        nextMap = Date.now() + 4000
      }
      const result = await json(url, signal)
      if (
        result.remark ||
        !Array.isArray(result.elements) ||
        result.elements.length > 60000
      )
        throw Error('Invalid region')
      if (!result.elements.length) return empty
      data = { elements: result.elements }
      if (cache.size >= 6) cache.delete(cache.keys().next().value!)
      cache.set(url, data)
    }
    return {
      place,
      bounds,
      data,
      source: bundled ? 'Bundled OSM' : 'Regional OSM',
    }
  } catch (e) {
    if (signal.aborted) throw e
    return { ...empty, source: 'OSM unavailable' }
  }
}
