import * as T from 'three'
import { Actor } from '../missions/vindkarlinn/acting'
import { Cloth } from '../missions/vindkarlinn/cloth'
import type { Guest, GuestAt } from './guests'

// Two men of cloth and air. The large one has none left: he is the heap, and
// when the two are out of him he fills up again behind them and waves. The
// small one is up there with them and dances, whatever happens.

type Ground=(x:number,z:number)=>number
const flat:Ground=()=>0

export class WindMen {
  readonly cloth:Cloth
  private readonly large=new Actor(4.7,2)
  private readonly small=new Actor(1.85,5)
  private lies=false
  private risen=false
  /** Where he looks. */
  readonly eye=new T.Vector3()
  readonly guest:Guest
  constructor(fine:number) {
    const cloth=this.cloth=new Cloth(fine), {small}=this, root=new T.Object3D()
    root.name='Guest, wind man'
    small.home.x=small.home.z=0
    small.stand(flat)
    small.go('dance')
    this.guest={id:'windman',root,r:.26,mid:.30,frame:(dt:number,{at,yaw,loose}:GuestAt)=>{
      if(!root.visible) {cloth.hide(1);return}
      const {body}=small
      body.yaw=yaw
      small.eyeing.x=this.eye.x-at.x;small.eyeing.y=this.eye.y-at.y+.4;small.eyeing.z=this.eye.z-at.z
      // The faster it goes the more of him flaps.
      small.update(dt*(1+.9*loose),flat)
      cloth.show(1,small,0,0,0,at)
    }}
  }
  /** On the ground again, a heap of cloth. */
  lay(x:number,z:number,ground:Ground) {
    this.large.lay(x,z,0,ground)
    this.lies=true
    this.risen=false
  }
  /** Somebody has found the switch of his fan. */
  blow(secs:number) {if(this.lies&&!this.risen) {this.risen=true;for(const l of this.large.body.lumps)l.r=0;this.large.blow(secs)}}
  /** Whoever lies in him now: k 0 the boy, 1 afi. */
  lump(k:0|1,x:number,y:number,z:number,r:number) {const l=this.large.body.lumps[k];l.x=x;l.y=y;l.z=z;l.r=r}
  hide() {this.lies=false;this.cloth.hide(0);this.cloth.hide(1)}
  frame(dt:number,ground:Ground,seconds:number) {
    const {large,cloth,eye}=this
    if(this.lies) {
      large.eyeing.x=eye.x;large.eyeing.y=eye.y;large.eyeing.z=eye.z
      large.update(dt,ground,!this.risen&&large.body.lumps.some(l=>l.r>0))
      const x=large.body.at[0]*large.size, z=large.body.at[2]*large.size
      cloth.show(0,large,ground(x,z),(ground(x+1,z)-ground(x-1,z))/2,(ground(x,z+1)-ground(x,z-1))/2)
    } else cloth.hide(0)
    cloth.flush(seconds)
  }
  dispose() {this.cloth.dispose()}
}
