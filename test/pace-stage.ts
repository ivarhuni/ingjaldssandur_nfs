// A stopwatch for a mission: the child of the orders sits at the keys, and every
// second is written down with what the kit, the sign, the voice and the lens do.
// Nothing is drawn: what a second looks like is not known here.
import type { TestContext } from 'node:test'
import type { FieldContext, FieldMode as Mode } from '../src/field'
import { hands, kitStage, visible, type StageOptions } from './kit-stage'
import { lineSeconds, storyVoiceId, activityVoiceId } from '../src/story-voice'
import { storyVoiceClips } from '../src/story-voices'
import type { StoryInput } from '../src/story-controls'

export type PaceField=Mode&{readonly phase?:string,sagaBusy?:boolean,advance?():void,readonly parts?:unknown,skipTo?(part:number):void,readonly errand?:string}
export type EventKind='line'|'key'|'nokey'|'strip'|'film'|'play'|'sound'|'phase'|'press'|'let'|'won'|'view'|'errand'|'grow'|'sight'|'step'
export interface PaceEvent {readonly t:number,readonly kind:EventKind,readonly what:string,readonly secs?:number}
export interface PaceRow {
  readonly name:string
  /** The first moment he has the keys. */
  readonly first:number
  /** The longest stretch without the keys, and the longest in which he has them and nothing new comes. */
  readonly held:Stretch
  readonly quiet:Stretch
  /** The longest drive in which the way bends nowhere and nothing new comes. */
  readonly straight:Stretch
  /** Lines that ran into one another. */
  readonly over:readonly {t:number,what:string}[]
  /** From the last thing his hand did, and from the moment it was written, to the celebration. */
  readonly lastPress:number
  readonly won:number
  readonly end:number
  /** Seconds between the last moment he had the keys, or the win that was written, and the celebration. */
  readonly tail:number
  /** The most presses of one key in a row without a new thing. */
  readonly same:{count:number,at:number,key:string}
  readonly ended:boolean
}
export interface Stretch {readonly from:number,readonly secs:number,readonly after?:string}
/** How the child plays. The orders: three seconds after the key comes, every third press missed, seven tenths of the pedal, one stop. */
export interface Child {readonly wait:number,readonly miss:number,readonly pedal:number,readonly stop?:number}
export const child:Child={wait:3,miss:3,pedal:.7,stop:25}

