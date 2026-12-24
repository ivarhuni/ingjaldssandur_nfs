import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { table } from './bakery-room'
import { ease, mix, type Ask, type Station } from './bakery-station'
import { drop, kneaded } from './bakery-dough'
import { Can } from './bakery-ground'
import { Make } from './bakery-make'

// Rising. The dough goes into the red pot, the lid goes on, and then it is
// quiet: two warm mittens against the pot, and the lid that comes up by itself,
// a hand's breadth in ten seconds. Then the lid is laid aside and there it
// stands, a dome over the rim. The pot stays on the table; the shaping takes
// its dough from it.

export const pot={x:0,z:table.z+.02,r:.205,high:.20} as const
/** The inside of the pot, for the skin of what lies in it. */
const side={x:pot.x,z:pot.z,r:pot.r-.012,low:table.top+.012,rim:table.top+pot.high} as const
const view:View={eye:[0,1.42,1.02],aim:[0,1.04,-.40],fov:42}
const seat=table.top+pot.high
/** Seconds it grows with warm hands on the pot, and without. */
const warm=10,cool=14
/** How big it is when it falls asleep and when it is done, a point from the next. */
const small=1.06,grown=1.36
/** Where the lid lies in the end, flat, to the right of the pot. */
const aside={x:.50,z:table.z+.07} as const

