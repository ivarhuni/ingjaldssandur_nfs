import type { Track } from './types'

// IS 50V Samgöngur polygon 7, Ingjaldssandur. The long axis joins the
// midpoints of the ends of the gravel strip. Geographic tuples are [lon, lat].
const south = [-23.6951, 66.0464] as const
const north = [-23.69835, 66.0526] as const
const dx = (north[0] - south[0]) * 45400
const dz = (south[1] - north[1]) * 111500
const length = Math.hypot(dx, dz)

export const airstrip = {
  south, north, length,
  lat: (south[1] + north[1]) / 2,
  lon: (south[0] + north[0]) / 2,
  bearing: (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360,
  width: 24, // Approximate width normal to the axis, averaged across the two ends.
  start: 55, // Fictional race timing line measured from the south end.
} as const

// Keep the driving taper entirely over the surveyed strip. The approach opens
// into the gate at the lap seam. The exit takes 75 m so even at 90 m/s the
// edge moves inward no faster than a rival can steer (6 m/s).
export function runwayFraction(track: Track, distance: number) {
  if (track.id !== 'airport') return 0
  const along = distance - track.length * Math.round(distance / track.length) + airstrip.start
  const t = Math.max(0, Math.min(along / airstrip.start, (airstrip.length - along) / 75, 1))
  return t * t * (3 - 2 * t)
}

// The runway straddles the lap boundary. Blend the wide, level runway
// shoulders into ordinary roadside verges just beyond its two ends.
export function runwayBlend(track: Track, d: number) {
  if (track.id !== 'airport') return 0
  const along = (d > track.length / 2 ? d - track.length : d) + airstrip.start
  const u = Math.min(1, Math.max(0, (Math.min(along, airstrip.length - along) + 12) / 12))
  return u * u * (3 - 2 * u)
}

const forward = { x: dx / length, z: dz / length }
const right = { x: -forward.z, z: forward.x }

/** Runway coordinates are metres northbound along the axis and to the right. */
export function airstripFrame(origin: Pick<Track, 'lat' | 'lon'>) {
  const x0 = (south[0] - origin.lon) * 45400
  const z0 = (origin.lat - south[1]) * 111500
  const at = (along: number, lateral = 0) => ({
    x: x0 + along * forward.x + lateral * right.x,
    z: z0 + along * forward.z + lateral * right.z,
  })
  const project = (x: number, z: number) => ({
    along: (x - x0) * forward.x + (z - z0) * forward.z,
    lateral: (x - x0) * right.x + (z - z0) * right.z,
  })
  return { south: at(0), north: at(length), forward, right, at, project }
}
