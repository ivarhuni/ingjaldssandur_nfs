import { Group } from 'three'
import type { Object3D } from 'three'
import type { Kit } from './index'
import { arc, Forge, type Cut } from './forge'
import { cradle, handle, lens, shoe, strut } from './fittings'
import { stock as s } from './paints'
import { openness, thrown } from './stagecraft'

// A rocket with an eye: the lamp of a harbour light looks out of its nose.
// It lies in a sledge beside a milking bowl that has become a radar.

function eyeRocket(f:Forge) {
  const tail:Cut[]=Array.from({length:f.near ? 7 : 3},(_,i,)=>{const t=i/(f.near ? 6 : 2);return [.20+.42*t,.196-.082*t**1.7,s.attack]})
  f.turn([[-.560,.120],[-.560,.158,s.brass],[-.548,.170,s.brass],[-.516,.170,s.brass],[-.510,.160,s.brass],[-.490,.164,s.attack],[-.360,.190,s.attack],[-.180,.200,s.attack],[-.020,.200,s.cream],[.080,.200,s.cream],...tail.slice(0),
    [.626,.122,s.steel],[.664,.122,s.steel],[.670,.108,s.steel],[.745,.128,s.ink],[.750,.128,s.steel],[.750,.114,s.steel],[.690,.080,s.soot],[.690,0,s.dark]],{wear:.7})
  // The eye: a deep reflector, an iris and a dome of glass.
  f.at([0,0,-.560],()=>f.at([0,0,0],()=>{
    lens(f,.150,s.brass,s.glass,.35)
    if(f.near){
      f.at([0,0,.030],()=>f.turn([[0,.062],[.012,.058,s.attack],[.014,.026,s.attack],[.006,.022,s.dark],[.006,0,s.dark]],{wear:0}))
      f.around(12,()=>f.facing([.161,0,.012],[.3,0,1],()=>f.rivet(.0062,s.steel)))
      f.sign([[-.050,-.020],[-.012,-.034],[-.020,-.002],[-.052,.006]],(u,v)=>[[u,-v+.040,.0385-3.1*(u*u+(v-.040)**2)],[0,0,1]],s.milk,3,3)
    }
  },[0,Math.PI,0]))
  // Four swept fins, each with a little rudder.
  f.around(4,()=>f.at([0,0,.30],()=>{
    f.plate([[.150,-.20],[.300,.10],[.372,.40],[.300,.40],[.120,.30]],.014,s.attack,{bevel:.0035,fillet:[0,.06,.02,.02,0]})
    if(!f.near)return
    f.plate([[.262,.20],[.300,.112],[.3685,.396],[.306,.396]],.0165,s.cream,{bevel:.002})
    f.rod([.150,.330,0],[.290,.398,0],.0050,s.steel)
    for(const z of [-.04,.06,.16])for(const y of [-1,1])f.facing([.186+.10*z,z,y*.007],[0,0,y],()=>f.rivet(.0062,s.steel))
  },[Math.PI/2,0,0]),Math.PI/4)
  if(!f.near)return
  // A brake pipe down its side in three clips, and its number.
  f.tube([[.150,.080,-.500],[.176,.104,-.440],[.178,.100,-.20],[.178,.100,.10],[.160,.092,.36],[.100,.060,.60]],.0085,s.copper,{smooth:true})
  for(const z of [-.36,-.10,.16])f.at([.176,.100,z],()=>f.block([0,0,0],[.016,.034,.020],s.steel,{bevel:.002}),[0,0,.52])
  for(const a of [Math.PI*.5])f.stencil('09',.088,Forge.round(.2002,a,.030),s.ink)
  f.around(12,()=>{for(const [z,r] of [[-.200,.1995],[.110,.2000]] as const)f.facing([r,0,z],[1,0,0],()=>f.rivet(.0066,s.steel))},.2)
  f.weld(Array.from({length:19},(_,i)=>[.1150*Math.cos(i*Math.PI/9),.1150*Math.sin(i*Math.PI/9),.622] as const),.004,s.weld)
}
const eye=(k:Kit, parent:Object3D)=>k.make('Glass-eye rocket',parent,eyeRocket,[0,0,0],true)

