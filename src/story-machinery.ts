import * as T from 'three'
import { libraryMaterial, metreUV } from './material-library'
import { storyHay } from './story-hay'
import { makeVehicle } from './vehicle'
import { bend, bolts, door, joint, ladder, lamp, louvres, mudguard, strip } from './machine-details'
import { Machined as Parts, settle, workWheel } from './machine-parts'
import { Parts as Plain, pivot, tau, red, dark, rubber, steel, ivory, yellow, type Point } from './story-machinery-parts'
import { makeSnowmobile, type DriverHero } from './story-machinery-snowmobile'
import { tiedSack } from './story-sack'
import { trailerCargo } from './story-errands'
import type { StoryId } from './story-book'
import type { Car, Tune, VehicleModel } from './types'

export type StoryTool='none'|'mower'|'rake'|'baler'|'wrapper'|'feed'|'haul'|'wood'|'snowmobile'
const equipment:Record<StoryId,StoryTool>={
  sheep:'none',mow:'mower',rake:'rake',bale:'baler',wrap:'wrapper',
  feed:'feed',rubbish:'haul',bonfire:'wood',snowmobile:'snowmobile',rally:'none'
}
export const storyTool=(id:StoryId)=>equipment[id]

const sides=[-1,1]
const blue=0x156e85
type Implement=Exclude<StoryTool,'none'|'snowmobile'>
type Ground=(x:number,z:number)=>number
export type TrailerAxle={pivot:T.Group,x:number,radius:number,width:number}
export type Baler={frame:T.Group,gate:T.Group,roll:T.Mesh}
type Rig=VehicleModel&{
  // Baler and wrapper take normalized work progress, trailers take a count.
  // A motion reset never discards cargo saved at the current checkpoint.
  setLoad:(value:number)=>void
  wrappingTable?:T.Group
  baler?:Baler
  haul?:ReturnType<typeof trailerCargo>
  feedAxle?:TrailerAxle
  woodAxle?:TrailerAxle
}

function markers(g:Parts,x:number,y:number,z:number) {
  for(const s of sides) {
    g.box(dark,[.38,.19,.030],[s*x,y,z+.010],.010)
    g.box(red,[.34,.157,.012],[s*x,y,z+.028],.003)
    for(const d of [-.13,0,.13])g.add(ivory,new T.BoxGeometry(.061,.158,.006)
      .rotateZ(.5*s).translate(s*x+d,y,z+.036))
    // A round lamp beside each board.
    g.bar(dark,.052,[s*(x-.27),y,z-.01],[s*(x-.27),y,z+.030],20)
    g.bar(0xe13623,.044,[s*(x-.27),y,z+.028],[s*(x-.27),y,z+.044],20,.038)
  }
}

