import { fastNormals } from './fast-normals'
import * as T from 'three'
import { airstrip } from './airstrip'
import { bridge, descentWidth } from './descent'
import { brekkaLane } from './descent-drives'
import { ranged } from './descent-scenery'
import { wrappedRoll } from './farm-bales'
import { farmsModelled } from './farm-stand'
import type { Frame } from './farm-kit'
import { bridgeColors, neon, neonColor, neonPlaces, type NeonBook, type NeonPlace, type NeonState } from './neon-save'
import { channels, neonPower, NeonTubes, type Glass } from './neon-tubes'
import { road624 } from './road-624'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

// The ten signs of Neonnóttin, each bent from glass tubes on a building or
// beside a road that is already in the valley. Outlines are ours.
// Original designs for the family's own farms; nothing here is a real sign.
type Land=ReturnType<typeof terrainFor>
type XY=readonly [number,number]
const turn=Math.PI*2
const ease=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)

// Every sign owns a run of slots in the level uniform, so its parts can
// light one after another.
const slots={brekka:2,astun:2,bales:12,saebol:2,hall:8,airstrip:14,alfadalur:2,hraun:7,gudnabud:2,bridge:9} as const
export const neonSlots={} as Record<NeonPlace,readonly [first:number,count:number]>
let usedSlots=0
for(const id of neonPlaces) {
  neonSlots[id]=[usedSlots,slots[id]]
  usedSlots+=slots[id]
}
// The last switch is never turned on: the same glass, dark, for a stanchion.
const darkSlot=channels-1
if(usedSlots>darkSlot)throw Error('Neon slots')

/** The sign stutters three times over 1.2 s and holds. */
export const strike=1.2
export function stutter(t:number) {
  if(t<0)return 0
  if(t<.09)return .75
  if(t<.30)return .04
  if(t<.45)return .9
  if(t<.66)return .03
  if(t<.84)return 1
  if(t<.97)return .07
  if(t<strike)return .55+.7*ease((t-.97)/(strike-.97))
  return 1+.25*Math.exp(-(t-strike)*5)
}
const beats:Readonly<Record<NeonPlace,number>>=
  {brekka:.14,astun:.2,bales:.2,saebol:.35,hall:.15,airstrip:.07,alfadalur:.8,hraun:.09,gudnabud:.3,bridge:.12}
/** Seconds from the switch until every part of the sign holds. */
export const strikeLength=(id:NeonPlace)=>(slots[id]-1)*beats[id]+(id==='bales'?.45:strike)

/** One part of a sign, since seconds after its state last changed. */
export function neonLevel(id:NeonPlace,part:number,state:NeonState,since:number,clock:number,mended=false) {
  if(state==='off') {
    // The gas dies at once and the glass cools for a moment.
    return since>.5?0:.5*Math.exp(-since*22)+.12*Math.exp(-since*8)*(1-ease(since/.5))
  }
  if(state==='stutter')return stutter((clock*1.07+part*.31)%1.31)*.8
  const t=since-part*beats[id]
  let level=id==='bales'?ease(t/.45)*(1+.3*Math.exp(-Math.max(0,t-.45)*3)):stutter(t)
  if(t<(id==='bales'?.45:strike))return level
  switch(id) {
    // Lighter and darker as if someone sleeps inside the hay.
    case 'bales':level*=.9+.1*Math.sin(clock*1.1-part*.55);break
    // The second N is lazy. It blinks off every seven seconds until Mummi
    // gets to it on the neon night.
    case 'hall': {
      const beat=clock%7
      if(part===6 && !mended)level*=beat<.12?.1:beat<.22?.8:beat<.5?.05:beat<.62?.7:beat<.72?.1:1
      break
    }
    // A wave of light runs down the strip towards the sea.
    case 'airstrip': {
      const x=((clock*1.15-part/7)%1+1)%1
      level*=.5+.64*Math.exp(-x*3.4)
      break
    }
    case 'alfadalur':level*=part?.7+.3*Math.sin(clock*.8)*Math.sin(clock*.37+1):.94+.06*Math.sin(clock*5.1)*Math.sin(clock*1.3);break
    case 'hraun':if(part)level*=.86+.16*Math.cos(clock*2.1-part*turn/6);break
    case 'bridge': {
      const x=((clock*.5-part/9)%1+1)%1
      level*=.72+.42*Math.exp(-x*5)
      break
    }
    case 'saebol':if(!part)level*=.9+.1*Math.sin(clock*1.7);break
  }
  return level
}

/** The spanner's quarter turn and back, once every two seconds. */
export function wrenchTurn(clock:number) {
  const t=(clock%2+2)%2
  return Math.PI/2*(ease(t/.72)-ease((t-1)/.72))
}

