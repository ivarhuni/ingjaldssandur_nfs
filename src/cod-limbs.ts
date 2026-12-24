import * as T from 'three'
import type { SceneState } from './replay'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import type { Limb } from './yard-cod'
import { yardMesh } from './yard-kit'
import { carrySkins } from './yard-material'

// The great cod is awake. Its eyes follow whoever comes over the bridge, its
// wings paddle, and its tail gives the car a slap of wind on the way out.

interface Part { readonly limb:Limb, readonly mesh:T.Mesh, readonly there:T.Matrix4, readonly home:T.Matrix4 }

export class CodLimbs {
  readonly root = new T.Group()
  private readonly parts:Part[]
  private readonly frame = makeTrackFrame()
  private readonly gaze = new T.Vector3()
  private readonly seen = [new T.Vector3(0,0,1),new T.Vector3(0,0,1)]
  private readonly turn = new T.Quaternion()
  private readonly turned = new T.Matrix4()
  private clock = 0
  private whip = 9
  private last = NaN

  constructor(private readonly track:Track, limbs:readonly Limb[], material:T.Material, private readonly mouth:number, private readonly out:number) {
    this.root.name = 'Cod awake'
    this.parts = limbs.map(limb=>{
      const mesh = carrySkins(yardMesh(limb.yard.geometry(),material,70)), {x,y,z} = limb.pivot
      mesh.name = 'Cod · '+limb.kind
      mesh.matrixAutoUpdate = false
      mesh.castShadow = limb.kind==='tail'
      // It turns, so its box is a ball round the point it hangs on.
      mesh.geometry.computeBoundingSphere()
      const ball = mesh.geometry.boundingSphere!
      ball.radius += ball.center.distanceTo(limb.pivot)
      ball.center.copy(limb.pivot)
      this.root.add(mesh)
      return {limb,mesh,there:new T.Matrix4().makeTranslation(x,y,z),home:new T.Matrix4().makeTranslation(-x,-y,-z)}
    })
    this.seen.forEach((v,i)=>{ const eye = limbs.filter(l=>l.kind==='eye')[i]; if(eye) v.copy(eye.look) })
  }

  update(dt:number, scene:SceneState, motion:boolean) {
    const {length} = this.track, d = scene.player.distance, at = d-Math.floor(d/length)*length
    if(motion) this.clock = (this.clock+dt)%600
    this.whip += dt
    if(this.last<this.out-6 && at>=this.out-6 && at-this.last<20) this.whip = 0
    this.last = at
    const t = this.clock, near = at>this.mouth-190 && at<this.mouth+4
    this.track.at(d,this.frame)
    let eye = 0
    for(let i=0;i<this.parts.length;i++) {
      const {limb,mesh,there,home} = this.parts[i], {turn} = this
      if(limb.kind==='eye') {
        const {gaze} = this, seen = this.seen[eye++]
        if(near) {
          gaze.copy(this.frame.position).addScaledVector(this.frame.right,scene.player.lateral).sub(limb.pivot)
          gaze.y += 1
          gaze.normalize()
          // An eye turns so far and no further.
          const apart = gaze.angleTo(limb.look)
          if(apart>.72) gaze.lerpVectors(limb.look,gaze,.72/apart).normalize()
        } else gaze.copy(limb.look).add(this.frame.forward.set(.28*Math.sin(t*.7),.16*Math.sin(t*1.3+1),.28*Math.cos(t*.53))).normalize()
        seen.lerp(gaze,Math.min(1,dt*9)).normalize()
        turn.setFromUnitVectors(limb.look,seen)
      } else if(limb.kind==='wing') turn.setFromAxisAngle(limb.look,limb.side*(.10+.22*Math.sin(t*2.1+limb.side*.5)))
      else {
        const slap = Math.exp(-2.1*this.whip)*Math.sin(this.whip*13)
        turn.setFromAxisAngle(limb.look,.20*Math.sin(t*1.5)+.85*slap)
      }
      mesh.matrix.copy(there).multiply(this.turned.makeRotationFromQuaternion(turn)).multiply(home)
      mesh.matrixWorldNeedsUpdate = true
    }
  }
  reset() { this.clock = 0; this.whip = 9; this.last = NaN }
}
