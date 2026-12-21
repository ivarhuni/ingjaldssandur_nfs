import type { StorySpeaker } from './story-book'
import type { SceneCue } from './scene-cues'
import type { Car } from './types'

// A cutscene is data: shots, acts, lines and sounds on one scene clock. No
// three.js here, so a test, the film page and a tool can read a scene without
// a canvas. src/cutscene-player.ts turns it into pictures.
//
// Units: seconds from the start of the scene, metres and degrees. Every time
// in an act, a line or a cue is scene time, not time within its shot.
export type Vec3 = readonly [x:number,y:number,z:number]

// The two silent heroes, the family, the rivals and what they drive. A scene
// names them; its set (src/cutscenes/) decides what stands there.
export type VehicleId = 'car'|'rival'|'grid'
/** People in the story who have no voice. Their words are shown, never spoken. */
export type MuteId = 'logi'|'eyrun'|'siggi'|'halla'|'kristjanG'|'oskar'
/** 'kristjan' is langafi, the speaker. 'kristjanG' rides the motorbike. */
export type ActorId = 'aron'|'joi'|'kolla'|StorySpeaker|MuteId|VehicleId
/** A named place and facing inside a site, such as hall.grid.saga. */
export type MarkId = `${SiteId}.${string}`
export type SiteId = 'hall'|'brekka'|'astun'|'saebol'|'hraun'|'alfadalur'|'gudnabud'|'road'

export type ShotKind = 'wide'|'two'|'close'|'insert'|'over'|'pov'|'car'|'drone'|'high'|'low'|'card'
export type Move = 'hold'|'push'|'pull'|'track'|'pan'|'tilt'|'crane'|'orbit'|'follow'|'chase'
export type Out = 'cut'|'fade'|'dissolve'|'whip'|'iris'|'match'
export type Ease = 'linear'|'in'|'out'|'inOut'

// from and to stand in the frame of `on`: x to its right, y above the ground
// (above the wheels for a vehicle), z the way it faces. aim is another mark or
// actor (its face, or a car's bonnet), or a point in the same frame.
export interface Cam {
  kind:ShotKind
  on:MarkId|ActorId
  from:Vec3
  to?:Vec3
  /** Points between from and to for a drone, flown as one smooth curve. */
  via?:readonly Vec3[]
  aim:MarkId|ActorId|Vec3
  /** Where the aim has moved to at the end of the shot. */
  aimTo?:MarkId|ActorId|Vec3
  fov:number
  fovTo?:number
  move:Move
  ease?:Ease
  /** Degrees, at most .3, over the first .3 s: a vehicle stopping. */
  shake?:number
}

export type Face = 'closed'|'smile'|'grin'|'set'|'oh'
export type Gesture =
  import('./story-acting').HeroGesture|import('./cast-acts').Gesture|
  'trot'|'headUp'|'chew'|'lieDown'|'tug'|
  // Both heroes
  'glance'|'nod'|'blink'|'lean'|'wave'|'point'|'sit'|'lookUp'|'still'|'reach'|'bounce'|
  // Two fingers off the top of the wheel, one driver to another. Jói five times in the saga.
  'greet'|
  // Jói
  'wink'|'sideEye'|'brows'|
  // Adults with a body
  'stand'|'turnTo'|'arm'|'drop'|
  // Vehicles
  'park'|'ignite'|'launch'
export interface Act {
  who:ActorId
  at:MarkId
  t:number
  /** Seconds the gesture is held, between its attack and its release. */
  dur?:number
  do:Gesture
  toward?:MarkId|ActorId
  face?:Face
  /** Wait for this seat's tap inside the act's window, then fall back. */
  tapBy?:'aron'|'joi'
  window?:readonly [number,number]
}

/** Aron and Jói are not story speakers: a line for either does not compile. */
export interface Line {
  t:number
  /** Id of the recording in src/story-voices/. Without one the caption runs on `hold`. */
  cue:string
  who:StorySpeaker
  via:'room'|'radio'|'over'
  is:string
  en:string
  /** Seconds on screen when no recording gives a length. */
  hold?:number
  /** Seconds from the start of the recording to show the second sentence. */
  captionBreak?:number
  /** Someone without a voice meant this: the caption has their name and words
   *  while `who` says it aloud. They act it within a second of the line. */
  shown?:{who:MuteId,is:string,en:string}
}
/** Seconds a line takes: its recording, the scene's reading time, or a guess. */
export const lineSeconds=(line:Line,clip?:(cue:string)=>number|undefined)=>clip?.(line.cue)??line.hold??Math.max(1.2,line.is.length*.072)

