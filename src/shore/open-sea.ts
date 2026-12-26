import { make, say } from './row-view'
import { Mover, type Motion } from './motion'
import type { View } from './view'
import type { SplitFrame } from '../split-layout'
import type { PerspectiveCamera } from 'three'
import type { Sea } from './page'
import { bare, forget, kept } from './yard'
import { SeaLens, aimOf, type Aim, type Detail, type Subject } from './sea-lens'

/** What the menu asks of the picture of the game (src/stage.ts). */
export interface Picture {
  readonly stale:boolean
  /** Two people with a picture each. */
  readonly paired:SplitFrame & {spots?:{x:number, y:number}[]} | undefined
  setInset(left:number):void
  repaint(again:boolean, dt:number):void
  /** The first driver's car, where it stands. */
  readonly subject?:Subject
  /** The race that is in the scene. */
  readonly standing?:unknown
  readonly eye:PerspectiveCamera
  /** One picture of the race through a lens of the menu's own. */
  look(aim:Aim):void
}

/** Units. The middle of the open water is this far to the right of the middle of the screen, and the pictures of two people begin here. */
const aside = 380, beside = 626, above = 500
/** Milliseconds: with the tide; home again while the race still waits; the time a camera takes; and two pictures that are cut in another way. */
const come = 520, turn = 700, melt = 260
export const go = 200

/**
 * The race that stands still is the sea of the menu. One picture is moved aside as it is, so that the car stands in the
 * open water: nothing is drawn again for it. Two pictures are cut anew beside the land, each with its whole car.
 */
export class OpenSea {
  private readonly way:Mover
  private readonly marks:Mover
  private readonly names = [make('b', 'sl-who'), make('b', 'sl-who')] as const
  private readonly seam = make('i', 'sl-seam')
  private readonly dusk = [make('i', 'sl-dusk'), make('i', 'sl-dusk')] as const
  private readonly pose = {style:{transform:'', opacity:''}}
  private open = false
  private turning = 0
  private detail?:Detail
  /** The lens was on its way, or away, in the picture before. */
  private flying = false
  private away = false
  /** What the lens was sent to when the last picture was drawn. */
  private drawn?:Detail
  private readonly lens:SeaLens
  private moved = ''
  /** Pixels that the sea has been cleared by, and whether two pictures were cut there. */
  private by = 0
  private two = false
  /** The picture that was seen before the two were cut in another way. */
  private old?:HTMLCanvasElement
  private picture?:Picture
  private until = -Infinity

  constructor(private readonly motion:Motion, private readonly view:View, private readonly scene:HTMLElement) {
    const marks = make('div', 'sl-sea')
    marks.setAttribute('aria-hidden', 'true')
    this.names.forEach((name, i) => say(name, 'P' + (i + 1)))
    marks.append(...this.dusk, this.seam, ...this.names)
    view.el.prepend(marks)
    this.lens = new SeaLens(motion)
    this.way = new Mover(motion, this.pose)
    this.marks = new Mover(motion, marks, {opacity:0})
  }

  /** Another camera was chosen: the lens goes there while the race stands still. */
  turn(now:number) { this.turning = now + turn }
  /** Two people are about to have their pictures cut in another way, or seen from elsewhere: what they see now melts into it. */
  change() {
    const {picture} = this
    if (!this.open || !this.two || !picture || this.motion.still) return
    forget(this.old)
    this.old = kept(this.scene, this.again(picture, this.motion.now))
    this.marks.put({opacity:0})
    this.marks.to({opacity:1}, {ms:melt - 60, wait:60, curve:'even'})
  }
  /** The menu is shut and the race about to go on: it waits until its picture is whole and in its place, and never longer than this. */
  homing(now:number) { return !this.view.isOpen && now < this.until }
  /** The row in hand is about this. */
  show(sea:Sea|undefined) { this.detail = sea?.show === 'graphics' && sea.part !== 'all' ? sea.part : undefined }

  /** The same picture once more. Says how many pixels of it are empty at the left. */
  again(picture:Picture, now:number) {
    if (this.lens.out) picture.look(this.lens.at(now).aim); else picture.repaint(true, 0)
    return this.two ? this.by : 0
  }

