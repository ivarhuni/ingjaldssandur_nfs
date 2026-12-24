import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { table } from './bakery-room'
import { ease, mix, near, type Ask, type Station } from './bakery-station'
import { drop, kneaded, moulded } from './bakery-dough'
import { dust, grain, grains, keep, kinds, mould, wear, type Kind, type Loaf } from './bakery-shapes'
import { Make } from './bakery-make'
import { carve, egg } from './bakery-skin'
import { pot, type Rise } from './bakery-rise'

// Shaping. Copper moulds on the back of the table: a car, a sheep, Adda
// Langamma's hat, a tractor, a heart. The chosen one stands a little higher
// than the others. Hold, and it comes down on the lump, and what stands there
// when it comes off is the bread that is baked and eaten: nobody pulls it out of
// shape again.

const view:View={eye:[-.06,1.62,1.00],aim:[-.06,1.075,-.42],fov:52}
const close:View={eye:[.0,1.40,.50],aim:[0,.955,-.24],fov:35}
/** The three of them on the tray, and Gummi behind it. */
const full:View={eye:[.42,1.62,1.15],aim:[.58,1.10,-.50],fov:49}
export const breads=3
const spot:{readonly x:number,readonly z:number}={x:0,z:-.20}
const place=(i:number)=>[-.86+i*.36,-.62] as const
/** The end of the table where the pot waits, and the other one where the tray does. */
const left={x:-.78,z:.02} as const
const tray={x:.86,z:-.26} as const
const trayPlace=(i:number)=>[tray.x+[-.02,.02,-.02][i],tray.z+(i-1)*.27] as const
/** Seconds after the last choice until the mould comes down: without a key, with one that has been down all the time, and with a fresh press. */
const alone=6.5,held=1.3,fresh=.3
/** Seconds he has for his first choice once he has been told that he may choose. */
const answer=1.6
/** How steeply the brush is held, and where the hand has it, seen from the tips of its bristles. */
const tilt=.78,turn=1.38,grip=[.164,.190,.036] as const
/** Seconds until the hand is at the mould, and how far to its own side the sleeve lies then: beside the bread, not over it. */
const fetch=.26,wide=.22
/** The tools come in from beyond the end of the table. */
const beyond=2.3

