import * as T from 'three'
import type { Kitchen, View } from './bakery-kitchen'
import { crossed, ease, every, mix, type Ask, type Station } from './bakery-station'
import { Batch, cake, golden } from './bakery-cake'
import { Make } from './bakery-make'
import { Pour } from './bakery-mess'
import type { Stir } from './bakery-mix'
import { onTable, type Mitten } from './bakery-hands'
import { bench, range } from './bakery-range'
import { room } from './bakery-room'

// Frying, at the grill. Butter foams in the pan; the blue mitten ladles three
// lummur into it; bubbles come up in them; and the red one turns them over, one
// by one and higher every time. The second three are thrown up with the pan, all
// at once. One press is one thing done, and whoever holds goes on by himself.
// What lies in the pan fries on without anybody, and stops when it is golden:
// nothing burns, nothing falls beside.

/** Where the lens stands at the grill. */
export const view:View={eye:[1.55,1.74,-.86],aim:[1.57,.84,-2.32],fov:46}
/** Further back and higher up, for the one that is thrown: pan, lummur and all of their way are in the picture. */
const wide:View={eye:[1.58,1.70,-.62],aim:[1.62,1.10,-2.30],fov:54}
const pan={x:1.65,z:-2.25,r:.232} as const
/** Where the butter foams: the inside of the pan. */
const hot=range.top+.014
/** Where the dish stands on the grill. */
export const dishAt={x:2.20,z:-2.24} as const
const lie=hot+cake.half
/** Where the three lie, seen from the middle of the pan: far right, far left, near, so that the hand with the ladle never covers one that is there already. */
const slots=[[.104,-.062],[-.104,-.062],[0,.116]] as const
/** Where the ladle hangs until it is wanted: on the rail with the copper pans, and out of the picture at the grill. */
const hook=[-.13,1.019,.153-room.z] as const
/** Seconds: the blue mitten is at the hook, and the ladle is in the basin. */
const reached=.38,fetched=1.05
/** Seconds of the butter: out of the picture for a pat of it, over the pan, let go, in the pan. */
const got=.30,above=.74,drop=.86,melts=.98
/** Seconds of a ladle: it is full, it comes up out of the basin, it is tipped, the batter runs, and it goes back. */
const dipped=.24,risen=.46,tipped=.64,runs=.74,empty=1.08
/** How high over the hob the slice goes by the dish and in over the rim of the pan. */
const clear=hot+.12
/** The pan is taken by its handle, and by the little ear on the other side. */
const grip=new T.Vector3(.120,.060,.335),ear=new T.Vector3(-.262,.045,.030)

/** One thing the hands do. far counts them. */
const steps=['butter','pour','pour','pour','turn','turn','turn','slide','butter','pour','pour','pour','toss','slide'] as const
type Step=typeof steps[number]
export const fried=steps.length
/** Where in it the second half begins, and the first ladle, the first one that is turned, and the toss stand. */
const again=steps.indexOf('butter',1),ladled=steps.indexOf('pour'),turned=steps.indexOf('turn'),tossed=steps.indexOf('toss')
const secs:Record<Step,number>={butter:1.50,pour:1.28,turn:1.40,toss:2.18,slide:2.40}
/** Seconds until the bubbles say that it may be turned, and until its other side is golden too. */
const ready=2.7,done=1.5
/** How high each of them goes. */
const highs=[.17,.27,.40] as const,threw=.60
const flight=.50,long=.92,throwAt=.78
/** Seconds until both mittens have the pan. */
const taken=.35
/** The slice goes in under the edge of each from where there is room: the way it points, round the upright. And how steeply. */
const from=[.42,-.42,1.35] as const,steep=.75

