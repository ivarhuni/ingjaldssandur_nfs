import { radioAds, radioGhosts, radioIdents, radioPlaces, radioRaces, radioWeather, raceSteps, type RadioItem } from './radio-items'

// What Útvarp Sandur says next (story-final.md sections 2.6, 8.2 and 9.1).
// Pure: it reads what the saga has saved and what the radio has already
// said, and answers with the parts of one break. src/valley-radio.ts plays
// them in time with the drive and the songs.

/** What the radio knows about the saga. Each list comes from a save that
    another part of the game owns; the radio never writes them. */
export interface RadioFacts {
  /** Lit neon places, ids of src/neon-save.ts. */
  readonly lit:readonly string[]
  /** Saga steps that are not missions and have been driven (rung-8 to road-624). */
  readonly events:readonly string[]
  /** Map activities finished at least once (src/story-journal.ts). */
  readonly stamps:readonly string[]
  /** Films this family has seen (src/cutscene-seen.ts). */
  readonly seen:readonly string[]
}
/** From shot 3 of this opening until the great switch the station is silent. */
export const stormFilm='s09-open'
/** The sixth ghost news plays before this film ("Vaktin"), never after it. */
export const vaktinFilm='s07-open'
/** Seconds between two idents, across drives. */
export const identGap=240
/** An opening break with nothing new in it adds an advert only this long after the last words. */
export const quietAdvertGap=150

/** 1 to 10: the chapter whose light is the first still dark. 11 when all ten glow. */
export function radioChapter(lit:readonly string[]) {
  const at=radioPlaces.findIndex(id=>!lit.includes(id))
  return at<0?11:at+1
}

export type Air='off'|'storm'|'on'
/** Off the air until the first lever; silent through the storm of chapter 9. */
export function onAir(f:RadioFacts):Air {
  if(!f.lit.includes('brekka'))return 'off'
  return radioChapter(f.lit)===9 && f.seen.includes(stormFilm)?'storm':'on'
}

type Store=Pick<Storage,'getItem'|'setItem'>
export const radioKey='sandur.radio.v1'
const local=():Store|undefined=>{
  try { return typeof window==='undefined'?undefined:window.localStorage }
  catch { return undefined }
}
interface Book { heard:string[], retired:string[], dead:number[], spins:Record<string,number>, idents:number }
/** What the station has already said, saved for good. A one-off item that
    was heard, or whose moment passed unheard, never plays again. */
export class RadioLog {
  private data?:Book
  constructor(private readonly store:()=>Store|undefined=local) {}
  private get book():Book {
    if(this.data)return this.data
    const book:Book={heard:[],retired:[],dead:[],spins:{},idents:0}
    try {
      const saved=JSON.parse(this.store()?.getItem(radioKey)??'null')
      const ids=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'):[]
      book.heard=ids(saved?.heard)
      book.retired=ids(saved?.retired)
      if(Array.isArray(saved?.dead))book.dead=saved.dead.filter((n:unknown)=>Number.isInteger(n))
      if(saved?.spins&&typeof saved.spins==='object')
        for(const [id,n] of Object.entries(saved.spins))if(Number.isSafeInteger(n))book.spins[id]=n as number
      if(Number.isSafeInteger(saved?.idents))book.idents=saved.idents
    } catch { /* The radio also plays without storage. */ }
    return this.data=book
  }
  private save() {
    try { this.store()?.setItem(radioKey,JSON.stringify(this.book)) } catch { /* Keep this sitting in memory. */ }
  }
  /** Heard to the end, or retired unheard. */
  done(id:string) { return this.book.heard.includes(id)||this.book.retired.includes(id) }
  heard(id:string) { return this.book.heard.includes(id) }
  hear(item:RadioItem) {
    const book=this.book
    if(item.kind==='ident')book.idents++
    if(item.kind==='ad'||item.kind==='ident')book.spins[item.id]=(book.spins[item.id]??0)+1
    if(item.kind!=='ident'&&!book.heard.includes(item.id))book.heard.push(item.id)
    this.save()
  }
  retire(items:readonly RadioItem[]) {
    const fresh=[...new Set(items.map(item=>item.id))].filter(id=>!this.done(id))
    if(!fresh.length)return
    this.book.retired.push(...fresh)
    this.save()
  }
  spins(id:string) { return this.book.spins[id]??0 }
  /** The idents take turns. */
  get ident() { return radioIdents[this.book.idents%radioIdents.length] }
  deadDone(chapter:number) { return this.book.dead.includes(chapter) }
  dead(chapter:number) {
    if(this.deadDone(chapter))return
    this.book.dead.push(chapter)
    this.save()
  }
}

/** Dead air: 6 s of hiss with the ghost's three notes, once in each of these chapters. */
export const deadAirChapters=[5,6,8] as const
export function deadAirDue(f:RadioFacts,log:RadioLog) {
  const chapter=radioChapter(f.lit)
  return (deadAirChapters as readonly number[]).includes(chapter)&&!log.deadDone(chapter)
}