function windrower(parent:T.Group,g:Parts) {
  g.bar(red,.075,[-1.04,.73,1.08],[1.04,.73,1.08],20)
  for(const s of sides)g.bar(dark,.095,[s*.30,.73,1.08],[s*.42,.73,1.08],20)
  const drums=sides.map(s=>{
    const x=1.04*s
    g.bar(red,.045,[0,.56,.08],[x*.92,.73,1.02],16)
    g.bar(steel,.050,[x,.22,1.08],[x,.77,1.08],18)
    g.oval(red,[.20,.115,.20],[x,.73,1.08])
    g.bar(dark,.125,[x,.61,1.08],[x,.67,1.08],24)
    // A tube keeps hands and coats away from the tines. Two castors carry each rotor.
    g.add(yellow,new T.TorusGeometry(1.055,.017,8,64).rotateX(Math.PI/2).translate(x,.52,1.08))
    for(let k=0;k<4;k++){
      const a=tau*(k+.5)/4, c=Math.cos(a), d=Math.sin(a)
      g.bar(dark,.014,[x+c*.16,.66,1.08+d*.16],[x+c*1.05,.525,1.08+d*1.05],10)
    }
    for(const d of sides){
      g.bar(dark,.020,[x+d*.20,.30,1.08],[x+d*.20,.13,1.13],12)
      g.bar(rubber,.105,[x+d*.20-.035,.105,1.15],[x+d*.20+.035,.105,1.15],26)
      g.bar(steel,.050,[x+d*.20-.040,.105,1.15],[x+d*.20+.040,.105,1.15],18)
    }
    g.bar(dark,.022,[x-.20,.30,1.08],[x+.20,.30,1.08],12)
    const wheel=new Parts()
    for(let i=0;i<9;i++){
      const angle=i*tau/9, dx=Math.cos(angle),dz=Math.sin(angle)
      wheel.bar(steel,.019,[dx*.12,.41,dz*.12],[dx*.94,.30,dz*.94],12)
      wheel.bar(red,.030,[dx*.10,.412,dz*.10],[dx*.26,.391,dz*.26],14)
      // Every holder bends into a coil and two springy fingers.
      for(const r of [.74,.85,.95])for(const q of [-.016,.016]){
        const px=dx*(r+q),pz=dz*(r+q)
        wheel.pipe(yellow,.0052,[[px,.315,pz],[px+.03*dz*s,.30,pz-.03*dx*s],[px+.055*dz*s,.18,pz-.055*dx*s],[px+.078*dz*s,.055,pz-.078*dx*s]],6)
      }
      for(const r of [.74,.85,.95])wheel.bar(dark,.024,[dx*(r-.030),.317,dz*(r-.030)],[dx*(r+.030),.309,dz*(r+.030)],12)
    }
    wheel.bar(red,.20,[0,.36,0],[0,.50,0],32,.165)
    wheel.bar(dark,.135,[0,.50,0],[0,.555,0],24,.12)
    for(let i=0;i<9;i++)wheel.bar(steel,.013,[.165*Math.cos((i+.5)*tau/9),.485,.165*Math.sin((i+.5)*tau/9)],[.165*Math.cos((i+.5)*tau/9),.512,.165*Math.sin((i+.5)*tau/9)],6)
    return wheel.finish(pivot(parent,'Rake rotor',x,0,1.08),'Spring tines')
  })
  return (angle:number)=>{drums.forEach((drum,i)=>{drum.rotation.y=angle*sides[i]})}
}

function mower(parent:T.Group,g:Parts) {
  // A bar with eight discs, a canvas over a tube frame, and curtains that keep the stones in.
  g.box(dark,[4.20,.055,.30],[0,.105,.72],.014)
  g.box(steel,[4.16,.022,.10],[0,.078,.585],.006)
  for(let i=0;i<8;i++) {
    const x=(i-3.5)*.52
    g.add(0x627482,new T.SphereGeometry(1,24,8,0,tau,0,Math.PI/2).scale(.205,.062,.205).translate(x,.128,.72))
    g.bar(steel,.045,[x,.165,.72],[x,.205,.72],18)
    for(const d of sides) {
      const a=i*.7+(d>0?0:Math.PI)
      g.add(steel,new T.BoxGeometry(.13,.006,.042).translate(.235,0,0).rotateY(a).translate(x,.112,.72))
    }
  }
  const hood:[number,number][]=bend([[.27,.30],[.34,.435],[.55,.505],[.98,.500],[1.20,.430],[1.285,.300]],14)
  g.profile(yellow,4.36,0,[...hood,...hood.map(([z,y]):[number,number]=>[z*.985+.012,y-.014]).reverse()],.002)
  for(const z of [.265,1.292])for(let i=0;i<11;i++)
    g.add(rubber,new T.BoxGeometry(.385,.245,.008).rotateY(.035*(i%2?1:-1)).rotateX(z<.5?.10:-.10).translate((i-5)*.396,.195,z))
  for(const s of sides) {
    g.profile(red,.030,s*2.185,[[.22,.10],[.24,.40],[.36,.50],[1.18,.50],[1.32,.38],[1.33,.10],[1.22,.045],[.34,.045]],.008)
    g.box(dark,[.06,.035,.92],[s*2.16,.030,.77],.012)
    g.bar(red,.045,[0,1,.19],[s*1.66,.545,.80],18)
    g.bar(steel,.022,[0,.9,.19],[s*1.09,.55,.84],14)
    g.pipe(dark,.016,[[s*.10,.98,.22],[s*.40,.93,.36],[s*.70,.72,.55],[s*.78,.56,.70]],12)
    for(let i=1;i<=4;i++){
      g.box(red,[.060,.040,.90],[s*.405*i,.522,.74],.012)
      bolts(g,[s*.405*i,.542,.42],[s*.405*i,.542,1.06],3,[0,1,0],.012)
    }
  }
  g.box(red,[4.30,.095,.095],[0,.565,.60],.018)
  for(const s of sides)g.bar(dark,.060,[s*2.15,.565,.60],[s*2.19,.565,.60],18)
  g.box(red,[.62,.30,.36],[0,.66,.60],.035)
  g.box(red,[.30,.26,.30],[-1.98,.60,.72],.035)
  g.bar(yellow,.062,[0,.66,.02],[0,.66,.42],22)
  markers(g,1.75,.42,1.318)
  const drive=new Parts()
  drive.bar(steel,.060,[-.43,0,0],[.43,0,0],20)
  for(const s of sides)drive.bar(dark,.135,[s*.36,0,0],[s*.41,0,0],28)
  for(let i=0;i<6;i++)drive.add(dark,new T.BoxGeometry(.80,.075,.012).translate(0,.095,0).rotateX(i*tau/6))
  const roller=drive.finish(pivot(parent,'Deck roller',0,.6,.87),'Power takeoff')
  return (angle:number)=>{roller.rotation.x=angle}
}

