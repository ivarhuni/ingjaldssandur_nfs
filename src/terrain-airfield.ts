import * as THREE from 'three'
import { activeGraphics } from './graphics'
import { fixtureOffset } from './open-scenery'
import { airRaceGates } from './air-race-gates'
import { airstrip } from './airstrip'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

// Removable race markers, only on the dedicated sprint. Keep the actual
// gravel strip unpainted. The lights remain steady at all camera speeds.
export function raceBeacons(land: ReturnType<typeof terrainFor>, light: SkyLight) {
  const pairs = 23
  const count = pairs * 2
  const housing = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ roughness: .9 }), count * 3)
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial({ toneMapped: false }),count)
  housing.name = 'Race delineators'
  lamps.name = 'Reflective lenses'
  const size = 64
  const pixels = new Uint8Array(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radius = Math.hypot(x - 31.5, y - 31.5) / 32
    pixels[4 * (x + y * size) + 3] = 255 * Math.max(0,1 - radius) ** 3.2
  }
  const map = new THREE.DataTexture(pixels,size,size)
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.6,2.3),
    new THREE.MeshBasicMaterial({
      map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, opacity: light === 'rain' ? .52 : light === 'aurora' ? .61 : light === 'sunset' ? .42 : .14,
      toneMapped: false, fog: false, forceSinglePass: true,
    }),count)
  glow.name = 'Edge light spill'
  const { runway } = land
  const pose = new THREE.Object3D()
  pose.rotation.y = Math.atan2(-runway.right.z, runway.right.x)
  const tint = new THREE.Color()
  let n = 0
  for (let i = 0; i < pairs; i++) {
    // Move the pair by the 100 m braking board a few metres north.
    const along = 4 + i * ((airstrip.length - 8) / (pairs - 1)) + (i === 19 ? 6 : 0)
    for (const side of [-1,1] as const) {
      const base = airstrip.width / 2 + (i === 0 ? 7.2 : 1.4)
      const offset = fixtureOffset(land.track,along-airstrip.start,side,base,2.25)
      const { x, z } = runway.at(along, offset * side)
      const y = land.height(x,z)
      const lens = i < 2 || i >= pairs - 3 ? 0xff922d : 0xbcfaff
      function place(mesh: THREE.InstancedMesh, id: number, color: number, h: number,
                     width: number, height: number, depth: number, front = 0) {
        pose.position.set(x - front * runway.forward.x, y + h, z - front * runway.forward.z)
        pose.scale.set(width, height, depth)
        pose.updateMatrix()
        mesh.setMatrixAt(id,pose.matrix)
        mesh.setColorAt(id,tint.setHex(color))
      }
      place(housing,n*3,0x232735,.028,1.04,.22,.59)
      place(housing,n*3+1,0xff5024,.24,.78,.23,.38)
      place(housing,n*3+2,0x242830,.38,.88,.08,.43)
      place(lamps,n,lens,.49,.76,.14,.32)
      place(glow,n,lens,.49,1,1,1,.26)
      n++
    }
  }
  if (land.track.id === 'airport' && activeGraphics().model === 'high') {
    return [housing, lamps, glow, airRaceGates(land,light)]
  }
  return [housing, lamps, glow]
}
