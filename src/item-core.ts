import { tr } from './i18n'
import { impactVoice } from './impact-kit'
import { maxBlastRadius } from './item-seam'

// The items and weapons roster, its draw tables, hit classes and blast
// sizes. Pure data and maths: no three.js, no DOM, no race state. Circuits,
// the split HUD, the LAN validator and the arena read the same rules here.

export const itemKinds = ['bazooka','homing','gatling','mine','shockwave','shield','turbo','ride','firework',
  'egg','slurry','waffle','crane','ram','jumper','umbrella','balloon','elf','geyser',
  'balebomb','wave','jet'] as const
export type ItemKind = typeof itemKinds[number]
export const sharedKinds:readonly ItemKind[] = ['bazooka','homing','gatling','mine','shockwave','shield','turbo','ride','firework',
  'egg','slurry','waffle','crane','ram','jumper','umbrella','balloon','elf','geyser']
export const homeSpecials:Readonly<Record<string,ItemKind>> = {brekka:'balebomb', saebol:'wave', airport:'jet'}

// Each circuit deals the shared items plus its own special.
export function deckFor(trackId:string):readonly ItemKind[] {
  const special=homeSpecials[trackId]
  return special ? [...sharedKinds,special] : sharedKinds
}

const labels:Record<ItemKind,readonly [string,string,string,string]> = {
  bazooka: ['Bazooka','Basúka','Three rockets straight on','Þrjár flaugar beint áfram'],
  homing: ['Homing rocket','Eltiflaug','Chases the next car','Eltir næsta bíl'],
  gatling: ['Gatling','Boltabyssa','Pelt the car ahead','Dembdu boltum á næsta bíl'],
  mine: ['Mine','Tundurdufl','Lob ahead or drop behind','Kastaðu fram eða aftur'],
  shockwave: ['Shockwave','Hvellur','Blast everything nearby','Sprengdu allt í kring'],
  shield: ['Guard','Vörn','Block one hit','Verstu einu höggi'],
  turbo: ['Turbo','Túrbó','Surge ahead','Þjóttu fram úr'],
  ride: ['Rocket ride','Rakettureið','Ride back to the pack','Þeystu inn í hópinn'],
  firework: ['New Year rocket','Áramótaraketta','Fireworks over the leader','Flugeldar yfir forystubíl'],
  egg: ['Tractor egg','Traktorsegg','Roll it and see who hatches','Rúllaðu því og sjáðu hver kemur út'],
  slurry: ['Muck spreader','Mykjudreifari','Hold your nose behind!','Haldið fyrir nefið þarna aftur í!'],
  waffle: ['Waffle iron','Vöfflujárn','Bake the car ahead','Bakaðu næsta bíl'],
  crane: ['Magnet crane','Segulkrani','Lift the next car, drive under','Lyftu næsta bíl og aktu undir'],
  ram: ['Mechanical ram','Vélhrútur','Butts everybody ahead','Stangar alla á undan'],
  jumper: ['Woolly jumper','Lopapeysa','Everything bounces off','Allt skoppar af'],
  umbrella: ["Grandpa's umbrella",'Regnhlíf afa','Sends it back to them','Sendir allt til baka'],
  balloon: ['Balloon tractor','Blöðrutraktor','It takes the hit for you','Tekur höggið fyrir þig'],
  elf: ['Elf stone','Álfasteinn','Tiny: slip under them all','Agnarsmár: undir alla'],
  geyser: ['Hot spring','Goshver','Up, up and over','Upp, upp og yfir'],
  balebomb: ['Hay-bale bomb','Heyrúllubomba','Bowl it down the lane','Rúllaðu henni á undan þér'],
  wave: ['Wave','Alda','Surf, splash cars aside','Skolaðu bílunum burt'],
  jet: ['Afterburner','Þotuhreyfill','Boost with a jet wash','Aukakraftur, þotustrókur'],
}
// Pockets a driver carries items in. A press fires the front one.
export const pocketCount = 3
// What the automatic pick uses a kind for: an answer to a warning, a shot
// with a car in its sights, or speed on a clear road.
export const pickClass:Readonly<Record<ItemKind,'guard'|'attack'|'speed'>> = {
  bazooka:'attack', homing:'attack', gatling:'attack', mine:'attack', shockwave:'attack', firework:'attack',
  egg:'attack', slurry:'attack', waffle:'attack', crane:'attack', ram:'attack',
  jumper:'guard', umbrella:'guard', balloon:'guard', elf:'guard', geyser:'guard',
  balebomb:'attack', shield:'guard', turbo:'speed', ride:'speed', wave:'speed', jet:'speed',
}

