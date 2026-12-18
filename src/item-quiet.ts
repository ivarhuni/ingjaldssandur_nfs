import * as T from 'three'
import type { Track } from './types'

// Quiet zones (decision §2.6). Every person- or animal-shaped prop that
// stands within 30 m of the road makes a quiet station at its nearest point
// of the course; a blast centred within 25 m of one, along the course,
// draws the quiet variant. The stations come from the props as placed in
// the built scene, so a moved prop moves its zone with it.
export const quietReach = 25
export const quietPropReach = 30
// Props above this height over the road (kites, balloons, flying birds) are
// in the air, not beside the road.
export const quietGroundHeight = 6
// Festival groups whose meshes count as a person or an animal, by name.
export const quietProps = ['straw greeter', 'gulls', 'cod windsock', 'farm parade'] as const
// The scenery's flock: one instance per sheep.
export const quietFlock = 'Farms · sheep'

const step = 2

export class QuietZones {
  readonly stations:number[] = []
  constructor(private readonly track:Track, points:readonly T.Vector3Like[] = []) {
    const samples:T.Vector3[] = []
    for(let s = 0; s < track.length; s += step) samples.push(track.at(s).position.clone())
    for(const p of points) {
      let best = Infinity, at = 0
      for(let i = 0; i < samples.length; i++) {
        const q = samples[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2
        if(d < best) { best = d; at = i }
      }
      if(Math.sqrt(best) - track.width / 2 > quietPropReach || p.y - samples[at].y > quietGroundHeight) continue
      const station = at * step
      if(!this.stations.some(s => Math.abs(s - station) < step)) this.stations.push(station)
    }
    this.stations.sort((a, b) => a - b)
  }

  at(distance:number) {
    const length = this.track.length
    const station = ((distance % length) + length) % length
    for(const s of this.stations) {
      const gap = Math.abs(station - s)
      if(Math.min(gap, length - gap) <= quietReach) return true
    }
    return false
  }
}

// World positions of every quiet prop under root: each sheep of the flock,
// and each mesh or instance inside a quiet festival group.
export function quietPoints(root:T.Object3D) {
  const points:T.Vector3[] = []
  const matrix = new T.Matrix4()
  root.updateMatrixWorld(true)
  const collect = (mesh:T.Mesh) => {
    if(mesh instanceof T.InstancedMesh) {
      for(let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        points.push(new T.Vector3().setFromMatrixPosition(matrix.premultiply(mesh.matrixWorld)))
      }
    } else {
      mesh.geometry.computeBoundingSphere()
      points.push(mesh.geometry.boundingSphere!.center.clone().applyMatrix4(mesh.matrixWorld))
    }
  }
  root.traverse(o => {
    if(o.name===quietFlock && (o as T.Mesh).isMesh) collect(o as T.Mesh)
    else if(quietProps.some(name => o.name.includes(name))) o.traverse(c => { if((c as T.Mesh).isMesh) collect(c as T.Mesh) })
  })
  return points
}
