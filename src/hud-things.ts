// R6: the child sees things, never digits. A count becomes a row of the
// thing counted, and a measure becomes a short row that fills or empties.
// Screen readers keep the numbers in text with the assistive class, which
// story.css hides visually and every mode's HUD shares.
export const assistive='hud-assistive'

// The slots of a row. Filled slots come first; at most `size` are drawn.
export function thingSlots(filled:number,size:number) {
  const count=Math.max(0,Math.min(size,Math.round(filled)))
  return Array.from({length:size},(_,i)=>i<count)
}

// A row of `total` slots, the first `count` holding `thing`. Each slot is
// an empty <i> or an <i> of the `filled` class holding the picture, and the row is hidden
// from assistive technology: callers name the count in an assistive label.
export function thingRow(count:number,total:number,thing:string,filled='got') {
  return thingSlots(count,total).map(got=>got?'<i class="'+filled+'">'+thing+'</i>':'<i></i>').join('')
}

// Rewrite a row only when its lit count changes; returns the new count so
// the caller can keep it for the next frame.
export function lightRow(node:HTMLElement,count:number,before:number,size=5) {
  if(count!==before)node.innerHTML=thingRow(count,size,'')
  return count
}

// Closeness to a target as one to five pips: five far away, one when the
// next stop is a short roll ahead, none on arrival.
const reach=[1,15,40,90,180]
export function nearPips(metres:number) {
  return reach.filter(limit=>metres>=limit).length
}

// Height above the ground as up to five rungs: one just off the grass,
// five at a high cruise.
const rungs=[1.5,10,25,50,90]
export function heightPips(metres:number) {
  return rungs.filter(limit=>metres>=limit).length
}

// Speed as up to five chevrons: one is a crawl, five is `top` and above
// (on the ground about 90 km/h, the fastest the story allows).
export function pacePips(metresPerSecond:number,top=25) {
  const speed=Math.abs(metresPerSecond)
  return speed<.5?0:Math.min(5,Math.ceil(5*speed/top))
}
