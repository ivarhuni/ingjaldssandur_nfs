import type { MouthKind } from './story-aron-head'

// How Aron Máni and Jói afi act. They never speak, so everything they mean is
// in the eyes, the brows, the hands and one of Aron's five mouths. A scene is a
// list of acts on one clock, and heroPose answers any time on that clock with
// the same pose: no memory, no previous frame, no three.js. Pausing, seeking
// and skipping come for free. src/story-acting-rig.ts puts the pose on the
// puppets.
//
// Angles are radians. Yaw is positive to the actor's own left, pitch is
// positive downwards, and roll is positive towards his right shoulder. Lengths
// are centimetres in the actor's frame: the origin between his soles, +x to
// his left, +y up and +z the way he faces.
export type HeroId='aron'|'joi'
export type V3=readonly [x:number,y:number,z:number]

export const heroGestures=[
  // Looking and answering.
  'glance','nod','blink','still','lookUp','wink','sideEye','brows',
  // The whole body.
  'sit','stand','lean','bounce','hop','hero','leanOut',
  // The hands.
  'point','reach','wave','raise','greet','accuse','pull','torch','chalk','hatOn',
  'handOnShoulder','tuckHair','pat','key','dip','cup',
] as const
export type HeroGesture=typeof heroGestures[number]

// An act as a scene writes it. Any richer act of the cutscene toolkit fits.
export interface HeroAct {
  readonly who:string
  readonly t:number
  /** Seconds the gesture is held, between its attack and its release. */
  readonly dur?:number
  readonly do:string
  readonly toward?:string
  readonly face?:MouthKind
  /** This seat's tap starts the act early, inside its window. */
  readonly tapBy?:HeroId
  readonly window?:readonly [from:number,to:number]
}

// What stands round the actor. Every part has a default that fits the family
// car or a small bale, so a scene names only what differs.
export interface HeroStage {
  /** The side the other one is on: 1 his left, -1 his right. */
  readonly beside?:1|-1
  /** Centimetres between the two of them, and how much higher the other's eyes are. */
  readonly apart?:number
  readonly above?:number
  /** What he sits on: a seat of the car, or the height of a bale. */
  readonly seat?:'car'|number
  /** A driver has both hands on the wheel, a passenger rides hands in lap. */
  readonly drives?:boolean
  /** A steering wheel. tilt is its X rotation in radians. */
  readonly wheel?:{readonly at:V3,readonly r:number,readonly tilt:number}
  readonly key?:V3
  /** Something to pull: a bar across, a cord hanging down or a rope that runs away from him. */
  readonly handle?:{readonly at:V3,readonly kind:'bar'|'cord'|'rope',readonly give?:number}
  /** The middle of a board he draws on, and the width of his drawing. */
  readonly board?:{readonly at:V3,readonly width:number}
  /** The sill of the window he leans out of, on his outer side. x is outwards. */
  readonly sill?:V3
  /** Something hot to dip one finger in. x is towards the dipping hand. */
  readonly pot?:V3
  /** He has the woolly hat on from the start. */
  readonly hat?:boolean
}

// The joints of the two puppets that the hands are measured from. A test
// holds these to src/story-actors.ts.
export const builds={
  aron:{hip:51, shoulder:[14.4,30], upper:17.2, lower:15.2, neck:91.7, eyes:102, hand:.75},
  joi:{hip:81, shoulder:[21,43], upper:27.4, lower:24.6, neck:142.5, eyes:155.5, hand:1},
} as const

type Filled=Required<HeroStage>
export function heroStage(who:HeroId,stage:HeroStage={}):Filled {
  const child=who==='aron', seat=stage.seat??'car', car=seat==='car'
  return {
    // In the car the driver sits on the left, so each has the other inboard.
    beside:child?1:-1, apart:car?72:62, above:(child?1:-1)*(car?13.5:58), seat,
    // The family cabin's wheel is 42 cm ahead of afi. Its top tilts towards him.
    drives:!child, wheel:child?{at:[0,75,26],r:20,tilt:-.65}:{at:[1,125,42],r:17,tilt:-.42}, key:[-17,116,45],
    handle:child?{at:[0,68,29],kind:'bar',give:9}:{at:[0,106,44],kind:'bar',give:13},
    board:child?{at:[4,88,33],width:30}:{at:[8,140,48],width:40},
    sill:child?[43,87,9]:[43,131,12],
    pot:[12,64,47], hat:false,
    ...stage,
  }
}

/** 0 straight to 1 folded into the palm: thumb, index, middle, ring and little finger. */
export type Curl=readonly [thumb:number,index:number,middle:number,ring:number,little:number]
// One place for a hand, and how it lies there. `of` names what the place
// belongs to: the shoulder it hangs from (in arm lengths), the chest, the head,
// the floor, or the other hero's shoulder or stray lock of hair.
export interface HandShape {
  readonly of:'arm'|'chest'|'head'|'floor'|'shoulder'|'lock'
  readonly at:V3
  /** The part of the hand that goes there. */
  readonly by?:'wrist'|'heel'|'palm'|'knuckles'|'fist'|'pinch'|'chalk'|'tip'
  /** The way the fingers point when they are straight, and the way the palm faces. */
  readonly fingers:V3
  readonly palm:V3
  readonly elbow:V3
  readonly curl:Curl
  /** Everything above runs along the floor's axes, even when the place hangs from the shoulder. */
  readonly level?:boolean
}
/** The hand goes from wherever it is to the shape by w, round an arc. */
export interface HandLayer { readonly shape:HandShape, readonly w:number, readonly arc?:V3 }
export interface HandPose { layers:HandLayer[], curl:Curl }

/** One leg in radians: the thigh forwards, the knee folded, the leg out to its side, the toe down. */
export interface LegBend {readonly swing:number,readonly knee:number,readonly out:number,readonly toe?:number}