export const itemName = (kind:ItemKind) => tr(labels[kind][0],labels[kind][1])
export const itemHint = (kind:ItemKind) => tr(labels[kind][2],labels[kind][3])

// ---- Hiti, the heat of a shot --------------------------------------------

// Each flame makes an attack reach 20 % further: its speed, its width and its
// blast. It never changes the reaction class, the lock, the immunity, the
// warning or what a hit costs, so every rule that protects a child holds.
export type Heat = 0|1|2|3
export const heatStep = .2, heatCap = 3
export const amp = (heat:number|undefined) => 1+heatStep*Math.min(heatCap,Math.max(0,heat ?? 0))
// What lights a flame, judged on the tick the shot leaves.
export interface Style {sliding:boolean; releaseTier:Heat; airborne:boolean; sog:boolean; caught:boolean}
export const heatFor = (s:Partial<Style>) =>
  Math.min(heatCap,(s.releaseTier || (s.sliding ? 1 : 0))+Number(!!s.airborne)+Number(!!s.sog)+Number(!!s.caught)) as Heat
// Attacks heat up. Vörn, Túrbó and Rakettureið never do.
export const heatKinds:readonly ItemKind[] = ['bazooka','homing','gatling','mine','shockwave','firework','egg','slurry','waffle','crane','ram','balebomb','wave','jet']
// The drift sparks' own colours: cyan, gold, pink.
export const heatColors:readonly [number,number,number,number] = [0,0x5de8ee,0xffc147,0xff83c8]
// A rival with no slide of its own lights a flame on this share of its shots
// in a loaded bend.
export const botSlideShare = {rookie:0, club:.15, pro:.35} as const

// HUD notices. Never "kill", "destroy" or "dead".
export const hitNotices = {
  direct: () => tr('Direct hit!','Hitti!'), flip: () => tr('Flipped!','Bylta!'), spin: () => tr('Spun!','Snerist!'),
} as const

export type ItemTier = 'common' | 'rare' | 'jackpot'
const rare:readonly ItemKind[] = ['homing','waffle','crane','ram','elf','geyser','balebomb','wave','jet']
export function tierOf(kind:ItemKind):ItemTier {
  if(kind==='ride' || kind==='firework') return 'jackpot'
  return rare.includes(kind) ? 'rare' : 'common'
}

// ---- Draw tables ---------------------------------------------------------

export const itemBuckets = ['lead','frontRun','pack','chase','recover','lastRun'] as const
export type ItemBucket = typeof itemBuckets[number]
export type ItemLane = 'help' | 'mix' | 'attack'

