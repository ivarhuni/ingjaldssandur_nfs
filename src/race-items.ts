import { airstrip, runwayFraction } from './airstrip'
import { isDescent } from './descent'
import { tr } from './i18n'
import { firstRaceRow, raceRows, type RaceRow } from './race-rows'
import { raceStunts } from './race-stunts'
import { isRacingTrack } from './tracks'
import type { Drive, Racer, Track, TrackFrame } from './types'

export const practiceItemKinds = ['bale','tyre','oil','turbo','shield','magnet'] as const
const circuitItems = [...practiceItemKinds,'spring','parcel'] as const
export const itemKinds = [...circuitItems,'wool','wave','jet'] as const
export type ItemKind = typeof itemKinds[number]
export const canAimBack = (kind:ItemKind) => kind==='bale' || kind==='tyre' || kind==='parcel'
export const defensive = (kind:ItemKind|null) => kind==='shield' || kind==='wool' || kind==='spring'

function circuitDeck(id:string):readonly ItemKind[] {
  switch(id){
    case 'brekka':return [...circuitItems,'wool']
    case 'saebol':return [...circuitItems,'wave']
    case 'airport':return [...circuitItems,'jet']
    default:return circuitItems
  }
}

const reveal=.55
export const itemTime = {rolling:reveal,buffer:reveal,autoUse:4,turbo:2.2,shield:7,magnet:8,pad:1.2,slow:1.1,slip:.9,hit:.48,immune:2.5,warning:1.25,
  spring:1.1,wool:.85,woolGuard:10,wave:2.5,waveMagnet:4,jet:3.1} as const
export const baleTime = {life:6.4,launch:.55,dodge:.5} as const
export const oilTime = {life:12,prime:.75} as const
export const parcelTime = {life:9,cast:.85,prime:.4} as const
const parcelSpeed=(speed:number)=>Math.max(72,speed+51)
const halfLength=2.25, halfWidth=1.83, tyreHalfWidth=1.35
export const oilFootprint = {halfLength,halfWidth} as const
const magnetRange=24
const padLength=30
const padCatch=.04
const minimumBoostRadius=48
const waitingForTarget=.01
const proLeaderBonus=1.1
const recoveryTime=6.5
// While only the corner assist brakes a local assisted Rookie seat, each
// strip and each item boost keeps this much time for the same push after.
const assistHold=.25

