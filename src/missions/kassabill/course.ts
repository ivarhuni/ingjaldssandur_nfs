// The run of the soap-box race: from the tower on the snow of Sandsheiði, down
// the scree, through the hay barn, over the turf house and three times over
// road 624, off the last bend into the air and home to the haystack on the
// valley floor. Everything a cart, a lens or a hen needs to know about the
// ground is asked here, in metres along the run (s) and to its right (d).
// No drawing and no three.js, so the whole run can be driven in a test.

export type Ground=(x:number,z:number)=>number
export const covers=['snow','scree','gravel','turf','mud','hay','planks','stubble'] as const
export type Cover=typeof covers[number]

export const ways=['heath','wild'] as const
export type Way=typeof ways[number]
type Line=readonly (readonly [x:number,z:number,mark?:string])[]
/** The middle of the run, in metres of the valley. A name marks a place that features hang from. */
const heath:Line=[
  [801,3247,'shed'],[824,3236,'top'],[868,3214],[935,3172],[1004,3118,'pipe'],[1062,3088],[1118,3056,'brink'],[1176,3024],
  [1230,2984,'chute'],[1238,2934],[1206,2892],[1196,2848],[1148,2806,'runout'],[1088,2752],[1012,2694,'rollers'],
  [946,2640],[908,2612,'barn'],[868,2584],[812,2538],[772,2474,'turf'],[752,2394],[742,2312,'wash'],[716,2240],
  [702,2176,'lip1'],[700,2100],[698,2020],[690,1936,'shelf'],[668,1858],[650,1770],[636,1690],[612,1618,'turnin'],
  [566,1562,'lip4'],[496,1496],[416,1412],[346,1336,'valley'],[322,1262],[314,1180],[312,1096,'finish'],[312,1010],[312,950,'end'],
]
/** The way the sheep dare: over the north edge of the heath, down the Wall, along the bench, off the west side and out over the whole valley. */
const wild:Line=[
  [801,3247,'shed'],[824,3236,'top'],[868,3214],[912,3180],[940,3130,'pipe'],[954,3070],[957,3010],[947,2952,'brink'],
  [933,2892],[904,2836,'chute'],[854,2804],[830,2748],[772,2734],[742,2688],[694,2658,'runout'],[666,2612,'rollers'],[656,2556],[660,2500,'barn'],[667,2442],
  [668,2392,'turf'],[660,2322,'wash'],[636,2246,'lip1'],[596,2190],[550,2138],[508,2082,'lip4'],[456,1990],[400,1880],[346,1762],[312,1644],
  [303,1534,'valley'],[306,1452],[314,1378,'brook'],[317,1290],[314,1190],[312,1096,'finish'],[312,1010],[312,950,'end'],
]
const lines:Record<Way,Line>={heath,wild}

export const gravity=14
const smooth=(x:number,a:number,b:number)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export {smooth,mix,clamp}

export interface Place {x:number,y:number,z:number}
/** Where the ground is missing: carts fly, and whoever falls short bumps across the road. */
export interface Gap {readonly from:number,readonly to:number,readonly name:'road1'|'road2'|'road3'|'leap1'|'leap2'|'brook'|'river'}
interface Stretch {from:string|number,at?:number,cover:Cover,bank:Cover,half:number,wall:number,run:number}

export class Course {
  readonly length:number
  readonly x:Float32Array
  readonly z:Float32Array
  readonly y:Float32Array
  /** The way ahead, level. */
  readonly tx:Float32Array
  readonly tz:Float32Array
  /** One over the radius of the bend, + to the right. */
  readonly bend:Float32Array
  readonly half:Float32Array
  readonly run:Float32Array
  readonly wallL:Float32Array
  readonly wallR:Float32Array
  /** The kind of ground in the middle and on the banks, by number in covers. */
  readonly floor:Uint8Array
  readonly bank:Uint8Array
  readonly marks=new Map<string,number>()
  readonly gaps:Gap[]=[]
  private air=new Float32Array(1)
  private airFrom=0
  private readonly grid=new Map<number,number[]>()

