import { catchWindow, glove, hitch, trailable, rearBlock } from './item-hitch'
import { promote, shotStyle, sparkTime, styleTag, wakeLeader, wakeTime, type Launch } from './item-style'
import { airstrip, runwayFraction } from './airstrip'
import { isDescent } from './descent'
import { chooseFlight, flightLift, flightOf, flightPace, hitCost, mercy, type FlightPose } from './item-flight'
import { extraRoom, vergeEdge } from './open-verges'
import { tr } from './i18n'
import { itemBehaviours, keepShot, shotItem, showsWeapon, spendShot, type ItemBehaviour, type ItemHost, type StrikeOptions } from './item-behaviours'
import { amp, botSlideShare, bucketFor, deckFor, drawItem, drawWeight, exposedSeat, heatFor, heatKinds, itemHint as weaponHint, itemName as weaponName, laneOf, poseFor, reactionSpec, tierOf,
  pickClass, pocketCount, type DrawSeat, type ItemBucket, type Heat, type ItemKind as WeaponKind, type ItemTier, type ReactionClass } from './item-core'
import { carHalf, flames, maxPelts, running, shotHeight, stopRunning, warningTime } from './item-seam'
import { circuitDeck, itemKinds, practiceItemKinds, type LegacyKind } from './item-legacy'
import { makePocket, SeatItems, type Pocket, type Running } from './item-rack'
import { elfSize } from './item-elf'
import { revealTime, slam } from './item-reveal'
import { courseCard } from './course-cards'
import { firstRaceRow, nearestRow, raceRows, rowAfter, type RaceRow } from './race-rows'
import { isAirborne, jumpLip, rampArcs } from './race-jumps'
import { inRaceLoop } from './race-loops'
import { raceStunts } from './race-stunts'
import { poseLength, type ReactionMark } from './reaction-pose'
import { scorch } from './scars'
import { pieceKinds } from './set-piece'
import { isRacingTrack } from './tracks'
import type { Drive, Racer, Track, TrackFrame } from './types'

export { canAimBack, defensive } from './item-behaviours'
export { itemKinds, practiceItemKinds, type LegacyKind }
// A held prize: today's eleven, or a v2 weapon from the roster.
export type ItemKind = LegacyKind | WeaponKind
// Today's thrown prizes take the v2 reaction classes [design].
export const legacyReaction:Readonly<Partial<Record<ItemKind,ReactionClass>>> = {bale:'flip',tyre:'spin',parcel:'bounce',oil:'wobble'}

// One reveal length for every seat. A press during the reel slams it.
const reveal=revealTime
// The Training Ground awards fixed prizes, so it keeps a short settle
// timed to its lessons until those lessons move to the new roster.
export const practiceReveal=.55
export const itemTime = {rolling:reveal,buffer:reveal,autoUse:4,turbo:2.2,shield:7,magnet:8,pad:1.2,slow:1.1,slip:.9,hit:.48,immune:2.5,warning:warningTime,
  spring:1.1,wool:.85,woolGuard:10,wave:2.5,waveMagnet:4,jet:3.1} as const
export const baleTime = {life:6.4,launch:.55,dodge:.5} as const
export const oilTime = {life:12,prime:.75} as const
export const parcelTime = {life:9,cast:.85,prime:.4} as const
const parcelSpeed=(speed:number)=>Math.max(72,speed+51)
const halfLength=carHalf.length, halfWidth=carHalf.width, tyreHalfWidth=1.35
export const oilFootprint = {halfLength,halfWidth} as const
const magnetRange=24
const shoveRate=8
const padLength=30
const padCatch=.04
const minimumBoostRadius=48
const waitingForTarget=.01
// Items that may run on one seat at once.
const maxRunning=3
// Pockets a rival may fill. A Rookie rival keeps one.
const botPockets={rookie:1,club:2,pro:3} as const
// Seconds between uses from two pockets, so a full rack never goes in one
// frame; between two automatic picks; the pause in them after a driver's own
// switch; and how much later a twin cog's second reel starts.
export const rackTime={gap:.5,pick:.5,manual:3,twin:.35} as const
const roomToBoost=120
const thirdCopyChance=.17
// v² times curvature in m/s² from which a rival counts as in a bend, the
// metres a child gets between them and a rival's hot shot, and the seconds
// the one-button child sees a new prize before the game fires it in a slide.
const bendLoad=4, childRoom=60, onShow=.8
const proLeaderBonus=1.1
const recoveryTime=6.5
// While only the corner assist brakes a local assisted Rookie seat, each
// strip and each item boost keeps this much time for the same push after.
const assistHold=.25

const labels:Record<LegacyKind,readonly [string,string,string,string]> = {
  bale: ['Hay bale','Heyrúlla','Chase the next car','Eltu næsta bíl'],
  tyre: ['Spare tyre','Varadekk','Bounce off edges','Skoppar milli kanta'],
  oil: ['Oil slick','Olía','Drop behind you','Skildu eftir hálku'],
  turbo: ['Turbo','Túrbó','Surge ahead','Þjóttu fram úr'],
  shield: ['Guard','Vörn','Block one hit','Verstu einu höggi'],
  magnet: ['Magnet','Segull','Attract items','Dragðu til þín hluti'],
  spring: ['Spring','Gormur','Break free and dash','Losnaðu og gefðu í'],
  parcel: ['Parcel','Pakki','Slow the next car','Hægðu á næsta bíl'],
  wool: ['Woolly guard','Ullarvörn','Block and boost','Verstu og gefðu í'],
  wave: ['Wave','Alda','Surf and attract items','Þjóttu með segul'],
  jet: ['Afterburner','Þotuhreyfill','Get a bigger boost','Fáðu aukakraft'],
}
// A kind both rosters name reads as the weapon once one is registered,
// except on a legacy deck (Training), which keeps today's label.
const legacyLabel = (id:ItemKind):id is LegacyKind => Object.hasOwn(labels,id)
const todays = (id:ItemKind, legacyDeck:boolean):id is LegacyKind => legacyLabel(id) && !showsWeapon(id,legacyDeck)
export const itemName = (id:ItemKind, legacyDeck=false) => todays(id,legacyDeck) ? tr(labels[id][0],labels[id][1]) : weaponName(id as WeaponKind)
export const itemHint = (id:ItemKind, legacyDeck=false) => todays(id,legacyDeck) ? tr(labels[id][2],labels[id][3]) : weaponHint(id as WeaponKind)

export interface ItemGate {
  kind:'crate'|'pad'|'mud'
  distance:number
  lateral:number
  width:number
  length:number
  cooldown:number
  // Twin cogs at forks give two prizes when both fit.
  twin?:true
}
export interface PracticeRow {
  distance:number
  prize:ItemKind|'pad'
  bonus?:boolean
}
// Today's thrown prizes. A weapon names its own shot kinds.
export type ShotKind = 'bale'|'tyre'|'oil'|'parcel'|(string & {})
export interface ItemShot {
  // The host's serial, stable across frames for trails, loops and sampling.
  id?:number
  kind:ShotKind
  owner:number
  target:number
  distance:number
  lateral:number
  speed:number
  sideSpeed:number
  life:number
  // The flames it left with; each adds 20 % to its reach (amp).
  heat?:1|2|3
  air?:true
  level?:2|3
  fraction?:number
  rank?:number
  pierced?:true
}
// The same ordering is used by the HUD and assisted crossing protection.
export function closestThreat(shots:readonly ItemShot[],index:number,distance:number,length:number) {
  let nearest=Infinity, threat:ItemShot|undefined
  for(const shot of shots) {
    if(shot.target!==index)continue
    const delta=distance-shot.distance
    const gap=Math.abs(delta-Math.round(delta/length)*length)
    if(gap>=nearest)continue
    nearest=gap
    threat=shot
  }
  return threat
}

export interface ItemState {
  // Every pocket, the front one first, and every item still running after
  // use, the newest first. held, rolling, charges, active and activeLeft
  // below read the first of each (item-rack.ts).
  readonly rack:Pocket[]
  readonly actives:Running[]
  held:ItemKind|null
  rolling:number
  fumble:number
  trail:boolean
  sog:number
  sogReady:number
  wake:number
  shield:number
  magnet:number
  turbo:number
  pad:number
  slow:number
  slip:number
  hit:number
  immune:number
  warning:number
  // The hit reaction being drawn, and seconds since it began.
  reaction:ReactionMark|null
  react:number
  // Shots left in a multi-shot item, and an item still running after use.
  charges:number
  active:ItemKind|null
  activeLeft:number
}
export interface ItemEvent {
  id:number
  // A reveal follows each pickup when the reel stops on the drawn prize.
  // Only the drivers on this machine get 'full', a cog left behind because
  // every pocket holds something, and 'switch', a new item at the front.
  kind:'pickup'|'reveal'|'use'|'hit'|'block'|'pad'|'mud'|'warning'|'blast'|'full'|'switch'|'style'
  tags?:number
  level?:2|3
  racer:number
  owner?:number
  deflected?:boolean
  traded?:ItemKind
  // The draw table behind a pickup, so every view builds the same reel.
  bucket?:ItemBucket
  // A hit names its reaction class and, for a batch of pelts, their count.
  reaction?:ReactionClass
  count?:number
  // A blast's radius in metres.
  radius?:number
  // The game, not the driver, made this switch.
  auto?:true
  // The flames on a use or on its blast.
  heat?:1|2|3
  item:ItemKind|null
  distance:number
  lateral:number
  age:number
}

// A short-notice assisted deflection has its own world feedback. It must
// never hide another warning behind the shield confirmation in the HUD.
// A Hvellur popping a projectile is the user's blast, not a guard.
export function recentGuard(events:readonly ItemEvent[],index:number) {
  return events.some(e=>e.kind==='block' && !e.deflected && e.item!=='shockwave' && e.racer===index && e.age<.72)
}

// A fresh warning retires the previous save on both the position board
// and the track, even if that new threat passes within a single frame.
export function latestSave(events:readonly ItemEvent[],index:number) {
  for(let i=events.length-1;i>=0;i--){
    const e=events[i]
    if(e.racer!==index)continue
    if(e.kind==='warning'||e.kind==='hit')return
    if(e.kind==='block')return e.deflected ? e : undefined
  }
}

export type ItemDriver = Pick<Racer,'distance'|'lateral'|'speed'|'finished'> &
  Partial<Pick<Racer,'steer'|'brake'|'reaction'|'react'|'car'|'slide'|'wind'>> & {
  // Metres its last hit has it in the air now: whoever is under it passes.
  toss?:number;
  // Belongs to the hidden people: nobody touches it, and it is their size.
  ghost?:boolean; small?:number;readonly boostTop?:number; readonly sideSpeed?:number; openEdge?(lateral:number):number|undefined}
type Commands = Partial<Pick<Drive,'item'|'itemBack'|'itemNext'|'itemHold'|'itemAuto'|'throttle'|'brake'|'handbrake'>> & {active?:boolean}
type Level = 'rookie'|'club'|'pro'
interface Row {distance:number; start:number; end:number; fastSide?: -1 | 1}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const hash=(seed:number)=>{
  let n=seed|0
  n=Math.imul(n ^ n>>>16,0x7feb352d)
  n=Math.imul(n ^ n>>>15,0x846ca68b)
  return (n ^ n>>>16)>>>0
}

// Keep the shuffle and bot decisions off the wire. A separated last place
// gets more chances at a usable turbo or bale. Never repeat a prize.
// Columns follow availableKinds. The final weight is reserved for the
// local speciality, so it never dilutes another circuit's draw.
const lead   = [0,0,38,13,34,15, 13,17,15]
const pack   = [22,20,14,19,13,12, 12,12,12]
const chase  = [30,13,0,35,8,14, 16,6,18]
const recover= [42,3,0,50,1,4, 5,0,10]
const lastRun= [30,18,0,40,12,0, 17,5,17]
const frontRun=[0,0,42,22,36,0, 15,13,14]
// Blue, gold and red cogs favour help, a mixed roll and attack respectively.
// Keep every eligible prize possible, even when a row only has two lanes.
const blue=[1,1,1,3,8,7, 6,1,5]
const gold=[1,1,1,1,1,1, 1,1,1]
const red= [11,5,9,3,1,1, 1,8,2]
const tables:Record<ItemBucket,readonly number[]>={lead,frontRun,pack,chase,recover,lastRun}
const laneWeights=(lane:number)=>lane<0?blue:lane>0?red:gold

// The kinds a reel may show for a drawn prize: every kind that the seat's
// table and cog lane can award. The pickup event carries both. A weapon
// that holds two columns appears once.
export function reelKinds(deck:readonly ItemKind[],bucket:ItemBucket|undefined,lane:number):ItemKind[] {
  const v2=v2Decks.get(deck)
  const shown=v2 ? v2.columns.flatMap((column,i)=>{
    const kind=v2.resolved[i]
    return kind && (!bucket || drawWeight(v2.columns,bucket,laneOf(lane),column)>0) ? [kind] : []
  }) : !bucket ? deck : deck.filter((_,i)=>tables[bucket][i]*laneWeights(lane)[i]>0)
  return shown.filter((kind,i)=>shown.indexOf(kind)===i)
}
// Circuit decks dealt by the v2 tables, keyed by their availableKinds, so a
// guest's reel follows the same columns as the host's draw.
interface V2Deck {columns:readonly WeaponKind[]; resolved:readonly (ItemKind|null)[]; dealt:readonly WeaponKind[]}
const v2Decks=new WeakMap<readonly ItemKind[],V2Deck>()
// The reveal's tiers before the v2 roster: the home specials are rare.
export const legacyTier=(kind:ItemKind):ItemTier=>!legacyLabel(kind) ? tierOf(kind) :
  kind==='wool' || kind==='wave' || kind==='jet' ? 'rare' : 'common'

