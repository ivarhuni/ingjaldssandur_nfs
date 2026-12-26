// Every adventure of the shelf, as the stopwatch plays it.
import type { FieldContext } from '../src/field'
import { groundUnder } from '../src/ground-map'
import { road624 } from '../src/road-624'
import { storyBook } from '../src/story-book'
import { entry } from './kit-stage'
import type { PaceField, PlayOptions } from './pace-stage'

const data=new Map<string,string>()
const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>{data.set(key,text)},removeItem:(key:string)=>{data.delete(key)}}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:store})
export const setup={store:data}

export interface Adventure {
  readonly name:string
  open():Promise<{make:(ctx:FieldContext)=>PaceField,options:PlayOptions}>
}
type Begin={begin(ctx:FieldContext,resume:boolean,confirm:()=>string):PaceField}
const mission=(name:string):Adventure=>({name,async open() {
  const {card}=await import('../src/missions/'+name+'/card') as {card:{winter:boolean,light:FieldContext['light'],car:string}}
  const {begin}=await import('../src/missions/'+name+'/'+(await entry(name))) as Begin
  return {make:ctx=>begin(ctx,false,()=>'Enter'),options:{car:card.car,winter:card.winter,light:card.light,ctx:{ground:groundUnder(road624)}}}
}})
const page=(id:string):Adventure=>({name:'page:'+id,async open() {
  const {Story}=await import('../src/story'), chapter=storyBook.find(c=>c.id===id)!
  const {MissionBeats}=await import('../src/saga')
  return {make:ctx=>{
      // With the hooks of the story on it, as main.ts puts them there. What they say themselves is not timed here.
      const story=new Story(ctx,chapter,false), beats=new MissionBeats(id as never,story,ctx,()=>{}), field=story as unknown as PaceField, go=field.update.bind(field)
      field.update=(dt,input)=>{go(dt,input);if(!ctx.kit?.arriving)beats.frame()}
      return field
    },options:{car:chapter.car,light:chapter.light,winter:chapter.winter}}
}})
const visit=(id:string):Adventure=>({name:id,async open() {
  const saga=await import('../src/saga'), {adventure}=saga, look=adventure(id as never,0)
  const field=(f:PaceField)=>f as never
  return {make:ctx=>{
      const made=saga.beginAdventure(id as never,0,ctx,false,()=>'Enter') as unknown as PaceField
      // There is no scene here to take a print of.
      if(id==='birds')Object.assign((made as unknown as {hud:object}).hud,{photograph() {}})
      return made
    },
    options:{car:look.car,light:look.light,winter:look.winter,house:{idles:false,arrive:false},
      host:{id,index:f=>saga.hostIndex(field(f)),follows:f=>saga.hasFollowingLine(field(f)),phase:f=>saga.chapterPhase(field(f))}}}
}})
export const adventures:readonly Adventure[]=[
  ...storyBook.map(c=>page(c.id)),
  ...['lopapeysan','thvottur-brekka','thvottur-fjos','kastalinn','grafa','motokross','kassabill','fjallaskutl','vindkarlinn','jol','jolakafbatur'].map(mission),
  ...['shepherd','bakery','roadworks','quad','six','kubb','fishing','birds','heli','plane','haywing','plough','sled','christmas'].map(visit),
]
