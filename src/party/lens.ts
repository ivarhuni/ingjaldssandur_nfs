import * as T from 'three'
import type { View } from '../cutscene-camera'
import { great, tick, type Play, type Trick } from './play'

// Where the lens stands while they fly. It is part of the joke: at the first
// throw it lies in the blanket itself, with the neighbours' faces round the
// edge of the picture and the two of them over it, at the second it goes up
// with them, at the third it is an arm's length from their open mouths and
// goes round them, under them or over them, another way every time, with the
// whole valley behind and below. It falls beside them, is at the heap before
// them, and stands still there. Everything in the party's own frame.

const {lerp,smoothstep}=T.MathUtils, clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
type P=readonly [number,number,number]
/** eye and aim from the anchor. follow: 0 the anchor stands over the blanket, 1 it is their heads. lag: seconds it takes to get there. cut: another place at once, when this name changes. */
interface Wish {eye:P,aim:P,fov:number,follow:number,lag:number,cut?:'in'}
interface Plan {readonly wish:Wish,readonly phase:Play['phase']}
/** Metres more that a trick needs between them and the lens. */
const room:Partial<Record<Trick,number>>={sault:.80,star:.62,spin:.60,ring:.95,cap:.22,knees:.35,run:.24,chair:.18,swim:.08,super:.08}

/** Seconds the lens has lain in the blanket under them both, below 0 when it does not: only the first throw, and only when nobody else lies there. */
export function under({phase,men:[a,b]}:Play) {
  if(phase!=='throws'||a.state!=='air'||b.state!=='air'||a.thrown!==1||b.thrown!==1)return -1
  const t=Math.min(a.t,b.t)
  return t>.20&&Math.max(a.t/a.secs,b.t/b.secs)<.86?t-.20:-1
}
/** 0 to 1: how far everything up there has been turned round, so that the best of the valley lies behind them. It is turned back before the ground is near. */
export function swung({phase,men}:Play) {
  const [a]=men
  if(phase==='great')return a.state==='air'?smoothstep(a.t,.7,3.9):a.state==='hang'?smoothstep(great.up+a.t,.7,3.9):0
  return phase==='fall'?1-smoothstep(fallen(men),.5,2.75):0
}
/** Seconds of the fall behind them. One is in the heap before the other, and counts from there again: then it is over. */
export const fallen=(men:Play['men'])=>men.every(m=>m.state==='down')?men[0].t:great.down

/** The ways of the third throw: seconds at the top, how far round to the lens's own side, how high over their faces (radians), and how far away. */
type Way=readonly (readonly [t:number,round:number,high:number,far:number])[]
export const ways:readonly Way[]=[
  // Level with them, from one side to the other.
  [[0,.42,.02,1.16],[2.4,.05,.20,1.16],[5,-.40,.34,1.34]],
  // From under their boots, past their noses, and over them: there lies the whole valley.
  [[0,-.55,-.62,1.55],[1.0,-.40,-.42,1.42],[2.2,-.05,.30,1.32],[3.4,.30,.92,1.70],[5,.46,1.0,1.85]],
  // From above first, then down to their faces, and a look up at them against the sky.
  [[0,.50,.62,1.60],[1.6,.36,1.0,1.80],[3.0,.02,.50,1.42],[4.1,-.26,-.10,1.22],[5,-.42,-.30,1.32]],
]
/** By night the ground below is one dark field, in winter one white one, and everything that shines stands over the mountains: the lens stays about level with them, or under them. */
const level=.12
/** Between the keys of a way, without a corner. */
function along(way:Way,t:number,night=false) {
  let i=0
  while(i<way.length-2&&t>way[i+1][0])i++
  const a=way[Math.max(0,i-1)], b=way[i], c=way[i+1], d=way[Math.min(way.length-1,i+2)], long=c[0]-b[0], u=clamp((t-b[0])/long)
  const one=(k:1|2|3)=>{
    const m0=i?(c[k]-a[k])/(c[0]-a[0]):0, m1=i<way.length-2?(d[k]-b[k])/(d[0]-b[0]):0, u2=u*u, u3=u2*u
    return (2*u3-3*u2+1)*b[k]+(u3-2*u2+u)*long*m0+(3*u2-2*u3)*c[k]+(u3-u2)*long*m1
  }
  const high=one(2)
  return {round:one(1),high:night&&high>0?level*Math.tanh(high/level):high,far:one(3)}
}
/** How high over their faces the lens is up there, radians: they look up at it, or down. */
export function above(way:number,{phase,men:[a]}:Play,night=false) {
  if(phase!=='great'||a.state!=='air'&&a.state!=='hang')return 0
  return along(ways[way],a.state==='hang'?a.t:0,night).high*(a.state==='hang'?1:smoothstep(a.t/great.up,.4,.95))
}