export type Tool = 'wrench'|'handset'|'rope'|'flag'|'bulb'|'map'|'spade'|'point'|
  'rake'|'bale'|'wrap'|'mower'|'car'|'kubb'|'bun'|'cup'|'heli'|'torch'|'drone'|'digger'|'blade'
export interface Badge { t:number, who:StorySpeaker|MuteId|'aron'|'joi', tool:Tool }
export type Stamp = 'neon'|'sun'|'hoof'|'net'|'snowflake'|'cup'
export interface TitleCard {
  stamp:Stamp
  is:string
  en:string
  /** The recording that says the title, so nobody has to read it. */
  say?:{cue:string,who:StorySpeaker}
  /** The road sign that closes a film title. A change of time has none. */
  shield?:boolean
  /** The title is a sign nobody has lit: dark tubes, and one letter that
   *  flickers and dies. It stands alone, without stamp or shield. */
  unlit?:boolean
}
export interface RivalCard {
  /** One portrait each for the pair, a heart for Mamma, a bare frame for the outline. */
  mate?:StorySpeaker|MuteId
  heart?:boolean
  empty?:boolean
  t:number
  /** 6 s; 3 s for the short form. */
  dur:3|6
  who:StorySpeaker|MuteId
  name:string
  machine:{is:string,en:string}
  /** The rival's own words, also when the radio host says them. */
  line?:{is:string,en:string}
  /** A pair of cards slides in at half width from both sides. */
  half?:'left'|'right'
}
export type LightKey = 'lit'|'stutter'|'off'
/** The world's light, and three the sky does not have yet. */
export type SceneLight = import('./sky').SkyLight|'blue'|'nightFog'|'storm'
/** What the sky shows for a scene's light until it has its own: dusk is a
 *  sunset, a night of fog is a clear one drawn in to 60 m, a storm is winter rain. */
export function worldLight({light,winter}:{light:SceneLight,winter:boolean}):{light:import('./sky').SkyLight,winter:boolean,fog?:number} {
  switch(light) {
    case 'blue':return {light:'sunset',winter}
    case 'nightFog':return {light:'aurora',winter,fog:60}
    case 'storm':return {light:'rain',winter:true}
    default:return {light,winter}
  }
}

export interface Shot {
  t0:number
  dur:number
  cam:Cam
  acts?:readonly Act[]
  lines?:readonly Line[]
  cues?:readonly SceneCue[]
  light?:LightKey
  /** Slows the world inside this shot, never the scene clock. */
  speed?:number
  card?:TitleCard
  rivals?:readonly RivalCard[]
  badges?:readonly Badge[]
  /** The way out of this shot. A scene's first shot may also fade `in`. */
  out?:Out
  in?:{black:number,fade:number}
  /** Scene seconds in which a tap moves nobody. */
  still?:readonly [from:number,to:number]
  /** Parts of the set that stand only in this shot, such as a cabin. */
  props?:readonly string[]
}

export interface Cutscene {
  id:string
  /** The film page's title. */
  title:{is:string,en:string}
  stamp:Stamp
  site:SiteId
  total:number
  /** The world it is shot in. Without one it plays in its chapter's own. */
  world?:{light:SceneLight,winter:boolean}
  shots:readonly Shot[]
  cast:readonly ActorId[]
  handoff:{vehicle:Car['id'],mark:MarkId,speed:number,liveAt:number}
  /** Seconds before total at which the bars slide out. */
  open?:number
}

export const fadeSeconds=.6, dissolveSeconds=.5, whipSeconds=.1, irisSeconds=.25, matchSeconds=.8, wipeSeconds=.15
export const captionWidth=34, captionLines=2
/** First viewing: no skip before this, and a longer hold. */
export const guardSeconds=3, firstHold=1.5, laterHold=.6
export const tapEvery=1.5
const tau=1e-6

export const sceneActs=(scene:Cutscene)=>scene.shots.flatMap(s=>s.acts??[])
export const sceneLines=(scene:Cutscene)=>scene.shots.flatMap(s=>s.lines??[])
export const sceneCues=(scene:Cutscene)=>scene.shots.flatMap(s=>s.cues??[])
export const barsOutAt=(scene:Cutscene)=>scene.total-(scene.open??matchSeconds)

export const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
export function eased(u:number,ease:Ease='inOut') {
  const v=clamp(u)
  if(ease==='linear')return v
  if(ease==='in')return v*v
  if(ease==='out')return 1-(1-v)*(1-v)
  return v*v*(3-2*v)
}

