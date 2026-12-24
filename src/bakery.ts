import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { missionKit, type MissionKit } from './mission-kit'
import type { GuideStep } from './mission-guide'
import { Kitchen, type View } from './bakery-kitchen'
import { breadWords, type BreadWord } from './bakery-words'
import { fresh, keepBread, readBread, type Bread } from './bakery-save'
import { parts, type Ask, type Part, type Station } from './bakery-station'
import { home, Stir, view as start } from './bakery-mix'
import { Knead } from './bakery-knead'
import { Rise } from './bakery-rise'
import { Shape } from './bakery-shape'
import { Oven } from './bakery-oven'
import { dancers, Feast } from './bakery-feast'
import { skyDirection } from './sky'
import { evening } from './sky-mood'

// Bread at Ástún, for Adda Langamma. One kitchen, one table, one oven: stirred,
// kneaded, risen, moulded, baked, and then she gets it warm. One key does it
// all, held; left and right pick a mould. Nothing can fail and nothing is
// timed. This file only leads from one part to the next: the film, the words,
// the helping hands, the save.

const keys:Record<Exclude<Ask,undefined>,Pick<GuideStep,'key'|'press'>>={hold:{key:'throttle',press:'hold'},sides:{key:'steer',press:'tap'}}
/** What is said in each part, three seconds into it. The oven's second line comes with the breads. */
const lines:Record<Part,BreadWord>={mix:'host-bakery-pour-go',knead:'host-bakery-knead-go',rise:'host-bakery-rise-go',shape:'bread-mould',oven:'bread-blow',feast:'bread-give'}
const speaks=3
/** At the table it is said while they wave, so that nobody talks over the bite. */
const early=.5
/** Seconds without a key: the line once more, the key's sign once more, and the hands do it by themselves. */
const again=12,sign=6,help=20

