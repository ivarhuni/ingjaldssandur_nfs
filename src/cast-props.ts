import * as T from 'three'
import { castMaterial, columns, Sculpt, type P } from './cast-kit'
import { signOf, type Side } from './cast-body'
import { perform, type Gesture } from './cast-acts'
import { neutral, type CastFigure } from './cast-figure'
import type { Kolla } from './kolla-ghost'

// What the cast carries. Each prop is one mesh in the cast's own material,
// drawn in centimetres around the joint it hangs on.
type One='prop'
class Prop extends Sculpt<One> {
  constructor() {super(['prop'])}
  mesh(name:string,material:T.Material) {
    const g=this.geometry()
    g.deleteAttribute('skinIndex')
    g.deleteAttribute('skinWeight')
    const mesh=new T.Mesh(g,material)
    mesh.name=name
    mesh.castShadow=true
    return mesh
  }
}
const on=(mesh:T.Mesh,parent:T.Object3D,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{
  mesh.position.set(x,y,z)
  mesh.rotation.set(rx,ry,rz)
  parent.add(mesh)
  return mesh
}

/**
 * Puts something in a hand, so that it stands right while that hand does one
 * gesture: a flag upright during 'flag', a mug level during 'toast'. It stays
 * in the hand for everything else. turn and at are in the figure's own frame.
 */
export function grip<O extends T.Object3D>(figure:CastFigure,object:O,during:Gesture,{side='R',turn=[0,0,0],at=[0,0,0],mouth=false}:
  {side?:Side,turn?:P,at?:P,/** The top of it leans to the mouth. */mouth?:boolean}={}):O {
  figure.pose(perform(figure,[{do:during,t:-9,arm:side}],0))
  const hand=figure.joint(('hand'+side) as 'handL'), head=figure.joint('head'), hs=figure.look.build.head??1
  const palm=new T.Vector3(-signOf(side)*.024,-.078,.006), from=palm.clone().applyQuaternion(hand.quaternion).add(hand.position)
  const stand=new T.Quaternion().setFromEuler(new T.Euler(...turn,'YXZ'))
  if(mouth) {
    const lips=new T.Vector3(0,.056*hs,.14*hs).applyQuaternion(head.quaternion).add(head.position)
    stand.premultiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),lips.sub(from).normalize()))
  }
  object.quaternion.copy(hand.quaternion).invert().multiply(stand)
  object.position.copy(palm).add(new T.Vector3(...at).applyQuaternion(object.quaternion))
  hand.add(object)
  const still=neutral()
  figure.plant(still)
  figure.pose(still)
  return object
}
/** The small things people hold, each ready for its own gesture. */
export const held={
  /** Mummi Sigurvins at the finish line: 'speak'. */
  microphone(figure:CastFigure,material:T.Material) {
    const p=new Prop()
    p.loft([{y:-9,rx:1.5,rz:1.5},{y:2,rx:1.9,rz:1.9},{y:6,rx:2.2,rz:2.2}],columns(8),(i,row)=>row?0xffc21a:i%4?0x232a3a:0x343d52,'prop','both')
    p.ball([0,9,0],[3.5,3.7,3.5],(i,row)=>(i+row)%2?0xc3ced6:0x8796a3,'prop',8,5)
    return grip(figure,p.mesh('Microphone',material),'speak',{mouth:true})
  },
  /** Adda Langamma's handset with its talk lamp: 'speak'. */
  handset(figure:CastFigure,material:T.Material) {
    const p=new Prop(), box=(y:number)=>({y,rx:3.4,rz:2.2})
    p.loft([box(-8),box(-7.4),box(5.4),{y:6.4,rx:2.8,rz:1.7}],[45,135,225,315],(i)=>i===2?0x2b3a4a:0x1a2430,'prop','both')
    for(const y of [3.4,2.1,.8])p.ribbon((u,v)=>[u,v,-1.75],[[-1.7,y],[1.7,y]],.6,0x93a5b0,'prop')
    p.ball([1.3,4.9,-1.4],[.8,.8,.7],0xff3b2f,'prop',6,3)
    p.tube([[-1.4,6,0],[-1.4,14.5,0]],[[.5,.5],[.35,.35]],0x11161e,'prop',4)
    return grip(figure,p.mesh('Handset',material),'speak',{mouth:true,at:[0,-.01,-.005]})
  },
  /** Cocoa, or whatever Siggi has in the pot: 'toast'. */
  mug(figure:CastFigure,material:T.Material,tint=0xe0453a) {
    const p=new Prop()
    p.loft([{y:-4.6,rx:3.6,rz:3.6},{y:4.6,rx:4,rz:4}],columns(10),i=>i%5===2?0xfff1cb:tint,'prop','bottom')
    p.loft([{y:3.4,rx:3.5,rz:3.5},{y:3.5,rx:3.4,rz:3.4}],columns(10),0x6b3d26,'prop','top')
    p.tube([[0,3,3.8],[0,2.6,6.6],[0,-2.4,6.6],[0,-3,3.7]],[[.8,.8],[.8,.8],[.8,.8],[.8,.8]],tint,'prop',4,[1,0,0])
    return grip(figure,p.mesh('Mug',material),'toast',{at:[0,.02,.0]})
  },
  /** What Kristján Guðmunds was doing on Háls in the fog: 'toast'. */
  milk(figure:CastFigure,material:T.Material) {
    const p=new Prop(), box=(y:number,k=1)=>({y,rx:5.2*k,rz:5.2*k})
    p.loft([box(-9),box(-2),box(3),box(9)],[45,135,225,315],(_,row)=>row===1?0x2f7fc4:0xf7f9fb,'prop','both')
    p.surface([[-3.6,9,-3.6],[3.6,9,-3.6],[3.6,9,3.6],[-3.6,9,3.6],[-3.6,13,0],[3.6,13,0],[-3.6,15,0],[3.6,15,0]],
      [[3,2,5,0xf7f9fb],[3,5,4,0xf7f9fb],[1,0,4,0xdfe8ee],[1,4,5,0xdfe8ee],[0,3,4,0xdfe8ee],[2,1,5,0xdfe8ee],[4,5,7,0x2f7fc4],[4,7,6,0x2f7fc4]],'prop')
    for(const [x,y,r] of [[-1.2,.8,1.7],[1.6,-.3,1.2]])p.ball([x,y,3.7],[r,r*.8,.5],0x18202f,'prop',7,3)
    return grip(figure,p.mesh('Carton of milk',material),'toast',{at:[0,.03,.03]})
  },
  /** Gauja's: 'carry' with the left arm. */
  clipboard(figure:CastFigure,material:T.Material) {
    const p=new Prop(), sheet=(z:number)=>(x:number,y:number):P=>[x,y,z], board=[[-11,-15],[11,-15],[11,15],[-11,15]] as const
    p.plate(sheet(0),board,0x8a5a34,'prop')
    p.plate(sheet(-.5),board.map(([x,y])=>[x*.9,y*.92-.6] as const),0xfff8e6,'prop')
    for(const y of [8,4,0,-4,-8])p.ribbon(sheet(-.7),[[-7,y],[y===-8?1:7,y]],.8,0x8fb2c8,'prop')
    p.ball([0,14.4,-.8],[3.4,1.5,1],0xb5c8ce,'prop',6,3)
    return grip(figure,p.mesh('Clipboard',material),'carry',{side:'L',turn:[-.9,0,0],at:[.04,.09,.0]})
  },
  /** Mummi's: any hand, best in 'toast' or at his side. */
  wrench(figure:CastFigure,material:T.Material) {
    const p=new Prop(), steel=0xb9c6ce, dark=0x7d8d98
    p.tube([[0,-9,0],[0,12,0]],[[1.2,.6],[1.4,.7]],steel,'prop',4)
    for(const s of [1,-1])p.tube([[0,11,0],[s*3,14,0],[s*2.6,18.4,0]],[[1.5,.8],[1.5,.8],[.9,.7]],s>0?steel:dark,'prop',4)
    p.ball([0,-10,0],[2.4,2.4,.8],dark,'prop',8,3)
    return grip(figure,p.mesh('Wrench',material),'toast')
  },
  /** The starting flag, or any other pole, upright over the head: 'flag'. It comes down when the act ends. */
  flag<O extends T.Object3D>(figure:CastFigure,flag:O) {return grip(figure,flag,'flag',{turn:[0,-.5,0],at:[0,-.14,0]})},
  /** A stick of chalk for the Racers' List: 'chalk'. */
  chalk(figure:CastFigure,material:T.Material) {
    const p=new Prop()
    p.tube([[0,-2,0],[0,6,0]],[[.75,.75],[.65,.65]],0xfffdf4,'prop',6)
    return grip(figure,p.mesh('Chalk',material),'chalk',{turn:[1.3,0,0],at:[0,.04,0]})
  },
}

