import { tr } from './i18n'
import type { Speaker } from './mission-host'
import type { StorySpeaker } from './story-book'

// The two spoken lines of Vegavinna, both by Gummi í Ástúni: one after the first
// look at the slide, one when the road is open. The frame kit says them.
export type Cue = { id: string, speaker: StorySpeaker, max: number, is: string, en: string, readonly text: string }
const cue = (id: string, speaker: StorySpeaker, max: number, is: string, en: string): Cue => ({ id, speaker, max, is, en, get text() { return tr(en, is) } })
export const roadworksCues: readonly Cue[] = [
  cue('host-roadworks-1', 'gummi', 4.5,
    'Aron Máni og Jói! Regnið skolaði burt mölinni á leiðinni að Brekku.',
    'Aron Máni and Jói! The rain washed away the gravel on the way to Brekka.'),
  cue('roadworks-open', 'gummi', 2,
    'Vegurinn er opinn!',
    'The road is open!'),
]
/** The same lines for the host of the frame kit. */
export const roadworksWords: Readonly<Record<string, Speaker>> = Object.fromEntries(roadworksCues.map(({ id, speaker, is, en }) => [id, { who: speaker, is, en }]))
