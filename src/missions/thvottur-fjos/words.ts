import type { Speaker } from '../../mission-kit'

// Every line of bath day. The recordings carry the same names (lanes/coat/words.md).
export const words: Readonly<Record<string, Speaker>> = {
  'vf-1': { who: 'gudni', is: 'Í dag er baðdagur á Sæbóli!', en: 'Today is bath day at Sæból!' },
  'vf-massey': { who: 'gudni', is: 'Rauði traktorinn fyrst! Sjáið bara drulluna!', en: 'The red tractor first! Just look at that mud!' },
  'vf-trailer': { who: 'gudni', is: 'Er þetta kerra eða moldarhaugur?', en: 'Is that a trailer or a heap of mud?' },
  'vf-ram': { who: 'gudni', is: 'Hrúturinn! Þarna var hann!', en: 'The ram! So that is where he was!' },
  'vf-calf': { who: 'gudni', is: 'Kálfunum þykir svo gott í heitri sturtu.', en: 'The calves just love a warm shower.' },
  'vf-shake': { who: 'gudni', is: 'Passið ykkur! Nú hristir hann sig!', en: 'Look out! Here comes a shake!' },
  'vf-joi': { who: 'gudni', is: 'Nú er röðin komin að þér, Jói!', en: 'Now it is your turn, Jói!' },
}
