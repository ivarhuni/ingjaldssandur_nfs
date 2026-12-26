import * as T from 'three'
import { fastNormals } from './fast-normals'
import type { Kitchen, View } from './bakery-kitchen'
import { onTable, type Mitten } from './bakery-hands'
import { crossed, ease, every, mix, near, type Ask, type Station } from './bakery-station'
import { cake, toppings, type Cake, type Topping } from './bakery-cake'
import { dishAt, type Fry } from './bakery-fry'
import { Make } from './bakery-make'
import { Pour } from './bakery-mess'
import { range } from './bakery-range'
import { table } from './bakery-room'

// On the table: three plates with two lummur each, and three bowls behind them:
// sugar, rhubarb jam, bilberries. The bowl that is lifted is the sign; left and
// right go from one to the next, and hold tips it over the plate. The same one
// three times is as good as one of each.

const view:View={eye:[0,1.64,1.02],aim:[0,1.086,-.40],fov:51}
export const plates=3
export const plateAt=(i:number)=>[(i-1)*.44,-.26] as const
const bowlAt=(i:number)=>[(i-1)*.36,-.60] as const
const side={x:.98,z:-.30} as const
/** Seconds after the last choice until the bowl is tipped: with a key that has been down all the time, and with a fresh press. */
const held=1.1,fresh=.25
/** Seconds he has for his first choice once he has been told that he may choose. */
const answer=1.4
/** How far the chosen bowl is lifted. It leans over as well, so that one sees what is in it. */
const raised=.115
/** Seconds: the dish is carried over, the plates are filled one after another, and the bowl is tipped. */
const carry=1.90,deal=.78,tip=.72,full=1.40,over=2.12
/** Seconds a mitten has to take the dish, the next two lummur or a bowl, before that moves. */
const taken=.35
/** How far over the table the plate that is being dressed comes towards them. */
const offered=.085
/** The lip of each bowl: how far out, and how high. That is where it is poured from. */
const lips=[[.088,.075],[.070,.116],[.090,.078]] as const
/** How wide each bowl is where the table sees it: so broad is its shadow. */
const bellies=[.076,.074,.080] as const

