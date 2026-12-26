import type { FieldContext } from './field'
import { GlassKey, GlassStrip, KeySign } from './glass'
import { tr } from './i18n'
import type { ShepherdPlay } from './shepherd-play'
import { atlasPicture } from './story-atlas'

// The strip of the round-up: the way home as five pictures, and what is to be done now.

const icon = (inside: string) => '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">' + inside + '</svg>'
const pictures = [
  // A bell on the hill, a fallen wall, the bus, the river, the fold.
  icon('<path d="M13 7a3 3 0 1 1 6 0M8 21a8 8 0 0 1 16 0l2 3H6ZM14 27q2 2 4 0"/>'),
  icon('<path d="M3 25h26M5 25v-6h7v6M12 25V15h8v10M20 25v-5h7v5M8 12q8-9 15-1M23 11l1-4M23 11l-4-1"/>'),
  icon('<path d="M4 9q0-3 3-3h18q3 0 3 3v13H4ZM4 15h24M12 6v9M20 6v9"/><circle cx="10" cy="24" r="2.6"/><circle cx="22" cy="24" r="2.6"/>'),
  icon('<path d="M2 20q4-4 7 0t7 0 7 0 7 0M2 26q4-4 7 0t7 0 7 0 7 0M9 13q0-6 7-6t7 5l4-1"/>'),
  icon('<path d="M5 28V8M27 28V8M5 12l13 6M5 18l13 6M5 24l13-6M18 16v9"/>'),
]
export const tasks = [
  () => tr('Find the sheep', 'Finndu kindurnar'), () => tr('Drive them home', 'Rektu þær heim'), () => tr('Stop the bus', 'Stöðvaðu rútuna'),
  () => tr('Over Áin', 'Yfir Ána'), () => tr('To the fold', 'Heim í réttina'),
]

const dog = icon('<path d="M6 10 4 4l6 4h7l6-4-1 7 4 3-3 4h-6l-2 8H9L7 16ZM19 13h.1"/>')

export function shepherdPanel(ctx: FieldContext, play: ShepherdPlay) {
  const root = document.createElement('div')
  root.className = 'shepherd-hud'
  const strip = new GlassStrip(root, { picture: atlasPicture('shepherd'), title: tasks[0](), marks: pictures })
  // The second seat is the dog: its key stands there until it runs, and comes back when nobody has led it for a while.
  const key = new GlassKey(root), sign = new KeySign()
  ctx.hud.appendChild(root)
  function update(dt = 0) {
    const { phase, part, film, dog: { mood: does } } = play
    if (phase === 'done') return
    // Nothing hangs over a film, not for a moment.
    const on = !film && phase === 'drive', led = does === 'led'
    const mood = on ? 'drive' : 'film'
    if (root.dataset.mood !== mood) root.dataset.mood = mood
    strip.show(on)
    strip.title(tasks[part - 1]())
    strip.steps(phase === 'outro' ? pictures.length : part - 1)
    key.show(sign.frame(dt, on && play.pair, led, led) ? ctx.hint?.('throttle', 'helper') ?? '↑' : undefined, { hand: sign.late, over: dog }, 'helper')
  }
  return { root, update, dispose: () => root.remove() }
}
