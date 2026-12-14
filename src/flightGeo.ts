import { projection, type Point } from './geo.ts'

// Only the small per-frame displacement is projected. Re-anchoring each
// frame avoids large GPU coordinates and keeps the east scale local.
export function advance(position: Point, east: number, south: number) {
  const moved = projection(position).geo(east, south)
  return {
    lat: Math.max(-85, Math.min(85, moved.lat)),
    lon: ((moved.lon + 540) % 360) - 180,
  }
}

export function cameraAngles(
  heading: number,
  currentBearing: number,
  currentPitch: number,
  pitchRad: number,
  weight: number,
) {
  const delta = ((heading - currentBearing + 540) % 360) - 180
  const target = Math.max(5, Math.min(80, 90 + (pitchRad * 180) / Math.PI))
  return {
    bearing: (currentBearing + delta * weight + 360) % 360,
    pitch: currentPitch + (target - currentPitch) * weight,
  }
}
