// The Spring Blossom Cup as a photograph in three metals, and turning in gold
// on a clear ground (scripts/menu-renders.mjs cup).
export type Metal='gold'|'silver'|'bronze'
const shots:Record<Metal,string>={
  gold:new URL('./art/cup/gold.webp',import.meta.url).href,
  silver:new URL('./art/cup/silver.webp',import.meta.url).href,
  bronze:new URL('./art/cup/bronze.webp',import.meta.url).href,
}
export const trophyShot=(metal:Metal)=>shots[metal]
/** The film of the gold one turning (src/course-films.ts). */
export const trophyTurn={films:['trophy-gold'],still:shots.gold,tone:''} as const
/** The metal of a place on the podium. */
export const placeMetal=(place:number):Metal|undefined=>place===1?'gold':place===2?'silver':place===3?'bronze':undefined
