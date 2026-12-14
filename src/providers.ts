import type { Place } from './geo'

export type RenderingMode =
  | 'auto'
  | 'photorealistic'
  | 'satellite'
  | 'standard'

export type ProviderId = 'google-3d-tiles' | 'satellite-terrain' | 'openstreetmap'

export interface GeographicalRenderingProvider {
  readonly id: ProviderId
  readonly mode: Exclude<RenderingMode, 'auto'>
  readonly label: string
  readonly configured: boolean
  readonly geometry: 'scanned mesh' | 'mapped footprints + estimated detail' | 'mapped vectors'
  readonly attribution: string
  readonly fallback: boolean
}

const value = (name: string) => String(import.meta.env?.[name] || '').trim()

export class Photorealistic3DTilesProvider
  implements GeographicalRenderingProvider
{
  readonly id = 'google-3d-tiles'
  readonly mode = 'photorealistic'
  readonly label = 'Photorealistic 3D Tiles'
  readonly geometry = 'scanned mesh'
  readonly attribution = 'Google Maps + per-tile data credits'
  readonly fallback = false
  readonly apiKey = value('VITE_GOOGLE_MAP_TILES_KEY')
  readonly configured = Boolean(this.apiKey)

  // Google publishes a live coverage map, not a stable machine-readable polygon.
  // Auto selection is therefore opt-in and conservative. Bounds are
  // west,south,east,north groups separated by semicolons.
  readonly coverage = value('VITE_PHOTOREALISTIC_BOUNDS')
    .split(';')
    .map((part) => part.split(',').map(Number))
    .filter((bounds) => bounds.length === 4 && bounds.every(Number.isFinite))

  covers(place: Place) {
    return this.coverage.some(
      ([w, s, e, n]) =>
        place.lon >= w && place.lon <= e && place.lat >= s && place.lat <= n,
    )
  }
}

export class SatelliteTerrainProvider
  implements GeographicalRenderingProvider
{
  readonly id = 'satellite-terrain'
  readonly mode = 'satellite'
  readonly geometry = 'mapped footprints + estimated detail'
  readonly mapTilerKey = value('VITE_MAPTILER_API_KEY')
  readonly customTileJson = value('VITE_SATELLITE_TILEJSON')
  readonly customTiles = value('VITE_SATELLITE_TILES')
  readonly customAttribution = value('VITE_SATELLITE_ATTRIBUTION')
  readonly configured = Boolean(
    this.mapTilerKey ||
      this.customTileJson ||
      (this.customTiles && this.customAttribution),
  )
  readonly fallback = false
  readonly label = this.mapTilerKey
    ? 'MapTiler Satellite + real DEM'
    : this.configured
      ? 'Licensed satellite + real DEM'
      : 'Satellite imagery not configured'
  readonly attribution = this.mapTilerKey
    ? '© MapTiler · imagery providers'
    : this.customAttribution || '© MapTiler (credentials required)'

  rasterSource() {
    if (this.mapTilerKey)
      return {
        type: 'raster' as const,
        url:
          'https://api.maptiler.com/tiles/satellite/tiles.json?key=' +
          encodeURIComponent(this.mapTilerKey),
        tileSize: 256,
        attribution:
          '<a href="https://www.maptiler.com/copyright/">© MapTiler</a> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
      }
    if (this.customTileJson)
      return { type: 'raster' as const, url: this.customTileJson, tileSize: 256 }
    if (this.customTiles && this.customAttribution)
      return {
        type: 'raster' as const,
        tiles: [this.customTiles],
        tileSize: 256,
        maxzoom: 20,
        attribution: this.customAttribution,
      }
    // Keep Satellite mode on the satellite pipeline even when credentials are
    // missing. The request fails visibly and diagnostics report it; the app
    // never substitutes vector or procedural ground.
    return {
      type: 'raster' as const,
      url: 'https://api.maptiler.com/tiles/satellite/tiles.json?key=',
      tileSize: 256,
      attribution:
        '<a href="https://www.maptiler.com/copyright/">© MapTiler</a>',
    }
  }
}

export class OpenStreetMapProvider implements GeographicalRenderingProvider {
  readonly id = 'openstreetmap'
  readonly mode = 'standard'
  readonly label = 'Standard map'
  readonly configured = true
  readonly geometry = 'mapped vectors'
  readonly attribution = '© OpenStreetMap contributors · OpenFreeMap'
  readonly fallback = false
}

export const photorealisticProvider = new Photorealistic3DTilesProvider()
export const satelliteProvider = new SatelliteTerrainProvider()
export const openStreetMapProvider = new OpenStreetMapProvider()

export type ProviderSelection = {
  requested: RenderingMode
  provider: GeographicalRenderingProvider
  notice: string
}

function isIndia(place: Place) {
  // Deliberately broad: Google's current documentation explicitly identifies
  // India as lacking photorealistic mesh coverage.
  return place.lat >= 6 && place.lat <= 38 && place.lon >= 68 && place.lon <= 98
}

export function selectProvider(
  requested: RenderingMode,
  place: Place,
): ProviderSelection {
  const enhancedFallback = satelliteProvider.configured
    ? satelliteProvider
    : openStreetMapProvider
  if (requested === 'standard')
    return { requested, provider: openStreetMapProvider, notice: '' }
  if (requested === 'satellite')
    return satelliteProvider.configured
      ? { requested, provider: satelliteProvider, notice: '' }
      : {
          requested,
          provider: satelliteProvider,
          notice:
            'MapTiler satellite credentials are missing. Add VITE_MAPTILER_API_KEY to .env.local and restart Vite; no fallback scenery is active.',
        }
  if (requested === 'photorealistic') {
    if (isIndia(place))
      return {
        requested,
        provider: enhancedFallback,
        notice:
          'Google documents no photorealistic mesh coverage in India; using the best configured fallback.',
      }
    if (!photorealisticProvider.configured)
      return {
        requested,
        provider: enhancedFallback,
        notice:
          'Photorealistic 3D Tiles needs a billed Map Tiles API key; using the best configured fallback.',
      }
    return { requested, provider: photorealisticProvider, notice: '' }
  }
  if (
    photorealisticProvider.configured &&
    photorealisticProvider.covers(place) &&
    !isIndia(place)
  )
    return { requested, provider: photorealisticProvider, notice: '' }
  return {
    requested,
    provider: enhancedFallback,
    notice:
      enhancedFallback === satelliteProvider
        ? 'Auto selected satellite terrain; scanned 3D coverage is not configured for this point.'
        : 'Auto selected the standard map; add a licensed imagery provider for satellite mode.',
  }
}
