import { Group } from 'three'
import type { Object3D } from 'three'
import type { Kit } from './index'
import { arc, Forge, type Cut } from './forge'
import { shoe, strut } from './fittings'
import { stock as s } from './paints'
import { openness } from './stagecraft'

// A little horned mine off the sea bed, pressed in two halves and bolted
// round the middle. It stands on three sprung legs and blinks under a cage.

const R=.262
function mineShape(f:Forge) {
  const half=(up:1|-1):Cut[]=>{
    const n=f.near ? 9 : 3, out:Cut[]=[]
    for(let i=0;i<=n;i++){
      const a=(up>0 ? i/n : 1-i/n)*Math.PI*.44
      out.push([up*(.022+.215*Math.sin(a)),R*Math.cos(a)**.82,up>0 ? s.attack : s.ink])
    }
    return out
  }
  // Turned about Y.
  f.at([0,0,0],()=>{
    f.turn([[-.238,0],...half(-1),[-.022,R+.036,s.ink],[-.022,R+.040,s.ink],[-.002,R+.040,s.ink],[-.002,R+.036,s.dark],[.002,R+.036,s.dark],[.002,R+.040,s.attack],[.022,R+.040,s.attack],...half(1),[.246,.068,s.steel],[.262,.068,s.steel],[.262,0,s.steel]],{wear:.8})
    if(f.near){
      f.around(12,()=>f.facing([R+.020,0,.022],[0,0,1],()=>f.bolt(.0125,s.steel)),.13)
      f.turn([[.092,R*.93],[.092,R*.936,s.cream],[.128,R*.862,s.cream],[.128,R*.85,s.cream]],{wear:.5})
      f.weld(Array.from({length:19},(_,i)=>[.070*Math.cos(i*Math.PI/9),.070*Math.sin(i*Math.PI/9),.246] as const),.005,s.weld)
    }
    // Seven horns: brass sockets, lead caps.
    const horns:[number,number][]=[[.10,.62],[2.19,.62],[4.29,.62],[1.15,.10],[3.24,.10],[5.33,.10]]
    for(const [a,lift] of horns){
      const c=Math.cos(lift), along:[number,number,number]=[Math.cos(a)*c,Math.sin(a)*c,Math.sin(lift)], r=lift>.3 ? .222 : .262
      f.facing([along[0]*r,along[1]*r,along[2]*r+.02],along,()=>f.turn([[-.02,.040],[.022,.036,s.brass],[.030,.030,s.brass],[.078,.024,s.alloy],...arc(.078,0,.024,Math.PI/2,0,f.near ? 4 : 1,s.alloy)]))
    }
    // Cage over the lamp.
    if(f.near){
      f.around(4,()=>f.tube([[.060,0,.258],[.062,0,.300],[.052,0,.340],[.024,0,.364],[0,0,.368]],.0050,s.steel,{smooth:true,sides:6}),.4)
      f.tube(Array.from({length:16},(_,i)=>[.0625*Math.cos(i*Math.PI/8),.0625*Math.sin(i*Math.PI/8),.306] as const),.0042,s.steel,{closed:true,sides:6})
    }
    f.at([0,0,.262],()=>f.turn([[0,.044],[.030,.044,s.glass],...arc(.030,0,.044,Math.PI/2,0,f.near ? 6 : 2,s.glass)],{wear:0}))
    // Three legs on coil springs, each with a rubber foot on the road.
    f.around(3,()=>{
      const knee:[number,number,number]=[.262,0,-.150], foot:[number,number,number]=[.350,0,-.306]
      f.rod([.170,0,-.110],knee,.017,s.steel)
      f.rod(knee,foot,.0125,s.bright)
      if(f.near){
        f.facing(knee,[foot[0]-knee[0],0,foot[2]-knee[2]],()=>f.at([0,0,.018],()=>f.coil(.0215,.0042,.120,6,s.steel)))
        f.facing([.262,-.020,-.150],[0,1,0],()=>f.turn([[0,0],[0,.024,s.steel],[.040,.024,s.steel],[.040,0,s.steel]]))
      }
      f.at([.352,0,-.312],()=>f.turn([[-.008,0],[-.008,.046,s.rubber],[.004,.044,s.rubber],[.016,.018,s.rubber],[.016,0,s.rubber]]))
    },.52)
  },[-Math.PI/2,0,0])
  if(f.near){
    // The works plate, and a hazard number either side.
    for(const turn of [0,Math.PI])f.at([0,0,0],()=>f.stencil('13',.075,(u,v)=>{
      const lift=.42-v/.235, r=R*Math.cos(lift)**.82+.0022, a=Math.PI/2-u/r, c=Math.cos(lift)
      return [[r*Math.cos(a),.022+.215*Math.sin(lift)+.001,r*Math.sin(a)],[c*Math.cos(a),Math.sin(lift),c*Math.sin(a)]]
    },s.cream),[0,turn,0])
  }
}
function mineBody(k:Kit, parent:Object3D, height:number) {
  const body=k.make('Horned mine',parent,mineShape,[0,height,0],true)
  // Inside the dead glass at rest. As it blinks the light swells out through it.
  const lamp=k.anchors.lamp=k.make('Cherry lamp',body,f=>f.at([0,0,0],()=>f.turn([[0,.052],...arc(0,0,.052,Math.PI/2,0,f.near ? 6 : 2,s.ruby)],{wear:0}),[-Math.PI/2,0,0]),[0,.262,0],true)
  return {body,lamp}
}

