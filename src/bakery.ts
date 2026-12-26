import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { missionKit, type MissionKit } from './mission-kit'
import type { GuideStep } from './mission-guide'
import { Kitchen, type View } from './bakery-kitchen'
import { lummurWords, type LummurWord } from './bakery-words'
import { fresh, keepBakery, readBakery, type BakerySave } from './bakery-save'
import { parts, type Ask, type Part, type Station } from './bakery-station'
import { home, Stir, view as start } from './bakery-mix'
import { Fry, fried } from './bakery-fry'
import { Top } from './bakery-top'
import { dancers, Feast } from './bakery-feast'
import { skyDirection } from './sky'
import { evening } from './sky-mood'

// Lummur at Ástún, for Adda Langamma. One corner of Gummi’s barn, one table, one grill: stirred,
// fried and turned, dressed, and then she gets one warm. One key does it all,
// held or pressed; left and right pick what goes on them. Nothing can fail and nothing is
// timed. This file only leads from one part to the next: the film, the words,
// the helping hands, the save.

const keys:Record<Exclude<Ask,undefined>,Pick<GuideStep,'key'|'press'>>={hold:{key:'throttle',press:'hold'},sides:{key:'steer',press:'tap'}}
/** What is said in each part, three seconds into it. At the grill it follows what happens in the pan. */
const lines:Record<Part,LummurWord>={mix:'lummur-pour',fry:'lummur-butter',top:'lummur-top',feast:'lummur-give'}
const speaks=3,prompt=.35
/** At the table it is said while they wave, so that nobody talks over the bite. */
const early=.5
/** Seconds without a key: the line once more, the key's sign once more, and the hands do it by themselves. */
const again=12,sign=6,help=20
/** Which way Gummi faces when he looks at the hatch from where he waves. */
const hatch=-2.0
/** From here on a stick counts as pushed to a side, and until here it still is, so that one that trembles half way chooses once. */
const push=.55,slack=.35

const jobs={mix:()=>tr('Stir the batter','Hrærið deigið'),fry:()=>tr('Fry the lummur','Steikið lummurnar'),top:()=>tr('Put something good on the lummur','Setjið eitthvað gott á lummurnar'),
  feast:()=>tr('Give Adda Langamma a lumma','Gefið Öddu Langömmu lummu')}