const labels = {
  bale: ['Hay bale','Heyrúlla','Chase the next car','Eltu næsta bíl'],
  tyre: ['Spare tyre','Varadekk','Bounce off edges','Skoppaðu milli kanta'],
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
export const itemName = (id:ItemKind) => tr(labels[id][0],labels[id][1])
export const itemHint = (id:ItemKind) => tr(labels[id][2],labels[id][3])

export interface ItemGate {
  kind:'crate'|'pad'|'mud'
  distance:number
  lateral:number
  width:number
  length:number
  cooldown:number
}
export interface PracticeRow {
  distance:number
  prize:ItemKind|'pad'
  bonus?:boolean
}
export interface ItemShot {
  kind:'bale'|'tyre'|'oil'|'parcel'
  owner:number
  target:number
  distance:number
  lateral:number
  speed:number
  sideSpeed:number
  life:number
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
  held:ItemKind|null
  rolling:number
  shield:number
  magnet:number
  turbo:number
  pad:number
  slow:number
  slip:number
  hit:number
  immune:number
  warning:number
}
export interface ItemEvent {
  id:number
  kind:'pickup'|'use'|'hit'|'block'|'pad'|'mud'|'warning'
  racer:number
  owner?:number
  deflected?:boolean
  traded?:ItemKind
  item:ItemKind|null
  distance:number
  lateral:number
  age:number
}

// A short-notice assisted deflection has its own world feedback. It must
// never hide another warning behind the shield confirmation in the HUD.
export function recentGuard(events:readonly ItemEvent[],index:number) {
  return events.some(e=>e.kind==='block' && !e.deflected && e.racer===index && e.age<.72)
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

type Driver = Pick<Racer,'distance'|'lateral'|'speed'|'finished'> &
  Partial<Pick<Racer,'steer'|'brake'>> & {readonly boostTop?:number; readonly sideSpeed?:number}
type Commands = Partial<Pick<Drive,'item'|'itemBack'|'throttle'|'brake'|'handbrake'>> & {active?:boolean}
type Level = 'rookie'|'club'|'pro'
interface Row {distance:number; start:number; end:number; fastSide?: -1 | 1}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const hash=(seed:number)=>{
  let n=seed|0
  n=Math.imul(n ^ n>>>16,0x7feb352d)
  n=Math.imul(n ^ n>>>15,0x846ca68b)
  return (n ^ n>>>16)>>>0
}

function state():ItemState {
  return {held:null,rolling:0,shield:0,magnet:0,turbo:0,pad:0,slow:0,slip:0,hit:0,immune:0,warning:0}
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
  baleRest=0
  down=false
  pad?:ItemGate
  padEnd=0
  lastAt=0
  heldEnd=0
  padHold=0
  turboHold=0
  turboSeen=0
  pick(deck:readonly ItemKind[],key:number, rank:number, count:number, nearFinish:boolean, magnet:boolean, lane:number, separated:boolean):ItemKind {
    const weights=rank===1 ? (nearFinish?frontRun:lead)
      : nearFinish?lastRun:separated?recover:rank===count?chase:pack
    const bias=lane<0?blue:lane>0?red:gold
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
}

// The second camera swaps only the two local drivers. All AI indices,
// including the -1 sentinel for a shot without a target, stay unchanged.
const swapLocal = (index:number) => index===0 ? 1 : index===1 ? 0 : index

// The simulated lanes are shared by the player, every rival and the LAN host.
// Distance is absolute on drivers and moving props, lap-relative on the gates.
// A constant pitch lets a tick test one nearby row, even on very long routes.
export class RaceItems {
  private readonly circuit:boolean
  private readonly prizes:boolean
  private running=true
  get enabled(){return this.running && this.circuit}
  get competitive(){return this.running && this.prizes}
  readonly availableKinds:readonly ItemKind[]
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
  playerIndex=0
  get player(){return this.states[this.playerIndex]}
  get riddenPad(){return this.choices[this.playerIndex].pad}
  get itemQueued(){return this.choices[this.playerIndex].queue}
  get turboDuration(){return this.choices[this.playerIndex].turboDuration}
  // Only the winning cog disappears for this driver, even when a magnet
  // collects it early and the car comes to a stop before reaching the row.
  collected(gate:ItemGate) {
    const choice=this.choices[this.playerIndex]
    if(!this.racing || choice.pickup!==gate)return false
    const lap=Math.floor(this.racers[this.playerIndex].distance/this.length)
    return choice.visited===lap*this.rows.length+Math.round((gate.distance-this.first)/this.pitch)
  }
  choiceAt(index:number):Readonly<Pick<Choice,'queue'|'turboDuration'|'autoTimer'|'pickup'>> {
    return this.choices[index]
  }
  showChoice(index:number,queue:boolean,turboDuration:number,autoTimer=0,pickup?:ItemGate) {
    const choice=this.choices[index]
    choice.queue=queue
    choice.autoTimer=autoTimer
    choice.turboDuration=turboDuration
    // Hosted races are one lap. The host supplies this seat's last cog
    // even when its pickup animation has already expired on the guest.
    choice.pickup=pickup
    choice.visited=pickup?Math.round((pickup.distance-this.first)/this.pitch):-1
  }

  constructor(
    private readonly track:Track, private readonly racers:readonly Driver[],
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
    this.availableKinds=this.racing && !practice?circuitDeck(track.id):practiceItemKinds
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
      const rows=raceRows(track)
      this.pitch=rows[1].distance-this.first
      this.raceLayout(track,rows,frame)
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
  secondView(racers:readonly Driver[]) {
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
      const local=view.shots[i] ??= {...shot}
      Object.assign(local,shot)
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

  private get localCount(){return this.second?2:1}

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
      this.states.push(state())
      this.choices.push(new Choice())
    }
  }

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
        // Two cogs abreast fit the narrowest road with a clear divider.
        cog(-fork.fastSide*3.25,3); cog(-fork.fastSide*6.5,3)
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
    const offset=at-this.first
    return this.rows[this.racing?Math.ceil(offset/this.pitch):Math.floor((offset+lookahead)/this.pitch)]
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
    let best=Infinity, aim=line
    for(let i=row.start;i<row.end;i++){
      const gate=this.gates[i]
      const x=gate.lateral
      if(gate.kind==='mud'){
        if(best===Infinity && Math.abs(line-x)<gate.width*.5+.7) aim=0
        continue
      }
      if(gate.kind==='crate' && (state.held || gate.cooldown>gap/40)) continue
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
      if(!this.live(i))continue
      const state=this.states[i]
      const input=network?network[i]:i===0?local:i===1?secondDrive:undefined
      const choice=this.choices[i]
      const driver=this.racers[i]
      if(state.shield>0){
        state.shield=Math.max(0,state.shield-dt)
        if(!state.shield && state.warning>0 && this.covering(i))state.shield=dt
      }
      if(state.immune>0)state.immune=Math.max(0,state.immune-dt)
      if(state.hit>0)state.hit=Math.max(0,state.hit-dt)
      if(choice.baleRest>0)choice.baleRest=Math.max(0,choice.baleRest-dt)
      if(state.slip>0)state.slip=Math.max(0,state.slip-dt)
      if(state.warning>0)state.warning=Math.max(0,state.warning-dt)
      if(state.magnet>0)state.magnet=Math.max(0,state.magnet-dt)
      // A remote seat cannot have seen the prize on its first host tick.
      // Ignore an already in-flight tap, but accept a fresh edge afterwards.
      const unseen=network && state.rolling===itemTime.rolling
      if(state.rolling>0)state.rolling=Math.max(0,state.rolling-dt)
      if(choice.delay>0)choice.delay=Math.max(0,choice.delay-dt)
      if(this.competitive) {
        const pressed=!!input?.item
        if(pressed && !choice.down && !choice.queue && state.held && !unseen){
          choice.queue=true
          // Sample the aim with the edge. Releasing it while the cog rolls
          // or tapping again must not reverse a buffered throw.
          choice.aimBack=this.racing && !this.practice && !!input?.itemBack && canAimBack(state.held)
        }
        choice.down=pressed
        const help=this.difficulty==='rookie' && this.helps(i)
        // A timed defensive press should beat an incoming hit, even while
        // the reel is running. Other prizes wait for the reveal to finish.
        if(defensive(state.held) && state.warning && !state.shield && !state.immune &&
          (choice.queue || help))state.rolling=0
        if(state.held && !state.rolling){
          if(help){
            // Allow a child the full count at a gentle pace. At speed,
            // leave enough road to watch the item reach its target.
            const wait=this.practice?Math.min(itemTime.autoUse,145/Math.max(1,driver.speed)):itemTime.autoUse
            choice.autoTimer=Math.max(waitingForTarget,Math.min(choice.autoTimer||wait,wait)-dt)
          }
          if(choice.queue || (help && this.assistReady(i)) ||
              (!input && !network && this.botReady(i)))this.use(i,dt)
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

  private touch(index:number) {
    const driver=this.racers[index]
    const lap=Math.floor(driver.distance/this.length)
    const at=driver.distance-lap*this.length
    const n=this.practice?this.rows.findIndex(row=>Math.abs(row.distance-at)<=magnetRange)
      :Math.round((at-this.first)/this.pitch)
    const row=this.rows[n]
    if(!row || Math.abs(row.distance-at)>magnetRange)return
    const choice=this.choices[index]
    const visit=lap*this.rows.length+n
    if(visit<=choice.visited)return
    const s=this.states[index]
    const margin=this.helps(index)?.48:0
    // A magnet should not spend the whole row on a side cog while the
    // driver is lined up for the strip between or beside the prizes.
    const strip=this.gates[row.end-1]
    const aligned=strip?.kind==='pad' && Math.abs(strip.lateral-driver.lateral)<strip.width*.5+.22+margin
    let nearest=Infinity,pickup:ItemGate|undefined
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
        if((!s.held || trade) && miss<nearest && (s.magnet>0 || miss<g.width*.5+.35+margin)){
          pickup=g
          nearest=miss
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
    if(!pickup)return
    choice.visited=visit
    // On the short circuits every seat gets its own draw per row. A
    // child following the pack still sees and can take the same prize.
    if(this.racing){
      choice.pickup=pickup
    } else {
      pickup.cooldown=(this.largeGrid?.16:.6)+(s.magnet?Math.max(0,pickup.distance-at)/Math.max(driver.speed,30):0)
      this.respawn.push(pickup)
    }
    let rank=1, count=1
    for(let j=0;j<this.racers.length;j++){
      if(j===index || !this.live(j))continue
      count++
      if(this.racers[j].distance>driver.distance)rank++
    }
    const traded=s.held??undefined
    const prize=this.practice?.[n].prize
    s.held=prize && prize!=='pad'?prize:choice.pick(this.availableKinds,this.seed+Math.imul(index+1,0x17ecf3),rank,count,
      this.finish-driver.distance<410,s.magnet>0,pickup.lateral,rank===count && this.separated(index))
    s.rolling=itemTime.rolling
    choice.autoTimer=0
    choice.queue=choice.aimBack=false
    choice.delay=itemTime.rolling+(.45+hash(choice.draw+index*3+this.seed)%100/100)
      *(this.difficulty==='rookie'?1.55:this.difficulty==='club'?1:.69)
    this.event('pickup',index,s.held,lap*this.length+pickup.distance,pickup.lateral,undefined,traded)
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
        const thrust=duration===itemTime.jet?22:duration===recoveryTime?21:duration===itemTime.spring?19:13
        const force=Math.min(1,s.pad/dt)*17+(s.turbo>0?thrust:0)+(s.magnet>0?2.1:0)
        // Share the chassis' tuned boost limit with drift and nitro. On a
        // downhill run above that limit a pad should never brake the driver.
        const cap=Math.min(p.boostTop??92,protectedDriver?78:92)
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

  private edgeAt(distance:number) {
    return this.edge+(airstrip.width-this.track.width)*.5*runwayFraction(this.track,distance)
  }

  // The runway tapers, so a tyre may have bounced at a different width
  // from the point of contact. Trace only airport shots near an edge.
  private reflectedLane(lateral:number,sideSpeed:number,distance:number,speed:number,t:number) {
    const end=lateral+sideSpeed*t
    if(Math.max(Math.abs(lateral),Math.abs(end))<=this.edge)return end
    if(this.track.id==='airport'){
      while(t>0){
        const step=Math.min(t,1/120)
        t-=step
        distance+=speed*step
        lateral+=sideSpeed*step
        const edge=this.edgeAt(distance)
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
    if(!this.competitive || s.rolling || !s.held || !canAimBack(s.held))return -1
    const d=this.racers[index]
    const target=this.next(index,s.held==='bale'?240:180)
    if(target<0)return -1
    const rival=this.racers[target]
    // A held guard can answer all but a close tyre before it arrives.
    // Suppress the suggestion, but leave a deliberate throw available.
    const guard=this.states[target].immune>0 || this.states[target].shield>0 ||
      (defensive(this.states[target].held) && (s.held!=='tyre' || rival.distance-d.distance>15))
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
    if(defensive(s.held) && s.warning>0)return !s.shield && !s.immune
    if(this.choices[index].autoTimer>waitingForTarget)return false
    if(s.held && canAimBack(s.held))return this.forecast(false,index)>=0
    return this.botReady(index)
  }

  private botReady(index:number) {
    const c=this.choices[index],s=this.states[index]
    const d=this.racers[index]
    if(c.delay>0 && this.racing)return false
    if(defensive(s.held) && (s.shield || s.immune))return false
    if(defensive(s.held) && s.warning>0){
      const reaction=this.difficulty==='rookie'?.44:this.difficulty==='club'?.31:.22
      return s.warning<=itemTime.warning-reaction
    }
    if(c.delay>0)return false
    // Space rival throws out across the pack. The driver's own button,
    // assisted actions, boosts and defensive reactions are always live.
    if(index>=this.localCount && this.botRest && s.held && (canAimBack(s.held) || s.held==='oil'))return false
    // After a hit, let an assisted child recover before a bot deliberately
    // chases them again. Other targets and manual throws remain available.
    if(s.held==='bale'){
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
    const item=s.held!
    s.held=null
    choice.autoTimer=0
    choice.queue=choice.aimBack=false
    this.event('use',index,item)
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
      this.botRest=this.difficulty==='rookie'?1.25:this.difficulty==='club'?.9:.7
    }
    // A rear bale rolls straight down this lane. It can never turn around
    // to pursue the car in front, or home in on a driver who dodges.
    const target=item==='bale' && !back?this.next(index,240):-1
    const oil=item==='oil', tyre=item==='tyre',parcel=item==='parcel'
    const speed=oil?0:parcel?(back?0:parcelSpeed(d.speed)):back?(tyre?-32:-18)
      :Math.max(d.speed+(tyre?45:30),tyre?74:56)
    if(this.shots.length>=32)this.clearWarning(this.shots.shift()!)
    this.shots.push({
      kind:item,owner:index,target,distance:d.distance+(oil || back?-3:2.4),lateral:d.lateral,
      speed,sideSpeed:tyre?(d.steer??0)*17:0,life:oil?oilTime.life:parcel?parcelTime.life:tyre?4.8:baleTime.life,
    })
  }

  private alert(shot:ItemShot,target:number) {
    shot.target=target
    this.warnings.set(shot,shot.life)
    this.states[target].warning=itemTime.warning
    this.event('warning',target,shot.kind,shot.distance,shot.lateral)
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
      if(!tyre && Math.abs(shot.lateral-d.lateral)>halfWidth)continue
      const relative=direction*(speed-d.speed)
      if(relative<=0)continue
      const delta=d.distance-at
      const gap=direction*(delta-Math.round(delta/this.length)*this.length)
      if(gap>=before)continue
      const t=gap/relative
      if(t<0 || t>soonest || t>shot.life || t+halfLength/relative<prime)continue
      if(shot.kind==='bale' && (gap-halfLength)/relative<baleTime.dodge)continue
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

  private travel(dt:number) {
    for(let i=this.shots.length-1;i>=0;i--){
      const shot=this.shots[i]
      if((shot.life-=dt)<=0){this.clearWarning(shot);this.shots.splice(i,1);continue}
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
          continue
        }
        shot.speed=0
      }
      if(shot.kind==='bale' && shot.target>=0 && !this.looseBales.has(shot)){
        if(!this.live(shot.target))this.clearWarning(shot)
        else {
          const d=this.racers[shot.target]
          const gap=d.distance-shot.distance
          const minimumChase=23, deceleration=24
          const chase=Math.max(minimumChase,Math.min(53,gap*.34))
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
            const reach=minimumChase*itemTime.warning+braking*(excess-.5*deceleration*braking)
            if(gap<reach)this.alert(shot,shot.target)
          }
        }
      }
      if(shot.kind==='bale' && shot.target<0){
        this.looseBales.add(shot)
        shot.sideSpeed=0
      }
      if(shot.kind!=='bale' || this.looseBales.has(shot))this.warnCrossing(shot,airborne)
      shot.distance+=shot.speed*dt
      shot.lateral+=shot.sideSpeed*dt
      const edge=this.edgeAt(shot.distance)
      if(Math.abs(shot.lateral)>edge){
        shot.lateral=Math.sign(shot.lateral)*edge
        if(shot.lateral*shot.sideSpeed>0)shot.sideSpeed*=-1
      }
      // Interception above can reassign a bale. Only the warned driver
      // can take the eventual hit, even if other cars overlap it.
      const bale=shot.kind==='bale'
      if(airborne>0 || (bale && shot.target<0))continue
      const first=bale?shot.target:0, end=bale?first+1:this.racers.length
      const width=shot.kind==='tyre'?tyreHalfWidth:halfWidth
      for(let j=first;j<end;j++){
        if(shot.owner===j || !this.live(j))continue
        const d=this.racers[j]
        if(Math.abs(d.lateral-shot.lateral)>width)continue
        const separation=d.distance-shot.distance
        const gap=separation-Math.round(separation/this.length)*this.length
        if(Math.abs(gap)>halfLength)continue
        // A last-second cut-in cannot take an unannounced hit. Age the
        // warning for this particular bale, even if a second cue overlaps.
        if(bale){
          const warned=this.warnings.get(shot)
          if(warned===undefined || warned-shot.life+1e-8<baleTime.dodge ||
            warned-shot.life>itemTime.warning)continue
        }
        this.clearWarning(shot)
        this.strike(j,shot)
        this.shots.splice(i,1)
        break
      }
    }
  }

  // In local assisted Rookie the same uninterrupted one-second minimum
  // covers loose hazards and a close bale after its launch grace. The hazard
  // is spent and the normal block mark still appears. No free immunity.
  private assistedSave(index:number,shot:ItemShot) {
    if(!this.assistedLocal(index))return false
    return shot!==this.shown[index] || this.shownFor[index]+1e-8<1
  }

  private strike(index:number,shot:ItemShot){
    const item=shot.kind
    const s=this.states[index],driver=this.racers[index]
    if(s.immune>0 || s.shield>0 || this.assistedSave(index,shot)){
      if(!s.immune && s.shield){s.shield=0;s.immune=1}
      const event=this.event('block',index,item,driver.distance,driver.lateral,shot.owner)
      if(!s.immune)event.deflected=true
      return
    }
    // An impact should briefly open a passing line, never take away controls.
    const penalty=item==='bale'?.27:item==='tyre'?.22:item==='parcel'?.17:.13
    // One hit should open a lane, not wipe out a whole pack. Limit the
    // speed cost according to the gap to the second pursuer. No teleporting
    // or forced changes of position, and the driver keeps full steering.
    let first=Infinity,second=Infinity,leading=true
    for(let j=0;j<this.racers.length;j++){
      const gap=driver.distance-this.racers[j].distance
      if(gap<0)leading=false
      if(j===index || gap<0 || !this.live(j))continue
      if(gap<first){second=first;first=gap}
      else if(gap<second)second=gap
    }
    const severity=clamp(second*.38/Math.max(1,driver.speed*.27),.5,1)*
      (this.helps(index)?.55:1)
    driver.speed*=1-penalty*severity
    s.hit=itemTime.hit
    if(this.assistedLocal(index)){
      this.choices[index].baleRest=12
    }
    s.immune=itemTime.immune
    if(item==='oil')s.slip=itemTime.slip*severity
    this.event('hit',index,item,driver.distance,driver.lateral,shot.owner)
    // A clean attack earns a short opening to pass. A guard or a dodge
    // denies this benefit. Avoid stacking boosts or farming lapped cars.
    const owner=this.racers[shot.owner]
    if(this.live(shot.owner) && driver.distance>owner.distance && driver.distance-owner.distance<200){
      const source=this.states[shot.owner]
      // A clean challenge for first gets an extra chance to pull alongside on
      // Pro. Same rule for both sides, with no further speed loss for the lead.
      const bonus=leading && this.difficulty==='pro'?proLeaderBonus:0
      const duration=this.separated(shot.owner)?recoveryTime:(item==='tyre'?2.4:2.1)+bonus
      if(duration>source.turbo)this.choices[shot.owner].turboDuration=source.turbo=duration
    }
  }
}