// Columns: the shared kinds in deck order, then the circuit's special. A share
// is a weight over its row's sum. The special weighs nothing off its home
// circuit. Nobody is dealt the jumper or the umbrella: they hide the car. In front
// there is little to throw and much to hide under; at the back the other way.
export const drawTables:Readonly<Record<ItemBucket,readonly number[]>> = {
  lead:     [ 3, 0, 2,13, 8,11, 4, 0, 0,   2,11, 0, 0, 0,   0,0,10, 5, 8, 6],
  frontRun: [ 3, 0, 1,15, 9,14, 0, 0, 0,   0,13, 0, 0, 0,   0,0,12, 3, 8, 0],
  pack:     [ 9, 7, 8, 5, 6, 5, 5, 0, 0,   8, 4, 6, 6, 7,   0, 0, 3, 4, 3, 6],
  chase:    [ 7,12, 5, 2, 3, 2,11, 4, 2,   7, 0, 9, 9, 8,   0, 0, 1, 5, 3, 4],
  recover:  [ 3,11, 2, 0, 1, 1,18,20, 8,   4, 0, 4, 5, 5,   0, 0, 0, 6, 4, 3],
  lastRun:  [ 6,13, 5, 3, 3, 3,15, 8, 3,   6, 0, 7, 7, 6,   0, 0, 1, 3, 2, 4],
}
// Cyan cogs favour help, gold a mixed roll and red attack. Every
// multiplier is at least one, so a lane never removes a possible prize.
export const laneBias:Readonly<Record<ItemLane,Partial<Record<ItemKind,number>>>> = {
  help: {shield:4, shockwave:3, turbo:3, ride:2, balloon:3, elf:2, geyser:2},
  mix: {},
  attack: {bazooka:4, homing:3, gatling:3, mine:2, firework:2, egg:3, slurry:2, waffle:2, crane:2, ram:3},
}
export const laneOf = (lateral:number):ItemLane => lateral<0 ? 'help' : lateral>0 ? 'attack' : 'mix'

// The selector the circuits already use: the leader and the near-finish
// run first, then a separated last place, last place and the pack.
export function bucketFor(rank:number, count:number, nearFinish:boolean, separatedLast:boolean):ItemBucket {
  if(rank===1) return nearFinish ? 'frontRun' : 'lead'
  return nearFinish ? 'lastRun' : separatedLast ? 'recover' : rank===count ? 'chase' : 'pack'
}

export const catchUpGates = {rideBehind:250, fireworkBehind:300} as const

export interface DrawSeat {
  deck:readonly ItemKind[]
  bucket:ItemBucket
  lane:ItemLane
  rank:number
  count:number
  // Metres behind the leader, zero for the leader.
  behindLeader:number
  separatedLast:boolean
  fireworkInFlight:boolean
  previous?:ItemKind|null
  // What the seat's other pockets hold.
  holding?:readonly string[]
}

// Gates come before weights. Neither catch-up item reaches the top half,
// and a leader with a guard in a pocket cannot bank a second one.
export function gateOpen(kind:ItemKind, seat:Omit<DrawSeat,'deck'|'bucket'|'lane'|'previous'>) {
  if(kind==='shield') return seat.rank!==1 || !seat.holding?.includes('shield')
  if(kind!=='ride' && kind!=='firework') return true
  if(seat.rank<=seat.count/2) return false
  return kind==='ride' ? seat.separatedLast || seat.behindLeader>=catchUpGates.rideBehind
    : seat.behindLeader>=catchUpGates.fireworkBehind && !seat.fireworkInFlight
}

// The base weight of a kind in a bucket and lane, before gates.
export function drawWeight(deck:readonly ItemKind[], bucket:ItemBucket, lane:ItemLane, kind:ItemKind) {
  if(!deck.includes(kind)) return 0
  const column=sharedKinds.indexOf(kind)
  const base=drawTables[bucket][column<0 ? sharedKinds.length : column]
  return base*(laneBias[lane][kind] ?? 1)
}

// What the reel may show for a seat: every kind with a weight in its bucket
// and lane. A guest builds the same list from the pickup event.
export function eligibleKinds(deck:readonly ItemKind[], bucket:ItemBucket, lane:ItemLane) {
  return deck.filter(kind=>drawWeight(deck,bucket,lane,kind)>0)
}