export interface HeroPose {
  /** The head, on top of the chest. */
  yaw:number, pitch:number, roll:number
  eyeYaw:number, eyePitch:number
  /** 0 open, 1 shut. Pairs are his right and then his left. */
  lids:[number,number]
  /** Raised by 1 they stand as high as they go. */
  brows:[number,number]
  /** The chest: forwards, round to his left and over to his left. */
  lean:number, twist:number, sway:number
  /** The hips, in centimetres from where they stand: down, forwards and to his left. */
  drop:number, fore:number, shift:number
  /** The chest lifted off the hips by a breath, and both boots off the ground. */
  breath:number, air:number
  /** How high he sits, and the swing of each boot under him. undefined when he stands. */
  seat:number|'car'|undefined
  /** 1 seated, easing back to 0 as he stands. */
  seatWeight:number
  /** In the air his legs are where the pose puts them: right and left, by so much (0 to 1) instead of the way he stands. */
  legs?:readonly [LegBend,LegBend]
  legsWeight?:number
  boots:[number,number]
  hands:[HandPose,HandPose]
  face:MouthKind
  /** The wave of his hair nods; the stray lock is 0 loose, 1 tucked away. */
  crest:number, lock:number
  torch?:{hand:0|1,on:boolean,press:number}
  chalk?:{hand:0|1}
  /** A cup of cocoa in that hand. */
  cup?:{hand:0|1}
  /** 0 nothing, 1 the key is turned all the way. */
  key?:number
  /** 0 in his hands, 1 pulled down over the ears. */
  hat?:number
  /** How far a handle has come, how much of the board is drawn, and how far a
   *  row of hops has carried him. 0 to 1, and they stay. */
  pulled:number, drawn:number, travelled:number
}

const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const smooth=(x:number,a:number,b:number)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
/** Up over a, held, and down over r. */
const swell=(age:number,hold:number,a=.22,r=.32)=>smooth(age,0,a)-smooth(age,a+hold,a+hold+r)
/** 0 to 1 with a little too much at the end, as an arm with weight in it. */
const arrive=(u:number)=>u<=0?0:1-Math.exp(-4.5*u)*(Math.cos(5*u)+.9*Math.sin(5*u))
const land=(age:number,hold:number,a=.5,r=.36)=>arrive(age/a)*(1-smooth(age,a+hold,a+hold+r))
const beat=(age:number,at:number,up:number,down:number)=>smooth(age,at,at+up)-smooth(age,at+up,at+up+down)
/** Rings out from 1 at age 0. */
const ring=(age:number,speed:number,damp:number)=>age<0?0:Math.exp(-damp*age)*Math.cos(speed*age)

const holds:Partial<Record<HeroGesture,number>>={
  glance:.8,nod:.5,blink:.04,still:1,lookUp:1.2,wink:.25,sideEye:.7,brows:.5,
  lean:1,bounce:.7,hop:.92,hero:1.6,leanOut:2,
  point:1.1,reach:1,wave:1.1,raise:1.2,greet:.8,accuse:1.5,pull:1.2,torch:1.6,chalk:2.4,hatOn:1.25,
  handOnShoulder:1.6,tuckHair:.5,pat:.95,key:.45,dip:1.5,cup:2,
}
export const heldFor=(act:HeroAct)=>act.dur??holds[act.do as HeroGesture]??.6

/** The acts as the two seats play them. An act that waits for a tap starts on
 *  the first one in its window and still ends when the scene planned. */
export function tappedActs<A extends HeroAct>(acts:readonly A[],taps:Readonly<Partial<Record<HeroId,readonly number[]>>>):readonly A[] {
  if(!taps.aron?.length && !taps.joi?.length)return acts
  return acts.map(act=>{
    if(!act.tapBy)return act
    const [from,to]=act.window??[act.t-1.2,act.t]
    const at=(taps[act.tapBy]??[]).find(tap=>tap>=from && tap<=Math.min(to,act.t))
    return at===undefined?act:{...act,t:at,dur:heldFor(act)+act.t-at}
  })
}

// One hop: down into the knees, off the ground, and down again with both boots
// at once.
export const hopSeconds=.46
const hopCrouch=.13, hopLand=.37
const hopCount=(hold:number)=>Math.max(1,Math.round(hold/hopSeconds))

/** When something is heard or lands, in scene time, so a sound can sit on it. */
export function actingBeats(act:HeroAct):readonly number[] {
  const {t}=act, hold=heldFor(act)
  switch(act.do as HeroGesture) {
    case 'torch':return act.toward===undefined?[]:[t+torchClick,t+torchUp+hold]
    case 'key':return [t+keyTurn]
    case 'pat':return patBeats.map(b=>t+b)
    case 'hop':return Array.from({length:hopCount(hold)},(_,i)=>t+i*hopSeconds+hopLand)
    case 'tuckHair':return [t+tuckSpring(hold)]
    case 'hatOn':return [t+hatPop]
    case 'dip':return [t+dipTouch]
    default:return []
  }
}
const torchUp=.4, torchClick=.5
const keyTurn=.36
const patBeats=[.42,.8]
const hatPop=.86
const dipTouch=.62, dipWhip=.8
const tuckSpring=(hold:number)=>1.5+hold

// What he draws under the last rung of the board: a wobbly car with two stick
// people in it, in the same hand as the last page of the logbook. The box is 1
// wide, y is up, and each stroke is one line of chalk.
type Dot=readonly [x:number,y:number]
const round=(x:number,y:number,r:number,from=0,wobble=.06):Dot[]=>Array.from({length:15},(_,i)=>{
  const a=from+i*Math.PI*2.06/14, k=r*(1+wobble*Math.sin(a*3+x*20))
  return [x+k*Math.cos(a),y+k*Math.sin(a)]
})
export const chalkCar:readonly (readonly Dot[])[]=[
  // The body, from the back bumper over the roof to the bonnet and home again.
  [[.04,.17],[.03,.28],[.06,.33],[.2,.345],[.3,.5],[.46,.525],[.63,.5],[.73,.35],[.9,.32],[.965,.27],[.96,.16],[.5,.145],[.04,.17]],
  round(.24,.13,.085,1.2),round(.75,.125,.09,1.6),
  // Afi with the big wave, then himself beside him.
  round(.53,.66,.075,-.4),[[.53,.58],[.53,.51]],[[.455,.7],[.5,.765],[.58,.76],[.62,.715]],
  round(.37,.61,.055,-.4),[[.37,.55],[.37,.51]],[[.32,.635],[.36,.69],[.43,.66]],
]
const strokes=(()=>{
  let at=0, from:Dot=chalkCar[0][0]
  // The chalk crosses between two strokes in a third of the time.
  return chalkCar.map(points=>{
    const start=at+Math.hypot(points[0][0]-from[0],points[0][1]-from[1])/3
    const steps=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]))
    const stroke={points,steps,lift:at,start,end:start+steps.reduce((sum,d)=>sum+d,0)}
    at=stroke.end
    from=points[points.length-1]
    return stroke
  })
})()
const chalkLength=strokes[strokes.length-1].end