const letters:readonly (readonly (readonly XY[])[])[]=(()=>{
  const arc=(cx:number,cy:number,rx:number,ry:number,a:number,b:number,n:number):XY[]=>
    Array.from({length:n+1},(_,i)=>{const t=a+(b-a)*i/n;return [cx+rx*Math.cos(t),cy+ry*Math.sin(t)]})
  const V:XY[][]=[[[-.38,1],[0,0],[.38,1]]]
  const O=[arc(0,.5,.4,.5,Math.PI/2,Math.PI/2+turn,16)]
  const N:XY[][]=[[[-.34,0],[-.34,1],[.34,0],[.34,1]]]
  const A:XY[][]=[[[-.4,0],[0,1],[.4,0]],[[-.24,.36],[.24,.36]]]
  const L:XY[][]=[[[-.29,1],[-.29,0],[.32,0]]]
  const D:XY[][]=[[[-.33,0],[-.33,1],...arc(-.1,.5,.45,.5,Math.PI/2,-Math.PI/2,9),[-.33,0]]]
  return [V,O,N,A,L,A,N,D]
})()

// A bent tube is never a string of corners. Pass a smooth curve through
// the drawn points.
const bent=(points:readonly T.Vector3[],pieces:number)=>
  new T.CatmullRomCurve3([...points],false,'centripetal').getPoints(pieces)

const hallIron=0x26343f,hallBoard=0xb5342a,nowhere=new T.Matrix4().makeScale(0,0,0)

type Mounted={id:NeonPlace,site:T.Vector3,normal:T.Vector3}
export class NeonSigns {
  readonly tubes=new NeonTubes()
  readonly mounted=new Map<NeonPlace,Mounted>()
  private readonly rolls:{p:Frame,part:number}[]=[]
  private readonly pools={position:[] as number[],glow:[] as number[],spread:[] as number[],slot:[] as number[],index:[] as number[]}
  private readonly seen=new Map<NeonPlace,{state:NeonState,at:number}>()
  private root?:T.Group
  private painted:[mesh:T.InstancedMesh,index:number,pose:T.Matrix4][]=[]
  private films=0

  constructor(private readonly light:SkyLight,private readonly time:{value:number},private readonly book:NeonBook=neon) {}

  /** A film has brought its own tubes and pools. Leave the saved states,
      blackout wave and the clocks of the real lamps completely alone. */
  cover(id:NeonPlace) {
    const [first,count]=neonSlots[id]
    const range=this.tubes.covered.value, was=range.clone(), word=id==='hall'
    range.set(first,first+count)
    if(word&&!this.films++)this.paint(false)
    let over=false
    return ()=>{
      range.copy(was)
      if(word&&!over&&!--this.films)this.paint(true)
      over=true
    }
  }

  // The painted letters of VONALAND and their rail are boxes among all the
  // others of the farm. They are found by colour round the sign, and they
  // leave with its glass and come back with it.
  private paint(shown:boolean) {
    const site=this.mounted.get('hall')?.site
    if(!shown&&!this.painted.length&&site&&this.root) {
      let top:T.Object3D=this.root
      while(top.parent)top=top.parent
      const own=[hallBoard,hallIron].map(c=>new T.Color(c)),tint=new T.Color(),pose=new T.Matrix4(),at=new T.Vector3()
      top.traverse(mesh=>{
        if(!(mesh instanceof T.InstancedMesh)||!mesh.instanceColor||!/^(Distant )?Farms · box$/.test(mesh.name))return
        for(let i=0;i<mesh.count;i++) {
          mesh.getColorAt(i,tint)
          if(!own.some(c=>Math.abs(c.r-tint.r)+Math.abs(c.g-tint.g)+Math.abs(c.b-tint.b)<1e-4))continue
          mesh.getMatrixAt(i,pose)
          if(at.setFromMatrixPosition(pose).distanceTo(site)<8)this.painted.push([mesh,i,pose.clone()])
        }
      })
    }
    for(const [mesh,i,pose] of this.painted) {
      mesh.setMatrixAt(i,shown?pose:nowhere)
      mesh.instanceMatrix.needsUpdate=true
    }
  }

  /** How large a lit farm reads from afar: 1 from the road, more from high. */
  set across(k:number) { this.tubes.across.value=k }

  private glass(id:NeonPlace,part=0,more:Partial<Glass>={}):Glass {
    return {channel:neonSlots[id][0]+part,color:neonColor(id),...more}
  }
  private place(id:NeonPlace,p:Frame,x:number,y:number,z:number) {
    const site=p.point(x,y,z)
    this.mounted.set(id,{id,site,normal:p.point(0,0,1).sub(p.origin)})
    this.tubes.stroke([p.point(x-.5,y,z),p.point(x+.5,y,z)],
      this.glass(id,0,{radius:0,halo:7,glow:1.5,far:true,...(id==='bridge'?{color:0xffffff}:{})}))
  }

