import * as T from 'three'
import type { Kit } from './index'
import { arc, Forge, type Cut, type Point, type Spot } from './forge'
import { stock as s, type Paint } from './paints'

// Bought parts and habits: what the same grandfather puts on everything he
// builds. The feet stand at y = 0 on the rack.

/** A folded zinc shoe on rubber, bolted down through four corners. */
export function shoe(f:Forge, wide:number, long:number, high=.026, paint:Paint=s.zinc) {
  const w=wide/2, l=long/2
  if(!f.near)return f.block([0,high/2,0],[wide,high,long],paint)
  f.at([0,high*.30,0],()=>f.plate([[-w,-l],[w,-l],[w,l],[-w,l]],high*.6,s.rubber,{bevel:.003,fillet:.018}),[-Math.PI/2,0,0])
  f.at([0,high*.80,0],()=>f.plate([[-w+.006,-l+.006],[w-.006,-l+.006],[w-.006,l-.006],[-w+.006,l-.006]],high*.4,paint,{bevel:.0025,fillet:.015}),[-Math.PI/2,0,0])
  if(f.near)for(const x of [-1,1])for(const z of [-1,1])f.facing([x*(w-.028),high,z*(l-.03)],[0,1,0],()=>f.bolt(.0095,s.steel,x*z>0 ? s.attack : undefined,.3+x+z*.4))
}

/** A cradle: a standing plate with a round seat for a barrel of this radius at this height. */
export function cradle(f:Forge, z:number, y:number, r:number, foot:number, paint:Paint=s.ink, deep=.020) {
  const seat=r+.004, lift=.32, n=f.near ? 10 : 4, scoop:Spot[]=[]
  for(let i=0;i<=n;i++){
    const a=-lift-(Math.PI-2*lift)*i/n
    scoop.push([seat*Math.cos(a),y+seat*Math.sin(a)])
  }
  const tip=y-seat*Math.sin(lift), side=seat*Math.cos(lift)+.018
  f.at([0,0,z],()=>{
    f.plate([[-foot,.018],[foot,.018],[side,tip-.022],[side,tip],...scoop,[-side,tip],[-side,tip-.022]],deep,paint,{bevel:.0025})
    // The rubber the barrel lies on.
    if(f.near)f.at([0,y,0],()=>f.turn([[-deep*.7,seat-.003],[-deep*.7,seat+.0025,s.rubber],[deep*.7,seat+.0025,s.rubber],[deep*.7,seat-.003,s.rubber]],{from:-Math.PI+lift,to:-lift,sides:30}))
  })
}

/** A V-band round a barrel with its T-bolt. */
export function band(f:Forge, z:number, r:number, turn=.9, paint:Paint=s.bright, wide=.020) {
  f.at([0,0,z],()=>{
    if(!f.near)return f.turn([[-wide/2,r+.006],[wide/2,r+.006,paint]])
    f.turn([[-wide/2,r],[-wide/2,r+.004,paint],[-wide*.2,r+.008,paint],[wide*.2,r+.008,paint],[wide/2,r+.004,paint],[wide/2,r,paint]])
    f.at([0,0,0],()=>f.at([r+.012,0,0],()=>{
      f.block([0,-.012,0],[.014,.006,wide*.9],paint,{bevel:.0015})
      f.block([0,.012,0],[.014,.006,wide*.9],paint,{bevel:.0015})
      f.rod([.001,-.024,0],[.001,.026,0],.0032,s.steel)
      f.facing([.001,.015,0],[0,1,0],()=>f.hex(.0068,.008,s.steel))
    }),[0,0,turn])
  })
}

/** Seven turns of cord round a grip along Z. */
export function wrap(f:Forge, from:number, to:number, r:number, paint:Paint=s.rope) {
  f.turn([[from,r],[from,r+.004,paint],[to,r+.004,paint],[to,r,paint]],{wear:0})
}

/** A knurled handle between two round ends, along Z. */
export function handle(f:Forge, r:number, long:number, end:Paint=s.brass) {
  f.turn([[-long/2-.012,0],[-long/2-.012,r*.9,end],[-long/2-.004,r*1.22,end],[-long/2+.006,r*1.22,end],[-long/2+.006,r,end],
    [long/2-.006,r,s.grip],[long/2-.006,r*1.22,end],[long/2+.004,r*1.22,end],[long/2+.012,r*.9,end],[long/2+.012,0,end]])
}