class Choice {
  draw=0
  turboDuration:number=itemTime.turbo
  previous:ItemKind|null=null
  visited=-1
  pickup?:ItemGate
  delay=0
  queue=false
  aimBack=false
  autoTimer=0
  preview?:Heat
  baleRest=0
  // Metres of sideways shove still to apply, and its direction.
  shove=0
  shoveSide=0
  // Metres a second of it: a flight spreads its throw over the time in the air.
  shoveRate:number=shoveRate
  // When it comes down, the speed the landing leaves; and until then the most it may have.
  fall?:{at:number, speed:number, pace:number}
  flown?:string
  down=false
  pad?:ItemGate
  padEnd=0
  lastAt=0
  heldEnd=0
  padHold=0
  turboHold=0
  turboSeen=0
  // Seconds until the next charge of a multi-shot item can go.
  spacing=0
  // Seconds until another pocket than the last one fired can go.
  gap=0
  fired?:Pocket
  // A switch press waiting its turn, and whether the button is still down.
  next=false
  nextDown=false
  // Seconds until the next automatic pick, and since a driver's own switch.
  pickRest=0
  manual=0
  // The last row whose cog was left behind with every pocket full.
  refused=-1
  hold=0
  pelts=0
  wakeRest=0
  // A rival decides once per prize, not once per frame near the same lip.
  airPocket?:Pocket
  waitForLip=false
  hitchPocket?:Pocket
  hungFor=0
  // Held across a queued press, then across the release grace period.
  press?:Launch
  early?:Launch & {item:ItemKind}
  uses=0
  previousColumn:WeaponKind|null=null
  pick(deck:readonly ItemKind[],key:number, bucket:ItemBucket, magnet:boolean, lane:number):ItemKind {
    const weights=tables[bucket]
    const bias=laneWeights(lane)
    const skip=this.previous
    let total=0
    for(let i=0;i<deck.length;i++) {
      if(deck[i]!==skip && !(magnet && deck[i]==='magnet')) total+=weights[i]*bias[i]
    }
    let roll=hash(key+Math.imul(++this.draw,0x9e3779b1))/4294967296*total
    for(let i=0;i<deck.length;i++) {
      if(deck[i]===skip || (magnet && deck[i]==='magnet')) continue
      if((roll-=weights[i]*bias[i])<0) return this.previous=deck[i]
    }
    return this.previous='turbo'
  }
  // The v2 draw: item-core's tables and gates over the deck's columns, each
  // column dealing its weapon or today's stand-in.
  pickColumn(deck:V2Deck,key:number,seat:Omit<DrawSeat,'deck'|'previous'>,rack:readonly Pocket[]):ItemKind {
    const roll=hash(key+Math.imul(++this.draw,0x9e3779b1))/4294967296
    // A driver keeping a double through every red row would otherwise
    // upgrade to a triple nearly every race. Open those columns only on a
    // seeded share of draws. Keep the base weights and draw order intact.
    let eligible=deck.dealt
    if(rack.some(p=>p.level===2) && hash(key^Math.imul(this.draw,0x117613a5))/4294967296>=thirdCopyChance){
      const open=eligible.filter(kind=>!rack.some(p=>p.level===2 && p.kind===kind))
      if(open.length)eligible=open
    }
    const column=drawItem({...seat,deck:eligible,previous:this.previousColumn},roll)
    this.previousColumn=column
    return this.previous=deck.resolved[deck.columns.indexOf(column)] ?? 'turbo'
  }
}

// A circuit's item rows in station order: its card's, and the pads each
// piece's kind adds, the same on every lap.
function itemRows(track:Track):readonly RaceRow[] {
  const pads=(courseCard(track)?.pieces ?? []).flatMap(spec=>pieceKinds[spec.kind]?.pads?.(spec) ?? [])
  return [...raceRows(track),...pads].sort((a,b)=>a.distance-b.distance)
}

// The second camera swaps only the two local drivers. All AI indices,
// including the -1 sentinel for a shot without a target, stay unchanged.
const swapLocal = (index:number) => index===0 ? 1 : index===1 ? 0 : index

// The simulated lanes are shared by the player, every rival and the LAN host.
// Distance is absolute on drivers and moving props, lap-relative on the gates.
// A circuit's rows sit at their own stations, found by binary search, so a
// tick tests one nearby row even on very long routes. Scenic layouts keep a
// constant pitch.
export class RaceItems {
  private readonly circuit:boolean
  private readonly prizes:boolean
  private running=true
  get enabled(){return this.running && this.circuit}
  get competitive(){return this.running && this.prizes}
  // In draw-table column order.
  readonly availableKinds:readonly ItemKind[]
  // Training and the other legacy decks resolve today's prizes first.
  readonly legacyDeck:boolean
  // Circuits deal the v2 columns once any weapon is registered.
  private readonly v2?:V2Deck
  private readonly host=this.makeHost()
  // Shots launched or removed while shots travel wait for the tick's end.
  private travelling=false
  private road?:TrackFrame
  private readonly pending:ItemShot[]=[]
  private readonly spent=new Set<ItemShot>()
  private readonly homing=new WeakSet<ItemShot>()
  private shotSerial=0
  private rolls=0
  private readonly memories=new Map<ItemKind,unknown>()
  readonly gates:ItemGate[]=[]
  readonly states:ItemState[]=[]
  readonly shots:ItemShot[]=[]
  readonly events:ItemEvent[]=[]
  private readonly choices:Choice[]=[]
  private readonly rows:Row[]=[]
  private readonly respawn:ItemGate[]=[]
  private readonly shown:(ItemShot|undefined)[]=[]
  private readonly shownFor=[0,0]
  private second?:RaceItems
  private readonly triedGlove=new WeakSet<ItemShot>()
  private readonly warnings=new WeakMap<ItemShot,number>()
  private readonly guardTail:(ItemShot|undefined)[]=[]
  private readonly redirected=new WeakSet<ItemShot>()
  private readonly looseBales=new WeakSet<ItemShot>()
  private readonly committed=new WeakSet<ItemShot>()
  private readonly pitch:number
  private readonly lane:number
  private readonly edge:number
  private readonly first:number
  private readonly racing:boolean
  private readonly length:number
  private readonly finish:number
  private readonly courseSeed:number
  private seed:number
  private serial=0
  private network?:readonly Commands[]
  private botRest=0
  private readonly largeGrid:boolean
  get autoUseIn() {return this.choices[this.playerIndex].autoTimer}
  // Every seat of a LAN circuit is human. The host judges every input.
  hosted=false
  guest=false
  // The pockets a seat may fill. Training and scenic decks keep one.
  pocketsOf(index:number) {
    if(this.legacyDeck)return 1
    return index<this.localCount ? pocketCount : botPockets[this.difficulty]
  }
  get pockets() {return this.pocketsOf(this.playerIndex)}
  playerIndex=0
  get player(){return this.states[this.playerIndex]}
  get riddenPad(){return this.choices[this.playerIndex].pad}
  get itemQueued(){return this.choices[this.playerIndex].queue}
  get hitchProgress(){return this.player.trail ? 1 : Math.min(1,this.choices[this.playerIndex].hold/hitch.hold)}
  get turboDuration(){return this.choices[this.playerIndex].turboDuration}
  // Only the winning cog disappears for this driver, even when a magnet
  // collects it early and the car comes to a stop before reaching the row.
  collected(gate:ItemGate) {
    const choice=this.choices[this.playerIndex]
    if(!this.racing || choice.pickup!==gate)return false
    const lap=Math.floor(this.racers[this.playerIndex].distance/this.length)
    return choice.visited===lap*this.rows.length+this.rowIndex(gate.distance)
  }
  choiceAt(index:number):Readonly<Pick<Choice,'queue'|'turboDuration'|'autoTimer'|'pickup'>> {
    return this.choices[index]
  }
  showChoice(index:number,queue:boolean,turboDuration:number,autoTimer=0,pickup?:ItemGate,preview?:Heat) {
    const choice=this.choices[index]
    choice.preview=preview
    choice.queue=queue
    choice.autoTimer=autoTimer
    choice.turboDuration=turboDuration
    // Hosted races are one lap. The host supplies this seat's last cog
    // even when its pickup animation has already expired on the guest.
    choice.pickup=pickup
    choice.visited=pickup?this.rowIndex(pickup.distance):-1
  }

  // The row at or nearest a lap station.
  private rowIndex(at:number) {
    return this.racing ? nearestRow(this.rows,at) : Math.round((at-this.first)/this.pitch)
  }

  constructor(
    private readonly track:Track, private readonly racers:readonly ItemDriver[],
    private readonly difficulty:Level='club', competitive=true, private readonly assisted:boolean|readonly boolean[]=false,
    frame?:TrackFrame, private readonly practice?:readonly PracticeRow[],
  ){
    this.circuit=!isDescent(track)
    this.largeGrid=racers.length>8
    this.prizes=this.circuit && competitive
    this.length=track.length
    this.finish=track.length*track.laps
    this.seed=this.courseSeed=hash(track.seed)
    this.lane=track.width*.29
    this.edge=track.width*.5-.53
    this.racing=isRacingTrack(track)
    this.legacyDeck=!this.racing || !!practice
    if(!this.legacyDeck && itemBehaviours.armed){
      const columns=deckFor(track.id), resolved=columns.map(column=>itemBehaviours.resolve(column))
      const v2:V2Deck={columns,resolved,dealt:columns.filter((_,i)=>resolved[i]!==null)}
      const kinds=resolved.filter((kind,i):kind is ItemKind=>kind!==null && resolved.indexOf(kind)===i)
      v2Decks.set(kinds,v2)
      this.v2=v2
      this.availableKinds=kinds
    } else this.availableKinds=this.legacyDeck?practiceItemKinds:circuitDeck(track.id)
    this.first=this.racing?firstRaceRow:255
    this.grow()
    if (practice) {
      this.pitch=0
      for (const {distance,prize,bonus} of practice) {
        const start=this.gates.length
        if (prize==='pad') {
          this.gates.push({kind:'pad',distance,lateral:0,width:16,length:padLength,cooldown:0})
        } else {
          // Five cogs cover the whole practice road. Keep the magnet
          // demonstration off the normal driving line.
          for (const lateral of bonus ? [-8.8] : [-8.8,-4.4,0,4.4,8.8]) {
            this.gates.push({kind:'crate',distance,lateral,width:4.2,length:2.6,cooldown:0})
          }
        }
        this.rows.push({distance,start,end:this.gates.length})
      }
      return
    }
    if(this.racing){
      // Rows are found by station, never by a pitch.
      this.pitch=0
      this.raceLayout(track,itemRows(track),frame)
      return
    }
    const runway=track.length-this.first-110
    const pairs=Math.max(1,Math.round((runway+165)/330))
    this.pitch=runway/(pairs*2-1)
    if(!this.enabled || this.pitch<70) return
    this.layout(track,pairs*2,frame)
  }

  // The second HUD and camera read live references, including the exact
  // gate identity used for a pad hop and the current lap's collected cog.
  // Only the host simulates items. Remap moving effects after that tick.
  secondView(racers:readonly ItemDriver[]) {
    const view = new RaceItems(this.track,racers,this.difficulty,this.prizes,this.assisted)
    view.gates.splice(0,view.gates.length,...this.gates)
    for(let i=0;i<racers.length;i++){
      view.states[i]=this.states[swapLocal(i)]
      view.choices[i]=this.choices[swapLocal(i)]
    }
    view.running=this.running
    this.second=view
    return view
  }

  private showSecond(view:RaceItems) {
    view.running=this.running
    view.shots.length=this.shots.length
    for(let i=0;i<this.shots.length;i++){
      const shot=this.shots[i]
      const local=view.shots[i]?.id===shot.id && shot.id!==undefined ? Object.assign(view.shots[i],shot) : (view.shots[i]={...shot})
      local.owner=swapLocal(shot.owner)
      local.target=swapLocal(shot.target)
    }
    view.events.length=this.events.length
    for(let i=0;i<this.events.length;i++){
      const event=this.events[i]
      const local=view.events[i]
      if(local?.id===event.id) local.age=event.age
      else view.events[i]={...event,racer:swapLocal(event.racer),
        owner:event.owner===undefined ? undefined : swapLocal(event.owner)}
    }
  }

  private get localCount(){return this.hosted || this.network ? this.racers.length : this.second?2:1}

  // Only the local players get help in a local race. A LAN host runs one
  // shared inventory simulation with each driver's lobby preference.
  private helps(index:number) {
    return typeof this.assisted==='boolean' ? index<this.localCount && this.assisted : this.assisted[index]===true
  }

  setEnabled(value:boolean) {this.running=value}