export class Bakery implements FieldMode {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  /** The old drawn bakery's own voice lines. The kit speaks now. */
  readonly voice=-1
  readonly k:Kitchen
  readonly kit:MissionKit
  readonly stations:readonly Station[]
  station:Station
  /** For pictures: the lens stands here. */
  hold?:View
  readonly stir:Stir
  readonly knead:Knead
  readonly rise:Rise
  readonly shape:Shape
  readonly oven:Oven
  readonly feast:Feast
  private kept:Bread
  /** Seconds in this part, and since the last key. */
  private into=0
  private idle=0
  /** Seconds since the work was kept. */
  private since=0
  private helping=false
  private wasDown=false
  private wasSide=false
  /** Seconds this part's key has been held, and which of its keys he knows by now. */
  private held=0
  private readonly known=new Set<Ask>()
  private readonly said=new Map<BreadWord,number>()
  private lastSaid=-99
  /** Seconds since the door opened. */
  clock=0
  private going=false
  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm:()=>string) {
    // Baking takes longer than the sun: it waits, low over the sea, until everybody has eaten.
    evening.latest=95
    const kit=this.kit=missionKit(ctx),k=this.k=new Kitchen(ctx,()=>ctx.kitchen?.())
    kit.words(breadWords);kit.wipes('door','fade')
    this.kept=resume?readBread():fresh()
    this.stir=new Stir(k);this.knead=new Knead();this.rise=new Rise(k);this.shape=new Shape(k,this.rise);this.oven=new Oven(k,this.shape);this.feast=new Feast(k,ctx,this.shape)
    this.stations=[this.stir,this.knead,this.rise,this.shape,this.oven,this.feast]
    this.shape.onStamp=kinds=>{this.kept.kinds=[...kinds];keepBread(this.kept)}
    ctx.stand?.([k.room.root,this.feast.root])
    this.warm()
    this.station=this.stations[parts.indexOf(this.kept.part)]
    // Whoever comes back finds everything as he left it, and the lens where the work is: the way in from the meadow is for those who begin.
    const {far}=this.kept
    this.enter(far)
    if(this.station===this.stir&&!far)this.arrive()
    else {k.cut(k.viewNow);this.play()}
    k.update(1/60)
  }
  // Everything is in the first picture once, so that nothing is linked or sent later on.
  private warm() {
    const {k,feast}=this,hidden:T.Object3D[]=[]
    for(const root of [k.house,feast.company.root,feast.herd?.root])root?.traverse(o=>{if(!o.visible){hidden.push(o);o.visible=true}})
    k.update(1/60)
    feast.herd?.update(0,[k.eyeAt],this.ctx.ground)
    k.draw(0)
    for(const o of hidden)o.visible=false
  }
  // Down from the evening sky to the lit window, and inside it past Gummi and round the table to where the work begins.
  private arrive() {
    const {k,kit}=this,hands=()=>{if(!k.blue.root.visible){k.blue.jump(-.42,.55,.62);k.red.jump(.62,.55,.62);for(const h of k.hands)h.root.visible=true;this.stir.rest(k)}}
    // The kit wants metres above the ground of each place, and the room knows its own.
    const at=(x:number,y:number,z:number)=>{const p=k.world(x,y,z);return [p.x,p.y-this.ctx.ground(p.x,p.z),p.z] as const}
    for(const h of k.hands)h.root.visible=false
    // He waves from the right, where the lens comes past him, and then goes to his place.
    k.gummi.put(.66,home.z,-.2)
    const place=()=>Object.assign(k.gummi.stand,home)
    kit.film([
      {secs:5.4,ease:'even',join:.02,from:{eye:at(-46,30,-58),aim:at(-.4,1.6,-2.8),fov:46},via:[at(-22,14,-36),at(-6,3.6,-14)],to:{eye:at(-1.35,1.58,-4.86),aim:at(-1.35,1.55,-2.8),fov:35.5},
        act:t=>{k.shade=t<3.6?46:16;if(t>=speaks)this.say('bread-open')}},
      {secs:3.4,ease:'out',join:.02,from:{eye:at(-1.34,1.60,-2.30),aim:at(.62,1.46,-1.3),fov:50},via:[at(-1.52,1.64,-.85),at(-.95,1.66,.55)],to:{eye:at(...start.eye),aim:at(...start.aim),fov:start.fov},
        begin:()=>{k.shade=9;k.gummi.act('wave',2.2)},
        // The hands come up over the table's edge, and the red one takes the jug.
        act:t=>{if(t>2.05)place();if(t>2.2)hands()}},
    ],{after:()=>{place();hands();this.play()},land:.2})
  }
  private play() { this.phase='drive';this.k.shade=4.6;this.into=this.idle=0 }
  /** Every line once, or once more when nobody does anything, and none on the heels of another. */
  private say(id:BreadWord,most=1,after=8) {
    const n=this.said.get(id)??0
    if(n>=most||this.clock-this.lastSaid<after)return
    this.said.set(id,n+1);this.lastSaid=this.clock;this.kit.say(id)
  }
  private enter(far=0) {
    const {k,station}=this
    this.into=this.idle=this.held=0;this.helping=false;this.known.clear();this.kit.guide.clear()
    if(station===this.shape)this.shape.restore(k,this.kept.kinds,false)
    else if(station===this.oven||station===this.feast)this.shape.restore(k,this.kept.kinds,true)
    station.begin(k,far)
    this.since=0
    this.kept.part=station.id;this.kept.far=far;keepBread(this.kept)
  }
  /** What has been done is kept every second: he may leave whenever he likes. */
  private keep(dt:number) {
    const far=this.station.far??0
    if((this.since+=dt)<1||far===this.kept.far)return
    this.since=0;this.kept.far=far;keepBread(this.kept)
  }
  /** On to the next part. The lens glides there; only the way out to the table goes through the door. */
  private next() {
    const {k}=this,to=this.stations[this.stations.indexOf(this.station)+1]
    if(!to)return this.win()
    const change=()=>{this.station.end?.(k);this.station=to;this.enter();this.going=false}
    if(to===this.feast){this.going=true;this.kit.cut('door',()=>{change();k.update(1/60);k.cut(k.viewNow)})}
    else change()
  }
  /** Straight to one part: for the tests and the pictures. */
  skipTo(part:Part) {
    const to=this.stations.findIndex(s=>s.id===part)
    if(to<0)throw Error('No such part: '+part+' of '+parts.join())
    for(const h of this.k.hands)h.root.visible=true
    this.phase='drive';this.station.end?.(this.k);this.station=this.stations[to];this.enter()
  }
  advance() {}
  private win() {
    if(this.phase==='outro')return
    this.phase='outro'
    this.feast.over=true
    const {k,kit}=this,at=k.world(-4.2,0,-14.2),yaw=-k.house.rotation.y
    this.kept=fresh();keepBread(this.kept)
    // From the table to the meadow in one soft change: the seats of those who come out are empty by then.
    kit.win({dissolve:true,summary:tr('Warm bread for Adda Langamma','Heitt brauð handa Öddu Langömmu'),stars:3,at:{x:at.x,z:at.z,yaw},from:kit.party&&this.beside(at,yaw),who:[...dancers],medal:{enamel:0xd98a2b,ribbon:[0xb3241f,0xf3eee2]}})
  }
  /** The two who baked come out on the grass, well before the table: nobody leaps over the cloth. The kit has them on the sun's side. */
  private beside({x,z}:T.Vector3,yaw:number) {
    const {ground,track,light}=this.ctx,s=Math.sin(yaw),c=Math.cos(yaw),sun=skyDirection(track,light),side=sun.x*c+sun.z*s>=0?1:-1
    const on=(right:number)=>{const px=x+right*side*c-.8*s,pz=z+right*side*s+.8*c;return {x:px,y:ground(px,pz),z:pz}}
    return {aron:on(-.52),joi:on(.62)}
  }
  // ---------- hands ----------
  /** Either seat does the same thing. Nobody does anything for a while: the hands do it, until somebody has a key down again. */
  private read(dt:number,input:Drive) {
    const {k,kit,station}=this,{pedal}=k,free=kit.playing&&!this.going&&this.phase==='drive',both=free?this.ctx.seats?.():undefined
    const one=free?both?.driver??input:undefined,two=both?.helper
    const down=(one?.throttle??0)>.4||(two?.throttle??0)>.4,steer=Math.abs(one?.steer??0)>.3?one!.steer:two?.steer??one?.steer??0
    // A direction is only work where it chooses something, and only when it is pressed anew: whoever just leans on it gets help.
    const side=Math.abs(steer)>.3,touched=down||!!station.sides&&side&&!this.wasSide
    this.wasSide=side
    if(free){this.into+=dt;this.idle=touched?0:this.idle+dt}
    if(touched)this.helping=false
    else if(free&&station.ask&&this.idle>=(station.patience??help))this.helping=true
    const on=down||this.helping&&free
    pedal.press=on&&!this.wasDown;this.wasDown=pedal.down=on;pedal.steer=steer
    if(station.ask==='hold'&&down&&(this.held+=dt)>.5)this.known.add('hold')
    if(station.sides&&Math.abs(steer)>.5)this.known.add('sides')
  }
  /** The key, low in the middle, until he has done it once, and again when nothing happens for a while. */
  private guide() {
    const {kit,station}=this,{ask}=station
    if(!ask||this.known.has(ask)&&this.idle<sign){kit.guide.clear();return}
    kit.guide.step(station.id+' '+ask,keys[ask])
  }
  private talk() {
    const {station,oven}=this
    if(station===oven&&oven.phase==='out')this.say('host-bakery-ding')
    else if(station===this.feast){if(this.into>=early)this.say(lines.feast,1,4)}
    else if(this.into>=speaks&&!station.mute)this.say(lines[station.id],station.ask&&this.idle>=again&&(station.patience??help)>again?2:1)
  }
  update(dt:number,input:Drive) {
    // Keep the hands, the pull on the ball and the solver on the same clock.
    // A single long pull can crush the dough before links have time to reform.
    const moving=this.station===this.stir&&this.stir.part==='out'||this.station===this.knead||this.station===this.rise&&this.rise.phase==='in'
    const steps=moving?Math.max(1,Math.ceil(dt*60)):1
    for(let i=0;i<steps;i++)this.tick(dt/steps,input,i===steps-1)
    this.k.draw(dt)
  }
  private tick(dt:number,input:Drive,last:boolean) {
    const {k,kit}=this
    this.clock+=dt
    this.read(dt,input)
    this.shape.listening=this.into<speaks+.5||this.kit.host.speaking===lines.shape
    // While a film has the lens nothing is begun, but everything breathes.
    if(this.phase!=='intro')this.station.update(dt,k)
    if(this.phase==='drive') {
      if(kit.playing&&!this.going){this.guide();this.talk();this.keep(dt)}
      if(this.station.done&&!this.going)this.next()
    }
    k.update(dt,last)
    if(this.hold)k.cut(this.hold)
  }
  dispose() { evening.latest=Infinity;this.feast.dispose();this.k.dispose() }
}