import { tr } from './i18n'
import { isNeonPlace, neonPlaces, neonSite, type NeonPlace } from './neon-save'
import { storyBook, type StoryId } from './story-book'
import type { AtlasId } from './story-atlas'

// Hringurinn okkar in ten chapters. The missions keep their own ids and their
// own saves: the ten pages of the story book and the fourteen visits on the
// map. A chapter only gathers them round one dark place. Every mission can be
// played at any time. Only a lever waits, for its chapter and the one before.
// The tenth page of the book stands beside the trail: the last drive goes the
// same way to Sæból and finishes the page. From then on the book has it too.
export const tenthPage='rally' as const satisfies StoryId
/** It gives the answer the whole story asks for, so the book keeps it shut until the bridge glows. Whoever has
    finished it keeps it open. */
export const pageOpen=(id:StoryId,completed:readonly string[],lit:readonly NeonPlace[])=>id!==tenthPage||completed.includes(id)||lit.includes('bridge')
export type SagaMission=StoryId|Exclude<AtlasId,'year'>
/** Steps that are not missions: the duels of the Racers' List, the Cup and
    the ghost hunt. A chapter lists one as soon as it can be played. */
export const sagaEvents=['rung-8','rung-7','rung-6','rung-5','cup-1','cup-2','show','cup-3','rung-4',
  'chase','trap-a','trap-b','rung-3','neon-cup','road-624'] as const
export type SagaEvent=typeof sagaEvents[number]
export type SagaStep=SagaMission|SagaEvent
export interface SagaChapter {
  readonly place:NeonPlace
  readonly title:string
  readonly site:string
  /** In the order the trail walks them, so the day runs forward. */
  readonly missions:readonly SagaStep[]
  /** What lights the sign: the farm breaker, the elf's cord, the knife
      switch on the hall, or the wheels of the car on the bridge. */
  readonly switch:'lever'|'cord'|'great'|'bridge'
}
// The prologue dresses the CX-30 using the permanent list of lamp jobs.
// Keep that list usable while the drive modules themselves are loading.
type DriveTitles=Partial<Record<SagaEvent,'duel'|{title():string}>>
let titles:DriveTitles={}
export function eventTitle(id:SagaEvent) {
  const drive=titles[id]
  return drive&&drive!=='duel'?drive.title():tr('Duel','Einvígi')+' · '+id.slice(-1)
}
function chapter(place:NeonPlace,en:string,is:string,missions:readonly SagaStep[],
                 how:SagaChapter['switch']='lever'):SagaChapter {
  // A chapter's new steps enter the trail with their playable unit.
  const installed=missions.filter(id=>!(sagaEvents as readonly string[]).includes(id)||!!titles[id as SagaEvent])
  return {place,missions:installed,switch:how,get title() { return tr(en,is) },get site() { return neonSite(place) }}
}

const chapters=():readonly SagaChapter[]=>[
  chapter('brekka','The Dark','Myrkrið',['sheep']),
  chapter('astun','The Road Opens','Vegurinn opnast',['roadworks','quad','six','rung-8']),
  chapter('bales','Haymaking','Heyskapur',['mow','rake','rung-7','bale','wrap']),
  chapter('saebol','The Shore','Sæbólsvík',['rubbish','rung-6','birds','fishing','plane','rung-5']),
  chapter('hall','The Cup','Bikarinn',['cup-1','kubb','bakery','cup-2','cup-3']),
  // Kolla is at home when the helicopter brings her lamb. The round-up comes last: then everybody is
  // home but her, and that is the question the chapter ends on.
  chapter('airstrip','Brekkuskotta, part one: The Tracks','Brekkuskotta I: Sporin',['rung-4','haywing','heli','shepherd']),
  // The ghost hunt itself arrives with its own missions. Until then the
  // elf's cord hangs ready as soon as the airstrip is lit.
  chapter('alfadalur','Brekkuskotta, part two: The Watch','Brekkuskotta II: Vaktin',['chase','trap-a','trap-b'],'cord'),
  chapter('hraun','Even When It Snows','Líka þegar snjóar',['feed','snowmobile','rung-3','christmas','bonfire']),
  chapter('gudnabud','The Storm','Óveðrið',['plough','sled'],'great'),
  chapter('bridge','The Neon Night','Neonnóttin',['neon-cup','road-624'],'bridge'),
]
export let sagaChapters=chapters()
export let sagaMissions=sagaChapters.flatMap(c=>c.missions)
/** Install the playable events once their chapter modules have loaded. */
export function installSagaSteps(drives:DriveTitles) {
  titles=drives
  sagaChapters=chapters()
  sagaMissions=sagaChapters.flatMap(c=>c.missions)
}
export const chapterOf=(id:SagaStep)=>sagaChapters.findIndex(c=>c.missions.includes(id))
export const storyIndexOf=(id:SagaStep)=>storyBook.findIndex(c=>c.id===id)
/** The page the book opens on: the one they left in the middle, then the trail's own, then the first that is not
    finished, and with nothing left to do the last one they came to. Only an open page counts, so a last drive that
    waits for the bridge does not hide what comes next. */
