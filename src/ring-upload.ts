import type { BufferAttribute, InterleavedBuffer } from 'three'

// Own the upload ranges of one fixed ring. Several simulation steps may run
// before a visible draw. Keep their union until Three consumes it, even when
// the cursor wraps. The index ring of a ground trail has two identical halves.
export function ringUpload(buffer:BufferAttribute|InterleavedBuffer, rows:number, copies:1|2=1) {
  const width=buffer.array.length/(rows*copies)
  const ranges=buffer.updateRanges
  const spans=Array.from({length:2*copies},()=>({start:0,count:0}))
  // WebGL clears ranges after bufferSubData, but not the initial bufferData.
  buffer.onUpload(()=>buffer.clearUpdateRanges())
  let pending=0,end=0
  return (next:number,changed=1)=>{
    if(!changed)return
    if(!ranges.length)pending=0
    // A reset can move the cursor while an old offscreen write is pending.
    pending=pending && (end+changed)%rows!==next ? rows : Math.min(rows,pending+changed)
    end=next
    const first=pending===rows?0:(next+rows-pending)%rows
    const tail=Math.min(rows-first,pending)
    buffer.clearUpdateRanges()
    for(let copy=0;copy<copies;copy++) {
      const span=spans[copy*2]
      span.start=(copy*rows+first)*width
      span.count=tail*width
      ranges.push(span)
      if(tail<pending) {
        const head=spans[copy*2+1]
        head.start=copy*rows*width
        head.count=(pending-tail)*width
        ranges.push(head)
      }
    }
    buffer.needsUpdate=true
  }
}