/** Dark glasses on the nose (up 0) or pushed up into the hair (up 1). */
export function sunglasses(figure:CastFigure,material:T.Material,frame=0x2a1f33,glass=0x5c2a4d) {
  const p=new Prop(), seen=figure.look.build.head??1, on=(lift:number)=>(x:number,y:number):P=>[x,y,13.4+lift-.052*x*x]
  for(const s of [1,-1]) {
    const lens=[[1.3,2.2],[4.4,2.8],[8.6,2.5],[10,1.1],[8.8,-1.6],[5.6,-2.7],[2.4,-1.8]] as const
    p.plate(on(.1),lens.map(([x,y])=>[s*(x-5.4)*1.14+s*5.4,y*1.22] as const),frame,'prop')
    p.plate(on(.4),lens.map(([x,y])=>[s*x,y] as const),glass,'prop')
    p.plate(on(.6),[[s*3,1.8],[s*5.6,2],[s*4.2,-.6],[s*2.8,-.4]],0xd98fb4,'prop')
    p.tube([[s*10.4,1.6,7.8],[s*13.6,1.4,3.6],[s*14,.4,-2.6]],[[.5,.9],[.5,.8],[.4,.7]],frame,'prop',4,[1,0,0])
  }
  p.ribbon(on(.5),[[-1.9,1.5],[0,2],[1.9,1.5]],.9,frame,'prop')
  const mesh=p.mesh('Sunglasses',material), pivot=new T.Group()
  pivot.name='Sunglasses · hinge'
  pivot.scale.setScalar(seen)
  pivot.add(mesh)
  figure.joint('head').add(pivot)
  const raise=(up:number)=>{pivot.rotation.x=-.84*up;pivot.position.set(0,(.13+.05*up)*seen,.005+.05*up)}
  raise(0)
  return {mesh,raise}
}

