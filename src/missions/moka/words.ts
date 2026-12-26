import { tr } from '../../i18n'
import type { Speaker } from '../../mission-kit'
import type { Sign } from './stage'

// Every word of the mission is Neon's (lanes/moka/words-neon.md, words-neon-2.md). The two heroes say nothing.
export const words: Readonly<Record<string, Speaker>> = {
  'mk-1': { who: 'arelia', is: 'Þær hafa haft nóg að éta í vetur.', en: 'They had plenty to eat this winter.' },
  'mk-2': { who: 'arelia', is: 'Jæja, gott að tylla sér aðeins.', en: 'Well, nice to take a quick seat.' },
  'mk-3': { who: 'arelia', is: 'Hér mætti nú alveg halda ball.', en: 'You could hold a dance in here.' },
  'mk-5': { who: 'una', is: 'Þeir lentu þó á hjólunum!', en: 'Well, they landed on their wheels!' },
  'mk-6': { who: 'gudni', is: 'Nú fer nefið á mér að grænka!', en: 'Now my nose is turning green!' },
  'mk-7': { who: 'arelia', is: 'Já, nú líkar þeim lífið.', en: 'Yes, they like life now.' },
  'mk-8': { who: 'arelia', is: 'Þær átu heyið í vetur. Nú fær túnið sitt.', en: 'They ate the hay this winter. Now the home field gets its due.' },
}
export const names = { whole: () => tr('Mucking out', 'Moka fjárhúsin') }
/** Two things somebody may do besides the work, each on a sign for a moment when its time has come. */
export const signs: Partial<Record<Sign, () => string>> = { dance: () => tr('Dance on the floor', 'Dansið á gólfinu'), toss: () => tr('Toss one over to the other', 'Hentu yfir í hinn') }
/** For whoever reads aloud under the medal. */
export const endLine = () => tr(words['mk-7'].en, words['mk-7'].is)
/** What there is to do now, one for each of the seven: for whoever reads on the pause page. */
export const tasks: readonly (() => string)[] = [
  () => tr('Shovel the floor', 'Mokið gólfið'),
  () => tr('Push with the loaders', 'Ýtið með liðléttingunum'),
  () => tr('Free the last lump', 'Losið seinasta klumpinn'),
  () => tr('Drive to the field', 'Keyrið á túnið'),
  () => tr('Tip into the spreader', 'Sturtið í dreifarann'),
  () => tr('Spread on the field', 'Berið á túnið'),
  () => names.whole(),
]
