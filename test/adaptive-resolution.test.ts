import assert from 'node:assert/strict'
import test from 'node:test'
import { AdaptiveResolution, MenuRefresh } from '../src/adaptive-resolution'
import { Stage } from '../src/stage'

function run(control:AdaptiveResolution,hz:number,fps:number,seconds:number) {
  const changes:number[] = []
  for(let i=0;i<fps*seconds;i++) if(control.sample(1/fps,hz)) changes.push(control.scale)
  return changes
}

for(const hz of [50,60,75,144]) {
  test(hz+' Hz menu estimates survive outliers and support both reduction and recovery',()=>{
    const menu = new MenuRefresh()
    menu.sample(.125)
    menu.sample(.001)
    menu.sample(2/hz)
    for(let i=0;i<15;i++) menu.sample(1/hz)
    assert.ok(Math.abs(menu.hz-hz)<.01)
    for(const quality of ['low','medium','auto'] as const) {
      const control = new AdaptiveResolution({quality})
      assert.deepEqual(run(control,menu.hz,hz,6),[])
      assert.equal(run(control,menu.hz,30,3).length,1)
      const reduced = control.scale
      assert.ok(reduced<1)
      control.restart()
      assert.equal(control.scale,reduced)
      assert.deepEqual(run(control,menu.hz,hz,3),[])
      run(control,menu.hz,hz,14)
      assert.equal(control.scale,1)
    }
    menu.reset()
    assert.equal(menu.hz,50)
  })
}

test('one shader stall, two missed callbacks and a brief slowdown leave the image sharp',()=>{
  const control = new AdaptiveResolution({quality:'low'})
  for(let window=0;window<5;window++) {
    control.sample(.125,60)
    control.sample(2/60,60)
    control.sample(2/60,60)
    run(control,60,60,1.15)
  }
  run(control,60,30,.7)
  run(control,60,60,4)
  assert.equal(control.scale,1)
})

test('fixed presets never step down and a CPU plateau undoes unhelpful reductions',()=>{
  for(const quality of ['performance','high'] as const)
    assert.deepEqual(run(new AdaptiveResolution({quality}),60,30,30),[])
  for(const quality of ['low','medium'] as const) {
    const control = new AdaptiveResolution({quality})
    const changes = run(control,60,30,22)
    assert.ok(changes.length>=2)
    assert.equal(changes.at(-1),1)
    assert.equal(control.scale,1)
    assert.deepEqual(run(control,60,30,120),[])
    run(control,60,60,6)
    assert.ok(run(control,60,30,3).length>0)
  }
})

test('full resolution recovers before blur and a failed blur trial does not repeat',()=>{
  const control = new AdaptiveResolution({quality:'medium'})
  run(control,60,40,3)
  assert.ok(control.shutterLimited && control.scale<1)
  for(let i=0;i<60*12 && control.scale<1;i++) control.sample(1/60,60)
  assert.equal(control.scale,1)
  assert.ok(control.shutterLimited)
  run(control,60,60,5)
  assert.equal(control.shutterLimited,false)
  run(control,60,40,3)
  run(control,60,60,40)
  assert.equal(control.scale,1)
  assert.ok(control.shutterLimited)
})

test('a failed 75 Hz recovery returns to the working scale and backs off',()=>{
  const control = new AdaptiveResolution({quality:'medium'})
  run(control,75,37.5,3)
  const working = control.scale
  run(control,75,75,4)
  assert.ok(control.scale>working)
  run(control,75,37.5,3)
  assert.equal(control.scale,working)
  control.restart()
  assert.deepEqual(run(control,75,75,14),[])
  run(control,75,75,15)
  assert.equal(control.scale,1)
})

test('Stage sets the shutter limit and buffer together through a retry and recovery',()=>{
  const updates:number[] = []
  const adaptive = new AdaptiveResolution({quality:'low'})
  const stage = Object.assign(Object.create(Stage.prototype),{
    adaptive,ratio:1.5,desiredRatio:1.5,canvas:{setPixelRatio:(value:number)=>updates.push(value)}
  })
  for(let i=0;i<90;i++) stage.adaptToLoad(1/30)
  assert.ok(stage.shutterLimited)
  assert.equal(stage.ratio,updates.at(-1))
  adaptive.restart()
  assert.ok(stage.shutterLimited)
  for(let i=0;i<1000;i++) stage.adaptToLoad(1/60)
  assert.equal(stage.shutterLimited,false)
  assert.equal(stage.ratio,1.5)
  assert.equal(updates.at(-1),1.5)
})