export class Lens {
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Vector3()
  private fov=48
  private follow=0
  private fresh=true
  private far=0
  private was?:'in'
  /** Between their faces, as they hang there, over the ground of the party. */
  readonly heads=new T.Vector3(0,1.6,0)
  /** At once to where it wants to be. */
  snap() {this.fresh=true;this.plans.length=0;this.held=undefined}
  private readonly faces=new T.Vector3(0,1.6,0)
  /** Metres that one of them is higher than the other: the lens goes back until both are in the picture. */
  apart=0
  private wide=0
  /** The heap, and whether one looks down into it. */
  readonly heap=new T.Vector3(4.6,0,0)
  flat=false
  /** A broad heap as high as a man: the lens stands higher and with a longer glass, or it sees more of the heap than of the two in it. */
  broad=false
  /** Radians to the right on the third throw (Flavour.aside). */
  aside=0
  /** Metres of cloth over their fists on the way down. */
  over=0
  /** Somebody large stands behind them on the page: metres that the lens goes back for him. */
  back=0
  /** So much less there is from side to side than on a wide screen, 0 none: for the page it goes back until both of them are in the picture all the same. */
  tight=0
  /** The page: they stand on the right of the picture, the photograph has the left. */
  page=0
  /** way: which of the ways of the third throw. night: only the sky is lit, or everything below is snow. */
  constructor(readonly side:1|-1,readonly way=0,readonly night=false) {}