export class Shape implements Station {
  readonly id='shape'
  done=false
  ask:Ask
  readonly patience=Infinity
  get sides() { return this.phase==='choose' }
  /** All three are there, he only has not seen them side by side. */
  get mute() { return this.loaves.length>=breads }
  readonly loaves:Loaf[]=[]
  readonly root=new T.Group()
  phase:'lay'|'come'|'choose'|'stamp'|'dress'|'tray'|'full'='lay'
  /** Told the moment a mould has come down. */
  onStamp?:(kinds:readonly Kind[])=>void
  /** What the moulds have made, in order. */
  readonly chosen:Kind[]=[]
  private readonly tools=new T.Group()
  private readonly moulds:T.Mesh[]=[]
  private readonly tray:T.Mesh
  private readonly raisin:T.BufferGeometry
  private readonly brush:T.Mesh
  private readonly slate:T.Mesh
  private readonly shade=new T.Vector4()
  private t=0
  private pick=0
  private steered=false
  /** Somebody has gone from one mould to another. */
  private ways=false
  /** Somebody pressed while the moulds were waiting: he means this one. */
  private meant=false
  /** Seconds since he was told that he may choose. */
  private quiet=0
  /** He is being told now, or is about to be: a pedal that is still down from the step before chooses nothing. */
  listening=false
  constructor(private readonly k:Kitchen,private readonly rise:Rise) {
    const paint=k.room.paint
    this.root.name='Bakehouse · shaping';this.root.visible=false
    kinds.forEach((kind,i)=>{const m=new Make();m.add(mould(kind),[0,0,0],{tone:0xc9743c,stuff:'copper'});const mesh=m.mesh(paint,'Mould · '+kind),[x,z]=place(i);mesh.position.set(x,table.top,z);this.root.add(mesh);this.moulds.push(mesh)})
    const t=new Make()
    t.box([0,.006,0],[.42,.008,.86],{tone:0x3a3c42,stuff:'iron',rough:.45},.003)
    for(const s of [-1,1]){t.box([s*.21,.014,0],[.010,.022,.86],{tone:0x3a3c42,stuff:'iron',rough:.45},.003);t.box([0,.014,s*.43],[.42,.022,.010],{tone:0x3a3c42,stuff:'iron',rough:.45},.003)}
    this.tray=t.mesh(paint,'Bakehouse · baking tray');this.tray.position.set(tray.x,table.top,tray.z);this.root.add(this.tray)
    // A slate from the mountain to work on: pale dough on a dark stone.
    const s=new Make();s.box([spot.x,table.top-.004,spot.z],[.56,.016,.38],{tone:0x2c3a41,stuff:'stone',rough:.5},.006)
    this.slate=s.mesh(paint,'Bakehouse · slate');this.root.add(this.slate)
    const r=new Make();r.add(carve((x,y,z)=>egg(x,y,z,0,0,0,.0105,.0120,.0075)+.0009*Math.sin(x*520)*Math.sin(y*430),[-.015,-.016,-.012],[.015,.016,.012],.0021),[0,0,0],{tone:0x1c0c08,rough:.24,stuff:'plain'})
    r.add(new T.SphereGeometry(.0026,8,6),[-.0036,.0048,.0062],{tone:0xffffff,stuff:'glow',rough:1.2})
    this.raisin=r.geometry()
    // A flat pastry brush: straw-coloured bristles five centimetres wide and one thick, their tips where it stands.
    const b=new Make()
    for(let i=0;i<9;i++){const long=.044+.004*((i*.618)%1);b.box([(i-4)*.0057,.0012*(i%2),.052-long/2],[.0056,.0090,long],{tone:i%2?0xecd9a6:0xe0c88c,stuff:'hair'},.002)}
    b.box([0,.0005,.060],[.054,.0135,.020],{tone:0xb9a05c,stuff:'copper',rough:.35},.003);b.box([0,.0005,.145],[.030,.0125,.155],{tone:0xc79560,stuff:'wood',grain:2},.006)
    this.brush=b.mesh(paint,'Bakehouse · brush');this.brush.visible=false;this.brush.rotation.set(-tilt,turn,0,'YXZ');this.root.add(this.brush)
    this.tools.add(this.tray,this.slate,...this.moulds);this.root.add(this.tools)
    k.house.add(this.root)
  }
  /** The breads that are there already: those that were chosen before, and at the oven or at the table as many more as it takes. */
  restore(k:Kitchen,saved:readonly Kind[],all:boolean) {
    const want=saved.slice(0,breads)
    if(all)while(want.length<breads)want.push(kinds.find(q=>!want.includes(q))!)
    while(this.loaves.length<want.length) {
      const i=this.loaves.length,kind=want[i]
      this.cast(k,kind);k.rewrap();this.pick=kinds.indexOf(kind);this.lift(k)
      const [x,z]=trayPlace(i),l=this.loaves[i];l.root.position.set(x,table.top+.012,z);l.root.rotation.y=.18*(i-1)
    }
    if(want.length)this.root.visible=true
  }
  begin(k:Kitchen) {
    this.rise.keep(k)
    this.root.visible=this.tray.visible=this.slate.visible=true;this.done=false
    for(const m of this.moulds)m.visible=true
    k.shade=4.6;k.shown=false;k.still=false
    k.gummi.stand.x=.84;k.gummi.stand.z=-1.36;k.gummi.stand.yaw=-.25
    k.look(view,.55)
    this.rise.left(1-.31*this.loaves.length)
    this.ask=this.loaves.length<breads?'sides':undefined;this.ways=this.meant=false
    this.go('lay');this.slide(k)
  }
  end(k:Kitchen) { this.brush.visible=false;k.blue.aside=k.red.aside=0;k.still=false;k.pots.length=0 }
  /** Everything goes into the oven: the table is empty. */
  clear() { this.tools.visible=false;this.rise.clear() }
  private go(phase:Shape['phase']) { this.phase=phase;this.t=0 }
  // Blue draws the pot by its handle to the left end; red takes the lid away to the right and comes back with everything the shaping needs.
  private slide(k:Kitchen) {
    const {t}=this,{pot:p,cover}=this.rise,{blue,red}=k
    const push=ease((t-.15)/.85),out=ease((t-.10)/.55),in_=ease((t-.62)/.95)
    p.position.set(mix(pot.x,left.x,push),table.top,mix(pot.z,left.z,push))
    cover.visible=out<1;cover.position.x=mix(.50,2.1,out)
    this.tools.position.x=beyond*(1-in_)
    // The breads that are on the tray already come in with it.
    this.loaves.forEach((l,i)=>{l.root.position.x=trayPlace(i)[0]+this.tools.position.x})
    // Where the slate comes to lie there is no flour.
    if(t>1.1)k.flour.wipe(spot.x,spot.z,.40,.16)
    blue.to(p.position.x-.27,table.top+.11,p.position.z+.05,.6).aim(.05,-1.1,-.55)
    if(t<.62)red.to(Math.min(1.5,cover.position.x+.05),table.top+.16,-.12,.4).aim(-.1,-.6,-.4)
    else red.to(Math.min(1.5,tray.x+this.tools.position.x+.02),table.top+.10,tray.z+.33,.35).aim(.0,.1,.1)
  }
  /** The next lump comes out of the pot. */
  private fresh(k:Kitchen) {
    const d=k.dough
    for(const h of d.holds)drop(h)
    k.still=false;d.d=grain;k.lump(Math.min(760,d.cap),left.x,left.z);k.ways(kneaded);d.ways.thick=5
    d.put(left.x,table.top+.115,left.z);dust(k.doughMesh.material,undefined)
    this.go('come')
    const free=kinds.findIndex(q=>!this.chosen.includes(q));this.pick=free<0?0:free
  }
  update(dt:number,k:Kitchen) {
    this.t+=dt
    const {t}=this,{dough:d,blue,red,gummi,pedal}=k,n=this.loaves.length
    for(const h of k.hands){h.pull=1.6;h.aside=0}
    this.ask=this.phase==='choose'||!n&&(this.phase==='lay'||this.phase==='come')?this.ways?'hold':'sides':undefined
    gummi.look.set(this.phase==='lay'?0:d.centre[0],1,this.phase==='lay'?-.2:d.centre[2])
    d.blow=0;d.torn=0
    k.pots.length=0;k.pots.push(this.shade.set(this.rise.pot.position.x,table.top+.10,this.rise.pot.position.z,.20))
    const chosen=this.moulds[this.pick]
    this.moulds.forEach((m,i)=>{if(this.phase==='stamp'&&i===this.pick)return;const [x,z]=place(i),up=this.phase==='choose'&&i===this.pick?.04:0;m.position.set(x,near(m.position.y,table.top+up,14,dt),z);m.rotation.y=0})
    if(this.phase==='lay') {
      this.slide(k)
      if(t>1.6)if(n>=breads){k.shown=false;this.go('full')}else this.fresh(k)
    } else if(this.phase==='come') {
      // Straight up out of the pot, over the rim, and down on the slate.
      const up=ease(t/.42),over=ease((t-.34)/.52),down=ease((t-.80)/.30)
      this.rise.left(1-.31*n-.31*up)
      d.ball(200,.085,dt)
      if(t<1.12)d.bear(mix(left.x,spot.x,over),table.top+.115+.31*up-.32*down,mix(left.z,spot.z,over),dt,16)
      else d.gather(80,.09,dt)
      const [cx,cy,cz]=d.centre,off=ease((t-1.0)/.25)
      blue.pull=2.4;blue.to(cx-.03-.30*off,cy+.12+.05*off,cz+.10,.75-.5*off).aim(-.1,-.25,-.15)
      red.to(.42,table.top+.24,.10,.2).aim(.1,.4,.3)
      if(t>=1.12&&t-dt<1.12){d.ways.thick=kneaded.thick;k.lay(.35,spot.x,spot.z)}
      if(t>1.3){this.steered=this.meant=false;this.quiet=0;this.go('choose')}
    } else if(this.phase==='choose') {
      d.gather(80,.09,dt);for(let i=0;i<d.n;i++){d.v[3*i]+=(spot.x-d.centre[0])*14*dt;d.v[3*i+2]+=(spot.z-d.centre[2])*14*dt}
      // Left and right go from mould to mould, also when one of them was down before the moulds were ready.
      const s=pedal.steer
      if(Math.abs(s)>.5){if(!this.steered){this.steered=this.ways=true;this.meant=false;this.pick=(this.pick+Math.sign(s)+kinds.length)%kinds.length;k.sound()?.clink(.4);this.t=0}}else this.steered=false
      if(pedal.press)this.meant=true
      this.quiet=this.listening?0:this.quiet+dt
      // The mould that stands up is the sign. Both hands wait beside the slate until he takes it.
      blue.to(-.36,table.top+.20,.12,.2).aim(.1,-.6,-.4);red.to(.36,table.top+.20,.12,.2).aim(.1,.6,.4)
      if(this.meant?t>fresh:pedal.down&&t>held&&(n>0||this.ways||this.quiet>answer)||t>alone)this.go('stamp')
    } else if(this.phase==='stamp') {
      // The hand goes for it; then up, over, and down.
      const s=t-fetch,kind=kinds[this.pick],[x,z]=place(this.pick),over=ease(s/.42),fall=s>.62?Math.min(1,((s-.62)/.11)**2):0,off=ease((s-1.15)/.35),back=ease((s-1.4)/.4)
      const mx=mix(mix(x,spot.x,over),x,back),mz=mix(mix(z,spot.z,over),z,back),lift=.34*Math.sin(Math.max(0,Math.min(1,s/.42))*Math.PI/2)
      const y=s<.62?table.top+mix(.04,0,over)+lift:mix(table.top+.34,table.top+.002,fall)+.34*off*(1-back)
      chosen.position.set(mx,y,mz)
      const [one,rest]=x<-.3?[blue,red]:[red,blue],o=rest===blue?-1:1
      one.aside=s<1.4?wide:0
      one.pull=4;one.to(mx+.03,y+.255,mz+.03,.5).aim(-.25,o*-.85,0);rest.to(o*.36,table.top+.18,.12,.2).aim(.1,o*.6,o*.4)
      if(s<.73){d.gather(80,.09,dt)}
      else if(s-dt<.73) {
        this.cast(k,kind);k.rewrap();k.shown=true
        this.chosen.push(kind);this.onStamp?.(this.chosen)
        k.whump(1,spot.x,spot.z,0);gummi.act('clap',1.2)
        k.crumbs.throw('crumb',34,spot.x,table.top+.06,spot.z,.8,{up:.5,wide:1.5,spread:.13})
      }
      if(s>=1.35&&s-dt<1.35)k.look(close,.7)
      if(s>1.85)this.go('dress')
    } else if(this.phase==='dress') {
      // Egg from the brush makes it shine, once along it, and two raisins let it see.
      const e=t/1.5,x=mix(-.11,.12,ease(e)),{brush}=this
      brush.visible=t<1.5;red.pull=3
      // The handle points away to the right, so that the hand never hides the bread. The bristles lie on the crust wherever the hand has got to.
      red.to(spot.x+x+grip[0],this.height(k,x)+grip[1],spot.z+.02+grip[2],.9).aim(.1,.75,0)
      brush.position.set(red.at.x-grip[0],0,red.at.z-grip[2]);brush.position.y=this.height(k,brush.position.x-spot.x)+.002
      blue.to(-.36,table.top+.18,.08,.3).aim(.1,-.4,-.3)
      for(let i=0;i<d.n;i++){const a=3*i;if(Math.abs(d.x[a]-spot.x-x)<.05)d.wet[i]=Math.min(.7,d.wet[i]+dt*5);d.flour[i]*=1-1.2*dt}
      k.rewrap()
      if(t>1.7){this.lift(k);this.brush.visible=false;this.go('tray')}
    } else if(this.phase==='tray') {
      // To the tray, with its shadow.
      const loaf=this.loaves[n-1],[x,z]=trayPlace(n-1),e=ease(t/.75),r=loaf.root.position
      r.set(mix(spot.x,x,e),table.top+.012*e+.22*Math.sin(e*Math.PI),mix(spot.z,z,e));loaf.root.rotation.y=.18*(n-2)*e
      blue.to(r.x-.17,r.y+.09,r.z+.09,.3).aim(.0,-.7,-.9);red.to(r.x+.17,r.y+.09,r.z+.09,.3).aim(.0,.7,.9)
      if(t<=dt)k.look(n>=breads?full:view,.6)
      if(t>=.75&&t-dt<.75)k.lay(.16,x,z)
      if(t>1.05)if(n>=breads)this.go('full');else this.fresh(k)
    } else {
      // All three of them, side by side.
      blue.to(-.40,table.top+.16,.10,.2).aim(.1,-.5,-.3);red.to(.42,table.top+.16,.12,.2).aim(.1,.5,.3)
      if(t>1.5&&!this.done){this.done=true;gummi.act('thumb',1.4)}
    }
  }
  /** The lump has the mould's own shape, every grain of it, and keeps it. */
  private cast(k:Kitchen,kind:Kind) {
    const d=k.dough,g=grains(kind,d.cap)
    d.clear();d.d=grain
    for(let i=0;i<g.length;i+=3)d.add(spot.x+g[i],table.top+.15*grain+g[i+1],spot.z+g[i+2])
    for(let i=0;i<d.n;i++)d.flour[i]=.35*((i*.618)%1)
    d.centre[0]=spot.x;d.centre[1]=table.top+.08;d.centre[2]=spot.z
    k.ways(moulded);k.still=true;dust(k.doughMesh.material,kind,spot.x,table.top,spot.z)
  }
  /** How high the bread is at a place along it. */
  private height(k:Kitchen,x:number) { const d=k.dough;let top=table.top+.02;for(let i=0;i<d.n;i++){const a=3*i;if(Math.abs(d.x[a]-spot.x-x)<.025&&d.x[a+1]>top)top=d.x[a+1]}return top }
  private lift(k:Kitchen) {
    const d=k.dough,kind=kinds[this.pick],e:[number,number,number][]=[]
    // Raisins on the side that looks at us: eyes for whoever has a head.
    const at=(x:number,y:number)=>{let best=-1e9,z=spot.z;for(let i=0;i<k.skin.corners;i++){const a=k.skin.position.array as Float32Array,q=3*i,g=Math.hypot(a[q]-x,a[q+1]-y);if(g<.018&&a[q+2]-g*.5>best){best=a[q+2]-g*.5;z=a[q+2]}}e.push([x,y,z+.002])}
    const [,cy]=d.centre
    if(kind==='sheep'){at(spot.x-.120,table.top+.160)}else if(kind==='car'){at(spot.x-.128,table.top+.075);at(spot.x+.128,table.top+.075)}
    else if(kind==='tractor')at(spot.x-.115,table.top+.105)
    // A heart has no eyes: one raisin, in the middle. A hat is a hat.
    else if(kind==='heart')at(spot.x,cy)
    const loaf=keep(k.skin,d,k.light,kind,table.top,e,this.raisin,k.room.paint)
    loaf.root.position.set(spot.x,table.top,spot.z);k.house.add(loaf.root);wear(loaf.mesh.material,k.doughMesh.material)
    this.loaves.push(loaf);if(this.chosen.length<this.loaves.length)this.chosen.push(kind)
    d.clear();k.still=false;k.shown=false
  }
}