const trailerTyre={x:1.11,radius:.395,width:.25}

function wheels(parent:T.Group,g:Parts,z:number) {
  const {x:halfTrack,radius,width}=trailerTyre
  const tyre=new Parts()
  g.box(dark,[2*halfTrack-.20,.085,.085],[0,radius,z],.012)
  for(const s of sides) {
    const x=halfTrack*s
    g.bar(dark,.060,[s*(halfTrack-.16),radius,z],[s*(halfTrack-.06),radius,z],20)
    for(let i=0;i<4;i++)g.box(dark,[.060,.012,.86-i*.16],[s*.80,radius+.055+i*.014,z],.003)
    tyre.aside(x,()=>workWheel(tyre,radius,width,ivory,26))
    mudguard(g,dark,x,.31,radius,z,.455,14,166,s)
  }
  // The axle follows the drawbar. Only the mesh beneath it spins.
  const axle=pivot(parent,'Trailer axle',0,radius,z)
  return {pivot:axle,tyre:tyre.finish(axle,'Trailer wheels')}
}

function baler(parent:T.Group,g:Parts) {
  // The chamber: belts on rollers between two pressed sides, as the makers draw it.
  g.bar(dark,.715,[-.782,1.276,1.75],[.782,1.276,1.75],48)
  for(let i=0;i<5;i++)for(let k=0;k<15;k++)g.add(k%5===2?0x3e4854:rubber,new T.BoxGeometry(.262,.014,.172).translate((i-2)*.292,0,.735)
    .rotateX(-tau*k/26-.05).translate(0,1.276,1.75))
  const gate=pivot(parent,'Baler gate',0,.802,2.555)
  const panel=new Parts()
  panel.box(red,[1.48,.44,.060],[0,.22,.03],.022)
  panel.box(red,[1.30,.16,.040],[0,.315,.065],.016)
  for(const s of sides)panel.box(red,[.075,.40,.060],[s*.52,.21,.075],.016)
  for(let i=0;i<3;i++)panel.box(ivory,[1.20,.012,.010],[0,.10+i*.034,.066],.003)
  // The triangle of everything slow.
  for(const [hex,r,z] of [[0xe13623,.185,.100],[yellow,.128,.108]] as const)
    panel.front(hex,.010,z,[0,1,2].map(i=>[r*Math.sin(tau*i/3),.262+r*Math.cos(tau*i/3)]),.002)
  panel.box(steel,[1.44,.030,.050],[0,.020,.055],.008)
  panel.finish(gate,'Baler tailboard')
  for(const s of sides) {
    const x=s*.825
    const side:[number,number][]=[[.80,.72],[.80,1.46],[.90,1.74],[1.16,1.96],[1.46,2.08],[1.78,2.105],[2.10,2.03],[2.36,1.86],[2.53,1.60],[2.60,1.30],[2.57,.76]]
    g.profile(red,.120,x,side,.030)
    // A pressed ring stiffens the side. Inside it sit the bearings of the rollers and the chain case.
    g.round(red,[[.885,.66],[.915,.645],[.925,.61],[.915,.575],[.890,.56]],56,s)
    g.aside(0,()=>{for(let i=0;i<9;i++){
      const a=tau*i/9,y=1.38+.61*Math.cos(a),z=1.732+.61*Math.sin(a)
      g.bar(dark,.052,[s*.890,y,z],[s*.945,y,z],20)
      g.bar(steel,.022,[s*.940,y,z],[s*.958,y,z],6)
    }})
    door(g,red,s*.892,s,[1.10,1.66],[1.44,2.02],1)
    g.profile(dark,.075,s*.945,bend([[1.02,.80],[.96,1.05],[1.08,1.26],[1.30,1.22],[1.36,.98],[1.22,.80]],14),.020)
    g.bar(steel,.034,[s*1.00,1.42,1.19],[s*1.00,1.12,2.08],16)
    g.bar(dark,.056,[s*1.00,1.24,1.72],[s*1.00,1,2.417],22)
    g.bar(yellow,.060,[s*1.00,1.25,1.70],[s*1.00,1.225,1.76],22)
    g.pipe(dark,.013,[[s*1.02,1.10,2.20],[s*1.06,1.35,1.95],[s*1.00,1.70,1.60],[s*.90,1.98,1.36],[s*.40,1.90,.98]],16)
    g.bar(dark,.028,[s*.73,.36,.57],[s*.732,.8,.949],14)
    g.box(ivory,[.006,.075,.34],[s*.891,1.90,1.66],.001)
    lamp(g,[s*.70,2.00,2.42],1,.050)
  }
  g.box(red,[1.50,.14,.62],[0,2.075,1.72],.040)
  for(let i=0;i<3;i++)g.box(red,[1.30,.030,.070],[0,2.150,1.52+i*.20],.010)
  g.box(red,[1.52,.52,.20],[0,1.34,.86],.040)
  louvres(g,[0,1.36,.745],.86,.26,5,'z',-1,dark)
  ladder(g,-.60,.60,1.14,.70,.30,3,-1)
  g.bar(yellow,.062,[0,.66,.10],[0,.72,.72],22)
  g.box(dark,[.36,.32,.30],[0,.78,.80],.030)
  for(let i=0;i<5;i++)g.bar(steel,.050,[-.70,.63,.952+i*.371],[.70,.63,.952+i*.371],18)
  markers(g,.616,.69,2.64)
  const pickup=new Parts()
  pickup.bar(dark,.075,[-.88,0,0],[.88,0,0],18)
  for(const s of sides)pickup.bar(yellow,.190,[s*.86,0,0],[s*.90,0,0],30)
  for(let i=0;i<5;i++) {
    const a=i*tau/5, c=Math.cos(a), d=Math.sin(a)
    pickup.bar(dark,.017,[-.86,.155*c,.155*d],[.86,.155*c,.155*d],10)
    for(let k=0;k<13;k++)pickup.bar(steel,.0048,[(k-6)*.135,.155*c,.155*d],[(k-6)*.135,.265*Math.cos(a-.16),.265*Math.sin(a-.16)],6)
  }
  for(let k=0;k<12;k++)g.profile(red,.012,(k-5.5)*.135,bend([[.36,.17],[.29,.30],[.36,.46],[.54,.52],[.74,.52]],8).concat(bend([[.74,.505],[.54,.503],[.375,.448],[.307,.30],[.375,.17]],8)),0)
  const reel=pickup.finish(pivot(parent,'Grass pickup',0,.292,.54),'Baler reel')
  const {roll,loose}=bareHay(parent)
  roll.position.set(0,1.587,2.186)
  return {
    press:{frame:parent,gate,roll},
    turn:(angle:number)=>{reel.rotation.x=angle},
    setLoad:(progress:number,motion=true)=>{
      roll.visible=progress>0
      roll.geometry.setDrawRange(0,progress<1?loose:Infinity)
      roll.scale.set(1,progress||1,progress||1)
      roll.rotation.x=motion ? -progress*tau*2 : 0
    }
  }
}

