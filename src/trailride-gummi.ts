import * as T from 'three'
import type { Act, Blocking } from './cast-acts'
import { Company } from './cutscene-cast'
import type { FieldContext } from './field'
import type { TrailDrive } from './trailride-drive'
import { jackBar, jackGrip, jackSize } from './trail-jack'

// Gummi waits in the yard at Ástún for his jack, his rope and his toolbox. He
// waves them off, and when they are home he walks up behind the rack and lifts
// the jack off it.

const reached=.95,lifted=1.7
/** Metres at which he sees them come by. */
const greets=78
/** Beside the machine and a little behind it, seen past it from the lens. */
const beside={off:[2.5,1.9],home:[2.2,2.9]} as const

export function gummiAtHome(ctx:FieldContext,play:TrailDrive,machine:T.Object3D) {
  const shell=machine.getObjectByName('Trail chassis'),lifter=machine.getObjectByName('Jack')
  const company=new Company(['gummi'],ctx.ground),{path}=play.route
  company.root.name='Gummi á Ástúni'
  ctx.root.add(company.root)
  const spot=(n:number,to:number,[right,behind]:readonly [number,number])=>{
    const p=path[n],q=path[to],l=Math.hypot(q.x-p.x,q.z-p.z)*Math.sign(to-n),fx=(q.x-p.x)/l,fz=(q.z-p.z)/l
    const x=p.x-fz*right-fx*behind,z=p.z+fx*right-fz*behind
    return {x,z,yaw:Math.atan2(p.x-x,p.z-z)}
  }
  const off=spot(0,4,beside.off),home=spot(path.length-1,path.length-5,beside.home)
  const waits={off:company.path('gummi',off),home:company.path('gummi',home)}
  const rest=lifter?.position.clone(),v=new T.Vector3()
  let time=0,phase=play.phase,passes=0,comes:Blocking|undefined
  const near=(x:number,y:number,z:number):[number,number,number]=>shell!.localToWorld(v.set(x,y,z)).toArray()
  return (dt:number)=>{
    if(phase!==play.phase) {phase=play.phase;time=0}
    time+=ctx.motion===false?0:dt
    const {run}=play,mark=phase==='intro'||!play.target?off:home
    company.root.visible=Math.hypot(run.x-mark.x,run.z-mark.z)<260
    if(!company.root.visible)return
    if(phase!=='outro'&&phase!=='done'||!shell||!lifter||!rest) {
      const setOff=phase==='drive'&&mark===off
      // On the way to the last thing they come by his yard, and he waves once more.
      if(!passes&&phase==='drive'&&play.target===2&&Math.hypot(run.x-mark.x,run.z-mark.z)<greets)passes=time
      const acts:Act[]=setOff?[{do:'wave',t:.2,dur:2.6}]:passes?[{do:'wave',t:passes+.1,dur:3.4}]:[]
      company.play('gummi',setOff||phase==='intro'||passes?time:10,acts,{blocking:mark===off?waits.off:waits.home,voice:phase==='intro'&&time<3.6?.7:0})
      return
    }
    machine.updateMatrixWorld(true)
    if(!comes) {
      const [x,,z]=near(rest.x,0,rest.z+1.12),[ax,,az]=near(rest.x,0,rest.z)
      comes=company.path('gummi',home,[{t:.1,to:[x,z],speed:3.4,face:Math.atan2(ax-x,az-z)}])
    }
    // Off the rack towards him, then up before his chest.
    const u=T.MathUtils.smoothstep(ctx.motion===false?lifted:time,reached+.35,lifted)
    lifter.position.set(rest.x,rest.y+.22*Math.sin(Math.PI/2*Math.min(1,u*1.6)),rest.z+.62*u)
    const {x,y,z}=lifter.position
    machine.updateMatrixWorld(true)
    const bar=y+jackBar*jackSize,grip=jackGrip*jackSize-.05,at={L:near(x-grip,bar,z+.03),R:near(x+grip,bar,z+.03)}
    company.play('gummi',ctx.motion===false?lifted:time,[{do:'hold',t:reached-.1,at}],{blocking:comes,voice:time>.2&&time<2.4?.6:0})
  }
}