  // Light on the grass and gravel under a sign, as a lamp throws it: brightest
  // at its foot, less with the square of the way from there, and nothing long
  // before the rim. wide and deep are half of what shines, high its height, all
  // in metres. A sign on a gable throws none behind the wall. The grid only
  // follows the ground, in cells of so many metres.
  private pool(id:NeonPlace,part:number,p:Frame,strength:number,
               {wide=0,deep=0,high,reach,gable=false,color=neonColor(id),deck,cell=2.2}:
               {wide?:number,deep?:number,high:number,reach:number,gable?:boolean,color?:number,deck?:number,cell?:number}) {
    const {position,glow,spread,slot,index}=this.pools,first=slot.length,behind=2.6
    const {r,g,b}=new T.Color(color).multiplyScalar(strength),steep=(reach/high)**2
    const both=(half:number,n=2*Math.ceil(half/cell))=>Array.from({length:n+1},(_,i)=>(2*i/n-1)*half)
    const before=(far:number,n=Math.ceil(far/cell))=>[-behind,...Array.from({length:n+1},(_,i)=>i/n*far)]
    const xs=both(wide+reach),zs=gable?before(deep+reach):both(deep+reach),row=xs.length
    zs.forEach((v,j)=>xs.forEach((u,i)=>{
      const {x,z}=p.point(u,0,v),lit=gable&&v<0?0:1
      position.push(x,deck??p.kit.height(x,z)+.045,z)
      glow.push(r*lit,g*lit,b*lit)
      spread.push(Math.max(0,Math.abs(u)-wide)/reach,Math.max(0,Math.abs(v)-deep)/reach,steep)
      slot.push(neonSlots[id][0]+part)
      if(!i||!j)return
      const at=first+j*row+i
      index.push(at-row-1,at-1,at,at,at-row,at-row-1)
    }))
  }

  /** The signs that sit on a farm building, in its own frame. */
  building(type:string,p:Frame,w:number,d:number,h:number) {
    if(type==='brekka')this.brekka(p,w,d)
    else if(type==='astunBarn')this.astun(p,w,d,h)
    else if(type==='saebol')this.wave(p,d)
    else if(type==='church')this.church(p)
    else if(type==='vonarland')this.hall(p,d)
    else if(type==='cellar')this.lantern(p)
    else if(type==='hraun')this.snowflake(p,d)
  }

  // The green hipped roof in two strokes: the eaves, then the hips and ridge.
  private brekka(p:Frame,w:number,d:number) {
    // On the modelled house a thinner tube lies in clips right on the iron.
    const close=farmsModelled(),out=close?.05:.2,eave=close?5.44:5.55,ridge=close?6.75:6.86
    const a=(w+.46)/2+out,b=(d+.46)/2+out,run=(d+.46)/2*.43
    const at=(x:number,y:number,z:number)=>p.point(x,y,z)
    const style={radius:close?.04:.08,halo:2}
    this.tubes.stroke([at(-a,eave,b),at(a,eave,b),at(a,eave,-b),at(-a,eave,-b)],this.glass('brekka',0,style),true)
    for(const s of [-1,1])this.tubes.stroke([at(-a,eave+.02,s*b),at(0,ridge,s*run),at(a,eave+.02,s*b)],this.glass('brekka',1,style))
    this.tubes.stroke([at(0,ridge,-run),at(0,ridge,run)],this.glass('brekka',1,style))
    this.pool('brekka',0,p,.16,{wide:w/2,deep:d/2,high:eave,reach:9.5})
    this.place('brekka',p,0,6,0)
  }

  // A spanner that turns a bolt over Gummi's workshop.
  private astun(p:Frame,w:number,d:number,h:number) {
    const ridge=h+Math.min(2.5,w*.24)+.2,q=p.at(0,ridge+1.28,d/2-1.2)
    const iron=0x2d3a44
    for(const s of [-1,1])q.beam(iron,[s*.5,-1.5,0],[0,0,-.06],.09)
    q.beam(iron,[0,-1.4,-1.5],[0,-.05,-.06],.08)
    q.shape('drum',iron,0,0,-.08,.34,.1,.34,0,Math.PI/2)
    const at=(x:number,y:number)=>q.point(x,y,.06)
    const bolt=Array.from({length:6},(_,i)=>at(.3*Math.cos(i*turn/6),.3*Math.sin(i*turn/6)))
    this.tubes.stroke(bolt,this.glass('astun',1,{radius:.05,halo:.45,color:0xff7a2e}),true)
    // Open jaw round the bolt at the origin, a long handle and a ring.
    const outline:T.Vector3[]=[],arc=(cx:number,r:number,a:number,b:number,n:number)=>{
      for(let i=0;i<=n;i++) {const t=a+(b-a)*i/n;outline.push(at(cx+r*Math.cos(t),r*Math.sin(t)))}
    }
    arc(0,.78,.36,2.52,7)
    outline.push(at(-.36,.35),at(-.36,-.35))
    arc(0,.78,-2.52,-.36,7)
    arc(2.72,.52,-2.72,2.72,10)
    this.tubes.stroke(outline,this.glass('astun',0,{radius:.07,halo:1,spin:1}),true)
    const hole=Array.from({length:8},(_,i)=>at(2.72+.22*Math.cos(i*turn/8),.22*Math.sin(i*turn/8)))
    this.tubes.stroke(hole,this.glass('astun',0,{radius:.05,halo:.35,spin:1}),true)
    this.tubes.pivot[0].copy(at(0,0))
    this.tubes.axis[0].copy(q.point(0,0,1)).sub(q.origin).normalize()
    this.pool('astun',0,p.at(0,0,d/2),.17,{wide:.8,high:ridge+1.3,reach:11,gable:true})
    this.place('astun',q,.6,.6,0)
  }