const placeLit=(f:RadioFacts,n:number)=>f.lit.includes(radioPlaces[n-1])
// Each ghost news belongs to the chapter after the ending it reports: the
// bell on the ridge (end of chapter 2) is news in chapter 3, and so on. The
// fifth follows the helicopter's oval in chapter 6; the sixth comes in
// chapter 7 before "Vaktin". Once its chapter is over it is old news.
const ghostChapter=[3,4,5,6,6,7] as const
const ghostReady:readonly ((f:RadioFacts)=>boolean)[]=[
  ()=>true, ()=>true, ()=>true, ()=>true,
  f=>f.stamps.includes('heli'),
  f=>!f.seen.includes(vaktinFilm),
]
// The chapter of each duel. Its news is true on the next drive, even if that
// drive comes after the chapter's lever, and old news after that. The news
// of Road 624 is true on every drive after the ending.
const raceChapter=[2,3,4,4,5,6,8,10] as const
// The weather of the chapter now being played, the first one as the station
// comes on the air, and the storm forecast once Hraun is lit.
function weatherNow(f:RadioFacts):RadioItem[] {
  const chapter=radioChapter(f.lit), w=(n:number)=>radioWeather[n-1]
  if(chapter===2)return [w(1),w(2)]
  if(chapter>=3&&chapter<=8)return [w(chapter)]
  if(chapter===9)return f.seen.includes(stormFilm)?[]:[w(9)]
  if(chapter===10)return [w(10)]
  return []
}
const weatherChapter=(item:RadioItem)=>item.n===1?2:item.n

/** The one-off items that may play now, most wanted first: the chapter's
    weather, the advert of the place just lit, the ghost news, the racing
    news. Stale ones are items whose moment has passed unheard: a newer one
    of the same kind took their place. */
export function review(f:RadioFacts,log:RadioLog) {
  const chapter=radioChapter(f.lit)
  const stale:RadioItem[]=[]
  const weather=weatherNow(f).filter(item=>!log.done(item.id))
  stale.push(...radioWeather.filter(item=>!log.done(item.id)&&!weather.includes(item)&&
    (weatherChapter(item)<chapter||(item.n===9&&chapter===9&&f.seen.includes(stormFilm)))))
  // Only the newest of each kind is news. Older ones go unheard.
  const newest=(items:readonly RadioItem[])=>{
    const last=items.at(-1)
    stale.push(...items.filter(item=>item!==last&&!log.done(item.id)))
    return last&&!log.done(last.id)?last:undefined
  }
  const advert=newest(radioAds.filter(item=>placeLit(f,item.n)))
  stale.push(...radioGhosts.filter((item,i)=>!log.done(item.id)&&ghostChapter[i]<chapter))
  const ghost=newest(radioGhosts.filter((_,i)=>ghostChapter[i]===chapter&&ghostReady[i](f)))
  const driven=radioRaces.filter((_,i)=>f.events.includes(raceSteps[i]))
  stale.push(...driven.filter((item,i)=>!log.done(item.id)&&item.n<8&&raceChapter[item.n-1]+1<chapter))
  const race=newest(driven.filter(item=>item.n===8||raceChapter[item.n-1]+1>=chapter))
  const due=[weather[0],advert,ghost,race].filter((item):item is RadioItem=>!!item)
  return {due,stale}
}

export type RadioSlot={readonly kind:'item',readonly item:RadioItem}|{readonly kind:'dead'}
const said=(item:RadioItem):RadioSlot=>({kind:'item',item})
export interface BreakAsk {
  /** The first break of a drive or of Free Roam. */
  readonly opening:boolean
  /** Seconds since an ident was last heard, in this sitting. */
  readonly sinceIdent:number
  /** Seconds since the radio last spoke. */
  readonly sinceTalk:number
}
/** The parts of one break, in order, and the stale items to retire with it.
    Empty when the station is not on the air or has nothing to say. */
export function planBreak(f:RadioFacts,log:RadioLog,ask:BreakAsk):RadioSlot[] {
  if(onAir(f)!=='on')return []
  const {due,stale}=review(f,log)
  log.retire(stale)
  const slots:RadioSlot[]=[]
  if(ask.opening&&ask.sinceIdent>=identGap)slots.push(said(log.ident))
  const [first,second]=due
  if(first) {
    slots.push(said(first))
    // A new chapter's weather and its new advert go out together.
    if(first.kind==='weather'&&second?.kind==='ad')slots.push(said(second))
    return slots
  }
  // The hiss gives way to the guitar and the name: the warm thing after the ghost.
  if(deadAirDue(f,log))return [{kind:'dead'},said(log.ident)]
  if(!ask.opening||ask.sinceTalk>=quietAdvertGap) {
    const advert=rotation(f,log)
    if(advert)slots.push(said(advert))
  }
  return slots
}

/** A lit place's advert, the one heard least often, newest place first on a tie. */
export function rotation(f:RadioFacts,log:RadioLog) {
  let best:RadioItem|undefined
  for(const item of radioAds)
    if(placeLit(f,item.n)&&(!best||log.spins(item.id)<=log.spins(best.id)))best=item
  return best
}