  // Different runs can shuffle item awards without moving road landmarks.
  // Replays and tests supply the same seed to reproduce a complete race.
  setSeed(seed:number) {this.seed=hash(seed^this.courseSeed)}

  private grow() {
    // The local grid constructs the player first, then appends its opponents.
    while(this.states.length<Math.max(1,this.racers.length)){
      this.states.push(new SeatItems())
      this.choices.push(new Choice())
    }
  }

  // One extra pair per lap. Use an existing row so crossing back onto
  // the road cannot pay out twice. Prefer room to turn in and out.
  private raceLayout(track:Track,rows:readonly RaceRow[],sample?:TrackFrame) {
    const {forks}=raceStunts(track)
    for(const {distance,line:lane} of rows){
      const fork=forks.find(f=>distance>=f.start && distance<=f.end)
      const start=this.gates.length
      const cog=(lateral:number,width=3.6)=>{
        if(this.competitive)this.gates.push({kind:'crate',distance,lateral,width,length:2.6,cooldown:0})
      }
      const pad=(lateral:number,width:number)=>{
        this.gates.push({kind:'pad',distance,lateral,width,length:padLength,cooldown:0})
      }
      // If the next corner needs braking, keep the prizes, skip the
      // acceleration. Check through the lap seam, including the final run.
      let clear=lane!=='cogs'
      for(let ahead=-padLength/2;clear && ahead<=120;ahead++){
        sample=track.at(distance+ahead,sample)
        clear=Math.abs(sample.curvature)<=1/minimumBoostRadius
      }
      if(!clear){
        cog(-4.25); cog(0); cog(4.25)
      } else if(fork){
        // Two cogs abreast fit the narrowest road with a clear divider. The
        // outer one is the twin: a strip now, or two prizes.
        cog(-fork.fastSide*3.25,3); cog(-fork.fastSide*6.5,3)
        if(this.competitive)this.gates[this.gates.length-1].twin=true
        pad(fork.fastSide*4.8,4.8)
      } else if(lane==='split'){
        cog(-4.9); cog(4.9)
        pad(0,4.8)
      } else if(lane==='bank'){
        sample=track.at(distance-30,sample)
        const side=sample.curvature>0?-1:1
        pad(side*2.7,7.4)
        this.gates.push({kind:'mud',distance,lateral:-side*(track.width*.5-2),width:2.8,length:14,cooldown:0})
      } else {
        pad(0,8.2)
      }
      this.rows.push({distance,start,end:this.gates.length,fastSide:fork?.fastSide})
    }
  }

  private layout(track:Track,count:number,sample?:TrackFrame) {
    const lane=this.lane
    let side=this.seed%2?1:-1
    for(let i=0;i<count;i++) {
      const row={distance:this.first+this.pitch*i,start:this.gates.length,end:this.gates.length}
      this.rows.push(row)
      const shape=hash(this.seed+i)
      if(i%2===0){
        if(!this.competitive) continue
        const double=i>0 && shape%4===0
        // Keep the first three choices reachable from either grid slot.
        const spread=i===0?Math.min(lane,3.8):lane
        for(const offset of double?[-.71,.71]:[-1,0,1]) {
          this.gates.push({kind:'crate',distance:row.distance,lateral:offset*spread,width:2.6,length:2.2,cooldown:0})
        }
      } else {
        // Prefer the outside of a bend on exit. Sample a few candidate
        // stations so a fast lane never sends drivers directly into a hairpin.
        let best=Infinity, arc=0
        const centre=row.distance
        for(let x=-2;x<=2;x++){
          const station=centre+x*Math.min(11,this.pitch*.08)
          if(station>this.length-90) continue
          sample=track.at(station-30,sample)
          const bend=sample.curvature
          sample=track.at(station+35,sample)
          const exit=Math.abs(sample.curvature)
          sample=track.at(station+70,sample)
          const score=2*exit+Math.abs(sample.curvature)+Math.abs(x)*.0008
          if(score<best){best=score;row.distance=station;arc=bend}
        }
        side=Math.abs(arc)>.003?-Math.sign(arc):(shape%3? -side:side)
        const offset=side*lane*(.71+(shape%4)*.085)
        // A narrow apex can fall between the approach samples. Check the
        // entire braking approach before painting a tempting fast lane.
        let clear=best<.054 || i===1
        for(let ahead=-padLength/2;clear && ahead<=120;ahead+=5){
          sample=track.at(row.distance+ahead,sample)
          clear=Math.abs(sample.curvature)<=1/minimumBoostRadius
        }
        // Leave a clear centre line and generous room to dodge either strip.
        if(clear)this.gates.push({kind:'pad',distance:row.distance,lateral:offset,width:3.25,length:padLength,cooldown:0})
        if(!clear || (i>1 && shape%3!==0)){
          this.gates.push({kind:'mud',distance:row.distance,lateral:-side*lane,width:3.9,length:16,cooldown:0})
        }
      }
      row.end=this.gates.length
    }
  }

  // The family circuits have fixed stations. Scenic strips may shift
  // off their nominal station, so allow for that offset on approach.
  private upcoming(at:number,lookahead:number) {
    if(this.practice)return this.rows.find(row=>row.distance>=at)
    if(this.racing)return this.rows[rowAfter(this.rows,at)]
    return this.rows[Math.floor((at-this.first+lookahead)/this.pitch)]
  }

  // Pilots seek an open cog, skip it when full and nudge toward boost strips
  // only on approach. Passing and collision avoidance still take precedence.
  line(index:number, distance:number, lateral:number, line:number) {
    if(!this.enabled || !this.rows.length || distance<0) return line
    const at=distance%this.length
    const row=this.upcoming(at,121)
    if(!row) return line
    const gap=row.distance-at
    if(gap<0 || gap>95) return line
    const state=this.states[index]
    if(!state) return line
    // Give the three rivals different opening preferences and rotate them
    // between matches. Otherwise the same grid slot always claims the right
    // pickup on some starts. Later rows depend on the line actually driven.
    const approach=index>0 && distance<this.first && this.racers.length>=4 && !this.largeGrid
      ? ((hash(this.seed)+index)%3-1)*this.lane : lateral
    const full=state.rack.length>=this.pocketsOf(index)
    let best=Infinity, aim=line
    for(let i=row.start;i<row.end;i++){
      const gate=this.gates[i]
      const x=gate.lateral
      if(gate.kind==='mud'){
        if(best===Infinity && Math.abs(line-x)<gate.width*.5+.7) aim=0
        continue
      }
      if(gate.kind==='crate' && (full || gate.cooldown>gap/40)) continue
      const miss=Math.abs(approach-x)+Math.abs(line-x)*.42
      if(miss<best){aim=x;best=miss}
    }
    const interest=this.difficulty==='rookie'?.66:this.difficulty==='club'?.88:1
    return line+(aim-line)*interest*clamp((95-gap)/34,0,1)
  }

  step(dt:number,drive:Drive,secondDrive?:Drive) {
    this.tick(dt,drive,undefined,secondDrive)
    if(this.second)this.showSecond(this.second)
  }
  stepAll(dt:number,drives:readonly Commands[]) {
    this.tick(dt,undefined,drives)
  }

  private live(i:number) {
    return this.racers[i]?.finished===null && (!this.network || this.network[i]?.active!==false)
  }

  private event(kind:ItemEvent['kind'],racer:number,item:ItemKind|null,
    distance=this.racers[racer].distance,lateral=this.racers[racer].lateral,owner?:number,traded?:ItemKind) {
    if(this.events.length>=32)this.events.shift()
    const event:ItemEvent={id:++this.serial,kind,racer,item,distance,lateral,age:0,owner,traded}
    this.events.push(event)
    return event
  }

  private behaviour(kind:string):ItemBehaviour {
    const entry=itemBehaviours.get(kind,this.legacyDeck)
    if(!entry)throw new Error('No item behaviour for '+kind)
    return entry
  }
  private aims(kind:ItemKind|null) {return !!kind && this.behaviour(kind).aimBack}
  private guards(kind:ItemKind|null) {return !!kind && this.behaviour(kind).guard}
  private itemOf(shot:ItemShot) {return shotItem(shot.kind)}
  private shotOwner(shot:ItemShot):ItemBehaviour {
    const entry=itemBehaviours.forShot(shot.kind)
    if(!entry)throw new Error('No item behaviour launches '+shot.kind)
    return entry
  }

  private makeHost():ItemHost {
    const items=this
    return {
      get racers(){return items.racers},
      get states(){return items.states},
      get shots(){return items.shots},
      get events(){return items.events},
      get length(){return items.length},
      get difficulty(){return items.difficulty},
      get legacyDeck(){return items.legacyDeck},
      get localCount(){return items.localCount},
      live:index=>this.live(index),
      helps:index=>this.helps(index),
      next:(index,range)=>this.next(index,range),
      separated:index=>this.separated(index),
      edgeAt:(distance,lateral)=>this.edgeAt(distance,lateral),
      event:(kind,racer,item,distance,lateral,owner)=>this.event(kind,racer,item,distance,lateral,owner),
      launch:shot=>this.launch(shot),
      remove:shot=>this.remove(shot),
      alert:(shot,target)=>this.alert(shot,target),
      clearWarning:shot=>this.clearWarning(shot),
      warned:shot=>{
        const warned=this.warnings.get(shot)
        return warned===undefined ? undefined : warned-shot.life
      },
      crossing:(shot,prime,before,at)=>this.crossing(shot,prime,before,at),
      warnPath:(shot,prime,at)=>this.warnCrossing(shot,prime,at),
      chase:(shot,dt,airborne)=>{this.homing.add(shot);this.chase(shot,dt,airborne)},
      height:shot=>itemBehaviours.forShot(shot.kind)?.height?.(shot) ?? shotHeight,
      move:(shot,dt)=>this.move(shot,dt),
      contact:(shot,halfWidth,only)=>this.contact(shot,halfWidth,only),
      strike:(index,shot,reaction,hit)=>this.strike(index,shot,reaction,hit),
      boost:(index,seconds)=>{
        const s=this.states[index]
        if(s.turbo<seconds)this.choices[index].turboDuration=s.turbo=seconds
      },
      popTrail:(index,owner)=>this.popTrail(index,owner),
      fly:(index,pose,side,power)=>this.fly(index,pose,side,power),
      swipe:(index,from)=>this.swipe(index,from),
      guard:(index,seconds)=>{
        const s=this.states[index]
        this.guardTail[index]=undefined
        s.shield=Math.max(s.shield,seconds)
        s.slow=s.slip=0
      },
      coolingOff:index=>index<this.localCount && this.choices[index].baleRest>0,
      roll:()=>hash(this.seed^Math.imul(++this.rolls,0x2c1b3c6d))/4294967296,
      memory:<T,>(kind:ItemKind,create:()=>T)=>{
        if(!this.memories.has(kind))this.memories.set(kind,create())
        return this.memories.get(kind) as T
      },
      legacy:{
        use:(index,kind,dt,back)=>this.legacyUse(index,kind,dt,back),
        step:(shot,dt)=>this.legacyStep(shot,dt),
        strike:(index,shot)=>this.strike(index,shot,legacyReaction[shot.kind as LegacyKind]!),
        forecast:(index,guarded)=>this.legacyForecast(guarded,index),
        bot:index=>this.legacyBot(index),
      },
    }
  }

