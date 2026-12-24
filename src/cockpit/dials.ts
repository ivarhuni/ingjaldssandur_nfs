import * as T from 'three'
import type { Bench } from './bench'
import { dialPicture, lampPicture, type Hand, type Scale } from './pictures'
import { digit } from './prints'
import { quietReading, Signals, signOf, type Reading, type Sign } from './signals'
import { alloy, gloss, mix, printed, shell, sign, strip, Trim, type Stuff } from './trim'

// Instruments one could take out and hold: deep cups with a printed face, a
// needle that has weight, a glass over all of it. The lamps between them and
// the band of lights over them belong to signals.ts.

/** What moves with the drive: a panel that is painted anew, or needles. */
export interface Instruments { update(dt:number, r:Reading):void, reset?():void, /** Somebody sits down in the middle of a drive: the needles stand where they belong. */ settle?(r:Reading):void }

export interface DialDress {
  layout:'pair'|'trio'|'wide'|'low'
  hand:Hand
  /** The colour and the shape of the needles. */
  needle:number
  slim?:boolean
  hub:Stuff
  ring:Stuff
  plate:Stuff
  /** How wide a ring lies round each dial, as a share of it. */
  lip?:number
  /** How brightly the faces glow after dark. */
  glow:number
  /** The colour of the light behind the faces after dark: a child knows by it whose car this is. */
  dusk:number
  /** Highest speed on the dial, km/h. */
  top:number
}

interface Dial { x:number, y:number, r:number, scale:Scale, read:(r:Reading)=>number }
interface Needle { group:T.Object3D, read:(r:Reading)=>number, at:number, speed:number, heavy:number }

const shift=(x:number,y:number,z:number)=>new T.Matrix4().makeTranslation(x,y,z)
/** Half the size of the plate they sit on. */
export const plate={ w:.164, h:.0615 }

function dialsOf(d:DialDress):Dial[] {
  const speed:Scale={ top:d.top, step:40, parts:4, name:d.layout==='trio' || d.layout==='wide' ? undefined : 'km/h', label:v=>String(v) }, rev:Scale={ top:8, step:1, parts:4, hot:7, label:v=>String(v), name:d.layout==='wide' ? undefined : 'x1000' }
  const tank:Scale={ top:4, step:1, parts:2, picture:'flame' }, warm:Scale={ top:4, step:1, parts:1, hot:3.4, picture:'warm' }
  const of=(x:number,y:number,r:number,scale:Scale,read:Dial['read']):Dial=>({x,y,r,scale,read})
  const kmh=(r:Reading)=>r.speed*3.6/d.top, rpm=(r:Reading)=>r.rpm/8000, nitro=(r:Reading)=>r.nitro, heat=(r:Reading)=>.40+.10*Math.min(1,r.speed/50)+(r.boost ? .16 : 0)
  if (d.layout==='trio') return [of(0,-.001,.0565,speed,kmh),of(-.103,-.004,.0425,rev,rpm),of(.103,-.004,.0425,tank,nitro)]
  if (d.layout==='wide') return [of(0,-.001,.0565,rev,rpm),of(-.103,-.004,.0425,speed,kmh),of(.103,-.004,.0425,tank,nitro)]
  if (d.layout==='low') return [of(-.082,-.002,.0545,speed,kmh),of(.082,-.002,.0545,rev,rpm)]
  return [of(-.0800,-.002,.0525,speed,kmh),of(.0800,-.002,.0525,rev,rpm),of(0,.0305,.0235,tank,nitro),]
}

function needle(t:Trim, d:DialDress, r:number) {
  const ink:Stuff={ paint:d.needle, rough:.38, glow:.16 }, w=r*(d.slim ? .030 : .048)
  t.plate(ink,shift(0,0,.0036),[[-w*.42,r*.86],[-w,0],[-w*.9,-r*.24],[w*.9,-r*.24],[w,0],[w*.42,r*.86]],.0010,.0003)
  t.turn(shift(0,0,0),28,[[.0012,r*.15],[.0050,r*.145,d.hub],[.0062,r*.115,d.hub],[.0064,0,d.hub]])
}

export class Dials implements Instruments {
  private readonly needles:Needle[]=[]
  readonly signals:Signals

  /** mount: X right, Y up, Z to the driver, its middle in the middle of the plate. */
  constructor(bench:Bench, mount:T.Object3D, private readonly d:DialDress) {
    this.signals=new Signals(bench.light)
    const {prints}=bench, dials=dialsOf(d)
    prints.numbers(d.hand.font.replace('$','112'),d.hand.ink==='#141414' ? '#ff5a28' : d.hand.ink,'#060708')
    bench.add('Instruments',t=>this.fixed(t,bench,dials),mount)
    for (const dial of dials) {
      const group=new T.Group()
      group.position.set(dial.x,dial.y,-.0075)
      mount.add(group)
      bench.add('Needle',t=>needle(t,d,dial.r),group,'moving')
      this.needles.push({ group, read:dial.read, at:0, speed:0, heavy:dial.r>.05 ? 1 : .7 })
    }
    for (const n of this.needles) this.point(n)
    bench.glass(plate.w*2-.004,plate.h*2-.004,mount).position.z=.0085
  }

