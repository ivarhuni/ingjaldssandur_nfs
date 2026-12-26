import { tr } from '../i18n'
import { missionCards, type MissionCard } from '../missions'
import type { MissionBook } from '../missions/save'
import { neonHex, type NeonPlace } from '../neon-save'
import { neonPicture } from '../neon-art'
import type { Album } from '../party/album'
import { isMission, missionPin, pageOpen, sagaChapters, storyIndexOf, type SagaPath } from '../saga-chapters'
import { pullText, stepPicture, stepTitle, switchOf } from '../saga-trail'
import { atlasPicture, atlasPlace, leverSite, type AtlasId } from '../story-atlas'
import { storyBook, type StoryId } from '../story-book'
import { actOf, shelves, type ShelfEntry } from './list'
import { chapterPicture, darkBridge, missionPicture } from './chapter-pictures'

// What the family has done, laid on the list: one card for every adventure.

export interface ShelfState {
  /** Finished chapters of the book, and the ones they left in the middle. */
  readonly completed:readonly string[]
  readonly checkpoints?:Partial<Record<StoryId,{step:number}>>|null
  /** Finished places of the map. */
  readonly stamps:readonly string[]
  /** Places and missions they left in the middle. */
  readonly halfway?:readonly string[]
  /** The farm the Christmas lights go to next. */
  readonly stop?:string
  readonly book:Pick<MissionBook,'done'|'part'>
  readonly lit:readonly NeonPlace[]
  readonly path:SagaPath
  readonly album?:Pick<Album,'of'>
  /** The missions of this build. One that is missing or waits is neither drawn nor counted. */
  readonly missions?:readonly MissionCard[]
}
export interface ShelfCard {
  readonly act:string
  readonly id:string
  readonly shelf:string
  readonly title:string
  readonly site:string
  readonly line:string
  /** For whoever hears the card. */
  readonly label:string
  readonly art:string
  readonly photo?:string
  readonly done:boolean
  readonly resume:boolean
  readonly shut:boolean
  /** The public version it came with, when that is written in the list. */
  readonly since?:string
  /** The page of the book. */
  readonly number?:number
  /** Where one can drive to instead. */
  readonly drive?:AtlasId
}
export interface Tally {done:number,total:number}
/** The step of the trail that is no adventure: a lever, a duel, a cup. */
export interface ShelfStep {act:string,label:string,site:string,chapter:string,place:NeonPlace,picture:string}

const stateText=(done:boolean,resume:boolean)=>[done?tr('Complete','Lokið'):'',resume?tr('Continue','Halda áfram'):''].filter(Boolean).join(' · ')

function cardOf(e:ShelfEntry,shelf:string,s:ShelfState):ShelfCard|undefined {
  const base={act:actOf(e),id:e.id,shelf,photo:s.album?.of(e.id),shut:false,since:e.since}
  if(e.kind==='chapter') {
    const i=storyBook.findIndex(c=>c.id===e.id), chapter=storyBook[i], numbered=tr('Chapter','Kafli')+' '+(i+1)
    if(!pageOpen(e.id,s.completed,s.lit)) {
      const waits=tr('Opens when the bridge lights up','Opnast þegar brúin lýsist upp')
      // Its title is the answer to the story.
      return {...base,photo:undefined,title:waits,site:numbered,line:'',label:numbered+' · '+waits,art:darkBridge(),done:false,resume:false,shut:true,number:i+1}
    }
    const done=s.completed.includes(e.id), kept=s.checkpoints?.[e.id], resume=!!kept
    const state=resume?stateText(done,resume):done?tr('Play again','Spila aftur'):tr('Play','Spila')
    const step=chapter.steps[kept?.step??0]?.label??chapter.steps[0].label
    return {...base,title:chapter.title,site:'Brekka',line:done&&!resume?tr('Souvenir','Minjagripur')+' · '+chapter.reward:step,
      label:numbered+' · '+chapter.title+' · '+state+' · '+step+(done?' · '+chapter.reward:''),
      art:chapterPicture(e.id),done,resume,number:i+1,drive:'year'}
  }
  if(e.kind==='place') {
    const {title,site:home,description}=atlasPlace(e.id), site=e.id==='christmas'&&s.stop||home, done=s.stamps.includes(e.id), resume=!!s.halfway?.includes(e.id)
    return {...base,title,site,line:description,label:[title,site,description,stateText(done,resume)].filter(Boolean).join(' · '),
      art:atlasPicture(e.id),done,resume,drive:e.id}
  }
  const card=(s.missions??missionCards).find(c=>c.id===e.id)
  if(!card)return
  const done=s.book.done(e.id), part=s.book.part(e.id,card.parts), resume=part>0||!!s.halfway?.includes(e.id)
  return {...base,title:card.title(),site:card.site,line:(card.later&&part>=card.later&&card.onward||card.line)(),label:[card.title(),stateText(done,resume)].filter(Boolean).join(' · '),
    art:missionPicture(card),done,resume}
}
export const shelfCards=(s:ShelfState)=>shelves.flatMap(shelf=>shelf.entries.flatMap(e=>cardOf(e,shelf.id,s)??[]))
/** One count for both sides of the screen. */
export const tallyOf=(cards:readonly ShelfCard[]):Tally=>({done:cards.filter(c=>c.done).length,total:cards.length})

/** What is offered: the trail's own next, and when that has been walked to its end the first card that nobody has done.
    A lever, a duel or a cup is no card: then it is that one step, and no card is offered beside it. */
export function offered(cards:readonly ShelfCard[],path:SagaPath):{card?:string,step?:ShelfStep,sign?:string} {
  const {next,lever,current}=path, chapter=current===undefined?undefined:sagaChapters[current]
  if(chapter&&(lever||next&&!isMission(next))) {
    const place=lever??chapter.place
    return {sign:neonHex[place],step:{act:lever?'lever-'+lever:'saga-next',label:lever?pullText(lever):stepTitle(next!),
      site:leverSite(place),chapter:chapter.title,place,picture:lever?switchOf(lever):stepPicture(next!)}}
  }
  if(chapter&&next&&isMission(next)) {
    const page=storyIndexOf(next), act=page>=0?'story-'+page:'atlas-'+missionPin(next)
    if(cards.some(c=>c.act===act))return {card:act,sign:neonHex[chapter.place]}
  }
  const first=cards.find(c=>!c.done&&!c.shut)
  return first?{card:first.act,sign:neonHex.brekka}:{}
}
export const stepSign=(step:ShelfStep)=>neonPicture(step.place,step.act!=='saga-next','-shelf')
