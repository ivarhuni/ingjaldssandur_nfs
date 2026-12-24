import type { SeaDrive } from './sea-drive'

// A hand on the helm for whoever only holds the throttle: near a ramp or a
// tunnel the boat lines itself up. Whoever steers feels nothing of it.

export interface Gate {
  x: number, z: number, yaw: number
  /** It works from here on: metres before the middle, metres to either side. */
  reach: number, wide: number
  /** Open from both ends? */
  both: boolean
}

/** Round to a place on the strand, in a wide arc and at the speed it has. False when it is on its way there. */
export function homeward(drive: SeaDrive, to: { x: number, z: number }, dt: number, firm = 0) {
  const yaw = Math.atan2(to.x - drive.x, drive.z - to.z), off = Math.atan2(Math.sin(yaw - drive.yaw), Math.cos(yaw - drive.yaw))
  const most = .45 + 1.1 * firm * firm
  drive.yaw += Math.max(-most, Math.min(most, off * 2.6)) * dt * Math.max(firm, 1 - 1.3 * Math.abs(drive.steer))
  return Math.abs(off) > .06
}

export function lead(drive: SeaDrive, gate: Gate, dt: number) {
  const dx = drive.x - gate.x, dz = drive.z - gate.z
  if (dx * dx + dz * dz > gate.reach * gate.reach || drive.speed < 6 || drive.submerged) return false
  const s = Math.sin(gate.yaw), c = Math.cos(gate.yaw), across = dx * c + dz * s, along = dx * s - dz * c, way = Math.cos(drive.yaw - gate.yaw), on = Math.sign(way)
  if (Math.abs(way) < .72 || on < 0 && !gate.both || along * on > -2 || Math.abs(across) > gate.wide) return false
  // It aims at a place on the line some way ahead, never further on than just behind the gate.
  const to = along + on * Math.max(9, Math.min(26, Math.abs(along) - 3)), yaw = Math.atan2(gate.x + s * to - drive.x, -(gate.z - c * to - drive.z)), go = Math.atan2(drive.vx, -drive.vz), slide = Math.atan2(Math.sin(yaw - go), Math.cos(yaw - go))
  // It looks at where the boat really goes, not only at where its bow points.
  const off = Math.atan2(Math.sin(yaw - drive.yaw), Math.cos(yaw - drive.yaw)) + .7 * Math.max(-.5, Math.min(.5, slide))
  drive.yaw += Math.max(-.9, Math.min(.9, off * 2.6)) * dt * Math.max(0, 1 - 1.3 * Math.abs(drive.steer))
  return true
}
