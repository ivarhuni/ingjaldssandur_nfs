import { Cup, splitRivals } from './cup'
import { isDescent } from './descent'
import type { DriverId } from './driver-roster'
import { castGrid, castTurn, crewOf, onSofa, turnAfter } from './race-cast'
import type { Profile } from './profile'
import type { SkyLight } from './sky'
import { racingTracks } from './tracks'
import type { Car, Track } from './types'

/** What a start needs to know before anybody asks for it. */
export interface NextRace {
  track:Track, light:SkyLight
  /** In seat order, the drivers first. */
  cars:readonly Car[]
  /** Item boxes and prizes on the course. */
  competitive:boolean
  mine:string
  /** The ground it is driven on, when it is not the one of the profile (src/shore/next-grid.ts). */
  winter?:boolean
  /** The plate of the second driver on a split screen. */
  second?:string
  /** Who sits in which car. The plates of the others carry their names. */
  crew?:readonly DriverId[]
}
export interface Menu {
  screen:string, from:string, focus?:string
  track:Track, car:Car, plate:string, driver?:DriverId, p:Profile
  rounds:readonly Track[], cup?:Cup, pair?:{source:string, car:Car, card:{plate:string, id?:DriverId}}
  passMode:boolean
  /** Who drove the race whose results are on the screen. Leaving it gives the next cast its turn. */
  crew?:readonly DriverId[]
  /** The checkpoint of a cup, which its menu offers first. */
  saved(split:boolean):Cup|undefined
}

/** The course after this one: the button on the results page of a quick race starts it. */
export const nextCourse=(track:Track)=>racingTracks[(racingTracks.indexOf(track)+1)%racingTracks.length]
/** Which of its two buttons the page of a finished Cup is asked about. */
const harderCup=({screen,focus,cup}:Pick<Menu,'screen'|'focus'|'cup'>)=>screen==='finish' && !!cup?.complete &&
  (focus==='cup-harder' || (focus!=='cup-again' && cup.champion))

// The race this screen starts when its first button is pressed. A wrong guess
// costs nothing but the idle time: the start builds what it does not find.
// Once more is always ready: its valley and its cars are still on the screen.
export function nextRace({screen,from,focus,track,car,plate,driver,p,rounds,cup,pair,passMode,crew,saved}:Menu):NextRace {
  const second=pair?.card.plate, light=p.light, humans=onSofa(driver,pair ? pair.card.id ?? null : undefined)
  const field=(course:Track,cars:readonly Car[]) =>
    ({track:course,light,cars,competitive:true,mine:plate,second,crew:crewOf(cars,humans)})
  const round=(series:Cup,course:Track) => field(course,[series.player,...series.rivals])
  if(screen==='finish' && cup) {
    if(cup.coming) return round(cup,cup.coming)
    const again=(harderCup({screen,focus,cup}) ? cup.rematch(p.level) : undefined) ??
      new Cup(car,rounds,p.level,false,pair?.car,pair?.card.id,driver)
    return round(again,again.track)
  }
  const inCup=pair ? pair.source==='cup' : screen==='cup' || (screen==='garage' && from==='cup') || (screen==='home' && focus==='cup')
  if(inCup) {
    const series=saved(!!pair) ?? new Cup(car,rounds,p.level,false,pair?.car,pair?.card.id,driver)
    return round(series,series.track)
  }
  if(isDescent(track)) return {track,light:p.trialLight,cars:[car],competitive:false,mine:plate}
  if(passMode) return {track:track.laps===1 ? track : {...track,laps:1},light,cars:[car],competitive:false,mine:plate}
  if(pair) return field(track,[car,...splitRivals(car,pair.car,track,p.level,driver,pair.card.id)])
  const on=screen==='finish', course=on ? nextCourse(track) : track
  return field(course,[car,...castGrid({humans,rides:[car],tracks:[course.id],specialists:p.level==='pro' ? 1 : 0,
    turn:on && crew ? turnAfter(crew) : castTurn})])
}

const screens=new Set(['home','map','trial','garage','cup','split','players','driver','finish'])

/** Follows the menu and answers with the same object until the choice changes. */
export class NextRaces {
  private key:readonly unknown[]=[]
  private next?:NextRace
  private results=false
  private touched=0
  /** The screen that the race was guessed for. */
  private asked?:Pick<Menu,'screen'|'from'|'focus'>

  /** Whether this screen can spare a moment in every frame. */
  static idle(screen:string) { return screens.has(screen) }

  look(now:Menu) {
    const {screen}=now
    // These come between the choice and its start, and the title page before
    // any choice. Go on with the race that is half prepared. Whoever goes home
    // from a quick race does not want the next course.
    if(this.next && (screen==='driver' || screen==='players' || (screen==='home' && !this.results))) return this.next
    // Settings are opened from the title and go on with its race. Another level may bring other cars to it, but no other course.
    const menu=screen==='settings' && this.asked ? {...now,...this.asked} : now
    if(screen!=='settings') this.asked={screen,from:now.from,focus:now.focus}
    const {from,track,car,plate,driver,p,rounds,cup,pair,passMode,crew}=menu
    this.results=menu.screen==='finish' && !cup
    const key=[menu.screen,from,track,car,plate,p.light,p.trialLight,p.level,p.assist,passMode,cup,cup?.round,cup?.coming,
      pair?.source,pair?.car,pair?.card.plate,pair?.card.id,driver,castTurn.n,crew,harderCup(menu),...rounds]
    if(!this.next || key.length!==this.key.length || key.some((value,i)=>value!==this.key[i])) this.next=nextRace(menu)
    this.key=key
    return this.next
  }

  /** The renderer is the one part that cannot be made in slices. Wait until nobody is pressing anything. */
  watch(target:Window) {
    let under:Element|null|undefined
    for(const type of ['focusin','keydown','pointerdown','pointermove'])
      target.addEventListener(type,e=>{
        // On the land of the new menus a mouse that moves within one row asks for nothing new.
        const row=(e.target as Element).closest?.('[data-row]') ?? null, same=type==='pointermove' && row===under
        under=row
        if(!same || document.body.dataset.shore!=='open') this.touched=performance.now()
      },{capture:true,passive:true})
  }
  quiet(now=performance.now()) { return now-this.touched>700 }
}