  private tick(dt:number, local?:Commands, network?:readonly Commands[], secondDrive?:Commands) {
    if(!this.enabled || !(dt>0))return
    this.grow()
    this.network=network
    if(this.botRest>0)this.botRest=Math.max(0,this.botRest-dt)
    for(const event of this.events)event.age+=dt
    while(this.events.length && this.events[0].age>=.9)this.events.shift()
    for(let i=this.respawn.length-1;i>=0;i--){
      const gate=this.respawn[i]
      gate.cooldown=Math.max(0,gate.cooldown-dt)
      if(!gate.cooldown)this.respawn.splice(i,1)
    }
    for(let i=0;i<this.racers.length;i++){
      const state=this.states[i]
      const driver=this.racers[i]
      if(!this.live(i)){
        // A car that finishes or leaves mid-pose lands at once: no later
        // tick would end its pose, and it stays drawn after the line.
        if(state.reaction){state.reaction=null;state.react=0}
        if(driver.reaction){driver.reaction=null;driver.react=0}
        driver.toss=0
        driver.ghost=false
        driver.small=1
        continue
      }
      const input=network?network[i]:i===0?local:i===1?secondDrive:undefined
      const choice=this.choices[i]
      // Slingshots and release timing belong to the weapon deck. The
      // original circuit deck has no heat system or extra wake thrust.
      if(this.competitive && this.v2){
        this.draft(i,dt)
        this.release(i,dt)
      }
      if(state.shield>0){
        state.shield=Math.max(0,state.shield-dt)
        if(!state.shield && state.warning>0 && this.covering(i))state.shield=dt
      }
      if(state.fumble>0)state.fumble=Math.max(0,state.fumble-dt)
      if(state.immune>0)state.immune=Math.max(0,state.immune-dt)
      if(state.hit>0)state.hit=Math.max(0,state.hit-dt)
      if(choice.baleRest>0)choice.baleRest=Math.max(0,choice.baleRest-dt)
      if(state.reaction){
        state.react+=dt
        const fall=choice.fall
        if(fall){
          if(state.react>=fall.at){driver.speed=Math.min(driver.speed,fall.speed);choice.fall=undefined}
          else if(driver.speed>fall.pace)driver.speed=fall.pace
        }
        if(state.react>=poseLength(state.reaction)){state.reaction=null;state.react=0}
      }else choice.fall=undefined
      // The racer carries the pose so the stage and the finish replay see it.
      driver.reaction=state.reaction
      driver.react=state.react
      driver.toss=state.reaction ? flightLift(state.reaction,state.react) : 0
      const elves=running(state,'elf')
      // Too small to touch, or as flat as a waffle until he stands on his wheels again: others go over him.
      driver.ghost=!!elves || state.reaction?.pose==='waffle' && state.react<(flightOf(state.reaction)?.air ?? 0)
      driver.small=elfSize(elves)
      if(state.slip>0)state.slip=Math.max(0,state.slip-dt)
      if(state.warning>0)state.warning=Math.max(0,state.warning-dt)
      if(state.magnet>0)state.magnet=Math.max(0,state.magnet-dt)
      if(choice.gap>0)choice.gap=Math.max(0,choice.gap-dt)
      if(choice.pickRest>0)choice.pickRest=Math.max(0,choice.pickRest-dt)
      if(choice.manual>0)choice.manual=Math.max(0,choice.manual-dt)
      for(const pocket of state.rack)if(pocket.wait>0)pocket.wait=Math.max(0,pocket.wait-dt)
      const switching=!!input?.itemNext
      if(switching && !choice.nextDown && !state.trail && !choice.hold)choice.next=true
      choice.nextDown=switching
      if(this.competitive && state.rack.length>1)this.arrange(i,input)
      else choice.next=false
      // A remote seat cannot have seen the prize on its first host tick.
      // Ignore an already in-flight tap, but accept a fresh edge afterwards.
      const unseen=network && state.rolling===itemTime.rolling
      const rolled=state.rolling>0
      if(state.rolling>0)state.rolling=Math.max(0,state.rolling-dt)
      // The other pockets' reels stop by themselves.
      for(let k=state.rack.length-1;k>=1;k--){
        const pocket=state.rack[k]
        if(pocket.rolling>0 && !(pocket.rolling=Math.max(0,pocket.rolling-dt)))this.stamp(i,k)
      }
      if(choice.delay>0)choice.delay=Math.max(0,choice.delay-dt)
      if(choice.spacing>0)choice.spacing=Math.max(0,choice.spacing-dt)
      // Every item still running after use: its clock, then its own tick.
      for(let r=state.actives.length-1;r>=0;r--){
        const run=state.actives[r]
        run.left=Math.max(0,run.left-dt)
        this.behaviour(run.kind).tick?.(this.host,i,dt,run)
        if(!run.left)state.actives.splice(r,1)
      }
      if(this.competitive) {
        const pressed=!!input?.item
        const fresh=pressed && !choice.down && !choice.queue && !unseen
        const bot=!network && i>=this.localCount
        const caught=bot ? this.botCatch(i) : fresh && this.attempt(i)
        if(bot && state.trail){
          choice.hungFor+=dt
          this.bite(i)
        }
        if(fresh && !caught && state.held){
          choice.queue=true
          if(input?.itemHold && this.pocketsOf(i)>1 && trailable(state.held) &&
             !(this.difficulty==='rookie' && this.helps(i)))choice.hold=dt
          if(this.heats(state.held))choice.press=this.style(i)
          // Sample the aim with the edge. Releasing it while the cog rolls
          // or tapping again must not reverse a buffered throw.
          choice.aimBack=this.racing && !this.practice && !!input?.itemBack && this.aims(state.held)
          // The first press during the reel slams it to the result.
          if(state.rolling>0)state.rolling=slam(state.rolling)
        }
        choice.down=pressed
        if(choice.hold){
          if(input?.itemHold){
            if(!fresh)choice.hold+=dt
            if(!state.rolling && !state.trail && choice.hold+1e-9>=hitch.hold){
              state.trail=true
              this.event('style',i,state.held)
            }
            if(state.trail)this.bite(i)
          }else{
            if(state.trail)choice.aimBack=true
            choice.hold=choice.pelts=0
            state.trail=false
          }
        }
        const help=this.difficulty==='rookie' && this.helps(i)
        // A timed defensive press should beat an incoming hit, even while
        // the reel is running. Other prizes wait for the reveal to finish.
        if(this.guards(state.held) && state.warning && !state.shield && !state.immune &&
          (choice.queue || help))state.rolling=0
        // The stamp, its sound and its rumble all key off this one event.
        if(rolled && state.held && !state.rolling)this.stamp(i,0)
        if(state.held && !state.rolling){
          if(help){
            // Allow a child the full count at a gentle pace. At speed,
            // leave enough road to watch the item reach its target.
            const wait=this.practice?Math.min(itemTime.autoUse,145/Math.max(1,driver.speed)):itemTime.autoUse
            choice.autoTimer=Math.max(waitingForTarget,Math.min(choice.autoTimer||wait,wait)-dt)
          }
          const waiting=choice.gap>0 && state.rack[0]!==choice.fired && !(this.guards(state.held) && state.warning>0)
          if(!caught && !choice.hold && !choice.spacing && !waiting && (choice.queue || (help && (this.assistReady(i) || this.showy(i))) ||
              (!input && !network && this.botReady(i))))this.use(i,dt)
        }
      }
      if(choice.pad)this.ride(i,choice.pad)
      if(driver.distance>0 && this.rows.length && (!this.practice || !i)) this.touch(i)
      this.apply(dt,i,input)
    }
    if(this.shots.length)this.travel(dt)
    if(!network && this.difficulty==='rookie')for(let i=0;i<this.localCount;i++){
      if(!this.helps(i))continue
      const s=this.states[i]
      const shot=s.warning && !s.immune && !s.shield &&
        !recentGuard(this.events,i)
          ? closestThreat(this.shots,i,this.racers[i].distance,this.length) : undefined
      this.shownFor[i]=!shot ? 0 : shot===this.shown[i] ? this.shownFor[i]+dt : dt
      this.shown[i]=shot
    }
  }

  // One timing source for the green ring, the host and the rivals. Never
  // infer a catch from the generic warning alone (mines have one too).
  catchOf(i=this.playerIndex) {
    const seat=this.states[i]
    if(!this.competitive || !seat?.warning || seat.fumble>0 || seat.trail || this.pocketsOf(i)<2 ||
       seat.rack.length>=this.pocketsOf(i) || this.guards(seat.held))return
    const target=glove(this.shots,this.racers[i],i,this.length)
    if(!target)return
    const window=this.helps(i) ? catchWindow.help : this.guest || this.hosted && i>0 ? catchWindow.guest : catchWindow.plain
    return {shot:target.shot,eta:target.eta,ready:target.eta<=window+1e-9}
  }

  private attempt(i:number) {
    const target=this.catchOf(i)
    if(!target)return false
    const s=this.states[i], shot=target.shot
    if(!target.ready){
      if(this.helps(i))return false
      s.fumble=catchWindow.fumble
      this.event('style',i,null).tags=styleTag.fumble
      // Amber costs the glove a half-second. Only a catch spends the
      // press, so the driver can still fire a wave or boost out of trouble.
      return false
    }
    const pocket=makePocket(shot.kind==='shield.reflect'?'homing':this.itemOf(shot))
    this.remove(shot)
    const event=this.event('style',i,pocket.kind,undefined,undefined,shot.owner)
    event.tags=styleTag.catch
    pocket.hot=1
    pocket.charges=1
    pocket.event=event.id
    if(i>=this.localCount)pocket.wait=catchWindow.immune
    pocket.drawnAt=this.racers[i].distance
    s.rack.push(pocket)
    s.immune=Math.max(s.immune,catchWindow.immune)
    return true
  }

  private popTrail(i:number,owner:number) {
    const s=this.states[i], c=this.choices[i]
    if(!s.trail || !s.held)return
    const event=this.event('block',i,s.held,undefined,undefined,owner)
    event.tags=styleTag.block
    if(s.held==='bazooka' && (s.charges||3)>1)s.charges=(s.charges||3)-1
    else s.rack.shift()
    c.hold=c.pelts=c.autoTimer=0
    c.press=undefined
    c.queue=c.aimBack=s.trail=false
  }

  private bite(i:number) {
    const d=this.racers[i], item=this.states[i].held
    for(let j=0;j<this.racers.length;j++){
      if(j===i || !this.live(j) || (i>=this.localCount && this.helps(j)))continue
      const other=this.racers[j], gap=d.distance-other.distance
      if(Math.abs(gap-hitch.reach)>hitch.tolerance || Math.abs(other.lateral-d.lateral)>hitch.tolerance)continue
      const kind=this.behaviour(item!).shots[0]
      this.popTrail(i,j)
      this.strike(j,{kind,owner:i,target:j,distance:d.distance,lateral:d.lateral,speed:0,sideSpeed:0,life:0},'bounce',{reward:false})
      return
    }
  }

  private stamp(i:number,k:number) {
    const rack=this.states[i].rack, fresh=rack[k]
    this.event('reveal',i,fresh.kind)
    if(this.pocketsOf(i)<2)return
    const match=rack.findIndex(p=>p!==fresh && !p.rolling && p.kind===fresh.kind && p.level<3)
    if(match<0)return
    // Keep the oldest pocket's position, including a press already queued.
    const older=rack[match]
    older.level=older.level===1?2:3
    older.hot=older.hot || fresh.hot
    older.charges=(this.behaviour(older.kind).charges ?? 0)>1 ? this.behaviour(older.kind).charges! : 0
    if(k===0)rack[0]=older
    rack.splice(k===0?match:k,1)
    const event=this.event('style',i,older.kind)
    event.tags=styleTag.fuse
    event.level=older.level
  }

  // The Switch button, else the automatic pick for a seat that has none, an
  // assisted one or a rival. Neither turns the rack under a use that is
  // queued, a burst still firing or a Hvellur winding up.
  private arrange(index:number,input?:Commands) {
    const s=this.states[index], c=this.choices[index]
    if(c.queue || s.trail || running(s,'gatling') || running(s,'shockwave'))return
    if(c.next){
      c.next=false
      c.manual=rackTime.manual
      const k=s.rack.findIndex((pocket,n)=>n>0 && !pocket.rolling)
      if(k>0){
        // The item a child chose gets its whole count before it fires itself.
        c.autoTimer=0
        this.bring(index,k)
      }
      return
    }
    if(input && !input.itemAuto && !this.helps(index))return
    if(c.manual>0 || input?.item || (c.pickRest>0 && !s.warning))return
    c.pickRest=.1
    const k=this.pickFor(index)
    if(k>0)this.bring(index,k,true)
  }

  // Turns the rack until pocket k is at the front.
  private bring(index:number,k:number,auto=false) {
    const {rack}=this.states[index]
    for(;k>0;k--)rack.push(rack.shift()!)
    this.choices[index].pickRest=rackTime.pick
    if(index>=this.localCount)return
    const event=this.event('switch',index,rack[0].kind)
    if(auto)event.auto=true
  }

  // The pocket the automatic pick wants in front: an answer to a live
  // warning, then an attack with a car in its sights (the rarest first), then
  // speed on a clear road. 0 leaves the order alone.
  private pickFor(index:number) {
    const s=this.states[index], help=this.difficulty==='rookie' && this.helps(index)
    if(s.warning>0 && !s.shield && !s.immune){
      let guard=-1
      for(let k=0;k<s.rack.length;k++){
        const {kind,rolling}=s.rack[k], entry=this.behaviour(kind)
        if(!rolling && entry.answers?.(this.host,index))return k
        if(guard<0 && entry.guard && (!rolling || help))guard=k
      }
      if(guard>=0)return guard
    }
    let best=0, most=0
    for(let k=0;k<s.rack.length;k++){
      const {kind,rolling,level}=s.rack[k], use=pickClass[kind as WeaponKind]
      if(rolling || itemBehaviours.isLegacy(this.behaviour(kind)))continue
      let worth=0
      if(use==='attack' && this.behaviour(kind).forecast(this.host,index,false)>=0)
        worth=10+level+(tierOf(kind as WeaponKind)==='jackpot' ? 20 : tierOf(kind as WeaponKind)==='rare' ? 10 : 0)
      else if(use==='speed' && !s.turbo && this.clearRoad(index))worth=1
      if(worth>most){most=worth;best=k}
    }
    return best
  }

  // No bend ahead that a boost would have to brake for.
  private clearRoad(index:number) {
    const at=this.racers[index].distance
    for(let ahead=0;ahead<=roomToBoost;ahead+=10){
      this.road=this.track.at(at+ahead,this.road)
      if(Math.abs(this.road.curvature)>1/minimumBoostRadius)return false
    }
    return true
  }