  // A breaker curls over the gable of Sæból. The church keeps its outline.
  private wave(p:Frame,d:number) {
    const q=p.at(0,0,d/2+.2),y=4.3
    const at=([x,v]:XY)=>q.point(x,y+v,0)
    const crest:XY[]=[[-5.1,-.95],[-4.1,-.72],[-3.1,-.3],[-2.2,.42],[-1.3,1.34],[-.3,2.06],[.8,2.34],[1.85,2.14],[2.55,1.56],
      [2.66,.86],[2.22,.36],[1.6,.34],[1.28,.74],[1.5,1.12],[1.94,1.1]]
    const swell:XY[]=[[-.5,.2],[-.06,-.28],[.62,-.62],[1.5,-.74],[2.4,-.62],[3.3,-.8],[4.2,-.62],[5.1,-.84]]
    const inner:XY[]=[[-2.5,-.62],[-1.6,-.1],[-.8,.72],[.02,1.3],[.8,1.5],[1.4,1.4]]
    this.tubes.stroke(bent(crest.map(at),44),this.glass('saebol',0,{radius:.085,halo:1.8}))
    this.tubes.stroke(bent(swell.map(at),20),this.glass('saebol',0,{radius:.07,halo:1.2}))
    this.tubes.stroke(bent(inner.map(at),14),this.glass('saebol',0,{radius:.06,halo:.9,color:0xd9fbff}))
    const iron=0x2c3b46
    for(const x of [-2.1,0,2])q.beam(iron,[x,3.4,-.12],[x,x?5.1:6.3,-.1],.07)
    this.pool('saebol',0,q,.15,{wide:4,high:5.4,reach:10,gable:true})
    this.place('saebol',q,0,5.2,0)
  }
  private church(p:Frame) {
    for(const s of [1,-1]) {
      const q=p.at(0,0,s*5.12,s<0?Math.PI:0),at=(x:number,y:number)=>q.point(x,y,0)
      const style={radius:.07,halo:1.4}
      this.tubes.stroke([at(-3.42,.35),at(-3.42,3.32),at(0,6.86),at(3.42,3.32),at(3.42,.35)],this.glass('saebol',1,style))
      if(s<0)continue
      this.tubes.stroke([at(0,7.15),at(0,8.75)],this.glass('saebol',1,{...style,color:0xeafdff}))
      this.tubes.stroke([at(-.52,8.2),at(.52,8.2)],this.glass('saebol',1,{...style,color:0xeafdff}))
    }
    this.pool('saebol',1,p.at(0,0,5.12),.13,{wide:2.4,high:4.6,reach:9,gable:true})
    if(!this.mounted.has('saebol'))this.place('saebol',p,0,5,5)
  }

  // VONALAND on the ridge of the hall, a letter at a time. The flagpole
  // stands in the gap between the two halves of the word.
  private hall(p:Frame,d:number) {
    const size=1.5,pitch=1.2,q=p.at(0,5.66,d/2+.1),iron=hallIron,board=hallBoard
    letters.forEach((strokes,i)=>{
      const x=(i-3.5)*pitch+(i<4?-.09:.09)
      for(const s of strokes) {
        this.tubes.stroke(s.map(([u,v])=>q.point(x+u*1.16,v*size,0)),this.glass('hall',i,{radius:.07,halo:1.3}))
        // Glass that is not lit is a ghost in the air: each tube lies in the
        // face of a painted letter that stands on the rail.
        for(let k=1;k<s.length;k++) {
          const [[u0,v0],[u1,v1]]=[s[k-1],s[k]]
          q.beam(board,[x+u0*1.16,v0*size,-.09],[x+u1*1.16,v1*size,-.09],.24,.14)
        }
      }
      q.box(iron,x,-.1,-.16,.07,.42,.07)
      this.pool('hall',i,p.at(x,0,d/2),.022,{wide:.4,high:6.4,reach:9.2,gable:true,cell:3.2})
    })
    for(const y of [-.2,size*.5])q.beam(iron,[-4.9,y,-.17],[4.9,y,-.17],.075)
    for(const s of [-1,1]) {
      q.beam(iron,[s*4.6,-.2,-.17],[s*2.9,-2.45,-.25],.085)
      q.beam(iron,[s*2.4,-.2,-.17],[s*2.4,-1.7,-.25],.075)
      q.beam(iron,[s*2.6,size*.5,-.17],[s*1.5,-1.2,-2.2],.06)
    }
    this.place('hall',q,0,.8,0)
  }

