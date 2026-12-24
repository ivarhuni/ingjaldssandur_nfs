import type { Speaker } from './mission-host'

// The lines that are said while the bread is made: one for the film and one for
// every part, and one when the breads come out.
const gummi=(is:string,en:string):Speaker=>({who:'gummi',is,en})
export const breadWords={
  'bread-open':gummi('Allir eru svangir eftir keppnina. Bökum bollur fyrir hléið!','Everybody is hungry after the race. Let us bake buns for the break!'),
  'host-bakery-pour-go':gummi('Hveiti, mjólk og egg. Hellið!','Flour, milk and eggs. Pour!'),
  'host-bakery-knead-go':gummi('Hnoðið deigið! Kless, kless!','Knead it! Squish, squish!'),
  'host-bakery-rise-go':gummi('Uss, deigið sefur. Haldið inni.','Shh, the dough’s asleep. Hold down.'),
  'bread-mould':gummi('Veljið mót og skellið!','Pick a mould and slam!'),
  'bread-blow':gummi('Blásið í eldinn!','Blow on the fire!'),
  'host-bakery-ding':gummi('Ding! Bollurnar eru tilbúnar!','Ding! The rolls are ready!'),
  'bread-give':gummi('Heitt brauð handa þér, Adda Langamma!','Warm bread for you, Adda Langamma!'),
} as const satisfies Record<string,Speaker>
export type BreadWord=keyof typeof breadWords