  private touch(index:number) {
    const driver=this.racers[index]
    const lap=Math.floor(driver.distance/this.length)
    const at=driver.distance-lap*this.length
    const n=this.practice?this.rows.findIndex(row=>Math.abs(row.distance-at)<=magnetRange)
      :this.rowIndex(at)
    const row=this.rows[n]
    if(!row || Math.abs(row.distance-at)>magnetRange)return
    const choice=this.choices[index]
    const visit=lap*this.rows.length+n
    if(visit<=choice.visited)return
    const s=this.states[index]
    const margin=this.helps(index)?.48:0
    // A magnet should not spend the whole row on a side cog while the
    // driver is lined up for the strip between or beside the prizes.
    const last=this.gates[row.end-1]
    const aligned=last?.kind==='pad' && Math.abs(last.lateral-driver.lateral)<last.width*.5+.22+margin
    const pockets=this.pocketsOf(index), full=s.rack.length>=pockets
    let nearest=Infinity,pickup:ItemGate|undefined,left:ItemGate|undefined
    for(let j=row.start;j<row.end;j++){
      const g=this.gates[j]
      // Even a magnet cannot reach through the median from the quick lane.
      if(row.fastSide && g.kind==='crate' && row.fastSide*driver.lateral>=0)continue
      const pull=g.kind==='crate' && s.magnet>0 && g.distance>=at && !aligned
      if(g.cooldown || (!pull && Math.abs(g.distance-at)>g.length*.5+.6))continue
      const miss=Math.abs(g.lateral-driver.lateral)
      if(g.kind==='crate'){
        // A waiting assisted player may trade at the next pickup instead
        // of auto-firing a missed attack into an empty stretch of road.
        const trade=choice.autoTimer===waitingForTarget || (this.practice && !this.practice[n].bonus)
        if(miss<nearest && (s.magnet>0 || miss<g.width*.5+.35+margin)){
          if(full && !trade)left=g
          else {
            pickup=g
            nearest=miss
          }
        }
      } else if(miss<g.width*.5+(g.kind==='mud'?-.1-margin:.22+margin)){
        choice.visited=visit
        choice.pickup=undefined
        if(g.kind==='pad'){
          s.pad=Math.max(s.pad,padCatch)
          choice.pad=g
          choice.padEnd=lap*this.length+g.distance+g.length*.5
          choice.lastAt=driver.distance
          s.slow=s.slip=0
          this.event('pad',index,null)
        } else if(!s.immune && !s.shield){
          s.slow=itemTime.slow
          this.event('mud',index,null)
        }
        return
      }
    }
    if(!pickup){
      // No room: the cog stays on the road, and the driver hears why once.
      if(left && pockets>1 && choice.refused!==visit){
        choice.refused=visit
        if(index<this.localCount)this.event('full',index,null,lap*this.length+left.distance,left.lateral)
      }
      return
    }
    choice.visited=visit
    // On the short circuits every seat gets its own draw per row. A
    // child following the pack still sees and can take the same prize.
    if(this.racing){
      choice.pickup=pickup
    } else {
      pickup.cooldown=(this.largeGrid?.16:.6)+(s.magnet?Math.max(0,pickup.distance-at)/Math.max(driver.speed,30):0)
      this.respawn.push(pickup)
    }
    this.open(index,pickup,lap,full,n)
  }

  /** The present of the elf stone out on the heath: one item into a free pocket. */
  gift(index=this.playerIndex) {
    const s=this.states[index],d=this.racers[index]
    if(!s || !this.enabled || !this.competitive || s.rack.length>=this.pocketsOf(index))return
    const lap=Math.floor(d.distance/this.length)
    this.open(index,{kind:'crate',distance:d.distance-lap*this.length,lateral:d.lateral,width:3,length:3,cooldown:0},lap,false)
  }

  private open(index:number,pickup:ItemGate,lap:number,full:boolean,n=-1) {
    const driver=this.racers[index],s=this.states[index],choice=this.choices[index],pockets=this.pocketsOf(index)
    let rank=1, count=1
    for(let j=0;j<this.racers.length;j++){
      if(j===index || !this.live(j))continue
      count++
      if(this.racers[j].distance>driver.distance)rank++
    }
    const traded=full ? s.rack.shift()?.kind : undefined
    const prize=this.practice?.[n]?.prize
    const separatedLast=rank===count && this.separated(index)
    const bucket=prize && prize!=='pad' ? undefined
      : bucketFor(rank,count,this.finish-driver.distance<410,separatedLast)
    const key=this.seed+Math.imul(index+1,0x17ecf3)
    const draws=pickup.twin && pockets-s.rack.length>1 ? 2 : 1
    for(let draw=0;draw<draws;draw++){
      const pocket=makePocket(!bucket ? prize as ItemKind
        : this.v2 ? choice.pickColumn(this.v2,key,{bucket,lane:laneOf(pickup.lateral),rank,count,separatedLast,
          behindLeader:this.behindLeader(index),fireworkInFlight:this.shots.some(shot=>this.itemOf(shot)==='firework'),
          holding:s.rack.map(held=>held.kind)},s.rack)
        : choice.pick(this.availableKinds,key,bucket,s.magnet>0,pickup.lateral))
      const front=!!traded || !s.rack.length
      if(front)s.rack.unshift(pocket)
      else s.rack.push(pocket)
      // A multi-shot item shows its charges from the stamp.
      const drawn=this.behaviour(pocket.kind)
      pocket.charges=(drawn.charges ?? 0)>1 ? drawn.charges! : 0
      pocket.drawnAt=driver.distance
      drawn.drawn?.(this.host,index)
      pocket.lane=pickup.lateral<0 ? -1 : pickup.lateral>0 ? 1 : 0
      pocket.rolling=this.practice?practiceReveal:itemTime.rolling+draw*rackTime.twin
      if(front){
        choice.autoTimer=0
        choice.queue=choice.aimBack=false
      }
      pocket.wait=draw*rackTime.twin+itemTime.rolling+(.45+hash(choice.draw+index*3+this.seed)%100/100)
        *(this.difficulty==='rookie'?1.55:this.difficulty==='club'?1:.69)
      const event=this.event('pickup',index,pocket.kind,lap*this.length+pickup.distance,pickup.lateral,undefined,traded)
      if(bucket)event.bucket=bucket
      pocket.event=event.id
    }
  }

  // A glancing touch gives a small kick. Staying on the strip earns the
  // remaining boost by distance ridden, never by idling over the trigger.
  private ride(index:number,pad:ItemGate) {
    const d=this.racers[index],c=this.choices[index],s=this.states[index]
    const margin=this.helps(index)?.48:0
    if(Math.abs(d.lateral-pad.lateral)<pad.width*.5+.22+margin){
      const metres=Math.min(c.padEnd,d.distance)-Math.max(c.lastAt,c.padEnd-pad.length)
      if(metres>0)s.pad+=metres/pad.length*(itemTime.pad-padCatch)
    }
    c.lastAt=Math.max(d.distance,c.lastAt)
    if(d.distance>=c.padEnd)c.pad=undefined
  }

  private apply(dt:number,index:number,input?:Commands){
    const p=this.racers[index],s=this.states[index],c=this.choices[index]
    if(c.shove>0){
      // A bounce or a spin carries the car sideways over about 0.3 s.
      const step=Math.min(c.shove,c.shoveRate*dt), lane=p.lateral+c.shoveSide*step
      // Over the shoulder and out into the heath, but nobody who drives with help.
      const road=this.edgeAt(p.distance), edge=this.helps(index) ? Math.max(road,Math.abs(p.lateral)) : p.openEdge?.(lane) ?? road
      c.shove-=step
      p.lateral=clamp(lane,-edge,edge)
    }
    const protectedDriver=this.helps(index)
    if(s.slow>0){
      // A full patch costs about 14% of coasting speed. Even at high
      // speed, gentle drag recovers quicker than a direct tyre impact.
      p.speed*=Math.exp(-dt*(protectedDriver?.12:.14))
      s.slow=Math.max(0,s.slow-dt)
    }
    if(s.slip>0)p.speed*=Math.exp(-dt*(protectedDriver?.07:.14))
    if(s.turbo>0 || s.pad>0 || s.magnet>0){
      if(!p.brake && !input?.handbrake && (input?.brake??0)<.09 && (input?.throttle??1)>.12){
        // At walking pace each small bit of strip can add less than one
        // simulation step. Pay only that fraction, even at a low tick rate.
        const duration=this.choices[index].turboDuration
        const thrust=duration===itemTime.jet || duration===4 || duration===3.3 || duration===4.4 ? 22:duration===recoveryTime?21:duration===itemTime.spring?19:13
        const force=Math.min(1,s.pad/dt)*17+(s.turbo>0?thrust:0)+(s.magnet>0?2.1:0)
        // Share the chassis' tuned boost limit with drift and nitro. On a
        // downhill run above that limit a pad should never brake the driver.
        const cap=Math.min(p.boostTop??92,(protectedDriver?78:92)*(p.wind??1))
        p.speed+=Math.min(Math.max(0,cap-p.speed),Math.min(22,force)*dt)
      }
      // Each new strip or item boost gets its own short hold. The driver's
      // own brake, handbrake or lift spends boost time as usual.
      if(c.heldEnd!==c.padEnd){c.heldEnd=c.padEnd;c.padHold=assistHold}
      if(s.turbo>c.turboSeen)c.turboHold=assistHold
      let padHeld=0,turboHeld=0
      if(p.brake && input && !input.handbrake && (input.brake??0)<=.08 && (input.throttle??1)>.12 &&
          this.assistedLocal(index)){
        if(s.pad>0)c.padHold-=padHeld=Math.min(dt,c.padHold)
        if(s.turbo>0)c.turboHold-=turboHeld=Math.min(dt,c.turboHold)
      }
      s.pad=Math.max(0,s.pad-dt+padHeld)
      s.turbo=Math.max(0,s.turbo-dt+turboHeld)
    }
    c.turboSeen=s.turbo
  }

  private assistedLocal(index:number) {
    return !this.network && index<this.localCount && this.difficulty==='rookie' && this.helps(index)
  }

  // Strictly ahead for homing, in road space for a loose tyre or oil slick.
  private next(index:number,range:number) {
    let target=-1
    for(let j=0;j<this.racers.length;j++){
      if(j===index || !this.live(j))continue
      const gap=this.racers[j].distance-this.racers[index].distance
      if(gap>0 && gap<range){target=j;range=gap}
    }
    return target
  }

  private edgeAt(distance:number,lateral?:number) {
    const road=this.edge+(airstrip.width-this.track.width)*.5*runwayFraction(this.track,distance)
    if(!this.track.openSides || lateral===undefined)return road
    return road+extraRoom(this.track,distance,lateral<0 ? -1 : 1)
  }

  // Trace the actual bank for a tyre that could reach a taper on the
  // runway or in a field. A straight run inside the road needs no trace.
  private reflectedLane(lateral:number,sideSpeed:number,distance:number,speed:number,t:number) {
    const end=lateral+sideSpeed*t
    if(Math.max(Math.abs(lateral),Math.abs(end))<=this.edge)return end
    if(this.track.id==='airport' || this.track.openSides){
      while(t>0){
        const step=Math.min(t,1/120)
        t-=step
        distance+=speed*step
        lateral+=sideSpeed*step
        const edge=this.edgeAt(distance,lateral)
        if(Math.abs(lateral)>edge){
          lateral=Math.sign(lateral)*edge
          sideSpeed=-Math.sign(lateral)*Math.abs(sideSpeed)
        }
      }
      return lateral
    }
    const span=this.edge*2
    const x=end+this.edge
    return span-Math.abs((x%(2*span)+2*span)%(2*span)-span)-this.edge
  }

  // Light the cue for an exposed rival on the current trajectory. This is
  // a forecast at this instant: steering and guards can still defeat it.
  get inRange() {return this.targetRacer>=0}
  get targetRacer() {return this.forecast(false)}
  get guardedRacer() {return this.forecast(true)}
  get immuneRacer() {
    const index=this.guardedRacer
    return index>=0 && this.states[index].immune>0?index:-1
  }
  // Keep the same visible timescale for a full hit and one second of
  // protection after a block. Remote snapshots carry the same timer.
  get immunityFraction() {
    const index=this.immuneRacer
    return index<0?0:Math.min(1,this.states[index].immune/itemTime.immune)
  }
  private forecast(guarded:boolean,index=this.playerIndex) {
    const s=this.states[index]
    if(!this.competitive || s.rolling || !s.held)return -1
    return this.behaviour(s.held).forecast(this.host,index,guarded)
  }
  private legacyForecast(guarded:boolean,index:number) {
    const s=this.states[index]
    if(!s.held || !this.aims(s.held))return -1
    const d=this.racers[index]
    const target=this.next(index,s.held==='bale'?240:180)
    if(target<0)return -1
    const rival=this.racers[target]
    // A held guard can answer all but a close tyre before it arrives.
    // Suppress the suggestion, but leave a deliberate throw available.
    const guard=this.states[target].immune>0 || this.states[target].shield>0 ||
      (this.guards(this.states[target].held) && (s.held!=='tyre' || rival.distance-d.distance>15))
    if(guard!==guarded)return -1
    const gap=rival.distance-d.distance-2.4
    const across=rival.sideSpeed??0
    if(s.held==='parcel'){
      // The parcel sails over traffic. Aim for a car that will reach
      // the landing spot after it settles rather than before it arrives.
      const landing=parcelSpeed(d.speed)*parcelTime.cast
      const eta=(landing-gap)/Math.max(.1,rival.speed)
      const lane=rival.lateral+clamp(across*.45,-2,2)
      return eta>=parcelTime.cast && eta<parcelTime.life && Math.abs(lane-d.lateral)<=halfWidth?target:-1
    }
    if(s.held==='bale'){
      const aim=Math.max(0,gap/Math.max(23,Math.min(53,gap*.34))-baleTime.dodge)
      const lane=rival.lateral+clamp(across*.32,-1.7,1.7)
      return Math.abs(lane-d.lateral)<halfWidth+aim*6?target:-1
    }
    const speed=Math.max(d.speed+45,74)
    const relative=speed-rival.speed
    if(relative<=0)return -1
    const t=Math.max(0,gap)/relative
    const lane=rival.lateral+clamp(across*Math.min(.45,t),-2,2)
    return t<=4.8 && Math.abs(this.reflectedLane(d.lateral,(d.steer??0)*17,d.distance+2.4,speed,t)-lane)<=tyreHalfWidth?target:-1
  }