  private wish(play:Play,dt:number):Wish {
    const {side:s,heap,over}=this, [a,b]=play.men, thrown=Math.max(a.thrown,b.thrown), high=a.state==='air'!==(b.state==='air'), lead=high?a.state==='air'?a:b:a.thrown>=b.thrown?a:b, h=Math.sign(heap.x)||1
    if(play.phase==='come')return play.time<1.6?{eye:[s*.35,1.75,-7.6],aim:[s*.75,1.25,0],fov:44,follow:0,lag:.4}:{eye:[s*.7,1.80,-5.4],aim:[s*.1,1.10,0],fov:50,follow:0,lag:.34}
    // On a see-saw it is with whoever flies.
    if(play.phase==='throws'||play.phase==='great'&&lead.state==='heave') {
      if(lead.state==='in')return {eye:[s*.95,1.85,-4.5],aim:[0,.95,.05],fov:52,follow:0,lag:.26}
      if(lead.state==='heave')return thrown<1?{eye:[s*1.1,.66,-3.9],aim:[0,1.45,0],fov:62,follow:0,lag:.16}:{eye:[s*.95,1.05,-4.3],aim:[0,1.30,0],fov:58,follow:0,lag:.16}
      if(lead.thrown===1) {
        const t=under(play), v=lead.t/lead.secs
        // It has fallen into the wool where they lay, and looks up after them.
        if(t>=0)return {eye:[0,lerp(1.42,.46,smoothstep(t,0,.42)),-.12],aim:[0,7,lerp(.7,.32,smoothstep(t,.1,.6))],fov:lerp(88,76,smoothstep(v,.2,.5)),follow:0,lag:.05,cut:'in'}
        if(!high&&v>.5)return {eye:[s*.95,1.35,-4.4],aim:[0,1.15,.05],fov:54,follow:0,lag:.2}
        return {eye:[s*1.05,.50,-3.05],aim:[0,lerp(1.4,lead.y+1.0,.88),0],fov:lerp(62,47,smoothstep(lead.y,1.2,3.4)),follow:0,lag:.12}
      }
      const u=lead.t/lead.secs, up=smoothstep(u,.02,.34)*(1-smoothstep(u,.72,.95))
      // Beside them, and out over the roofs that slide away below.
      return {eye:[s*lerp(1.2,1.05,up),lerp(-1.1,this.night?-1.1:.30,up),lerp(-3.6,-2.25,up)-this.wide*.8],aim:[0,lerp(.1,-.38,up),.45*up],fov:lerp(58,64,up),follow:1,lag:.12}
    }
    if(play.phase==='great') {
      const rise=lead.state==='air'?clamp(lead.t/great.up):1, on=smoothstep(rise,.34,.95), t=lead.state==='hang'?lead.t:0
      const need=Math.max(...play.men.map(m=>m.trick?(room[m.trick.kind]??.3)*smoothstep(m.trick.t,-.1,.25)*(1-smoothstep(m.trick.t/m.trick.secs,.72,1)):0))
      this.far+=(need-this.far)*(1-Math.exp(-dt/(need>this.far?.10:.26)))
      const {round,high,far}=along(ways[this.way],t,this.night), side=this.aside*on*(1-smoothstep(t,3,4.6)), a=s*lerp(.34,round,on)-side, up=lerp(-.52,high,on), d=lerp(3.2,far,on)+this.far+this.wide*.8
      return {eye:[Math.sin(a)*Math.cos(up)*d,Math.sin(up)*d-.03,-Math.cos(a)*Math.cos(up)*d],aim:[-Math.cos(a)*side*d*.75,lerp(-.1,-.13-.05*this.far-.42*Math.max(0,high),on)-side*d*.25,-Math.sin(a)*side*d*.75],fov:lerp(62,66,on),follow:1,lag:.18}
    }
    if(play.phase==='fall') {
      const t=fallen(play.men), dive=smoothstep(t,2.80,3.40), open=over?smoothstep(t,.30,.80):0, tall=.95+over
      // Beside their faces, the wool over them, the valley that comes nearer below. Under a canopy it goes back until all of it is in the picture, from the boots to the top.
      const beside:Wish={eye:[s*lerp(lerp(.5,1.35,smoothstep(t,.2,1.4)),1.5,open),lerp(.10,.15,open),-lerp(lerp(1.7,2.5,smoothstep(t,.1,1)),1.35+tall*1.45,open)-this.wide*.7],aim:[0,lerp(-.42,tall*.5-.40,open),.3*(1-open)],fov:lerp(66,62,open),follow:1,lag:over?.12:.24}
      if(dive<=0)return beside
      // Down past them, to where it will happen.
      return {...this.stand(h),follow:1-dive,lag:.10}
    }
    if(play.phase==='still') {
      // Nobody moves. Only the lens comes a little nearer, to see whether they are still in there.
      const u=smoothstep(play.at,.10,1), {eye,aim}=this.stand(h)
      if(this.flat)return {eye:[lerp(eye[0],heap.x+h*.3,u),lerp(eye[1],heap.y+3.5,u),lerp(eye[2],-3.3,u)],aim:[lerp(aim[0],heap.x,u),lerp(aim[1],heap.y+.1,u),.05*u],fov:lerp(56,50,u),follow:0,lag:.20}
      return {eye:[lerp(eye[0],heap.x+h*.2,u*.6),eye[1]+.2*u,lerp(eye[2],-5.2,u)],aim:[lerp(aim[0],heap.x,u*.75),lerp(aim[1],1.25,u),0],fov:50,follow:0,lag:.28}
    }
    if(play.phase==='up'||play.phase==='page') {
      // Whoever stands on a flat one is seen whole, so it comes nearer to his face.
      return {...this.rest(h,this.page,play.phase==='up'?play.at:9),lag:play.phase==='up'&&play.at<.5?(this.broad?.5:.8):this.broad?.35:.5}
    }
    return this.stand(h) as Wish
  }
  /** Before the two in their heap. p: 1 the photograph hangs there as well. at: seconds since they rose. */
  rest(h:number,p:number,at:number):Omit<Wish,'lag'> {
    const {heap}=this, near=this.flat?-1.15:0, back=this.back*smoothstep(at,.6,2.6)
    if(this.broad)return {eye:[heap.x+h*lerp(.6,.3,p),2.62,-lerp(4.3,4.7,p)-back],aim:[heap.x+lerp(-.05*h,.92,p),lerp(1.62,1.50,p),0],fov:34,follow:0}
    // From the free side of the heap, so far round that they and whoever was caught instead are in one picture and nobody's back is before either.
    const far=1+this.tight*p, x=heap.x+lerp(-.95*h,1.25-this.tight+.35*back,p)
    return {eye:[x+(heap.x+h*lerp(this.flat?1.6:2.0,.35,p)-x)*far,1.70+near*.16,(-lerp(4.2,4.9,p)-near-back)*far],aim:[x,lerp(1.10,1.02,p)+.40*back,0],fov:lerp(50,46,p),follow:0}
  }
  /** The place before the heap: the blanket that comes too late is in the picture as well. */
  private stand(h:number) {
    const {heap,flat}=this
    return {eye:[heap.x*.55,flat?2.9:1.05,-6.7] as P,aim:[heap.x*.54,flat?1.25:1.80,0] as P,fov:56,follow:0,lag:.2}
  }
  /** Where it wants to be after this step of the throw. Asked for with every step, so that with few pictures a second it goes the same way as with many. */
  plan(play:Play) {this.plans.push({wish:this.wish(play,tick),phase:play.phase})}
  private readonly plans:Plan[]=[]
  /** The last one: more pictures a second than steps have some without a step of their own. */
  private held?:Plan
  /** Once a picture. */
  frame(dt:number,play:Play,out:View) {
    const {heads,last,plans}=this
    to.copy(heads)
    if(this.fresh) {last.copy(to);plans.length=0;this.held=undefined}
    if(!plans.length)plans.push(this.held??{wish:this.wish(play,dt),phase:play.phase})
    const n=plans.length
    for(let i=0;i<n;i++) {heads.lerpVectors(last,to,(i+1)/n);this.step(dt/n,plans[i],out)}
    this.held=plans[n-1]
    plans.length=0
    heads.copy(to)
    last.copy(to)
    return out
  }
  private readonly last=new T.Vector3()
  private step(dt:number,{wish:w,phase}:Plan,out:View) {
    // On a throw and on a landing the eye forgives another place.
    if(w.cut!==this.was) {this.was=w.cut;this.fresh=true}
    const k=this.fresh?1:1-Math.exp(-dt/w.lag)
    // Faces are followed softly: a head that turns over does not take the lens with it.
    this.faces.y=this.heads.y
    this.wide+=(Math.max(0,this.apart-.6)-this.wide)*(this.fresh?1:1-Math.exp(-dt*9))
    this.faces.x+=(this.heads.x-this.faces.x)*(this.fresh?1:1-Math.exp(-dt*9))
    this.faces.z+=(this.heads.z-this.faces.z)*(this.fresh?1:1-Math.exp(-dt*7))
    // What flies away leaves the lens behind for a blink, no longer. On the way down it goes ahead by itself.
    this.follow+=(w.follow-this.follow)*(this.fresh||phase==='fall'?1:w.follow?1-Math.exp(-dt/(phase==='great'?.035:.06)):k)
    this.fresh=false
    this.eye.lerp(a.set(...w.eye),k)
    this.aim.lerp(a.set(...w.aim),k)
    this.fov+=(w.fov-this.fov)*k
    const {faces,follow}=this, x=faces.x*follow, y=faces.y*follow, z=faces.z*follow
    out.eye.set(x,y,z).add(this.eye)
    out.aim.set(x,y,z).add(this.aim)
    out.fov=this.fov
  }
}
const a=new T.Vector3(), to=new T.Vector3()
