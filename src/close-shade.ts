// The sun's shadow map covers a road as a rule: half a hundred metres across.
// In a room everything it has to draw is a few metres wide. Whoever films a
// room says so here before the draw, and the next picture takes it.
let asked:number|undefined
/** Half the width in metres of what the shadow map shall cover in the next picture. */
export const shadeNext=(metres:number|undefined)=>{asked=metres}
export function takeShade() {
  const metres=asked
  asked=undefined
  return metres
}