export class Bakery implements FieldMode {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  get errand() {return jobs[this.station.id]()}
  /** The host has no recording of his own here: the kit speaks. */
  readonly voice=-1
  readonly k:Kitchen
  readonly kit:MissionKit
  readonly stations:readonly Station[]
  station:Station
  /** The names skipTo takes. */
  readonly parts=parts
  /** For pictures: the lens stands here. */
  hold?:View
  readonly stir:Stir
  readonly fry:Fry
  readonly top:Top
  readonly feast:Feast
  private kept:BakerySave
  /** Seconds in this part, and since the last key. */
  private into=0
  private idle=0
  /** Seconds since the work was kept. */
  private since=0
  private helping=false
  private wasDown=true
  /** Which way each seat pushes, which of those pushes nobody has used yet, and which seat pushed last. */
  private readonly pushed=[0,0]
  private readonly unused=[0,0]
  private newest=0
  /** Seconds until a pedal that has been down since the pause menu counts: the same button closes the menu, and that is no answer to Gummi. */
  private closing=0
  /** In the pause the seats may have changed places: how they push now is no news. */
  private back=false
  /** Seconds this part's key has been held, and which of its keys he knows by now. */
  private held=0
  private readonly known=new Set<Ask>()
  private readonly said=new Map<LummurWord,number>()
  private lastSaid=-99
  /** Seconds since the door opened. */
  clock=0
  private going=false
  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm:()=>string) {
    // Baking takes longer than the sun: it waits, low over the sea, until everybody has eaten.
    evening.latest=95
    const kit=this.kit=missionKit(ctx),k=this.k=new Kitchen(ctx,()=>ctx.kitchen?.())
    kit.words(lummurWords);kit.wipes('door','fade')
    this.kept=resume?readBakery():fresh()
    this.stir=new Stir(k);this.fry=new Fry(k,this.stir);this.top=new Top(k,this.fry);this.feast=new Feast(k,ctx,this.fry,this.top)
    this.stations=[this.stir,this.fry,this.top,this.feast]
    // The win is written before the place is cleared: they may leave while she still chews.
    this.feast.eaten=()=>{kit.won();this.kept=fresh();keepBakery(this.kept)}
    this.top.onTop=tops=>{this.kept.tops=[...tops];keepBakery(this.kept)}
    ctx.stand?.([k.room.root,this.fry.root,this.feast.root])
    this.station=this.stations[parts.indexOf(this.kept.part)]
    // Whoever comes back finds everything as he left it, and the lens where the work is: the way in from the meadow is for those who begin.
    const {far}=this.kept
    // The dish is fetched once more: the hands are at the grill already.
    if(this.station===this.top&&!this.kept.tops.length){k.blue.jump(1.6,1.2,-1.7);k.red.jump(2.6,1.2,-1.7)}
    this.enter(far);k.cut(k.viewNow);this.warm()
    if(this.station===this.stir&&!far)this.arrive()
    // The stations have set the light, and Gummi stands where he is needed.
    else {const {x,z,yaw}=k.gummi.stand;k.gummi.put(x,z,yaw);this.phase='drive'}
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
  // Down from the evening sky to the open hatch of the barn, and inside it past Gummi and round the table to where the work begins.
  private arrive() {
    const {k,kit}=this,hands=()=>{if(!k.blue.root.visible){k.blue.jump(-.42,.55,.62);k.red.jump(.62,.55,.62);for(const h of k.hands)h.root.visible=true;this.stir.rest(k)}}
    // The kit wants metres above the ground of each place, and the room knows its own.
    const at=(x:number,y:number,z:number)=>{const p=k.world(x,y,z);return [p.x,p.y-this.ctx.ground(p.x,p.z),p.z] as const}
    for(const h of k.hands)h.root.visible=false
    // He waves to whoever looks in at the hatch, turns with the lens as it comes round the table, and goes to his place.
    k.gummi.put(.66,home.z,hatch)
    const place=()=>Object.assign(k.gummi.stand,home)
    kit.film([
      {secs:5.4,ease:'even',join:.02,apart:'fade',from:{eye:at(-46,30,-58),aim:at(-.4,1.6,-2.8),fov:46},via:[at(-22,14,-36),at(-6,3.6,-14)],to:{eye:at(-1.35,1.58,-4.86),aim:at(-1.35,1.55,-2.8),fov:35.5},
        act:t=>{k.shade=t<3.6?46:16;if(t>=speaks)this.say('lummur-open')}},
      {secs:3.4,ease:'out',join:.02,apart:'fade',from:{eye:at(-1.34,1.60,-2.30),aim:at(.62,1.46,-1.3),fov:50},via:[at(-1.52,1.64,-.85),at(-.95,1.66,.55)],to:{eye:at(...start.eye),aim:at(...start.aim),fov:start.fov},
        begin:()=>{k.shade=9;k.gummi.act('wave',2.2)},
        // The hands come up over the table's edge, and the red one takes the jug.
        act:t=>{if(t>2.05)place();else k.gummi.stand.yaw=hatch*(1-Math.min(1,Math.max(0,(t-.35)/1.5)))-.2;if(t>2.2)hands()}},
    ],{after:()=>{k.gummi.put(home.x,home.z,home.yaw);hands();this.play()},land:.2})
  }
  private play() { this.phase='drive';this.k.shade=4.6;this.into=this.idle=0 }
  /** Every line once, or once more when nobody does anything, and none on the heels of another. */
  private say(id:LummurWord,most=1,after=8) {
    const n=this.said.get(id)??0
    if(n>=most||this.clock-this.lastSaid<after)return
    this.said.set(id,n+1);this.lastSaid=this.clock;this.kit.say(id)
  }
  private enter(far=0) {
    const {k,station}=this
    this.into=this.idle=this.held=0;this.helping=false;this.known.clear();this.kit.guide.clear()
    if(station===this.top||station===this.feast){if(this.fry.n<fried)this.fry.finish();this.top.restore(this.kept.tops,station===this.feast)}
    station.begin(k,far)
    this.since=0
    this.kept.part=station.id;this.kept.far=far;keepBakery(this.kept)
  }
  /** What has been done is kept every second: he may leave whenever he likes. */
  private keep(dt:number) {
    if(this.kit.saved)return
    const far=this.station.far??0
    if((this.since+=dt)<1||far===this.kept.far)return
    this.since=0;this.kept.far=far;keepBakery(this.kept)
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
  /** Back from the pause menu. */
  resumed() { this.closing=1;this.back=true }
  private win() {
    if(this.phase==='outro')return
    this.phase='outro'
    this.feast.over=true
    const {k,kit}=this,at=k.world(-4.2,0,-14.2),yaw=-k.house.rotation.y
    // From the table to the meadow in one soft change: the seats of those who come out are empty by then.
    kit.win({dissolve:true,summary:tr('Warm lummur for Adda Langamma','Heitar lummur handa Öddu Langömmu'),at:{x:at.x,z:at.z,yaw},from:kit.party&&this.beside(at,yaw),who:[...dancers],medal:{enamel:0xd98a2b,ribbon:[0xb3241f,0xf3eee2]}})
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
    const {pushed,unused}=this,held=(one?.throttle??0)>.4||(two?.throttle??0)>.4
    this.closing=held?Math.max(0,this.closing-dt):0
    if(!pedal.turn)unused.fill(0)
    const down=held&&!this.closing,anew=this.sides(one?.steer,two?.steer)
    // A direction is only work where it chooses something, and only when it is pressed anew: whoever just leans on it gets help.
    const touched=down||!!station.sides&&anew
    if(free){this.into+=dt;this.idle=touched?0:this.idle+dt}
    if(touched)this.helping=false
    else if(free&&station.ask&&this.idle>=help)this.helping=true
    const on=down||this.helping&&free
    // A key that was down through a film, or since before the door opened, is held and not pressed.
    pedal.press=on&&!this.wasDown;pedal.down=on;this.wasDown=on||!free||held;pedal.turn=unused[this.newest]||unused[1-this.newest]
    if(station.ask==='hold'&&down&&(this.held+=dt)>.5)this.known.add('hold')
    if(station.sides&&pushed.some(Boolean))this.known.add('sides')
  }
  /** True when one of the two has just pushed the stick to a side. */
  private sides(...sticks:readonly (number|undefined)[]) {
    const {pushed,unused,back}=this;let anew=false;this.back=false
    sticks.forEach((s=0,i)=>{const was=pushed[i],to=Math.sign(s),now=Math.abs(s)>(to===was?slack:push)?to:0;pushed[i]=now;if(back)unused[i]=0;else if(now!==was){unused[i]=now;if(now){this.newest=i;anew=true}}})
    return anew
  }
  /** The key, low in the middle, until he has done it once, and again when nothing happens for a while. */
  private guide() {
    const {kit,station}=this,{ask}=station
    // The table in the meadow is what it was all for, not a step of its own.
    if(this.phase==='drive')kit.steps(this.stations.indexOf(station),this.stations.length-1,{title:tr('Lummur','Baka lummur')})
    if(!ask||this.known.has(ask)&&this.idle<sign){kit.guide.clear();return}
    kit.guide.step(station.id+' '+ask,{...keys[ask],waited:this.idle>=sign})
  }
  private talk() {
    const {station}=this
    if(station===this.feast){if(this.into>=early)this.say(lines.feast,1,4)}
    else if(this.into>=(station.line?prompt:speaks)&&!station.mute)this.say(station.line??lines[station.id],station.ask&&this.idle>=again?2:1,station.line?3:8)
  }
  update(dt:number,input:Drive) {
    this.tick(dt,input)
    this.k.draw(dt)
  }
  private tick(dt:number,input:Drive) {
    const {k,kit}=this
    this.clock+=dt
    this.read(dt,input)
    this.top.listening=this.into<speaks+.5||this.kit.host.speaking===lines.top
    // While a film has the lens nothing is begun, but everything breathes.
    if(this.phase!=='intro')this.station.update(dt,k)
    if(this.phase==='drive') {
      if(kit.playing&&!this.going){this.guide();this.talk();this.keep(dt)}
      if(this.station.done&&!this.going)this.next()
    }
    k.update(dt)
    if(this.hold)k.cut(this.hold)
  }
  dispose() { evening.latest=Infinity;for(const c of this.fry.batch.list)c.dispose();this.k.dispose() }
}