import type { ReactionClass } from './item-core'

// What a hit does with a car. Not up and down: a true arc in the direction the
// blow came from, turning about the axis such a blow gives it, down on two
// wheels, a bounce or two, a skid, and on its way again facing forwards.
//
// Everything here follows from the mark of the hit and the seconds since, so
// the race, the second screen, the replay and a guest far away all see the same
// flight. The race reads how high it is (others pass underneath), how far it is
// thrown and when it comes down; the picture reads the turns.
// Pure maths: no three.js, no race state.

export const flightPoses = ['sideRoll','corkscrew','endOver','noseOver','vault','cartwheel','blown','sky','whirl','toss','hoist','waffle','soar'] as const
export type FlightPose = typeof flightPoses[number]
export const isFlight = (pose:string):pose is FlightPose => (flightPoses as readonly string[]).includes(pose)

export interface FlightMark {
  kind:ReactionClass
  pose:string
  // An assisted driver: lower, shorter, and the wheel stays his.
  soft:boolean
  // The way it is thrown across the road: 1 to the right.
  side?:-1|1
  // How hard, about 1.
  power?:number
  // 0 to 255. No two flights are quite alike.
  seed?:number
}

interface Shape {
  // Metres at the top, and thrown across the road.
  height:number
  across:number
  // Whole turns: some seeds get the second number.
  turns:readonly [number,number]
  // The axis it turns about, x to the right, y up, z back, for a car thrown to the right.
  // A positive turn about x lifts the nose; about y it turns left; about z the right side rises.
  axis:readonly [number,number,number]
  // Radians still to go when the first wheels touch.
  short:number
}
const shapes:Readonly<Record<FlightPose,Shape>> = {
  // Swept off sideways: over the shoulder it goes.
  sideRoll:  {height:2.7, across:6.0, turns:[1,2], axis:[.12,-.10,-1],   short:.42},
  // Out of a slide the tail comes round as it rolls.
  corkscrew: {height:3.3, across:4.4, turns:[1,2], axis:[-.30,-.75,-1],  short:.38},
  // From under the nose: over backwards.
  endOver:   {height:4.5, across:1.8, turns:[1,2], axis:[1,.10,-.14],    short:.30},
  // From behind: the tail goes over the roof.
  noseOver:  {height:3.5, across:2.4, turns:[1,1], axis:[-1,-.12,-.20],  short:.30},
  // The same with somebody close in front: right over him.
  vault:     {height:4.2, across:1.0, turns:[1,1], axis:[-1,0,-.28],     short:.26},
  cartwheel: {height:3.7, across:4.6, turns:[2,2], axis:[-.62,-.42,-.80],short:.44},
  // Leaves in the wind: flat round and round, and far.
  blown:     {height:1.7, across:6.4, turns:[2,2], axis:[.10,-1,-.20],   short:.5},
  // A New Year rocket goes off under the leader.
  sky:       {height:7.6, across:2.2, turns:[2,3], axis:[.55,-.85,-.55], short:.34},
  // Somebody sits in the open: he stays the right way up, like a spinning top.
  whirl:     {height:3.1, across:4.6, turns:[2,3], axis:[0,-1,0],        short:.7},
  toss:      {height:1.05,across:3.2, turns:[0,0], axis:[.10,-.45,-1],   short:0},
  // Hanging from a magnet, then let go.
  hoist:     {height:4.7, across:0,   turns:[0,0], axis:[.45,0,-1],      short:0},
  // Baked flat, and popping up again.
  waffle:    {height:1.3, across:0,   turns:[0,0], axis:[1,0,0],         short:0},
  // Carried up by the hot spring, and enjoying it.
  soar:      {height:9.5, across:0,   turns:[1,1], axis:[0,-.35,-1],     short:.12},
}
// The road pulls harder than the earth does, or everybody would wait for the landing.
export const flightPull = 15
// A little longer at the top than a parabola.
const hang = 2.3
const airOf = (height:number) => 2*Math.sqrt(2*height/flightPull)
/** Whoever is hit is on his way down after a second and a half, however hard the blow. */
export const longestFlight = 1.5
const highest = flightPull*longestFlight**2/8
/** And nobody is hit again within so many seconds of a blow. */
export const mercy = 3
export const softHeight = .62