export class Rise implements Station {
  readonly id='rise'
  done=false
  ask:Ask
  /** Nothing waits for a hand here: without one it only takes a little longer. */
  readonly patience=Infinity
  readonly root=new T.Group()
  /** The pot. Whatever is left in it goes along with it. */
  readonly pot=new T.Group()
  readonly cover:T.Mesh
  phase:'in'|'sleep'|'show'='in'
  /** How far the lid is above its seat, in metres. */
  get gap() { return this.cover.position.y-seat }
  private readonly can=new Can(pot.x,table.top,pot.z,pot.r-.008,pot.high)
  private readonly shade=new T.Vector4()
  private readonly rest:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  private t=0
  private press=0
  private base=.0262
  private wide=9
  constructor(k:Kitchen) {
    const m=new Make(),r=pot.r,h=pot.high
    m.turned([0,0,0],[[0,.0],[r-.02,.0],[r,.012],[r+.004,h*.5],[r+.002,h-.006],[r+.014,h],[r+.012,h+.007],[r-.006,h+.002],[r-.008,.02],[0,.012]],{tone:0xb8352a,stuff:'enamel'},56,(_x,y)=>y>h-.012?0x1c1a1c:undefined)
    for(const s of [-1,1])m.pipe([[s*(r+.002),h*.72,-.055],[s*(r+.050),h*.74,-.05],[s*(r+.050),h*.74,.05],[s*(r+.002),h*.72,.055]],.0095,{tone:0x1c1a1c,stuff:'enamel'})
    this.pot.add(m.mesh(k.room.paint,'Rising · pot'))
    const l=new Make()
    l.turned([0,0,0],[[r+.016,.0],[r+.018,.006],[r+.010,.012],[r*.6,.034],[r*.2,.046],[.030,.050],[.016,.060],[.017,.074],[.032,.086],[.030,.100],[0,.106]],{tone:0xb8352a,stuff:'enamel'},56,(x,y,z)=>{const q=Math.hypot(x,z);return y>.049||q>r+.008?0x1c1a1c:undefined})
    l.turned([0,-.002,0],[[r+.016,.002],[r*.6,.026],[0,.040]].reverse() as [number,number][],{tone:0xe6ded0,stuff:'enamel',turn:[0,0,0]},40)
    this.cover=l.mesh(k.light.paint({side:T.DoubleSide,key:'-both'}),'Rising · lid')
    this.rest=new T.Mesh(new T.BufferGeometry(),k.light.dough());this.rest.name='Rising · dough in the pot';this.rest.visible=false;this.rest.frustumCulled=false
    this.pot.add(this.rest)
    this.root.add(this.pot,this.cover);this.root.name='Bakehouse · rising';this.root.visible=false
    k.house.add(this.root)
  }
  begin(k:Kitchen) {
    const d=k.dough
    if(d.n<200||!k.shown)k.lump()
    k.still=false;k.ways(kneaded)
    this.base=d.d;this.press=0;this.done=false;this.ask=undefined;this.go('in')
    this.root.visible=true;this.rest.visible=false
    this.can.on=false;d.solids.push(this.can)
    this.wide=9
    this.stand(1.7);this.cover.position.set(pot.x+1.7,seat,pot.z);this.cover.rotation.set(0,0,0)
    k.look(view,.6)
    k.gummi.stand.x=.62;k.gummi.stand.z=-1.38;k.gummi.stand.yaw=-.15
  }
  private stand(dx:number) { this.pot.position.set(pot.x+dx,table.top,pot.z) }
  end(k:Kitchen) { k.skin.wall=undefined;const s=k.dough.solids,at=s.indexOf(this.can);if(at>=0)s.splice(at,1);k.pots.length=0 }
  private go(phase:Rise['phase']) { this.phase=phase;this.t=0 }
  update(dt:number,k:Kitchen) {
    this.t+=dt
    const {t,cover}=this,{dough:d,blue,red,pedal:{down}}=k
    for(const h of k.hands)h.pull=1.8
    d.blow=0;d.torn=0
    k.gummi.look.set(pot.x,1.05,pot.z)
    k.pots.length=0;k.pots.push(this.shade.set(this.pot.position.x,table.top+.10,pot.z,.20))
    if(this.phase==='in') {
      // The dough goes up, the red pot comes along below it, the lid comes off, in it goes, and the lid comes down.
      const push=ease((t-.12)/.68),up=ease(t/.42),off=ease((t-.72)/.30),down_=ease((t-1.10)/.34),on=ease((t-1.42)/.36)
      this.stand(1.7*(1-push))
      const x=pot.x+1.7*(1-push)+.44*off*(1-on),y=seat+.004+.34*off*(1-on)
      cover.position.set(x,y,pot.z);cover.rotation.z=-.30*off*(1-on)
      d.gather(140,.07,dt);d.ball(140,.11,dt)
      d.bear(pot.x,mix(table.top+.52,table.top+.125,down_)-(1-up)*.38,mix(d.centre[2],pot.z,Math.min(1,up+.2)),dt,14)
      for(let i=0;i<d.n;i++){d.flour[i]*=1-.8*dt;d.wet[i]*=1-.8*dt}
      this.wide=t>1.08?Math.max(this.room(d.d),mix(.19,this.room(d.d),down_)):9
      this.can.on=t>1.40
      if(t>1.40)k.skin.wall=side
      const [cx,cy,cz]=d.centre,let_=ease((t-1.12)/.2)
      blue.to(cx-.13-.17*let_,cy-.045+.16*let_,cz+.08,.35).aim(.1,-.7,-1.1*(1-let_))
      if(t<.80)red.to(this.pot.position.x+.29,table.top+.14,pot.z+.06,.35).aim(.1,1.0,.9)
      else red.to(x+.02,y+.175,pot.z+.045,.75).aim(-.15,.2,0)
      if(t>1.80){cover.position.set(pot.x,seat+.002,pot.z);cover.rotation.z=0;k.sound()?.clink(.5);this.fill(k);this.go('sleep')}
    } else if(this.phase==='sleep') {
      // It sleeps. Warm hands on the pot, and it grows the faster.
      this.ask='hold'
      this.press=Math.min(1,this.press+dt/(down?warm:cool))
      const p=this.press
      this.grow(k,this.base*mix(small,grown,p))
      const y=seat+.002+.054*p
      cover.position.set(pot.x,y,pot.z)
      const e=down?1:0,off=.315-.035*e
      blue.to(-off,table.top+.105,pot.z+.055,.42+.2*e).aim(.05,-1.15,-1.0);red.to(off,table.top+.105,pot.z+.055,.42+.2*e).aim(.05,1.15,1.0)
      if(p>=1)this.go('show')
    } else {
      // Both of them take the lid off and lay it on the table.
      this.ask=undefined
      const e=ease((t-.30)/.75),up=Math.sin(Math.min(1,Math.max(0,(t-.30)/.75))*Math.PI)
      const y=mix(seat+.056,table.top+.001,e)+.17*up+(e>0&&e<1?.03*(1-e):0),x=mix(pot.x,aside.x,e),z=mix(pot.z,aside.z,e)
      cover.position.set(x,y,z);cover.rotation.z=-.10*up
      const near_=ease(t/.28),away=ease((t-1.12)/.35)
      blue.to(x-.235-.12*away,y+.045+.05*away,z+.07,.65-.4*away).aim(0,-.9*near_,-.5);red.to(x+.235+.10*away,y+.045+.05*away,z+.07,.65-.4*away).aim(0,.9*near_,.5)
      if(away>0)blue.to(mix(x-.235,-.34,away),table.top+.10+.12*Math.sin(away*Math.PI),pot.z+.20,.3).aim(.1,-.6,-.3)
      if(t>=1.07&&t-dt<1.07)k.lay(.22,aside.x,aside.z)
      if(t>3.05&&!this.done){this.done=true;k.gummi.act('thumb',1.4)}
    }
    this.hem(k)
  }
  /** How far from the middle a point may lie so that its dough does not show through the pot. */
  private room(d:number) { return pot.r-.012-.95*d }
  private hem(k:Kitchen) {
    const {x,v,n}=k.dough,{wide}=this
    if(wide>1)return
    for(let i=0;i<n;i++) {
      const a=3*i,dx=x[a]-pot.x,dz=x[a+2]-pot.z,l=Math.hypot(dx,dz)
      if(l>wide){x[a]=pot.x+dx/l*wide;x[a+2]=pot.z+dz/l*wide;v[a]*=.3;v[a+2]*=.3}
      if(x[a+1]<table.top+.03)x[a+1]=table.top+.035
    }
  }
  /** Under the closed lid: the pot full of dough, in even layers below one dome, and then as small as it is before it has slept. */
  private fill(k:Kitchen) {
    const d=k.dough,high=pot.high+.045
    for(const h of d.holds)drop(h)
    let s=this.base*grown,layers=0
    for(;;s*=1.04) {
      layers=Math.max(3,Math.round((high-.55*s)/(.80*s)))
      if((layers+1)*Math.PI*(this.room(s)+.3*s)**2/(s*s*.853)<.95*d.cap)break
    }
    this.base=s/grown
    d.clear();d.d=s
    const wide=this.room(s)
    for(let b=0;b<=layers;b++)for(let a=-9;a<=9;a++)for(let c=-9;c<=9;c++) {
      const x=(a+(b&1)*.5+(c&1)*.5)*s*.98,z=(c+(b&1)*.33)*s*.87,l=Math.hypot(x,z)
      if(l<wide)d.add(pot.x+x,table.top+mix(.55*s,high-.9*l*l,b/layers),pot.z+z)
    }
    this.wide=9;k.still=true;d.centre[0]=pot.x;d.centre[1]=table.top+.12;d.centre[2]=pot.z
    this.grow(k,this.base*small)
  }
  /** All of it larger or smaller, standing on the pot's floor: s from one grain to the next. */
  private grow(k:Kitchen,s:number) {
    const d=k.dough,f=s/d.d,{x,o,n}=d
    if(Math.abs(f-1)<1e-5)return
    for(let i=0;i<n;i++){const a=3*i;x[a]=o[a]=pot.x+(x[a]-pot.x)*f;x[a+1]=o[a+1]=table.top+(x[a+1]-table.top)*f;x[a+2]=o[a+2]=pot.z+(x[a+2]-pot.z)*f}
    d.d=s;k.rewrap()
  }
  /** The dough in the pot stands still from now on, and is taken out lump by lump. Whoever begins here finds it risen. */
  keep(k:Kitchen) {
    const d=k.dough
    if(this.phase!=='show'||!k.shown||d.n<200) {
      k.skin.wall=side;this.fill(k);this.grow(k,this.base*grown);k.skin.wall=undefined
      this.root.visible=true;this.stand(0);this.cover.position.set(aside.x,table.top+.001,aside.z);this.cover.rotation.set(0,0,0)
    }
    k.still=false
    this.rest.geometry.dispose();this.rest.geometry=k.skin.still().translate(-pot.x,-table.top,-pot.z)
    this.rest.visible=true;this.rest.scale.setScalar(1);this.phase='show'
  }
  /** How much is left in the pot, 1 to 0. */
  left(share:number) { this.rest.visible=share>.02;this.rest.scale.set(1,Math.max(.02,share),1) }
  /** Off the table with it. */
  clear() { this.root.visible=false }
}