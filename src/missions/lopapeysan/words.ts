import type { Speaker } from '../../mission-kit'

// The three lines of the sweater. The recordings carry the same names (lanes/wool/words.md).
export const words: Readonly<Record<string, Speaker>> = {
  'lp-start': { who: 'arelia', is: 'Við rýjum kindina og prjónum peysu.', en: 'We shear the ewe and knit a sweater.' },
  'lp-yoke': { who: 'arelia', is: 'Hvaða munstur viltu?', en: 'Which pattern would you like?' },
  'lp-end': { who: 'arelia', is: 'Hlý og góð. Hún er þín.', en: 'Warm and good. It is yours.' },
}