  constructor(readonly land:Ground,readonly name:Way='heath') {
    // A smooth line through the points, walked in steps of one metre.
    const p=lines[name], fine:{x:number,z:number,i:number}[]=[]
    const at=(i:number)=>p[clamp(i,0,p.length-1)]
    for(let i=0;i+1<p.length;i++) {
      const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)], n=60
      for(let k=0;k<n;k++) {
        const t=k/n, q=(j:0|1)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)
        fine.push({x:q(0),z:q(1),i:i+t})
      }
    }
    fine.push({x:p.at(-1)![0],z:p.at(-1)![1],i:p.length-1})
    const xs:number[]=[], zs:number[]=[]
    let s=0, next=0
    for(let i=0;i+1<fine.length;i++) {
      const a=fine[i], b=fine[i+1], long=Math.hypot(b.x-a.x,b.z-a.z)
      if(Number.isInteger(Math.round(a.i*1e6)/1e6)) {const name=p[Math.round(a.i)][2];if(name&&Math.abs(a.i-Math.round(a.i))<1e-6)this.marks.set(name,s)}
      while(next<=s+long) {
        const t=(next-s)/long
        xs.push(mix(a.x,b.x,t));zs.push(mix(a.z,b.z,t));next++
      }
      s+=long
    }
    this.marks.set('end',s)
    const n=xs.length
    this.length=n-1
    this.x=Float32Array.from(xs);this.z=Float32Array.from(zs)
    const make=()=>new Float32Array(n)
    this.y=make();this.tx=make();this.tz=make();this.bend=make();this.half=make();this.run=make();this.wallL=make();this.wallR=make()
    this.floor=new Uint8Array(n);this.bank=new Uint8Array(n)
    for(let i=0;i<n;i++) {
      const a=Math.max(0,i-2), b=Math.min(n-1,i+2), dx=xs[b]-xs[a], dz=zs[b]-zs[a], l=Math.hypot(dx,dz)||1
      this.tx[i]=dx/l;this.tz[i]=dz/l
    }
    for(let i=0;i<n;i++) {
      const a=Math.max(0,i-7), b=Math.min(n-1,i+7)
      const turn=Math.atan2(this.tx[a]*this.tz[b]-this.tz[a]*this.tx[b],this.tx[a]*this.tx[b]+this.tz[a]*this.tz[b])
      this.bend[i]=turn/Math.max(1,b-a)
    }
    this.profile()
    this.shape()
    for(let i=0;i<n;i+=2) {
      const k=this.key(xs[i],zs[i])
      const cell=this.grid.get(k)
      if(cell)cell.push(i)
      else this.grid.set(k,[i])
    }
  }
  private key(x:number,z:number) {return Math.floor(x/24)*4096+Math.floor(z/24)}
  mark(name:string,by=0) {
    const at=this.marks.get(name)
    if(at===undefined)throw Error('no place called '+name)
    return at+by
  }

  /** How high the middle lies: the hill, evened, and everything that was built on it. */
  private profile() {
    const {y,length}=this, n=length+1, raw=Float32Array.from({length:n},(_,i)=>this.land(this.x[i],this.z[i]))
    const evened=(reach:number,from=raw)=>Float32Array.from({length:n},(_,i)=>{
      let sum=0, all=0
      for(let k=-3*reach;k<=3*reach;k+=2) {
        const j=clamp(i+k,0,n-1), w=Math.exp(-.5*(k/reach)**2)
        sum+=w*from[j];all+=w
      }
      return sum/all
    })
    const broad=evened(11)
    for(let i=0;i<n;i++)y[i]=broad[i]+.45
    const add=(from:number,to:number,f:(u:number,s:number)=>number)=>{for(let i=Math.max(0,Math.ceil(from));i<=Math.min(length,to);i++)y[i]+=f((i-from)/(to-from),i)}
    const set=(from:number,to:number,f:(u:number,was:number)=>number)=>{for(let i=Math.max(0,Math.ceil(from));i<=Math.min(length,to);i++)y[i]=f((i-from)/(to-from),y[i])}
    // The tower: a flat deck of pallets, and a plank ramp down to the snow.
    const deck=this.towerFoot, high=y[24]+8.4
    set(0,deck,(u,was)=>{const s=u*deck, edge=this.deckEnd;return s<edge?high:mix(high-.02*(s-edge),was,smooth(s,edge,deck)**.92)})
    // Snow waves before the brink, and a kicker of packed snow over it.
    const pipe=this.mark('pipe')
    add(pipe+4,pipe+52,u=>.62*(1-Math.cos(u*Math.PI*6))/2*Math.sin(Math.PI*u)**.5)
    this.lip(this.mark('brink',-2),1.15,13)
    // Rollers that throw a cart from crest to crest.
    const roll=this.mark('rollers',-30)
    add(roll,roll+66,u=>.95*(1-Math.cos(u*Math.PI*8))/2*Math.min(1,6*u,6*(1-u)))
    // The hay barn: in on the level of the loft, and out at the gate down a slide of hay.
    const barn=this.barn
    const loft=y[Math.round(barn.from)]+.1, gate=y[Math.round(barn.to)]
    set(barn.from-14,barn.from,(u,was)=>mix(was,loft,smooth(u,0,1)))
    set(barn.from,barn.to,u=>{const s=u*(barn.to-barn.from);return s<barn.slide?loft-.012*s:mix(loft-.012*barn.slide,gate,smooth(s,barn.slide,barn.to-barn.from))})
    // Up the back of the turf house and off its gable.
    const turf=this.turf
    add(turf.from,turf.ridge,u=>turf.high*smooth(u,0,1))
    add(turf.ridge,turf.to,u=>u<.12?turf.high+.12*u:turf.high*.0)
    // Three leaps over the hairpins of the road, or two off the side of the heath; and the great one.
    const leap=(from:number,to:number,name:Gap['name'],high:number,long=12)=>{
      this.lip(from,high,long)
      this.gaps.push({from,to,name})
      add(to,to+13,u=>1.5*(1-smooth(u,0,1)))
    }
    if(this.name==='heath')for(const [k,leg] of this.roadLegs.entries())leap(leg-9,leg+10,(['road1','road2','road3'] as const)[k],k===0?.95:.55)
    else {leap(this.mark('lip1'),this.mark('lip1',34),'leap1',1.5);leap(this.mark('lip1',100),this.mark('lip1',134),'leap2',1.2)}
    const last=this.mark('lip4',2)
    this.lip(last,3.4,26)
    this.gaps.push({from:last,to:this.mark('valley',6),name:'river'})
    // A long soft landing in the grass of the valley.
    const down=this.mark('valley',6)
    add(down,down+40,u=>1.1*(1-smooth(u,0,1)))
    // The way of the warm wind over the slope, the road and the river: never low, and gentle at both ends.
    const g=this.flight, from=Math.floor(g.from), to=Math.ceil(g.to), m=to-from+1, a=y[from], b=y[to]
    const over=Array.from({length:m},(_,i)=>{const u=i/(m-1);return Math.max(mix(a,b,u)+11*Math.sin(Math.PI*u),raw[from+i]+8*Math.min(1,u*6,(1-u)*6))})
    this.air=Float32Array.from(over,(_,i)=>{let sum=0,all=0;for(let k=-18;k<=18;k++){const j=clamp(i+k,0,m-1),w=19-Math.abs(k);sum+=w*over[j];all+=w}return sum/all})
    this.airFrom=from
    // The brook that comes down to the river, on the wild way.
    if(this.name==='wild')leap(this.mark('brook'),this.mark('brook',30),'brook',.9,14)
    // Two hay waves before the finish.
    add(this.mark('finish',-122),this.mark('finish',-74),u=>.7*(1-Math.cos(u*Math.PI*4))/2)
  }
  /** Packed up to a lip that throws. */
  private lip(at:number,high:number,long:number) {
    for(let i=Math.max(0,Math.ceil(at-long));i<=at;i++) {const u=(i-at+long)/long;this.y[i]+=high*u*u*(1.6-.6*u)}
  }
  /** The workshop stands on the first metres of the tower, then the planks where the carts line up, then the ramp. */
  readonly towerFoot=66
  readonly deckEnd=29
  readonly shedEnd=13
  get barn() {const from=this.mark('barn',-6);return {from,to:from+36,slide:22}}
  get turf() {const from=this.mark('turf',2);return {from,ridge:from+17,to:from+18.5,high:2.9}}
  /** The great leap over the river. */
  get flight() {return this.gaps.find(g=>g.name==='river')!}
  /** Where the run crosses the three legs of the road. */
  get roadLegs() {
    if(!this.legs) {
      const wanted=[2133,2044.5,1975]
      this.legs=wanted.map(z=>{let best=0,far=Infinity;const a=this.mark('lip1',-60),b=this.mark('shelf',40);for(let i=Math.floor(a);i<b;i++){const d=Math.abs(this.z[i]-z);if(d<far){far=d;best=i}}return best})
    }
    return this.legs
  }
  private legs?:number[]

  /** How wide it is, how high its banks stand and what it is made of. */
  private shape() {
    const m=(name:string,by=0)=>this.mark(name,by), {barn,turf}=this
    const list:(Stretch&{at:number})[]=([
      {from:0,cover:'planks',bank:'planks',half:6.4,wall:0,run:.6},
      {from:this.deckEnd,cover:'planks',bank:'planks',half:5,wall:0,run:.6},
      {from:this.towerFoot-6,cover:'snow',bank:'snow',half:5.2,wall:1.5,run:4.6},
      {from:m('brink',-20),cover:'snow',bank:'snow',half:6.2,wall:1.2,run:4.5},
      ...(this.name==='heath'?[
        {from:m('brink',26),cover:'scree',bank:'scree',half:5.4,wall:2.3,run:5},
        {from:m('runout',-10),cover:'gravel',bank:'turf',half:5.2,wall:1.5,run:4.4},
      ] as const:[
        // The Wall, and the gully under it: a trough one can ride up the sides of.
        {from:m('brink',22),cover:'scree',bank:'scree',half:4.6,wall:3.4,run:5.8},
        {from:m('runout',-24),cover:'gravel',bank:'turf',half:3.4,wall:4.2,run:6},
      ] as const),
      {from:m('rollers',46),cover:'mud',bank:'turf',half:5.2,wall:1.2,run:4},
      {from:barn.from-7,cover:'planks',bank:'planks',half:4.3,wall:0,run:.5},
      {from:barn.from+barn.slide-1,cover:'hay',bank:'hay',half:4.3,wall:0,run:.5},
      {from:barn.to+3,cover:'gravel',bank:'turf',half:5.2,wall:1.3,run:4.2},
      {from:turf.from-8,cover:'turf',bank:'turf',half:5.4,wall:.3,run:3.4},
      {from:turf.to+3,cover:'turf',bank:'turf',half:6,wall:1.2,run:4.4},
      {from:m('wash',30),cover:'gravel',bank:'turf',half:5.4,wall:1.4,run:4.2},
      ...(this.name==='heath'?[
        {from:m('shelf',8),cover:'gravel',bank:'turf',half:5.6,wall:1.5,run:4.6},
        {from:m('turnin',-6),cover:'gravel',bank:'turf',half:5.8,wall:1.6,run:4.4},
        {from:m('valley',-6),cover:'stubble',bank:'stubble',half:8.5,wall:.7,run:5},
      ] as const:[
        {from:m('lip1',30),cover:'gravel',bank:'turf',half:5.8,wall:1.9,run:4.6},
        {from:m('valley',-6),cover:'turf',bank:'turf',half:7,wall:.9,run:5},
        {from:m('brook',34),cover:'stubble',bank:'stubble',half:8.5,wall:.7,run:5},
      ] as const),
    ] as Stretch[]).map(v=>({...v,at:v.from as number}))
    const n=this.length+1
    for(let i=0;i<n;i++) {
      let k=0
      while(k+1<list.length&&list[k+1].at<=i)k++
      const a=list[k], b=list[Math.max(0,k-1)], w=smooth(i,a.at-.01,a.at+7)
      this.floor[i]=covers.indexOf(a.cover);this.bank[i]=covers.indexOf(a.bank)
      this.half[i]=mix(b.half,a.half,w);this.run[i]=mix(b.run,a.run,w)
      const wall=mix(b.wall,a.wall,w)
      // A bend throws its outer bank up, like the wall of a bobsleigh run.
      const turn=this.bend[i]*(a.wall>.5?1:0)
      this.wallL[i]=wall*(1+clamp(turn*62,-.35,1.5));this.wallR[i]=wall*(1+clamp(-turn*62,-.35,1.5))
    }
    for(const wall of [this.wallL,this.wallR]) {
      const was=Float32Array.from(wall)
      for(let i=0;i<n;i++) {let sum=0;for(let k=-6;k<=6;k++)sum+=was[clamp(i+k,0,n-1)];wall[i]=sum/13}
    }
  }

  private read(list:Float32Array,s:number) {
    const u=clamp(s,0,this.length), i=Math.min(this.length-1,Math.floor(u))
    return list[i]+(list[i+1]-list[i])*(u-i)
  }
  width(s:number) {return this.read(this.half,s)}
  edge(s:number) {return this.read(this.half,s)+this.read(this.run,s)}
  bendAt(s:number) {return this.read(this.bend,s)}
  middle(s:number) {return this.read(this.y,s)}
  floorAt(s:number):Cover {return covers[this.floor[clamp(Math.round(s),0,this.length)]]}
  gapAt(s:number) {return this.gaps.find(g=>s>g.from&&s<g.to)}
  /** The way ahead at s, level. */
  way(s:number,out={x:0,z:0}) {
    const x=this.read(this.tx,s), z=this.read(this.tz,s), l=Math.hypot(x,z)||1
    out.x=x/l;out.z=z/l
    return out
  }
  spot(s:number,d:number,out:Place={x:0,y:0,z:0}) {
    const u=clamp(s,0,this.length), over=s-u, tx=this.read(this.tx,u), tz=this.read(this.tz,u)
    out.x=this.read(this.x,u)-tz*d+tx*over
    out.z=this.read(this.z,u)+tx*d+tz*over
    out.y=this.height(s,d)
    return out
  }
  /** The bank beside the middle, as height over it. */
  rise(s:number,d:number) {
    const over=Math.abs(d)-this.read(this.half,s)
    if(over<=0)return 0
    const run=this.read(this.run,s), t=Math.min(1,over/run)
    return this.read(d<0?this.wallL:this.wallR,s)*t*t*(1.35-.35*t)
  }
  /** The ground a wheel stands on. In a gap that is the open hill or the road. */
  height(s:number,d:number) {
    const gap=this.gapAt(s)
    if(gap) {
      const u=clamp(s,0,this.length), tx=this.read(this.tx,u), tz=this.read(this.tz,u)
      return this.land(this.read(this.x,u)-tz*d,this.read(this.z,u)+tx*d)
    }
    return this.middle(s)+this.rise(s,d)
  }
  /** Bends sharp enough for the anchor: the middle of each, and which way it turns, -1 left or 1 right. */
  hairpins():{at:number,side:-1|1}[] {
    const turn=(s:number)=>{let a=0;for(let k=-20;k<=20;k++)a+=this.bendAt(s+k);return a}, found:{at:number,side:-1|1,hard:number}[]=[]
    for(let s=this.mark('top',70);s<this.length-60;s++) {
      const t=turn(s), hard=Math.abs(t)
      if(hard<.6||hard<Math.abs(turn(s-1))||hard<Math.abs(turn(s+1))||this.gaps.some(g=>s>g.from-30&&s<g.to+20))continue
      const last=found.at(-1), one={at:s,side:t>0?1 as const:-1 as const,hard}
      if(last&&s-last.at<48) {if(hard>last.hard)found[found.length-1]=one}
      else found.push(one)
    }
    return found
  }
  /** How high the warm wind carries a cart over the river. */
  glide(s:number) {return this.air[clamp(Math.round(s)-this.airFrom,0,this.air.length-1)]}
  /** How steep it is along the run, + downhill. */
  fall(s:number,over=1.5) {return (this.middle(s-over)-this.middle(s+over))/(2*over)}

  /** The nearest place of the run to a place in the valley, or undefined beyond reach. */
  near(x:number,z:number,reach=44) {
    let best=reach*reach, at=-1
    const a=Math.floor((x-reach)/24), b=Math.floor((x+reach)/24), c=Math.floor((z-reach)/24), e=Math.floor((z+reach)/24)
    for(let i=a;i<=b;i++)for(let j=c;j<=e;j++)for(const k of this.grid.get(i*4096+j)??[]) {
      const d=(this.x[k]-x)**2+(this.z[k]-z)**2
      if(d<best) {best=d;at=k}
    }
    if(at<0)return undefined
    const dx=x-this.x[at], dz=z-this.z[at], along=dx*this.tx[at]+dz*this.tz[at]
    return {s:at+along,d:-dx*this.tz[at]+dz*this.tx[at]}
  }
}
