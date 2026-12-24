import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { table } from './bakery-room'
import { ease, mix as lerp, near, type Ask, type Station } from './bakery-station'
import { Bowl, batter, drop, fist, kneaded, type Fist, type Ways } from './bakery-dough'
import { Make } from './bakery-make'
import { carve, egg } from './bakery-skin'
import { Pour } from './bakery-mess'

// Mixing. Hold: the red mitten pours the milk into the flour, the blue one
// cracks two eggs on the rim, and then the red one stirs with a hand whisk
// until it is one thing. Let go, and whatever moves comes to rest; nothing is
// ever spilled. In the end both of them lift the ball out of the basin and lay
// it on the table.

/** Where the lens stands for the whole of the mixing: the opening film ends here. */
export const view:View={eye:[.08,1.60,1.02],aim:[0,1.09,-.40],fov:48}
/** The view the kneading is seen from: the lens goes there while the table is cleared. */
export const close:View={eye:[0,1.58,1.00],aim:[0,1.08,-.42],fov:50}
/** Where the ball is laid down and kneaded: far enough back that the key's sign stands below it. */
export const knead=-.18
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
  /** Eggs that are in. */
  caught=0
  part:'milk'|'eggs'|'stir'|'out'='milk'
  private readonly root=new T.Group()
  private readonly tub=new T.Group()
  private readonly whisk=new T.Group()
  private readonly jug=new T.Group()
  private readonly pour:Pour
  private readonly eggs:Egg[]=[]
  private readonly bowl=new Bowl(table.x,table.top+.018+.295,table.z,.295,basin.high-.295+.012,-.295+.004)
  private readonly rod:Fist=fist(.050)
  private readonly shade=new T.Vector4()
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
    root.name='Bakehouse · mixing';root.visible=false
    const b=new Make();basinShape(b)
    this.tub.add(b.mesh(paint,'Mixing · basin'));root.add(this.tub)
    // The milk jug.
    const j=new Make()
    j.turned([0,0,0],[[0,.004],[.062,.004],[.066,0],[.074,.012],[.080,.10],[.062,.185],[.054,.215],[.066,.245],[.070,.250],[.064,.250],[.049,.215],[.057,.185],[.074,.10],[.066,.02],[0,.014]],{tone:0xf0eee6,stuff:'enamel'},40,(_x,y)=>y>.244?0x23467c:undefined)
    j.pipe([[.060,.205,0],[.125,.200,0],[.130,.10,0],[.078,.055,0]],.0075,{tone:0x23467c,stuff:'enamel'})
    j.add(carve((x,y,z)=>Math.max(egg(x,y,z,-.060,.236,0,.034,.020,.022),-egg(x,y,z,-.060,.244,0,.029,.019,.017)),[-.11,.20,-.04],[-.01,.27,.04],.0052),[0,0,0],{tone:0xf0eee6,stuff:'enamel'})
    j.turned([0,.12,0],[[0,.0],[.070,0]].reverse() as [number,number][],{tone:0xfaf6ea,rough:.12,stuff:'plain'},28)
    this.jug.add(j.mesh(paint,'Mixing · jug'));root.add(this.jug)
    this.pour=new Pour(paint,0xfaf6ea);root.add(this.pour.mesh)
    // Two brown eggs that lie where they lie.
    const e=new Make()
    e.add(carve((x,y,z)=>egg(x,y,z,0,0,0,.0225*(1-.16*Math.max(-1,Math.min(1,y/.03))),.0295,.0225*(1-.16*Math.max(-1,Math.min(1,y/.03)))),[-.03,-.036,-.03],[.03,.036,.03],.0048),[0,0,0],{tone:0xe0b48c,rough:.42,stuff:'plain'})
    const g=e.mesh(paint,'Mixing · egg')
    for(const x of [-.25,-.45]){const r=new T.Group(),mesh=this.eggs.length?g.clone():g;mesh.scale.setScalar(1.7);r.add(mesh);root.add(r);this.eggs.push({root:r,x,y:0,z:0,home:[x,.20],t:0,state:'wait'})}
    // The whisk: six loops of steel on a long handle.
    const w=new Make(),steel={tone:0x9aa0a6,stuff:'iron' as const,metal:.8,rough:.35}
    w.bar([0,.12,0],[0,.30,0],.0125,{tone:0xa8713d,stuff:'wood',grain:1})
    w.bar([0,.10,0],[0,.14,0],.011,steel)
    for(let i=0;i<6;i++){const a=i/6*Math.PI,c=Math.cos(a),d=Math.sin(a);w.pipe([[0,.13,0],[c*.045,.10,d*.045],[c*.072,.03,d*.072],[c*.045,-.035,d*.045],[0,-.050,0],[-c*.045,-.035,-d*.045],[-c*.072,.03,-d*.072],[-c*.045,.10,-d*.045]],.0032,steel,true,44,6)}
    this.whisk.add(w.mesh(paint,'Mixing · whisk'));root.add(this.whisk)
    k.house.add(root)
  }
  /** 0 to 1 the milk, 1 to 2 the eggs, 2 to 3 the stirring, and 3 when it is one dough. */
  get far() { const {part}=this;return part==='milk'?Math.min(.999,this.milk):part==='eggs'?1+.5*this.caught:part==='stir'?2+Math.min(.999,this.mixed):3 }
  get mute() { return this.part!=='milk' }
  /** Where the basin stands, from the middle of the table. */
  get x() { return this.tub.position.x-table.x }
  begin(k:Kitchen,far=0) {
    const d=k.dough,s=k.lumps/920
    this.root.visible=true;this.done=false;this.part='milk'
    this.t=this.raise=this.tilt=this.milk=this.drip=this.rev=this.turn=this.hold=this.mixed=this.caught=0
    k.look(view,.55)
    k.gummi.stand.x=home.x;k.gummi.stand.z=home.z;k.gummi.stand.yaw=home.yaw
    k.dusting()
    d.clear();k.still=false;k.shown=true
    Object.assign(this.ways,batter,{stiff:.03,round:.006});k.ways(this.ways)
    d.solids.push(this.bowl);d.fists.push(this.rod);this.rod.on=false
    this.tub.position.set(table.x,table.top,table.z)
    // The flour, a heap in the basin.
    const heap=Math.round(360*s),row=Math.round(90*s)
    for(let i=0;i<heap;i++){const a=i*2.4,q=Math.floor(i/row),r=.20*Math.sqrt((i%row)/row)*(1-.12*q),at=d.add(table.x+Math.cos(a)*r,table.top+.05+q*.030,table.z+Math.sin(a)*r);d.flour[at]=1}
    for(const e of this.eggs){e.state='wait';e.root.visible=true;this.lie(e)}
    this.whisk.position.set(.50,table.top+.074,.06);this.whisk.rotation.set(0,.5,Math.PI/2)
    if(far>0)this.left(k,far)
    this.pourer(k,0);this.rest(k)
  }
  /** The basin as somebody left it: so much milk, so many eggs, stirred so far. */
  private left(k:Kitchen,far:number) {
    const d=k.dough,s=k.lumps/920,milk=this.milk=Math.min(1,far)
    for(let i=0;i<d.n;i++){d.flour[i]*=1-.8*milk;d.wet[i]=.5*milk}
    for(let i=Math.round(331*s*milk);i>0&&d.n<660*s;i--){const a=i*2.4,r=.17*Math.sqrt((i*.618)%1),at=d.add(table.x+Math.cos(a)*r,table.top+.15+.02*(i%3),table.z+Math.sin(a)*r);if(at>=0)d.wet[at]=1}
    if(far>=1)this.go('eggs')
    for(const e of this.eggs.slice(0,far>=2?2:Math.floor((far-1)*2+.01))){e.state='gone';e.root.visible=false;this.caught++;this.yolk(k)}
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
  private thick() { const {ways,mixed}=this;ways.round=lerp(.006,batter.round,mixed);ways.stiff=lerp(.03,.24,mixed);ways.bears=lerp(batter.bears,.05,mixed) }
  /** One egg falls into the basin. */
  private yolk({dough}:Kitchen) { for(let i=0;i<13;i++){const at=dough.add(table.x-.05+(i%4-1.5)*.02,table.top+.16+.02*Math.floor(i/4),table.z+.05+.03*(i%3-1),0,-.6,0);if(at>=0){dough.brown[at]=.16;dough.wet[at]=.9}} }
  private lie(e:Egg) { e.x=e.home[0];e.y=table.top+.040;e.z=e.home[1];e.root.position.set(e.x,e.y,e.z);e.root.rotation.set(0,e.home[0]*4,Math.PI/2) }
  /** The hands as they wait: the red one on the jug, the blue one beside the basin. */
  rest(k:Kitchen) { k.blue.to(...aside).aim(.1,-.4,-.25);this.jugHand(k) }
  private jugHand(k:Kitchen) {
    const {x,y,z}=this.jug.position,c=Math.cos(this.jug.rotation.z),s=Math.sin(this.jug.rotation.z)
    k.red.to(x+.125*c-.14*s+.05,y+.125*s+.14*c,z+.10,.95).aim(.2,.5,-.6*this.tilt)
  }
  // The jug between its place on the table and the place it is poured from.
  private pourer(k:Kitchen,flow:number) {
    const e=ease(this.raise),j=this.jug
    j.position.set(lerp(.50,.30,e),table.top+(.33+.05*this.tilt)*e,lerp(table.z-.02,table.z+.02,e));j.rotation.z=1.32*this.tilt
    const c=Math.cos(j.rotation.z),s=Math.sin(j.rotation.z),sx=j.position.x-.085*c-.245*s,sy=j.position.y-.085*s+.245*c
    this.pour.set(sx,sy,j.position.z,-.25,0,table.top+.06+.05*this.milk,flow,this.clock);k.hum.pour=flow
    return this.grip.set(sx,sy,j.position.z)
  }
  end(k:Kitchen) {
    this.root.visible=false;this.pour.mesh.visible=false;k.pots.length=0
    const {solids,fists}=k.dough,at=solids.indexOf(this.bowl),f=fists.indexOf(this.rod)
    if(at>=0)solids.splice(at,1)
    if(f>=0)fists.splice(f,1)
  }
  private go(part:Stir['part']) { this.part=part;this.t=0 }
  update(dt:number,k:Kitchen) {
    this.t+=dt;this.clock+=dt
    const {dough,gummi,pedal:{down}}=k
    k.pots.length=0;k.pots.push(this.shade.set(this.tub.position.x,table.top+.09,this.tub.position.z,.21))
    for(const h of k.hands)h.pull=1
    gummi.look.set(0,1,table.z)
    dough.blow=0;dough.torn=0
    if(this.part==='milk')this.milking(dt,k,down)
    else if(this.part==='eggs')this.cracking(dt,k,down)
    else if(this.part==='stir')this.stir(dt,k,down)
    else this.out(dt,k)
    if(this.part!=='out'||this.t<.5)this.inside(k)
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
    this.raise=down||this.tilt>.05?Math.min(1,this.raise+dt/.6):Math.max(0,this.raise-dt/.8)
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
      blue.pull=2.4;blue.to(e.home[0],table.top+.09+.10*(1-a),e.home[1]+.07,.2+.7*ease((e.t-.35)/.2)).aim(-.1,-.2,0)
      if(e.t>.58){e.state='held';e.t=0}
    } else if(e.state==='held') {
      // Up, crack on the rim, and in.
      const a=ease(e.t/.32),from=.09+table.top
      blue.pull=3;blue.to(lerp(e.home[0],rimX,a),from+.24*Math.sin(Math.min(1,e.t/.5)*2.6),lerp(e.home[1]+.07,rimZ+.06,a),.9).aim(.1,-.4,0)
      e.x=blue.at.x;e.y=blue.at.y-.05;e.z=blue.at.z-.07;e.root.position.set(e.x,e.y,e.z)
      if(e.t>.52) {
        e.state='gone';e.root.visible=false;this.caught++
        k.sound()?.crack?.();k.crumbs.throw('shell',9,rimX+.03,table.top+.21,rimZ-.05,.5,{up:.8})
        this.yolk(k)
      }
    }
  }
  // Into the red mitten with it, and round. The hand stands on the handle, which leans towards it.
  private stir(dt:number,k:Kitchen,down:boolean) {
    const {dough,blue,red}=k,w=this.whisk,{rod}=this
    this.hold=Math.min(1,this.hold+dt/1.1)
    const go=down&&this.hold>=1?1:0
    this.rev+=Math.max(-dt/.45,Math.min(dt/.45,go-this.rev))
    this.turn+=dt*turns*2*Math.PI*this.rev
    const c=Math.cos(this.turn),s=Math.sin(this.turn),r=ring,speed=turns*2*Math.PI*this.rev
    // First the hand goes for it, then both come over the basin.
    const lift=ease((this.hold-.4)/.6),up=Math.sin(Math.max(0,Math.min(1,(this.hold-.4)/.6))*Math.PI)*.16
    w.position.set(lerp(.50,table.x+c*r,lift),lerp(table.top+.074,table.top+.082,lift)+up,lerp(.06,table.z+s*r,lift))
    w.rotation.set(.30*lift,.5*(1-lift),lerp(Math.PI/2,-lean,lift))
    this.handle(k)
    blue.to(-.31,table.top+.17,table.z+.17,.55).aim(.1,-.7,-.3)
    red.pull=2.6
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
    k.red.to(grip.x+.045,grip.y+.045+.10*wait,grip.z+.055,.95-.6*wait).aim(-.05,.35+.75*(1-wait),-.25)
  }
  private from=new T.Vector3()
  // The whisk is laid aside, the dough comes out as one ball, and the table is cleared.
  private out(dt:number,k:Kitchen) {
    const {t,ways}=this,{dough,blue,red}=k,w=this.whisk,lay=.8
    if(t<lay+.35) {
      if(t<=dt)this.from.copy(w.position)
      const e=ease(t/lay)
      w.position.set(lerp(this.from.x,.62,e),lerp(this.from.y,table.top+.074,e)+.20*Math.sin(e*Math.PI),lerp(this.from.z,.06,e));w.rotation.set(.30*(1-e),.3*e,lerp(-lean,Math.PI/2,e))
      red.pull=2.6;this.handle(k)
    }
    const stiff=ease(t/.9),up=ease((t-.75)/.75),down=ease((t-2.0)/.5),clear=t-3.0
    ways.stiff=lerp(.24,kneaded.stiff,stiff);ways.bears=lerp(.05,kneaded.bears,stiff);ways.flows=lerp(batter.flows,kneaded.flows,stiff);ways.tears=lerp(batter.tears,kneaded.tears,stiff);ways.round=lerp(batter.round,kneaded.round,stiff);ways.thick=lerp(kneaded.thick,5,1-down);ways.grip=lerp(batter.grip,kneaded.grip,stiff)
    dough.ways=ways
    if(t<2.55) {
      // All of it to the middle: no hole is left where the whisk went round.
      if(t>.1&&t<1)dough.close(ring*Math.sqrt(1.5*dt))
      dough.ball(t<1.9?170:260,t<1.9?.02:.10,dt)
      if(t>.9)dough.even(.75,4,dt)
      // The skin of it dries.
      for(let i=0;i<dough.n;i++)dough.wet[i]*=1-.9*dt
      if(t>.5) {
        const {solids}=dough,at=solids.indexOf(this.bowl);if(at>=0)solids.splice(at,1)
        dough.bear(table.x,table.top+.125+.25*up-.262*down,lerp(table.z,knead,ease((t-1.45)/.6)),dt)
      }
      const [cx,cy,cz]=dough.centre,in_=ease((t-.45)/.4)
      blue.pull=2;blue.to(lerp(-.34,cx-.165,in_),cy+.02+.10*(1-in_),cz+.075,.5).aim(0,-.5,-.75)
      if(t>=lay+.35){red.pull=2;red.to(cx+.165,cy+.02,cz+.075,.5).aim(0,.5,.75)}
    }
    if(t>=2.5&&t-dt<2.5){k.lay(.4,table.x,knead);k.ways(kneaded);k.gummi.act('thumb',1.4);k.look(close,.7)}
    // Under the ball the basin has gone back; then the blue one carries it off, and the red one takes the jug and the whisk along.
    const back=ease((t-1.55)/.55),off=ease(clear/1.0),{tub,jug}=this
    tub.position.set(lerp(table.x,-1.75,off),table.top+.10*Math.sin(off*Math.PI*.5),lerp(table.z,-.62,back))
    if(clear>0) {
      dough.gather(95,.10,dt)
      const s=ease((clear-.25)/.9)
      jug.position.x=lerp(.50,1.62,s);w.position.x=lerp(.62,1.80,s)
      blue.pull=2.4;blue.to(tub.position.x+(off<.05?-.05:-.02),tub.position.y+.20,tub.position.z+.33,.7).aim(.1,-.2,-.2)
      red.pull=2.4;red.to(Math.min(1.5,jug.position.x-.10+.02*(1-s)),table.top+.13,.02,.35).aim(.1,-1.0,-.5)
      if(clear>1.25&&!this.done){this.done=true;for(const h of dough.holds)drop(h)}
    }
  }
}