/** Domes that come and go: the bubbles in the batter, and the foam of the butter. */
class Domes {
  readonly mesh:T.Mesh
  private readonly rings=3
  private readonly sides=8
  private readonly at:T.BufferAttribute
  /** The points of one dome, and the size each of them has now. */
  private readonly unit:Float32Array
  private readonly sizes:Float32Array
  constructor(material:T.Material,readonly n:number,tone:number,rough:number,name:string) {
    const {rings,sides}=this,each=rings*sides+1,g=new T.BufferGeometry(),index:number[]=[],normal=new Float32Array(n*each*3),color=new Float32Array(n*each*3),stuff=new Float32Array(n*each*4)
    tint.setHex(tone);this.sizes=new Float32Array(n).fill(-1)
    const unit=this.unit=new Float32Array(each*3)
    for(let v=0;v<each;v++){const q=v?Math.floor((v-1)/sides)+1:0,a=q/rings*Math.PI/2,b=(v?(v-1)%sides:0)/sides*Math.PI*2;unit.set([Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)],3*v)}
    normal.set(unit)
    for(let i=0;i<n;i++) {
      const base=i*each
      normal.copyWithin(3*base,0,3*each)
      for(let v=0;v<each;v++){color.set([tint.r,tint.g,tint.b],3*(base+v));stuff.set([16,rough,0,0],4*(base+v))}
      for(let q=0;q<rings;q++)for(let s=0;s<sides;s++) {
        const a=base+1+q*sides+s,b=base+1+q*sides+(s+1)%sides
        if(!q)index.push(base,b,a);else {const c=a-sides,d=b-sides;index.push(c,d,b,c,b,a)}
      }
    }
    this.at=new T.BufferAttribute(new Float32Array(n*each*3),3);this.at.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',this.at);g.setAttribute('normal',new T.BufferAttribute(normal,3));g.setAttribute('color',new T.BufferAttribute(color,3));g.setAttribute('stuff',new T.BufferAttribute(stuff,4));g.setAttribute('place',new T.BufferAttribute(new Float32Array(n*each*3),3));g.setIndex(index)
    this.mesh=new T.Mesh(g,material);this.mesh.name=name;this.mesh.frustumCulled=false
  }
  set(i:number,x:number,y:number,z:number,r:number) {
    if(r<=0&&this.sizes[i]===0)return
    this.sizes[i]=Math.max(0,r)
    const {unit}=this,p=this.at.array as Float32Array
    for(let v=0,o=i*unit.length;v<unit.length;v+=3,o+=3){p[o]=x+unit[v]*r;p[o+1]=y+unit[v+1]*r*.75;p[o+2]=z+unit[v+2]*r}
  }
  sent() { this.at.needsUpdate=true }
}
const tint=new T.Color()
const bubbles=15,foam=64

/** Something a mitten works with. It is sent to a place and waits until the mitten has it; then it goes there, and the mitten with it. */
class Tool {
  readonly root=new T.Group()
  /** Where it is going, and how it leans there. */
  readonly to=new T.Vector4()
  private readonly speed=new T.Vector3()
  private by?:Mitten
  /** Where it is gripped, in its own measure, and how the palm lies to that. */
  constructor(private readonly grip:T.Vector3,private readonly palm:T.Vector3) {}
  take(m:Mitten,curl:number) { this.by=m;m.curlGoal=curl;return m.hold(this) }
  /** Nobody is still reaching for it. */
  get ready() { return !this.by||this.by.has(this) }
  put(x:number,y:number,z:number) { this.root.position.set(x,y,z);this.speed.set(0,0,0) }
  /** There without overshooting, by the time and not by the frames. */
  run(dt:number) {
    const {root:{position:p},speed:v,to}=this,rate=24,fade=Math.exp(-rate*dt)
    for(const a of axes){const d=p[a]-to[a],b=v[a]+rate*d;p[a]=to[a]+(d+b*dt)*fade;v[a]=(v[a]-rate*b*dt)*fade}
  }
  /** The palm goes to where the grip is now. */
  led() { if(this.by?.wants(this))this.by.goal.copy(this.grip).applyEuler(this.root.rotation).add(this.root.position).add(this.palm);this.by=undefined }
}
const axes=['x','y','z'] as const

