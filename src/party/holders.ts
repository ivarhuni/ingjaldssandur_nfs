import * as T from 'three'
import { Company, type Act, type Blocking, type CastId } from '../cutscene-cast'
import type { Cloth, Grip } from './cloth'

// The neighbours round the blanket. Both fists have the hem, and the hem is
// where the fists are: the weight of whoever lies in it goes through the wool
// into their arms, backs and knees, and what they throw comes out of them.

/** Where they stand: along the hem from -1 to 1, right and back, and how far their two fists are from each other on it. The side of the lens stays open. */
const places:readonly {readonly x:number,readonly z:number}[]=[{x:-1,z:-1},{x:1,z:-1},{x:1,z:1},{x:-1,z:1},{x:0,z:1}]
/** Half the blanket as it is held, in metres. */
export const half=1.46

interface Holder {id:CastId,x:number,z:number,yaw:number,high:number,hands:[Grip,Grip],spots:[T.Vector3,T.Vector3],now:[T.Vector3,T.Vector3],path:Blocking,ran:number}
const {smoothstep,clamp,lerp}=T.MathUtils

/** Where the whole blanket goes, and how the feet follow: one after the other, planted where the body will be. */
interface Chase {t0:number,at:(t:number)=>number}
const beat=.21
export class Holders {
  readonly list:Holder[]=[]
  /** What they say and do on top: words, laughs, looks. */
  readonly acts=new Map<CastId,Act[]>()
  /** The blanket as a whole: 0 slack between them as they run, 1 stretched. */
  taut=0
  /** What hangs in it: 0 nothing, 1 two men at rest, more as they come down. */
  load=0
  /** The throw: below 0 they go down with it, above 0 they fling it up. */
  fling=0
  /** The middle of the blanket on the ground of the party, when they run after somebody with it. */
  readonly shift=new T.Vector3()
  /** Where everybody looks. */
  readonly gaze=new T.Vector3(0,1.4,0)
  /** 0 to 1: they step in and bend over the wool, to see what lies there. */
  gather=0
  time=0
  /** Metres they are pulled in by the load, on a spring: a stagger, and a step back. */
  private pulled=0
  private pulling=0
  private run?:Chase
  /** They run sideways with it, all of them: metres along x by seconds from now. */
  chase(at:(t:number)=>number) {this.run={t0:this.time,at}}
  constructor(readonly cast:Company,ids:readonly CastId[],cloth:Cloth,from:1|-1) {
    ids.slice(0,places.length).forEach((id,i)=>{
      const p=places[i], figure=cast.figure(id), corner=!!p.x, reach=corner?.40:.36, long=Math.hypot(p.x,p.z)
      const x=p.x*half+p.x/long*reach, z=p.z*half+p.z/long*reach, yaw=Math.atan2(-x,-z), high=clamp(figure.height*.635,1.0,1.16)
      // Left hand and right hand, as he sees them, each on its own side of the corner.
      const span=.30, a=corner?{x:p.x*(1-span),z:p.z}:{x:-.20,z:1}, b=corner?{x:p.x,z:p.z*(1-span)}:{x:.20,z:1}
      const right=(q:{x:number,z:number})=>-Math.cos(yaw)*(q.x-p.x)+Math.sin(yaw)*(q.z-p.z), [l,r]=right(a)<right(b)?[a,b]:[b,a]
      const hands:[Grip,Grip]=[cloth.grip(l.x,l.z),cloth.grip(r.x,r.z)], spots=[l,r].map(q=>new T.Vector3(q.x*half,high,q.z*half)) as [T.Vector3,T.Vector3]
      // They come from one side, together, with the wool between them.
      const start={x:x*.62+from*(5.6+(i%2)*.3),z:z*.62+1.5,yaw:-from*Math.PI/2}, path=cast.path(id,start,[{t:.02*i,to:[x,z],speed:6.4,face:yaw}])
      this.list.push({id,x,z,yaw,high,hands,spots,path,ran:path.end,now:[new T.Vector3(),new T.Vector3()]})
      this.acts.set(id,[])
    })
  }
  /** One step of the throw: what pulls at them, so that they stagger alike however many pictures there are. */
  strain() {
    this.pulling+=((Math.max(0,this.load-.95)*.30-this.pulled)*150-15*this.pulling)/120
    this.pulled=clamp(this.pulled+this.pulling/120,-.05,.32)
  }
  /** They pose for this moment, and the hem goes to their fists. With every step of the throw, however few pictures there are: five people are a fifth of a millisecond, and the wool is the same wool for everybody. */
  frame(dt:number) {
    this.time+=dt
    const {time,cast,load,fling,gaze}=this
    const run=this.run, now=run?time-run.t0:0, along=run?run.at(now):0
    this.shift.set(along,0,0)
    for(const [i,h] of this.list.entries()) {
      const m=h.path.at(time), come=1-m.pace, slack=1-this.taut
      // The wool gives in towards the middle, and down.
      const {gather}=this, give=.10*load+.92*gather, sink=.17*load+.06*gather-.80*Math.max(0,fling)+.34*Math.max(0,-fling)
      const at=[0,1].map(k=>{
        const s=h.spots[k], x=s.x*(1-give/half)+m.x-h.x+along, z=s.z*(1-give/half)+m.z-h.z
        // While they run it hangs before their chests.
        const cos=Math.cos(m.yaw), sin=Math.sin(m.yaw), side=k?-.24:.24, cx=m.x+side*cos+.42*sin, cz=m.z-side*sin+.42*cos
        const near=smoothstep(come,.15,1)*(1-.0*slack)
        return [lerp(cx,x,near),lerp(h.high+.06,s.y-sink,near),lerp(cz,z,near)] as const
      })
      cast.play(h.id,time,[{do:'hold',t:-9,at:{L:at[0],R:at[1]}},{do:'look',t:-9,toward:[gaze.x,gaze.y,gaze.z]},{do:'smile',t:-9},...this.acts.get(h.id)!],{blocking:h.path,tweak:pose=>{
        const w=1-m.pace, heavy=Math.max(0,load), low=Math.max(0,-fling), up=Math.max(0,fling)
        if(m.pace<.01) {
          // One foot goes first and the other one after it: into the blanket when it pulls, and along when they run.
          const long=Math.hypot(h.x,h.z), inx=-h.x/long, inz=-h.z/long, step=this.pulled
          const lead=smoothstep(step,.03,.14)*.24, late=smoothstep(step,.12,.24)*.18
          pose.feet=pose.feet.map((f,k)=>{
            const first=k===(i&1), go=first?lead:late
            const near=1.14*smoothstep(gather,first?0:.35,first?.65:1)
            let x=f.x+inx*(go+near), lift=(first?.07*Math.sin(Math.PI*smoothstep(step,.03,.14)):0)+.05*Math.sin(Math.PI*smoothstep(gather,first?0:.35,first?.65:1))
            if(run) {
              const half=beat*2, phase=now/half+(first?0:.5)+i*.13, n=Math.floor(phase), u=phase-n
              const spot=(n:number)=>run.at(Math.max(0,(n+.62-(first?0:.5)-i*.13)*half))
              const a=spot(n-1), b=spot(n), e=smoothstep(u,0,.5)
              x+=lerp(a,b,e)
              lift+=Math.min(.13,Math.abs(b-a)*.35)*Math.sin(Math.PI*Math.min(1,u*2))
            }
            return {...f,x,z:f.z+inz*(go+near),lift:f.lift+lift}
          }) as unknown as typeof pose.feet
          pose.x+=inx*(step*.8+1.14*gather)+along
          pose.z+=inz*(step*.8+1.14*gather)
        }
        pose.rise+=.05*up
        pose.lean+=w*(-.10-.22*heavy+.42*low-.30*up)+.30*gather
        pose.drop+=w*(.05+.15*heavy+.30*low-.05*up)
        // Nobody bends over backwards to look up: the eyes go first and the neck does the rest.
        pose.look.pitch=clamp(pose.look.pitch-.35*smoothstep(gaze.y,2.4,6),-.95,.5)
        for(const side of ['L','R'] as const) {
          const arm=pose.arms[side]
          arm.curl=arm.index=.95
          if(arm.hold)arm.hold.weight=1
          arm.wrist=[.25,-1.1,0]
        }
      }})
      const {bones,root}=boned(cast,h.id), c=Math.cos(root.rotation.y), s=Math.sin(root.rotation.y)
      for(const k of [0,1]) {
        // The middle of the fist, a little beyond the wrist.
        const {position:p,quaternion:q}=bones[k]
        fist.set(0,-.075,0).applyQuaternion(q).add(p)
        h.hands[k].at.copy(h.now[k].set(root.position.x+fist.x*c+fist.z*s,root.position.y+fist.y,root.position.z-fist.x*s+fist.z*c))
      }
    }
  }
  /** At once, for the first picture. */
  settle() {this.frame(0);this.frame(0)}
}
const fist=new T.Vector3()
function boned(cast:Company,id:CastId) {
  const figure=cast.figure(id)
  return {root:figure.root,bones:[figure.joint('handL'),figure.joint('handR')] as const}
}