export class Top implements Station {
  readonly id='top'
  done=false
  readonly root=new T.Group()
  phase:'come'|'deal'|'choose'|'put'|'look'='come'
  /** What is on each plate, in order. */
  readonly tops:Topping[]=[]
  /** Told the moment something lands on a plate. */
  onTop?:(tops:readonly Topping[])=>void
  /** He is being told that he may choose, or is about to be: a key that is still down from before chooses nothing. */
  listening=false
  private readonly plates:T.Mesh[]=[]
  /** How far each plate has come forward. */
  private readonly fore=[0,0,0]
  private readonly bowls:T.Mesh[]=[]
  private readonly jam:Pour
  private readonly shades=Array.from({length:7},()=>new T.Vector4())
  private t=0
  private clock=0
  private pick=0
  /** The plate that is being served. */
  private at=0
  /** Plates that were dressed when he came: for the next one he is asked before anything is poured. */
  private had=0
  /** Somebody has gone from one bowl to another. */
  private went=false
  /** Somebody pressed while the bowls were waiting: he means this one. */
  private meant=false
  private quiet=0
  constructor(k:Kitchen,private readonly fry:Fry) {
    const {root}=this,paint=k.room.paint
    root.name='Barn · plates';root.visible=false
    const p=new Make()
    plate(p,[0,0,0]);const first=p.mesh(paint,'Plate')
    for(let i=0;i<plates;i++)this.plates.push(i?first.clone():first)
    root.add(...this.plates)
    // Sugar in blue-rimmed enamel, jam in a stoneware crock, berries in a birch bowl.
    const s=new Make();s.turned([0,0,0],[[0,.002],[.044,.002],[.048,0],[.052,.008],[.076,.040],[.084,.072],[.088,.075],[.083,.077],[.078,.072],[.070,.042],[0,.012]],{tone:0xf0eee6,stuff:'enamel'},40,(_x,y)=>y>.071?0x23467c:undefined)
    s.add(heap(.076,.056,.024,.0035),[0,0,0],{tone:0xfbfaf4,rough:.75,stuff:'sack'})
    const j=new Make();j.turned([0,0,0],[[0,0],[.058,0],[.066,.010],[.070,.075],[.062,.098],[.070,.108],[.070,.116],[.060,.114],[.056,.098],[.062,.070],[0,.02]],{tone:0xc9a878,stuff:'enamel'},40,(_x,y)=>y>.060?0x7a4a2c:undefined)
    j.add(heap(.060,.092,.010,.002),[0,0,0],{tone:0x8e1022,rough:.10,stuff:'plain'})
    const b=new Make();b.turned([0,0,0],[[0,0],[.046,0],[.060,.010],[.084,.050],[.090,.078],[.084,.080],[.076,.052],[0,.016]],{tone:0xc79560,stuff:'wood',grain:1},40)
    for(let i=0;i<46;i++){const a=i*2.4,q=(i+.5)/46,r=.073*Math.sqrt(q);b.add(new T.SphereGeometry(.0092,12,9),[Math.cos(a)*r,.066+.022*(1-q)+.003*Math.sin(i*5),Math.sin(a)*r],{tone:[0x3a49b8,0x2f3da4,0x4656c6][i%3],rough:.42,stuff:'plain'},(_x,y)=>y>.0070?0x1a2260:undefined)}
    for(const [i,m] of [s,j,b].entries()){const mesh=m.mesh(paint,'Bowl · '+toppings[i]);this.bowls.push(mesh);root.add(mesh)}
    this.jam=new Pour(paint,0xb8142a,.12);root.add(this.jam.mesh)
    k.house.add(root);this.home()
  }
  get ask():Ask { return this.phase==='choose'?this.went?'hold':'sides':undefined }
  get sides() { return this.phase==='choose' }
  get mute() { return this.tops.length>=plates||this.phase!=='choose' }
  private home() { this.bowls.forEach((m,i)=>{const [x,z]=bowlAt(i);m.position.set(x,table.top,z);m.rotation.set(0,0,0)}) }
  /** The two on a plate: the first one below, and the one he sees and dresses on top of it. */
  pair(i:number):readonly [Cake,Cake] { const {list}=this.fry.batch;return [list[i],list[i+3]] }
  /** On this plate, whose upper side is so high. */
  stand(i:number,x:number,y:number,z:number) {
    for(const [n,c] of this.pair(i).entries()){const {root}=c;root.visible=true;root.scale.setScalar(1);root.quaternion.identity();root.rotation.set(0,Math.atan2(Math.sin(.5+i*1.1+n*.9),Math.cos(.5+i*1.1+n*.9)),0);root.position.set(x+(n?.006:-.004),y+cake.half+n*(2*cake.half-.001),z+(n?-.005:.004))}
  }
  /** What has been chosen before; for the table outside as many more as it takes. */
  restore(saved:readonly Topping[],all:boolean) {
    this.tops.length=0;this.tops.push(...saved.slice(0,plates))
    if(all)while(this.tops.length<plates)this.tops.push(toppings.find(q=>!this.tops.includes(q))!)
    for(let i=0;i<plates;i++)this.pair(i)[1].dress(this.tops[i],this.tops[i]?1:0)
  }
  /** The three plates, and with all of them what lies on them. The one that is served next comes nearer. */
  private serve(dt:number,next:number,laid=true) {
    this.plates.forEach((m,i)=>{
      const [x,z]=plateAt(i),fore=this.fore[i]=near(this.fore[i],i===next?offered:0,7,dt)
      m.position.set(x,table.top,z+fore);if(laid)this.stand(i,x,table.top+rest,z+fore)
    })
  }
  begin(k:Kitchen) {
    const {tops}=this,{dish}=this.fry
    this.root.visible=true;this.done=false;this.home();this.jam.mesh.visible=false
    k.shade=4.6;k.shown=false;k.look(view,.42);k.gummi.stand.x=-.98;k.gummi.stand.z=-1.36;k.gummi.stand.yaw=.25
    for(const h of k.hands)h.floor=this.piles
    this.went=this.meant=false;this.quiet=0;this.had=tops.length;this.first()
    if(tops.length){dish.visible=false;this.serve(9,tops.length);this.go(tops.length<plates?'choose':'look')}
    else {dish.visible=true;this.serve(9,-1,false);this.go('come');this.come(0,k)}
    this.shadows(k)
  }
  /** What a sleeve lies on here: the table, and the lummur on their plates. */
  private readonly piles=(x:number,z:number)=>{
    let high=0
    for(const {position:p} of this.plates) {
      const dx=Math.abs(x-p.x),dz=Math.abs(z-p.z)
      if(dx<.19&&dz<.19)high=Math.max(high,1-T.MathUtils.smoothstep(Math.hypot(dx,dz),.11,.19))
    }
    return onTable(x,z)+.07*high
  }
  end(k:Kitchen) { k.pots.length=0;for(const h of k.hands)h.floor=onTable;this.jam.mesh.visible=false;this.root.visible=false;this.fry.dish.visible=false }
  private go(phase:Top['phase']) { this.phase=phase;this.t=0 }
  /** The bowl that is lifted first is one that has not been used: who only holds gets one of each. */
  private first() { const i=toppings.findIndex(q=>!this.tops.includes(q));this.pick=i<0?0:i }
  /** Both mittens carry the dish over from the grill, the lummur on it. */
  private come(t:number,k:Kitchen) {
    const {dish,batch}=this.fry,e=ease((t-taken)/(carry-taken)),up=Math.sin(e*Math.PI)
    dish.position.set(mix(dishAt.x,side.x,e),mix(range.top,table.top,e)+.15*up,mix(dishAt.z,side.z,e))
    batch.list.forEach((c,i)=>{this.fry.heap(i,c.root.position).add(dish.position)})
    const off=ease((t-carry-.05)/.35),{x,y,z}=dish.position
    // By the rim on both sides, clear of what lies on it.
    k.blue.to(x-.275-.10*off,y+.05+.10*off,z+.07,.6).aim(0,-.6,-.7).hold(dish);k.red.to(x+.275+.08*off,y+.05+.10*off,z+.07,.6).aim(0,.6,.7).hold(dish)
  }
  /** A mitten with nothing to do lies beside the plates on its own side. The red one takes the empty dish away first. */
  private idle(dt:number,{blue,red}:Kitchen,hand:Mitten) {
    const {dish}=this.fry
    if(hand===red&&dish.visible) {
      if(red.has(dish))dish.position.x+=dt*2.2
      red.to(dish.position.x+.275,table.top+.05,dish.position.z+.07,.6).aim(0,.6,.7).hold(dish)
      if(dish.position.x>2.1)dish.visible=false
      return
    }
    const o=hand===blue?-1:1
    hand.to(o*.72,table.top+.17,.14,.2).aim(.1,o*.5,o*.3)
  }
  update(dt:number,k:Kitchen) {
    this.t+=dt;this.clock+=dt
    const was=this.t-dt,{t,tops}=this,{blue,red,pedal,gummi}=k,at=(s:number)=>crossed(was,t,s),n=tops.length,{dish}=this.fry
    for(const h of k.hands)h.pull=1.9
    if(this.phase!=='come'&&this.phase!=='deal')this.serve(dt,this.phase==='put'?this.at:this.phase==='choose'?n:-1)
    gummi.look.set(n<plates?plateAt(n)[0]:0,1,-.2)
    this.bowls.forEach((m,i)=>{if(this.phase==='put'&&i===this.pick)return;const [x,z]=bowlAt(i),up=this.phase==='choose'&&i===this.pick?1:0;m.position.set(x,near(m.position.y,table.top+up*(raised+.008*Math.sin(this.clock*3.2)),13,dt),near(m.position.z,z+.07*up,13,dt));m.rotation.x=near(m.rotation.x,.30*up,13,dt)})
    // They are hot from the pan.
    if(every(this.clock,dt,1.7)){const i=Math.floor(this.clock*1.7)%6,p=this.fry.batch.list[i].root.position;k.air.puff('steam',p.x+(((this.clock*7.7)%1)-.5)*.08,p.y+.03,p.z,.03,.12,{vy:.22,rise:.10,grow:.15,life:1.7})}
    if(this.phase==='come') {
      this.come(t,k)
      if(at(carry))k.sound()?.clink(.5)
      if(t>carry+.10)this.go('deal')
    } else if(this.phase==='deal') {
      // Two and two of them, from the dish to the plates, the nearest plate first.
      for(let j=0;j<plates;j++) {
        const i=plates-1-j,u=Math.min(1,(t-j*deal-taken)/.40)
        if(u<=0)continue
        const [px,pz]=plateAt(i),e=ease(u)
        this.stand(i,px,table.top+rest,pz)
        for(const [m,c] of this.pair(i).entries()){const p=c.root.position;c.root.rotation.y*=e;this.fry.heap(i+3*m,spare).add(dish.position);p.lerpVectors(spare,to.copy(p),e);p.y+=.19*Math.sin(u*Math.PI)}
        if(at(j*deal+taken+.39)){k.sound()?.slap(.14,px/2);k.lay(.10,px,pz)}
      }
      const j=Math.min(plates-1,Math.floor(t/deal)),mine=this.pair(plates-1-j)[1].root,p=mine.position
      // The red mitten has them by their edge, from the heap to the plate.
      red.to(p.x+.105,p.y+.040,p.z+.065,.75).aim(.05,.55,.35).hold(mine);this.idle(dt,k,blue)
      if(t>plates*deal+.10){this.meant=false;this.quiet=0;this.first();this.go('choose')}
    } else if(this.phase==='choose') {
      // Left and right go from bowl to bowl, also when one of them was down before the bowls were ready.
      const {turn}=pedal
      if(turn){pedal.turn=0;this.went=true;this.meant=false;this.pick=(this.pick+turn+toppings.length)%toppings.length;k.sound()?.clink(.4);this.t=0}
      if(pedal.press)this.meant=true
      this.quiet=this.listening?0:this.quiet+dt
      this.idle(dt,k,blue);this.idle(dt,k,red)
      if(this.meant?this.t>fresh:pedal.down&&this.t>held&&(n>this.had||this.went||this.quiet>answer)){this.at=n;this.go('put')}
    } else if(this.phase==='put') {
      const i=this.pick,m=this.bowls[i],plate_=this.at,[bx,bz]=bowlAt(i),[px]=plateAt(plate_),pz=this.plates[plate_].position.z,there=ease((t-taken)/.34)*(1-ease((t-1.58)/.42)),lean=ease((t-.60)/.22)*(1-ease((t-full)/.22)),[r,h]=lips[i],a=1.12*lean
      // The plate on the left is the blue mitten's and the one on the right the red one's; in the middle it is whoever is nearer to the bowl. The lip comes over the middle of the plate.
      const right=plate_===1?bx>=0:plate_>1,o=right?1:-1,up=ease((t-taken)/.34),out=r*Math.cos(1.12)+h*Math.sin(1.12),[one,rest_]=right?[red,blue]:[blue,red]
      m.position.set(mix(bx,px+o*out,there),table.top+mix(raised*(1-ease((t-1.58)/.38)),.185,there)+.06*Math.sin(there*Math.PI),mix(bz+.07*(1-up),pz-.01,there));m.rotation.set(.30*(1-up),0,o*a)
      one.to(m.position.x+o*.085,m.position.y+.075,m.position.z+.075,.7).aim(.05,o*.55,o*(.35-.75*lean)).hold(m);this.idle(dt,k,rest_)
      const flow=t>tip&&t<full?Math.min(1,(t-tip)/.10,(full-t)/.12):0,lipX=m.position.x-o*(r*Math.cos(a)+h*Math.sin(a)),lipY=m.position.y-r*Math.sin(a)+h*Math.cos(a)
      if(i===1)this.jam.set(lipX,lipY,m.position.z,-o*.05,0,Math.max(table.top+rest+4*cake.half,lipY-4.9*Math.max(0,t-tip)**2),flow*.95,this.clock)
      else if(flow>0)this.strew(k,dt,i?'berry':'sugar',lipX,lipY,m.position.z,-o*.10)
      if(at(tip+.06)){tops.push(toppings[i]);this.onTop?.(tops);if(i===2)k.sound()?.slap(.10,px/2)}
      if(tops.length>plate_)this.pair(plate_)[1].dress(toppings[i],ease((t-tip-.04)/(full-tip+.10)))
      if(at(full+.05))gummi.act('clap',1.1)
      if(at(1.96))k.sound()?.clink(.3)
      if(t>over){this.jam.mesh.visible=false;m.rotation.set(0,0,0);this.meant=false;this.first();this.go(tops.length<plates?'choose':'look')}
    } else {
      this.idle(dt,k,blue);this.idle(dt,k,red)
      if(at(.10))gummi.act('thumb',1.4)
      if(t>1.3)this.done=true
    }
    this.shadows(k)
  }
  /** What throws a shadow stands where the hands have just put it. */
  private shadows(k:Kitchen) {
    const {dish}=this.fry
    k.pots.length=0;this.plates.forEach(({position:{x,z}},i)=>{k.pots.push(this.shades[i].set(x,table.top+.056,z,-.146))})
    if(dish.visible)k.pots.push(this.shades[3].set(dish.position.x,dish.position.y-.03,dish.position.z,.15))
    this.bowls.forEach(({position:{x,y,z}},i)=>{k.pots.push(this.shades[4+i].set(x,y+.052,z,-bellies[i]))})
  }
  private drip=0
  private strew(k:Kitchen,dt:number,what:'berry'|'sugar',x:number,y:number,z:number,vx:number) { this.drip+=dt*(what==='berry'?26:420);while(this.drip>1){this.drip--;k.crumbs.throw(what,1,x,y,z,.10,{up:.1,vx,spread:what==='berry'?.03:.012})} }
}
/** How high the inside of a plate is over what it stands on. */
export const rest=.0135
export function plate(m:Make,at:readonly [number,number,number]) { m.turned(at,[[0,.004],[.082,.004],[.092,0],[.099,.007],[.136,.0165],[.142,.018],[.147,.023],[.142,.025],[.096,.0135],[0,.0125]],{tone:0xcfccc2,stuff:'enamel'},48,(_x,y)=>y>.0205?0x23467c:undefined) }
/** What fills a bowl: a soft heap. */
function heap(r:number,y:number,up:number,rough:number) {
  const rings=new T.PlaneGeometry(1,1,40,8),p=rings.getAttribute('position')
  for(let i=0;i<p.count;i++){const a=(p.getX(i)+.5)*Math.PI*2,u=.5-p.getY(i),q=u*r;p.setXYZ(i,Math.cos(a)*q,y+up*(1-u*u)+rough*Math.sin(q*190+a*2)*Math.sin(a*5)*u*(1-u)*4,-Math.sin(a)*q)}
  fastNormals(rings)
  return rings
}
const spare=new T.Vector3(),to=new T.Vector3()
