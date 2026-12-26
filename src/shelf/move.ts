import type { Nav } from '../input'

/** What stands on the screen, by the names its buttons carry. */
export interface ShelfMap {
  /** The cards, row by row as they are seen. */
  readonly rows:readonly (readonly string[])[]
  /** The buttons of the top bar from the left, and the one that is over the cards. */
  readonly mast:readonly string[]
  readonly flip:string
  /** The lever, duel or cup in the panel, while there is one. */
  readonly step?:string
}
/** The card that was in focus last, and the column he set out from on his way up or down. */
export interface ShelfMemory {card:string,column?:number}
export type ShelfMove={to:string,column?:number,edge?:-1|1}

/** Left and right go through every card as one line. Up and down keep the column. Up from the first shelf is the top bar, down from the last the step that waits. */
export function shelfMove({rows,mast,flip,step}:ShelfMap,{card,column}:ShelfMemory,from:string,a:Nav):ShelfMove {
  const row=rows.findIndex(r=>r.includes(from))
  if(row<0) {
    const at=mast.indexOf(from)
    if(at<0)return {to:a==='up'||from!==step?card:from,column}
    if(a==='down')return {to:card,column}
    return {to:a==='left'?mast[Math.max(0,at-1)]:a==='right'?mast[Math.min(mast.length-1,at+1)]:from,column}
  }
  const here=rows[row].indexOf(from)
  if(a==='left'||a==='right') {
    const line=rows.flat(), i=line.indexOf(from)+(a==='left'?-1:1)
    return line[i]?{to:line[i]}:{to:from,edge:a==='left'?-1:1}
  }
  const want=column??here
  if(a==='up')return row?{to:rows[row-1][Math.min(want,rows[row-1].length-1)],column:want}:{to:flip,column:want}
  if(a==='down')return row<rows.length-1?{to:rows[row+1][Math.min(want,rows[row+1].length-1)],column:want}:{to:step??from,column:want}
  return {to:from,column}
}
/** Upright, a shelf lies in rows of three. */
export const portraitColumns=3
export const seenRows=(rows:readonly (readonly string[])[],across?:number)=>across?rows.flatMap(row=>
  Array.from({length:Math.ceil(row.length/across)},(_,i)=>row.slice(i*across,(i+1)*across))):rows