function bareHay(parent:T.Group) {
  const {shape,loose}=storyHay()
  shape.scale(.89,.83,.83)
  const roll=new T.Mesh(shape,new T.MeshStandardMaterial({vertexColors:true,roughness:.85}))
  roll.name='Wound hay'
  parent.add(roll)
  return {roll,loose}
}

function wrapTable(parent:T.Group,g:Parts) {
  const center=pivot(parent,'Wrapping table',0,1.36,1.75)
  bareHay(center)
  const rings=80,segments=36
  const skin=new T.CylinderGeometry(.625,.625,1.42,segments,rings,true).rotateZ(Math.PI/2)
  // Index rings along X, so the moving edge follows the spool from left to
  // right instead of peeling the film off around the circumference.
  const indices:number[]=[]
  for(let i=0;i<rings;i++)for(let j=0;j<segments;j++) {
    const a=i*(segments+1)+j,b=a+segments+1
    indices.push(a,b,a+1,b,b+1,a+1)
  }
  skin.setIndex(indices)
  const plastic=(tint:string)=>new T.MeshPhysicalMaterial({vertexColors:true,color:tint,roughness:.30,clearcoat:.6,clearcoatRoughness:.18})
  // Film pulls tight over hay: shallow folds that run round the bale.
  const folds=skin.attributes.position,flat=skin.attributes.normal
  for(let i=0;i<folds.count;i++) {
    const x=folds.getX(i),a=Math.atan2(folds.getY(i),folds.getZ(i)),dent=.006*Math.sin(x*61+Math.sin(a*3)*1.7)+.004*Math.sin(x*23+a*5)
    const k=1-Math.abs(dent)/.625
    folds.setXYZ(i,x,folds.getY(i)*k,folds.getZ(i)*k)
    flat.setX(i,-9*dent)
  }
  skin.normalizeNormals()
  const film=new Plain()
  film.add(0xfffcea,skin)
  const sheet=film.finish(center,'Bale film',plastic('#f4f6f2'))
  const tape=new Plain()
  tape.add(0x159faa,new T.CylinderGeometry(.63,.63,.086,48,1,true).rotateZ(Math.PI/2))
  const band=tape.finish(center,'Film seal',plastic('#ffffff'))
  const dispenser=new Parts()
  dispenser.box(blue,[.078,.071,.32],[0,-.456,.766],.012)
  dispenser.box(blue,[.081,.92,.092],[0,0,.894],.014)
  dispenser.box(blue,[.078,.071,.20],[0,.445,.80],.012)
  dispenser.bar(steel,.022,[0,-.434,.78],[0,.440,.78],14)
  dispenser.bar(ivory,.098,[0,-.345,.78],[0,.354,.78],36)
  dispenser.bar(0x3e4854,.040,[0,-.372,.78],[0,.380,.78],20)
  for(const y of [-.36,.366])dispenser.bar(dark,.108,[0,y-.008,.78],[0,y+.008,.78],32)
  // Two ribbed rollers stretch the film before it reaches the bale.
  for(const x of [-.055,.055])dispenser.bar(steel,.030,[x,-.40,.665],[x,.40,.665],18)
  dispenser.pipe(dark,.012,[[.05,-.40,.90],[.09,-.1,.96],[.05,.30,.93],[0,.44,.86]],12)
  const carriage=dispenser.finish(pivot(parent,'Film carriage',0,1.36,1.75),'Film spool')
  g.box(blue,[1.85,.104,.122],[0,.89,2.642],.016)
  for(const s of sides) {
    g.bar(dark,.120,[-.80,.697,1.75+s*.366],[.80,.697,1.75+s*.366],32)
    for(const d of sides)g.bar(steel,.036,[d*.80,.697,1.75+s*.366],[d*.88,.697,1.75+s*.366],16)
    for(let i=0;i<4;i++)g.bar(rubber,.128,[(i-1.5)*.42-.09,.697,1.75+s*.366],[(i-1.5)*.42+.09,.697,1.75+s*.366],32)
    g.box(blue,[.070,.070,1.86],[s*.785,.760,1.75],.012)
    g.box(blue,[.10,.76,.12],[s*.86,1.02,1.72],.016)
    g.bar(dark,.105,[s*.80,1.36,1.75],[s*.905,1.36,1.75],28)
    g.bar(steel,.060,[s*.706,1.36,1.75],[s*.925,1.36,1.75],22)
    bolts(g,[s*.905,1.29,1.75],[s*.905,1.43,1.75],2,[s,0,0],.014)
    g.pipe(dark,.013,[[s*.70,.60,.90],[s*.92,.72,1.10],[s*.94,1.00,1.52],[s*.90,1.28,1.68]],14)
  }
  // An arm in front lifts the bale on; its cylinder lies beside the drawbar.
  g.bar(dark,.046,[-.40,.60,.70],[-.40,.74,1.36],20)
  g.bar(steel,.026,[-.40,.74,1.36],[-.40,.78,1.56],14)
  g.box(dark,[.30,.26,.24],[.42,.72,.86],.030)
  markers(g,.675,.612,2.691)
  function setLoad(progress:number,motion=true) {
    const f=T.MathUtils.clamp(progress,0,1)
    center.rotation.x=motion?f*tau*2:0
    sheet.geometry.setDrawRange(0,Math.round(f*rings)*segments*6)
    band.visible=f>.52
    carriage.position.x=(f-.5)*1.42
  }
  return {wrappingTable:center,setLoad}
}