  // Chevrons set in the old strip run for the sea. Where a race uses the
  // strip they stand on both its edges instead.
  strip(land:Land,frameAt:(x:number,z:number,yaw:number)=>Frame,clear:(p:Frame)=>boolean) {
    const {runway}=land,n=slots.airstrip,count=n*2,step=(airstrip.length-120)/(count-1)
    // Frame +X lies along the runway towards the sea, +Z to its right.
    const yaw=Math.atan2(-runway.forward.z,runway.forward.x),iron=0x33424c
    for(let k=0;k<count;k++) {
      const along=75+k*step,i=k>>1,middle=runway.at(along)
      const p=frameAt(middle.x,middle.z,yaw)
      if(clear(p)) {
        const at=(u:number,v:number)=>{
          const q=p.point(u,0,v)
          q.y=p.kit.height(q.x,q.z)+.13
          return q
        }
        this.tubes.stroke([at(-3.4,-6),at(0,-3),at(3.4,0),at(0,3),at(-3.4,6)],this.glass('airstrip',i,{radius:.1,halo:2.6,glow:2.6,flat:true}))
        if(k%2)this.pool('airstrip',i,p,.11,{wide:2,deep:4,high:2.4,reach:7,cell:5.5})
        if(k===5)this.place('airstrip',p,0,.5,0)
        continue
      }
      if(k%2)continue
      for(const side of [-1,1]) {
        const {x,z}=runway.at(along,side*(airstrip.width/2+4.2)),q=frameAt(x,z,yaw)
        if(!clear(q))continue
        // The face leans back from the strip, to read from the ground and the air.
        const lean=side*1.05,at=(u:number,v:number)=>q.point(u,.62+v*1.35,lean*v)
        this.tubes.stroke([at(-.95,0),at(.95,1),at(-.95,2)],this.glass('airstrip',i,{radius:.08,halo:1.6}))
        for(const v of [.1,1.9])q.beam(iron,[-.85,-.1,lean*v*.4],[-.85+(v<1?.1:0),.62+v*1.35,lean*v+.04*side],.07)
        q.beam(iron,[.9,-.1,lean*1.5],[.9,.62+1.3,lean+.05*side],.07)
        this.pool('airstrip',i,q,.12,{wide:.9,high:2,reach:5,cell:3})
        if(side>0 && k===6)this.place('airstrip',q,0,2,0)
      }
    }
  }

  // Twelve wrapped rolls along the farm lane, lit from the inside, towards
  // the house.
  bales(track:{lat:number,lon:number},frameAt:(x:number,z:number,yaw:number)=>Frame,clear:(p:Frame)=>boolean) {
    const dx=(road624.lon-track.lon)*45400,dz=(track.lat-road624.lat)*111500
    // The level home straight of the lane, from the corner to the yard.
    const [a,b]=[brekkaLane.points[6],brekkaLane.points[7]].map(([x,z])=>({x:x+dx,z:z+dz}))
    const length=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/length,uz=(b.z-a.z)/length
    const yaw=Math.atan2(-uz,ux)
    for(let i=0;i<slots.bales;i++) {
      const s=5+i*(length-10)/(slots.bales-1)
      let p:Frame|undefined
      // Prefer the uphill verge. Step over the lane where a fence or a
      // racing line has that side.
      for(const off of [-3.5,3.5,-5.4,5.4]) {
        const q=frameAt(a.x+ux*s-uz*off,a.z+uz*s+ux*off,yaw)
        if(clear(q)) {p=q;break}
      }
      if(!p)continue
      p.shade(2.2,2.3,.7,'oval')
      this.rolls.push({p,part:i})
      const at=(u:number)=>p.point(u,.66,0)
      this.tubes.stroke([at(-.4),at(.4)],this.glass('bales',i,{radius:0,halo:3.2,glow:1.5}))
      this.pool('bales',i,p,.26,{wide:.6,deep:.6,high:1.5,reach:4.2,cell:2.5})
      if(i===6)this.place('bales',p,0,.7,0)
    }
  }

