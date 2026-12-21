// The headless frame gate of the menu (decision section 9): while run() plays
// a window of menu motion, every animation frame's gap is recorded in the page.
// The gate passes when no frame is longer than 20 ms. Lanes B and C import it;
// Lane A owns it. Measure one browser pass at a time per machine.
//
// A frame's time is document.timeline.currentTime read in the rAF callback:
// the frame's own begin time, which steps by the display interval and by two
// when a frame is dropped. check-renderer.mjs speeds up the clock it passes to
// callbacks, so that argument is not used. performance.now() at the callback
// is reported beside it (`callback`): it adds main-thread jitter, so one
// late callback reads as a long gap and a short one without any frame lost.
export async function frameGate(page, name, run) {
  await page.evaluate(()=>{
    const gate = window.__sandurFrameGate = {times:[], calls:[], on:true}
    const tick = ()=>{
      if(!gate.on) return
      gate.times.push(document.timeline.currentTime)
      gate.calls.push(performance.now())
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  let record = {times:[], calls:[]}
  try {
    await run()
  } finally {
    record = await page.evaluate(()=>{
      const gate = window.__sandurFrameGate
      gate.on = false
      return {times:gate.times, calls:gate.calls}
    })
  }
  const spread = list=>{
    const gaps = list.slice(1).map((t,i)=>t-list[i]).sort((a,b)=>a-b)
    return {gaps, longest:gaps.at(-1) ?? 0, p95:gaps.length ? gaps[Math.min(gaps.length-1, Math.floor(gaps.length*.95))] : 0}
  }
  const frames = spread(record.times), calls = spread(record.calls)
  const over20 = frames.gaps.filter(gap=>gap>20).length
  const round = x=>Math.round(x*100)/100
  console.log('frame gate', name+':', JSON.stringify({frames:frames.gaps.length, longest:round(frames.longest), p95:round(frames.p95), over20,
    callback:{longest:round(calls.longest), p95:round(calls.p95), over20:calls.gaps.filter(gap=>gap>20).length}}))
  return {longest:frames.longest, p95:frames.p95, over20}
}