  private assistReady(index:number) {
    const s=this.states[index]
    if(this.guards(s.held) && s.warning>0)return !s.shield && !s.immune
    // Under a warning, a weapon whose own timing says now answers the
    // threat without waiting for the auto-use clock. Only Hvellur's
    // look-ahead: every other weapon waits for the child's own press.
    if(s.warning>0 && s.held==='shockwave' && this.botReady(index))return true
    if(this.choices[index].autoTimer>waitingForTarget)return false
    if(s.held && this.aims(s.held))return this.forecast(false,index)>=0
    return this.botReady(index)
  }

  // Today's prizes keep their own discipline. Every weapon passes the shared
  // gates first: the post-pickup delay, guard timing, pack spacing on a large
  // grid and the assisted child's cool-off; then its own bot hook decides.
  // Some rivals save a prize for the last bend, and only one at a time aims
  // at a person (rival-minds.ts).
  minds?:{holds(index:number):boolean}
  private botReady(index:number) {
    const s=this.states[index], c=this.choices[index]
    if(index>=this.localCount && !s.warning && this.minds?.holds(index))return false
    const entry=this.behaviour(s.held!)
    if(itemBehaviours.isLegacy(entry))return entry.bot(this.host,index)
    if(s.rack[0].wait>0)return false
    if(entry.guard){
      if(s.shield || s.immune)return false
      if(s.warning>0)return s.warning<=itemTime.warning-this.botReaction()
    }
    if(c.delay>0)return false
    // With more pockets than one, a second boost waits for the first to end.
    if(this.pocketsOf(index)>1 && s.turbo>.1 && pickClass[entry.kind as WeaponKind]==='speed')return false
    if(entry.shots.length){
      if(index>=this.localCount && this.botRest)return false
      const target=this.next(index,240)
      if(target>=0 && target<this.localCount && this.choices[target].baleRest>0)return false
    }
    if(index<this.localCount || this.difficulty==='rookie' || !this.heats(s.held))return entry.bot(this.host,index)
    if(s.held==='mine' || s.held==='balebomb'){
      const pursuer=this.pursuer(index)
      if(!s.trail && c.hitchPocket!==s.rack[0] && pursuer>=0 && !this.behindLeader(index)){
        c.hitchPocket=s.rack[0]
        if(!this.helps(pursuer) && (this.difficulty==='pro' || this.host.roll()<.5)){
          s.trail=true
          c.hungFor=0
          this.event('style',index,s.held)
        }
      }
      if(s.trail){
        if(c.hungFor<hitch.hold)return false
        // A mine waits for its arm distance, a bale for a clear rear lane.
        // Keep the hitch as a defence if the pursuer runs up close.
        if(pursuer>=0 && this.helps(pursuer))return false
        if(s.held==='mine' ? !entry.bot(this.host,index) : pursuer<0 && !this.behindLeader(index))return false
        c.aimBack=true
        s.trail=false
        return true
      }
    }
    if(!entry.bot(this.host,index))return false
    const d=this.racers[index], station=d.distance%this.length
    if(entry.forecast(this.host,index,false)<0)return true
    for(const arc of rampArcs(this.track)){
      const lip=arc.start+(arc.end-arc.start)*jumpLip
      if(station<lip-60 || station>=arc.end)continue
      if(c.airPocket!==s.rack[0]){
        c.airPocket=s.rack[0]
        c.waitForLip=this.host.roll()<(this.difficulty==='pro'?.6:.25)
      }
      return !c.waitForLip || station>lip
    }
    return true
  }

  private botCatch(index:number) {
    if(this.difficulty!=='pro' || !this.states[index].warning)return false
    const glove=this.catchOf(index)
    if(!glove?.ready || this.helps(glove.shot.owner) || this.triedGlove.has(glove.shot))return false
    this.triedGlove.add(glove.shot)
    return this.host.roll()<.25 && this.attempt(index)
  }

  private pursuer(index:number) {
    let nearest=40, seat=-1
    const d=this.racers[index]
    for(let i=0;i<this.racers.length;i++){
      if(i===index || !this.live(i))continue
      const car=this.racers[i], gap=d.distance-car.distance
      if(gap>=8 && gap<=nearest && Math.abs(d.lateral-car.lateral)<2.2){nearest=gap;seat=i}
    }
    return seat
  }
  private botReaction() {return this.difficulty==='rookie'?.44:this.difficulty==='club'?.31:.22}
  // On Rookie a rival attacks now and then, not all the time.
  private restBots() {this.botRest=this.difficulty==='rookie'?6:this.difficulty==='club'?.9:.7}

  // The racer's distance behind the live leader, zero when leading.
  private behindLeader(index:number) {
    let lead=this.racers[index].distance
    for(let j=0;j<this.racers.length;j++)if(this.live(j))lead=Math.max(lead,this.racers[j].distance)
    return lead-this.racers[index].distance
  }

  private legacyBot(index:number) {
    const c=this.choices[index],s=this.states[index]
    const d=this.racers[index]
    const waits=c.delay>0 || s.rack[0].wait>0
    if(waits && this.racing)return false
    if(this.guards(s.held) && (s.shield || s.immune))return false
    if(this.guards(s.held) && s.warning>0){
      const reaction=this.difficulty==='rookie'?.44:this.difficulty==='club'?.31:.22
      return s.warning<=itemTime.warning-reaction
    }
    if(waits)return false
    // Space rival throws out across the pack. The driver's own button,
    // assisted actions, boosts and defensive reactions are always live.
    if(index>=this.localCount && this.botRest && s.held && (this.aims(s.held) || s.held==='oil'))return false
    // After a hit, let an assisted child recover before a bot deliberately
    // chases them again. Other targets and manual throws remain available.
    if(s.held && legacyReaction[s.held]==='flip'){
      const target=this.next(index,240)
      if(target>=0 && target<this.localCount && this.choices[target].baleRest>0)return false
    }
    if(s.held==='turbo' || s.held==='wave' || s.held==='jet' || s.held==='spring')return d.speed>10 && !d.brake
    if(s.held==='parcel' && this.forecast(false,index)>=0)return true
    if(s.held==='oil' || s.held==='parcel'){
      // Wait for a pursuer in the wake. Give them space to dodge the drop.
      const prime=s.held==='oil'?oilTime.prime:parcelTime.prime
      for(let j=0;j<this.racers.length;j++){
        if(j===index || !this.live(j))continue
        const rival=this.racers[j]
        const gap=d.distance-rival.distance-3-halfLength
        if(gap>Math.max(7,rival.speed*(prime+.1)) &&
          gap<Math.max(35,rival.speed*1.4) && Math.abs(d.lateral-rival.lateral)<2.2){
          c.aimBack=s.held==='parcel'
          return true
        }
      }
      return false
    }
    const guard=s.held==='shield' || s.held==='wool'
    if(guard || (s.held==='bale' && this.next(index,180)===-1 && this.finish-d.distance>210)){
      // Save a guard for a warning, surface hazard, or visible threat.
      // If the next cog is close, cover the pickup instead of hoarding it.
      if(guard && (s.slow || s.slip))return true
      const at=d.distance%this.length
      const row=this.upcoming(at,50)
      return !!row && row.distance>=at && row.distance-at<45 && this.gates[row.start]?.kind==='crate'
    }
    return true
  }

  // A last-place driver can earn longer thrust with a prize or a clean
  // pass attempt. No automatic acceleration, no change to the car's cap
  // and no penalty for the leader. Keep head-to-head play symmetrical.
  private separated(index:number) {
    const at=this.racers[index].distance
    let others=0
    for(let j=0;j<this.racers.length;j++){
      if(j===index || !this.live(j))continue
      if(this.racers[j].distance-at<100)return false
      others++
    }
    return others>=2
  }

  private use(index:number,dt:number) {
    const s=this.states[index]
    const choice=this.choices[index]
    const back=choice.aimBack
    const pocket=s.rack[0], item=pocket.kind
    const entry=this.behaviour(item)
    const launch=choice.press ?? (!this.heats(item) ? undefined : index<this.localCount
      ? this.style(index) : this.botLaunch(index,item))
    choice.press=undefined
    const heat=launch?.heat ?? this.heat(index,item)
    // A rival keeps the stronger prize for open competition. The same
    // buffer that cools the attack protects a child from extra volleys.
    const level=pocket.level>1 && index>=this.localCount && this.heats(item) &&
      this.sparesChild(index,item) ? 1 : pocket.level
    pocket.hot=0
    if(launch && (launch.tags&styleTag.draft))s.sogReady=0
    // A multi-shot item stays held until its last charge.
    const left=(entry.charges ?? 0)>1 ? (pocket.charges || entry.charges!)-1 : 0
    if(left>0){pocket.charges=left;choice.spacing=entry.spacing ?? 0}
    else s.rack.shift()
    if(this.pocketsOf(index)>1){
      choice.gap=rackTime.gap
      choice.fired=pocket
      // A rival breathes between two items, like after a pickup.
      if(left<=0 && index>=this.localCount)choice.delay=(.9+hash(this.seed^Math.imul(++choice.uses*64+index,0x5bd1e995))%1000/1000*.7)
        *(this.difficulty==='rookie'?1.55:this.difficulty==='club'?1:.69)
    }
    choice.autoTimer=0
    choice.queue=choice.aimBack=false
    const event=this.event('use',index,item)
    Object.assign(event,flames(heat))
    if(launch?.tags)event.tags=launch.tags
    if(level!==1)event.level=level
    if(entry.duration)this.runItem(index,item,entry.duration,heat,level)
    if(!itemBehaviours.isLegacy(entry) && entry.shots.length && index>=this.localCount && this.largeGrid && !this.network)this.restBots()
    const before=this.shotSerial
    entry.use(this.host,index,{dt,back,heat,level,air:!!(launch && launch.tags&styleTag.air)})
    if(index<this.localCount && launch && launch.age<sparkTime.early && (launch.tags&styleTag.slide)){
      launch.run=running(s,item)
      launch.shots=this.shots.filter(shot=>shot.owner===index && shot.id!>before)
      choice.early=Object.assign(launch,{item})
    }
  }

  private style(i:number,preview=false) {
    const s=this.states[i], window=this.helps(i) ? sparkTime.help : this.network && i>0 ? sparkTime.guest : sparkTime.late
    return shotStyle(this.track,this.racers[i],window,s.sogReady>0,!!s.rack[0]?.hot,preview)
  }
  private release(i:number,dt:number) {
    const c=this.choices[i], launch=c.press ?? c.early
    if(!launch)return
    launch.age+=dt
    const slide=this.racers[i].slide
    if(launch.age>sparkTime.early+1e-9){c.early=undefined;return}
    if(!(launch.tags&styleTag.slide) || !slide?.releasedTier || slide.released>dt+1e-9)return
    if(promote(launch,slide.releasedTier) && launch===c.early){
      Object.assign(this.event('style',i,c.early.item),flames(launch.heat),{tags:launch.tags})
      c.early=undefined
    }
  }
  private draft(i:number,dt:number) {
    const s=this.states[i], c=this.choices[i], bot=i>=this.localCount && !this.network
    if(bot && this.difficulty==='rookie')return
    s.sogReady=Math.max(0,s.sogReady-dt)
    c.wakeRest=Math.max(0,c.wakeRest-dt)
    if(c.wakeRest>1e-9){s.wake=-1;return}
    const fill=bot ? wakeTime.bot : this.helps(i) ? wakeTime.help : wakeTime.fill
    s.wake=wakeLeader(this.track,this.racers,i,this.host.live)
    s.sog=Math.max(0,s.sog+(s.wake<0 ? -2 : 1)*dt/fill)
    if(s.sog<1-1e-9)return
    s.sog=0
    c.wakeRest=wakeTime.cycle-fill
    s.sogReady=wakeTime.ready
    if(!bot)this.host.boost(i,wakeTime.boost)
    this.event('style',i,null).tags=styleTag.draft
  }