  // Álfadalur: a lantern over the cellar door, and the hand-sized window of
  // the people next door in the rock beside it.
  private lantern(p:Frame) {
    const q=p.at(0,2.86,2.86),at=(x:number,y:number)=>q.point(x,y,0)
    const warm=this.glass('alfadalur',0,{radius:.04,halo:.55})
    this.tubes.stroke([at(-.34,0),at(-.42,.78),at(-.2,1.06),at(.2,1.06),at(.42,.78),at(.34,0)],warm,true)
    this.tubes.stroke([at(-.42,.78),at(.42,.78)],warm)
    this.tubes.stroke([at(-.12,1.06),at(-.1,1.3),at(.1,1.3),at(.12,1.06)],warm)
    // The flame.
    this.tubes.stroke([at(0,.14),at(-.13,.3),at(0,.64),at(.13,.3)],this.glass('alfadalur',0,{radius:.034,halo:1.5,color:0xffc04a,glow:.7}),true)
    q.box(0x2d2a26,0,-.09,-.05,.84,.1,.2)
    q.beam(0x2d2a26,[0,-.8,-.5],[0,-.05,-.05],.09)
    const rock=p.ground(6.6,3.7,-.35)
    rock.shade(4.4,3.8,.7,'oval')
    p.kit.add(elfStone(rock))
    const pane=rock.at(.12,.92,1.2)
    const door=0xffc861
    pane.box(0x2a2620,0,0,-.03,.36,.46,.1)
    const w=(x:number,y:number)=>pane.point(x,y,.05)
    const gold={radius:.018,halo:.3,color:door}
    this.tubes.stroke([w(-.13,-.17),w(-.13,.07),w(0,.19),w(.13,.07),w(.13,-.17)],this.glass('alfadalur',1,gold),true)
    this.tubes.stroke([w(0,-.17),w(0,.19)],this.glass('alfadalur',1,{...gold,radius:.011}))
    this.tubes.stroke([w(-.13,0),w(.13,0)],this.glass('alfadalur',1,{...gold,radius:.011}))
    this.tubes.stroke([w(-.05,-.05),w(.05,.03)],this.glass('alfadalur',1,{radius:0,halo:.9,color:door,glow:.9}))
    this.pool('alfadalur',0,p.at(0,0,2.86),.24,{wide:.4,high:3.4,reach:8.5,gable:true})
    this.pool('alfadalur',1,rock.at(.12,0,1.25),.2,{high:.95,reach:3,gable:true,cell:1})
    this.place('alfadalur',q,0,.5,0)
  }

  // Six arms over Hraun, each a letter of its own, turning their light round.
  private snowflake(p:Frame,d:number) {
    const q=p.at(0,8.15,d/2-2.6),r=2.05,iron=0x2c3844
    q.beam(iron,[0,-3.9,-.14],[0,.1,-.12],.11)
    for(const s of [-1,1])q.beam(iron,[s*1.3,-3.6,-.14],[0,-1.5,-.12],.07)
    for(let i=0;i<6;i++) {
      const a=Math.PI/2-i*turn/6,c=Math.cos(a),s=Math.sin(a)
      const at=(u:number,v=0)=>q.point(u*c-v*s,u*s+v*c,0)
      const glass=this.glass('hraun',i+1,{radius:.075,halo:1.05})
      this.tubes.stroke([at(.42),at(r)],glass)
      this.tubes.stroke([at(1.02+.5,.44),at(1.02),at(1.02+.5,-.44)],glass)
      this.tubes.stroke([at(1.5+.36,.31),at(1.5),at(1.5+.36,-.31)],this.glass('hraun',i+1,{radius:.05,halo:.5,color:0xd9ccff}))
    }
    const hub=Array.from({length:6},(_,i)=>q.point(.42*Math.cos(Math.PI/2-i*turn/6),.42*Math.sin(Math.PI/2-i*turn/6),0))
    this.tubes.stroke([q.point(-.05,0,-.02),q.point(.05,0,-.02)],this.glass('hraun',0,{radius:0,halo:4.2,glow:.55}))
    this.tubes.stroke(hub,this.glass('hraun',0,{radius:.055,halo:.45,color:0xe9e0ff}),true)
    this.pool('hraun',0,p.at(0,0,d/2),.16,{wide:1.6,high:8.2,reach:12,gable:true,cell:1.6})
    this.place('hraun',q,0,0,0)
  }

  // The beacon of Guðnabúð sweeps the pass once every four seconds. It stands
  // in a dark cage on the round marker of the real shelter, which stays as it is.
  beacon(p:Frame) {
    const q=p.at(-1.16,3.42,1.46),ring=(r:number,y:number)=>
      Array.from({length:10},(_,i)=>q.point(r*Math.cos(i*turn/10),y,r*Math.sin(i*turn/10)))
    const cage:Glass={channel:darkSlot,color:0,radius:.05,halo:.1,glow:0}
    for(const [r,y] of [[.27,-.02],[.21,.88],[.08,.95]])this.tubes.stroke(ring(r,y),cage,true)
    for(let i=0;i<4;i++) {
      const c=Math.cos(i*turn/4+.4),s=Math.sin(i*turn/4+.4)
      this.tubes.stroke([q.point(.27*c,-.02,.27*s),q.point(.21*c,.88,.21*s)],{...cage,radius:.022})
    }
    const amber={radius:.045,halo:.7}
    for(const [r,y] of [[.2,.16],[.2,.42],[.17,.68]])this.tubes.stroke(ring(r,y),this.glass('gudnabud',0,amber),true)
    const from=q.point(0,.42,0)
    for(const s of [1,-1]) {
      const to=q.point(0,-.6,s*95)
      this.tubes.stroke([from,to],this.glass('gudnabud',1,{radius:0,halo:s>0?6.8:4.2,glow:1,beam:s>0?1.1:.5,spin:2}))
    }
    this.tubes.pivot[1].copy(from)
    this.tubes.axis[1].set(0,1,0)
    this.pool('gudnabud',0,p.at(-1.16,0,1.46),.22,{high:3.8,reach:8.5})
    this.place('gudnabud',q,0,.4,0)
  }