/** Soot on langafi's cheek, from the welder nobody knows about yet. wipe 1 is clean: his own sleeve does it with the 'wipe' act. */
export function soot(figure:CastFigure) {
  const material=castMaterial(), mesh=figure.layer('Soot',material,b=>b.inHead(()=>{
    const on=b.face(.42), blot=(x:number,y:number,r:number,seed:number)=>Array.from({length:9},(_,i)=>{
      const a=i*2*Math.PI/9, k=r*(1+.3*Math.sin(i*2.7+seed))
      return [x+1.35*k*Math.cos(a),y+.8*k*Math.sin(a)] as const
    })
    b.plate(on,blot(-7.4,9.2,2.2,0),0x2a2b30,'head')
    b.plate(b.face(.5),blot(-9,6.6,1.3,2),0x33343a,'head')
    b.ribbon(b.face(.48),[[-4.4,10.4],[-7,11],[-9.8,10.2]],[.4,1.1,.3],0x232429,'head')
  }))
  material.transparent=true
  material.depthWrite=false
  mesh.castShadow=false
  const wipe=(k:number)=>{material.opacity=.74*(1-T.MathUtils.clamp(k,0,1));mesh.visible=k<1}
  wipe(0)
  return {mesh,wipe}
}

/** Mummi Sigurvins's guitar, hung across the chest with the neck to his left. */
export function guitar(figure:CastFigure,material:T.Material) {
  const p=new Prop(), wood=0xd9862c, dark=0x5a2c1c, pale=0xffd489
  const body=(z:number):[number,number][]=>[[-31,z],[-28,10],[-19,15],[-9,12.6],[-3,9.4],[3,10.6],[10,10],[14,5],[14.6,0]]
  const outline=[...body(0),...body(0).slice(0,-1).reverse().slice(0,-1).map(([x,y])=>[x,-y] as [number,number])]
  const flat=(z:number)=>(x:number,y:number):P=>[x,y,z]
  p.plate(flat(4.6),outline,wood,'prop')
  p.plate(flat(-4.6),outline,dark,'prop')
  const ring:P[]=outline.flatMap(([x,y])=>[[x,y,4.6],[x,y,-4.6]] as P[]), n=outline.length
  p.surface(ring,Array.from({length:n},(_,i)=>i).flatMap(i=>{
    const a=2*i, b=2*((i+1)%n)
    return [[a,a+1,b,dark],[a+1,b+1,b,dark]] as [number,number,number,number][]
  }),'prop')
  p.plate(flat(4.9),Array.from({length:10},(_,i)=>[-4+4.4*Math.cos(i*.628),4.4*Math.sin(i*.628)] as const),0x24131a,'prop')
  p.plate(flat(5.1),[[-23,4.4],[-20.6,4.4],[-20.6,-4.4],[-23,-4.4]],dark,'prop')
  p.tube([[10,0,5],[34,0,5],[56,0,4.6]],[[2.6,1.2],[2.3,1.1],[2.1,1]],dark,'prop',4)
  p.tube([[55,0,4.6],[62,0,3.4],[70,0,2]],[[2.2,1],[3.8,1],[3,.8]],wood,'prop',4)
  for(const s of [1,-1])for(const x of [59.5,63.5,67.5])p.ball([x,s*4.6,3],[1,1.3,1],pale,'prop',5,3)
  for(const y of [-1.2,0,1.2])p.ribbon(flat(6.4),[[-21,y],[58,y]],.22,pale,'prop')
  return on(p.mesh('Guitar',material),figure.joint('chest'),-.05,-.19*figure.height/1.75,.215,.06,.12,.42)
}