  private fixed(t:Trim, bench:Bench, dials:readonly Dial[]) {
    const {d}=this, {prints}=bench, back=-.0105
    t.sheet(d.plate,24,10,(u,v)=>[mix(-plate.w,plate.w,u),mix(-plate.h,plate.h,v),back],{to:[0,0,1]})
    for (const {x,y,r,scale} of dials) {
      const face=prints.paint(r>.05 ? 384 : r>.03 ? 320 : 224,r>.05 ? 384 : r>.03 ? 320 : 224,dialPicture(d.hand,scale)), at=shift(x,y,back+.0008), lip=d.lip ?? .055
      t.card(printed(face,.55,d.glow),at,2*r,2*r,true)
      // The cup: a shoulder up from the plate, a rolled ring, and a dark wall down to the face.
      t.turn(shift(x,y,0),56,[[back,r*(1+lip)],[.0036,r*(1+lip*.9),d.ring],[.0044,r*(1+lip*.55),d.ring],[.0036,r*(1+lip*.25),d.ring],[.0010,r*1.005,d.ring],[back+.0009,r*.985,shell(0x16181b,.45)]])
      // The pin it turns on has a glint of its own.
      t.turn(shift(x,y,0),20,[[back,r*.05],[-.0040,r*.05,shell(0x08090a,.4)]])
    }
    const lamp=(name:Sign,x:number,y:number,s=.0150)=>{
      t.card(sign(signOf(name),prints.paint(104,104,lampPicture(name))),shift(x,y,back+.0016),s,s)
      t.block(shell(0x050506,.35),[x,y,back],[s+.0022,s+.0022,.0026],.0008)
    }
    // Pictures up both sides, the gear in the middle.
    const side=plate.w-.0135, small=d.layout==='pair' || d.layout==='low' ? .0150 : .0135
    ;(['rocket','shield','skid','drop'] as const).forEach((name,i)=>lamp(name,-side,.0335-i*.0205,small))
    ;(['flame','crown','flag','beam'] as const).forEach((name,i)=>lamp(name,side,.0335-i*.0205,small))
    if (d.layout==='pair') {
      this.window(t,0,-.0135,.0205,.0265)
      lamp('left',-.0112,-.0400,.0150); lamp('right',.0112,-.0400,.0150)
    } else if (d.layout==='low') {
      this.window(t,0,.0130,.0215,.0275)
      lamp('left',-.0110,-.0230,.0150); lamp('right',.0110,-.0230,.0150)
      lamp('brake',0,-.0440,.0140)
    } else {
      // The big dial carries it in its lap.
      this.window(t,0,-.0345,.0155,.0200)
      lamp('left',-.0585,.0480,.0130); lamp('right',.0585,.0480,.0130)
    }
  }

  /** A framed window with one digit. */
  private window(t:Trim, x:number, y:number, w:number, h:number) {
    t.block(this.d.ring,[x,y,-.0098],[w+.0034,h+.0034,.0036],.0011)
    t.card(printed(digit(0),.35,1.1),shift(x,y,-.0079),w,h)
  }


  reset() {
    this.signals.reset()
    for (const n of this.needles) { n.at=n.speed=0; this.point(n) }
  }

  settle(r:Reading) { for (const n of this.needles) { n.at=n.read(r); n.speed=0 } }

  private point(n:Needle) { n.group.rotation.z=(.75-1.5*Math.max(-.012,Math.min(1.02,n.at)))*Math.PI }

  update(dt:number, r:Reading) {
    this.signals.update(dt,r)
    const step=Math.min(dt,1/20)/3
    for (const n of this.needles) {
      // A coil spring against the weight of the needle: quick, with one small swing past the mark.
      const to=Math.max(n.read(r),this.signals.sweep)
      for (let i=0;i<3;i++) { n.speed+=((to-n.at)*330*n.heavy-n.speed*25)*step; n.at+=n.speed*step }
      this.point(n)
    }
  }
}