  /** underway: there is a race behind the menu, and not only a picture that was drawn once. */
  frame(picture:Picture|undefined, underway:boolean, now:number, dt:number) {
    const {view} = this, open = view.isOpen && underway
    this.picture = picture
    // First of all, before anything here can turn back: over a race that goes on lies no picture of what was.
    if (!view.isOpen) {
      forget(this.old)
      this.old = undefined
      if (underway) bare()
    }
    if (!picture) return
    // A picture that took long may have carried it all the way home at once: then this is the last one that has something to do.
    if (!open && !this.open && !this.way.at('x') && !this.by) return
    const {lens} = this, subject = open ? picture.subject : undefined
    if (subject) {
      lens.go(this.detail, subject, () => picture.paired ? undefined : aimOf(picture.eye, subject), now)
    } else lens.forget()
    const {u, tall} = view, pair = lens.out ? undefined : picture.paired
    if (open !== this.open) {
      this.open = open
      if (!open && view.raced && !this.motion.still) this.until = now + go
      this.marks.to({opacity:open ? 1 : 0}, {ms:open ? 260 : 80, curve:'even'})
    }
    // One goal and one number: how far the sea has been cleared. The land must always cover what is left empty.
    const goal = !open ? 0 : tall ? above * u : pair ? beside * u : aside * u
    if (this.way.goal('x') !== goal) this.way.to({x:goal}, {ms:open ? come : go})
    if (!open && now >= this.until && this.way.moving) this.way.put({x:0})
    // One picture glides aside. Two begin where the land ends, in every single picture: so both cars are whole all the time.
    const two = !!pair && !tall, by = Math.floor(Math.min(two ? beside * u : this.way.at('x'), view.clear) * 2) / 2
    Object.assign(this, {by, two})
    picture.setInset(two ? by : 0)
    const moved = two || !by ? '' : tall ? 'translate3d(0,' + -by + 'px,0)' : 'translate3d(' + by + 'px,0,0)'
    if (moved !== this.moved) this.scene.style.transform = this.moved = moved
    if (!open) return
    if (lens.out) {
      const {aim, there} = lens.at(now)
      // From inside the car there is no way to fly: it is there at once, and still has to be drawn once.
      if (!there || picture.stale || this.flying || lens.detail !== this.drawn) picture.look(aim)
      this.drawn = lens.detail
      this.flying = !there
      if (there && !lens.detail) { lens.forget();picture.repaint(true, 0) }
    } else if (this.away) picture.repaint(true, 0)
    else if (now < this.turning) picture.repaint(true, dt)
    else if (picture.stale) picture.repaint(false, 0)
    this.away = lens.out
    if (!lens.out) this.drawn = undefined
    this.name(two && pair ? picture.paired : undefined, by)
    if (this.old) {
      const {old} = this
      this.old = undefined
      // It has to have been there once, or there is nothing to fade from.
      void old.offsetWidth
      old.classList.add('sl-gone')
      setTimeout(() => forget(old), melt + 40)
    }
  }

  /** Who drives in which picture, and the line between them. */
  private name(pair:Picture['paired'], left:number) {
    const {u} = this.view, w = innerWidth, h = innerHeight, middle = left + (w - left) / 2, cover = 156 * u, low = h - 20 * u, {names, seam, dusk} = this
    dusk.forEach((el, i) => { el.hidden = !pair || pair.choice === 'dynamic' && !pair.w || !this.view.waits.includes(i) })
    const put = (el:HTMLElement, x:number, y:number, more = '') => {
      const at = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)' + more
      if (el.style.transform !== at) el.style.transform = at
    }
    const shared = pair?.choice === 'dynamic' && !pair.w
    seam.hidden = !pair || shared
    names.forEach((name, i) => {
      name.hidden = !pair || shared && !pair.spots
      const colour = this.view.colours[i]
      if (name.style.color !== colour) name.style.color = colour
    })
    if (!pair) return
    if (pair.spots) pair.spots.forEach(({x, y}, i) => put(names[i], x / 100 * w - 24 * u, Math.min(low, y / 100 * h + 90 * u)))
    else if (pair.choice === 'stack') {
      put(names[0], left + cover, h / 2 - 16 * u)
      put(names[1], left + cover, low)
      put(seam, middle, h / 2, ' rotate(90deg)')
      for (const el of dusk) put(el, middle, h / 2, ' rotate(90deg)')
    } else {
      put(names[0], left + cover, low)
      put(names[1], middle + 22 * u + Math.max(0, Math.tan(pair.angle * Math.PI / 180) * h / 2), low)
      put(seam, middle, h / 2, ' rotate(' + -pair.angle + 'deg)')
      for (const el of dusk) put(el, middle, h / 2, ' rotate(' + -pair.angle + 'deg)')
    }
  }
}