/** Where the chalk is when u of the drawing is done, and whether it touches the board. */
export function chalkAt(u:number):{x:number,y:number,down:boolean} {
  const s=clamp(u)*chalkLength, i=Math.max(0,strokes.findIndex(k=>s<=k.end)), {points,steps,lift,start}=strokes[i]
  if(s<start) {
    const last=i?strokes[i-1].points:points, from=last[last.length-1], k=(s-lift)/(start-lift)
    return {x:mix(from[0],points[0][0],k),y:mix(from[1],points[0][1],k),down:false}
  }
  let left=s-start
  for(const [j,d] of steps.entries()) {
    if(left<=d || j===steps.length-1) {
      const k=clamp(left/d)
      return {x:mix(points[j][0],points[j+1][0],k),y:mix(points[j][1],points[j+1][1],k),down:true}
    }
    left-=d
  }
  return {x:points[0][0],y:points[0][1],down:true}
}
/** Every line on the board when u of the drawing is done, for whoever paints the board. */
export function chalkDrawn(u:number):Dot[][] {
  const s=clamp(u)*chalkLength, drawn:Dot[][]=[]
  for(const {points,steps,start} of strokes) {
    if(s<=start)break
    const line=[points[0]]
    let left=s-start
    for(const [j,d] of steps.entries()) {
      const k=clamp(left/d)
      line.push([mix(points[j][0],points[j+1][0],k),mix(points[j][1],points[j+1][1],k)])
      left-=d
      if(left<=0)break
    }
    drawn.push(line)
  }
  return drawn
}

// The hands. Shapes are written for a hand on his left, x outwards, and
// mirrored for the other one.
const open:Curl=[.15,.06,.04,.08,.12], loose:Curl=[.18,.2,.28,.34,.4], fist:Curl=[1,1,1,1,1]
const pointing:Curl=[.85,0,1,1,1], two:Curl=[.95,0,.02,1,1], pinch:Curl=[.62,.55,.66,.8,.9]
const around:Curl=[.75,.7,.72,.74,.78]
const hanging={
  aron:{of:'arm',at:[.1,-.972,.07],by:'wrist',fingers:[-.06,-1,.16],palm:[-1,0,.28],elbow:[.35,-.1,-1],curl:loose},
  joi:{of:'arm',at:[.15,-.962,.09],by:'wrist',fingers:[-.06,-1,.18],palm:[-1,0,.34],elbow:[.4,-.1,-1],curl:loose},
} satisfies Record<HeroId,HandShape>
const mirror=(shape:HandShape,s:number):HandShape=>{
  const m=([x,y,z]:V3):V3=>[s*x,y,z]
  return s>0?shape:{...shape,at:m(shape.at),fingers:m(shape.fingers),palm:m(shape.palm),elbow:m(shape.elbow)}
}

export type Toward<A extends HeroAct=HeroAct>=(act:A)=>{yaw:number,pitch:number}|undefined

// Blinks land at uneven, repeatable times for each of them.
function blinking(t:number,seed:number) {
  const every=3.1, n=Math.floor((t+seed)/every)
  const at=n*every-seed+.55+1.9*Math.abs(Math.sin(n*12.9898+seed*78.233))
  return smooth(t,at,at+.06)-smooth(t,at+.09,at+.17)
}

/** The pose of one hero at t. `toward` gives the way to an act's target from his
 *  own eyes. `tap` is how long ago his seat last pressed. */