  // Two rails on each wall of the bridge at 788, in the nine colours of the
  // valley, running with the wheels.
  rails(land:Land,world:Frame) {
    const {position,right}=land.track.at(bridge)
    const p=world.at(position.x,position.y,position.z,Math.atan2(-right.z,right.x))
    const edge=descentWidth(bridge)/2+.17,n=slots.bridge,half=4.6
    for(const side of [-1,1]) {
      const x=side*edge
      for(const z of [-3.9,-1.95,0,1.95,3.9])
        this.tubes.stroke([p.point(x,.5,z),p.point(x+side*.05,1.16,z)],{channel:darkSlot,color:0,radius:.035,halo:.1,glow:0})
      for(const [y,out] of [[.8,.02],[1.16,.05]]) {
        // One long tube, a colour to a piece. Its ends dip to the corner posts.
        const rail=Array.from({length:n},(_,i)=>p.point(x+side*out,y-(i%(n-1)?0:.2),half-2*half*i/(n-1)))
        this.tubes.stroke(rail,i=>this.glass('bridge',i,{color:bridgeColors[i],radius:.055,halo:.8}))
      }
    }
    for(let i=0;i<n;i++)this.pool('bridge',i,p.at(0,0,3.3-6.6*i/(n-1)),.22,{wide:edge-1.4,high:1.1,reach:1.35,color:bridgeColors[i],deck:p.origin.y+.05,cell:1.4})
    this.place('bridge',p,0,1,0)
  }

  /** Levels for this moment. The seconds are real time, so a sign finishes
      lighting in a paused frame and with motion off. */
  update(now:number,clock=this.time.value) {
    // From high over the valley, and in the photograph taken there, the word on the hall is whole.
    const {levels,angle}=this.tubes,mended=this.book.mended||this.tubes.across.value>1
    for(const id of this.mounted.keys()) {
      const state=this.book.state(id)
      let seen=this.seen.get(id)
      // A valley that opens with its signs lit has had them lit for hours.
      if(!seen)this.seen.set(id,seen={state,at:now-99})
      else if(seen.state!==state)this.seen.set(id,seen={state,at:now})
      const [first,count]=neonSlots[id]
      for(let i=0;i<count;i++)levels[first+i]=neonLevel(id,i,state,now-seen.at,clock,mended)
    }
    angle[0]=.16+wrenchTurn(clock)
    angle[1]=-clock*turn/4
  }

  finish() {
    if(!this.mounted.size)return
    const root=this.root=new T.Group()
    root.name='Neonnóttin'
    const tubes=this.tubes.meshes(this.light)
    // Both draws share their uniforms. The first one drawn sets them.
    const pixel=(tubes[0].material as T.ShaderMaterial).uniforms.pixel,view=new T.Vector4()
    tubes[0].onBeforeRender=renderer=>{
      renderer.getCurrentViewport(view)
      pixel.value=2/Math.max(1,view.w)
      this.update(performance.now()/1000)
    }
    // Far off, the glow of a roll is enough.
    if(this.rolls.length)root.add(ranged(glowingRolls(this.rolls,this.tubes.levels,this.light),1500))
    const pools=this.ground()
    if(pools)root.add(pools)
    root.add(...tubes)
    root.userData.neon=this
    return root
  }

  private ground() {
    const {position,glow,spread,slot,index}=this.pools
    if(!index.length || this.light==='day')return
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geometry.setAttribute('glow',new T.Float32BufferAttribute(glow,3))
    geometry.setAttribute('spread',new T.Float32BufferAttribute(spread,3))
    geometry.setAttribute('slot',new T.Float32BufferAttribute(slot,1))
    geometry.setIndex(index)
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      name:'Neon pools',uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),level:{value:this.tubes.levels},covered:this.tubes.covered,night:{value:neonPower[this.light]}},
      vertexShader:`
        attribute vec3 glow,spread; attribute float slot;
        uniform float level[${channels}]; uniform float night,fogDensity; uniform vec2 covered; varying vec3 shine,from;
        void main(){
          if(slot>=covered.x && slot<covered.y) {gl_Position=vec4(2.,0.,0.,1.);return;}
          from=spread;
          vec4 p=modelViewMatrix*vec4(position,1.);
          float haze=fogDensity*.6*length(p.xyz);
          shine=glow*level[int(slot+.5)]*night*exp(-haze*haze);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 shine,from;
        void main(){
          float away=dot(from.xy,from.xy),rim=max(0.,1.-away),lamp=1.+from.z*away;
          gl_FragColor=vec4(shine*rim*rim*rim*rim/(lamp*sqrt(lamp)),1.);
          #include <colorspace_fragment>
          // Wet grass gives a little back even in the darkest field.
          gl_FragColor.rgb*=.48;
        }`,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,fog:true,
      polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-30,
    }))
    mesh.name='Neon · light on the ground'
    mesh.frustumCulled=false
    mesh.renderOrder=1
    return mesh
  }
}