const scale=.60, y=.168, pivotZ=.27, pitch=12*Math.PI/180
export function homing(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  k.make('Sledge shoe',left,f=>{
    shoe(f,.245,.66)
    for(const x of [-1,1]){
      f.at([x*.108,0,pivotZ],()=>f.plate([[-.045,.022],[.045,.022],[.020,.096],[-.020,.096]],.012,s.ink,{fillet:[0,0,.018,.018],bevel:.0025}),[0,Math.PI/2,0])
      if(f.near)f.facing([x*.114,.078,pivotZ],[x,0,0],()=>f.bolt(.011,s.steel,s.cream))
    }
  })
  const arm=new Group()
  arm.position.set(0,.078,pivotZ)
  left.add(arm)
  const sledge=k.make('Sledge',arm,f=>f.at([0,-.078,-pivotZ],()=>{
    // Two runners from a real sledge, with ash slats and a stop.
    for(const x of [-1,1])f.tube([[x*.092,.064,.30],[x*.092,.064,0],[x*.092,.066,-.30],[x*.092,.084,-.385],[x*.092,.120,-.420]],.0095,s.steel,{smooth:f.near})
    if(f.near)for(const z of [-.27,-.10,.10,.235])f.block([0,.076,z],[.215,.012,.036],s.ash,{bevel:.003})
    f.at([0,0,0],()=>{cradle(f,-.20,y,.118,.06,s.attack,.014);cradle(f,.12,y,.114,.06,s.attack,.014)})
    if(f.near)for(const e of [-1,1])f.rod([e*.118,.150,.12],[e*.118,.150,-.20],.0055,s.brass)
  }))
  const round=eye(k,sledge)
  round.position.set(0,y-.078,-.045-pivotZ)
  round.scale.setScalar(scale)
  k.anchors.charges=[round]
  k.mark(round,'exhaust',0,0,.75)
  k.mark(left,'muzzle',0,y+Math.sin(pitch)*(.60+pivotZ),pivotZ-Math.cos(pitch)*(.60+pivotZ))
  const ram=strut(k,left,'Sledge ram',.24,.011)

  k.make('Radar shoe',right,f=>{
    shoe(f,.30,.42)
    // Mast and motor.
    f.at([0,.024,0],()=>f.at([0,0,0],()=>f.turn([[0,.062],[.010,.062,s.ink],[.014,.040,s.ink],[.052,.036,s.attack],[.052,.026,s.steel],[.058,.026,s.steel],[.058,0,s.steel]]),[-Math.PI/2,0,0]))
    f.at([.088,.044,.110],()=>{
      f.turn([[-.058,0],[-.058,.024,s.ink],[-.050,.030,s.ink],[.040,.030,s.ink],[.046,.022,s.alloy],[.058,.022,s.alloy],[.058,0,s.alloy]])
      if(f.near)f.around(8,()=>f.block([.031,0,-.005],[.006,.004,.070],s.ink,{bevel:.001}))
    })
    if(f.near){
      f.tube([[.088,.052,.050],[.092,.070,.020],[.070,.062,-.020],[.040,.045,-.010]],.0062,s.attack,{smooth:true})
      f.at([-.095,.0265,.130],()=>f.serial(.066,.040,s.brass,s.ink,s.steel),[-Math.PI/2,0,0])
      f.at([-.100,.052,-.100],()=>handle(f,.010,.085,s.brass),[0,Math.PI/2,0])
    }
  })
  const neck=k.make('Radar neck',right,f=>{
    f.at([0,0,0],()=>f.turn([[-.060,.018],[.086,.018,s.bright],[.086,.024,s.steel],[.100,.024,s.steel],[.104,0,s.steel]]),[-Math.PI/2,0,0])
  },[0,.050,0],true)
  const dish=k.anchors.dish=k.make('Seeker dish',right,f=>{
    // A pressed stainless bowl with a rolled rim; the receiver stands on three wires.
    const n=f.near ? 8 : 3, bowl:Cut[]=[]
    for(let i=0;i<=n;i++){const t=i/n;bowl.push([.018-.098*(1-(1-t)**1)*t,.026+.150*t,s.attack])}
    f.turn([[.034,0],[.034,.026,s.ink],[.018,.026,s.ink],...bowl.slice(1),...arc(-.082,.180,.0045,1.4,-1.8,f.near ? 5 : 1,s.bright),...bowl.slice(1).reverse().map(([z,r])=>[z-.0035,Math.max(.012,r-.002),s.bright] as Cut),[.012,0,s.bright]],{wear:.6})
    f.around(3,()=>f.rod([.150,0,-.066],[.014,0,-.142],.0030,s.steel),.5)
    f.at([0,0,-.150],()=>f.turn([[-.014,0],[-.014,.014,s.brass],[-.004,.022,s.brass],[.012,.022,s.brass],[.018,.012,s.dark],[.018,0,s.dark]]))
    if(f.near)f.at([.050,.110,.004],()=>f.bolt(.010,s.steel),[0,0,0])
  },[0,.075,0],true)
  dish.rotation.order='YXZ'
  // A ruby lamp on the mast: dead glass until it has found someone.
  const lamp=k.anchors.lamp=k.make('Lock lamp',right,f=>f.ball(.0165,s.ruby,{steps:f.near ? 6 : 3}),[-.095,.062,.055],true)
  k.make('Lock lamp glass',right,f=>{
    f.at([0,0,0],()=>f.turn([[-.036,.012],[-.036,.020,s.brass],[-.012,.020,s.brass],[-.012,.0155,s.brass],[.004,.0155,s.glass],...arc(.004,0,.0155,Math.PI/2,0,4,s.glass)],{wear:0}),[-Math.PI/2,0,0])
  },[-.095,.062,.055])
  k.links.push({from:[-.56,.05,.18],to:[.54,.05,.18],r:.012,paint:s.rubber})
  k.animate=(seconds,fire=0,count=fire>0 ? 0 : 1,yaw)=>{
    const open=openness(k.act,fire), kick=thrown(k.act,fire)
    arm.rotation.x=pitch*open+.05*kick
    const c=Math.cos(arm.rotation.x), q=Math.sin(arm.rotation.x)
    ram(0,.040,.02,0,.078-c*.012+q*.19,pivotZ-c*.19-q*.012)
    // Folded, the bowl lies on its back like any bowl. It rises and looks about.
    const up=Math.max(open,yaw===undefined ? 0 : 1)
    neck.position.y=.050+.075*up
    dish.position.y=.082+.135*up
    dish.rotation.y=yaw ?? Math.sin(seconds*2.6)*(.18+.52*up)
    dish.rotation.x=1.50-1.28*up+.02*Math.sin(seconds*4.1)
    lamp.visible=yaw!==undefined || (open>.5 && Math.sin(seconds*26)>0)
    round.visible=count>0
  }
  k.animate(0)
}

export function seeker(k:Kit) {
  eye(k,k.root)
  k.mark(k.root,'exhaust',0,0,.75)
}
