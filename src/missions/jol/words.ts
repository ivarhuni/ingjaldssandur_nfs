import type { Speaker } from '../../mission-kit'

// Seven cues and not one more: no other word is said tonight. The recordings carry the same names (lanes/jol/words.md).
export const words: Readonly<Record<string, Speaker>> = {
  'jol-1a': { who: 'gudni', is: 'Eruð þið komnir yfir Sandsheiði?', en: 'Are you over Sandsheiði yet?', radio: true, secs: 2.6 },
  'jol-1b': { who: 'gudni', is: 'Keyrið bara beint í gegnum skaflana.', en: 'Just drive straight through the drifts.', radio: true, secs: 3 },
  'jol-2a': { who: 'una', is: 'Þarna eruð þið!', en: 'There you are!', radio: true, secs: 1.6 },
  'jol-2b': { who: 'una', is: 'Ég kveikti á ljósinu í glugganum.', en: 'I lit the light in the window.', radio: true, secs: 2.8 },
  'jol-3a': { who: 'betty', is: 'Lítið upp, strákar.', en: 'Look up, boys.', radio: true, secs: 1.6 },
  'jol-3b': { who: 'betty', is: 'Himinninn er líka kominn í jólafötin.', en: 'The sky has put on its Christmas clothes too.', radio: true, secs: 3 },
  'jol-4a': { who: 'arelia', is: 'Gleðileg jól, Aron Máni minn.', en: 'Merry Christmas, my Aron Máni.', secs: 3 },
  'jol-4b': { who: 'arelia', is: 'Komið inn með tréð.', en: 'Come in with the tree.', secs: 2.2 },
}
