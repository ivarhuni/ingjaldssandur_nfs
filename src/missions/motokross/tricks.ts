import { tr } from '../../i18n'

export type TrickId = 'wave' | 'hat' | 'superman' | 'nac' | 'cod' | 'flip'
export interface Trick {
  id: TrickId
  /** 0 to 1. */
  worth: number
  /** Seconds in the air it needs. */
  needs: number
  into: number
  back: number
  name(): string
}
const make = (id: TrickId, worth: number, needs: number, into: number, back: number, en: string, is: string): Trick => ({ id, worth, needs, into, back, name: () => tr(en, is) })
export const tricks: Readonly<Record<TrickId, Trick>> = {
  wave: make('wave', .35, .35, .16, .18, 'Hello, Grandma!', 'Halló, amma!'),
  hat: make('hat', .45, .5, .2, .2, 'Hold on to your hat!', 'Haltu í hattinn!'),
  nac: make('nac', .65, .8, .24, .26, 'Nac-nac!', 'Nakk-nakk!'),
  cod: make('cod', .8, .85, .26, .28, 'The flying cod!', 'Fljúgandi þorskurinn!'),
  superman: make('superman', .9, .9, .28, .3, 'Super Grandpa!', 'Ofurafi!'),
  flip: make('flip', 1, 1.05, .1, .12, 'Backwards!', 'Aftur á bak!'),
}

/** One button and a direction: left, right, back, or none. None picks the biggest that fits, and never the same twice. */
export function trickFor(steer: number, brake: number, left: number, turn: number): Trick | undefined {
  const fits = (t: Trick) => left > t.needs * .92 + .12
  const wish = brake > .4 ? tricks.flip : steer < -.4 ? tricks.nac : steer > .4 ? tricks.cod : undefined
  if (wish && fits(wish)) return wish
  const list = left > 1.05 ? [tricks.superman, tricks.cod, tricks.hat] : left > .8 ? [tricks.hat, tricks.nac, tricks.wave] : [tricks.wave, tricks.hat]
  return list.map((_, i) => list[(i + turn) % list.length]).find(fits)
}
