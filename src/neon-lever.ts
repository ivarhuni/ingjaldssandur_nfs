import { fastNormals } from './fast-normals'
import * as T from 'three'
import { strikeLength } from './neon-signs'
import type { NeonPlace } from './neon-save'

// Rofinn: the same farm breaker at every dark place. Hold the pedal and the
// handle comes down. A tap only throws sparks, and nothing is ever lost.
export const holdTime=1
/** A wooden thunk, then nothing at all for a quarter of a second. */
export const silence=.25
/** The mountain is three hundred metres away. It answers the thunk. */
export const answerAfter=1.75
export type LeverEvent='creak'|'spark'|'thunk'|'sign'|'hold'|'answer'|'done'

export class LeverPlay {
  /** 0 up, 1 down. */
  held=0
  /** Seconds since the thunk. */
  since=-1
  private readonly armed:boolean[]
  private readonly down:boolean[]
  private pulling=false
  private readonly told=new Set<LeverEvent>()
  /** seconds: how long the place takes to light, counted from the sign.
      ends: when the scene is over, counted from the thunk. Otherwise soon after the last light. */
  constructor(readonly seats:1|2,readonly seconds:number,private readonly ends?:number) {
    // A pedal held in from the page before has to be let go first.
    this.armed=Array(seats).fill(false)
    this.down=Array(seats).fill(false)
  }
  get thrown() { return this.since>=0 }
  /** Which seats are holding now, for the pictures. */
  get hands():readonly boolean[] { return this.down }
  /** A pedal still carried in from before: the picture asks to let go. */
  get stuck() { return this.armed.map((ready,i)=>!ready && this.wants[i]) }
  private wants:readonly boolean[]=[]

  update(dt:number,pedals:readonly boolean[]):LeverEvent[] {
    const events:LeverEvent[]=[]
    if(this.thrown) {
      this.since+=dt
      const settled=silence+this.seconds
      for(const [name,at] of [['sign',silence],['hold',settled],['answer',answerAfter],
        ['done',this.ends??Math.max(settled,answerAfter)+2.6]] as const)
        if(this.since>=at && !this.told.has(name)) {this.told.add(name);events.push(name)}
      return events
    }
    this.wants=pedals
    let hands=0
    for(let i=0;i<this.seats;i++) {
      const pedal=!!pedals[i]
      if(!pedal)this.armed[i]=true
      this.down[i]=pedal && this.armed[i]
      hands+=Number(this.down[i])
    }
    const all=hands===this.seats
    if(all) {
      if(!this.pulling)events.push('creak')
      this.held=Math.min(1,this.held+dt/holdTime)
      if(this.held>=1-1e-9) {
        this.held=1
        this.since=0
        events.push('thunk')
      }
    } else {
      // Let go too early: the spring takes it back in a shower of sparks.
      if(this.pulling && this.held>.04)events.push('spark')
      this.held=Math.max(0,this.held-dt*3.2)
    }
    this.pulling=all
    return events
  }
}
export const leverPlay=(id:NeonPlace,seats:1|2,seconds=strikeLength(id),ends?:number)=>new LeverPlay(seats,seconds,ends)

// Four notes for each place, rising into the next chapter's first. MIDI.
export const neonJingle:Readonly<Record<NeonPlace,readonly [number,number,number,number]>>={
  brekka:[62,66,69,74], astun:[64,64,71,69], bales:[67,71,74,71], saebol:[69,76,74,71], hall:[74,73,69,76],
  airstrip:[66,69,74,78], alfadalur:[71,66,74,73], hraun:[81,78,74,78], gudnabud:[62,69,62,81], bridge:[74,78,81,86],
}

const red=0xd3202b,iron=0x2c3741,steel=0xa9b6bd,board=0x1d2730,timber=0x7a5738,copper=0xd9813f
type Parts={add(geometry:T.BufferGeometry,color:number,x?:number,y?:number,z?:number,rx?:number,rz?:number):void,mesh(name:string):T.Mesh}
// One mesh for what stands still and one for what the hand moves.
function parts():Parts {
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],tint=new T.Color(),m=new T.Matrix4()
  return {
    add(source,color,x=0,y=0,z=0,rx=0,rz=0) {
      const g=source.index?source.toNonIndexed():source
      g.applyMatrix4(m.makeRotationFromEuler(new T.Euler(rx,0,rz)).setPosition(x,y,z))
      positions.push(...g.attributes.position.array)
      normals.push(...g.attributes.normal.array)
      tint.setHex(color)
      for(let i=0;i<g.attributes.position.count;i++)colors.push(tint.r,tint.g,tint.b)
    },
    mesh(name) {
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}))
      mesh.name=name
      return mesh
    },
  }
}
const box=(w:number,h:number,d:number)=>new T.BoxGeometry(w,h,d)
const rod=(r:number,l:number,n=12)=>new T.CylinderGeometry(r,r,l,n)

