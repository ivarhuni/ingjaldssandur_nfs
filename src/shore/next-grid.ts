import type { NextRace } from '../next-race'
import type { Profile } from '../profile'
import type { Race } from '../race'
import { graphics } from '../graphics'
import type { Tune } from '../types'
import type { Sea } from './page'
import type { Picture } from './open-sea'
import { forget, kept } from './yard'

export interface Ground extends Picture {
  start(race:Race, tune:Tune, reference:undefined, light:NextRace['light'], parallel:boolean, winter:boolean):unknown
  startSplit(first:Race, second:Race, tune:Tune, secondTune:Tune, secondPlate:string, light:NextRace['light'], parallel:boolean, winter:boolean):unknown
  stop():void
}
export interface GridHost {
  p:Profile
  /** The race that would start now, on its grid. two: the car in the next place has a player of its own. */
  race(next:NextRace, two:boolean):{race:Race, tune:Tune, second?:{race:Race, tune:Tune, plate:string}}
  /** Nobody has touched anything for a moment. */
  quiet():boolean
  winterTitle():boolean
}

/** How much further ahead than their own places the opponents wait, in metres. */
const ahead:Readonly<Record<Profile['level'], number>> = {rookie:26, club:10, pro:0}

/**
 * Behind Settings, while nobody races, stands the grid of the race that would start next. So the camera, the opponents,
 * the season and the picture are seen where they are used. It is built when the menu is at rest. The painted yard is the sea until
 * a row is in hand that has something to show there, and the grid is whole; afterwards the last picture of the old grid stands in for the new one.
 */
export class NextGrid {
  private race?:Race
  /** Where the opponents stand. The players keep their own places. */
  private places:(number|undefined)[] = []
  private key = ''
  /** The one that could not be built. It is not tried again until something else is asked for, or the menu is opened anew. */
  private failed = ''
  private turn = 0
  private building = false
  private gap = 0
  private snow?:boolean
  /** Another season was asked for, and the grid that has it is not begun yet. */
  private late = false
  /** A row has asked for it since the menu was opened. */
  private wanted = false
  /** The picture is shared by two, since the row about it was looked at. */
  private two = false
  private cover?:HTMLCanvasElement
  private ground?:Ground

  constructor(private readonly scene:HTMLElement, private readonly host:GridHost) {}

  /** It stands, or is on its way. */
  get up() { return !!this.race }
  /** It has stood, and is seen until the menu shuts. */
  seen = false
  /** It is whole, it is the one that was asked for, and a row has something to show on it. */
  get called() { return this.seen && this.wanted && !this.building && !this.late }
  show(sea:Sea|undefined) {
    // Whose row says nothing about the picture leaves it as it is, and the season is seen when it is changed.
    if (!sea || sea.show === 'volume' || sea.show === 'motion' || sea.show === 'season') return
    this.two = sea.show === 'split'
    this.wanted ||= sea.show === 'split' || sea.show === 'opponents' || sea.show === 'camera' || sea.show === 'graphics'
  }
  /** Another season for the title was chosen, and it is looked at here. */
  season() {
    const snow = this.host.winterTitle()
    this.late ||= snow !== this.snow
    this.snow = snow
    this.wanted = true
  }
  /** The next race as this menu shows it. */
  plan(next:NextRace):NextRace { return this.snow === undefined ? next : {...next, winter:this.snow} }

  /** Everything the next race needs is at hand. again: draws the picture that is seen now once more, so that it can be kept, and says how much of it is empty at the left. */
  raise(ground:Ground, next:NextRace, again:() => number) {
    const {p} = this.host, {model, shader, particles} = graphics(p), winter = next.winter ?? p.winter
    if (next.cars.length < 2) return
    const {two} = this, key = [two, next.track.id, next.light, winter, model, shader, particles, next.mine, ...next.cars.map(c => c.id)].join()
    if (key === this.key) this.late = false
    if (key === this.key || key === this.failed || this.building || !this.host.quiet()) return
    // While the painted yard lies over it nobody sees one grid go and another come.
    if (this.race && this.wanted) this.keep(again)
    this.late = false
    const turn = ++this.turn, {race, tune, second} = this.host.race(next, two)
    // Whoever has a player of its own stands in its own place.
    Object.assign(this, {key, race, ground, building:true, places:race.racers.map(r => r === race.player || r === second?.race.player ? undefined : r.distance), gap:ahead[p.level]})
    this.place()
    void (async () => {
      try {
        if (second) await ground.startSplit(race, second.race, tune, second.tune, second.plate, next.light, true, winter)
        else await ground.start(race, tune, undefined, next.light, true, winter)
      }
      catch (error) {
        console.warn('The painted yard stays: the next grid could not be built', error)
        // Nobody else has begun anything here since, so whatever stands half built is this one's.
        if (turn === this.turn) { this.drop(true);this.failed = key }
        return
      }
      if (turn !== this.turn) return
      this.building = false
      this.seen = true
      this.uncover()
    })()
  }

  /** The opponents come closer or fall back when their level changes. True while they move. */
  frame(dt:number) {
    if (!this.race || this.building) return false
    const to = ahead[this.host.p.level], left = to - this.gap
    if (!left) return false
    this.gap = Math.abs(left) < .02 ? to : this.gap + left * (1 - Math.exp(-dt * 9))
    this.place()
    return true
  }
  private place() {
    this.race!.racers.forEach((r, i) => {
      const own = this.places[i]
      if (own !== undefined) r.distance = own + this.gap
    })
  }

  /** The menu is shut, or a real race is about to stand here. What was wanted is forgotten too, also when nothing was built yet. */
  drop(half = false) {
    this.snow = undefined
    this.two = this.wanted = this.late = false
    this.failed = ''
    if (!this.race) return
    const {ground} = this, mine = half || ground?.standing === this.race
    this.turn++
    this.race = undefined
    this.building = this.seen = false
    this.key = ''
    this.uncover()
    if (mine) ground!.stop()
  }

  /** The picture that is seen stays until the new one is whole. The tide may still go out: what is empty now is seen then. */
  private keep(again:() => number) { this.cover ??= kept(this.scene, again()) }
  /** The old picture that lies over a grid on its way, for whoever leaves now: what is under it is not whole. */
  give() {
    const {cover} = this
    this.cover = undefined
    return cover
  }
  private uncover() {
    const {cover} = this
    this.cover = undefined
    if (!cover) return
    cover.classList.add('sl-gone')
    setTimeout(() => forget(cover), 300)
  }
}