/** The face of a pressure gauge, looking along Z. Its needle is needle(). */
export function gauge(f:Forge, r:number, accent:Paint=s.attack) {
  if(!f.near)return f.turn([[-r*.62,0],[-r*.5,r,s.ink],[r*.2,r,s.brass],[r*.2,0,s.cream]],{sides:8})
  f.turn([[-r*.62,0],[-r*.62,r*.72,s.ink],[-r*.50,r*.92,s.ink],[r*.10,r*.92,s.ink],[r*.10,r*1.04,s.brass],[r*.26,r*1.04,s.brass],
    [r*.30,r*.92,s.brass],[r*.06,r*.84,s.brass],[0,r*.84,s.dark]])
  f.at([0,0,.0008],()=>f.turn([[0,r*.85],[.0006,0,s.cream]],{wear:0}))
  if(!f.near)return
  for(let i=0;i<=8;i++){
    const a=Math.PI*1.22-i*Math.PI*1.44/8, hot=i>6
    f.at([r*.66*Math.cos(a),r*.66*Math.sin(a),.0024],()=>f.block([0,0,0],[r*(i%2 ? .12 : .2),r*.045,.0008],hot ? accent : s.ink,{bevel:.0001}),[0,0,a])
  }
}
export function needle(f:Forge, r:number, paint:Paint=s.attack) {
  f.plate([[-r*.16,-r*.045],[r*.62,-r*.012],[r*.62,r*.012],[-r*.16,r*.045]],.0012,paint,{bevel:.0002,wear:0})
  f.turn([[0,r*.09],[.0026,r*.08,s.brass],[.0030,0,s.brass]],{sides:10,wear:0})
}
/** The needle's angle for a pressure of 0..1. */
export const reading = (p:number) => Math.PI*1.22-Math.PI*1.44*Math.min(1.04,Math.max(0,p))

/** A round lens in its bezel, looking along Z. lit is what stands behind the glass. */
export function lens(f:Forge, r:number, rim:Paint, eye:Paint=s.glass, deep=.5) {
  f.turn([[-r*deep,0],[-r*deep,r*.8,s.ink],[-r*deep*.6,r,s.ink],[0,r,rim],[r*.14,r*.96,rim],[r*.14,r*.80,rim],[-r*.02,r*.76,s.dark]])
  f.at([0,0,-r*.06],()=>f.turn([[0,r*.78],...arc(-r*.98,0,r*1.24,.68,0,f.near ? 5 : 2,eye).map(([z,q,p])=>[z,q,p] as Cut)],{wear:0}))
}

/** An eye to lift it by. */
export function eyelet(f:Forge, r:number, wire:number, paint:Paint=s.steel) {
  const n=f.near ? 14 : 6
  f.tube(Array.from({length:n},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n),0] as Point),wire,paint,{closed:true})
}

/** A gas strut: a black body and a bright rod that always reach from one pin to the other. */
export function strut(k:Kit, parent:T.Object3D, name:string, long:number, r=.0105) {
  const body=k.make(name+' body',parent,f=>{
    f.turn([[-.004,0],[-.004,r*.8,s.ink],[.006,r,s.ink],[long*.56,r,s.ink],[long*.575,r*.72,s.steel],[long*.58,r*.42,s.steel]])
    f.at([0,0,-.002],()=>f.at([0,0,0],()=>f.turn([[-r*1.1,0],[-r*1.1,r*.95,s.steel],[r*1.1,r*.95,s.steel],[r*1.1,0,s.steel]],{sides:12}),[0,Math.PI/2,0]))
  },[0,0,0],true)
  const rod=k.make(name+' rod',parent,f=>{
    f.turn([[-.002,0],[-.002,r*.42,s.bright],[long*.9,r*.42,s.bright],[long*.9,0,s.bright]],{sides:f.near ? 10 : 4})
    f.at([0,0,0],()=>f.turn([[-r*1.1,0],[-r*1.1,r*.95,s.steel],[r*1.1,r*.95,s.steel],[r*1.1,0,s.steel]],{sides:12}),[0,Math.PI/2,0])
  },[0,0,0],true)
  const way=new T.Vector3(), z=new T.Vector3(0,0,1)
  return (ax:number,ay:number,az:number,bx:number,by:number,bz:number)=>{
    way.set(bx-ax,by-ay,bz-az)
    // Pushed right in, the rod ends inside the body, not out of its foot.
    rod.scale.z=Math.min(1,Math.max(.05,(way.length()-.004)/(long*.9)))
    way.normalize()
    body.position.set(ax,ay,az)
    body.quaternion.setFromUnitVectors(z,way)
    rod.position.set(bx,by,bz)
    rod.quaternion.setFromUnitVectors(z,way.negate())
  }
}
