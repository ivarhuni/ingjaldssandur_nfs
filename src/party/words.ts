import type { Line, Speaker } from '../mission-host'

// What the neighbours say who hold the blanket. They count, one word a throw,
// and one of them says something when the two have gone past it. Aron Máni and
// Jói Afi say nothing: they are in the air.

/** Whoever has a voice and holds the blanket: two of them count together. */
export const callers=['una','gummi','betty','halli'] as const
export type Caller=typeof callers[number]
export const counts:readonly Line[]=[{is:'Einn!',en:'One!'},{is:'Tveir!',en:'Two!'},{is:'Og ÞRÍR!',en:'And THREE!'}]
export const countId=(who:Caller,n:number)=>'party-'+['einn','tveir','thrir'][n]+'-'+who
export const misses={
  'party-miss-una':{who:'una',is:'Ja hérna! Þarna fóru þeir!',en:'Oh my! There they went!'},
  'party-miss-gummi':{who:'gummi',is:'Æ! Hvert fóru þeir?',en:'Oh! Where did they go?'},
  'party-miss-betty':{who:'betty',is:'Nei! Nú blotna þeir!',en:'No! Now they get wet!'},
  'party-miss-halli':{who:'halli',is:'Æ! Ég náði þeim næstum því!',en:'Oh! I almost caught them!'},
} as const satisfies Record<string,Speaker>
export type MissId=keyof typeof misses
/** One line when they stand there again, for a mission that has said nothing itself: whoever holds the blanket says it. */
export const ends={
  'party-end-una':{who:'una',is:'Viljið þið eina ferð enn?',en:'Do you want one more go?'},
  'party-end-gummi':{who:'gummi',is:'Þetta var nú meira flugið!',en:'Now that was a flight!'},
  'party-end-betty':{who:'betty',is:'Takk fyrir hjálpina í dag!',en:'Thanks for your help today!'},
  'party-end-halli':{who:'halli',is:'Vel gert hjá ykkur báðum!',en:'Well done, both of you!'},
} as const satisfies Record<string,Speaker>
/** What the kit's host has to know. The count stands on the screen in large letters, so it has no box. */
export const spoken:Readonly<Record<string,Speaker>>={...misses,...ends}
