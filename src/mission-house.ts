import type { Soundtrack } from './audio'
import type { FieldMode } from './field'
import type { KitHouse } from './mission-kit'
import type { Flavour } from './party/flavours'
import type { Wipe } from './mission-wipes'
import type { Album } from './party/album'
import type { MissionCard, MissionGroup } from './missions/mission'
import type { Stage } from './stage'
import { atlasPicture, atlasPlace, type AtlasId } from './story-atlas'
import { storyIcon } from './story-hud'
import type { StoryId } from './story-book'

// What every mission of the game brings to its frame: which kind it is, its
// picture for the medal, and the sounds. The old visits and the pages of the
// story book do not know of the kit, so their kind stands here.

const kinds:Readonly<Record<Exclude<AtlasId,'year'>|StoryId,MissionGroup>>={
  heli:'sky',plane:'sky',haywing:'sky',shepherd:'sky',roadworks:'road',fishing:'sea',rubbish:'sea',birds:'farm',kubb:'build',bakery:'farm',
  quad:'race',six:'race',rally:'race',sled:'winter',snowmobile:'winter',plough:'winter',christmas:'winter',feed:'winter',bonfire:'surprise',
  sheep:'farm',mow:'farm',rake:'farm',bale:'farm',wrap:'farm',
}
/** Once, as the ending of a page begins. Every other change of place on the pages is a short dissolve. */
export const pageWipes:Partial<Readonly<Record<StoryId,Wipe>>>={sheep:'dust',mow:'dust',rake:'dust',bale:'bale',wrap:'bale'}
/** Who stands there at the end, where it is not the family of its kind: first the one it was done for. At the end of the quad Adda is at her pen already. */
const guests:Partial<Readonly<Record<AtlasId,Flavour['crew']>>>={christmas:['betty','arelia','gudni','una','mundi'],
  six:['gummi','gauja','halli','logi','una'],sled:['kristjan','gauja','halli','brodir','una']}
/** They tell their own arrival, or play on a page that has no landscape. */
const own:readonly string[]=['fishing','bakery','heli','plane','haywing','shepherd','roadworks','plough','quad','sled']

export interface HouseOptions {
  card?:MissionCard
  id:AtlasId
  page?:StoryId
  travelling:boolean
  ride:boolean
  winter:boolean
  title:string
  /** What a borrowed ride asks for: it has nothing to do with the visit its place is named for. */
  errand?:string
  pair:boolean
  /** A film has just brought them here, or opens the mission. */
  filmed:boolean
  stage:Pick<Stage,'over'|'again'>
  audio:Soundtrack
  /** Where the photograph goes: on the card of the shelf. */
  album?:Album
  won:NonNullable<KitHouse['won']>
  /** The celebration has reached its card. */
  finished:NonNullable<KitHouse['card']>
}
/** What is drawn on the medal: the card's own picture, that of the page, or the pin of the map. */
export const housePicture=(card:MissionCard|undefined,id:AtlasId,page?:StoryId)=>card?card.picture?.():page?'<g color="#fff1cf">'+storyIcon(page)+'</g>':id==='year'?undefined:atlasPicture(id)

/** What there is to do now, in words, for the pause page: the part of the field that is being played, or else the whole of it. Never what somebody said last: that may be a greeting, or a joke. */
export const pauseErrand=(field?:FieldMode,house?:Pick<KitHouse,'errand'>)=>field?.errand??house?.errand??''

export function kitHouse({card,id,page,travelling,ride,winter,title,errand,pair,filmed,stage,audio,album,won,finished}:HouseOptions):KitHouse {
  const old=page??(id==='year'?undefined:id), group=card?.group??(old&&!travelling&&!ride?kinds[old]:winter?'winter':'race')
  const kept=card?.id??old
  return {
    id:kept??'drive',title,group,pair,won,card:finished,
    photo:jpeg=>{if(!travelling&&!ride&&kept)album?.keep(kept,jpeg)},
    picture:housePicture(card,id,page),
    errand:errand??(card?card.errand?.()??card.line():page||id==='year'?undefined:atlasPlace(id).description),
    // The race's own enamel is near black, and the road ends in the low sun: there the medal is red. By the river they keep on what they fished in.
    // A mission of the shelf has nothing to do with the page the book is open at.
    flavour:card?{wipes:['fade'],dissolve:true,parked:true}:page?{wipes:pageWipes[page]?[pageWipes[page]!,'fade']:['fade'],dissolve:true,parked:true,suit:page,...page==='rally'?{enamel:0xc0301f}:page==='bonfire'?{cocoa:true}:{}}:
      old==='fishing'&&!travelling?{suit:'bale'}:guests[id]&&!travelling&&!ride?{crew:guests[id],dissolve:true}:undefined,
    // A drive to a place ends at the place: nobody celebrates on the way.
    feast:!travelling&&!card?.quiet,
    arrive:!card&&!travelling&&!ride&&!filmed&&!!old&&!own.includes(old),
    // The pages of the book too. The drive between the visits and the borrowed rides know their own help.
    idles:!!card||!!page,
    over:draw=>stage.over(draw),
    again:()=>stage.again(),
    sound:{
      cheer:()=>{audio.sceneCue('cheer',{gain:1.1})},
      cue:(name,gain=1,pan=0)=>{audio.sceneCue(name,{gain,pan})},
      note:hz=>audio.chime(hz),
      still:on=>audio.still(on),
      swish:(kind,seconds)=>{
        const at=(name:Parameters<Soundtrack['sceneCue']>[0],gain:number,after=0)=>{if(after)setTimeout(()=>audio.sceneCue(name,{gain}),after*1000);else audio.sceneCue(name,{gain})}
        switch(kind) {
          case 'fade':break
          case 'door':at('creak',.6);at('barn-door',1,seconds*.30);break
          case 'page':at('paper',1);break
          case 'flag':case 'paint':at('cloth',1);break
          case 'wave':case 'bubbles':at('surf',.8);break
          case 'bale':at('crunch',.9);at('cloth',.6,seconds*.3);break
          default:at('gust',.9)
        }
      },
    },
  }
}
