import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { table } from './bakery-room'
import { crossed, ease, mix as lerp, near, type Ask, type Station } from './bakery-station'
import { Bowl, batter, fist, type Fist, type Ways } from './bakery-dough'
import { Make, lathe } from './bakery-make'
import { carve, egg } from './bakery-skin'
import { Pour } from './bakery-mess'
import { bench } from './bakery-range'
import { view as atRange } from './bakery-fry'

// Mixing. In the basin lie flour and what is left of the porridge. Hold: the
// red mitten pours the milk on it, the blue one cracks two eggs on the rim, and
// then the red one stirs with a hand whisk until it is one thick batter. Let go,
// and whatever moves comes to rest; nothing is ever spilled. In the end both of
// them carry the basin over to the grill.

/** Where the lens stands for the whole of the mixing: the opening film ends here. */
export const view:View={eye:[.08,1.60,1.02],aim:[0,1.096,-.40],fov:48}
export const basin={r:.285,high:.175,y:table.top} as const
/** Seconds of stirring, turns a second, and how wide. */
const stirring=14,turns=1.2,ring=.075
/** How far the whisk's handle leans over to the right, so that the hand is over the rim and its sleeve outside the basin. */
const lean=.80
/** Gummi's place while the red mitten has the jug and the whisk: on the other side, so that no sleeve lies across him. */
export const home={x:-.85,z:-1.36,yaw:.22} as const
/** Where the blue mitten waits, clear of the two eggs. */
const aside=[-.76,table.top+.12,-.02,.25] as const

function basinShape(m:Make) {
  const r=basin.r,h=basin.high,rows:[number,number][]=[]
  rows.push([0,.006],[r*.55,.006],[r*.60,0],[r*.63,.006])
  for(let i=1;i<=8;i++){const a=i/8;rows.push([r*(.63+.37*Math.sin(a*Math.PI/2)),.006+h*(1-Math.cos(a*Math.PI/2))])}
  rows.push([r*1.06,h+.010],[r*1.085,h+.005],[r*1.09,h+.013],[r*1.05,h+.022],[r*.985,h+.010])
  for(let i=7;i>=0;i--){const a=i/8;rows.push([r*(.60+.37*Math.sin(a*Math.PI/2)),.018+h*(1-Math.cos(a*Math.PI/2))])}
  rows.push([0,.018])
  m.turned([0,0,0],rows,{tone:0xf0eee6,stuff:'enamel'},64,(_x,y)=>y>h+.004?0x23467c:undefined)
}

interface Egg {root:T.Group,x:number,y:number,z:number,home:readonly [number,number],t:number,state:'wait'|'reach'|'held'|'gone'}