// roll is uniform in [0, 1). The previous prize is skipped when anything
// else can be drawn; a seat with nothing open falls back to the turbo.
export function drawItem(seat:DrawSeat, roll:number):ItemKind {
  const open=(skip:boolean)=>seat.deck.map(kind=>
    (skip && kind===seat.previous) || !gateOpen(kind,seat) ? 0 : drawWeight(seat.deck,seat.bucket,seat.lane,kind))
  let weights=open(true)
  let total=weights.reduce((a,b)=>a+b,0)
  if(!total){weights=open(false); total=weights.reduce((a,b)=>a+b,0)}
  if(!total) return 'turbo'
  let left=Math.min(Math.max(roll,0),1-1e-12)*total
  for(let i=0;i<seat.deck.length;i++) if((left-=weights[i])<0) return seat.deck[i]
  return seat.deck[weights.findLastIndex(w=>w>0)]
}

// ---- Hit reactions -------------------------------------------------------

export const reactionClasses = ['wobble','bounce','spin','flip'] as const
export type ReactionClass = typeof reactionClasses[number]
export const reactionPoses = ['shake','hop','spin','barrelRoll','frontFlip','hopSpin'] as const
export type ReactionPose = typeof reactionPoses[number]

export interface ReactionSpec {
  // Speed multiplier at the start; a pelt multiplies once per pelt.
  speed:number
  // Seconds of ignored drive input for an unassisted driver. Never assisted.
  lock:number
  pose:number
  // Sideways shove in metres, [min, max].
  shove:readonly [number,number]
  immunity:number
}
export const reactionSpec:Readonly<Record<ReactionClass,ReactionSpec>> = {
  wobble: {speed:.985, lock:0, pose:.25, shove:[0,0], immunity:0},
  bounce: {speed:.85, lock:0, pose:.45, shove:[1.5,3], immunity:1},
  spin: {speed:.6, lock:.55, pose:.9, shove:[0,1], immunity:2.5},
  flip: {speed:.4, lock:.9, pose:1.2, shove:[0,0], immunity:2.5},
}
// A tractor shrugs off a hit: heavy vehicles take this share of the lock,
// so the slowest Massey can still win Pro. I12 re-tunes it against the sweep.
export const heavyLock = .7
export const lockFor = (reaction:ReactionClass, assisted:boolean, heavy=false) =>
  assisted ? 0 : reactionSpec[reaction].lock*(heavy ? heavyLock : 1)
// Assisted drivers lose 0.55 of the speed an unassisted driver loses.
export const assistedLoss = .55

// A Massey shows its driver and the Surtur 900 its rider. Those vehicles
// never go upside down.
export const exposedSeat = (carId:string) => carId.startsWith('massey') || carId==='motorbike'

// Blast sizes in metres: the core takes the item's strongest class, the
// radius the edge class, and the fringe a wobble.
export interface BlastSize {radius:number; core:number; fringe:number; size:'S'|'M'|'L'}
export const blastSizes:Readonly<Partial<Record<ItemKind,BlastSize>>> = {
  bazooka: {radius:4, core:0, fringe:4, size:'M'},
  homing: {radius:4, core:0, fringe:4, size:'M'},
  mine: {radius:5, core:2.2, fringe:5, size:'L'},
  shockwave: {radius:9, core:5, fringe:12, size:'L'},
  firework: {radius:7, core:0, fringe:7, size:'L'},
  geyser: {radius:5, core:2.4, fringe:5, size:'M'},
  balebomb: {radius:6, core:2.2, fringe:6, size:'L'},
}
// The bale bomb draws an L blast but sounds as an M boom (decision §2.7, §2.8).
const boomSound:Partial<Record<ItemKind,'M'|'L'>> = {balebomb:'M'}
// A rocket that bursts on the road edge bounces cars this close.
export const edgeBurst = 2.5
// Hvellur removes every projectile this close.
export const shockwaveClear = 12
export const directFlip = .9
export const peltsToSpin = {unassisted:8, assisted:12} as const
export function blastRadius(kind:ItemKind, scale=1) {return Math.min(maxBlastRadius,(blastSizes[kind]?.radius ?? 0)*scale)}

export interface HitContext {
  // The projectile burst on the road edge rather than on the car.
  edge?:boolean
  // Pelts landed on this car in the current burst.
  pelts?:number
  // The car is the item's own target, such as the leader under a New Year rocket.
  target?:boolean
  // The shot's flames: every distance below grows with them, no class does.
  heat?:number
}
export interface Reaction {reaction:ReactionClass|null; pose:ReactionPose|null}