export interface LeverModel {
  readonly root:T.Group
  /** Where the hand closes, in the model's frame, for a pull of 0 to 1. */
  grip(pull:number):{x:number,y:number,z:number,lean:number}
  /** Moves the handle. shake: 0 to 1 while it strains. */
  set(pull:number,shake?:number):void
  /** The point that sparks. */
  readonly contact:T.Vector3
}
export type LeverKind='lever'|'cord'|'great'
const shut=-.62,cordAt=-.03

/** The breaker on its post, the elf's cord, or Stóri rofinn: the knife
    switch on the hall with a rope on its handle. The face looks along +Z. */
export function leverModel(kind:LeverKind):LeverModel {
  const root=new T.Group(),still=parts(),moves=new T.Group()
  const pivot=new T.Vector3(.1,.8,.13),reach=kind==='great'?.42:.31
  // The knob stays in front of his chest, never in his face.
  const open=kind==='great'?.62:.94
  root.name=kind==='great'?'Stóri rofinn':kind==='cord'?'Álfasnúran':'Rofinn'
  if(kind==='cord') {
    // A crooked driftwood post with a cord and a worn wooden ring.
    still.add(rod(.055,1.9),timber,.42,.8,-.06,0,.05)
    still.add(rod(.04,.6),timber,.24,1.66,-.02,0,1.25)
    const arm=parts()
    arm.add(rod(.011,.74,6),0xe8dfc3,0,.37,0)
    arm.add(new T.TorusGeometry(.062,.02,8,18),0xffd54a,0,-.05,0)
    arm.add(new T.SphereGeometry(.026,10,8),red,0,.02,0)
    moves.add(arm.mesh('cord'))
    root.add(still.mesh('post'),moves)
    const set=(pull:number,shake=0)=>{
      moves.position.set(cordAt+.004*Math.sin(shake*90),.98-.21*pull,.06)
      moves.scale.y=1
    }
    set(0)
    return {root,set,contact:new T.Vector3(cordAt,1.72,.05),
      grip:pull=>({x:cordAt,y:.93-.21*pull,z:.06,lean:0})}
  }
  const great=kind==='great'
  const w=great?.8:.44,h=great?1.1:.6
  if(!great) {
    still.add(box(.11,1.5,.11),timber,pivot.x,.4,-.02)
    still.add(box(.17,.05,.17),iron,pivot.x,1.17,-.02)
  } else for(const x of [-.3,.3])still.add(box(.09,1.65,.09),timber,pivot.x+x,.59,-.05)
  still.add(box(w,h,.1),great?board:iron,pivot.x,pivot.y,.04)
  still.add(box(w-.06,h-.06,.02),great?0x2c3b47:0x3b4a56,pivot.x,pivot.y,.095)
  for(const x of [-1,1])for(const y of [-1,1])
    still.add(rod(.013,.02,8),steel,pivot.x+x*(w/2-.05),pivot.y+y*(h/2-.05),.108,Math.PI/2)
  // Hazard stripes along the top. A picture of danger needs no word.
  const n=great?8:5
  for(let i=0;i<n;i++)still.add(box((w-.08)/n*.52,.045,.012),0xffc021,pivot.x-w/2+.04+(i+.5)*(w-.08)/n,pivot.y+h/2-.075,.11,0,-.5)
  // The hinge, and the two copper jaws the blade falls into.
  still.add(box(.12,.11,.07),steel,pivot.x,pivot.y,.12)
  const jaw=(a:number,r:number)=>[pivot.x-r*Math.cos(a),pivot.y+r*Math.sin(a)] as const
  const [jx,jy]=jaw(shut,reach*.62)
  for(const s of [-1,1])still.add(box(.075,.03,.085),copper,jx+s*.026*Math.sin(shut),jy+s*.036,.125,0,-shut)
  still.add(box(.1,.09,.04),0x14191e,jx,jy,.1)
  // A coil of cable up the post to the sign.
  still.add(rod(.017,great?.9:.66,8),0x14191e,pivot.x+w/2-.09,pivot.y+h/2+(great?.36:.22),.03)
  const arm=parts(),thick=great?.038:.026
  arm.add(box(reach*.72,great?.075:.05,great?.02:.016),copper,-reach*.36,0,0)
  if(great)arm.add(box(reach*.72,.075,.02),copper,-reach*.36,0,-.05)
  arm.add(rod(thick,reach*.72,16),red,-reach*.98,0,0,0,Math.PI/2)
  arm.add(new T.SphereGeometry(thick*1.55,16,12),red,-reach*1.37,0,0)
  arm.add(rod(thick*1.4,.026,16),steel,-reach*.64,0,0,0,Math.PI/2)
  if(great) {
    // The rope, for the one who can really pull.
    arm.add(new T.TorusGeometry(.05,.016,8,16),0xd8bd86,-reach*1.02,0,0,0,0)
  }
  const handle=arm.mesh('handle')
  moves.position.copy(pivot)
  moves.add(handle)
  root.add(still.mesh('breaker'),moves)
  const rope=great?ropeMesh():undefined
  if(rope)root.add(rope.mesh)
  const angle=(pull:number)=>open+(shut-open)*pull
  const set=(pull:number,shake=0)=>{
    const a=angle(pull)+.018*Math.sin(shake*80)*Math.min(1,shake)
    moves.rotation.z=-a
    const r=reach*1.02
    rope?.hang(pivot.x-r*Math.cos(a),pivot.y+r*Math.sin(a)-.05,pivot.z)
  }
  set(0)
  return {root,set,contact:new T.Vector3(jx,jy,.16),grip:pull=>{
    const a=angle(pull),r=reach*1.2
    return {x:pivot.x-r*Math.cos(a),y:pivot.y+r*Math.sin(a),z:pivot.z,lean:Math.PI/2-a}
  }}
}