export class Stir implements Station {
  readonly id='mix'
  done=false
  get ask():Ask { return this.part==='out'?undefined:'hold' }
  /** The basin with the batter in it. It stays when the mixing is over: whoever fries takes the batter out of it. */
  readonly tub=new T.Group()
  private readonly batter:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  /** Eggs that are in. */
  caught=0
  part:'milk'|'eggs'|'stir'|'out'='milk'
  private readonly root=new T.Group()
  private readonly whisk=new T.Group()
  private readonly jug=new T.Group()
  private readonly pour:Pour
  private readonly eggs:Egg[]=[]
  private readonly bowl=new Bowl(table.x,table.top+.018+.295,table.z,.295,basin.high-.295+.012,-.295+.004)
  private readonly rod:Fist=fist(.050)
  private readonly shade=new T.Vector4()
  /** Where the jug and the eggs touch the table. */
  private readonly feet=Array.from({length:3},()=>new T.Vector4())
  private readonly grip=new T.Vector3()
  private t=0
  private clock=0
  private raise=0
  private tilt=0
  /** How much of the milk is in, 0 to 1. */
  milk=0
  private drip=0
  private rev=0
  private turn=0
  private hold=0
  private mixed=0
  private readonly ways:Ways={...batter}
  constructor(private readonly k:Kitchen) {
    const {root}=this,paint=k.room.paint
    root.name='Barn · mixing';root.visible=false
    const b=new Make();basinShape(b)
    this.tub.name='Mixing · tub';this.tub.add(b.mesh(paint,'Mixing · basin'));k.house.add(this.tub)
    this.batter=new T.Mesh(pool(),k.light.dough());this.batter.name='Mixing · batter';this.batter.visible=false;this.tub.add(this.batter)
    // The milk jug.
    const j=new Make()
    j.turned([0,0,0],[[0,.004],[.062,.004],[.066,0],[.074,.012],[.080,.10],[.062,.185],[.054,.215],[.066,.245],[.070,.250],[.064,.250],[.049,.215],[.057,.185],[.074,.10],[.066,.02],[0,.014]],{tone:0xf0eee6,stuff:'enamel'},40,(_x,y)=>y>.244?0x23467c:undefined)
    j.pipe([[.060,.205,0],[.125,.200,0],[.130,.10,0],[.078,.055,0]],.0075,{tone:0x23467c,stuff:'enamel'})
    j.add(carve((x,y,z)=>Math.max(egg(x,y,z,-.056,.238,0,.034,.021,.024),-egg(x,y,z,-.056,.248,0,.029,.021,.019),.060-Math.hypot(x,z)),[-.11,.20,-.04],[-.03,.27,.04],.003),[0,0,0],{tone:0xf0eee6,stuff:'enamel'},(_x,y)=>y>.236?0x23467c:undefined)
    j.turned([0,.12,0],[[0,.0],[.070,0]].reverse() as [number,number][],{tone:0xfaf6ea,rough:.12,stuff:'plain'},28)
    this.jug.add(j.mesh(paint,'Mixing · jug'));root.add(this.jug)
    this.pour=new Pour(paint,0xfaf6ea);root.add(this.pour.mesh)
    // Two brown eggs that lie where they lie.
    const e=new Make()
    e.add(carve((x,y,z)=>egg(x,y,z,0,0,0,.0225*(1-.16*Math.max(-1,Math.min(1,y/.03))),.0295,.0225*(1-.16*Math.max(-1,Math.min(1,y/.03)))),[-.03,-.036,-.03],[.03,.036,.03],.0048),[0,0,0],{tone:0xe0b48c,rough:.42,stuff:'plain'})
    const g=e.mesh(paint,'Mixing · egg')
    for(const x of [-.20,-.38]){const r=new T.Group(),mesh=this.eggs.length?g.clone():g;mesh.scale.setScalar(1.7);r.add(mesh);root.add(r);this.eggs.push({root:r,x,y:0,z:0,home:[x,.14],t:0,state:'wait'})}
    // The whisk: six loops of steel on a long handle.
    const w=new Make(),steel={tone:0x9aa0a6,stuff:'iron' as const,metal:.8,rough:.35}
    w.bar([0,.12,0],[0,.30,0],.0125,{tone:0xa8713d,stuff:'wood',grain:1})
    w.bar([0,.10,0],[0,.14,0],.011,steel)
    for(let i=0;i<6;i++){const a=i/6*Math.PI,c=Math.cos(a),d=Math.sin(a);w.pipe([[0,.13,0],[c*.045,.10,d*.045],[c*.072,.03,d*.072],[c*.045,-.035,d*.045],[0,-.050,0],[-c*.045,-.035,-d*.045],[-c*.072,.03,-d*.072],[-c*.045,.10,-d*.045]],.0032,steel,true,44,6)}
    this.whisk.add(w.mesh(paint,'Mixing · whisk'));root.add(this.whisk)
    k.house.add(root)
  }
  /** 0 to 1 the milk, 1 to 2 the eggs, 2 to 3 the stirring, and 3 when it is one batter. */
  get far() { const {part}=this;return part==='milk'?Math.min(.999,this.milk):part==='eggs'?1+.5*this.caught:part==='stir'?2+Math.min(.999,this.mixed):3 }
  get mute() { return this.part!=='milk' }
  /** The batter stands still in its basin, on the counter beside the grill: this much of it, 0 to 1. */
  serve(k:Kitchen,much:number) {
    k.dough.clear();k.shown=false;this.batter.visible=much>.02
    this.tub.position.set(bench.x,bench.top,bench.z);this.fill(much)
  }
  /** It sinks as it is taken out, and the basin is narrower below. */
  fill(much:number) {
    const y=.030+.080*much,wide=inner(y)/inner(.110)
    this.batter.visible=much>.02;this.batter.position.y=y-.110;this.batter.scale.set(wide,1,wide)
  }
  begin(k:Kitchen,far=0) {
    const d=k.dough,s=k.lumps/920
    this.root.visible=true;this.done=false;this.part='milk'
    this.t=this.raise=this.tilt=this.milk=this.drip=this.rev=this.turn=this.hold=this.mixed=this.caught=0
    k.look(view,.55)
    k.gummi.stand.x=home.x;k.gummi.stand.z=home.z;k.gummi.stand.yaw=home.yaw
    k.dusting()
    d.clear();k.shown=true;this.batter.visible=false
    Object.assign(this.ways,batter,{stiff:.03,round:.006});k.ways(this.ways)
    d.solids.push(this.bowl);d.fists.push(this.rod);this.rod.on=false
    this.tub.position.set(table.x,table.top,table.z)
    // The flour, a heap in the basin.
    const heap=Math.round(360*s),row=Math.round(90*s)
    for(let i=0;i<heap;i++){const a=i*2.4,q=Math.floor(i/row),r=.20*Math.sqrt((i%row)/row)*(1-.12*q),at=d.add(table.x+Math.cos(a)*r,table.top+.05+q*.030,table.z+Math.sin(a)*r);d.flour[at]=1}
    // And on it this morning's porridge, a good dollop, thick and shiny.
    for(let i=0;i<Math.round(64*s);i++){const a=i*2.4,q=i/(64*s),r=.085*Math.sqrt((i*.618)%1),at=d.add(table.x+.05+Math.cos(a)*r,table.top+.15+.05*q,table.z+.02+Math.sin(a)*r);if(at>=0){d.wet[at]=.55;d.brown[at]=.10}}
    for(const e of this.eggs){e.state='wait';e.root.visible=true;this.lie(e)}
    this.whisk.position.set(.50,table.top+.074,.06);this.whisk.rotation.set(0,.5,Math.PI/2)
    if(far>0)this.left(k,far)
    this.pourer(k,0)
    // Whoever comes back to the whisk has it in his hand already.
    if(this.far>=2){this.handle(k);this.beside(k);for(const h of k.hands)h.jump(h.goal.x,h.goal.y,h.goal.z)}
    else this.rest(k)
    this.shadows(k)
  }
  /** The blue mitten at the rim while the red one stirs. */
  private beside({blue}:Kitchen) { blue.to(-.31,table.top+.17,table.z+.17,.55).aim(.1,-.7,-.3) }
  /** The basin as somebody left it: so much milk, so many eggs, stirred so far. */
  private left(k:Kitchen,far:number) {
    const d=k.dough,s=k.lumps/920,milk=this.milk=Math.min(1,far)
    for(let i=0;i<d.n;i++){d.flour[i]*=1-.8*milk;d.wet[i]=.5*milk}
    for(let i=Math.round(331*s*milk);i>0&&d.n<660*s;i--){const a=i*2.4,r=.17*Math.sqrt((i*.618)%1),at=d.add(table.x+Math.cos(a)*r,table.top+.15+.02*(i%3),table.z+Math.sin(a)*r);if(at>=0)d.wet[at]=1}
    if(far>=1)this.go('eggs')
    for(const e of this.eggs.slice(0,far>=2?2:Math.max(0,Math.floor((far-1)*2+.01)))){e.state='gone';e.root.visible=false;this.caught++;this.yolk(k)}
    if(far>=2) {
      // It is one thing by now, and the whisk stands in it.
      const m=this.mixed=Math.min(1,far-2),run=1-Math.exp(-.30*stirring*m)
      for(let i=0;i<d.n;i++){d.flour[i]-=d.flour[i]*run;d.wet[i]+=(.34-d.wet[i])*run;d.brown[i]+=(.03-d.brown[i])*run}
      this.thick();d.ways=this.ways;this.hold=1
      this.whisk.position.set(table.x+ring,table.top+.082,table.z);this.whisk.rotation.set(.30,0,-lean)
      this.go(far>=3?'out':'stir')
    }
    // It has come to rest by the time anybody looks.
    for(let i=0;i<40;i++){d.step(1/60);this.inside(k)}
  }
  /** The more it is stirred, the stiffer it gets. */
  private thick() { const {ways,mixed}=this;ways.round=lerp(.006,batter.round,mixed);ways.stiff=lerp(.03,.15,mixed);ways.bears=lerp(batter.bears,.05,mixed) }
  /** One egg falls into the basin. */
  private yolk({dough}:Kitchen) { for(let i=0;i<13;i++){const at=dough.add(table.x-.05+(i%4-1.5)*.02,table.top+.16+.02*Math.floor(i/4),table.z+.05+.03*(i%3-1),0,-.6,0);if(at>=0){dough.brown[at]=.16;dough.wet[at]=.9}} }
  private lie(e:Egg) { e.x=e.home[0];e.y=table.top+.040;e.z=e.home[1];e.root.position.set(e.x,e.y,e.z);e.root.rotation.set(0,e.home[0]*4,Math.PI/2) }
  /** The hands as they wait: the red one on the jug, the blue one beside the basin. */
  rest(k:Kitchen) { k.blue.to(...aside).aim(.1,-.4,-.25);this.jugHand(k) }
  private jugHand(k:Kitchen) {
    const {x,y,z}=this.jug.position,c=Math.cos(this.jug.rotation.z),s=Math.sin(this.jug.rotation.z)
    k.red.to(x+.125*c-.14*s+.05,y+.125*s+.14*c,z+.10,.95).aim(.2,.5,-.6*this.tilt).hold(this.jug)
  }
  // The jug between its place on the table and the place it is poured from.
  private pourer(k:Kitchen,flow:number) {
    const e=ease(this.raise),j=this.jug
    // Empty, it is put down further away, clear of the sleeve that stirs.
    const [x,z]=this.milk<1?[.50,table.z-.02]:[.92,table.z-.12]
    j.position.set(lerp(x,.30,e),table.top+(.33+.05*this.tilt)*e,lerp(z,table.z+.02,e));j.rotation.z=1.32*this.tilt
    const c=Math.cos(j.rotation.z),s=Math.sin(j.rotation.z),sx=j.position.x-.085*c-.245*s,sy=j.position.y-.085*s+.245*c
    this.pour.set(sx,sy,j.position.z,-.25,0,table.top+.06+.05*this.milk,flow,this.clock);k.hum.pour=flow
    return this.grip.set(sx,sy,j.position.z)
  }
  end(k:Kitchen) {
    this.root.visible=false;this.pour.mesh.visible=false;k.pots.length=0
    k.dough.clear();k.shown=false
    const {solids,fists}=k.dough,at=solids.indexOf(this.bowl),f=fists.indexOf(this.rod)
    if(at>=0)solids.splice(at,1)
    if(f>=0)fists.splice(f,1)
  }
  private go(part:Stir['part']) { this.part=part;this.t=0 }
  update(dt:number,k:Kitchen) {
    this.t+=dt;this.clock+=dt
    const {dough,gummi,pedal:{down}}=k
    for(const h of k.hands)h.pull=1
    gummi.look.set(0,1,table.z)
    if(this.part==='milk')this.milking(dt,k,down)
    else if(this.part==='eggs')this.cracking(dt,k,down)
    else if(this.part==='stir')this.stir(dt,k,down)
    else this.out(dt,k)
    this.shadows(k)
    if(k.shown)this.inside(k)
  }
  /** What throws a shadow stands where the hands have just put it. An egg has one until it is lifted. */
  private shadows(k:Kitchen) {
    const {tub:{position:t},jug:{position:j}}=this
    k.pots.length=0;k.pots.push(this.shade.set(t.x,t.y+.09,t.z,.21),this.feet[0].set(j.x,j.y+.060,j.z,-.084))
    this.eggs.forEach((e,i)=>{if(e.root.visible&&e.y<table.top+.06)k.pots.push(this.feet[1+i].set(e.x,e.y-.004,e.z,-.040))})
  }
  /** What is in the basin stays in the basin. */
  private inside(k:Kitchen) {
    const {n,x,v}=k.dough,far=basin.r-.022,{x:bx,z:bz}=this.bowl
    for(let i=0;i<n;i++) {
      const a=3*i,dx=x[a]-bx,dz=x[a+2]-bz,l=Math.hypot(dx,dz)
      if(l>far){x[a]=bx+dx/l*far;x[a+2]=bz+dz/l*far;v[a]*=.2;v[a+2]*=.2}
      if(x[a+1]<table.top+.018)x[a+1]=table.top+.03
      if(v[a+1]>.5)v[a+1]=.5
    }
  }
  private milking(dt:number,k:Kitchen,down:boolean) {
    const {dough}=k
    this.raise=down&&k.red.has(this.jug)||this.tilt>.05?Math.min(1,this.raise+dt/.6):Math.max(0,this.raise-dt/.8)
    this.tilt=near(this.tilt,down&&this.raise>.7?1:0,3.4,dt)
    const flow=ease((this.tilt-.45)/.45)*Math.max(.12,1-ease((this.milk-.92)/.08)),at=this.pourer(k,flow)
    this.rest(k)
    if(flow>.05) {
      const s=k.lumps/920
      this.milk+=flow*dt/3.6;this.drip+=flow*dt*92*s
      while(this.drip>1&&dough.n<660*s){this.drip--;const i=dough.add(at.x-.10+(this.clock*3%1-.5)*.05,table.top+.07+.05*this.milk,at.z+(this.clock*7%1-.5)*.06,0,-.4,0);if(i>=0)dough.wet[i]=1}
      // Where it runs in, the flour goes dark and sinks.
      const run=1-Math.exp(-dt*.5*flow)
      for(let i=0;i<dough.n;i++){const a=3*i;if(Math.hypot(dough.x[a]-(at.x-.12),dough.x[a+2]-at.z)<.10+.10*this.milk){dough.flour[i]*=1-run;dough.wet[i]+=(.55-dough.wet[i])*run*.6}}
    }
    if(this.milk>=1)this.go('eggs')
  }
  private cracking(dt:number,k:Kitchen,down:boolean) {
    const {blue}=k,rimX=table.x-.27,rimZ=table.z+.12
    // The jug goes back to its place meanwhile.
    this.tilt=near(this.tilt,0,5,dt);if(this.tilt<.1)this.raise=Math.max(0,this.raise-dt/.8)
    this.pourer(k,0);this.jugHand(k)
    const e=this.eggs.find(q=>q.state!=='gone')
    if(!e){this.go('stir');return}
    if(e.state==='wait'&&down){e.state='reach';e.t=0}
    if(e.state==='wait'){blue.to(...aside).aim(.1,-.4,-.25);return}
    e.t+=dt
    if(e.state==='reach') {
      const a=ease(e.t/.42)
      blue.to(e.home[0],table.top+.09+.10*(1-a),e.home[1]+.07,.2+.7*ease((e.t-.35)/.2)).aim(-.1,-.2,0).hold(e)
      if(e.t>.58){e.state='held';e.t=0}
    } else if(e.state==='held') {
      // Up, crack on the rim, and in.
      const a=ease(e.t/.32),from=.09+table.top
      blue.to(lerp(e.home[0],rimX,a),from+.24*Math.sin(Math.min(1,e.t/.5)*2.6),lerp(e.home[1]+.07,rimZ+.06,a),.9).aim(.1,-.4,0).hold(e)
      e.x=blue.goal.x;e.y=blue.goal.y-.05;e.z=blue.goal.z-.07;e.root.position.set(e.x,e.y,e.z)
      if(e.t>.52) {
        e.state='gone';e.root.visible=false;this.caught++
        k.sound()?.crack?.();k.crumbs.throw('shell',9,rimX+.03,table.top+.21,rimZ-.05,.5,{up:.8})
        this.yolk(k)
      }
    }
  }
  // Into the red mitten with it, and round. The hand stands on the handle, which leans towards it.
  private stir(dt:number,k:Kitchen,down:boolean) {
    const {dough}=k,w=this.whisk,{rod}=this
    this.hold=Math.min(1,this.hold+dt/1.1)
    const go=down&&this.hold>=1?1:0
    this.rev+=Math.max(-dt/.45,Math.min(dt/.45,go-this.rev))
    this.turn+=dt*turns*2*Math.PI*this.rev
    const c=Math.cos(this.turn),s=Math.sin(this.turn),r=ring,speed=turns*2*Math.PI*this.rev
    // First the hand goes for it, then both come over the basin, round the jug and not through it.
    const lift=ease((this.hold-.4)/.6),up=Math.sin(Math.max(0,Math.min(1,(this.hold-.4)/.6))*Math.PI)*.16
    w.position.set(lerp(.50,table.x+c*r,lift),lerp(table.top+.074,table.top+.082,lift)+up,lerp(.06,table.z+s*r,lift)+up)
    w.rotation.set(.30*lift,.5*(1-lift),lerp(Math.PI/2,-lean,lift))
    this.handle(k)
    this.beside(k)
    rod.on=lift>=1&&this.rev>.02;rod.x=table.x+c*r;rod.z=table.z+s*r;rod.y=table.top+.075;rod.ay=.05;rod.vx=-s*r*speed;rod.vz=c*r*speed;rod.vy=0;rod.drag=.5
    const swirl=3.4*this.rev,run=1-Math.exp(-dt*.30*this.rev),pull=Math.min(1,dt*4)
    for(let i=0;i<dough.n;i++) {
      const b=3*i,dx=dough.x[b]-table.x,dz=dough.x[b+2]-table.z
      dough.v[b]+=(-dz*swirl-dough.v[b])*pull;dough.v[b+2]+=(dx*swirl-dough.v[b+2])*pull
      // Everything becomes one: white, yellow and wet run together.
      dough.flour[i]-=dough.flour[i]*run;dough.wet[i]+=(.34-dough.wet[i])*run;dough.brown[i]+=(.03-dough.brown[i])*run
    }
    this.mixed=Math.min(1,this.mixed+this.rev*dt/stirring)
    this.thick();dough.ways=this.ways
    if(this.mixed>=1){rod.on=false;this.go('out')}
  }
  /** The red mitten round the whisk's handle, wherever that is. */
  private handle(k:Kitchen) {
    const {whisk,grip}=this
    grip.set(0,.245,0).applyEuler(whisk.rotation).add(whisk.position)
    const wait=1-ease(this.hold/.36)
    k.red.to(grip.x+.045,grip.y+.045+.10*wait,grip.z+.055,.95-.6*wait).aim(-.05,.35+.75*(1-wait),-.25).hold(whisk)
  }
  private from=new T.Vector3()
  // The whisk is laid aside, the batter comes to rest, and both of them carry the basin over to the grill. The lens goes with it.
  private out(dt:number,k:Kitchen) {
    const {t,tub}=this,{blue,red}=k,w=this.whisk,at=(s:number)=>crossed(t-dt,t,s)
    if(t<lay+.30) {
      if(t<=dt)this.from.copy(w.position)
      const e=ease(t/lay)
      w.position.set(lerp(this.from.x,.80,e),lerp(this.from.y,table.top+.074,e)+.20*Math.sin(e*Math.PI),lerp(this.from.z,.06,e)+.16*Math.sin(e*Math.PI));w.rotation.set(.30*(1-e),.3*e,lerp(-lean,Math.PI/2,e))
      this.handle(k)
    }
    // The hollow behind the whisk runs full. From there on its top is a level one that goes where the basin goes: nothing slops over.
    if(k.shown) {
      const u=ease(t/still),{dough:d}=k,run=Math.min(1,dt*6)
      Object.assign(d.ways,level)
      for(let i=0;i<d.n;i++){const a=3*i,dx=d.x[a]-table.x,dz=d.x[a+2]-table.z,q=Math.hypot(dx,dz);d.v[a]+=(-dx*2.2-d.v[a])*run;d.v[a+2]+=(-dz*2.2-d.v[a+2])*run;if(q>.02&&d.x[a+1]>table.top+.112-.03*u)d.v[a+1]=Math.min(d.v[a+1],-.25)}
      this.fill(1.24*u)
      if(t>=still){d.clear();k.shown=false;k.gummi.act('thumb',1.4)}
    }
    if(at(lift))k.look(atRange,.42)
    if(at(lift+.15))k.sound()?.clink(.25)
    const e=ease((t-lift)/carry),up=Math.sin(Math.min(1,Math.max(0,(t-lift)/carry))*Math.PI)
    tub.position.set(lerp(table.x,bench.x,e),lerp(table.top,bench.top,e)+.17*up**.7,lerp(table.z,bench.z,e))
    if(!k.shown)this.fill(1.24-.24*e)
    const come=ease((t-still+.15)/.45),off=ease((t-lift-carry-.05)/.3),{x,y,z}=tub.position,gap=basin.r+.035+.10*off
    blue.to(x-lerp(.36,gap,come),y+.17+.05*off,z+lerp(.17,.05,come),.55).aim(0,-.55,-.8).hold(tub)
    if(t>=lay+.30)red.to(x+lerp(.40,gap,come),y+.17+.05*off,z+lerp(.12,.05,come),.55).aim(0,.55,.8).hold(tub)
    if(at(lift+carry))k.sound()?.clink(.5)
    if(t>=lift+carry+.35&&!this.done) {
      this.serve(k,1);this.done=true
    }
  }
}
/** Seconds until the whisk lies, the batter stands still and the basin is lifted, and how long it is carried. */
const lay=.8,still=1.25,lift=1.45,carry=1.75
/** Batter that nobody stirs. */
const level={stiff:0,bears:0,flows:60,tears:1.2,round:0} as const
/** How wide the basin is inside, so high above its foot. */
const inner=(y:number)=>basin.r*(.60+.37*Math.sqrt(Math.max(0,1-(1-Math.max(0,Math.min(1,(y-.018)/basin.high)))**2)))
/** The batter's top as it stands in the basin: flat, with a soft round from the whisk and a rim that clings. */
function pool() {
  const rows:[number,number][]=[],r=inner(.110)-.002
  rows.push([0,.112]);for(let i=1;i<=14;i++){const u=i/15;rows.push([r*u,.110+.0022*Math.cos(u*17)*(1-u)])}
  rows.push([r,.115])
  const g=lathe(rows.reverse(),56),p=g.getAttribute('position'),n=p.count,state=new Float32Array(n*4)
  for(let i=0;i<n;i++)state.set([0,.03,.34,0],4*i)
  g.setAttribute('home',new T.BufferAttribute((p.array as Float32Array).slice(),3));g.setAttribute('state',new T.BufferAttribute(state,4))
  return g
}