// The class follows the item and how close the car was. Severity never
// changes it. offset is metres from the blast centre, or from the rocket's
// line on a direct hit.
export function reactionFor(kind:ItemKind, offset:number, assisted:boolean, exposed:boolean, hit:HitContext={}):Reaction {
  const reaction=reactionClass(kind,Math.abs(offset)/amp(hit.heat),assisted,hit)
  return {reaction,pose:reaction && poseFor(kind,reaction,exposed)}
}

function reactionClass(kind:ItemKind, offset:number, assisted:boolean, hit:HitContext):ReactionClass|null {
  switch(kind) {
    case 'bazooka':
      if(hit.edge) return offset<=edgeBurst ? 'bounce' : null
      // An assisted target is spun instead of flipped (Opus card 1).
      return offset<=directFlip && !assisted ? 'flip' : 'spin'
    case 'homing':
      if(offset>blastSizes.homing!.radius) return null
      return assisted ? 'spin' : 'flip'
    case 'gatling': return (hit.pelts ?? 1)>=peltsToSpin[assisted?'assisted':'unassisted'] ? 'spin' : 'wobble'
    case 'egg':
    case 'waffle':
    case 'crane':
    case 'ram':
    case 'umbrella': return assisted ? 'spin' : 'flip'
    // Close to the spreader it is a wall, further out a shower.
    case 'slurry': return offset<=11 && !assisted ? 'spin' : 'bounce'
    case 'jumper':
    case 'balloon': return 'bounce'
    case 'geyser': {
      const blast=blastSizes.geyser!
      return offset<=blast.core ? assisted ? 'spin' : 'flip' : offset<=blast.radius ? 'bounce' : null
    }
    case 'mine':
    case 'balebomb': {
      const blast=blastSizes[kind]!
      return offset<=blast.core ? 'flip' : offset<=blast.radius ? 'bounce' : null
    }
    case 'shockwave': {
      const blast=blastSizes.shockwave!
      return offset<=blast.core ? 'spin' : offset<=blast.radius ? 'bounce' : offset<=blast.fringe ? 'wobble' : null
    }
    case 'firework':
      if(hit.target) return assisted ? 'bounce' : 'flip'
      return offset<=blastSizes.firework!.radius ? 'bounce' : null
    case 'ride':
    case 'wave': return 'bounce'
    case 'jet': return assisted ? 'bounce' : 'spin'
    case 'shield':
    case 'elf':
    case 'turbo': return null
  }
}

export function poseFor(kind:ItemKind, reaction:ReactionClass, exposed:boolean):ReactionPose {
  if(reaction==='wobble') return 'shake'
  if(reaction==='bounce') return 'hop'
  if(reaction==='spin') return 'spin'
  if(exposed) return 'hopSpin'
  return kind==='mine' || kind==='balebomb' || kind==='egg' || kind==='geyser' ? 'frontFlip' : 'barrelRoll'
}
export const invertingPoses:readonly ReactionPose[] = ['barrelRoll','frontFlip']

// ---- Palette -------------------------------------------------------------

export interface PaletteRow {
  // Banded fire, hottest first, ending in soot.
  fire:readonly string[]
  sparks:readonly string[]
  confetti:readonly string[]
  // Colours drawn additively. The arena keeps them to white and cyan.
  additive:readonly string[]
}
export const arenaGold = '#FFC61A'
export const ItemPalette:Readonly<{circuit:PaletteRow, arena:PaletteRow}> = {
  circuit: {
    fire: ['#FFFFFF','#FFD84A','#FF8A22','#E83A1E','#3A2E2A'],
    sparks: ['#FFFFFF','#FFCA44','#FF8A22'],
    confetti: ['#5DE8EE','#FFCA44','#FF4C25','#C4FF6A','#FF5FD0','#FFFFFF'],
    additive: ['#FFFFFF','#FFD84A','#FFCA44','#FF8A22'],
  },
  // Every colour and every in-between point stays clear of the arena's gold.
  arena: {
    fire: ['#FFFFFF','#FFF2C2','#FF7A3C','#F0481E','#2B2D3A'],
    sparks: ['#FFFFFF','#50DFFF','#FF4FB0','#B58CFF'],
    confetti: ['#FFFFFF','#50DFFF','#FF4FB0','#B58CFF'],
    additive: ['#FFFFFF','#50DFFF'],
  },
}