export function bookPage(completed:readonly string[],active:StoryId|undefined,next:SagaStep|undefined,lit:readonly NeonPlace[]) {
  const open=(id?:string)=>storyBook.findIndex(c=>c.id===id&&pageOpen(c.id,completed,lit))
  for(const page of [open(active),open(next)])if(page>=0)return page
  const undone=storyBook.findIndex(c=>!completed.includes(c.id)&&pageOpen(c.id,completed,lit))
  return undone>=0?undone:Math.max(0,storyBook.findLastIndex(c=>pageOpen(c.id,completed,lit)))
}
/** The pin a mission starts from: the story book's pages share Brekka's. */
export const missionPin=(id:SagaMission):AtlasId=>storyIndexOf(id)<0?id as AtlasId:'year'
export const isMission=(id:SagaStep):id is SagaMission=>!(sagaEvents as readonly string[]).includes(id)

/** Dark: the chapter before it still waits for its lever. Open: missions to
    play. Ready: the lever can be pulled. Lit: the sign glows. */
export type ChapterState='dark'|'open'|'ready'|'lit'
export interface SagaPath {
  readonly states:readonly ChapterState[]
  readonly done:ReadonlySet<SagaStep>
  /** The first chapter that is not lit, or undefined on the neon night. */
  readonly current?:number
  /** The next step on the lit trail. */
  readonly next?:SagaStep
  /** The place whose lever is ready. */
  readonly lever?:NeonPlace
}
/** completed: pages of the story book. stamps: visits on the map. events: the
    duels and rounds that have been driven. */
export function sagaPath(completed:readonly string[],stamps:readonly string[],lit:readonly NeonPlace[],events:readonly string[]=[]):SagaPath {
  const done=new Set<SagaStep>([...sagaMissions,tenthPage].filter(id=>(storyIndexOf(id)>=0?completed:isMission(id)?stamps:events).includes(id)))
  const states:ChapterState[]=[]
  let open=true
  for(const c of sagaChapters) {
    const glows=lit.includes(c.place)
    states.push(glows?'lit':!open?'dark':c.missions.every(id=>done.has(id))?'ready':'open')
    open&&=glows
  }
  const at=states.findIndex(s=>s!=='lit')
  if(at<0)return {states,done}
  const here=sagaChapters[at]
  return {states,done,current:at,next:here.missions.find(id=>!done.has(id)),
    ...(states[at]==='ready'?{lever:here.place}:{})}
}

/** Crossing the deck lights the rails once the other nine signs glow. */
export const bridgeReady=(lit:readonly NeonPlace[])=>
  !lit.includes('bridge') && neonPlaces.every(id=>id==='bridge'||lit.includes(id))
export const placeOf=(action:string)=>{
  const id=action.replace(/^lever-/,'')
  return id!==action && isNeonPlace(id)?id:undefined
}