export function heroPose<A extends HeroAct>(who:HeroId,acts:readonly A[],t:number,toward:Toward<A>=()=>undefined,
  tap=Infinity,stage:HeroStage={}):HeroPose {
  const child=who==='aron', seed=child?.7:1.9, build=builds[who], place=heroStage(who,stage)
  const {beside}=place, inner=beside>0?1:0, outer=1-inner, side=(i:number)=>i?1:-1
  // Inside a still act nothing of him lives on by itself, not even an eyelid.
  let idle=t, hush=0, nod=tap<.8
  for(const act of acts)if(act.who===who && act.do==='still') {
    const hold=heldFor(act), age=t-act.t
    idle-=clamp(age,0,hold)
    // Settle the hair and open the eyes before the first still frame. A nod
    // cannot carry into the hold, nor can one made during it spill out.
    hush=Math.max(hush,smooth(age,-.12,0)-smooth(age,hold,hold+.12))
    if(age>=0 && age-tap<hold)nod=false
  }
  const breath=Math.sin(idle*1.55+seed), drift=Math.sin(idle*.43+seed)
  const pose:HeroPose={
    yaw:.02*Math.sin(idle*.51+seed),pitch:.012*breath,roll:.016*Math.sin(idle*.37+seed*2),
    eyeYaw:0,eyePitch:0,lids:[0,0],brows:[0,0],
    lean:(child?-.045:.02)+.006*breath,twist:0,sway:.01*drift,drop:0,fore:0,shift:.5*drift,breath:.25*breath,air:0,
    seat:undefined,seatWeight:0,boots:[0,0],hands:[{layers:[],curl:loose},{layers:[],curl:loose}],
    face:'closed',crest:.12*breath*(1-hush),lock:0,pulled:0,drawn:0,travelled:0,
  }
  const lay=(i:number,shape:HandShape,w:number,arc?:V3)=>{
    if(w<=0)return
    const hand=pose.hands[i]
    hand.layers.push({shape,w,arc})
    hand.curl=hand.curl.map((c,k)=>mix(c,shape.curl[k],clamp(w))) as unknown as Curl
  }
  /** A shape for either hand, written for his left one. */
  const put=(i:number,shape:HandShape,w:number,arc?:V3)=>lay(i,mirror(shape,side(i)),w,arc&&[side(i)*arc[0],arc[1],arc[2]])
  for(const i of [0,1])put(i,hanging[who],1)

  // He sits from the cut on, until he is told to stand or his time is up.
  const seats=acts.filter(a=>a.who===who && a.t<=t && (a.do==='sit'||a.do==='stand'))
  const sat=seats.at(-1), previous=seats.at(-2)
  const seated=sat?.do==='sit' && (sat.dur===undefined || t<sat.t+sat.dur)
  const rising=sat?.do==='stand' && previous?.do==='sit' && sat.t<=previous.t+(previous.dur??Infinity)
    ?1-smooth(t-sat.t,0,.7):0
  if(seated||rising>0)settleDown(seated?1:rising)
  function settleDown(on:number) {
    const {seat,wheel:{at:[x,y,z],r,tilt}}=place
    pose.seat=seat
    pose.seatWeight=on
    if(seat==='car') {
      if(!place.drives)for(const i of [0,1])put(i,{of:'chest',at:child?[7.5,2,17]:[11,3,24],by:'palm',fingers:[-.12,-.25,1],palm:[0,-1,-.2],elbow:[.5,-.4,-.8],curl:[.3,.2,.2,.25,.3]},on)
      else for(const i of [0,1]) {
        // Afi keeps his right hand high for the greeting. On the Massey,
        // Aron's hands are at ten to two on a wheel wider than his shoulders.
        const a=child?side(i)*Math.PI/3:i?.95:-.26, up=Math.cos(a), out=Math.sin(a)
        const over=i===1||child
        lay(i,{of:'floor',at:[x+r*out,y+r*up*Math.cos(tilt)+1.1,z+r*up*Math.sin(tilt)-.4],by:'knuckles',
          fingers:over?[-side(i)*.25,.45,.85]:[.12,.2,1],palm:over?[-side(i)*.62,-.6,.3]:[0,-1,.16],elbow:[side(i)*.6,-1,-.1],curl:around},on)
      }
      return
    }
    // On a bale his boots hang clear of the ground, and they swing while he smiles.
    pose.drop=(build.hip-seat-(child?9.6:17.6))*on
    pose.lean+=(child?.1:.12)*on
    for(const i of [0,1])put(i,{of:'chest',at:child?[8.4,2.8,15]:[11.5,3.2,24],by:'palm',fingers:[-.16,-.12,1],palm:[0,-1,-.1],elbow:[.8,-.4,-.7],curl:[.25,.16,.14,.2,.26]},on)
  }

  // A blink of his own would spoil a wink or a look that is all in the eyes.
  for(const act of acts)if(act.who===who && (act.do==='wink'||act.do==='sideEye'||act.do==='brows'||act.do==='lookUp')) {
    const age=t-act.t
    hush=Math.max(hush,smooth(age,-.12,0)-smooth(age,heldFor(act)+.45,heldFor(act)+.6))
  }
  let shut=blinking(idle,seed)*(1-hush), saidFace=false
  /** The eyes arrive first and settle back as the head catches up. */
  const look=({yaw,pitch}:{yaw:number,pitch:number},age:number,hold:number,most=1,slow=1)=>{
    const limit=1.12
    const eyes=smooth(age,0,.14*slow)-smooth(age,hold+.16,hold+.4)
    const head=most*(smooth(age,.1*slow,.1+.42*slow)-smooth(age,hold+.3,hold+.86))
    const y=clamp(yaw,-limit,limit), p=clamp(pitch,-.62,.55)
    pose.twist=mix(pose.twist,y*.16,head)
    pose.yaw=mix(pose.yaw,y*.66,head)
    pose.pitch=mix(pose.pitch,p*.8,head)
    pose.eyeYaw+=clamp(y*eyes-y*.82*head,-.5,.5)
    pose.eyePitch+=clamp(p*eyes-p*.8*head,-.3,.3)
  }
  const partner=()=>({yaw:beside*1.35,pitch:-Math.atan2(place.above,place.apart)*.8})
  const raiseBrows=(k:number)=>{pose.brows[0]+=k;pose.brows[1]+=k}
  /** A mouth for the length of a gesture, unless the scene chose one. */
  let passing:MouthKind|undefined
  for(const act of acts) {
    if(t<act.t)continue
    const age=t-act.t, hold=heldFor(act), k=swell(age,hold)
    // What afi does to him, he feels.
    if(child && act.who==='joi') {
      if(act.do==='tuckHair')tucked(age,hold)
      else if(act.do==='handOnShoulder') {
        const on=land(age,hold,.55,.4)
        pose.sway-=beside*.035*on
        pose.shift-=beside*.5*on
        pose.roll-=beside*.05*on
      }
    }
    if(act.who!==who)continue
    if(act.face){pose.face=act.face;saidFace=true;passing=undefined}
    const target=act.toward===undefined?undefined:toward(act)
    const gesture=act.do as HeroGesture
    // A finger at somebody arrives slowly, and the look is already there.
    if(target && gesture!=='sideEye' && gesture!=='wink' && gesture!=='still' && gesture!=='sit')look(target,age,hold+(gesture==='accuse'?.9:gesture==='torch'?.3:0))
    const mouth=(kind:MouthKind,on:boolean)=>{if(on && !act.face && !saidFace)passing=kind}
    switch(gesture) {
      case 'nod': {
        const down=beat(age,0,.16,.2)+.55*beat(age,.4,.14,.22)
        pose.pitch+=(child?.26:.2)*down
        raiseBrows(.25*down)
        pose.drop+=.6*down
        pose.crest-=.9*down-.7*beat(age,.3,.12,.3)
        break
      }
      case 'blink':shut=Math.max(shut,smooth(age,0,.06)-smooth(age,.06+hold,.17+hold));break
      case 'lookUp': {
        // Eyes, then the chin, then the chest opens under it.
        const eyes=swell(age,hold,.14,.36), head=smooth(age,.1,.62)-smooth(age,hold+.35,hold+.95)
        pose.pitch+=-.4*head
        pose.eyePitch+=-.2*eyes+.08*head
        pose.lean+=-.07*head
        raiseBrows(.4*eyes)
        break
      }
      case 'wink': {
        // One lid, the one the other can see. The brow over it comes down, the
        // other goes up, and the head tips into it.
        const w=smooth(age,0,.07)-smooth(age,.07+hold,.07+hold+.12), about=smooth(age,0,.12)-smooth(age,.2+hold,.6+hold)
        const eye=target?(target.yaw<0?0:1):inner
        pose.lids[eye]=Math.max(pose.lids[eye],w)
        pose.brows[eye]-=.9*w
        pose.brows[1-eye]+=.8*about
        pose.roll+=(eye?-1:1)*.1*about
        pose.pitch+=.05*w
        break
      }
      case 'sideEye': {
        // 25 degrees, and the head stays where it was.
        const s=target?Math.sign(target.yaw)||beside:beside
        pose.eyeYaw+=s*.436*swell(age,hold,.12,.2)
        break
      }
      case 'brows': {
        const up=land(age,hold,.2,.24)
        raiseBrows(up)
        pose.pitch-=.035*up
        break
      }
      case 'lean': {
        const s=target?Math.sign(target.yaw):0
        pose.lean+=(target?.1:.16)*k
        pose.sway+=s*.14*k
        pose.shift+=s*2.2*k
        break
      }
      case 'bounce': {
        // On the spot, from the knees, with the elbows going.
        const on=swell(age,hold,.12,.2), up=Math.abs(Math.sin(age*8.4))
        pose.drop+=(child?4.4:2.2)*(1-up)*on
        pose.air+=(child?1.1:0)*Math.max(0,up-.72)/.28*on
        pose.crest+=(.9-1.8*up)*on
        for(const i of [0,1])put(i,{of:'arm',at:[.34,-.62+.16*up,.36],by:'wrist',fingers:[-.2,.35,1],palm:[-1,-.2,.1],elbow:[1,-.35,-.8],curl:fist},on*.92)
        raiseBrows(.5*on)
        mouth('grin',on>.35)
        break
      }
      case 'hop': {
        const n=hopCount(hold), i=Math.min(n-1,Math.floor(age/hopSeconds)), own=age-i*hopSeconds
        const high=child?8.5:5, deep=child?5.5:5
        // Every hop starts and ends standing. After the last one the knees and
        // the hair ring out.
        const fly=clamp((own-hopCrouch)/(hopLand-hopCrouch)), up=4*fly*(1-fly), last=i===n-1 && own>=hopLand, since=own-hopLand
        const on=smooth(age,0,.14)*(1-smooth(age,n*hopSeconds,n*hopSeconds+.3))
        pose.drop+=deep*(beat(own,0,hopCrouch*.75,hopCrouch*.5)+.8*beat(own,hopLand-.01,.04,.06)+(last?.22*beat(since,.09,.1,.2):0))
        pose.air+=high*up
        pose.crest+=1.6*(fly>0 && fly<1?Math.sin(2*Math.PI*fly):0)-.9*(last?smooth(since,0,.04)*ring(since-.04,17,7)+(since<.04?smooth(since,0,.04):0):beat(own,hopLand,.04,.05))
        for(const j of [0,1])put(j,{of:'arm',at:[.46,-.7+.3*up,.18],by:'wrist',fingers:[.5,-.4,.6],palm:[-.3,-1,0],elbow:[.7,-.2,-1],curl:loose},on)
        pose.travelled+=(i+smooth(fly,0,1))/n
        break
      }
      case 'hero': {
        // Feet planted, fists on the hips, chest out, chin up.
        const on=land(age,hold,.5,.45)
        for(const i of [0,1])put(i,{of:'chest',at:child?[14.6,4.2,.6]:[21.5,5,1],by:'knuckles',fingers:[-.8,-.5,.35],palm:[-.3,.1,-1],elbow:[1,.1,-.5],curl:fist},on,[7,4,5])
        pose.lean-=.05*on
        pose.pitch=mix(pose.pitch,-.11,on)
        pose.yaw=mix(pose.yaw,target?pose.yaw:0,on)
        pose.drop+=1.4*beat(age,.05,.16,.2)
        pose.crest+=.8*ring(age-.42,13,5)
        break
      }
      case 'leanOut': {
        // Up off the seat and out through the window on his own side, head first.
        const on=smooth(age,.05,.62)-smooth(age,.62+hold,1.15+hold), s=side(outer)
        const [x,y,z]=place.sill
        pose.shift+=s*(child?31:24)*on
        // Afi ducks under the roof rail before straightening up outside.
        pose.drop-=child?17*on:15*smooth(on,.52,1)
        pose.sway+=s*.42*on
        pose.roll+=s*.28*on
        pose.twist+=-s*.1*on
        pose.yaw+=-s*.12*on
        lay(outer,{of:'floor',at:[s*(x+2),y+1.4,z+5],by:'palm',fingers:[s*.3,-.25,1],palm:[0,-1,0],elbow:[s,.5,-.6],curl:[.3,.2,.2,.25,.3]},smooth(age,.02,.3)-smooth(age,.75+hold,1.2+hold),[0,6,5])
        raiseBrows(.45*on)
        break
      }
      case 'point': {
        const way=target??{yaw:.5*side(outer),pitch:0}, i=way.yaw<0?0:1
        // The finger comes last, from the shoulder of the side he points to.
        const on=arrive((age-.16)/.5)*(1-smooth(age,hold+.3,hold+.8))
        lay(i,{of:'arm',level:true,at:aimed(way,.97),by:'wrist',fingers:aimed(way,1),palm:[0,-1,.01],elbow:[side(i)*.5,-1,-.3],curl:pointing},on,[0,0,5])
        pose.lean+=.04*on
        pose.twist+=.08*side(i)*on
        break
      }
      case 'reach': {
        const way=target??{yaw:0,pitch:.1}, i=way.yaw<-.1?0:1
        const on=arrive((age-.08)/.6)*(1-smooth(age,hold+.3,hold+.75))
        lay(i,{of:'arm',level:true,at:aimed(way,.9),by:'wrist',fingers:aimed(way,1),palm:[0,-1,.2],elbow:[side(i)*.6,-1,-.3],curl:open},on,[0,0,4])
        pose.lean+=.12*on
        break
      }
      case 'wave': {
        const i=child?1:0, on=arrive(age/.42)*(1-smooth(age,.3+hold,.7+hold)), swing=Math.sin((age-.1)*13)*smooth(age,.15,.4)
        put(i,{of:'arm',at:[.5+.13*swing,.6-.03*Math.abs(swing),.3],by:'wrist',fingers:[.34*swing,1,.06],palm:[0,-.05,1],elbow:[1,-1,-.2],curl:open},on,[5,0,8])
        pose.sway-=side(i)*.03*on
        mouth('smile',on>.35)
        break
      }
      case 'raise': {
        // Straight up over his head, held, and down in one stroke: a flag, a cup.
        const i=child?1:0, up=arrive((age-.05)/.55), fall=smooth(age,.55+hold,.77+hold), off=smooth(age,1.1+hold,1.6+hold)
        put(i,{of:'arm',at:[.08,.97,.1],by:'wrist',fingers:[-.1,.8,.6],palm:[-.9,-.1,.2],elbow:[1,.2,.2],curl:fist},up*(1-off),[9,0,8])
        put(i,{of:'arm',at:[.1,-.5,.84],by:'wrist',fingers:[-.1,-.6,.8],palm:[-1,0,0],elbow:[1,-.6,-.4],curl:fist},fall*(1-off),[4,0,9])
        pose.lean+=-.06*up*(1-fall)+.14*fall*(1-off)
        pose.pitch-=.1*up*(1-fall)
        break
      }
      case 'greet':greet(age,hold);break
      case 'accuse': {
        // One slow finger. The look is already there; the arm takes a whole second.
        const way=target??partner(), s=Math.sign(way.yaw)||beside, i=s>0?1:0
        if(!target)look(way,age,hold+.9)
        const on=smooth(age,0,1)-smooth(age,1+hold,1.4+hold), firm=ring(age-.98,16,8)*Number(age>.98)
        lay(i,{of:'floor',at:child?[s*(22.5+firm),81,25]:[s*(27.5+firm),121,33],by:'tip',fingers:aimed({yaw:way.yaw*.86,pitch:way.pitch-.04},1),
          palm:[0,-1,0],elbow:[s*.15,-1,-.5],curl:pointing},on,[0,-3,7])
        pose.sway+=s*.05*on
        pose.lean+=.03*on
        pose.brows[i]-=.35*on
        pose.brows[1-i]+=.55*on
        break
      }
      case 'pull': {
        // Take hold, sit back into it, and give it everything.
        const {at:[x,y,z],kind,give=0}=place.handle
        const grip=arrive(age/.38)*(1-smooth(age,.75+hold,1.15+hold)), heave=smooth(age,.34,.75)*(1-smooth(age,.7+hold,.95+hold))
        const strain=heave*Math.sin(age*47)*.25
        // It stays where he got it to.
        pose.pulled=Math.max(pose.pulled,smooth(age,.4,.5+.8*hold))
        const back=give*pose.pulled
        for(const i of [0,1]) {
          const s=side(i), apart=child?5.2:7
          const [offset,fingers,palm,elbow]:readonly [V3,V3,V3,V3]=kind==='bar'?[[s*apart,0,0],[-s*.1,.25,1],[0,-1,.35],[s*.7,-1,-.2]]
            :kind==='cord'?[[0,s*-apart*.9,0],[-s*.2,.1,1],[-s,0,.1],[s*.8,-1,-.2]]
            :[[s*1.4,0,s*apart],[-s*.75,-.15,.6],[-s*.5,-.85,0],[s*.8,-.8,-.3]]
          lay(i,{of:'floor',at:[x+offset[0],y+offset[1]+strain-(kind==='cord'?back:0),z+offset[2]-(kind==='cord'?.35*back:back)],by:'palm',fingers,palm,elbow,curl:around},grip,[s*3,2,0])
        }
        pose.lean-=.209*heave+.004*strain
        pose.drop+=(child?6:8)*heave+.4*strain
        // As far back as his arms are long, so that he hangs from the handle.
        const cord=kind==='cord', tall=build.hip-pose.drop+build.shoulder[1]*Math.cos(pose.lean), arm=.96*(build.upper+build.lower)
        const rise=Math.max(...[-1,1].map(s=>Math.abs(y+3*build.hand+(cord?s*(child?4.7:6.3)-back:0)-tall)))
        const wrist=z-(cord?.35:1)*back-3.4*build.hand+(kind==='rope'?(child?5.2:7):0), far=Math.sqrt(Math.max(0,arm*arm-rise*rise-(build.shoulder[0]*.6)**2))
        const hips=wrist-far-build.shoulder[1]*Math.sin(pose.lean)
        pose.fore+=grip*clamp(hips,0,9)+heave*clamp(hips,child?-7:-10,0)
        pose.pitch+=.16*heave
        pose.roll+=.02*strain
        pose.brows[0]-=.5*heave
        pose.brows[1]-=.5*heave
        shut=Math.max(shut,.45*heave*Number(!child))
        mouth('set',heave>.3)
        break
      }
      case 'torch':torch(age,hold,target);break
      case 'cup': {
        // Level before the chest, in the hand he does not wave with.
        const i=child?0:1, on=land(age,hold,.5,.45)
        put(i,{of:'chest',at:child?[7,13,20]:[10,21,29],by:'fist',fingers:[-.35,0,1],palm:[-1,0,-.35],elbow:[.7,-1,-.5],curl:[.55,.42,.44,.46,.5]},on,[2,3,4])
        if(on>.001)pose.cup={hand:i}
        break
      }
      case 'chalk': {
        // He draws with his flag hand. The eyes stay on the chalk.
        const {at:[x,y,z],width}=place.board, i=child?1:0, u=clamp((age-.45)/hold)
        const on=arrive(age/.5)*(1-smooth(age,.6+hold,1+hold)), p=chalkAt(u)
        const tip:V3=[x+(p.x-.5)*width,y+(p.y-.4)*width,z-(p.down?0:1.6)]
        lay(i,{of:'floor',at:tip,by:'chalk',fingers:[side(i)*-.3,.95,.3],palm:[side(i)*-.35,-.25,.9],elbow:[side(i),-.9,-.2],curl:pinch},on,[side(i)*3,0,-3])
        look({yaw:Math.atan2(tip[0],tip[2]+9),pitch:-Math.atan2(tip[1]-build.eyes,tip[2]+9)},age,hold+.2)
        pose.lean+=.07*on
        if(on>.001)pose.chalk={hand:i as 0|1}
        pose.drawn=Math.max(pose.drawn,u)
        mouth('set',on>.35)
        break
      }
      case 'hatOn': {
        // Up from the chest with both hands, down over the ears, and the wave
        // pops out under the brim.
        const up=smooth(age,.12,.46), on=smooth(age,.44,.7), off=smooth(age,.95,1.4), tug=beat(age,.62,.1,.16)
        pose.hat=on
        for(const i of [0,1]) {
          put(i,{of:'chest',at:child?[7,20,20]:[9,27,26],by:'pinch',fingers:[-.35,.35,1],palm:[-.8,-.3,-.1],elbow:[.8,-1,-.2],curl:pinch},arrive(age/.18)*(1-off))
          put(i,{of:'head',at:child?[13.4,mix(37,22.5,on)-1.2*tug,3.5]:[14.6,mix(39,20.5,on)-1.4*tug,3],by:'pinch',fingers:[-.45,.8,.2],palm:[-1,-.3,.1],elbow:[1,-.5,.3],curl:pinch},up*(1-off),on<1?[3,0,child?17:20]:[6,0,8])
        }
        pose.pitch+=.2*up*(1-on)+.12*tug
        pose.crest+=1.5*ring(age-hatPop,19,5.5)*Number(age>hatPop)
        shut=Math.max(shut,smooth(age,.48,.56)-smooth(age,.78,.88))
        raiseBrows(.7*beat(age,hatPop,.08,.5))
        mouth('smile',age>hatPop&&age<hatPop+.8)
        break
      }
      case 'handOnShoulder': {
        const on=land(age,hold,.55,.4), press=.8*beat(age,.5,.1,.16)+.6*beat(age,.86,.1,.18)
        lay(inner,{of:'shoulder',at:[beside*-.6,.7-press,-.6],by:'palm',fingers:[beside*.62,-.28,.5],palm:[beside*-.12,-1,0],elbow:[beside*.5,-1,-.7],curl:[.35,.28,.3,.32,.36]},on,[0,9,5])
        pose.sway+=beside*.06*on
        pose.shift+=beside*1.6*on
        if(!target)look({yaw:beside*.75,pitch:.42},age,.5,.7)
        pose.roll+=-beside*.05*on
        break
      }
      case 'tuckHair': {
        // Two fingers under the stray lock, up and back, and gone again.
        const there=smooth(age,.05,.5), sweep=smooth(age,.52,.9), away=smooth(age,.95+hold,1.4+hold)
        const [dx,dy,dz]:V3=[beside*-1.2*(1-sweep),-.8+4.6*sweep,1.4-4.4*sweep]
        lay(inner,{of:'lock',at:[dx,dy,dz],by:'tip',fingers:[beside*.8,.22+.35*sweep,-.35],palm:[beside*.1,.3,-1],elbow:[beside*.3,-1,-.4],curl:[.7,.12,.12,.9,.95]},there*(1-away),[0,8,11])
        pose.sway+=beside*.1*there*(1-away)
        pose.shift+=beside*2*there*(1-away)
        if(!target)look({yaw:beside*1.15,pitch:.3},age,1.15+hold)
        // He thinks it is done. It is not.
        const caught=age-tuckSpring(hold)
        raiseBrows(.75*(smooth(caught,.08,.2)-smooth(caught,.75,1.1)))
        break
      }
      case 'pat': {
        const on=arrive(age/.34)*(1-smooth(age,.3+hold,.7+hold)), hit=patBeats.reduce((sum,b)=>sum+beat(age,b-.05,.05,.12),0)
        const lift=patBeats.reduce((sum,b)=>sum+beat(age,b-.24,.12,.12),0)
        put(0,{of:'chest',at:child?[-1,10,9.6+3.2*lift-.5*hit]:[-2,14,14.2+4.6*lift-.7*hit],by:'palm',fingers:[-1,-.18,.12],palm:[-.05,0,-1],elbow:[.9,-.6,.1],curl:open},on,[3,0,8])
        pose.lean-=.05*on
        pose.breath+=.5*hit
        pose.pitch+=.08*on
        raiseBrows(.4*on)
        break
      }
      case 'key': {
        // Pinch, turn, and a shiver through the seat when it catches.
        const on=arrive(age/.3)*(1-smooth(age,.3+hold,.65+hold)), turn=smooth(age,keyTurn-.08,keyTurn+.1)*(1-.45*smooth(age,keyTurn+.3+.3*hold,keyTurn+.42+.3*hold)), a=-1.05*turn
        lay(0,{of:'floor',at:place.key,by:'pinch',fingers:[.1,.05,1],palm:[Math.cos(a)*.9,Math.sin(a)*.9,0],elbow:[-.6,-1,-.2],curl:pinch},on,[-3,3,-4])
        if(on>.001)pose.key=turn
        pose.lean+=.05*on
        pose.pitch+=.07*on
        pose.breath+=.28*Math.sin(age*62)*(smooth(age,keyTurn+.1,keyTurn+.2)-smooth(age,keyTurn+.45,keyTurn+.9))
        break
      }
      case 'dip': {
        // Down with one finger, ow, out again, and shake it.
        const [x,y,z]=place.pot, down=smooth(age,0,dipTouch-.06)*(1-smooth(age,dipWhip-.06,dipWhip+.1)), out=smooth(age,dipWhip-.05,dipWhip+.1)*(1-smooth(age,.3+hold,.75+hold))
        const shake=Math.sin((age-dipWhip)*52)*(smooth(age,dipWhip+.08,dipWhip+.16)-smooth(age,hold-.05,hold+.2))
        put(0,{of:'floor',at:[x,y+6*(1-smooth(age,.3,dipTouch)),z],by:'tip',fingers:[-.05,-1,.28],palm:[-.2,-.2,-1],elbow:[1,.2,-.6],curl:[.8,.04,1,1,1]},smooth(age,.04,.46)*(1-smooth(age,dipWhip-.02,dipWhip+.12)))
        put(0,{of:'arm',at:[.26+.05*shake,-.12,.62],by:'wrist',fingers:[.75*shake-.2,.5,.8],palm:[-.8,-.3,.2],elbow:[1,-1,-.3],curl:[.6,.05,.6,.7,.75]},out,[0,4,-4])
        pose.lean+=(child?.35:.5)*down
        pose.drop+=(child?3:7)*down
        pose.fore-=(child?2:6)*down
        pose.pitch+=.2*down-.12*out
        raiseBrows(1.1*(smooth(age,dipTouch,dipTouch+.1)-smooth(age,hold+.1,hold+.5)))
        pose.roll+=.03*shake
        shut=Math.max(shut,.75*beat(age,dipWhip-.06,.06,.1))
        break
      }
    }
  }

  // Two fingers off the top of the wheel, one driver to another. Without a
  // wheel they go up beside his brow. Aron copies afi with the wrong two: the
  // first one is right, then he looks for the next and finds the little one.
  function greet(age:number,hold:number) {
    const up=smooth(age,0,.3)-smooth(age,.3+hold,.6+hold)
    if(pose.seat==='car' && place.drives && !child) {
      const {at:[x,y,z],r,tilt}=place.wheel, a=-.26
      lay(0,{of:'floor',at:[x+r*Math.sin(a),y+r*Math.cos(a)*Math.cos(tilt)+1.6,z+r*Math.cos(a)*Math.sin(tilt)-.2],by:'palm',
        fingers:[.06,1,.34],palm:[.05,-.34,1],elbow:[-.6,-1,-.1],curl:[.75,.02,.04,.92,.96]},up)
      pose.pitch+=.05*up
      return
    }
    const i=child?1:0, tip=beat(age,.24,.1,.3)
    const curl:Curl=child?[.9,.02,1,1,mix(1,.06,smooth(age,.3,.42))]:two
    put(i,{of:'arm',at:child?[.36,.5+.06*tip,.46]:[.34,.46+.07*tip,.5],by:'wrist',fingers:[.1+.22*tip,1,.1],palm:[-.12,-.1,1],elbow:[.9,-1,0],curl},up,[4,0,8])
    if(child && up>0)look({yaw:.62,pitch:.02},age-.3,.35,.35)
  }

  // Held, it points at the floor and is dark. Pointed at something it comes up,
  // clicks on, and clicks off again when the arm goes down.
  function torch(age:number,hold:number,target:{yaw:number,pitch:number}|undefined) {
    const i=outer, s=side(i), {seat}=pose
    if(!target) {
      const on=smooth(age,0,.01)*(1-smooth(age,hold,hold+.3))
      if(typeof seat==='number') {
        // On his knees, in both hands, at the floor.
        const down:V3=[0,-.62,.78], at:V3=[s*1.5,seat+(child?13.5:19),child?17:24]
        lay(i,{of:'floor',at,by:'fist',...gripping(down,[-s,.1,.35],s),elbow:[s,-.5,-.6],curl:around},on)
        lay(1-i,{of:'floor',at:[-s*2,at[1]+4.2,at[2]+3],by:'palm',fingers:[s*.75,-.45,.6],palm:[0,-1,-.4],elbow:[-s,-.5,-.6],curl:[.3,.35,.4,.42,.45]},on)
      } else if(seat==='car')put(i,{of:'chest',at:child?[6,17,16]:[8,22,22],by:'fist',...gripping([-.25,.75,.62],[-1,-.2,.3],1),elbow:[.9,-1,-.2],curl:around},on)
      else put(i,{of:'arm',at:[.16,-.9,.2],by:'wrist',...gripping([0,-.72,.7],[-1,-.1,.1],1),elbow:[.5,-.1,-1],curl:around},on)
      if(on>0)pose.torch={hand:i as 0|1,on:false,press:0}
      return
    }
    const up=arrive(age/torchUp)*(1-smooth(age,torchUp+hold+.06,torchUp+hold+.5)), lit=age>=torchClick && age<torchUp+hold
    const way={yaw:clamp(target.yaw,-1.2,1.2),pitch:target.pitch}, aim=aimed(way,1), [x,y,z]=aim
    // The fist lies round the barrel, with the thumb on the switch.
    lay(i,{of:'arm',level:true,at:[.1*s+.5*x,-.16+.55*y,.1+.62*z],by:'fist',...gripping(aim,[-s*z,-.15,s*x],s),elbow:[s*.7,-1,-.4],curl:around},up,[0,0,4])
    if(up>0)pose.torch={hand:i as 0|1,on:lit,press:beat(age,torchClick-.07,.06,.1)+beat(age,torchUp+hold-.06,.05,.1)}
  }

  /** The lock goes back under two fingers, waits until afi has let go, and springs out. */
  function tucked(age:number,hold:number) {
    const back=smooth(age,.52,.9), free=age-tuckSpring(hold)
    pose.lock=free<0?back:ring(free,17,3.4)*(free<2?1:0)
    pose.pitch-=.07*(smooth(age,.45,.7)-smooth(age,1+hold,1.4+hold))
    pose.eyePitch-=.16*(smooth(age,.3,.45)-smooth(age,1+hold,1.3+hold))
    pose.crest+=.6*ring(free,21,6)*Number(free>0)
  }

  if(passing)pose.face=passing
  // What the mouth does, the brows know.
  if(child) {
    if(pose.face==='oh')raiseBrows(.85)
    else if(pose.face==='grin')raiseBrows(.45)
  }
  // Boots that hang swing a little, but never when he is sad or careful.
  if(typeof pose.seat==='number' && (pose.face==='smile'||pose.face==='grin'))
    pose.boots=[.27+.25*Math.sin(idle*4.1),.27+.25*Math.sin(idle*4.1+2.5)]
  // A seat's tap: one small nod on top of whatever the scene asks for.
  if(nod) {
    const down=beat(tap,0,.14,.26)
    pose.pitch+=.21*down
    raiseBrows(.4*down)
    pose.crest-=.8*down
  }
  pose.lids=[Math.max(shut,pose.lids[0]),Math.max(shut,pose.lids[1])]
  pose.brows=[clamp(pose.brows[0],-1,1),clamp(pose.brows[1],-1,1)]
  if(place.hat)pose.hat=Math.max(1,pose.hat??1)
  return pose
}

/** A fist round a barrel that runs along `axis` and comes out at the thumb. */
function gripping(axis:V3,fingers:V3,s:number):{fingers:V3,palm:V3} {
  const [ax,ay,az]=axis, k=(fingers[0]*ax+fingers[1]*ay+fingers[2]*az)/(ax*ax+ay*ay+az*az)
  const [x,y,z]=[fingers[0]-k*ax,fingers[1]-k*ay,fingers[2]-k*az]
  return {fingers:[x,y,z],palm:[s*(y*az-z*ay),s*(z*ax-x*az),s*(x*ay-y*ax)]}
}
/** A direction as a vector, from an angle to his left and an angle down. */
function aimed({yaw,pitch}:{yaw:number,pitch:number},length:number):V3 {
  const flat=Math.cos(pitch)*length
  return [flat*Math.sin(yaw),-Math.sin(pitch)*length,flat*Math.cos(yaw)]
}