  // Hiti. A shot fired while the car slides leaves with a flame, judged on
  // the tick it leaves. A Basúka asks again for each rocket. Training
  // keeps its own prizes.
  private heats(kind:ItemKind|null|undefined) {
    return !!kind && heatKinds.includes(kind as WeaponKind) &&
      !itemBehaviours.isLegacy(this.behaviour(kind))
  }
  // The flames a seat's front item would leave with now, for the live
  // preview under its window.
  heatOf(index=this.playerIndex):Heat {
    const s=this.states[index]
    // A reel still turning never tells an attack by its flames.
    return this.competitive && !s?.rolling && this.heats(s?.held) ? this.choices[index].preview ?? (this.choices[index].press ?? this.style(index,true)).heat : 0
  }
  private heat(index:number,kind:ItemKind):Heat {
    if(!this.heats(kind))return 0
    if(index<this.localCount)return this.style(index).heat
    return this.botLaunch(index,kind).heat
  }
  private botLaunch(index:number,kind:ItemKind):Launch {
    const d=this.racers[index], s=this.states[index], c=this.choices[index]
    const launch:Launch={heat:0,tags:0,age:0,speed:d.speed}
    if(this.difficulty==='rookie' || this.sparesChild(index,kind))return launch
    const air=c.airPocket===s.rack[0] && c.waitForLip && isAirborne(this.track,d.distance)
    const drift=d.slide
    const releaseTier=!air && drift && drift.released<=sparkTime.late && drift.releasedTier>=2 && this.host.roll()<.5 ? drift.releasedTier : 0
    const sliding=!air && !releaseTier && (drift ? drift.on : this.bendShot(d))
    const sog=s.sogReady>0, caught=!!s.rack[0]?.hot
    launch.heat=heatFor({airborne:air,sliding,releaseTier,sog,caught})
    launch.tags=(air?styleTag.air:releaseTier?styleTag.release:sliding?styleTag.slide:0) |
      (sog?styleTag.draft:0) | (caught?styleTag.caught:0)
    return launch
  }
  private bendShot(d:ItemDriver) {
    // A rival on a plain line has no slide: in a loaded bend it gets the flame
    // on a share of its shots, from one seeded roll.
    const share=botSlideShare[this.difficulty]
    if(!share)return false
    this.road=this.track.at(d.distance,this.road)
    return Math.abs(this.road.curvature)*d.speed*d.speed>bendLoad && this.host.roll()<share
  }
  // A rival never fires hot at a driver who races with help, nor with one
  // close enough to be caught in a wider blast.
  private sparesChild(index:number,kind:ItemKind) {
    const entry=this.behaviour(kind)
    const open=entry.forecast(this.host,index,false), target=open>=0 ? open : entry.forecast(this.host,index,true)
    if(target>=0 && this.helps(target))return true
    for(let j=0;j<this.localCount;j++){
      if(!this.helps(j) || !this.live(j))continue
      const gap=this.racers[j].distance-this.racers[index].distance
      if(Math.abs(gap-Math.round(gap/this.length)*this.length)<childRoom)return true
    }
    return false
  }
  // The one-button child: in a slide, with a car in its sights, the game
  // fires an attack before the clock runs out, so the bigger shot is the one
  // the child sees. The prize gets a moment on show first.
  private showy(index:number) {
    const left=this.choices[index].autoTimer
    return left>=1 && left<=itemTime.autoUse-onShow && this.heatOf(index)>0 &&
      pickClass[this.states[index].held as WeaponKind]==='attack' && this.forecast(false,index)>=0
  }

  // A used item keeps running beside the others: a Vörn still stands while a
  // Túrbó burns. The same kind starts over. Past the cap the item nearest
  // its end goes first, and one with a closing act (a landing, a blast)
  // plays it.
  private runItem(index:number,kind:ItemKind,seconds:number,heat:Heat=0,level:Pocket['level']=1) {
    const s=this.states[index]
    stopRunning(s,kind)
    while(s.actives.length>=maxRunning){
      const acts=(run:Running)=>this.behaviour(run.kind).tick ? 1 : 0
      const gone=s.actives.reduce((a,b)=>acts(b)-acts(a) || b.left-a.left<0 ? b : a)
      gone.left=0
      this.behaviour(gone.kind).tick?.(this.host,index,0,gone)
      stopRunning(s,gone.kind)
    }
    s.actives.unshift({kind,left:seconds,heat,level})
  }

  private legacyUse(index:number,item:LegacyKind,dt:number,back:boolean) {
    const s=this.states[index]
    const choice=this.choices[index]
    switch(item) {
      case 'shield':
        this.guardTail[index]=undefined
        s.shield=Math.max(s.shield,itemTime.shield)
        s.slow=s.slip=0
        return
      case 'spring':
      case 'wool':
      case 'wave':
      case 'jet':
        if(item==='spring'){
          // A prompt press must cover the warning it answers. The timer
          // already advanced this tick, but contact is resolved below.
          // Snapshot it once so later alerts cannot prolong this guard.
          const remaining=s.warning>0 ? Math.min(itemTime.warning,s.warning+dt) : 0
          s.immune=Math.max(s.immune,itemTime.spring,remaining)
        }
        if(item==='wool'){
          this.guardTail[index]=undefined
          s.shield=itemTime.woolGuard
        }
        if(item==='wave')s.magnet=Math.max(s.magnet,itemTime.waveMagnet)
        // A short burst must never cancel a longer passing boost.
        if(s.turbo<itemTime[item])choice.turboDuration=s.turbo=itemTime[item]
        s.slow=s.slip=0
        return
      case 'turbo':
        // Spending an item during a well-timed pass must not end it early.
        if(s.turbo<=itemTime.turbo){
          choice.turboDuration=s.turbo=this.separated(index)?recoveryTime:itemTime.turbo
        }
        s.slow=s.slip=0
        return
      case 'magnet':
        s.magnet=itemTime.magnet
        if(this.separated(index))choice.turboDuration=s.turbo=recoveryTime
        return
    }
    const d=this.racers[index]
    if(index>=this.localCount && this.largeGrid && !this.network){
      this.restBots()
    }
    // A rear bale rolls straight down this lane. It can never turn around
    // to pursue the car in front, or home in on a driver who dodges.
    const target=item==='bale' && !back?this.next(index,240):-1
    const oil=item==='oil', tyre=item==='tyre',parcel=item==='parcel'
    const speed=oil?0:parcel?(back?0:parcelSpeed(d.speed)):back?(tyre?-32:-18)
      :Math.max(d.speed+(tyre?45:30),tyre?74:56)
    this.launch({
      kind:item,owner:index,target,distance:d.distance+(oil || back?-3:2.4),lateral:d.lateral,
      speed,sideSpeed:tyre?(d.steer??0)*17:0,life:oil?oilTime.life:parcel?parcelTime.life:tyre?4.8:baleTime.life,
    })
  }

  private launch(shot:ItemShot) {
    shot.id??=++this.shotSerial
    if(this.travelling){this.pending.push(shot);return}
    if(this.shots.length>=32)this.clearWarning(this.shots.shift()!)
    this.shots.push(shot)
  }

  private remove(shot:ItemShot) {
    if(this.travelling){this.spent.add(shot);return}
    const at=this.shots.indexOf(shot)
    if(at<0)return
    this.clearWarning(shot)
    this.shots.splice(at,1)
  }

  private alert(shot:ItemShot,target:number) {
    shot.target=target
    this.warnings.set(shot,shot.life)
    this.states[target].warning=itemTime.warning
    this.event('warning',target,this.itemOf(shot),shot.distance,shot.lateral)
  }

  // Protection hides the change-lane cue. If a guard runs out during an
  // active warning, finish covering that one approach. The meter stays at
  // its last tick and another warning cannot renew this guard.
  private covering(index:number) {
    let shot=this.guardTail[index]
    if(!shot){
      for(const candidate of this.shots){
        if(candidate.target!==index || !this.warnings.has(candidate))continue
        shot=this.guardTail[index]=candidate
        break
      }
    }
    if(!shot || shot.target!==index)return false
    const warned=this.warnings.get(shot)
    return warned!==undefined && warned-shot.life<itemTime.warning
  }

  // A straight-running bale, a bouncing tyre or a patch of oil may cross
  // another driver's path. Forecast the first crossing on this line.
  private crossing(shot:ItemShot,prime:number,before=Infinity,at=shot.distance) {
    const tyre=shot.kind==='tyre'
    const speed=shot.kind==='parcel'?0:shot.speed
    const direction=speed<=0?-1:1
    let soonest:number=itemTime.warning,target=-1
    for(let j=0;j<this.racers.length;j++){
      if(shot.owner===j || !this.live(j))continue
      const d=this.racers[j]
      // Only tyres can change lanes during this forecast.
      const width=shot.kind==='bazooka.rocket' ? Math.min(4,(carHalf.width+.35)*amp(shot.heat)+.9*((shot.level ?? 1)-1)) : halfWidth
      if(!tyre && Math.abs(shot.lateral-d.lateral)>width)continue
      const relative=direction*(speed-d.speed)
      if(relative<=0)continue
      const delta=d.distance-at
      const gap=direction*(delta-Math.round(delta/this.length)*this.length)
      if(gap>=before)continue
      const t=gap/relative
      if(t<0 || t>soonest || t>shot.life || t+halfLength/relative<prime)continue
      if((shot.kind==='bale' || this.homing.has(shot)) && (gap-halfLength)/relative<baleTime.dodge)continue
      if(tyre && Math.abs(this.reflectedLane(shot.lateral,shot.sideSpeed,at,speed,t)-d.lateral)>tyreHalfWidth)continue
      soonest=t
      target=j
    }
    return target
  }

  private warnCrossing(shot:ItemShot,prime:number,at=shot.distance) {
    if(shot.target>=0){
      const delta=this.racers[shot.target].distance-at
      const direction=shot.speed<=0 || shot.kind==='parcel'?-1:1
      const gap=direction*(delta-Math.round(delta/this.length)*this.length)
      if(this.live(shot.target) && gap>=-halfLength){
        // Prefer the first car crossing a visible spill when it will
        // arrive well before the next alerted driver.
        if(shot.kind!=='oil' || this.redirected.has(shot))return
        const warned=this.warnings.get(shot)
        if(warned===undefined || warned-shot.life<.21)return
        const old=this.racers[shot.target]
        const eta=gap/Math.max(.01,old.speed)
        if(eta<0.23+0.08)return
        const target=this.crossing(shot,prime)
        if(target<0 || target===shot.target)return
        const r=this.racers[target]
        const dist=shot.distance-r.distance
        const t=(dist-Math.round(dist/this.length)*this.length)/r.speed
        if(t<0.23 || t+0.08>eta)return
        this.redirected.add(shot)
        this.clearWarning(shot)
        this.alert(shot,target)
        return
      }
      this.clearWarning(shot)
    }
    const target=this.crossing(shot,prime,Infinity,at)
    if(target>=0)this.alert(shot,target)
  }

  private clearWarning(shot:ItemShot) {
    const target=shot.target
    if(target<0)return
    shot.target=-1
    if(!this.warnings.delete(shot))return
    for(const other of this.shots)if(other.target===target && this.warnings.has(other))return
    this.states[target].warning=0
  }

  // Each shot's own item moves it, then resolves a strike or a spent shot.
  // Every shot steps once a tick: launches and removals from inside a hook
  // wait until the loop ends, so no index shifts under it.
  private travel(dt:number) {
    this.travelling=true
    for(let i=this.shots.length-1;i>=0;i--){
      const shot=this.shots[i]
      if(this.spent.has(shot))continue
      if((shot.life-=dt)<=0){this.clearWarning(shot);this.shots.splice(i,1);continue}
      const owner=this.shotOwner(shot)
      const struck=owner.step(this.host,shot,dt)
      if(struck===keepShot)continue
      this.clearWarning(shot)
      if(struck!==spendShot)owner.collide(this.host,shot,struck)
      this.shots.splice(i,1)
    }
    this.travelling=false
    if(this.spent.size){
      for(const shot of this.spent)this.remove(shot)
      this.spent.clear()
    }
    if(this.pending.length){
      for(const shot of this.pending)this.launch(shot)
      this.pending.length=0
    }
  }

  private legacyStep(shot:ItemShot,dt:number):number {
    const airborne=shot.kind==='bale'?shot.life-baleTime.life+baleTime.launch
      : shot.kind==='oil'?shot.life-oilTime.life+oilTime.prime
      : shot.kind==='parcel'?shot.life-parcelTime.life+parcelTime.prime:0
    if(shot.kind==='parcel' && shot.speed>0){
      // Forecast the landing site while the parcel is in the air. It
      // cannot hit a passing car until it comes to rest on the road.
      const flight=shot.life-parcelTime.life+parcelTime.cast
      shot.distance+=shot.speed*clamp(flight+dt,0,dt)
      if(flight>1e-8){
        this.warnCrossing(shot,flight,shot.distance+flight*shot.speed)
        return keepShot
      }
      shot.speed=0
    }
    if(shot.kind==='bale' && shot.target>=0 && !this.looseBales.has(shot))this.chase(shot,dt,airborne)
    if(shot.kind==='bale' && shot.target<0){
      this.looseBales.add(shot)
      shot.sideSpeed=0
    }
    if(shot.kind!=='bale' || this.looseBales.has(shot))this.warnCrossing(shot,airborne)
    this.move(shot,dt)
    // Interception above can reassign a bale. Only the warned driver
    // can take the eventual hit, even if other cars overlap it.
    const bale=shot.kind==='bale'
    if(airborne>0 || (bale && shot.target<0))return keepShot
    const j=this.contact(shot,shot.kind==='tyre'?tyreHalfWidth:halfWidth,bale?shot.target:-1)
    // A last-second cut-in cannot take an unannounced hit. Age the
    // warning for this particular bale, even if a second cue overlaps.
    if(j>=0 && bale){
      const warned=this.warnings.get(shot)
      if(warned===undefined || warned-shot.life+1e-8<baleTime.dodge ||
        warned-shot.life>itemTime.warning)return keepShot
    }
    return j
  }