// A slack rope from the handle to the ground, where Kolla can find its end.
function ropeMesh() {
  const n=14,sides=5,geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array((n+1)*sides*3),3),index:number[]=[]
  for(let i=0;i<n;i++)for(let j=0;j<sides;j++) {
    const a=i*sides+j,b=i*sides+(j+1)%sides
    index.push(a,b,b+sides,a,b+sides,a+sides)
  }
  geometry.setAttribute('position',position)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({color:0xd8bd86}))
  mesh.name='Stóri rofinn · rope'
  mesh.frustumCulled=false
  function hang(x:number,y:number,z:number) {
    for(let i=0;i<=n;i++) {
      const t=i/n,drop=Math.min(1,t*1.9),lie=Math.max(0,t-.5)*2
      const px=x-.02*Math.sin(t*9)-.34*lie,py=Math.max(.02,y*(1-drop**1.15)),pz=z+.03+.46*lie*lie+.05*Math.sin(t*7)
      for(let j=0;j<sides;j++) {
        const a=j*Math.PI*2/sides,r=.015
        position.setXYZ(i*sides+j,px+r*Math.cos(a),py+(i/n>.5?r*Math.sin(a):0),pz+r*Math.sin(a))
      }
    }
    position.needsUpdate=true
    fastNormals(geometry)
  }
  return {mesh,hang}
}

/** A handful of sparks from the copper. Hidden until the first one. */
export class LeverSparks {
  readonly mesh:T.InstancedMesh
  private readonly sparks=Array.from({length:26},()=>({age:9,life:1,p:new T.Vector3(),v:new T.Vector3()}))
  private readonly m=new T.Matrix4()
  private readonly q=new T.Quaternion()
  private readonly s=new T.Vector3()
  private seed=7
  constructor() {
    this.mesh=new T.InstancedMesh(box(.008,.05,.008),
      new T.MeshBasicMaterial({color:0xfff0b0,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}),this.sparks.length)
    this.mesh.name='Rofinn · sparks'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=6
    this.update(0)
  }
  private random() { return (this.seed=Math.imul(this.seed,16807)%2147483647&2147483647)/2147483647 }
  burst(at:T.Vector3,power=1) {
    for(const spark of this.sparks) {
      const a=this.random()*Math.PI*2,r=.5+1.5*this.random()
      spark.age=0
      spark.life=.22+.5*this.random()*power
      spark.p.copy(at)
      spark.v.set(Math.cos(a)*r,Math.sin(a)*r+1.1,.5+1.2*this.random()).multiplyScalar(.5+.7*power)
    }
  }
  update(dt:number) {
    const up=new T.Vector3(0,1,0),d=new T.Vector3()
    this.sparks.forEach((spark,i)=>{
      spark.age+=dt
      const alive=spark.age<spark.life
      if(alive) {
        spark.v.y-=6.5*dt
        spark.p.addScaledVector(spark.v,dt)
        this.q.setFromUnitVectors(up,d.copy(spark.v).normalize())
      }
      const k=alive?1-spark.age/spark.life:0
      this.mesh.setMatrixAt(i,this.m.compose(spark.p,this.q,this.s.set(k+.2,alive?1:0,k+.2).multiplyScalar(alive?1:0)))
    })
    this.mesh.instanceMatrix.needsUpdate=true
  }
}
