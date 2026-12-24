import type { InstancedMesh, Object3D } from 'three'

// Lamps, tow chains and gloves of all cars lie in a few common pools. When a
// lens leaves a car out because it stands in the way, what that car wears must
// go with it, or a lamp hangs in the air behind the driver. This keeps who owns
// which part of each pool, for one view; the next view fills the pools again.

interface Run {root:Object3D, mesh:InstancedMesh, from:number, to:number}

export class Worn {
  private readonly from:number[]
  private readonly runs:Run[] = []
  private count = 0
  constructor(private readonly pools:readonly InstancedMesh[]) { this.from = pools.map(() => 0) }

  begin() { this.count = 0 }
  /** Before a car hangs its things up, and after. */
  open() { for(let i = 0; i < this.pools.length; i++) this.from[i] = this.pools[i].count }
  close(root:Object3D) {
    for(let i = 0; i < this.pools.length; i++) {
      const mesh = this.pools[i], from = this.from[i], to = mesh.count
      if(to <= from) continue
      const run = this.runs[this.count++]
      if(run) { run.root = root; run.mesh = mesh; run.from = from; run.to = to }
      else this.runs.push({root, mesh, from, to})
    }
  }
  /** This view does without that car. */
  leaveOut(root:Object3D) {
    for(let n = 0; n < this.count; n++) {
      const run = this.runs[n]
      if(run.root !== root) continue
      const {instanceMatrix:{array}} = run.mesh
      array.fill(0, run.from * 16, run.to * 16)
      // A point far below the road: nothing of it is drawn.
      for(let i = run.from; i < run.to; i++) { array[i * 16 + 13] = -9999; array[i * 16 + 15] = 1 }
      run.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
