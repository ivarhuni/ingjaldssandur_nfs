// Gummi í Ástúni's recorded lines: the first is the welcome of the map, the
// others are said while the bread is made (bakery-words.ts).
export const bakeryLines = [
  {id:'host-bakery-1',speaker:'gummi',is:'Aron Máni, Jói! Komið inn í hlöðuna. Eigum við að baka bollur?',en:'Aron Máni, Jói! Come into the barn. Shall we bake some rolls?',est:5.17},
  {id:'host-bakery-pour-go',speaker:'gummi',is:'Hveiti, mjólk og egg. Hellið!',en:'Flour, milk and eggs. Pour!',est:2.1},
  {id:'host-bakery-knead-go',speaker:'gummi',is:'Hnoðið deigið! Kless, kless!',en:'Knead it! Squish, squish!',est:2.1},
  {id:'host-bakery-shape-go',speaker:'gummi',is:'Ég flet út. Veljið stimpil og skellið!',en:'I’ll roll it flat. Pick a stamp and slam!',est:2.8},
  {id:'host-bakery-rise-go',speaker:'gummi',is:'Uss, deigið sefur. Haldið inni.',en:'Shh, the dough’s asleep. Hold down.',est:2.5},
  {id:'host-bakery-ding',speaker:'gummi',is:'Ding! Bollurnar eru tilbúnar!',en:'Ding! The rolls are ready!',est:2.1},
  {id:'host-bakery-share-go',speaker:'gummi',is:'Hver er svangur? Ein bolla á mann!',en:'Who’s hungry? A roll for each of us!',est:2.5},
] as const

/** The recorded clip for a cue index; -1 (between lines) or an unknown index has none. */
export function bakeryVoiceId(index:number) {
  return index>=0?bakeryLines[index]?.id:undefined
}