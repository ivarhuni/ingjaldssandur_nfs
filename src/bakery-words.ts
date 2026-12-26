import type { Speaker } from './mission-host'

// The lines that are said while the lummur are made: one for the film and one
// for every new thing the hands do.
const gummi=(is:string,en:string):Speaker=>({who:'gummi',is,en})
export const lummurWords={
  'lummur-open':gummi('Adda Langamma er svöng. Bökum lummur handa henni!','Adda Langamma is hungry. Let us fry lummur for her!'),
  'lummur-pour':gummi('Mjólk og egg út í grautinn!','Milk and eggs into the porridge!'),
  'lummur-butter':gummi('Smjör á pönnuna!','Butter in the pan!'),
  'lummur-turn':gummi('Nú koma bólur. Nú má snúa!','Here come bubbles. Now they can be turned!'),
  'lummur-toss':gummi('Allar í einu, hátt upp!','All at once, way up high!'),
  'lummur-top':gummi('Sykur, sulta eða ber?','Sugar, jam or berries?'),
  'lummur-give':gummi('Heitar lummur handa þér, Adda Langamma!','Warm lummur for you, Adda Langamma!'),
} as const satisfies Record<string,Speaker>
export type LummurWord=keyof typeof lummurWords
