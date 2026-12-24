import type { FieldContext } from './field'

// The one answer for something that succeeded: two soft notes that rise a
// fourth. Several within a second and a half sound as one.

let last=-Infinity
export function success(ctx:Pick<FieldContext,'chime'>) {
  const now=typeof performance==='undefined'?0:performance.now()/1000
  if(now-last<1.5&&now>=last)return
  last=now
  ctx.chime?.(523.25)
  setTimeout(()=>ctx.chime?.(698.46),170)
}
