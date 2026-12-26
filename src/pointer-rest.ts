// The mouse pointer leaves the picture while one drives and nobody moves it.
// Which screens those are stands in style.css beside .pointer-rests: on a menu
// the pointer always stays.
const STILL = 2000

type Mouse = {screenX: number, screenY: number, pointerType?: string}
type Listens = {addEventListener(name: string, on: (e: Mouse) => void, options?: AddEventListenerOptions): void}
type Marked = {classList: {toggle(name: string, on: boolean): unknown}}
type Clock = {set(run: () => void, ms: number): unknown, clear(id: unknown): void}

const clock: Clock = {set: (run, ms) => setTimeout(run, ms), clear: id => clearTimeout(id as number)}

export function restPointer(page: Listens, body: Marked, time = clock) {
  let x = NaN, y = NaN, wait: unknown
  const rest = (on: boolean) => body.classList.toggle('pointer-rests', on)
  const wake = () => {
    rest(false)
    time.clear(wait)
    wait = time.set(() => rest(true), STILL)
  }
  page.addEventListener('pointermove', e => {
    // The browser sends a move of its own when the page changes under a pointer
    // that lies still. That one is no hand.
    if(e.screenX === x && e.screenY === y) return
    x = e.screenX
    y = e.screenY
    wake()
  }, {passive: true})
  page.addEventListener('pointerdown', wake, {passive: true})
  wake()
}