export interface PlayOptions extends StageOptions {
  readonly resume?:boolean
  readonly limit?:number
  readonly who?:Child
  /** Two play: the second does as the first, half a second later. */
  readonly pair?:boolean
  /** Which visit's voice speaks (main.ts asks audio.storyHost for it). */
  readonly host?:{id:string,index(field:PaceField):number,follows(field:PaceField):boolean,phase(field:PaceField):string|undefined}
  readonly each?:(field:PaceField,t:number)=>void
}
export function play(t:TestContext,name:string,make:(ctx:FieldContext)=>PaceField,options:PlayOptions={}) {
  const {limit=420,who=child,pair,host,each,...stageOptions}=options
  const events:PaceEvent[]=[], add=(kind:EventKind,what:string,secs?:number)=>{events.push({t:clock(),kind,what,secs})}
  let now=0
  const clock=()=>now
  // The road of the lens, for the bends.
  let yaw=0, seen=false, turned=0, eyeX=0, eyeZ=0, pace=0
  const bends:number[]=[], paces:number[]=[], open:boolean[]=[], asks:boolean[]=[]
  const cues=(what:string)=>(...a:unknown[])=>{add('sound',what+(typeof a[0]==='string'?' '+a[0]:''));return undefined}
  // A sound kit that is not there tells which of its sounds were asked for. What it holds all the while is no news.
  const kitOf=(name:string)=>new Proxy({} as object,{get:(_,call)=>typeof call==='string'&&call!=='then'?(...a:unknown[])=>{
    if(!/^(frame|update|dispose|set|place|rest|quiet)/.test(call))add('sound',name+'.'+call+(typeof a[0]==='string'?' '+a[0]:''))
  }:undefined})
  const kits=new Map<string,object>(), soundKit=(name:string)=>{if(!kits.has(name))kits.set(name,kitOf(name));return kits.get(name)}
  let mate=hands(), knows=false
  const stage=kitStage(t,make,{...stageOptions,second:pair?()=>mate:undefined,
    house:{...stageOptions.house,won:()=>{add('won','written')}},
    ctx:{sceneCue:cues('cue'),chime:cues('chime'),impact:cues('impact'),townSound:cues('town'),trick:cues('trick'),flightCue:cues('flight'),itemCue:cues('item'),
      soundKit,works:()=>soundKit('works'),kitchen:()=>soundKit('kitchen'),horn:cues('horn'),submerge:cues('submerge'),
      say:(id:string,radio?:boolean)=>{add('line',id,storyVoiceClips[id]?.duration??2)},
      draw:(eye:{x:number,z:number},aim:{x:number,z:number},_f:number,dt:number)=>{
        const y=Math.atan2(aim.x-eye.x,eye.z-aim.z)
        if(seen) {
          turned=Math.abs(Math.atan2(Math.sin(y-yaw),Math.cos(y-yaw)))
          pace=dt>0?Math.hypot(eye.x-eyeX,eye.z-eyeZ)/dt:pace
        }
        yaw=y;eyeX=eye.x;eyeZ=eye.z;seen=true
      },...stageOptions.ctx} as Partial<FieldContext>})
  const field=stage.field as PaceField, {kit}=stage
  const sights=new Set<string>(), counts=new Map<string,number>()
  let playing:boolean|undefined, phase='', strip='', errand='', grown='', line:string|undefined
  // ---------- the child
  let shownFor=0, was='', presses=0, down=false, steer=0, lastTap=-9, stopped=0, missUntil=-1, edge=false, afterStop=false, played=0, busyKey=''
  const dt=1/30
  const input=():StoryInput=>{
    const keys=signs(stage), mine=keys.find(k=>k.seat!=='helper')??keys[0], cap=mine?.cap??''
    if(cap!==was) {
      if(cap)add('key',cap+(mine?.hand?' with the hand':''));else {
        add('nokey',was)
        // The other one was quicker, and the sign went. He has seen it all the same.
        if(pair&&!busyKey&&shownFor>who.wait-.2)busyKey=was
      }
      was=cap;shownFor=0
    }
    else if(cap)shownFor+=dt
    edge=false
    // He holds until a new sign comes; a new sign lets him look for three seconds.
    if(cap&&shownFor<who.wait&&busyKey!==cap) {
      if(down&&cap!=='V'&&cap!=='M') {down=false;add('let',cap)}
      return hands({throttle:down?who.pedal:0})
    }
    if(cap&&busyKey!==cap&&now>missUntil) {
      presses++
      if(presses%who.miss===0) {missUntil=now+who.wait;add('press','missed '+cap);return hands()}
      busyKey=cap
    }
    if(now<=missUntil)return hands()
    if(!cap&&!busyKey)return hands()
    const key=cap||busyKey
    // Once he lets go and looks out of the window.
    if(who.stop&&played>who.stop&&!afterStop) {
      stopped+=dt
      if(stopped>4)afterStop=true
      if(down) {down=false;add('let','stops')}
      return hands()
    }
    const steers=/[\u25C0\u25B6\u2190\u2192]|^A \/ D$/.test(key)
    if(steers) {
      if(now-lastTap>1.1) {lastTap=now;steer=key==='\u25C0'||key==='\u2190'?-1:key==='\u25B6'||key==='\u2192'?1:-steer||1;add('press',key)}
      return hands({steer:steer*.8,throttle:0})
    }
    if(key==='W'||key==='\u2191') {
      // A pedal is held, and let go for a moment now and then as a child does.
      const tap=phase!=='drive'&&phase!=='game'||!!story(field)?.game, on=tap?now-lastTap>.9:true
      if(tap) {
        if(!on)return hands({throttle:now-lastTap<.35?who.pedal:0})
        lastTap=now
      }
      if(!down||tap) {down=true;edge=true;add('press',key)}
      return hands({throttle:who.pedal,go:edge,item:edge&&!!story(field)?.game})
    }
    // The other hand stays on the pedal it has learnt.
    const drives={throttle:down?who.pedal:0}
    if(now-lastTap>1.2) {
      lastTap=now
      presses++
      if(presses%who.miss===0) {add('press','missed '+key);return hands(drives)}
      add('press',key)
      if(key==='Enter')field.advance?.()
      return hands(key==='V'||key==='M'?{...drives,item:true,itemHold:true} as Partial<StoryInput>:{...drives,boost:true})
    }
    return hands(drives)
  }
  // ---------- the voice of the visits and of the pages, as audio.ts moves it on
  let spoken:string|undefined, spokenFor=0, ended=false
  const voice=()=>{
    const s=story(field), id=field.sagaBusy?spoken:s?(s.quietLeg?undefined:storyVoiceId(s as never)):
      host?host.phase(field)==='intro'?'host-'+host.id+'-'+(host.index(field)+1):activityVoiceId(host.id as never,host.phase(field)??'',host.index(field)):undefined
    if(id!==spoken) {
      if(id)add('line',id,storyVoiceClips[id]?.duration??0)
      spoken=id;spokenFor=0;ended=false
      return
    }
    if(!id||ended)return
    spokenFor+=dt
    if(spokenFor<(storyVoiceClips[id]?.duration??lineSeconds(id)))return
    ended=true
    if(s)(field as unknown as {lineEnded():void}).lineEnded()
    else if(host?.follows(field))field.advance?.()
  }
  // ---------- the seconds
  stage.run(0)
  while(now<limit&&!kit.winning&&!stage.ends.length) {
    const h=input()
    if(pair)knows||=stage.keys().some(k=>k.seat==='helper')
    if(pair)mate=knows&&now%6<4?hands({throttle:who.pedal,item:now%1.2<dt}):hands()
    now+=dt
    stage.frame(h,dt)
    if(!kit.arriving)voice()
    const p=field.phase??story(field)?.phase??(host?host.phase(field):undefined)??'drive'
    const ready=kit.playing&&(p==='drive'||p==='game')&&!field.sagaBusy&&!(field as {skippable?:boolean}).skippable
    if(ready!==playing) {playing=ready;add(ready?'play':'film',ready?'he has the keys':kit.arriving?'arrives':kit.winning?'won':p)}
    if(ready)played+=dt
    if(p!==phase)add('phase',phase=p)
    const {speaking}=kit.host
    if(speaking!==line) {line=speaking;if(line&&!events.some(e=>e.kind==='line'&&e.what===line&&now-e.t<.2))add('line',line,storyVoiceClips[line]?.duration)}
    const share=[...stage.body.querySelectorAll('.glass-pips i')].map(i=>(i.style as unknown as Record<string,string>|undefined)?.['--part']??'').join(' ')
    if(share!==grown) {grown=share;add('grow',share)}
    if(open.length%15===0)stage.ctx.root.traverseVisible(o=>{
      const [name]=o.name.split(' · ')
      // Bones have small letters, and a lamp or a cloud of dust is no thing.
      if(!/^[A-ZÁÉÍÓÚÝÞÆÖ]/.test(name)||/^(Glow|Guide|Eye|Mouth|Wheel effect|Cast|Contact|Shadow)/.test(name)||sights.has(name))return
      sights.add(name)
      if(now>1)add('sight',name)
    })
    // What the rules themselves count: a lamp that is lit, a bale that is on.
    for(const [name,part] of Object.entries(field as unknown as Record<string,unknown>))if(part&&typeof part==='object'&&(name==='play'||name==='drive'||name==='match'||name==='story'||name==='game'||name==='round'))
      for(const key of counted) {
        const n=(part as Record<string,unknown>)[key]
        if(typeof n!=='number'||!Number.isInteger(n))continue
        const id=name+'.'+key, before=counts.get(id)
        if(before===n)continue
        counts.set(id,n)
        if(before!==undefined&&n>before)add('step',id+' '+n)
      }
    const strips=stage.body.querySelectorAll('.glass-strip').filter(visible).map(s=>s.querySelector('.glass-pips')?.getAttribute('aria-label')+' '+s.querySelector('b')?.textContent).join()
    if(strips&&strips!==strip)add('strip',strip=strips)
    const e=safe(()=>field.errand)??''
    if(e!==errand)add('errand',errand=e)
    open.push(ready);asks.push(!!was);bends.push(turned);paces.push(pace)
    each?.(field,now)
  }
  const over=now, finished=kit.winning||stage.ends.length>0, said={speaking:kit.host.speaking,parting:[...kit.host.parting]}
  field.dispose()
  return {said,events,row:tell(name,events,{open,bends,paces,over,finished}),open,asks,bends,paces,over}
}
/** Every key on the glass, also of the older visits, which draw their own. */
const signs=(stage:ReturnType<typeof kitStage>)=>{
  const own=stage.keys()
  return own.length?own:stage.body.querySelectorAll('kbd').filter(k=>visible(k)&&k.textContent.trim()).map(k=>({cap:k.textContent.trim(),seat:undefined as string|undefined,hand:false}))
}
const counted=['target','index','step','lit','gone','score','cargo','jobs','wins','laps','down','tricks','gems'] as const
interface Story {readonly game?:unknown,readonly quietLeg?:boolean,readonly phase:string}
const story=(field:PaceField)=>(field as {story?:Story}).story
function safe<T>(f:()=>T) {try{return f()}catch{return undefined}}

