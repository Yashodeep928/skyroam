import * as T from 'three'
import type { Feature, Floor } from './world'

export type BuildingOverride = {
  label: string
  evidence: 'photographs + OSM' | 'surveyed model'
  referenceUrls: string[]
  build: (feature: Feature, floor: Floor) => T.Object3D
}

// Entries require a verified photograph-to-OSM match. The current bounded city
// extract has no confidently matched landmark polygon, so guessing is forbidden.
export const buildingOverrideRegistry = new Map<number, BuildingOverride>()
