import type { Speaker } from './mission-host'

// What the mountain king says during the round-up. One line a scene: whoever cannot
// read sees it all happen, and between the lines it is quiet. He is never in the
// picture, so every word of his comes over the handset.
const line = (is: string, en: string, secs?: number): Speaker => ({ who: 'kristjan', is, en, radio: true, ...(secs ? { secs } : {}) })
export const shepherdWords = {
  // The recording that opens the visit already says this one (host-shepherd-1).
  'gongur-1': line('Jói og Aron Máni, finnið þið kindurnar og rekið þær heim?', 'Jói and Aron Máni, will you find the sheep and bring them home?', 4.1),
  'gongur-3': line('Þarna eru þær!', 'There they are!'),
  'gongur-4': line('Allar saman! Nú rekum við þær heim.', 'All together! Now we drive them home.'),
  'gongur-5': line('Sjáið þær stökkva!', 'Watch them jump!'),
  'gongur-7': line('Rútan! Stoppið fyrir framan hana!', 'The bus! Stop right in front of it!'),
  'gongur-9': line('Uss, bíðið rólegir. Forystusauðurinn fer fyrstur.', 'Shh, wait quietly. The leader goes first.'),
  'gongur-10': line('Nú! Allar á eftir!', 'Now! All of them after him!'),
  'gongur-11': line('Æ, æ. Hrúturinn er reiður!', 'Uh-oh. The ram is cross!'),
  'gongur-13': line('Réttin er opin! Allar inn!', 'The fold is open! In they go!'),
  'gongur-18': line('Allt féð er komið heim. Nú syngjum við!', 'Every sheep is home. Now we sing!', 4),
  // On the trail it ends on the question the next chapter answers.
  'gongur-kolla': line('Allar eru komnar heim. En hvar er Kolla?', 'Everybody is home. But where is Kolla?', 3.6),
  'gongur-19': line('Nei, sko! Með brækur á hausnum!', 'Well, look at that! Underpants on his head!'),
} as const satisfies Record<string, Speaker>
export type ShepherdLine = keyof typeof shepherdWords
