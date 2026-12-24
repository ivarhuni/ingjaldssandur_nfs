import type { Speaker } from './mission-host'

// The eight lines that are said while the bread is made: one for the film and
// one for every part, and one when the breads come out. Six of them have a
// recording (host-bakery-…); the other two stand as words until somebody has
// said them. The table is in the lane's words.md.
const gummi=(is:string,en:string):Speaker=>({who:'gummi',is,en})
export const breadWords={
  'bread-open':gummi('Aron Máni, Jói! Nú bökum við brauð!','Aron Máni, Jói! Let’s bake some bread!'),
  'host-bakery-pour-go':gummi('Hveiti, mjólk og egg. Hellið!','Flour, milk and eggs. Pour!'),
  'host-bakery-knead-go':gummi('Hnoðið deigið! Kless, kless!','Knead it! Squish, squish!'),
  'host-bakery-rise-go':gummi('Uss, deigið sefur. Haldið inni.','Shh, the dough’s asleep. Hold down.'),
  'host-bakery-shape-go':gummi('Ég flet út. Veljið stimpil og skellið!','I’ll roll it flat. Pick a stamp and slam!'),
  'bread-blow':gummi('Blásið í eldinn!','Blow on the fire!'),
  'host-bakery-ding':gummi('Ding! Bollurnar eru tilbúnar!','Ding! The rolls are ready!'),
  'host-bakery-share-go':gummi('Hver er svangur? Ein bolla á mann!','Who’s hungry? A roll for each of us!'),
} as const satisfies Record<string,Speaker>
export type BreadWord=keyof typeof breadWords
