import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { Story } from './story'
import { onTrailPage, storyBook, storyTitle } from './story-book'
import type { PageFilms } from './cutscenes'
import { SceneField } from './cutscene-field'
import { Christmas } from './christmas'
import { christmasTitle } from './christmas-hud'
import { Roadworks } from './roadworks'
import { Wildlife } from './wildlife'
import { Fishing } from './fishing'
import { Kubb } from './kubb'
import { Bakery } from './bakery'
import { Trailride } from './trailride'
import { Plough, ploughTitle } from './plough'
import { Flight } from './flight'
import { flightTitle } from './flight-routes'
import './flight.css'
import './flight-crash.css'
import { Shepherd } from './shepherd'
import { flockSize } from './shepherd-play'
import { NeonScene } from './neon-scene'
import { SagaBeats, type BeatContext, type SagaMoment } from './saga-beats'
import type { SagaStep } from './saga-chapters'
import { ValleyDrive } from './valley-drive'
import type { AtlasId } from './story-atlas'
import { lineSeconds, storyVoiceId } from './story-voice'
import type { ValleyJournal } from './story-journal'
import './christmas.css'

// One entry point for all drives, visits and mini games. The racing profile
// remains untouched, even when a chapter puts a different rig in the yard.
export function adventure(id:AtlasId,index:number) {
  const chapter=storyBook[index]
  switch(id) {
    case 'heli':case 'plane':case 'haywing':
      return {car:'cx30',light:id==='plane'||id==='heli'?'sunset':'day',winter:false,title:flightTitle(id)} as const
    case 'year':return {car:chapter.car,light:chapter.light,winter:chapter.winter,title:chapter.title}
    case 'christmas':return {car:'cx30',light:'aurora',winter:true,title:christmasTitle()} as const
    case 'plough':return {car:'massey',light:'aurora',winter:true,title:ploughTitle()} as const
    case 'roadworks':return {car:'rover',light:'day',winter:false,title:tr('Road crew','Vegavinna')} as const
    case 'shepherd':return {car:'rover',light:'day',winter:false,title:tr('Drone shepherds','Smalað með dróna')} as const
    case 'quad':case 'six':case 'sled':
      return {car:'motorbike',light:id==='sled'?'aurora':'day',winter:id==='sled',title:id==='sled'?tr('Snowmobile','Snjósleði'):
        id==='six'?tr('Six-wheeler','Sexhjól'):tr('The lost bells','Týndu bjöllurnar')} as const
    case 'bakery':return {car:'cx30',light:'sunset',winter:false,title:tr('Lummur at Ástún','Baka lummur í Ástúni')} as const
    default:return {car:'cx30',light:'day',winter:false,title:{
      bakery:tr('Lummur at Ástún','Baka lummur í Ástúni'), kubb:tr('Kubb Cup','Kubbmótið'),
      fishing:tr('Fishing','Veiðiferð'), birds:tr('Bird photography','Fuglamyndir')
    }[id]} as const
  }
}
// `calling`: a supporting character is calling over the radio, so Kvitta answers.
// `resumed`: play goes on after the pause menu. The button that closed it may still be down.
// `skippable`: a film runs inside the drive, and Confirm ends it as it ends the opening.
export type FamilyField=FieldMode & {advance():void,sagaBusy?:boolean,resumed?():void,readonly skippable?:boolean,readonly phase?:string,readonly calling?:boolean,/** What stands over the end of this visit, where the place's own name does not say it. */readonly heading?:string}
export function beginAdventure(id:AtlasId,index:number,ctx:FieldContext,resume:boolean,confirm:()=>string,films:PageFilms={}):FamilyField {
  switch(id) {
    case 'heli':case 'plane':case 'haywing':return new Flight(ctx,resume,id)
    case 'year':return new Story(ctx,ctx.onTrail?onTrailPage(storyBook[index]):storyBook[index],resume,films.opening,films.ending)
    case 'christmas':return new Christmas(ctx,resume)
    case 'plough':return new Plough(ctx,resume,confirm)
    case 'roadworks':return new Roadworks(ctx,resume,confirm)
    case 'shepherd':return new Shepherd(ctx,resume)
    case 'birds':return new Wildlife(ctx,resume)
    case 'fishing':return new Fishing(ctx,resume)
    case 'kubb':return new Kubb(ctx,resume,confirm)
    case 'bakery':return new Bakery(ctx,resume,confirm)
    case 'quad':case 'six':case 'sled':return new Trailride(ctx,resume,confirm,id)
  }
}

export function chapterPhase(field:FamilyField) {
  if(field instanceof Story)return field.story.phase
  if(field instanceof Christmas)return field.drive.phase
  return field.phase
}