/** A key on a ring. It rides in the right hand until the catch act tosses it. */
export function keys(figure:CastFigure,material:T.Material) {
  const p=new Prop(), brass=0xffc664, ring=Array.from({length:9},(_,i):P=>[0,-9+2.2*Math.cos(i*Math.PI/4),2.2*Math.sin(i*Math.PI/4)])
  p.tube(ring,ring.map(()=>[.35,.35] as const),0xd8e4ea,'prop',3,[1,0,0])
  p.tube([[0,-11,0],[0,-17,0]],[[.6,.6],[.6,.6]],brass,'prop',4)
  p.ball([0,-12,0],[.6,1.9,1.9],brass,'prop',6,3)
  p.ball([.6,-13.6,2.4],[1.2,2.2,1.6],0x07a29a,'prop',6,3)
  return on(p.mesh('Car keys',material),figure.joint('handR'))
}
/** Where tossed keys are, u seconds into a catch act that starts in the right hand and ends behind the back. */
export function tossed(from:T.Vector3,to:T.Vector3,u:number,out=new T.Vector3()) {
  const k=T.MathUtils.clamp((u-.24)/.94,0,1)
  return out.lerpVectors(from,to,k).setY(T.MathUtils.lerp(from.y,to.y,k)+3.1*k*(1-k))
}

