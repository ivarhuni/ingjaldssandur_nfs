import { fastNormals } from './fast-normals'
import * as THREE from 'three'
import { approach, bridge, isDescent, runout } from './descent'
import { openScenery } from './open-scenery'
import { activeGraphics } from './graphics'
import type { Batch } from './road'
import { onGravel, runwayBlend } from './road-surface'
import { drain, type Steps } from './steps'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// Keep the underside open. The shaded foot, never black, and the lighter broken edge share
// the existing shadow draw. On High gravel a broad fracture and a chipped
// heel keep the bank legible when viewed almost edge-on from the car.
export function shale(track?: Track) {
  const shape = new THREE.BufferGeometry()
  if (track && onGravel(track) && activeGraphics().model === 'high') {
    shape.setAttribute('position', new THREE.Float32BufferAttribute([
      -.79,-.32,-.38,  -.52,-.27,.71,  .64,-.29,.43,  .77,-.33,-.48,
      -.54,.32,.04,    .16,.54,.34,    .53,.39,-.31,
    ], 3))
    shape.setAttribute('color', new THREE.Float32BufferAttribute([
      .24,.24,.26,   .29,.27,.25,   .26,.24,.24,   .24,.24,.26,
      .73,.77,.84,   1.34,1.27,1.12,   .98,.95,.93,
    ], 3))
    shape.setIndex([0,1,4, 1,5,4, 1,2,5, 2,6,5, 2,3,6, 3,4,6, 3,0,4, 4,5,6])
    fastNormals(shape)
    return shape
  }
  // Three buried corners support a long, tilted fracture.
  shape.setAttribute('position', new THREE.Float32BufferAttribute([
    -.86,-.35,-.28,  -.08,-.31,.76,  .82,-.33,-.46,
    -.52,.17,-.15,   .46,.24,-.06,
  ], 3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute([
    .26,.24,.24,  .29,.27,.25,  .24,.24,.26,
    .74,.76,.81,  1.21,1.17,1.09,
  ], 3))
  shape.setIndex([0,1,3,  1,4,3,  1,2,4,  2,3,4,  2,0,3])
  fastNormals(shape)
  return shape
}

export function placeStones(track: Track, chips: Pick<Batch,'place'>) {
  drain(stoneSteps(track,chips))
}

export function* stoneSteps(track: Track, chips: Pick<Batch,'place'>): Steps<void> {
  const terrain = terrainFor(track)
  const field = openScenery(track)
  const gravel = onGravel(track)
  const fractured = gravel && activeGraphics().model === 'high'
  const stage = isDescent(track)
  // Dust softens the cool fractured faces on the gravel shoulders.
  // Keep a scattering of dark chips against the paved circuit instead.
  const colors = gravel ? [0x514c46, 0x756f65, 0x888174, 0xb2a794, 0x605a54]
    : [0x45484d, 0x646570, 0x817973, 0xaea597, 0x535253]
  const sample = makeTrackFrame()
  const p = new THREE.Vector3(), up = new THREE.Vector3(0,1,0), normal = new THREE.Vector3()
  const q = new THREE.Quaternion(), yaw = new THREE.Quaternion()
  let seed = track.seed ^ 0x728b1a
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  for (const side of [-1, 1]) {
    const start = stage ? -approach : 0, end = track.length + (stage ? runout - 3 : 0)
    let fans = 0
    for (let d = start + random() * 6; d < end; d += 4 + random() * (stage ? 14 : gravel ? 6 : 15)) {
      if (fans++ % 24 === 0) yield
      // A fan reaches 2.4 m forward. Keep all its chips outside the
      // flare at either end of the strip, including before the lap seam.
      if ((!gravel && (runwayBlend(track, d) || runwayBlend(track, d + 2.4)))
          || (stage && Math.abs(d - bridge) < 58)) continue
      const size = 0.05 + random() * 0.118
      const amount = 3 + Math.floor(random() * 5)
      for (let i = 0; i < amount; ++i) {
        const { position, right, forward, curvature } = track.at(d + random() * 2.4, sample)
        const edge = 0.64 + random() * 1.32
        const x = side * (track.width / 2 + edge)
        p.set(position.x + right.x * x, position.y, position.z + right.z * x)
        const roadY = p.y - (edge < 0.9 ? edge / 15 : 0.06 + (edge - 0.9) * 0.2)
        const ground = terrain.height(p.x, p.z)
        p.y = Math.max(ground, roadY)
        // Rest on whichever surface is higher. Match the two shoulder
        // bevels and the steeper grade on the inside of a switchback.
        if (roadY >= ground) {
          const slope = forward.y / Math.max(.55, 1 - curvature * x)
          const bank = side * (edge < .9 ? 1/15 : .2)
          normal.set(right.x * bank - forward.x * slope, 1, right.z * bank - forward.z * slope)
        } else {
          normal.set(ground - terrain.height(p.x + .1, p.z), .1, ground - terrain.height(p.x, p.z + .1))
        }
        // Keep the same seed stream and fan positions on all model tiers.
        const scale = size * (0.34 + random())
        const thickness = .54 + .58 * random()
        const turn = random()
        const color = colors[Math.floor(random() * colors.length)]
        // Broad, flat shards settle lengthwise on the outside of the bank.
        // Leave the inner row alone so no facet enters the wheel line.
        const split = fractured && edge > 1 ? (1.12 - thickness) / .58 : 0
        const spread = fractured ? 1 + THREE.MathUtils.smoothstep(edge,.72,1.3) * (size * 4.1) : 1
        const length = scale * (1 + .94 * split) * spread
        const depth = scale * (.81 - .29 * split) * spread
        yaw.setFromAxisAngle(up, split > .56 ? Math.atan2(-forward.z,forward.x) + (turn - .5) * 1.52 : turn * 6.28)
        q.setFromUnitVectors(up, normal.normalize()).multiply(yaw)
        // Across the opening tyres have pressed loose shards into the verge.
        const height = scale * thickness * (field?.occupied(p.x,p.z,.6) ? .24 : 1)
        chips.place(p, q, [length, height, depth], color)
      }
    }
  }
}
