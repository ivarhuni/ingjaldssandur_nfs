import * as T from 'three'
import type { P } from './cast-kit'
import { sides, signOf, type Side } from './cast-body'
import type { Habit } from './cast-people'
import { neutral, type Arm, type CastFigure, type Foot, type Pose, type Seat } from './cast-figure'

// Acting as data. Blocking says where somebody stands, turns and walks. Acts
// say what they do there. Both are pure functions of scene time: ask for any
// second in any order and the same pose comes back.
const {smoothstep,clamp,lerp}=T.MathUtils
const ease=(t:number)=>smoothstep(t,0,1)
const turnBy=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

// ---------- blocking ----------
export interface Mark {x:number, z:number, yaw:number}
export type Move=
  /** Walk to a place. The feet are planted step by step, so they never slide. face is a last turn on arrival. */
  |{t:number, to:readonly [x:number,z:number], speed?:number, face?:number}
  /** Turn on the spot, one foot after the other. */
  |{t:number, face:number, dur?:number}
export interface Placement extends Mark {feet:[Foot,Foot], /** 0 standing, 1 in full stride. */ pace:number, stride:number}

interface Swing {foot:0|1, from:number, to:number, a:Foot, b:Foot}
interface Segment {t0:number, t1:number, at:(u:number)=>Mark, u:(t:number)=>number, swings:Swing[], lift:number, walking:boolean, length:number}

const stand=(m:Mark,wide:number):[Foot,Foot]=>[1,-1].map(s=>({x:m.x+s*wide*Math.cos(m.yaw),z:m.z-s*wide*Math.sin(m.yaw),yaw:m.yaw+s*.14,lift:0,pitch:0})) as [Foot,Foot]
const still=(f:Foot):Foot=>({...f})