/** Langafi's welding mask, pushed up on the cap (up 1) or down over the face (up 0). */
export function weldingMask(figure:CastFigure,material:T.Material) {
  const p=new Prop(), shell=0x3d4a57, edge=0x76889a, seen=figure.look.build.head??1
  // Open at the back, so that it clears the face when it is pushed up. Two skins: both sides are seen.
  const rows=[[0,9.4,9.6],[5,13,14],[14,14.6,16.4],[22,13.6,15.4],[27,9.6,11]] as const, sweep=[-84,-56,-28,0,28,56,84].map(a=>a*Math.PI/180), n=sweep.length
  for(const [k,flip] of [[1,false],[.96,true]] as const)p.surface(rows.flatMap(([y,rx,rz])=>sweep.map((a):P=>[rx*k*Math.sin(a),y,rz*k*Math.cos(a)])),
    rows.slice(1).flatMap((_,r)=>sweep.slice(1).flatMap((__,i)=>{
      const a=r*n+i, b=a+1, hex=flip?0x27323c:r===0||r===3?edge:shell
      return (flip?[[a,a+n,b,hex],[b,a+n,b+n,hex]]:[[a,b,a+n,hex],[b,b+n,a+n,hex]]) as [number,number,number,number][]
    })),'prop')
  p.plate((x,y)=>[x,y,16.9-.02*x*x],[[-7.4,17.4],[7.4,17.4],[7.4,12.2],[-7.4,12.2]],0x0f1b22,'prop')
  p.plate((x,y)=>[x,y,17.1-.02*x*x],[[-6,16.4],[-2,16.4],[-4.4,13.2],[-6.4,13.2]],0x4bd0a8,'prop')
  const mesh=p.mesh('Welding mask',material), pivot=new T.Group()
  pivot.name='Welding mask · hinge'
  mesh.position.set(0,-.14,.015)
  pivot.position.set(0,.14*seen,0)
  pivot.scale.setScalar(seen*1.04)
  pivot.add(mesh)
  figure.joint('head').add(pivot)
  return {mesh,
    raise(up:number) {
      figure.joint('head').add(pivot)
      pivot.rotation.set(-1.42*up,0,0)
      pivot.position.set(0,(.14+.035*up)*seen,-.02*up)
    },
    /** Off his head, hanging from one hand at his side. */
    take(side:Side='R') {grip(figure,pivot,'look',{side,turn:[.25,.4*signOf(side),0],at:[0,-.1,-.12]})},
  }
}

const turnip=(p:Prop,at:P,k:number)=>{
  const [x,y,z]=at
  p.ball(at,[5.4*k,4.8*k,5.4*k],(_,row)=>row>1?0x9c3f86:0xf6ead2,'prop',8,5)
  p.tube([[x,y-4.4*k,z],[x+.6*k,y-7.4*k,z+.4*k],[x+1.4*k,y-10*k,z]],[[1.1*k,1.1*k],[.6*k,.6*k],[0,0]],0xf6ead2,'prop',4)
  for(const [dx,dz] of [[-3,1],[3.4,-.6],[.4,3.2]])p.tube([[x,y+4.2*k,z],[x+dx*k,y+9*k,z+dz*k],[x+dx*2.1*k,y+12*k,z+dz*2.1*k]],[[.7*k,.5*k],[2.4*k,.5*k],[0,0]],0x4f9a3c,'prop',4)
}
/**
 * Kolla's small things: a turnip in her teeth, a moustache of hay, a hat of
 * snow, the frayed end of a rope, and the tin cup the size of an egg cup.
 * The rest of the rope starts at the object called 'Rope · lead'.
 */