// These activities clear their last checkpoint before the closing line.
// Save the stamp at the same transition, even if the family leaves mid-line.
export function stampOutro(field:FamilyField,journey:ValleyJournal) {
  if(field.phase!=='outro')return
  if(field instanceof Flight || field instanceof Trailride)journey.finish(field.kind,field.score)
  else if(field instanceof Shepherd)journey.finish('shepherd',flockSize)
  else if(field instanceof Kubb && field.match.complete)journey.finish('kubb',field.match.score)
  else if(field instanceof Plough)journey.finish('plough',field.score)
}

export const sagaTitle=()=>tr('Aron & Grandpa','Aron og afi')

// Only a supporting character addresses the players. The final line holds
// until the family is ready to drive, even if audio has finished.
export function hostIndex(field:FamilyField) {
  if(field instanceof Christmas)return field.drive.phase==='drive'?field.drive.lit:field.drive.line.clip
  if(field instanceof Flight)return field.hostIndex??0
  if(field instanceof Trailride)return field.hostIndex
  if(field instanceof Kubb)return field.match.round
  if(field instanceof Bakery)return field.voice
  return 0
}
// A recorded line or its caption timer has finished. A chapter's queue of
// intro lines carried onto the road moves on here and nowhere else.
export function lineEnded(field:FamilyField) {
  if(field instanceof Story)field.lineEnded()
  else if(hasFollowingLine(field))field.advance()
}
// Manual advance can run between a pointer event and the next audio update.
export function advanceHost(field:FamilyField,recordedIndex:number) {
  if(chapterPhase(field)==='intro' && hostIndex(field)===recordedIndex && hasFollowingLine(field))field.advance()
}
// Pause offers Back on the road only where it does more than Resume: these
// activities never read the reset that recovers the vehicle.
export const recoversToRoad=(field:FamilyField)=>
  !(field instanceof Bakery || field instanceof Kubb || field instanceof Roadworks || field instanceof NeonScene || field instanceof SceneField
    || field instanceof Story && field.filming)
export function hasFollowingLine(field:FamilyField) {
  if(field instanceof Flight)return field.hasFollowingLine
  if(field instanceof Story)return field.story.voiceAdvances
  if(field instanceof Christmas)return field.drive.phase==='intro' && field.drive.lineIndex+1<field.drive.lineCount
  return false
}

/** The recording that reads out what the strip or the page asks for right now.
    Most steps are already said by their own line, and those have none here. */
export function taskVoice(f:FamilyField) {
  if(f instanceof Story)return f.story.chapter.id+(f.story.game?'-page':'-task-'+(f.story.step+1))
  if(f instanceof Flight)return f.kind==='heli'?undefined:f.kind+'-'+f.play.goal.action
  if(f instanceof Wildlife)return 'birds-'+(f.play.index+1)
  // Each part of the round-up opens with a line of its own.
  if(f instanceof Shepherd)return undefined
}

/** Seconds of quiet before a task of a page is read out. */
const air=8

/** Give every activity the same chapter hooks without moving any of its own
    save points. A prelude installed during intro can hold the host and clock. */
export class MissionBeats {
  private readonly beats=new SagaBeats()
  private step=-1
  private readonly told=new Set<string>()
  private line?:string
  /** On the story's clock, the end of the last line of the page. */
  private over=0
  constructor(private readonly mission:SagaStep,private readonly field:FamilyField,
    private readonly ctx:FieldContext,private readonly say:BeatContext['say']) {
    if(!(field instanceof ValleyDrive))this.fire('intro')
  }
  private fire(moment:SagaMoment,step=0) {
    const {mission,field,ctx,say}=this
    this.beats.fire({mission,moment,step,field,ctx,say})
  }
  frame() {
    const f=this.field
    if(f.sagaBusy)return
    if(f instanceof ValleyDrive) {this.fire('drive',f.metres);return}
    const phase=chapterPhase(f)
    if(phase==='outro'||phase==='done') {this.finish();return}
    if(phase!=='drive')return
    const step=f instanceof Story?f.story.step:f instanceof Roadworks?f.play.step:
      f instanceof Flight||f instanceof Trailride?f.play.target:f instanceof Wildlife||f instanceof Fishing?f.play.index:
      f instanceof Shepherd?f.play.round:hostIndex(f)
    if(this.step!==step)this.fire('step',this.step=step)
    const task=taskVoice(f)
    if(!task||this.told.has(task)||f instanceof Story&&!this.quiet(f))return
    this.told.add(task)
    this.say(task)
  }
  // On the road of a page nobody reads a task into the talk: it comes when it
  // has been quiet for eight seconds. A drawn page says its title as soon as
  // whoever still speaks has finished.
  private quiet({story}:Story) {
    const line=story.quietLeg?undefined:storyVoiceId(story)
    if(line&&line!==this.line) {
      this.line=line
      this.over=story.clock+lineSeconds(line)-1.5
    }
    return story.game?story.clock>=this.over+.4:!story.speaksNext&&story.clock>=this.over+air
  }
  finish() {this.fire('outro',Math.max(0,this.step))}
}