/** Plans where somebody is at every second. stance and height come from the figure. */
export function blocking(start:Mark,moves:readonly Move[],figure:{stance:number,hip:number}) {
  const wide=figure.stance*1.02, segments:Segment[]=[]
  let mark={...start}, feet=stand(start,wide), clear=-Infinity
  const turn=(t:number,face:number,dur:number)=>{
    const t0=Math.max(t,clear), from=mark, by=turnBy(from.yaw,face)
    if(Math.abs(by)<.02)return
    // A half turn takes four steps, a glance over the shoulder only two.
    const n=Math.max(2,Math.ceil(Math.abs(by)/.8)), swings:Swing[]=[], lead:0|1=by>0?0:1
    let now=feet
    for(let i=0;i<n;i++) {
      const id=(i%2?1-lead:lead) as 0|1, yaw=from.yaw+by*Math.min(1,(i+1)/(n-1||1)), next=stand({...from,yaw},wide)[id]
      swings.push({foot:id,from:i/n,to:(i+1)/n,a:now[id],b:next})
      now=now.map((f,k)=>k===id?next:f) as [Foot,Foot]
    }
    feet=stand({...from,yaw:from.yaw+by},wide)
    segments.push({t0,t1:t0+dur,u:t=>clamp((t-t0)/dur,0,1),at:u=>({...from,yaw:from.yaw+by*ease(u)}),swings,lift:.05,walking:false,length:0})
    mark={...from,yaw:from.yaw+by}
    clear=t0+dur
  }
  for(const move of moves) {
    if(!('to' in move)) {turn(move.t,move.face,move.dur??.35+.28*Math.abs(turnBy(mark.yaw,move.face)));continue}
    const t0=Math.max(move.t,clear), from=mark, [x,z]=move.to, length=Math.hypot(x-from.x,z-from.z)
    if(length<.05) {if(move.face!==undefined)turn(t0,move.face,.7);continue}
    const speed=move.speed??1.25, heading=Math.atan2(x-from.x,z-from.z), by=turnBy(from.yaw,heading)
    const ramp=Math.min(.45,length/speed), total=length/speed+ramp
    // Constant speed between two even ramps.
    const travelled=(t:number)=>{
      const s=clamp(t-t0,0,total), up=Math.min(s,ramp), down=Math.max(0,s-(total-ramp))
      return speed*(up*up/(2*ramp)+Math.max(0,Math.min(s,total-ramp)-ramp)+(down?down-down*down/(2*ramp):0))
    }
    const step=figure.hip*.68, n=Math.max(1,Math.round(length/step)), s=length/n
    const at=(u:number):Mark=>({x:lerp(from.x,x,u),z:lerp(from.z,z,u),yaw:from.yaw+by*ease(Math.min(1,u*length/Math.min(length,.5)))})
    const planted=(along:number,id:0|1)=>{const m=at(1);return stand({x:m.x-(length-along)*Math.sin(heading),z:m.z-(length-along)*Math.cos(heading),yaw:heading},wide)[id]}
    const swings:Swing[]=[]
    let now=feet
    const push=(id:0|1,d0:number,d1:number,along:number)=>{
      const b=planted(along,id)
      swings.push({foot:id,from:d0/length,to:d1/length,a:now[id],b})
      now=now.map((f,k)=>k===id?b:f) as [Foot,Foot]
    }
    // The first foot leaves as the body starts to move. Each later one swings
    // while the body passes over the other, and the last two close up.
    const lead:0|1=by<0?1:0, other=(i:number)=>(i%2?1-lead:lead) as 0|1
    if(n===1) {push(lead,0,.5*s,length);push(other(1),.5*s,s,length)}
    else {
      push(lead,0,.3*s,.5*s)
      for(let i=1;i<n;i++)push(other(i),(i-.7)*s,(i+.1)*s,(i+.5)*s)
      push(other(n),(n-.9)*s,(n-.28)*s,length)
      push(other(n+1),(n-.28)*s,n*s,length)
    }
    feet=stand({x,z,yaw:heading},wide)
    segments.push({t0,t1:t0+total,u:t=>travelled(t)/length,at,swings,lift:.085,walking:true,length})
    mark={x,z,yaw:heading}
    clear=t0+total
    if(move.face!==undefined)turn(clear,move.face,.35+.28*Math.abs(turnBy(heading,move.face)))
  }
  const first={mark:{...start},feet:stand(start,wide)}
  const at=(t:number):Placement=>{
    let placed:Mark=first.mark, down=first.feet.map(still) as [Foot,Foot], pace=0, stride=0
    for(const seg of segments) {
      if(t<seg.t0)break
      const u=seg.u(t)
      placed=seg.at(u)
      for(const w of seg.swings) {
        if(u<w.from)break
        const k=clamp((u-w.from)/(w.to-w.from||1),0,1), e=ease(k), air=Math.sin(Math.PI*k)
        down[w.foot]={x:lerp(w.a.x,w.b.x,e),z:lerp(w.a.z,w.b.z,e),yaw:w.a.yaw+turnBy(w.a.yaw,w.b.yaw)*e,
          lift:seg.lift*air,pitch:seg.walking?.62*air*(1-1.7*k):.2*air}
      }
      if(seg.walking&&t<seg.t1) {
        pace=Math.min(1,(t-seg.t0)/.35,(seg.t1-t)/.35)
        stride=u*seg.length/(2*seg.length/Math.max(1,Math.round(seg.length/(figure.hip*.68))))+(seg.swings[0].foot?.5:0)
      }
    }
    return {...placed,feet:down,pace,stride}
  }
  return {at,end:clear===-Infinity?0:clear,mark}
}
export type Blocking=ReturnType<typeof blocking>

// ---------- acts ----------
export const castGestures=[
  // With the head and eyes only.
  'look','nod','shake','talk','smile','gasp','laugh','worry',
  // With the hands.
  'point','raise','wave','beckon','thumb','shrug','cheer','clap','hips','folded','chalk','polish','pull','carry','strum','drum','catch','hold',
  // What the people without a voice say: me, what time is it, sideways like this, hello from the wheel.
  'me','watch','slide','palm','slap','tip','shades','visor',
  // Something in the hand: a microphone or a handset at the mouth, a mug, a flag, a file on the bench.
  'speak','toast','flag','file','push','blow','wipe',
  // Under a sheet.
  'hood','armsOut','tiptoe',
  // With the whole body.
  'lean','crouchBehind','hop',
] as const
export type Gesture=typeof castGestures[number]
export interface Act {
  do:Gesture
  /** Scene seconds. Without dur the act holds. */
  t:number
  dur?:number
  arm?:Side|'both'
  /** Somebody or something in the parent's space: eyes lead, then the head, then the hand. */
  toward?:P
  /** 0 to 1. */
  amount?:number
  /** For hold: where each hand is laid. */
  at?:Partial<Record<Side,P>>
}