  // The bale's chase on its target: speed, commit, cut-in and warning.
  private chase(shot:ItemShot,dt:number,airborne:number) {
    if(shot.target<0)return
    {
      if(!this.live(shot.target))this.clearWarning(shot)
      else {
        const d=this.racers[shot.target]
        const gap=d.distance-shot.distance
        // A hot rocket closes faster. The alert below reads the same numbers,
        // so its warning still runs the full time.
        const reach=amp(shot.heat), minimumChase=23*reach, deceleration=24
        const chase=Math.max(minimumChase,Math.min(53*reach,gap*.34*reach))
        const cruising=Math.max(d.speed+chase,shot.speed-dt*deceleration)
        // Let a point-blank throw arc overhead before rolling into traffic.
        // Keep a nearby rival just ahead until they can react to the cue.
        shot.speed=airborne>0 ? clamp(d.speed+(gap-3)/(airborne+dt),0,cruising) : cruising
        // Once committed, the bale must hold its line. A driver can take
        // the opposite lane on the warning even without a guard.
        if(gap<halfLength+baleTime.dodge*(cruising-d.speed))this.committed.add(shot)
        shot.sideSpeed=this.committed.has(shot)?0:clamp((d.lateral-shot.lateral)*3,-9,9)
        // A nearer car can enter the line while the bale is chasing the
        // original rival. Warn that driver and give up all further homing.
        const crossing=airborne<=0 && gap>halfLength?this.crossing(shot,0,gap):-1
        if(crossing>=0 || (gap< -3 && airborne<=0))this.clearWarning(shot)
        else if(!this.warnings.has(shot)){
          // Launch speed decays to a 23 m/s closing speed. Only count
          // excess speed while it lasts or the cue can expire before impact.
          const excess=cruising-d.speed-minimumChase
          const braking=Math.min(itemTime.warning,excess/deceleration)
          const alarm=minimumChase*itemTime.warning+braking*(excess-.5*deceleration*braking)
          if(gap<alarm)this.alert(shot,shot.target)
        }
      }
    }
  }

  // Along the road at its speed, bouncing off the edge; true on contact.
  private move(shot:ItemShot,dt:number) {
    shot.distance+=shot.speed*dt
    shot.lateral+=shot.sideSpeed*dt
    const edge=this.edgeAt(shot.distance,shot.lateral)
    if(Math.abs(shot.lateral)<=edge)return false
    shot.lateral=Math.sign(shot.lateral)*edge
    if(shot.lateral*shot.sideSpeed>0)shot.sideSpeed*=-1
    return true
  }

  // The first live car other than the owner that this shot overlaps, or -1.
  private contact(shot:ItemShot,width:number,only=-1) {
    const first=only>=0?only:0, end=only>=0?only+1:this.racers.length
    for(let j=first;j<end;j++){
      if(shot.owner===j || !this.live(j) || running(this.states[j],'elf'))continue
      const d=this.racers[j]
      if(Math.abs(d.lateral-shot.lateral)>width)continue
      const separation=d.distance-shot.distance
      const gap=separation-Math.round(separation/this.length)*this.length
      if(Math.abs(gap)>halfLength)continue
      return j
    }
    return -1
  }

  // Which way a blow throws this car: from where it came, what the car was
  // doing, and who is close in front.
  private flightFor(index:number,shot:ItemShot,kind:ReactionClass,item:string,exposed:boolean,soft:boolean):ReactionMark {
    const d=this.racers[index], delta=shot.distance-d.distance, ahead=this.next(index,17), choice=this.choices[index]
    const edge=(side:-1|1)=>(soft ? undefined : d.openEdge?.(side*(this.edge+1))) ?? this.edgeAt(d.distance)
    return chooseFlight({kind,item,ahead:delta-Math.round(delta/this.length)*this.length,right:shot.lateral-d.lateral,
      sliding:d.slide?.on ? Math.sign(d.steer ?? 0) : 0,
      close:ahead>=0 && Math.abs(this.racers[ahead].lateral-d.lateral)<2 ? this.racers[ahead].distance-d.distance : Infinity,
      room:[edge(-1)+d.lateral,edge(1)-d.lateral],exposed,soft,confined:this.confined(index),
      seed:hash(this.seed^Math.imul(this.serial+1,0x3c6ef372)),heat:shot.heat,last:choice.flown}) as ReactionMark
  }
  // The hidden people's fingers: the front item of one car, if it is not in use, into a free pocket of the other.
  private swipe(index:number,from:number) {
    const s=this.states[index], other=this.states[from], front=other.rack[0]
    if(!front || front.rolling || other.trail || s.rack.length>=this.pocketsOf(index))return
    other.rack.shift()
    const c=this.choices[from]
    c.hold=c.pelts=c.autoTimer=0
    c.press=undefined
    c.queue=c.aimBack=false
    const pocket=makePocket(front.kind), event=this.event('style',index,front.kind,undefined,undefined,from)
    event.tags=styleTag.catch
    pocket.level=front.level
    pocket.charges=front.charges
    pocket.event=event.id
    pocket.drawnAt=this.racers[index].distance
    if(index>=this.localCount)pocket.wait=.6
    s.rack.push(pocket)
    return front.kind
  }
  private confined(index:number) {return inRaceLoop(this.track,this.racers[index].distance)}

  /** Thrown up by an item without a blow: the hot spring. Nothing is lost, and nobody is touched meanwhile. */
  private fly(index:number,pose:FlightPose,side:-1|1=1,power=1) {
    const s=this.states[index], d=this.racers[index]
    // Under a roof or inside a loop only a hop.
    const mark:ReactionMark={kind:'bounce',pose:this.confined(index) ? 'toss' : pose,soft:this.helps(index),side,power,seed:hash(this.seed^Math.imul(this.serial+1,0x3c6ef372))&255}
    s.reaction=d.reaction=mark
    s.react=d.react=0
    this.choices[index].fall=undefined
    const flight=flightOf(mark)
    if(flight)s.immune=Math.max(s.immune,flight.length)
    return flight
  }

  // In local assisted Rookie the same uninterrupted one-second minimum
  // covers loose hazards and a close bale after its launch grace. The hazard
  // is spent and the normal block mark still appears. No free immunity.
  private assistedSave(index:number,shot:ItemShot) {
    if(!this.assistedLocal(index))return false
    return shot!==this.shown[index] || this.shownFor[index]+1e-8<1
  }

  // A weapon may soak a pelt on a guard without popping it, aggregate
  // pelts into one event with a count, and withhold the pass reward. The
  // guarding seat's own item may take the block over first.
  private strike(index:number,shot:ItemShot,reaction:ReactionClass,hit:StrikeOptions={}){
    const item=this.itemOf(shot)
    const s=this.states[index],driver=this.racers[index]
    const count=hit.count===undefined ? undefined : Number.isFinite(hit.count) ? clamp(Math.round(hit.count),1,maxPelts) : 1
    if(s.trail && rearBlock(shot,driver,this.length)){
      if(shot.kind==='gatling.stream'){
        const c=this.choices[index]
        c.pelts+=count ?? 1
        if(c.pelts<hitch.pelts)return
        const overflow=c.pelts-hitch.pelts
        this.popTrail(index,shot.owner)
        if(overflow>0)this.strike(index,shot,'wobble',{count:overflow,reward:false})
      }else this.popTrail(index,shot.owner)
      return
    }
    for(const run of s.actives){
      const guard=itemBehaviours.get(run.kind,this.legacyDeck)
      if(guard?.block && !itemBehaviours.isLegacy(guard) && guard.block(this.host,index,shot,reaction))return
    }
    if(s.immune>0 || s.shield>0 || this.assistedSave(index,shot)){
      if(!s.immune && s.shield && !hit.soak){
        const guard=running(s,'shield')
        if(guard?.stops && guard.stops>1)guard.stops--
        else {s.shield=0;s.immune=1}
      }
      const event=this.event('block',index,item,driver.distance,driver.lateral,shot.owner)
      if(count!==undefined)event.count=count
      if(!s.immune && !s.shield)event.deflected=true
      return
    }
    // The item picks the reaction class; the class sets the speed cost,
    // the lock, the shove and the immunity. Severity scales the cost only.
    const spec=reactionSpec[reaction]
    // One hit should open a lane, not wipe out a whole pack. Limit the
    // speed cost according to the gap to the second pursuer. No teleporting
    // or forced changes of position. An assisted driver keeps full steering.
    let first=Infinity,second=Infinity,leading=true
    for(let j=0;j<this.racers.length;j++){
      const gap=driver.distance-this.racers[j].distance
      if(gap<0)leading=false
      if(j===index || gap<0 || !this.live(j))continue
      if(gap<first){second=first;first=gap}
      else if(gap<second)second=gap
    }
    const launcher=this.shotOwner(shot), old=itemBehaviours.isLegacy(launcher)
    // On a circuit a weapon's hit is a flight; a pelt and the old prizes stay on the road.
    const flies=!this.legacyDeck && !old && reaction!=='wobble', cost=hitCost[reaction]
    const severity=clamp(second*.38/Math.max(1,driver.speed*.27),flies ? .62 : .5,1)*
      (this.helps(index)?.55:1)
    const wind=driver.wind??1, before=driver.speed, choice=this.choices[index]
    driver.speed*=1-(1-(flies ? cost.blow : spec.speed))*severity/wind
    s.hit=itemTime.hit
    const soft=this.helps(index), exposed=exposedSeat(driver.car?.id ?? '')
    // Legacy hits keep their flat pose; a weapon's pose follows its kind.
    const posed=old?'bazooka':launcher.kind as WeaponKind
    s.reaction=flies ? this.flightFor(index,shot,reaction,posed,exposed,soft) : {kind:reaction,pose:poseFor(posed,reaction,exposed),soft}
    s.react=0
    const flight=flightOf(s.reaction)
    choice.fall=undefined
    if(flight){
      const pace=flightPace(s.reaction)
      choice.flown=s.reaction.pose
      choice.fall={at:flight.air,speed:before*(1-(1-cost.blow*cost.landing)*severity/wind),pace:pace<1 ? before*pace : Infinity}
      // Over the roof of the one in front, however slow that leaves the rest of the lap.
      if(s.reaction.pose==='vault'){
        const j=this.next(index,17), clear=j<0 ? 0 : this.racers[j].speed+(this.racers[j].distance-driver.distance+7)/flight.air
        driver.speed=clamp(clear,driver.speed,before*1.04)
      }
    }
    driver.reaction=s.reaction
    driver.react=0
    scorch(driver,posed,reaction,shot)
    const [least,most]=spec.shove
    choice.shoveRate=shoveRate
    if(flight){
      const thin=s.reaction.pose==='toss' && this.confined(index) ? .3 : 1
      choice.shove=flight.across*thin/wind
      choice.shoveRate=flight.across/flight.air
      choice.shoveSide=flight.side
    }else if(most>0){
      choice.shove=(least+(most-least)*severity)/wind
      // Away from the shot, or to the side with more road.
      choice.shoveSide=Math.sign(driver.lateral-shot.lateral) || (driver.lateral>0 ? -1 : 1)
    }
    if(this.assistedLocal(index)){
      this.choices[index].baleRest=12
    }
    // The legacy oil slick keeps its slide and the protection that stops a
    // second slick trapping a slow driver, though its class is the wobble.
    // Whatever strikes once, a puddle too, leaves him alone for as long as a
    // flight does. The pelts of a Gatling count together, so they come close.
    const once=!this.legacyDeck && !old && count===undefined
    s.immune=item==='oil' ? itemTime.immune : flight ? Math.max(mercy,spec.immunity,flight.length+cost.shelter) : once ? mercy : spec.immunity
    if(item==='oil')s.slip=itemTime.slip*severity
    const event=this.event('hit',index,item,driver.distance,driver.lateral,shot.owner)
    event.reaction=reaction
    if(count!==undefined)event.count=count
    // A clean attack earns a short opening to pass. A guard or a dodge
    // denies this benefit. Avoid stacking boosts or farming lapped cars.
    const owner=this.racers[shot.owner]
    if(hit.reward!==false && this.live(shot.owner) && driver.distance>owner.distance && driver.distance-owner.distance<200){
      const source=this.states[shot.owner]
      // A clean challenge for first gets an extra chance to pull alongside on
      // Pro. Same rule for both sides, with no further speed loss for the lead.
      const bonus=leading && this.difficulty==='pro'?proLeaderBonus:0
      const duration=this.separated(shot.owner)?recoveryTime:(item==='tyre'?2.4:2.1)+bonus
      if(duration>source.turbo)this.choices[shot.owner].turboDuration=source.turbo=duration
    }
  }
}
