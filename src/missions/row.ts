import type { Nav } from '../input'

/** One row of pictures: left and right move one card and stop at the ends. Up is the way back, down the row again. */
export function rowMove(row:readonly string[],from:string,a:Nav) {
  const i=row.indexOf(from)
  if(a==='up')return 'back'
  if(i<0)return row[0]
  return a==='left'?row[Math.max(0,i-1)]:a==='right'?row[Math.min(row.length-1,i+1)]:from
}