/** One round gauge in a cup of its own, for a pillar or a cowl. mount: X right, Y up, Z to the driver. */
export class Gauge {
  private readonly group=new T.Group()
  private at=0
  private speed=0
  constructor(bench:Bench, mount:T.Object3D, d:DialDress, scale:Scale, r:number, private readonly read:(r:Reading, dt:number)=>number) {
    const back=-.0085
    bench.add('Gauge',t=>{
      const body=shell(0x121316,.42)
      t.card(printed(bench.prints.paint(224,224,dialPicture(d.hand,scale)),.5,d.glow),shift(0,0,back+.0008),2*r,2*r,true)
      t.turn(shift(0,0,0),48,[[-.050,r*.55],[-.036,r*1.05,body],[-.012,r*1.20,body],[.0030,r*1.20,body],[.0046,r*1.13,d.ring],[.0040,r*1.04,d.ring],[.0010,r*1.005,d.ring],[back+.0009,r*.985,shell(0x16181b,.45)]])
      // The foot it stands on.
      t.block(body,[0,-r*.7,-.036],[r*.9,r*1.1,.026],.006)
    },mount)
    this.group.position.z=-.0062
    mount.add(this.group)
    bench.add('Needle',t=>needle(t,d,r),this.group,'moving')
    bench.glass(2*r,2*r,mount,true).position.z=.0030
    this.point()
  }
  private point() { this.group.rotation.z=(.75-1.5*Math.max(-.012,Math.min(1.02,this.at)))*Math.PI }
  reset() { this.at=this.speed=0; this.point() }
  update(dt:number, _f:unknown, r:Reading) {
    const to=this.read(r,dt), step=Math.min(dt,1/20)/3
    for (let i=0;i<3;i++) { this.speed+=((to-this.at)*260-this.speed*21)*step; this.at+=this.speed*step }
    this.point()
  }
}

/** The band of lights along an edge over the dials. line gives its place, 0..1 from the left; face which way it looks. */
export function revBand(t:Trim, line:(k:number)=>readonly [number,number,number], face:readonly [number,number,number], count=12, size=.0085) {
  for (let i=0;i<count;i++) {
    const k=(i+.5)/count, [x,y,z]=line(k), [ax,ay]=line(k-.01), [bx,by]=line(k+.01), lean=Math.atan2(by-ay,bx-ax)
    const frame=new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.atan2(-face[1],face[2]),0,lean,'XYZ')).setPosition(x,y,z)
    t.turn(frame,14,[[-.001,size*.66],[.0016,size*.62,shell(0x0a0b0c,.4)],[.0016,size*.48,strip(0,(i+.5)/count)],[.0034,size*.30,strip(0,(i+.5)/count)],[.0038,0,strip(0,(i+.5)/count)]])
  }
}

/** The bottle of blue: how much push is left. It stands upright, foot at the origin of its frame, h high. */
export function bottleOf(t:Trim, frame:T.Matrix4, h:number, coat:Stuff) {
  const up=frame.clone().multiply(new T.Matrix4().makeRotationX(-Math.PI/2)), r=h*.215, neck=alloy(0xd8dde3,.2)
  t.turn(up,40,[[0,0],[0,r*.90,coat],[h*.02,r,coat],[h*.10,r,coat],[h*.66,r,coat],[h*.75,r*.86,coat],[h*.80,r*.52,coat],[h*.82,r*.40,coat],[h*.86,r*.40,neck],[h*.87,r*.52,neck],[h*.92,r*.52,neck],[h*.93,r*.30,neck],[h*.98,r*.30,neck],[h*.985,0,neck]])
  // A valve wheel, two straps, and the window in front through which the blue shows.
  t.turn(up.clone().multiply(shift(0,0,h*.955)),6,[[0,r*.55],[h*.030,r*.55,shell(0xd6261c,.35)],[h*.034,0,shell(0xd6261c,.35)]])
  for (const y of [.14,.62]) t.turn(up,40,[[h*(y-.022),r*1.005],[h*(y-.018),r*1.05,shell(0x15161a,.5)],[h*(y+.018),r*1.05,shell(0x15161a,.5)],[h*(y+.022),r*1.005,shell(0x15161a,.5)]])
  const v=new T.Vector3(), put=(x:number,y:number,z:number)=>{ v.set(x,y,z).applyMatrix4(frame); return [v.x,v.y,v.z] as const }
  const out=new T.Vector3(0,0,1).transformDirection(frame), low=h*.20, high=h*.58, half=.62
  t.sheet(gloss(0x0a0c10),14,8,(u,q)=>{ const a=mix(-half-.10,half+.10,u); return put(Math.sin(a)*r*1.02,mix(low-h*.018,high+h*.018,q),Math.cos(a)*r*1.02) },{to:[out.x,out.y,out.z]})
  const cells=7
  for (let i=0;i<cells;i++) t.sheet(strip(2,(i+.6)/cells),12,2,(u,q)=>{ const a=mix(-half,half,u); return put(Math.sin(a)*r*1.045,mix(low,high,(i+.08+.84*q)/cells),Math.cos(a)*r*1.045) },{to:[out.x,out.y,out.z]})
}

export { quietReading }