// ---- Camera and sound per moment (impacts.emit) --------------------------

export type ImpactMoment = 'smash' | 'launch' | 'pop' | 'boomM' | 'boomL' | 'bounce' | 'spin' | 'flip' | 'touchdown' | 'pelt'
export interface ImpactEmit {
  kind:'boom' | 'crash' | 'landing'
  intensity:number
  // False when another emit for the same moment already sounds.
  audio:boolean
  shake?:number
  punch?:number
  kick?:number
  // Booms fall off with distance in the world; seat moments do not.
  world?:boolean
}
export const impactEmits:Readonly<Record<ImpactMoment,ImpactEmit>> = {
  smash: {kind:'crash', intensity:.2, audio:false, shake:.08, punch:2},
  launch: {kind:'boom', intensity:.3, audio:true, shake:.1, kick:.25},
  pop: {kind:'boom', intensity:.2, audio:true, world:true},
  boomM: {kind:'boom', intensity:.85, audio:true, world:true, punch:3},
  boomL: {kind:'boom', intensity:1, audio:true, world:true, punch:3},
  bounce: {kind:'crash', intensity:.5, audio:false, shake:.2},
  spin: {kind:'crash', intensity:.5, audio:false, shake:.35},
  flip: {kind:'crash', intensity:.5, audio:false, shake:.55},
  touchdown: {kind:'landing', intensity:.5, audio:true},
  pelt: {kind:'crash', intensity:.1, audio:false, shake:.03},
}
// A hot launch is louder and kicks harder on the seat that fired it.
export const hotLaunch = (heat:number):ImpactEmit => heat ? {...impactEmits.launch, intensity:.3+.1*heat, shake:.1+.03*heat, kick:.25+.08*heat}
  : impactEmits.launch
export const popIntensity = {min:.15, max:.3} as const
export const peltShakeCap = .2
export const peltEmitsPerSecond = 10
// The camera punch of a boom reaches this far.
export const boomPunchReach = 12
// A boom the local seat caused is heard from no farther than this.
export const localBoomReach = 40
export const boomMoment = (kind:ItemKind):ImpactMoment => {
  const size=boomSound[kind] ?? blastSizes[kind]?.size
  return size==='L' ? 'boomL' : size==='M' ? 'boomM' : 'pop'
}
export function boomDistance(distance:number, causedByLocalSeat:boolean) {
  return causedByLocalSeat ? Math.min(distance,localBoomReach) : distance
}
// A quiet blast sounds 6 dB down (§2.6): the intensity whose impact gain is
// half the full one, as far as the quietest impact allows. TrackPowers and
// the weapon shows share this one rule.
export function quieter(intensity:number) {
  const target=impactVoice('boom',intensity).gain/2
  let lo=0,hi=intensity
  for(let i=0;i<24;i++){
    const mid=(lo+hi)/2
    if(impactVoice('boom',mid).gain>target)hi=mid
    else lo=mid
  }
  return Math.max(.01,hi)
}

// ---- Host events ---------------------------------------------------------

// What a host tick tells the presentation and other modes. Radii are metres.
export type ItemHostEvent =
  | {type:'blast', x:number, z:number, radius:number, owner:number, kind:ItemKind}
  | {type:'shot', x:number, z:number, dx:number, dz:number, owner:number, kind:ItemKind}
  | {type:'carHit', victim:number, owner:number, kind:ItemKind, strength:number}