const small=.60, ride=.186
export function mine(k:Kit) {
  const left=k.unit('left')
  k.make('Lob shoe',left,f=>{
    shoe(f,.30,.62)
    for(const x of [-1,1]){
      f.at([x*.115,0,.235],()=>f.plate([[-.040,.022],[.040,.022],[.018,.080],[-.018,.080]],.012,s.ink,{fillet:[0,0,.016,.016],bevel:.0025}),[0,Math.PI/2,0])
      if(f.near)f.facing([x*.121,.062,.235],[x,0,0],()=>f.bolt(.011,s.steel,s.cream))
    }
    // The leaf spring that throws it, from an old hay trailer.
    if(f.near)for(let i=0;i<3;i++)f.block([0,.031+i*.0065,.02+.02*i],[.052,.006,.50-.11*i],s.iron,{bevel:.0015})
  })
  // A spoon that swings over backwards.
  const spoon=new Group()
  spoon.position.set(0,.062,.235)
  left.add(spoon)
  k.make('Lob spoon',spoon,f=>{
    for(const x of [-1,1])f.tube([[x*.098,0,0],[x*.098,.004,-.10],[x*.085,.004,-.30],[x*.050,.004,-.42],[0,.004,-.44]],.0095,s.steel,{smooth:f.near})
    f.rod([-.108,0,0],[.108,0,0],.0085,s.bright)
    f.at([0,.012,-.235],()=>f.at([0,0,0],()=>f.turn([[-.010,.100],[-.010,.118,s.attack],[.016,.140,s.attack],[.022,.140,s.attack],[.022,.130,s.rubber],[0,.108,s.rubber]]),[-Math.PI/2,0,0]))
  })
  const {body,lamp}=mineBody(k,spoon,ride-.062)
  body.position.z=-.235
  body.scale.setScalar(small)
  body.rotation.y=.35
  const ram=strut(k,left,'Lob ram',.20,.011)
  k.mark(left,'muzzle',0,.40,.40).rotation.y=0
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire)
    // It nods on its legs with the road.
    spoon.rotation.x=1.75*open+.010*Math.sin(seconds*9)
    const c=Math.cos(spoon.rotation.x), q=Math.sin(spoon.rotation.x)
    ram(.060,.040,.02,.060,.062+q*.10,.235-c*.10)
    body.visible=fire===0 && !(k.act.live && k.act.since<9 && k.act.open>.05)
    lamp.visible=false
    lamp.scale.y=1
  }
  k.animate(0)
}
export function mineDrop(k:Kit) {
  mineBody(k,k.root,.32)
}