const newly=new Set<EventKind>(['line','key','strip','film','play','won','errand','phase','sight','step'])
/** Sounds that come again and again are not new; the first of its kind for half a minute is. */
export function news(events:readonly PaceEvent[]) {
  const last=new Map<string,number>()
  return events.filter(e=>{
    if(newly.has(e.kind))return true
    if(e.kind!=='sound')return false
    const before=last.get(e.what)??-99
    last.set(e.what,e.t)
    return e.t-before>30
  })
}
function tell(name:string,events:readonly PaceEvent[],{open,bends,paces,over,finished}:{open:boolean[],bends:number[],paces:number[],over:number,finished:boolean}):PaceRow {
  const dt=1/30, fresh=news(events)
  const longest=(ok:(i:number)=>boolean,breaks:readonly number[]=[]):Stretch=>{
    let best:Stretch={from:0,secs:0}, from=-1, next=0
    for(let i=0;i<=open.length;i++) {
      const t=i*dt
      let cut=false
      while(next<breaks.length&&breaks[next]<=t+1e-6) {next++;cut=true}
      const on=i<open.length&&ok(i)
      if(from>=0&&(!on||cut)) {
        if(t-from>best.secs)best={from,secs:t-from,after:events.findLast(e=>e.t<=from+.05&&newly.has(e.kind))?.what}
        from=-1
      }
      if(on&&from<0)from=t
    }
    return best
  }
  const marks=fresh.map(e=>e.t)
  // A bend: more than four degrees in the last second.
  let sum=0
  const bending=bends.map((b,i)=>{sum+=b-(i>=30?bends[i-30]:0);return sum>.07})
  const lines=events.filter(e=>e.kind==='line'), over_=lines.flatMap((l,i)=>i&&lines[i-1].secs&&l.t<lines[i-1].t+lines[i-1].secs!-.15?[{t:l.t,what:lines[i-1].what+' > '+l.what}]:[])
  const pressed=events.filter(e=>e.kind==='press'&&!e.what.startsWith('missed')), won=events.find(e=>e.kind==='won')?.t??over
  let same={count:0,at:0,key:''}, run=0, key='', at=0
  for(const e of events) {
    if(e.kind==='press'&&!e.what.startsWith('missed')) {
      if(e.what===key)run++;else {key=e.what;run=1;at=e.t}
      if(run>same.count)same={count:run,at,key}
    } else if(newly.has(e.kind)&&e.kind!=='key') {run=0;key=''}
  }
  const first=open.indexOf(true)
  return {name,first:first<0?over:first*dt,held:longest(i=>!open[i]&&i>first),quiet:longest(i=>open[i],marks),
    straight:longest(i=>open[i]&&paces[i]>2&&!bending[i],marks),over:over_,lastPress:over-(pressed.at(-1)?.t??0),won:over-won,tail:Math.max(over-won,over-(open.lastIndexOf(true)+1)*dt),end:over,same,ended:finished}
}