type ArmShape=Partial<Pick<Arm,'curl'|'index'|'thumb'|'wrist'>>&{hand:P,elbow?:P}
const shape=(hand:P,elbow:P=[.35,-.6,-.7],rest:Omit<ArmShape,'hand'|'elbow'>={}):ArmShape=>({hand,elbow,...rest})

// Hands in arm lengths from their own shoulder: out, up, forward.
const habits:Record<Habit,(side:Side,breath:number)=>ArmShape>={
  easy:()=>shape([.17,-.96,.07],[.25,-.1,-1],{curl:.35,index:.3}),
  hips:()=>shape([.02,-.6,.13],[1,-.1,-.45],{curl:.75,index:.7,wrist:[.5,-.5,.35]}),
  folded:side=>shape([side==='L'?-.5:-.42,side==='L'?-.44:-.38,side==='L'?.48:.42],[.5,-.85,.25],{curl:.35,index:.3,wrist:[.35,0,0]}),
  clasped:side=>shape([side==='L'?-.35:-.31,side==='L'?-.71:-.69,side==='L'?.44:.4],[.8,-.4,-.4],{curl:.55,index:.5,wrist:[.3,-.3,0]}),
  pocket:side=>side==='L'?shape([.09,-.72,.13],[.65,-.1,-.8],{curl:.9,index:.9}):shape([.18,-.95,.1],[.25,-.1,-1],{curl:.4,index:.35}),
  braces:()=>shape([-.13,-.35,.27],[1,-.5,-.35],{curl:.95,index:.9,wrist:[.35,-.2,.2]}),
}

export interface Stage {
  /** Where they stand and walk. Left out, they stay at the origin. */
  blocking?:Blocking
  seat?:Seat
  /** Loudness of the voice playing now, 0 to 1, when the caller has one. A talk act makes its own otherwise. */
  voice?:number
}