function trailer(parent:T.Group,g:Parts,tool:'feed'|'wood'|'haul') {
  const feed=tool==='feed',depth=feed?3.86:2.15
  const front=.925,back=front+depth,mid=(front+back)/2
  const color=feed ? red : blue
  // A folded bed on two rails with bearers; sides on stakes, a latch at every corner, ropes hooked underneath.
  for(const s of sides)g.box(dark,[.075,.11,depth+.16],[s*.42,.50,mid],.010)
  for(let i=0;i<=5;i++)g.box(dark,[1.80,.055,.070],[0,.575,front+.10+(depth-.2)*i/5],.008)
  for(const s of sides) {
    const x=s*.92
    g.box(color,[.040,.190,depth],[x+s*.020,.600,mid],.010)
    g.box(color,[.115,.030,depth],[x,.695,mid],.008)
    g.box(color,[.080,.026,depth],[x,.512,mid],.006)
    for(let i=0;i<=4;i++){
      const z=front+.03+(depth-.06)*i/4
      g.box(steel,[.052,feed?.41:.61,.052],[x+s*.045,feed?.789:.878,z],.006)
      bolts(g,[x+s*.071,.60,z],[x+s*.071,.66,z],2,[s,0,0],.010)
    }
    for(const y of (feed?[.959]:[.776,.93,1.085])) {
      g.box(color,[.034,.128,depth-.01],[x,y,mid],.010)
      g.box(color,[.016,.060,depth-.10],[x+s*.020,y,mid],.006)
    }
    for(let i=0;i<4;i++)g.pipe(steel,.0065,[[x+s*.045,.515,front+.30+(depth-.6)*i/3-.04],[x+s*.075,.480,front+.30+(depth-.6)*i/3-.02],[x+s*.075,.480,front+.30+(depth-.6)*i/3+.02],[x+s*.045,.515,front+.30+(depth-.6)*i/3+.04]],8)
    // Hooks that hold the end boards.
    for(const z of [front+.02,back-.02]) {
      g.box(steel,[.020,.055,.100],[x+s*.030,feed?.72:1.02,z],.005)
      g.bar(steel,.010,[x+s*.040,(feed?.72:1.02)-.05,z],[x+s*.040,(feed?.72:1.02)+.05,z],9)
    }
  }
  for(const z of [front,back]){
    g.box(color,[1.86,.215,.050],[0,.655,z],.012)
    g.box(color,[1.60,.080,.020],[0,.655,z+(z===front?-.030:.030)],.008)
    if(!feed)for(const y of [.873,1.036]) {
      g.box(color,[1.846,.128,.040],[0,y,z],.010)
      g.box(color,[1.60,.055,.014],[0,y,z+(z===front?-.024:.024)],.005)
    }
  }
  const floor=new T.Mesh(metreUV(new T.BoxGeometry(1.80,.034,depth-.06).translate(0,.632,mid)),libraryMaterial('planks',{turn:Math.PI/2}))
  floor.name='Trailer floor'
  parent.add(floor)
  markers(g,.691,.636,back+.058)
  // The round lamps beside the boards (markers).
  const rear:VehicleModel['lamps']['rear']=[.691-.27,.636,back+.058+.044]
  const loads:T.Object3D[]=[]
  if(feed){
    const {roll:bale}=bareHay(parent)
    // Darken the compressed lower stalks so each roll reads separately even
    // against bright snow when the real-time shadow map is off.
    const {position,color}=bale.geometry.attributes
    for(let i=0;i<position.count;i++){
      const k=.21+.79*T.MathUtils.smoothstep(position.getY(i),.11,.5)
      color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k)
    }
    for(let i=0;i<3;i++) {
      const roll=i?bale.clone():bale
      roll.name='Winter hay'
      // Stagger the bindings so the three loads can be counted from behind.
      roll.position.set(i===1?-.09:.06,1.265,front+.672+1.257*i)
      roll.rotation.y=(i-1)*.038
      if(i)parent.add(roll)
      loads.push(roll)
    }
  } else if(tool==='haul'){
    // Two and two along the rails, and the last one lies in the hollow on top.
    for(let i=0;i<5;i++){
      const sack=tiedSack(i)
      sack.name='Tied sack'
      // Keep the origin at the trailer floor for the landing animation.
      sack.geometry.translate(i<4?sides[i%2]*.44:0,i<4?.66:1.24,front+(i<4?.58+.98*(i>>1):1.07))
      parent.add(sack)
      loads.push(sack)
    }
  } else for(let i=0;i<2;i++){
    const load=new Parts()
    const x=sides[i]*.417
    for(let j=0;j<6;j++){
      const y=.723+.133*j
      const offset=x+.043*Math.sin(j*23+i)
      const z=mid+.075*Math.sin(j*1.8+i)
      load.box(j%2?0xeeb773:0xcb864d,[.737,.129,1.817],[offset,y,z],.012)
      load.box(0xf7d19b,[.727,.117,.007],[offset,y,z+.909])
    }
    for(const side of sides)load.box(dark,[.808,.817,.063],[x,1.056,mid+side*.595],.018)
    loads.push(load.finish(parent,'Clean timber',new T.MeshStandardMaterial({vertexColors:true,roughness:.82})))
  }
  return {
    setLoad:(count:number)=>{loads.forEach((load,i)=>{load.visible=i<count})},
    haul:feed?undefined:trailerCargo(loads,tool),
    rear,
  }
}

