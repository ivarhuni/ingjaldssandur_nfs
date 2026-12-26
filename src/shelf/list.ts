import { tr } from '../i18n'
import type { AtlasId } from '../story-atlas'
import { storyBook, storyTitle, type StoryId } from '../story-book'

// Every adventure of the valley, once, in the order it stands on the shelves.
// The counter, the cards and what is offered next all read this one list. A
// new mission is put here, and a test says so when somebody forgets it.

export type ShelfPlace=Exclude<AtlasId,'year'>
export type ShelfEntry=
  | {readonly kind:'chapter',readonly id:StoryId}
  | {readonly kind:'place',readonly id:ShelfPlace}
  | {readonly kind:'mission',readonly id:string}
const chapter=(id:StoryId):ShelfEntry=>({kind:'chapter',id})
const place=(id:ShelfPlace):ShelfEntry=>({kind:'place',id})
const mission=(id:string):ShelfEntry=>({kind:'mission',id})

export interface Shelf {
  readonly id:string
  name():string
  readonly entries:readonly ShelfEntry[]
}
export const shelves:readonly Shelf[]=[
  {id:'ring',name:storyTitle,entries:storyBook.map(c=>chapter(c.id))},
  {id:'farm',name:()=>tr('Home on the farm','Heima á bænum'),entries:[
    // Both parts of the sheep house are one card.
    place('shepherd'),mission('moka'),mission('lopapeysan'),place('bakery'),mission('thvottur-brekka'),mission('thvottur-fjos'),
    mission('kastalinn'),mission('grafa'),place('roadworks'),
  ]},
  {id:'play',name:()=>tr('Out to play','Út að leika'),entries:[
    place('quad'),place('six'),mission('motokross'),mission('kassabill'),mission('fjallaskutl'),place('kubb'),mission('vindkarlinn'),
    place('fishing'),place('birds'),
  ]},
  {id:'sky',name:()=>tr('Sky, sea and snow','Himinn, sjór og snjór'),entries:[
    place('heli'),place('plane'),place('haywing'),place('plough'),place('sled'),place('christmas'),mission('jol'),mission('jolakafbatur'),
  ]},
]
/** What the menu is told when the card is pressed. The names are older than the shelf. */
export const actOf=(e:ShelfEntry)=>e.kind==='chapter'?'story-'+storyBook.findIndex(c=>c.id===e.id):(e.kind==='place'?'atlas-':'mission-')+e.id
