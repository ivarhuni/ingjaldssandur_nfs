import { Cup, splitRivals } from './cup'
import { isDescent } from './descent'
import { castGrid } from './race'
import type { Profile } from './profile'
import type { SkyLight } from './sky'
import type { Car, Track } from './types'

/** What a start needs to know before anybody asks for it. */
export interface NextRace {
  track:Track, light:SkyLight
  /** In seat order, the drivers first. */
  cars:readonly Car[]
  /** Item boxes and prizes on the course. */
  competitive:boolean
  mine:string
  /** The plate of the second driver on a split screen. */
  second?:string
}
export interface Menu {
  screen:string, from:string, focus?:string
  track:Track, car:Car, plate:string, p:Profile
  rounds:readonly Track[], cup?:Cup, pair?:{source:string, car:Car, card:{plate:string}}
  passMode:boolean
  /** The checkpoint of a cup, which its menu offers first. */
  saved(split:boolean):Cup|undefined
}

// The race this screen starts when its first button is pressed. A wrong guess
// costs nothing but the idle time: the start builds what it does not find.
export function nextRace({screen,from,focus,track,car,plate,p,rounds,cup,pair,passMode,saved}:Menu):NextRace {
  const second=pair?.card.plate, light=p.light
  const round=(series:Cup,course:Track) =>
    ({track:course,light,cars:[series.player,...series.rivals],competitive:true,mine:plate,second})
  if(screen==='finish' && cup) return round(cup,cup.coming ?? cup.route[0])
  const inCup=pair ? pair.source==='cup' : screen==='cup' || (screen==='garage' && from==='cup') || (screen==='home' && focus==='cup')
  if(inCup) {
    const series=saved(!!pair) ?? new Cup(car,rounds,p.level,false,pair?.car)
    return round(series,series.track)
  }
  if(isDescent(track)) return {track,light:p.trialLight,cars:[car],competitive:false,mine:plate}
  if(passMode) return {track:track.laps===1 ? track : {...track,laps:1},light,cars:[car],competitive:false,mine:plate}
  const rivals=pair ? splitRivals(car,pair.car,track) : castGrid(car,track,p.assist && p.level==='rookie')
  return {track,light,cars:[car,...rivals],competitive:true,mine:plate,second}
}

const screens=new Set(['home','map','trial','garage','cup','split','players','driver','finish'])

/** Follows the menu and answers with the same object until the choice changes. */
export class NextRaces {
  private key:readonly unknown[]=[]
  private next?:NextRace
  private touched=0

  /** Whether this screen can spare a moment in every frame. */
  static idle(screen:string) { return screens.has(screen) }

  look(menu:Menu) {
    const {screen,from,track,car,plate,p,rounds,cup,pair,passMode}=menu
    // These come between the choice and its start, and the title page before
    // any choice. Go on with the race that is half prepared.
    // The player count also has a per-map open terrain switch. Its two
    // versions share the course, but need different roadside furniture.
    const changedSides=screen==='players' && this.next?.track.openSides!==track.openSides
    if(this.next && !changedSides && (screen==='driver' || screen==='players' || screen==='home')) return this.next
    const key=[screen,from,track,car,plate,p.light,p.trialLight,p.level,p.assist,passMode,cup,cup?.round,cup?.coming,
      pair?.source,pair?.car,pair?.card.plate,...rounds]
    if(!this.next || key.length!==this.key.length || key.some((value,i)=>value!==this.key[i])) this.next=nextRace(menu)
    this.key=key
    return this.next
  }

  /** The renderer is the one part that cannot be made in slices. Wait until nobody is pressing anything. */
  watch(target:Window) {
    for(const type of ['focusin','keydown','pointerdown','pointermove'])
      target.addEventListener(type,()=>{this.touched=performance.now()},{capture:true,passive:true})
  }
  quiet(now=performance.now()) { return now-this.touched>700 }
}
