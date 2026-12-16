import type { Tags } from './world'

export type BuildingArchetype =
  | 'independent-house'
  | 'row-house'
  | 'apartments'
  | 'old-city-mixed'
  | 'modern-bungalow'
  | 'commercial'
  | 'institutional'
  | 'industrial'
  | 'historical'
  | 'worship'

export type BuildingEvidence = 'osm' | 'estimated' | 'reference-override'
export type BuildingMetrics = { area: number; width: number; depth: number }

export type MaharashtraBuildingProfile = {
  kind: BuildingArchetype
  wall: string
  roof: 'terracotta' | 'cement' | 'corrugated-metal'
  roofShape: 'flat' | 'gabled' | 'hipped' | 'pyramidal'
  parapet: boolean
  waterTank: boolean
  stairHeadroom: boolean
  balconies: boolean
  sunshades: boolean
  shopfront: boolean
  warmWindows: number
  evidence: Record<'classification' | 'height' | 'roof' | 'material', BuildingEvidence>
}

export function featureSeed(id: number) {
  let value = id | 0
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

const present = (value?: string) => Boolean(value && value !== 'no')

function classifyBuilding(tags: Tags, seed: number, metrics: BuildingMetrics) {
  const building = tags.building || ''
  const use = tags['building:use'] || ''
  const amenity = tags.amenity || ''
  if (tags.historic || building === 'historic')
    return { kind: 'historical', evidence: 'osm' } as const
  if (
    amenity === 'place_of_worship' ||
    ['temple', 'mosque', 'church', 'shrine'].includes(building)
  )
    return { kind: 'worship', evidence: 'osm' } as const
  if (
    ['school', 'college', 'university', 'hospital', 'clinic', 'public'].includes(amenity) ||
    ['school', 'hospital', 'civic', 'government'].includes(building)
  )
    return { kind: 'institutional', evidence: 'osm' } as const
  if (
    ['industrial', 'warehouse', 'manufacture'].includes(building) ||
    ['industrial', 'warehouse'].includes(use)
  )
    return { kind: 'industrial', evidence: 'osm' } as const
  if (
    ['commercial', 'retail', 'office', 'supermarket'].includes(building) ||
    ['commercial', 'retail', 'office'].includes(use) ||
    present(tags.shop) || present(tags.office)
  )
    return { kind: 'commercial', evidence: 'osm' } as const
  if (building === 'apartments' || use === 'apartments')
    return { kind: 'apartments', evidence: 'osm' } as const
  if (
    building === 'terrace' || building === 'row_house' ||
    (metrics.width > 0 && metrics.depth / metrics.width > 2.4)
  )
    return {
      kind: 'row-house',
      evidence: building === 'terrace' || building === 'row_house' ? 'osm' : 'estimated',
    } as const
  if (
    ['mixed_use', 'yes'].includes(use) && metrics.area > 0 &&
    metrics.area < 150 && present(tags.shop)
  )
    return { kind: 'old-city-mixed', evidence: 'osm' } as const
  if (
    ['detached', 'bungalow'].includes(building) ||
    (building === 'house' && metrics.area >= 160 && Number(tags['building:levels'] || 2) <= 2)
  )
    return {
      kind: 'modern-bungalow',
      evidence: ['detached', 'bungalow'].includes(building) ? 'osm' : 'estimated',
    } as const
  if (['house', 'residential'].includes(building))
    return { kind: 'independent-house', evidence: 'osm' } as const
  return {
    kind: metrics.area > 450 && seed % 3 === 0 ? 'apartments' : 'independent-house',
    evidence: 'estimated',
  } as const
}

export function maharashtraProfile(
  tags: Tags,
  id: number,
  metrics: BuildingMetrics = { area: 0, width: 0, depth: 0 },
): MaharashtraBuildingProfile {
  const seed = featureSeed(id)
  const classified = classifyBuilding(tags, seed, metrics)
  const kind: BuildingArchetype = classified.kind
  const taggedMaterial = (tags['building:material'] || '').toLowerCase()
  const palettes = [
    'plaster-cream', 'plaster-off-white', 'plaster-sand',
    'plaster-pink', 'plaster-blue', 'plaster-green',
  ] as const
  const taggedColour = (tags['building:colour'] || '').trim()
  const osmHex = /^#?[0-9a-f]{6}$/i.test(taggedColour)
    ? '#' + taggedColour.replace('#', '')
    : ''
  let wall: MaharashtraBuildingProfile['wall']
  if (osmHex) wall = osmHex
  else if (/brick/.test(taggedMaterial)) wall = 'brick'
  else if (/stone|masonry/.test(taggedMaterial)) wall = 'stone'
  else if (/concrete/.test(taggedMaterial)) wall = 'concrete'
  else if (/metal/.test(taggedMaterial)) wall = 'corrugated-metal'
  else if (kind === 'industrial') wall = seed % 3 ? 'corrugated-metal' : 'concrete'
  else if (kind === 'historical' || kind === 'worship') wall = seed % 2 ? 'basalt' : 'stone'
  else if (kind === 'old-city-mixed') wall = seed % 2 ? 'weathered-plaster' : 'plaster-sand'
  else if (kind === 'commercial') wall = seed % 3 ? 'plaster-off-white' : 'aluminium'
  else if (kind === 'modern-bungalow') wall = seed % 3 ? 'plaster-off-white' : 'concrete'
  else wall = palettes[seed % palettes.length]

  const taggedRoof = tags['roof:shape']
  const roofShape: MaharashtraBuildingProfile['roofShape'] =
    ['gabled', 'hipped', 'pyramidal', 'flat'].includes(taggedRoof)
      ? (taggedRoof as MaharashtraBuildingProfile['roofShape'])
      : kind === 'industrial' ? 'gabled' : 'flat'
  const roofMaterial = (tags['roof:material'] || '').toLowerCase()
  const roof: MaharashtraBuildingProfile['roof'] =
    /metal|steel|tin/.test(roofMaterial)
      ? 'corrugated-metal'
      : /tile/.test(roofMaterial)
        ? 'terracotta'
        : /concrete|cement/.test(roofMaterial)
          ? 'cement'
          : roofShape === 'flat'
            ? 'cement'
            : kind === 'industrial'
              ? 'corrugated-metal'
              : 'terracotta'
  const flat = roofShape === 'flat'
  const residential = [
    'independent-house', 'row-house', 'apartments',
    'old-city-mixed', 'modern-bungalow',
  ].includes(kind)
  return {
    kind,
    wall,
    roof,
    roofShape,
    parapet: flat && !['industrial', 'historical', 'worship'].includes(kind),
    waterTank: flat && residential && seed % 5 === 0,
    stairHeadroom: flat && residential && metrics.area > 75 && (seed >>> 3) % 4 === 0,
    balconies: ['apartments', 'modern-bungalow', 'row-house'].includes(kind) ||
      (kind === 'independent-house' && seed % 4 === 0),
    sunshades: residential && (seed >>> 5) % 3 !== 0,
    shopfront: ['commercial', 'old-city-mixed'].includes(kind),
    warmWindows: ((seed >>> 8) & 255) / 255,
    evidence: {
      classification: classified.evidence,
      height: tags.height || tags['building:levels'] ? 'osm' : 'estimated',
      roof: tags['roof:shape'] || tags['roof:material'] ? 'osm' : 'estimated',
      material: tags['building:material'] || tags['building:colour'] ? 'osm' : 'estimated',
    },
  }
}