const lot = (seed:number, k:number) => {
  let n=Math.imul(seed+1,0x9e3779b1)^Math.imul(k+7,0x85ebca6b)
  n=Math.imul(n^n>>>15,0x2c1b3c6d)
  n=Math.imul(n^n>>>12,0x297a2d39)
  return ((n^n>>>15)>>>0)/4294967296
}

export interface Flight {
  readonly height:number
  // Seconds in the air, then of the two bounces, and until it stands.
  readonly air:number
  readonly first:number
  readonly second:number
  readonly length:number
  // Seconds without the wheel, and metres across the road.
  readonly lock:number
  readonly across:number
  readonly turn:number
  readonly short:number
  readonly axis:readonly [number,number,number]
  readonly side:-1|1
}
const flights = new Map<number,Flight>()
/** The whole flight behind a mark, worked out once. */
export function flightOf(mark:FlightMark):Flight|undefined {
  const index=flightPoses.indexOf(mark.pose as FlightPose)
  if(index<0)return
  const side=mark.side ?? 1, seed=(mark.seed ?? 0)&255, power=Math.round(clamp(mark.power ?? 1,.4,1.6)*50)
  const key=((index*4+(mark.soft ? 2 : 0)+(side>0 ? 1 : 0))*4+['wobble','bounce','spin','flip'].indexOf(mark.kind))*256*128+seed*128+power
  const known=flights.get(key)
  if(known)return known
  const shape=shapes[mark.pose as FlightPose], strong=power/50
  // A spin goes lower than a flip in the same shape.
  const low=(mark.pose==='whirl' && mark.kind==='spin' ? .55 : 1)*(mark.soft && mark.pose!=='soar' ? softHeight : 1)
  const wish=shape.height*low*strong*(.92+.16*lot(seed,1))
  const height=mark.pose==='soar' ? wish : Math.min(wish,mark.pose==='hoist' ? 3.15 : highest)
  const air=mark.pose==='hoist' ? hoistTime.hang+Math.sqrt(2*height/flightPull) : mark.pose==='waffle' ? (mark.soft ? waffleTime.soft : waffleTime.flat)+airOf(height) : airOf(height)
  const b1=Math.min(.72,mark.pose==='soar' ? .35 : .17*height), b2=.27*b1
  const first=airOf(b1), second=airOf(b2), length=air+first+second+.30
  const many=lot(seed,2)<.38 && !mark.soft ? shape.turns[1] : shape.turns[0]
  // No two blows meet the car at quite the same spot.
  const wild=shape.turns[0] && mark.pose!=='whirl' ? .20 : 0
  const [x,y,z]=[shape.axis[0]+wild*(lot(seed,3)-.5)*2,(shape.axis[1]+wild*(lot(seed,4)-.5)*2)*side,(shape.axis[2]+wild*(lot(seed,5)-.5)*2)*side]
  const size=Math.hypot(x,y,z)
  const lock=mark.soft || mark.kind==='bounce' || mark.kind==='wobble' ? 0 : mark.pose==='waffle' ? .9 : mark.kind==='flip' ? air+.62*first : air*.86
  const flight:Flight={height,air,first,second,length,lock,turn:2*Math.PI*many,short:shape.short,axis:[x/size,y/size,z/size],side,
    across:shape.across*(mark.soft ? .55 : 1)*(.8+.2*strong)*(.85+.3*lot(seed,6))}
  if(flights.size>4000)flights.clear()
  flights.set(key,flight)
  return flight
}
// Seconds until the magnet lets go, and that a waffle stays flat.
export const hoistTime={up:.38, hang:.95} as const
export const waffleTime={flat:2.1, soft:1.5} as const
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const ease=(u:number)=>u<=0 ? 0 : u>=1 ? 1 : u*u*(3-2*u)
const arc=(u:number)=>u<=0 || u>=1 ? 0 : 1-Math.abs(2*u-1)**hang