function contact(parent:T.Group,width:number,length:number,z:number,opacity:number) {
  const plane=new T.PlaneGeometry(width*1.45,length*1.56,12,12)
  const uv=plane.getAttribute('uv')
  const rgba=new T.BufferAttribute(new Float32Array(uv.count*4),4)
  for(let i=0;i<uv.count;i++){
    const d=Math.hypot((uv.getX(i)*2-1)**2,(uv.getY(i)*2-1)**2)
    rgba.setXYZW(i,.02,.03,.045,opacity*(1-T.MathUtils.smoothstep(d,.15,.9)))
  }
  plane.setAttribute('color',rgba)
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,toneMapped:false,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2})
  const shadow=new T.Mesh(plane,mat)
  shadow.name='Implement shadow'
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(0,.024,z)
  shadow.renderOrder=-2
  parent.add(shadow)
}

function hitch(model:VehicleModel,tool:Implement,ground?:Ground) {
  const trailerRig=tool==='wood'||tool==='feed'||tool==='haul'
  const wide=tool==='rake'||tool==='mower'
  const z=tool==='wood'?2.502:tool==='haul'?2.025:2.11
  const coupling=tool==='wood'?.324:tool==='haul'?.43:.578
  const beam=new Parts()
  beam.box(dark,[.085,.050,.46],[0,coupling-.045,z-.24],.012)
  beam.bar(steel,.026,[0,coupling-.10,z],[0,coupling+.10,z],16)
  beam.bar(steel,.046,[0,coupling+.085,z],[0,coupling+.105,z],18)
  beam.pipe(steel,.007,[[0,coupling+.10,z],[.05,coupling+.16,z],[.09,coupling+.09,z-.04],[.06,coupling+.01,z-.10]],10)
  beam.finish(model.root,'Tow pin')
  const arm=pivot(model.root,'Drawbar',0,coupling,z)
  const parent=pivot(arm,'Farm implement',0,-coupling)
  const g=new Parts()
  for(const s of sides){
    g.bar(dark,.046,[s*.03,coupling,.05],[s*(wide?.44:.69),.524,wide?.616:1.044],18)
    if(wide)g.bar(red,.038,[s*.275,.54,-.083],[0,.975,.187],16)
  }
  // The eye of the drawbar, its spring, a parking jack and the cables for the lamps.
  g.add(steel,new T.TorusGeometry(.058,.021,12,30).rotateX(Math.PI/2).translate(0,coupling,0))
  g.box(dark,[.13,.10,.18],[0,coupling,.16],.020)
  g.pipe(dark,.009,[[.06,coupling+.04,-.10],[.10,coupling+.13,.06],[.14,coupling+.05,.30],[.26,.56,.70]],14)
  if(wide)g.bar(steel,.040,[0,.93,-.255],[0,.984,.24],18)
  else {
    g.bar(steel,.030,[.20,coupling-.22,.42],[.20,coupling+.20,.42],16)
    g.bar(dark,.042,[.20,coupling-.08,.42],[.20,coupling+.15,.42],18)
    g.box(dark,[.15,.014,.15],[.20,coupling-.225,.42],.004)
    g.bar(steel,.008,[.20,coupling+.20,.42],[.31,coupling+.215,.42],9)
    if(tool!=='feed'&&tool!=='wood'&&tool!=='haul')for(const s of sides)g.box(blue,[.10,.12,2.118],[s*.78,.52,1.802],.014)
    if(tool!=='feed'&&tool!=='wood'&&tool!=='haul')for(let i=0;i<4;i++)g.box(blue,[1.60,.08,.08],[0,.52,.82+i*.65],.012)
  }
  const axle=tool==='feed'?3.002:trailerRig?2.112:1.755
  const wheelset=wide ? undefined : wheels(parent,g,axle)
  const tyre=wheelset?.tyre
  let turn:((a:number)=>void)|undefined
  let setLoad:((value:number,motion:boolean)=>void)|undefined
  let wrappingTable:T.Group|undefined
  let press:Baler|undefined
  let haul:Rig['haul']
  if(trailerRig){
    const bed=trailer(parent,g,tool)
    ;({setLoad,haul}=bed)
    model.lamps.tow={frame:parent,rear:bed.rear}
  }
  else if(tool==='wrapper')({wrappingTable,setLoad}=wrapTable(parent,g))
  else if(tool==='mower')turn=mower(parent,g)
  else if(tool==='rake')turn=windrower(parent,g)
  else ({turn,setLoad,press}=baler(parent,g))
  setLoad?.(0,true)
  g.finish(parent,'Equipment frame')
  settle(model.root,['Trailer wheels','Spring tines','Power takeoff','Baler reel'])
  if(!wide)contact(parent,2.36,tool==='feed'?3.86:2.16,axle,.49)
  const point=new T.Vector3()
  let travel=0,angle=0,animate=true,load=0
  const reset=model.resetMotion,update=model.update
  model.resetMotion=()=>{
    reset?.()
    travel=angle=0
    arm.rotation.set(0,0,0)
    turn?.(0)
    if(tyre)tyre.rotation.x=0
  }
  model.update=(dt,speed,steer,brake,boost,motion=true,twist,rpm)=>{
    update(dt,speed,steer,brake,boost,motion,twist,rpm)
    if(animate!==motion){animate=motion;setLoad?.(load,animate)}
    if(!motion){
      angle=0
      turn?.(0)
    } else if(dt>0){
      angle=(angle+Math.min(10,Math.abs(speed)*1.34)*dt)%tau
      turn?.(angle)
    }
    if(!tyre)return
    travel=(travel-speed*dt/trailerTyre.radius)%tau
    tyre.rotation.x=travel
    const yaw=steer*Math.min(.36,Math.abs(speed)*.056)*Math.sign(speed)
    if(!motion)arm.rotation.y=0
    else if(dt>0)arm.rotation.y+=(yaw-arm.rotation.y)*-Math.expm1(-dt*Math.min(5,Math.abs(speed)*1.4))
    if(ground) {
      // Resolve the second contact plane at the towed axle, pivoting at the pin.
      point.set(Math.sin(arm.rotation.y)*axle,0,z+Math.cos(arm.rotation.y)*axle)
        .applyQuaternion(model.root.quaternion).add(model.root.position)
      arm.rotation.order='YXZ'
      arm.rotation.x=T.MathUtils.clamp(Math.atan2(point.y-.023-ground(point.x,point.z),axle),-.33,.33)
    }
  }
  function loadTool(value:number) {
    if(value===load)return
    load=value
    // A parked demonstration can turn the tines independently of travel.
    if(tool==='rake')turn?.(value*tau)
    setLoad?.(value,animate)
  }
  const rig={wrappingTable,baler:press,haul,setLoad:loadTool}
  if(!wheelset || (tool!=='feed' && tool!=='wood'))return rig
  const contactAxle={pivot:wheelset.pivot,...trailerTyre}
  return tool==='feed' ? {...rig,feedAxle:contactAxle} : {...rig,woodAxle:contactAxle}
}

export function makeStoryVehicle(car:Car,tune:Tune,tool:StoryTool,ground?:Ground,driverHero?:DriverHero):Rig {
  const model=tool==='snowmobile' ? makeSnowmobile(tune,ground,driverHero) : makeVehicle(car,tune)
  const rig=tool==='none'||tool==='snowmobile' ? {setLoad:()=>{}} : hitch(model,tool,ground)
  return Object.assign(model,rig)
}