/** One figure's performance at second t. */
export function perform(figure:CastFigure,acts:readonly Act[],t:number,stage:Stage={}):Pose {
  const pose=neutral(), {look}=figure, seed=figure.name.length*1.7+look.beat
  const place=stage.blocking?.at(t)
  if(place)Object.assign(pose,{x:place.x,z:place.z,yaw:place.yaw,feet:place.feet})
  else figure.plant(pose)
  if(stage.seat)pose.seat=stage.seat
  const pace=place?.pace??0

  // Nobody stands like a post: breath, a slow change of weight, a blink.
  const breath=Math.sin(t*look.beat/60*2*Math.PI+seed), weight=Math.sin(t*.43+seed)
  pose.shift=(1-pace)*(stage.seat?0:.016*weight)
  pose.tilt=-.02*weight*(1-pace)
  pose.lean=.012*breath+(stage.seat?.02:0)
  pose.shrug=.14*breath
  pose.look.yaw=.05*Math.sin(t*.31+seed)
  pose.look.pitch=.02*Math.sin(t*.53+seed*2)
  pose.sway=.05*Math.sin(t*1.1+seed)
  // Glasses that slide: seven seconds down the nose, and a toss of the head throws them up again.
  if(look.slips) {
    const u=(t+seed*2)%8, toss=Math.sin(Math.PI*Math.min(1,u/.5))
    pose.slide=u<.3?1-smoothstep(u,.05,.3):smoothstep(u,.8,7.6)
    pose.look.pitch-=.16*toss
    pose.brow.rise+=.9*toss
  }
  const cycle=2.7+look.beat%5*.31, since=(t+seed)%cycle
  pose.blink=since<.17?Math.sin(Math.PI*since/.17):0

  const habit=sides.map(side=>habits[stage.seat?'easy':look.habit](side,breath))
  const base=sides.map((side,i):ArmShape=>{
    if(!pace)return stage.seat?shape([-.03,-.75,.5],[.7,-.2,-.7],{curl:.35,index:.3,wrist:[.2,1.1,0]}):habit[i]
    // Arms swing against the legs: the left hand comes forward with the right foot.
    const swing=Math.sin(2*Math.PI*(place!.stride+.25))*signOf(side), free=shape([.15,-.93,.06+.4*swing],[.25,-.1,-1],{curl:.45,index:.4})
    return mix(habit[i],free,pace)
  })
  if(pace) {
    const turn=Math.sin(2*Math.PI*(place!.stride+.25))
    pose.twist+=-.11*turn*pace
    pose.lean+=.05*pace
    pose.sway+=.16*turn*pace
    pose.look.yaw+=.05*turn*pace
  }

  const hands:Record<Side,{shape:ArmShape,w:number,laid?:boolean,idle?:boolean}[]>={L:[],R:[]}
  let voice=0, grin=0, talking=0
  for(const act of acts) {
    const u=t-act.t, dur=act.dur??Infinity
    if(u<0||u>dur+.45)continue
    const strength=act.amount??1
    const w=strength*smoothstep(u,0,act.do==='gasp'?.14:.34)*(1-smoothstep(u,dur-.02,dur+.42))
    if(w<=0)continue
    // Eyes first, the head after them, the hand last.
    const eyes=strength*smoothstep(u,0,.12)*(1-smoothstep(u,dur,dur+.3)), head=strength*smoothstep(u,.07,.45)*(1-smoothstep(u,dur,dur+.42))
    const hand=act.toward?strength*smoothstep(u,.16,.6)*(1-smoothstep(u,dur-.05,dur+.4)):w
    let aim:{yaw:number,pitch:number}|undefined
    if(act.toward) {
      const [x,y,z]=act.toward, dx=x-pose.x, dz=z-pose.z, far=Math.max(.2,Math.hypot(dx,dz))
      aim={yaw:turnBy(pose.yaw,Math.atan2(dx,dz)),pitch:-Math.atan2(y-figure.height*.92+(stage.seat?figure.height*.35:0),far)}
      const turn=clamp(aim.yaw,-1.35,1.35)
      pose.gaze.x=lerp(pose.gaze.x,clamp(turn*1.6,-1,1)*(1-.6*head),eyes)
      pose.gaze.y=lerp(pose.gaze.y,clamp(-aim.pitch*2,-1,1),eyes)
      pose.look.yaw=lerp(pose.look.yaw,turn*.72,head)
      pose.look.pitch=lerp(pose.look.pitch,clamp(aim.pitch,-.6,.5)*.8,head)
      pose.twist+=turn*.28*head
    }
    const put=(side:Side,s:ArmShape,weight=hand,laid=false)=>hands[side].push({shape:s,w:weight,laid})
    const one=act.arm&&act.arm!=='both'?act.arm:aim&&aim.yaw>0?'L':'R', both=act.arm==='both'
    switch(act.do) {
      case 'look':break
      case 'nod':pose.look.pitch+=.24*w*Math.max(0,Math.sin(u*8.4));break
      case 'shake':pose.look.yaw+=.34*w*Math.sin(u*9);break
      case 'talk': {
        const own=clamp(.52+.42*Math.sin(u*17.3+seed)+.3*Math.sin(u*10.7+seed*2)-.22*Math.sin(u*3.1),0,1)
        voice=Math.max(voice,w*(stage.voice??own))
        talking=Math.max(talking,w)
        pose.look.pitch+=.035*w*Math.sin(u*5.2)
        pose.look.roll+=.045*w*Math.sin(u*2.3+seed)
        pose.brow.rise+=.5*w*Math.max(0,Math.sin(u*2.9+seed))
        // A hand keeps time with the words unless it has something better to do.
        if(!act.toward||act.arm)hands[act.arm==='L'?'L':'R'].push({idle:true,w:.8*w*smoothstep(Math.sin(u*1.15+seed*.3),-.55,.2),
          shape:shape([.12,-.5+.07*Math.sin(u*4.6),.52+.05*Math.sin(u*3.7)],[.6,-.8,-.2],{curl:.15,index:.1,wrist:[-.2,-1,0]})})
        break
      }
      case 'smile':grin=Math.max(grin,w);pose.brow.rise+=.55*w;pose.look.roll+=.05*w;break
      case 'worry':pose.brow.tilt+=.3*w;pose.brow.rise+=.5*w;pose.shrug+=.5*w;pose.lean-=.03*w;break
      case 'gasp':
        voice=Math.max(voice,w);talking=Math.max(talking,w)
        pose.brow.rise+=1.5*w;pose.brow.tilt+=.15*w;pose.lean-=.13*w;pose.shrug+=.9*w;pose.blink*=1-w
        for(const side of sides)put(side,shape([.16,-.12,.42],[.7,-.7,0],{curl:.05,index:0,wrist:[-.5,-.3,0]}))
        break
      case 'laugh':
        grin=Math.max(grin,w)
        pose.look.pitch-=.2*w;pose.lean+=w*(-.07+.025*Math.sin(u*19));pose.shrug+=w*(.35+.35*Math.sin(u*19));pose.brow.rise+=.9*w
        break
      case 'point': {
        // Straight at it, from the shoulder on that side, or with both hands at once.
        for(const side of both?sides:[one]) {
          const yaw=aim?aim.yaw:.35*signOf(side), pitch=aim?aim.pitch:0, s=signOf(side), reach=.95
          const local=yaw-(pose.twist*.45+.28*(aim?aim.yaw:0)*head*.3)
          put(side,shape([s*Math.sin(local)*Math.cos(pitch)*reach,-Math.sin(pitch)*reach+.04,Math.cos(local)*Math.cos(pitch)*reach],[.6,-.9,-.1],{curl:1,index:0}))
        }
        break
      }
      case 'raise':for(const side of both?sides:[one])put(side,shape([.3,.9,.12],[1,-.2,-.2],{curl:.1,index:.05,wrist:[0,0,0]}));break
      case 'wave':put(one,shape([.5+.13*Math.sin(u*9.2),.66,.2],[1,-.75,-.1],{curl:.02,index:0,wrist:[0,0,.28*Math.sin(u*9.2-.7)]}));pose.tilt+=.03*w*Math.sin(u*4.6);break
      case 'beckon':put(one,shape([.16,-.02+.1*Math.sin(u*7),.6-.16*Math.sin(u*7)],[.75,-.8,0],{curl:.35+.35*Math.sin(u*7),index:.3+.35*Math.sin(u*7),wrist:[.2+.4*Math.sin(u*7),-1.3,0]}));break
      case 'thumb':put(one,shape([.06,-.24,.52],[1,-.45,.1],{curl:1,index:1,thumb:1,wrist:[0,1,0]}));grin=Math.max(grin,.8*w);break
      case 'shrug':
        pose.shrug+=1.5*w;pose.look.roll+=.16*w;pose.brow.rise+=1.1*w
        for(const side of sides)put(side,shape([.42,-.44,.46],[.5,-.85,-.2],{curl:.08,index:.05,wrist:[-.35,-1.5,0]}))
        break
      case 'cheer':
        grin=Math.max(grin,w)
        pose.rise+=w*.13*Math.abs(Math.sin(u*6.5));pose.brow.rise+=w;pose.look.pitch-=.12*w
        for(const side of sides)put(side,shape([.36+.07*Math.sin(u*13+signOf(side)),.86,.14],[1,-.3,0],{curl:.6,index:.55}))
        break
      case 'clap': {
        const gap=.16+.16*Math.abs(Math.sin(u*9))
        grin=Math.max(grin,w*.9)
        for(const side of sides)put(side,shape([-.5+gap,-.3,.56],[.8,-.7,0],{curl:.05,index:.05,wrist:[0,.2,0]}))
        break
      }
      case 'hips':case 'folded':for(const side of sides)put(side,habits[act.do](side,breath));break
      case 'chalk':put(one,shape([.02+.1*Math.sin(u*5.3),.22+.09*Math.sin(u*8.1),.72],[.8,-.75,0],{curl:.75,index:.35,wrist:[.1,0,-.3]}));pose.look.yaw+=.05*w*Math.sin(u*5.3);break
      case 'polish':put(one,shape([.06+.13*Math.cos(u*5.6),.06+.11*Math.sin(u*5.6),.74],[.9,-.6,0],{curl:.1,index:.08,wrist:[-1,0,0]}));pose.tilt+=.03*w*Math.cos(u*5.6);break
      case 'pull':
        pose.lean-=.26*w;pose.drop+=.1*w
        for(const side of sides)put(side,shape([-.2,side==='L'?-.1:-.24,.76],[.8,-.65,0],{curl:1,index:1}))
        break
      case 'carry':for(const side of act.arm&&!both?[one]:sides)put(side,shape([-.04,-.46,.55],[.7,-.7,-.3],{curl:.45,index:.4,wrist:[.2,-1.1,0]}));break
      case 'strum':
        put('L',shape([.5,-.1,.46],[.6,-.9,0],{curl:.7,index:.6,wrist:[.3,-.8,0]}))
        put('R',shape([-.08,-.5+.08*Math.sin(u*11),.4],[1,-.2,-.2],{curl:.6,index:.45,wrist:[.5+.25*Math.sin(u*11),0,0]}))
        pose.look.roll+=.08*w*Math.sin(u*2.75);pose.look.pitch+=.08*w;pose.tilt+=.04*w*Math.sin(u*2.75)
        break
      case 'drum':for(const side of sides)put(side,shape([-.06,-.4+.07*Math.max(0,Math.sin(u*9+signOf(side)*1.57)),.6],[.7,-.7,-.2],{curl:.5,index:.4}));break
      case 'catch': {
        // The keys go up from the right hand and come down behind his back.
        const down=smoothstep(u,.55,.95)
        put('R',mix(shape([.2,-.25+.5*smoothstep(u,.1,.32),.55],[.6,-.8,0],{curl:1-smoothstep(u,.2,.3),index:1-smoothstep(u,.2,.3)}),
          shape([-.16,-.72,-.42],[1,-.1,-.5],{curl:smoothstep(u,1.12,1.22),index:smoothstep(u,1.12,1.22),wrist:[.2,1.4,0]}),down))
        pose.look.pitch-=.34*w*smoothstep(u,.2,.45)*(1-smoothstep(u,.85,1.1))
        pose.look.yaw-=.12*w*down
        break
      }
      case 'hold':for(const side of sides) {
        const at=act.at?.[side]
        if(at)pose.arms[side].hold={at,weight:hand}
        if(at)put(side,shape([0,-.4,.6],[.7,-.7,0],{curl:.35,index:.3,wrist:[.35,0,0]}),hand,true)
      }break
      case 'me':
        // A thumb at his own chest, twice, with his chin up.
        put(one,shape([-.2,-.24,.4-.07*Math.max(0,Math.sin(u*8))],[1,-.35,.15],{curl:1,index:1,thumb:1,wrist:[.35,-.9,0]}))
        pose.look.pitch-=.1*w;pose.brow.rise+=.7*w;grin=Math.max(grin,.8*w)
        break
      case 'watch': {
        // One finger on the other wrist: wait till next year.
        const tap=Math.max(0,Math.sin(u*9))
        put('L',shape([-.2,-.32,.52],[.8,-.6,0],{curl:.8,index:.8,wrist:[0,-1.2,0]}))
        put('R',shape([-.34,-.14+.07*tap,.6],[.9,-.35,.1],{curl:1,index:.15,wrist:[.5,-.9,0]}))
        pose.look.pitch+=.16*w*(1-smoothstep(u,.7,1.1));pose.brow.rise+=.8*w
        break
      }
      case 'slide': {
        // A flat hand for a car going sideways through one long S.
        const s=Math.sin(u*2.9)
        put(one,shape([.08+.34*s,-.06+.05*Math.cos(u*5.8),.74],[.7,-.75,0],{curl:0,index:0,wrist:[.1,-1.45,.5*Math.cos(u*2.9)]}))
        pose.tilt+=.07*w*s*signOf(one);pose.look.roll-=.1*w*s;pose.look.yaw+=.14*w*s*signOf(one);grin=Math.max(grin,.7*w)
        break
      }
      case 'palm':put(one,shape([.34,.34,.42],[1,-.8,-.1],{curl:.02,index:0}));break
      case 'slap': {
        // Flat on the nearest thing, twice: a gold plate, a bonnet.
        const beat=Math.abs(Math.sin(u*7.4)), at=act.toward??[pose.x+.5*Math.sin(pose.yaw),figure.hip,pose.z+.5*Math.cos(pose.yaw)] as P
        pose.arms[one].hold={at:[at[0],at[1]+.02+.13*(1-beat),at[2]],weight:hand}
        put(one,shape([0,-.4,.6],[.8,-.5,-.2],{curl:.05,index:.05,wrist:[-.6,-1.2,0]}),hand,true)
        break
      }
      case 'tip':
        put(one,shape([-.04,.6,.32],[1,-.3,.1],{curl:.3,index:.15,wrist:[.5,-.4,0]}))
        pose.look.pitch+=.16*w*smoothstep(u,.35,.6);grin=Math.max(grin,.8*w)
        break
      case 'shades':put(one,shape([-.06,.42+.16*smoothstep(u,.35,.75),.3],[1,-.4,.1],{curl:.6,index:.2,wrist:[.4,-.5,0]}));pose.look.pitch-=.08*w;pose.brow.rise+=.8*w*smoothstep(u,.5,.8);break
      case 'visor':put(one,shape([-.12,.3+.3*smoothstep(u,.35,.6),.42],[1,-.45,.1],{curl:.55,index:.5,wrist:[.4,-.6,0]}),hand*(1-smoothstep(u,.75,1.15)));pose.visor=Math.max(pose.visor,w*smoothstep(u,.35,.6));break
      case 'speak':put(one,shape([-.22,.13,.46],[.75,-.8,0],{curl:1,index:.95,wrist:[.15,-.5,0]}));pose.look.pitch+=.03*w;break
      case 'toast':put(one,shape([.04,.02+.1*smoothstep(u,.2,.5),.6],[.8,-.75,0],{curl:.85,index:.8,wrist:[0,-.3,0]}));grin=Math.max(grin,.7*w);break
      case 'flag': {
        // High over the head until the act ends, and then down through the picture in a quarter of a second.
        const fall=smoothstep(u,dur-.26,dur)
        put(one,mix(shape([.34,.88,.14],[1,-.2,-.1],{curl:1,index:1}),shape([-.34,-.5,.72],[.8,-.6,0],{curl:1,index:1}),fall))
        pose.lean+=.2*w*fall;pose.twist-=.2*w*fall*signOf(one);pose.look.pitch-=.06*w*(1-fall)
        break
      }
      case 'file':
        put('L',shape([-.12,-.4,.6],[.7,-.7,-.2],{curl:.9,index:.9,wrist:[.2,-1.2,0]}))
        put('R',shape([-.02,-.36,.52+.13*Math.sin(u*7.6)],[.8,-.5,-.4],{curl:1,index:1,wrist:[.1,-.8,0]}))
        pose.look.pitch+=.26*w;pose.lean+=.1*w;pose.twist+=.03*w*Math.sin(u*7.6)
        break
      case 'push':
        pose.lean+=.34*w;pose.drop+=.07*w;pose.look.pitch-=.12*w
        for(const side of sides)put(side,shape([-.02,-.24,.84],[.7,-.7,-.1],{curl:.12,index:.1,wrist:[-1.1,-1.5,0]}))
        break
      case 'blow':
        // Warm breath on cold fingers.
        for(const side of sides)put(side,shape([side==='L'?-.28:-.25,.12+.015*Math.sin(u*12+signOf(side)),.4],[.7,-.8,0],{curl:.5,index:.45,wrist:[.5,-.4,0]}))
        pose.shrug+=.8*w;pose.look.pitch+=.14*w;voice=Math.max(voice,.2*w);talking=Math.max(talking,w)
        break
      case 'wipe':
        // The back of a sleeve across his own cheek, there and back.
        put(one,shape([-.62+.2*Math.cos(u*6.4),.46,.34],[.8,.1,.6],{curl:.8,index:.8,wrist:[0,-.3,0]}))
        pose.look.yaw-=.16*w*signOf(one)*Math.cos(u*6.4);pose.look.roll+=.1*w*signOf(one)
        break
      case 'hood': {
        // Takes the hem in both hands, swings it over his own head and pulls it down to the chest.
        const over=smoothstep(u,.5,1.25), down=smoothstep(u,1.35,2.1)
        for(const side of sides)put(side,mix(mix(shape([-.12,-.36,.56],[.7,-.7,0],{curl:1,index:1}),shape([.06,.86,.16],[1,-.1,0],{curl:1,index:1}),over),shape([-.12,-.42,.3],[.3,-1,-.1],{curl:1,index:1}),down))
        pose.look.pitch+=w*(.2*over-.1*down);pose.shrug+=w*.8*down;pose.drop+=.05*w*down
        break
      }
      case 'armsOut':for(const side of sides)put(side,shape([.97,-.04+.06*Math.sin(u*5+signOf(side)),.14],[.2,-1,-.2],{curl:.15,index:.1,wrist:[0,-1,0]}));break
      case 'tiptoe':
        // Very quietly, with his hands hanging in front of him like a ghost in a drawing.
        pose.feet=pose.feet.map(f=>({...f,pitch:lerp(f.pitch,.62+.3*f.pitch,w),lift:f.lift*(1+.9*w)})) as unknown as Pose['feet']
        pose.lean+=.1*w;pose.shrug+=.7*w
        for(const side of sides)put(side,shape([.04,-.02+.03*Math.sin(u*4.4+signOf(side)),.7],[.8,-.6,0],{curl:.3,index:.25,wrist:[1.2,-1.4,0]}))
        break
      case 'lean':pose.lean+=.3*w;pose.drop+=.04*w;break
      case 'hop':pose.rise+=.16*w*Math.abs(Math.sin(u*7));break
      case 'crouchBehind':
        // Folded up small behind somebody half his size, peering over.
        pose.drop+=.46*w*(figure.hip/.81);pose.lean+=.5*w;pose.shrug+=1.1*w;pose.brow.tilt+=.32*w;pose.brow.rise+=.9*w
        pose.look.pitch-=.24*w;pose.gaze.x+=w*.8*Math.sin(u*2.1);pose.look.yaw+=.16*w*Math.sin(u*2.1-.5)
        pose.tilt+=.012*w*Math.sin(u*31)
        break
    }
  }

  // The arms: whatever the acts ask for, over the habit for the rest.
  sides.forEach((side,i)=>{
    const list=hands[side], arm=pose.arms[side]
    // A hand that only keeps time with the words gives way to one with something in it.
    const taken=Math.min(1,list.reduce((n,h)=>h.idle||h.laid?n:n+h.w,0))
    for(const h of list)if(h.idle)h.w*=1-taken
    // A hand with something to say lets go of what it holds, and goes back to it.
    const busy=Math.min(1,list.reduce((n,h)=>h.laid?n:n+h.w,0))
    for(const h of list)if(h.laid)h.w*=1-busy
    if(arm.hold)arm.hold.weight*=1-busy
    const sum=list.reduce((n,h)=>n+h.w,0), own=Math.max(0,1-sum)
    const hand=new T.Vector3(), elbow=new T.Vector3(), wrist=[0,0,0]
    let curl=0, index=0, thumb=0
    const add=(s:ArmShape,w:number)=>{
      hand.add(v.set(...s.hand).multiplyScalar(w))
      elbow.add(v.set(...(s.elbow??[.3,-.6,-.7])).multiplyScalar(w))
      curl+=w*(s.curl??.35);index+=w*(s.index??.3);thumb+=w*(s.thumb??0)
      s.wrist?.forEach((r,k)=>{wrist[k]+=w*r})
    }
    if(own)add(base[i],own)
    for(const h of list)add(h.shape,h.w/Math.max(1,sum))
    Object.assign(arm,{hand,elbow,curl,index,thumb,wrist:wrist as unknown as Arm['wrist']})
  })
  pose.sway+=.1*pose.tilt-pose.rise*1.4
  if(talking>.05&&voice>.12) {pose.mouth='open';pose.voice=voice}
  else if(grin>.4)pose.mouth='smile'
  return pose
}
const v=new T.Vector3()
function mix(a:ArmShape,b:ArmShape,k:number):ArmShape {
  const m=(p:P,q:P):P=>[lerp(p[0],q[0],k),lerp(p[1],q[1],k),lerp(p[2],q[2],k)]
  const ea=a.elbow??[.3,-.6,-.7], eb=b.elbow??[.3,-.6,-.7]
  return {hand:m(a.hand,b.hand),elbow:m(ea,eb),curl:lerp(a.curl??.35,b.curl??.35,k),index:lerp(a.index??.3,b.index??.3,k),thumb:lerp(a.thumb??0,b.thumb??0,k),wrist:m(a.wrist??[0,0,0],b.wrist??[0,0,0])}
}