// Álfasteinninn: one weathered boulder with moss on its shoulders.
function elfStone(p:Frame) {
  const geometry=new T.IcosahedronGeometry(1,4),position=geometry.attributes.position
  const colors=new Float32Array(position.count*3),stone=new T.Color(),moss=new T.Color(0x5d6b31)
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const lump=Math.sin(2.3*x+1.7*z+.6)*.11+Math.sin(4.1*y-3.3*x+1.2)*.055+Math.sin(7.7*z+5.1*x-2.*y)*.03
    const r=1+lump+Math.max(0,z-.74)*-.35
    position.setXYZ(i,x*r*1.62+.16*y,Math.max(-.35,y*r*1.2+.72),z*r*1.28)
    const top=ease((y+lump*2.4-.28)/.42),grain=.5+.5*Math.sin(19*x+13*y)*Math.sin(17*z-11*y)
    stone.setHex(0x6e6d66).multiplyScalar(.7+.4*grain).lerp(moss,top*.85).multiplyScalar(.62+.38*ease((y+1)/1.1))
    stone.toArray(colors,i*3)
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  fastNormals(geometry)
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}))
  mesh.position.copy(p.origin)
  mesh.rotation.y=p.yaw
  mesh.name='Álfasteinninn'
  return mesh
}

// White film over hay, with the lamp somewhere in the middle: brightest
// where the wrap faces the eye, ribbed where the film overlaps.
function glowingRolls(rolls:readonly {p:Frame,part:number}[],levels:Float32Array,light:SkyLight) {
  // The rolls of the hayfields, laid across their own axis.
  const geometry=wrappedRoll()
  const slot=new Float32Array(rolls.map(({part})=>neonSlots.bales[0]+part))
  geometry.setAttribute('slot',new T.InstancedBufferAttribute(slot,1))
  const material=new T.MeshLambertMaterial({color:0xe9ede6,vertexColors:true})
  material.customProgramCacheKey=()=>'neon-bales'
  material.onBeforeCompile=shader=>{
    shader.uniforms.level={value:levels}
    shader.uniforms.night={value:neonPower[light]}
    shader.vertexShader=`attribute float slot; uniform float level[${channels}]; varying float lamp; varying vec3 film;\n`+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlamp=level[int(slot+.5)]; film=position;')
    shader.fragmentShader='uniform float night; varying float lamp; varying vec3 film;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float face=abs(dot(normal,normalize(vViewPosition)));
        vec2 end=film.xy-vec2(0.,.63);
        float a=atan(end.y,end.x),r=length(end)/.7;
        float lap=abs(fract(film.z*3.1+.06*sin(a*3.))-.5);
        float rib=smoothstep(.0,.12,lap),pleat=.5+.5*sin(a*21.+film.z*7.+2.*sin(a*5.));
        float cap=smoothstep(.62,.72,abs(film.z));
        // Straw in the film: rings and folds at the ends, laps along the side.
        float ring=.5+.5*sin(r*26.+1.4*sin(a*3.));
        float straw=mix((.72+.28*rib)*(.88+.12*pleat),(.66+.34*pleat*r)*(.8+.2*ring),cap);
        outgoingLight*=mix(1.,straw,.4);
        vec3 core=mix(vec3(1.,.38,.05),vec3(1.,.74,.27),smoothstep(.2,.95,face*straw));
        outgoingLight=outgoingLight*(1.-.72*min(1.,lamp*night))+core*straw*(.34+1.25*face*face)*(1.-.35*cap*r*r)*lamp*night;
        #include <opaque_fragment>`)
  }
  const mesh=new T.InstancedMesh(geometry,material,rolls.length)
  const matrix=new T.Matrix4(),q=new T.Quaternion(),one=new T.Vector3(1,1,1),up=new T.Vector3(0,1,0)
  rolls.forEach(({p,part},i)=>mesh.setMatrixAt(i,matrix.compose(p.origin,q.setFromAxisAngle(up,p.yaw+Math.PI/2+Math.sin(part*2.3)*.12),one)))
  mesh.name='Heyljósin · bales'
  return mesh
}
