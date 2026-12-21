// Capital letters on a 4 by 6 grid, as a sign bender would draw them: data
// only, for the signs in the valley and for a title that nobody has lit.
export type Stroke = readonly (readonly [x:number,y:number])[]
export const tubeLetters:Record<string,readonly Stroke[]>={
  V:[[[0,6],[2,0],[4,6]]],
  O:[[[1,0],[3,0],[4,1.2],[4,4.8],[3,6],[1,6],[0,4.8],[0,1.2],[1,0]]],
  Ó:[[[1,0],[3,0],[4,1.2],[4,4.8],[3,6],[1,6],[0,4.8],[0,1.2],[1,0]],[[1.7,7],[2.7,8.1]]],
  N:[[[0,0],[0,6],[4,0],[4,6]]],
  A:[[[0,0],[2,6],[4,0]],[[.8,2.3],[3.2,2.3]]],
  L:[[[0,6],[0,0],[3.6,0]]],
  D:[[[0,0],[0,6],[2.4,6],[4,4.4],[4,1.6],[2.4,0],[0,0]]],
  E:[[[3.7,6],[0,6],[0,0],[3.7,0]],[[0,3.1],[3,3.1]]],
  T:[[[0,6],[4,6]],[[2,6],[2,0]]],
  I:[[[2,0],[2,6]]],
  G:[[[4,4.8],[3,6],[1,6],[0,4.8],[0,1.2],[1,0],[3,0],[4,1.2],[4,2.8],[2.4,2.8]]],
  H:[[[0,0],[0,6]],[[4,0],[4,6]],[[0,3.1],[4,3.1]]],
}
/** Grid units from one letter to the next; an I is a single tube. */
export const tubeAdvance=(letter:string)=>letter==='I'?2.7:letter===' '?3.4:5.35