export class Fry implements Station {
  readonly id='fry'
  done=false
  readonly batch:Batch
  /** Everything that stays at the grill. */
  readonly root=new T.Group()
  /** The dish the golden ones are piled on. It goes to the table with them. */
  readonly dish=new T.Group()
  /** Things that have been done. */
  n=0
  /** What is being done now, and since when. */
  act?:Step
  private t=0
  private clock=0
  readonly pan=new T.Group()
  private readonly ladle=new Tool(new T.Vector3(-.079,.235,0),new T.Vector3(-.012,.045,.075))
  private readonly slice=new Tool(new T.Vector3(0,.190,.290),new T.Vector3(.01,.05,.06))
  /** The batter in the ladle. */
  private readonly ladleful:T.Mesh
  private readonly pat:T.Mesh
  private readonly fat:T.Mesh
  private readonly stream:Pour
  private readonly blisters:Domes
  private readonly froth:Domes
  private readonly shades=Array.from({length:6},()=>new T.Vector4())
  /** Seconds each of the three has fried on its first and on its second side, and how much of it is in the pan. */
  private readonly first=[0,0,0]
  private readonly second=[0,0,0]
  private readonly there=[0,0,0]
  private readonly over=[false,false,false]
  /** Which way the ladle's handle points. */
  private round=.70
  /** And the slice's. */
  private way=.42
  /** Seconds since the blue mitten went for the ladle; before that it hangs on its hook. */
  private fetch=-1
  /** Seconds since the butter came into the pan. */
  private since=99
  /** Until the dish is on its way, a moment for looking at it. */
  private rest=0
  constructor(private readonly k:Kitchen,private readonly stir:Stir) {
    const paint=k.room.paint,iron={tone:0x1e1f23,stuff:'iron',rough:.34} as const
    this.root.name='Barn · frying'
    // The pan: cast iron, black with years of butter, a long handle towards us and an ear on the other side.
    const p=new Make(),r=pan.r
    p.turned([0,0,0],[[0,0],[r*.90,0],[r*.96,.006],[r+.020,.048],[r+.026,.052],[r+.020,.056],[r+.010,.052],[r-.004,.018],[r-.016,.012],[0,.012]],iron,64)
    p.pipe([[.076,.040,.215],[.095,.048,.262],[.125,.056,.345],[.146,.060,.402]],.0145,iron,false,22,12);p.turned([.150,.050,.412],[[.007,0],[.020,.002],[.023,.010],[.020,.018],[.007,.020]],iron,20)
    p.pipe([[-.238,.046,-.030],[-.272,.046,-.026],[-.284,.046,.022],[-.270,.046,.066],[-.232,.046,.062]],.0095,iron,false,26,10)
    this.pan.add(p.mesh(paint,'Frying · pan'));this.root.add(this.pan)
    // Melted butter, a golden sheet with an uneven shore.
    const f=new Make(),sheet=new T.CircleGeometry(1,46,0,Math.PI*2).rotateX(-Math.PI/2),q=sheet.getAttribute('position')
    for(let i=1;i<q.count;i++){const a=Math.atan2(q.getZ(i),q.getX(i)),w=.93+.05*Math.sin(a*3+1)+.03*Math.sin(a*7);q.setXYZ(i,q.getX(i)*w,0,q.getZ(i)*w)}
    f.add(sheet,[0,0,0],{tone:0xe0a83c,rough:.05,stuff:'plain'});const thin=k.light.paint({transparent:true,key:'-thin'});thin.opacity=.42;thin.depthWrite=false;this.fat=f.mesh(thin,'Frying · melted butter');this.pan.add(this.fat)
    const b=new Make();b.box([0,.012,0],[.058,.024,.046],{tone:0xf8dc78,rough:.24,stuff:'plain'},.006);this.pat=b.mesh(paint,'Frying · butter');this.root.add(this.pat)
    // A ladle of enamel, and a broad slice to turn with.
    const l=new Make()
    l.turned([0,0,0],[[0,-.040],[.030,-.035],[.048,-.018],[.054,.004],[.057,.006],[.054,.009],[.050,.004],[.044,-.015],[.028,-.030],[0,-.034]],{tone:0xf0eee6,stuff:'enamel'},36,(_x,y)=>y>.003?0x23467c:undefined)
    l.pipe([[-.050,.002,0],[-.066,.045,0],[-.074,.14,0],[-.080,.27,0],[-.070,.295,0],[-.055,.283,0]],.0068,{tone:0xf0eee6,stuff:'enamel'},false,34,10)
    const w=new Make();w.turned([0,0,0],[[.046,.0],[0,.002]],{tone:0xe6d2ae,rough:.3,stuff:'plain'},28);this.ladleful=w.mesh(paint,'Frying · ladleful')
    this.ladle.root.add(l.mesh(paint,'Frying · ladle'),this.ladleful);this.root.add(this.ladle.root)
    const s=new Make(),steel={tone:0x8f959b,stuff:'iron',metal:.8,rough:.35} as const
    s.box([0,.0025,0],[.108,.0042,.112],steel,.0015);s.pipe([[0,.004,.052],[0,.022,.085],[0,.075,.150],[0,.135,.225]],.0058,steel,false,22,10);s.bar([0,.128,.216],[0,.225,.335],.0125,{tone:0xa8713d,stuff:'wood',grain:2})
    this.slice.root.add(s.mesh(paint,'Frying · slice'));this.root.add(this.slice.root)
    const d=new Make();d.turned([0,0,0],[[0,.004],[.110,.004],[.125,0],[.135,.008],[.195,.024],[.202,.030],[.196,.032],[.186,.0215],[.132,.016],[0,.013]],{tone:0xa9a69c,stuff:'enamel'},56,(_x,y)=>y>.027||y>.0142&&y<.0165?0x23467c:undefined)
    this.dish.add(d.mesh(paint,'Frying · dish'));this.dish.name='Dish';k.house.add(this.dish)
    this.stream=new Pour(paint,0xe6d2ae,.28);this.root.add(this.stream.mesh)
    this.blisters=new Domes(paint,3*bubbles,0xd2b680,.22,'Frying · bubbles');this.froth=new Domes(paint,foam,0xf6e7b0,.25,'Frying · foam');this.root.add(this.blisters.mesh,this.froth.mesh)
    this.batch=new Batch(k.light);for(const c of this.batch.list)k.house.add(c.root)
    k.house.add(this.root)
    this.quiet();this.dish.position.set(dishAt.x,range.top,dishAt.z)
  }
  get far() { return this.n }
  get half() { return this.n>=again?1:0 }
  get next():Step|undefined { return steps[this.n] }
  /** The butter hisses, the batter blisters: may the next thing be done? */
  get can() { const s=this.next;return s==='turn'?this.first[this.n-turned]>=ready:s==='toss'?this.first.every(v=>v>=ready):s==='slide'?this.second.every(v=>v>=done):!!s }
  get ask():Ask { return this.n<fried?'hold':undefined }
  get line() { const {n}=this;return n<turned||n===again?'lummur-butter' as const:n<tossed?'lummur-turn' as const:'lummur-toss' as const }
  /** The butter is said at once, the bubbles when there are some. */
  get mute() { const {n,first}=this;return !(n===0||n===again||(n===turned||n===turned+1)&&first[0]>=ready-.9||n===tossed&&first[2]>=ready-1) }
  /** Nothing is in anybody's hands: the grill as it is seen from the table. */
  private quiet() {
    this.pan.position.set(pan.x,range.top+.002,pan.z);this.pan.rotation.set(0,0,0)
    this.ladleRest();this.slice.to.set(sliceAt.x,sliceAt.y,sliceAt.z,0);for(const {root,to} of [this.ladle,this.slice])root.position.set(to.x,to.y,to.z)
    this.follow(9);this.scoop(0)
    this.pat.visible=this.fat.visible=this.blisters.mesh.visible=this.froth.mesh.visible=this.stream.mesh.visible=false
  }
  /** So many things have been done: everything lies where it lay then. */
  private lay(n:number) {
    this.n=Math.max(0,Math.min(fried,Math.floor(n)));this.act=undefined;this.t=0
    const {list}=this.batch
    for(const c of list)c.reset()
    this.since=this.n>again*this.half?8:99
    if(this.half)for(let i=0;i<3;i++)this.pile(i)
    if(this.n>=fried)for(let i=3;i<6;i++)this.pile(i)
    const m=this.n>=fried?0:this.n-again*this.half
    for(let i=0;i<3;i++) {
      const on=m>ladled+i,over=this.half?this.n>tossed&&on:m>turned+i
      this.there[i]=on?1:0;this.first[i]=on?over?ready:ready-.4*i:0;this.second[i]=over?done:0;this.over[i]=over
    }
  }
  /** Golden, and on the dish. */
  private pile(i:number) { const c=this.batch.list[i];c.root.visible=true;c.body.rotation.x=Math.PI;c.cook(golden,golden*.92,0);this.heap(i,c.root.position);c.root.position.add(this.dish.position) }
  /** Its place on the dish: three beside each other, and each with one of the other three on top of it. The pair that is served first lies nearest to the red mitten. */
  heap(i:number,out:T.Vector3) { const a=(2-i%3)*2.094+.4;return out.set(Math.cos(a)*.107,.020+cake.half+(i>2?2*cake.half+.001:0),Math.sin(a)*.107) }
  /** All six are fried, and lie on their dish at the grill. */
  finish() { this.fetch=9;this.dish.position.set(dishAt.x,range.top,dishAt.z);this.lay(fried);this.stir.serve(this.k,.12);this.quiet();this.pool(1) }
  begin(k:Kitchen,far=0) {
    this.done=false;this.rest=0;this.fetch=far>0?9:0;this.dish.visible=true;this.dish.position.set(dishAt.x,range.top,dishAt.z);this.dish.rotation.set(0,0,0)
    this.quiet();this.lay(far);this.stir.serve(k,1);this.level()
    k.stove=1;k.shade=4.6;k.shown=false;k.look(view,.55)
    for(const h of k.hands){h.floor=over;h.pull=1.6}
    if(far>0){k.blue.jump(1.1,1.2,-1.7);k.red.jump(2.2,1.2,-1.7)}
    this.wait(k);this.ladle.led();this.picture(0,k)
  }
  end(k:Kitchen) {
    k.stove=0;k.pots.length=0;for(const h of k.hands){h.floor=onTable;h.aside=0}
    // The butter stays in the pan, and the pan in the picture.
    this.quiet();this.pool(1)
  }
  /** Melted butter, spread so far. In a pan that is tipped it runs to the lower side. */
  private pool(much:number) { const {fat}=this,low=-this.pan.rotation.z;fat.visible=much>.02;fat.scale.set(.205*much*(1-.5*low),1,.205*much);fat.position.set(.095*low,.0132,0) }
  /** Ladles that have been taken out of the basin. */
  private get out() { const {n}=this;return Math.min(3,Math.max(0,n-ladled))+Math.min(3,Math.max(0,n-again-ladled)) }
  /** Six ladles are in the basin, and a rest for whoever licks the spoon. */
  private level(extra=0) { this.stir.fill(1-.12*(extra+this.out)) }
  /** It leans on the rim of the basin and stays there by itself when both hands have the pan. Its own rim is all out of the batter: half of it would be a dark shard that belongs to nothing. */
  private ladleRest() { const {out}=this;this.ladle.to.set(bench.x-.193+.0042*out,bench.top+.128-.0096*out,bench.z-.03,.36) }
  /** Over the dish, and down beside it. */
  private sliceRest() { this.slice.to.set(sliceAt.x,this.slice.root.position.x<sliceAt.x-.08?clear:sliceAt.y,sliceAt.z,0) }
  private holdLadle(blue:Mitten) { this.ladle.take(blue,this.fetch>=0&&this.fetch<reached?.3:.85).aim(.1,-.35,-.2) }
  private holdSlice(red:Mitten) { this.slice.take(red,.9).aim(.05,.25,.1) }
  /** So much of a ladle is in it. */
  private scoop(much:number) { const {ladleful:w}=this;w.visible=much>.04;w.position.y=mix(-.030,-.012,much);w.scale.set(mix(.56,1,much),1,mix(.56,1,much)) }
  /** The tools go where they were sent, one thing over into the next, and the hands that hold them go with them. */
  private follow(dt:number) {
    const {ladle:l,slice:s,fetch}=this,u=1-Math.exp(-15*dt),{rotation:r}=l.root,q=s.root.rotation,{to}=l
    if(fetch<fetched) {
      // From its hook, out past the copper pans, over the rim and down into the basin.
      const e=ease((fetch-reached)/(fetched-reached)),up=Math.sin(e*Math.PI)
      l.put(mix(hook[0],to.x,e),mix(hook[1],to.y,e)+.36*up,mix(hook[2],to.z,e)+.30*up);r.set(0,mix(-Math.PI/2,.70,e),mix(0,to.w,e),'ZYX')
    } else if(l.ready){l.run(dt);r.set(0,mix(r.y,this.round,u),mix(r.z,to.w,u),'ZYX')}
    if(s.ready){s.run(dt);q.set(mix(q.x,s.to.w,u),mix(q.y,this.way,u),0,'YXZ')}
    l.led();s.led()
  }
  /** The red mitten waits beside the dish. The slice stays in it until it lies in its place. */
  private idleRed(red:Mitten) { red.to(2.42,range.top+.25,-1.84,.4).aim(.1,.35,.2) }
  private wait({blue,red}:Kitchen) {
    this.ladleRest();this.sliceRest();this.holdLadle(blue)
    if(this.slice.root.position.distanceTo(sliceAt)>.003)this.holdSlice(red)
    else this.idleRed(red)
  }
  update(dt:number,k:Kitchen) {
    this.clock+=dt;this.fetch+=dt
    // 99 is no butter at all; what has melted stays melted.
    this.since=this.since<90?Math.min(89,this.since+dt):99
    this.round=.70;this.way=.42
    const {pedal}=k
    for(const h of k.hands){h.pull=1.8;h.aside=0}
    // Either the hands wait or they work: nobody is told two things in one frame.
    if(!this.act) {
      if(this.n>=fried){if((this.rest+=dt)>.30)this.done=true}
      else if(pedal.down&&this.can){this.act=this.next!;this.t=0;if(this.act==='toss')k.look(wide,.9);else if(this.act==='slide')k.look(view,.6)}
      if(!this.act)this.wait(k)
    }
    if(this.act) {
      const was=this.t;this.t+=dt
      const now=this.t,at:At=s=>crossed(was,now,s)
      if(this.act==='butter')this.butter(k,at,now)
      else if(this.act==='pour')this.pour(k,at,now)
      else if(this.act==='turn')this.turn(k,at,now)
      else if(this.act==='toss')this.toss(k,at,now)
      else this.slide(k,at,now)
      if(now>=secs[this.act]) {
        this.act=undefined;this.t=0
        // The first three are on the dish: the pan is empty again.
        if(++this.n===again)for(let i=0;i<3;i++){this.there[i]=this.first[i]=this.second[i]=0;this.over[i]=false}
      }
    }
    this.follow(dt)
    for(let i=0;i<3;i++)if(this.there[i]>=1&&!this.flying(i))if(this.over[i])this.second[i]+=dt;else this.first[i]+=dt
    this.picture(dt,k)
  }
  // ---------- what the hands do ----------
  /** The red mitten fetches a good pat of butter from beside the grill, and lets it fall into the pan. */
  private butter(k:Kitchen,at:At,t:number) {
    const {red,blue}=k,a=ease((t-got)/(above-got)),back=ease((t-melts-.06)/.4),wait=.42*(1-a)
    this.ladleRest();this.sliceRest();this.holdLadle(blue)
    red.to(mix(2.42,pan.x+.10,a-back)+wait,mix(range.top+.25,hot+.25,a-back)+.12*Math.sin((a-back)*Math.PI),mix(-1.84,pan.z+.14,a-back),t<drop?.95:.3).aim(-.1,.2,0).hold(this.pat)
    this.pat.visible=t>=got
    if(t<drop)this.pat.position.copy(red.goal).add(under)
    // It falls faster and faster, and is down when the pan hisses.
    else {const u=Math.min(1,(t-drop)/(melts-drop));this.pat.position.set(pan.x+.10+under.x,mix(hot+.25+under.y,hot,u*u),pan.z+.14+under.z)}
    if(at(melts)){this.since=0;k.sound()?.sizz?.(.7);k.air.puff('steam',pan.x,hot+.05,pan.z,.05,.22,{vy:.30,rise:.12,grow:.25,life:1.4})}
  }
  /** A ladle of batter out of the basin, and into the pan. */
  private pour(k:Kitchen,at:At,t:number) {
    const i=this.n-again*this.half-ladled,[sx,sz]=slots[i],{blue,red}=k,{to}=this.ladle,deep=bench.top+Math.max(.062,.090-.012*this.out)
    // It is tipped over the lip on the left, so that hand and sleeve stay beside the pan.
    const x=pan.x+sx+.040,z=pan.z+sz
    blue.aside=t<empty?.34:0
    if(t>dipped&&t<empty)this.round=1.45
    if(t<dipped)to.set(bench.x+.02,deep,bench.z+.02,.12)
    else if(t<risen)to.set(bench.x+.06,bench.top+.36,bench.z+.02,.02)
    else if(t<empty)to.set(x,hot+.150,z,t<tipped?.02:1.05)
    else to.set(bench.x+.20,bench.top+.36,bench.z+.04,.10)
    this.sliceRest();this.holdLadle(blue);this.idleRed(red)
    this.level(ease((t-dipped)/.20));this.scoop(t<dipped?0:1-ease((t-runs)/(empty-runs)))
    const flow=t>runs&&t<empty?Math.sin((t-runs)/(empty-runs)*Math.PI)**.6:0,l=this.ladle.root.position
    // The batter falls, and then it runs on the top of what has come down.
    const down=l.y-.044,on=this.there[i]=Math.min(1,Math.max(0,(t-runs-.14)/.38))
    this.stream.set(l.x-.034,down,l.z,-.03,0,Math.max(hot+(on?2*cake.half*tall(on):0),down-4.9*Math.max(0,t-runs)**2),flow,this.clock);k.hum.pour=.7*flow
    if(at(runs+.14)){k.sound()?.sizz?.(.55);k.air.puff('steam',pan.x+sx,hot+.05,pan.z+sz,.04,.20,{vy:.32,rise:.12,grow:.22,life:1.3})}
  }
  /** Under it with the slice, up, once over, and back on its other side. */
  private turn(k:Kitchen,at:At,t:number) {
    const i=this.n-turned,[sx,sz]=slots[i],{blue,red}=k,x=pan.x+sx,z=pan.z+sz,yaw=from[i]
    this.ladleRest();this.holdLadle(blue)
    const {to,root:{position:p}}=this.slice
    // Its front edge so far in under the lumma, and so high over the pan.
    const edge=(deep:number,y:number,lean=steep)=>{const back=cake.r-deep+blade*Math.cos(lean);to.set(x+Math.sin(yaw)*back,hot+y+blade*Math.sin(lean),z+Math.cos(yaw)*back,-lean)}
    // While the hand is on the left its sleeve would lie over the pan: out to that side with it.
    if(yaw<0)red.aside=-.40*ease((pan.x+.15-red.at.x)/.25)
    if(t<leap+.12)this.way=yaw
    // Straight up from its place first, so that it goes over the dish and over the rim of the pan.
    if(t<leap-.32&&p.x>sliceAt.x-.03&&p.y<clear-.04)to.set(sliceAt.x,clear+.03,sliceAt.z,0)
    else if(t<leap-.32)edge(-.02,.10)
    else if(t<leap-.15)edge(-.014,.003)
    else if(t<leap)edge(.030,.003)
    else if(t<leap+.12)edge(.020,.13,.25)
    else to.set(x+.14,clear,z+.24,0)
    this.holdSlice(red)
    if(at(leap+flight))this.landed(k,i,.35+.2*i)
  }
  private landed(k:Kitchen,i:number,hard:number) {
    const [sx,sz]=slots[i]
    this.over[i]=true
    k.sound()?.sizz?.(hard);k.sound()?.slap(.10+.16*hard,.4)
    k.air.puff('steam',pan.x+sx,hot+.05,pan.z+sz,.05,.24,{vy:.34,rise:.14,grow:.26,life:1.4})
  }
  /** Both mittens on the pan: down a little, and up. */
  private toss(k:Kitchen,at:At,t:number) {
    const p=this.pan
    p.position.y=range.top+.002+swing(t);p.rotation.x=-.16*bump(t,throwAt+.02,.09)
    this.ladleRest();this.sliceRest();this.both(k)
    if(at(throwAt+long)){for(let i=0;i<3;i++)this.landed(k,i,.6);k.gummi.act('clap',1.6);k.jolt(.10)}
  }
  /** The pan goes over the dish and is tipped, and they slide down on it one after another. */
  private slide(k:Kitchen,at:At,t:number) {
    const e=ease((t-taken)/.55)*(1-ease((t-1.84)/.52)),p=this.pan,b=3*this.half
    p.position.set(mix(pan.x,dishAt.x-.40,e),range.top+.002+.26*e,mix(pan.z,dishAt.z,e));p.rotation.set(0,0,-.50*ease((t-.68)/.30)*(1-ease((t-1.78)/.35)))
    this.ladleRest();this.sliceRest();this.both(k)
    for(let i=0;i<3;i++)if(at(leave(i)+glide)){k.sound()?.slap(.12,.5);this.heap(b+i,hand).add(this.dish.position);k.air.puff('steam',hand.x,hand.y+.04,hand.z,.04,.18,{vy:.25,rise:.12,grow:.2,life:1.4})}
    if(at(2.32))k.sound()?.clink(.3)
  }
  private both({blue,red}:Kitchen) {
    this.pan.updateMatrix()
    const g=hand.copy(grip).applyMatrix4(this.pan.matrix);red.to(g.x+.01,g.y+.045,g.z+.06,.95).aim(.0,.25,.1).hold(this.pan)
    const e=hand.copy(ear).applyMatrix4(this.pan.matrix);blue.to(e.x-.055,e.y+.035,e.z+.055,.9).aim(.0,-.75,-.35).hold(this.pan)
  }
  // ---------- what one sees ----------
  private flying(i:number) {
    const {act,t}=this
    return act==='turn'?i===this.n-turned&&t>leap&&t<leap+flight:act==='toss'?t>throwAt&&t<throwAt+long:act==='slide'?t>leave(i):false
  }
  private picture(dt:number,k:Kitchen) {
    const {act,t,clock,since,batch,pan:p,shades}=this,{list}=batch,b=3*this.half
    if(act!=='toss'&&act!=='slide'){p.position.set(pan.x,range.top+.002,pan.z);p.rotation.set(0,0,0)}
    p.updateMatrix()
    k.pots.length=0;k.pots.push(shades[0].set(p.position.x,hot-.09,p.position.z,.17),shades[1].set(bench.x,bench.top+.08,bench.z,.20),shades[2].set(this.dish.position.x,range.top-.04,this.dish.position.z,.14))
    let raw=0,some=0
    if(this.n<fried)for(let i=0;i<3;i++) {
      const c=list[b+i],on=this.there[i],shade=shades[3+i];shade.w=0;k.pots.push(shade)
      c.root.visible=on>0
      if(!on)continue
      const [sx,sz]=slots[i],{root,body}=c,o=root.position
      some++;if(!this.over[i])raw++
      // It runs out from under the ladle, always on the iron, and quivers for a moment.
      const wide=on<1?.22+.78*ease(on):1+.018*Math.exp(-3*this.first[i])*Math.sin(clock*30),high=on<1?tall(on):2-wide
      root.scale.set(wide,high,wide)
      o.set(sx,.012+cake.half*high,sz).applyMatrix4(p.matrix);root.quaternion.copy(p.quaternion);body.rotation.x=this.over[i]?Math.PI:0
      if(this.flying(i)) {
        if(act==='turn'){const u=(t-leap)/flight;o.y+=4*highs[i]*u*(1-u);body.rotation.x=Math.PI*u}
        else if(act==='toss') {
          const u=(t-throwAt)/long,h=threw+[-.05,.06,0][i],out=1+.30*Math.sin(u*Math.PI)
          o.set(pan.x+sx*out,lie+mix(swing(throwAt),swing(throwAt+long),u)+4*h*u*(1-u),pan.z+sz*out);root.rotation.set(0,0,0);body.rotation.x=3*Math.PI*u
        } else {
          // Down the tilted pan, over its rim, and only then down on the dish.
          const u=Math.min(1,(t-leave(i))/glide),v=Math.min(1,u/.6)**2,w=Math.max(0,(u-.6)/.4),to=this.heap(b+i,hand).add(this.dish.position),px=mix(sx,.36,v),pz=mix(sz,to.z-p.position.z,v)
          o.set(px,.012+cake.half+(px>0?.052*ease((Math.hypot(px,pz)-.122)/.026):0),pz).applyMatrix4(p.matrix)
          o.set(mix(o.x,to.x,w*(2-w)),mix(o.y,to.y,w*w),mix(o.z,to.z,w*(2-w)));root.quaternion.slerp(flat,ease((u-.35)/.65));body.rotation.x=Math.PI
        }
        if(act!=='slide')shade.set(o.x,o.y,o.z,.070)
      }
      if(act==='turn'&&i===this.n-turned) {
        // The slice lifts it by the edge it comes to, and there it tips.
        const up=.028*(t<leap?ease((t-leap+.13)/.13):1-ease((t-leap)/.15)),yaw=from[i]
        o.y+=up/2;root.quaternion.premultiply(tip.setFromAxisAngle(hinge.set(-Math.cos(yaw),0,Math.sin(yaw)),Math.asin(up/(2*cake.r))))
      }
      c.cook(golden*ease(this.first[i]/ready),this.over[i]?golden*.92*ease(this.second[i]/done):.03*ease(this.first[i]/ready),this.over[i]?0:1-.72*ease(this.first[i]/ready))
    }
    // Bubbles rise where it is still wet, and burst.
    const top=p.position.y+.012+2*cake.half-.0015,wet=(i:number)=>this.there[i]>=1&&!this.over[i]&&!this.flying(i)&&act!=='slide'?ease((this.first[i]-.45)/1.7):0
    const boils=this.blisters.mesh.visible=wet(0)+wet(1)+wet(2)>0
    if(boils)for(let i=0;i<3;i++) {
      const [sx,sz]=slots[i],live=wet(i)
      for(let j=0;j<bubbles;j++) {
        const a=j*2.4+i,r=.079*Math.sqrt((j+.5)/bubbles),u=(clock*(.55+.25*((j*.37)%1))+j*.618+i*.21)%1,grown=u<.82?Math.sqrt(u/.82):0
        this.blisters.set(i*bubbles+j,p.position.x+sx+Math.cos(a)*r,top,p.position.z+sz+Math.sin(a)*r,j/bubbles<live?(.0045+.0055*((j*.83)%1))*grown*(.4+.6*live):0)
      }
    }
    if(boils)this.blisters.sent()
    // Butter: a pat that shrinks, a sheet that spreads, and foam that comes and goes.
    const m=Math.min(1,since/1.5),fat=this.half&&this.n<fried?1:since<90?ease((since-.10)/1.1):0,froth=since<90?ease((since-.25)/.5)*(1-.75*ease((since-3)/5))*(act==='slide'&&t>.7?0:1):0
    if(act!=='butter'||since<2){this.pat.visible=this.pat.visible&&since>=0&&(m<1||act==='butter');const q=since<2?ease(m):0;this.pat.scale.set(1+.9*q,Math.max(.05,1-q),1+.9*q);if(act!=='butter'||t>melts)this.pat.position.y=hot}
    this.pool(fat)
    const foams=this.froth.mesh.visible=froth>=.03
    if(foams)for(let j=0;j<foam;j++) {
      const a=j*2.4,u=(clock*(1.1+.7*((j*.37)%1))+j*.618)%1;let r=.202*Math.sqrt((j+.5)/foam)*Math.max(.25,fat),x=Math.cos(a)*r,z=Math.sin(a)*r
      let hid=false
      for(let i=0;i<3;i++)if(this.there[i]>0&&!this.flying(i)){const dx=x-slots[i][0],dz=z-slots[i][1],d=Math.hypot(dx,dz)||1,need=cake.r*Math.sqrt(this.there[i])+.004;if(d<need){x=slots[i][0]+dx/d*need;z=slots[i][1]+dz/d*need}}
      if(Math.hypot(x,z)>.214)hid=true
      r=hid?0:(.0030+.0040*((j*.71)%1))*Math.sin(u*Math.PI)*froth
      this.froth.set(j,p.position.x+x,p.position.y+.0135,p.position.z+z,r)
    }
    if(foams)this.froth.sent()
    if(act!=='pour')this.stream.mesh.visible=false
    const busy=some?1:0,rate=.7+1.1*busy
    // An empty pan does not steam.
    if(since<90&&every(clock,dt,rate))k.air.puff('steam',p.position.x+(((clock*7.7)%1)-.5)*.26,p.position.y+.07,p.position.z+(((clock*5.3)%1)-.5)*.2,.04,.13,{vy:.26,rise:.12,grow:.22,life:1.9})
    k.hum.fire=.34;k.hum.fry=since<90?Math.min(1,.22*froth+.24*some+.10*raw):0
    k.gummi.look.set(pan.x,1,pan.z)
  }
}
type At=(s:number)=>boolean
const leap=.74,glide=.50
/** The far right one first, then the near one, and the one from the left when both are out of its way. */
const leave=(i:number)=>1.0+.20*[0,2,1][i]
/** How thick the batter is while it runs out, of a whole lumma. */
const tall=(on:number)=>.45+.55*ease(on)
/** From the middle of the slice to its front edge. */
const blade=.056
const bump=(t:number,at:number,half:number)=>{const u=Math.abs(t-at)/half;return u<1?(1+Math.cos(u*Math.PI))/2:0}
/** How high the pan is held while they are thrown: a dip, a throw, and it gives way under them when they come. */
const swing=(t:number)=>.075*ease((t-taken)/.26)*(1-ease((t-throwAt-long-.14)/.28))-.050*bump(t,throwAt-.13,.12)+.075*bump(t,throwAt+.05,.13)-.045*bump(t,throwAt+long+.06,.13)
const flat=new T.Quaternion(),tip=new T.Quaternion(),hinge=new T.Vector3(),hand=new T.Vector3()
/** Where the slice lies on the hob, and where a pat of butter is under the palm. */
const sliceAt=new T.Vector3(2.50,range.top+.004,-2.20),under=new T.Vector3(-.015,-.052,-.075)
/** What a sleeve may lie on over here. */
const over=(x:number,z:number)=>x>.60&&z<-1.95?range.top+.02:-9