export function kollaProps(kolla:Kolla,material:T.Material) {
  const bite=new Prop(), snow=new Prop(), cup=new Prop(), hay=new Prop(), rope=new Prop()
  turnip(bite,[0,0,0],1)
  for(const [x,y,z,r] of [[0,1,0,9],[-6,-.6,-2,6.4],[6,-.4,-1.6,6.6],[1,4.6,-1,6],[0,-.6,6,5.4]])snow.ball([x,y,z],[r,r*.62,r],(_,row)=>row?0xfbfdff:0xc5d8ea,'prop',8,4)
  cup.loft([{y:-5.6,rx:2.6,rz:2.6},{y:-5,rx:.9,rz:.9},{y:-3.4,rx:.8,rz:.8},{y:-2,rx:2.4,rz:2.4},{y:2.2,rx:3.4,rz:3.4}],columns(9),(i)=>i===1?0xc3d2da:i%2?0x93a5b0:0x74868f,'prop','both')
  for(const s of [1,-1])cup.tube([[s*3,1.4,0],[s*5.2,.6,0],[s*4.6,-1.4,0],[s*2.4,-1.8,0]],[[.4,.4],[.5,.5],[.5,.5],[.4,.4]],0xa9bac4,'prop',4)
  // Two handlebars of hay, and the straws that never lie flat.
  const straw=[0xe8c25a,0xcfa23c,0xf6dc86,0xb98a2e]
  for(const s of [1,-1]) {
    hay.tube([[0,.4,1.6],[s*4,1.2,1.4],[s*8.4,-.2,-.6],[s*12.4,2.4,-2.6],[s*13.6,6,-3]],[[1.9,1.7],[2.7,2.1],[2.3,1.7],[1.4,1],[0,0]],(i,row)=>straw[(i+row)%3],'prop',6)
    for(let i=0;i<9;i++) {
      const x=s*(1+i*1.25), up=Math.sin(i*2.3)*3.4, out=s*(x*s+4.4+1.6*Math.sin(i*4.1))
      hay.tube([[x,.2,1.8-i*.3],[(x+out)/2,up*.5-.6,2.8-i*.35],[out,up-1.2,1.4-i*.5]],[[.34,.34],[.3,.3],[0,0]],straw[i%4],'prop',3)
    }
  }
  // Across her mouth, frayed on one side and leading away on the other.
  const twist=(i:number,row:number)=>(i+row)%2?0xd8b478:0xb58b4e
  rope.tube([[-9.6,-2.2,-1],[-6.4,-.4,1],[0,0,2.4],[6.4,-.2,1.6],[10.4,-1.4,6],[11,-2,14]],Array.from({length:6},()=>[2.1,2.1] as const),twist,'prop',6)
  for(let i=0;i<7;i++) {
    const a=i*.9, dx=2.2*Math.cos(a), dz=2.2*Math.sin(a)
    rope.tube([[-9.2,-2,-1],[-11+dx*.6,-6-i%3,-1.4+dz*.7],[-11.4+dx*1.4,-12-(i%4)*1.6,-1.6+dz*1.3]],[[.9,.9],[.75,.75],[0,0]],i%2?0xf0d6a2:0xd8b478,'prop',3)
  }
  const end=on(rope.mesh('Rope end',material),kolla.joint('jaw'),0,.012,.19), lead=new T.Object3D()
  lead.name='Rope · lead'
  lead.position.set(.11,-.02,.14)
  end.add(lead)
  return {
    hay:on(hay.mesh('Moustache of hay',material),kolla.joint('head'),0,-.052,.272,.1),
    rope:end,
    turnip:on(bite.mesh('Turnip',material),kolla.joint('jaw'),0,-.005,.265,1.35),
    snow:on(snow.mesh('Hat of snow',material),kolla.joint('head'),0,.205,.01),
    cup:on(cup.mesh('Tin cup',material),kolla.joint('neck'),0,-.12,.2,-.3),
  }
}
