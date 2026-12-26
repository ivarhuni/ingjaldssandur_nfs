import { Mover, type Motion } from './motion'

/** The title's own picture: the painted yard with its car (src/menu-world.ts). It lies over the picture of the game. */
export interface Painting {
  readonly el:HTMLElement
  /** Its wheels and lamps stand still while nobody can see them. */
  rest(on:boolean):void
  /** It is on this screen at all. */
  shown():boolean
}

/** Milliseconds: the grid comes in as slowly as a morning, and the way home is a little faster. */
const dawn = 900, home = 600

/**
 * Pixels, for all such pictures together: with the drawn land and the words the menu stays under 30 MB of the graphics
 * card's memory. A larger picture is kept smaller. It is seen for less than a second, and it fades.
 */
export const most = 1.8e6
const kepts = new Map<HTMLCanvasElement, number>()
/** It has faded away: its memory goes at once and not when somebody tidies up. */
export function forget(copy:HTMLCanvasElement|undefined) {
  if (!copy) return
  kepts.delete(copy)
  copy.remove()
  copy.width = copy.height = 0
}

/** A race goes on and the menu is shut: whatever kept picture still stands anywhere, or fades, is gone at once. */
export function bare() { for (const copy of [...kepts.keys()]) forget(copy) }

/** What the canvas shows now, as a picture of its own. left: this much of it is empty at the left, and there it goes on as in a mirror. */
export function kept(scene:HTMLElement, left:number):HTMLCanvasElement|undefined {
  const picture = scene.querySelector('canvas')
  if (!picture) return
  const copy = document.createElement('canvas'), at = left * picture.width / Math.max(1, innerWidth), strip = Math.min(at, picture.width - at)
  const room = Math.max(most / 3, [...kepts.values()].reduce((left, used) => left - used, most)), k = Math.min(1, Math.sqrt(room / (picture.width * picture.height)))
  copy.width = Math.floor(picture.width * k)
  copy.height = Math.floor(picture.height * k)
  kepts.set(copy, copy.width * copy.height)
  copy.className = 'sl-cover'
  const pen = copy.getContext('2d')
  if (pen) pen.imageSmoothingQuality = 'high'
  pen?.scale(copy.width / picture.width, copy.height / picture.height)
  pen?.drawImage(picture, 0, 0)
  if (pen && strip) {
    pen.translate(at, 0)
    pen.scale(-1, 1)
    pen.drawImage(picture, at, 0, strip, picture.height, 0, 0, strip, picture.height)
  }
  // Beside the scene and not in it: what is drawn there next stands in another place than this.
  copy.style.transform = scene.style.transform
  scene.after(copy)
  return copy
}

/**
 * The title's picture is the sea of a menu until the game has one of its own. The two change places in one even fade that
 * can turn in the middle, and there is always a whole picture under the one that fades: never the empty page.
 */
export class Yard {
  private readonly fade:Mover
  /** The last picture of the game, under the painting that comes up over it. */
  private last?:HTMLCanvasElement
  private resting = false

  constructor(motion:Motion, private readonly scene:HTMLElement, private readonly painting:Painting) { this.fade = new Mover(motion, painting.el) }

  /** The painting is out of sight, and the game's picture is all that is seen. */
  get covered() { return !this.fade.at('opacity') }
  /** On its way out, or out. */
  get leaving() { return !this.fade.goal('opacity') }

  /** The game's picture is about to be taken away. seen: somebody sees it. raced: it was the whole screen, and the painting was not there. */
  part(seen:boolean, raced:boolean, keep:() => HTMLCanvasElement|undefined) {
    if (!seen || this.last) return
    if (raced) this.fade.put({opacity:0})
    else if (this.fade.at('opacity') === 1) return
    this.last = keep()
    if (!this.last) this.fade.put({opacity:1})
  }

  /** open: the land is there. raced: with a race or a mission behind it. whole: the next grid stands and has been drawn. */
  frame(open:boolean, raced:boolean, whole:boolean) {
    const {fade} = this
    if (this.last && (raced || !this.painting.shown())) this.done()
    if (this.last) {
      this.last.style.transform = this.scene.style.transform
      if (fade.goal('opacity') !== 1) fade.to({opacity:1}, {ms:home, curve:'even', then:() => this.done()})
    } else if (open && raced) fade.put({opacity:0})
    else if (open && whole) { if (!this.leaving) fade.to({opacity:0}, {ms:dawn, curve:'even'}) }
    else if (!open || this.leaving) fade.put({opacity:1})
    const rest = open && !raced && this.covered
    if (rest !== this.resting) this.painting.rest(this.resting = rest)
  }
  private done() {
    forget(this.last)
    this.last = undefined
  }
}