/** Metres under its wheels, the turn itself left out. */
export function flightLift(mark:FlightMark, elapsed:number) {
  const f=flightOf(mark)
  if(!f || !(elapsed>=0) || elapsed>=f.length)return 0
  if(elapsed<f.air){
    if(mark.pose==='hoist')return elapsed<hoistTime.hang ? f.height*ease(elapsed/hoistTime.up)
      : f.height*(1-((elapsed-hoistTime.hang)/(f.air-hoistTime.hang))**2)
    if(mark.pose==='waffle'){
      const flat=mark.soft ? waffleTime.soft : waffleTime.flat
      return f.height*arc((elapsed-flat)/(f.air-flat))
    }
    return f.height*arc(elapsed/f.air)
  }
  const b1=flightPull*f.first*f.first/8, b2=flightPull*f.second*f.second/8, s=elapsed-f.air
  return s<f.first ? b1*arc(s/f.first) : b2*arc((s-f.first)/f.second)
}
/** When it touches the road: the seconds of the three blows, hardest first. */
export const touchdowns=(f:Flight):readonly [number,number,number]=>[f.air,f.air+f.first,f.air+f.first+f.second]
/** How hard each of them is, 0 to 1. */
export const blows:readonly number[]=[1,.45,.18]

export interface FlightFrame {
  lift:number
  // Turned by so much about this axis of the car.
  angle:number
  x:number; y:number; z:number
  // The skid afterwards.
  yaw:number
  // Pressed into its springs, 0 to about .2; a waffle .86; below 0 it is stretched.
  squash:number
}
export const flightStill=():FlightFrame=>({lift:0,angle:0,x:0,y:1,z:0,yaw:0,squash:0})
// Half a car, and how high its middle is: no corner of it goes into the road.
const half=[.93,.68,2.18] as const
export const flightCentre=.72

/** The picture of a flight. It ends as it began: on four wheels, nose forwards. */
export function flightFrame(mark:FlightMark, elapsed:number, out:FlightFrame=flightStill()):FlightFrame {
  const f=flightOf(mark)
  out.lift=out.angle=out.yaw=out.squash=0
  if(!f || !(elapsed>=0) || elapsed>=f.length)return out
  const [x,y,z]=f.axis, s=elapsed-f.air, rest=f.length-f.air
  out.x=x;out.y=y;out.z=z
  out.lift=flightLift(mark,elapsed)
  if(f.turn){
    const u=elapsed/f.air
    // Free in the air it turns evenly. What is left when it touches it rocks out on its springs.
    out.angle=s<0 ? (f.turn-f.short)*(1.10*u-.10*u*u) : f.turn-f.short*Math.exp(-4.6*s)*Math.cos(8.5*s)*(1-s/rest)
  }else if(mark.pose==='toss'){
    const u=elapsed/f.length
    out.angle=.52*Math.sin(Math.PI*Math.min(1,elapsed/f.air))*Math.exp(-1.2*u)+.13*Math.sin(17*elapsed)*(1-u)**2
  }else if(mark.pose==='hoist'){
    // It swings under the magnet, and drops nose first.
    const hung=elapsed<hoistTime.hang ? 1 : Math.max(0,1-(elapsed-hoistTime.hang)/(f.air-hoistTime.hang))
    out.angle=.26*Math.sin(7.5*elapsed+f.side)*ease(elapsed/.3)*hung+(s>0 ? .07*Math.sin(17*s)*(1-s/rest)**2 : 0)
  }else if(mark.pose==='waffle'){
    const flat=mark.soft ? waffleTime.soft : waffleTime.flat, pop=elapsed-flat
    out.squash=pop<0 ? .87*Math.min(1,elapsed/.06)+.05*Math.sin(23*elapsed)*Math.exp(-5*elapsed) : .87*Math.exp(-15*pop)*Math.cos(19*pop)
    out.angle=pop>0 && s<0 ? .22*Math.sin(Math.PI*pop/(f.air-flat)) : 0
  }
  if(s>0){
    // The tail comes round, once each way, while the tyres look for the road.
    if(mark.pose!=='soar' && mark.pose!=='hoist' && mark.pose!=='waffle')out.yaw=-f.side*(mark.pose==='toss' ? .16 : .42)*Math.sin(Math.PI*2*s/rest)*(1-s/rest)
    for(let i=0,at=0;i<3;at+=i ? f.second : f.first,i++){
      const since=s-at
      if(since>=0)out.squash=Math.max(out.squash,.17*blows[i]*Math.exp(-13*since)*Math.min(1,since/.025))
    }
  }
  if(out.angle){
    // Down on two wheels, or on a corner of its roof: it stands on its lowest point.
    const c=Math.cos(out.angle), n=Math.sin(out.angle)
    out.lift=Math.max(out.lift,Math.abs(y*x*(1-c)+z*n)*half[0]+Math.abs(c+y*y*(1-c))*half[1]+Math.abs(y*z*(1-c)-x*n)*half[2]-flightCentre)
  }
  return out
}