/** The shot showing at t. A cut belongs to the incoming shot. */
export function shotIndex(scene:Cutscene,t:number) {
  const {shots}=scene
  let i=0
  while(i+1<shots.length && t>=shots[i+1].t0-tau)i++
  return i
}

// One uninterrupted voice can have two successive captions, with a
// deliberately timed change in the pause after the first sentence.
export function captionParts(line:Line,text:string) {
  const split=line.captionBreak===undefined?-1:text.indexOf('. ')
  return split<0?[text]:[text.slice(0,split+1),text.slice(split+2)]
}

/** A caption never runs past the room the lower bar has. */
export function captionRows(text:string,width=captionWidth) {
  const rows=['']
  for(const word of text.split(' ')) {
    const row=rows[rows.length-1]
    if(row && row.length+1+word.length>width)rows.push(word)
    else rows[rows.length-1]=row?row+' '+word:word
  }
  return rows
}

// What a scene must satisfy before it ships (story.md 7.11). Returned as
// sentences, so a failing test names the scene, the time and the rule.
export function sceneFaults(scene:Cutscene,{opening=true,clip}:{opening?:boolean,clip?:(cue:string)=>number|undefined}={}) {
  const faults:string[]=[], say=(text:string)=>faults.push(scene.id+': '+text)
  const acts=sceneActs(scene)
  let said:Line|undefined
  let at=0
  for(const [i,shot] of scene.shots.entries()) {
    if(Math.abs(shot.t0-at)>1e-4)say(`shot ${i+1} starts at ${shot.t0}, the one before ends at ${at}`)
    if(!(shot.dur>0))say(`shot ${i+1} has no length`)
    at=shot.t0+shot.dur
    const {cam}=shot
    if(!(cam.fov>=20 && cam.fov<=70) || !((cam.fovTo??cam.fov)>=20 && (cam.fovTo??cam.fov)<=70))say(`shot ${i+1} has a ${cam.fov} degree lens`)
    if((cam.shake??0)>.3)say(`shot ${i+1} shakes more than .3 degrees`)
    const inside=(t:number,what:string)=>{
      if(t<shot.t0-tau || t>shot.t0+shot.dur+tau)say(`${what} at ${t} is outside shot ${i+1}`)
    }
    for(const act of shot.acts??[]) {
      inside(act.t,act.who+' '+act.do)
      if(!scene.cast.includes(act.who))say(act.who+' acts but is not in the cast')
    }
    for(const cue of shot.cues??[])inside(cue.at,'sound '+cue.cue)
    for(const line of shot.lines??[]) {
      inside(line.t,'line '+line.cue)
      if(!line.is.trim() || !line.en.trim())say(line.cue+' lacks a language')
      const {shown}=line
      if(line.captionBreak!==undefined&&!(line.captionBreak>0&&line.captionBreak<lineSeconds(line,clip)))
        say(line.cue+' has a caption break outside the recording')
      for(const text of [line.is,line.en,...shown?[shown.is,shown.en]:[]]) {
        const parts=captionParts(line,text)
        if(line.captionBreak!==undefined&&parts.length!==2)say(line.cue+' needs two sentences')
        for(const part of parts)if(captionRows(part).length>captionLines)say(line.cue+' does not fit the lower bar: '+part)
      }
      if(shown && (!shown.is.trim() || !shown.en.trim()))say(line.cue+' lacks a language')
      if(shown && !acts.some(a=>a.who===shown.who && Math.abs(a.t-line.t)<=1+tau))say(`${line.cue} shows the words of ${shown.who}, who does nothing`)
      if(said && line.t<said.t+lineSeconds(said,clip)-1e-4)say(line.cue+' starts before '+said.cue+' has ended')
      said=line
    }
    const badges=shot.badges??[]
    if(badges.length>4)say(`shot ${i+1} shows ${badges.length} badges`)
    for(const card of shot.rivals??[]) {
      inside(card.t,'rival card');inside(card.t+card.dur,'end of rival card')
    }
  }
  if(Math.abs(at-scene.total)>1e-4)say(`shots end at ${at}, total says ${scene.total}`)
  if(opening && (scene.total<20 || scene.total>45))say(`runs ${scene.total} s, an opening runs 20 to 45`)
  const {speed,liveAt}=scene.handoff
  if(speed<6 || speed>12)say(`hands over at ${speed} m/s`)
  if(liveAt<scene.total-matchSeconds-tau || liveAt>scene.total)say('the pedal is live at '+liveAt)
  const ids=sceneLines(scene).map(l=>l.cue)
  if(new Set(ids).size!==ids.length)say('two lines share a cue')
  return faults
}
