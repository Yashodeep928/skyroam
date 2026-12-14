import type { Tags } from './world'

export type MaharashtraBuildingProfile = {
  kind:
    | 'village-house'
    | 'traditional-house'
    | 'modern-house'
    | 'apartments'
    | 'commercial'
    | 'industrial'
    | 'school'
    | 'hospital'
    | 'worship'
  wall: 'plaster-cream' | 'plaster-sand' | 'concrete' | 'brick' | 'stone'
  roof: 'terracotta' | 'cement' | 'corrugated-metal'
  roofShape: 'flat' | 'gabled' | 'hipped' | 'pyramidal'
  parapet: boolean
  waterTank: boolean
  warmWindows: number
}

export function featureSeed(id: number) {
  let value = id | 0
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

export function maharashtraProfile(
  tags: Tags,
  id: number,
): MaharashtraBuildingProfile {
  const seed = featureSeed(id)
  const building = tags.building || ''
  const amenity = tags.amenity || ''
  let kind: MaharashtraBuildingProfile['kind']
  if (['place_of_worship', 'temple', 'mosque', 'church'].includes(amenity) ||
      ['temple', 'mosque', 'church'].includes(building))
    kind = 'worship'
  else if (amenity === 'school' || building === 'school') kind = 'school'
  else if (amenity === 'hospital' || building === 'hospital') kind = 'hospital'
  else if (['commercial', 'retail', 'office'].includes(building) || tags.shop)
    kind = 'commercial'
  else if (['industrial', 'warehouse'].includes(building)) kind = 'industrial'
  else if (building === 'apartments') kind = 'apartments'
  else if (['house', 'detached', 'residential'].includes(building))
    kind = seed % 5 < 2 ? 'traditional-house' : 'modern-house'
  else kind = seed % 3 ? 'village-house' : 'modern-house'

  const wall: MaharashtraBuildingProfile['wall'] =
    kind === 'industrial'
      ? 'concrete'
      : kind === 'traditional-house'
        ? seed % 2
          ? 'stone'
          : 'plaster-sand'
        : kind === 'commercial' || kind === 'apartments'
          ? seed % 3
            ? 'plaster-cream'
            : 'concrete'
          : (['plaster-cream', 'plaster-sand', 'brick'] as const)[seed % 3]
  const taggedRoof = tags['roof:shape']
  const roofShape: MaharashtraBuildingProfile['roofShape'] =
    taggedRoof === 'gabled' ||
    taggedRoof === 'hipped' ||
    taggedRoof === 'pyramidal'
      ? taggedRoof
      : kind === 'traditional-house' || kind === 'village-house'
        ? seed % 3
          ? 'gabled'
          : 'hipped'
        : kind === 'industrial'
          ? 'gabled'
          : 'flat'
  const roof: MaharashtraBuildingProfile['roof'] =
    roofShape === 'flat'
      ? 'cement'
      : kind === 'industrial'
        ? 'corrugated-metal'
        : 'terracotta'
  return {
    kind,
    wall,
    roof,
    roofShape,
    parapet: roofShape === 'flat' && kind !== 'industrial' && seed % 4 !== 0,
    waterTank:
      roofShape === 'flat' &&
      !['industrial', 'worship'].includes(kind) &&
      seed % 5 === 0,
    warmWindows: ((seed >>> 8) & 255) / 255,
  }
}