/** The fastest it may go meanwhile, as a share of what it had: nobody hurries as a waffle. */
export const flightPace=(mark:Pick<FlightMark,'pose'|'soft'>)=>mark.pose==='hoist' ? (mark.soft ? .62 : .5) : mark.pose==='waffle' ? (mark.soft ? .8 : .62) : 1

// ---- Which flight ----------------------------------------------------------

export interface Blow {
  kind:ReactionClass
  // The item's name: rocket, mine, horn.
  item:string
  // Metres from the car to what hit it: ahead of it, and to its right.
  ahead:number
  right:number
  // Steering into a slide: -1 or 1.
  sliding:number
  // Metres to somebody close in front in the same lane, or Infinity.
  close:number
  // Metres of road on its left and on its right.
  room:readonly [number,number]
  // A driver everybody can see sits upright.
  exposed:boolean
  soft:boolean
  // In a loop, or under a roof: there is no room to fly.
  confined?:boolean
  seed:number
  heat?:number
  // The flight this car, or this road, saw last.
  last?:string
}
// What comes from below and in front lifts the nose.
const under=['mine','balebomb','egg','geyser'], winds=['shockwave','wave','jet','ride','slurry']

/** The right flight for a blow. The same blow always flies the same way. */
export function chooseFlight(b:Blow):FlightMark {
  const roll=lot(b.seed,11)
  // Away from the blow; from dead behind to where there is more road, or the way it slides.
  const away=Math.abs(b.right)>.22 ? -Math.sign(b.right) : b.sliding || (b.room[1]-b.room[0]>1.5 ? 1 : b.room[0]-b.room[1]>1.5 ? -1 : roll<.5 ? -1 : 1)
  let side:-1|1=away<0 ? -1 : 1
  // Nobody is thrown at a wall that is already beside him.
  if(b.room[side>0 ? 1 : 0]<1.6 && b.room[side>0 ? 0 : 1]>3)side=side>0 ? -1 : 1
  const wish:FlightPose[]=[]
  if(b.item==='waffle')wish.push('waffle')
  else if(b.item==='crane')wish.push('hoist')
  else if(b.kind==='bounce' || b.confined)wish.push('toss')
  else if(b.exposed)wish.push('whirl')
  else if(b.item==='firework' && b.kind==='flip')wish.push('sky')
  else if(winds.includes(b.item))wish.push('blown','corkscrew')
  else if(b.kind==='spin')wish.push(...(Math.abs(b.right)>.5 ? ['sideRoll','blown','corkscrew'] as const : ['blown','corkscrew','cartwheel'] as const))
  else if(b.sliding && !under.includes(b.item))wish.push('corkscrew','cartwheel')
  else if(under.includes(b.item) || b.ahead>.8)wish.push(...(Math.abs(b.right)>1 ? ['sideRoll','cartwheel'] as const : ['endOver','cartwheel'] as const))
  else if(b.close<17)wish.push('vault','noseOver')
  else if(Math.abs(b.right)>.55)wish.push('sideRoll','cartwheel')
  else wish.push(...(roll<.4 ? ['noseOver','cartwheel'] as const : roll<.75 ? ['cartwheel','noseOver'] as const : ['corkscrew','noseOver'] as const))
  const pose=wish[0]===b.last && wish.length>1 ? wish[1] : wish[0]
  return {kind:b.kind,pose,soft:b.soft,side,power:Math.round((1+.09*(b.heat ?? 0))*(b.kind==='spin' && pose!=='blown' && pose!=='whirl' ? .74 : 1)*50)/50,seed:b.seed&255}
}

// ---- What it costs ----------------------------------------------------------

export interface HitCost {
  // Speed left at the blow, and of that when it comes down.
  blow:number
  landing:number
  // Nobody touches him from the blow until so long after he stands again.
  shelter:number
}
export const hitCost:Readonly<Record<ReactionClass,HitCost>> = {
  wobble:{blow:.985,landing:1,shelter:0},
  bounce:{blow:.80,landing:.93,shelter:.7},
  spin:{blow:.62,landing:.70,shelter:1.1},
  flip:{blow:.58,landing:.45,shelter:1.3},
}
