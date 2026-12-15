import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { Story } from './story'
import { storyBook, storyTitle } from './story-book'
import { Christmas } from './christmas'
import { christmasTitle } from './christmas-hud'
import { Roadworks } from './roadworks'
import { Wildlife } from './wildlife'
import { Kubb } from './kubb'
import { Bakery } from './bakery'
import { Trailride } from './trailride'
import { Flight } from './flight'
import { flightTitle } from './flight-routes'
import './flight.css'
import { Shepherd } from './shepherd'
import { flockSize } from './shepherd-play'
import type { AtlasId } from './story-atlas'
import type { ValleyJournal } from './story-journal'
import './trailride.css'
import './kubb.css'
import './christmas-games.css'
import './christmas.css'

// One entry point for all drives, visits and mini games. The racing profile
// remains untouched, even when a chapter puts a different rig in the yard.
export function adventure(id:AtlasId,index:number) {
  const chapter=storyBook[index]
  switch(id) {
    case 'heli':case 'plane':case 'haywing':
      return {car:'cx30',light:id==='plane'?'sunset':'day',winter:false,title:flightTitle(id)} as const
    case 'year':return {car:chapter.car,light:chapter.light,winter:chapter.winter,title:chapter.title}
    case 'christmas':return {car:'cx30',light:'aurora',winter:true,title:christmasTitle()} as const
    case 'roadworks':return {car:'rover',light:'day',winter:false,title:tr('Road crew','Vegavinna')} as const
    case 'shepherd':return {car:'rover',light:'day',winter:false,title:tr('Drone shepherds','Smalað með dróna')} as const
    case 'quad':case 'six':case 'sled':
      return {car:'motorbike',light:id==='sled'?'aurora':id==='six'?'sunset':'day',winter:id==='sled',title:id==='sled'?tr('Snowmobile','Snjósleði'):
        id==='six'?tr('Six-wheeler','Sexhjól'):tr('Quad bike','Fjórhjól')} as const
    default:return {car:'cx30',light:'day',winter:false,title:{
      bakery:tr('Bread at Ástún','Brauðbakstur í Ástúni'), kubb:tr('Kubb Cup','Kubbmótið'),
      fishing:tr('Fishing','Veiðiferð'), birds:tr('Bird photography','Fuglamyndir')
    }[id]} as const
  }
}
export type FamilyField=FieldMode & {advance():void,readonly phase?:string}
export function beginAdventure(id:AtlasId,index:number,ctx:FieldContext,resume:boolean,confirm:()=>string):FamilyField {
  switch(id) {
    case 'heli':case 'plane':case 'haywing':return new Flight(ctx,resume,confirm,id)
    case 'year':return new Story(ctx,storyBook[index],resume,confirm)
    case 'christmas':return new Christmas(ctx,resume,confirm)
    case 'roadworks':return new Roadworks(ctx,resume,confirm)
    case 'shepherd':return new Shepherd(ctx,resume,confirm)
    case 'birds':case 'fishing':return new Wildlife(ctx,resume,confirm,id)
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
}

export const sagaTitle=()=>tr('Aron & Grandpa','Aron og afi')

// Only a supporting character addresses the players. The final line holds
// until the family is ready to drive, even if audio has finished.
export function hostIndex(field:FamilyField) {
  if(field instanceof Roadworks)return Number(field.play.lastLine)
  if(field instanceof Christmas)return field.drive.phase==='drive'?field.drive.lit:field.drive.lineIndex
  if(field instanceof Flight)return field.hostIndex??0
  if(field instanceof Kubb)return field.match.round
  return 0
}
// Manual advance can run between a pointer event and the next audio update.
export function advanceHost(field:FamilyField,recordedIndex:number) {
  if(chapterPhase(field)==='intro' && hostIndex(field)===recordedIndex && hasFollowingLine(field))field.advance()
}
export function hasFollowingLine(field:FamilyField) {
  if(field instanceof Flight)return field.hasFollowingLine
  if(field instanceof Story) {
    const {phase,lineIndex,chapter}=field.story
    return (phase==='intro'||phase==='outro') && lineIndex+1<chapter[phase].length
  }
  if(field instanceof Christmas)return field.drive.phase==='intro' && field.drive.lineIndex+1<field.drive.lineCount
  if(field instanceof Roadworks)return field.phase==='intro' && !field.play.lastLine
  return false
}
