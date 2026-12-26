import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { WebGLRenderer } from 'three'

// The path is a variable so the untyped script loads as any.
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host, restore } = installBrowser({})
after(restore)
const { Stage } = await import('../src/stage')
const { readProfile } = await import('../src/profile')
const { tourStops } = await import('../src/tour')

test('a tour stop that is left while the veil is up leaves no program behind, however far it was', () => {
  const stage = new Stage(host,{...readProfile(null),quality:'high'}), {canvas} = stage as unknown as {canvas:WebGLRenderer}
  const {track,light} = tourStops[0]
  /** How many materials hold on to a program. */
  const held = () => (canvas.info.programs ?? []).reduce((sum,program)=>sum+(program as unknown as {usedTimes:number}).usedTimes,0)
  const visit = (steps:number) => {
    const visiting = stage.visitSteps(track,light)
    let most = 0
    for(let k=0;k<steps && !visiting.next().done;k++) most = Math.max(most,held())
    stage.stop()
    return most
  }
  // The first visit makes what all scenes share.
  visit(Infinity)
  const before = held()
  let linked = 0, walked = 0
  for(const visiting = stage.visitSteps(track,light); !visiting.next().done;) if(++walked && held()>before && !linked) linked = walked
  stage.stop()
  assert.ok(linked>0)
  // Right after the ground was handed to the driver, before the valley stands, and from there on.
  for(const steps of [linked,linked+1,linked+2,linked+12,Math.round((linked+walked)/2),walked-1]) {
    assert.ok(visit(steps)>before,'nothing was linked after '+steps)
    assert.equal(held(),before,'left after '+steps+' of '+walked)
  }
})
