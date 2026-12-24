import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import type { SceneState } from '../src/replay'
import { Stage } from '../src/stage'

// Resizing while paused clears the drawing buffer and nothing else draws.
// The stage keeps its last live frame so the pause menu can paint it again.
function rig() {
  const calls:string[]=[], views:{eye:Vector3,target:Vector3,fov:number,dt:number,speed:number}[]=[]
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    p:{motion:true}, road:new Group(), world:new Group(), rainTime:0,
    resizeCount:0, still:'none', paintedRevision:-1,
    tourPrograms:new Set(), visited:new Set(), mode:'off',
    multisample:{open:()=>false,close(){},dispose(){}},
    split:{begin(){},frame(){},end(){},unlock(){},release(){},seam(){},mask(){calls.push('mask')},choice:'stack',stencil:true,merged:false,
      setChoice(choice:string){this.choice=choice}},
    planSplit(_a:SceneState,_b:SceneState,dt:number) { calls.push('plan:'+dt) },
    drawDriver(state:SceneState,dt:number,seat:number,replay?:number) {
      calls.push((state as unknown as {name:string}).name+':'+dt+':'+seat+':'+replay)
    },
    landscapeView(eye:Vector3,target:Vector3,fov:number,dt:number,speed=0) {
      views.push({eye:eye.clone(),target:target.clone(),fov,dt,speed})
    },
    adaptToLoad(){},
  })
  const resize=()=>{(stage as unknown as {resizeCount:number}).resizeCount++}
  return {stage,calls,views,resize}
}
const state=(name:string)=>({name}) as unknown as SceneState

test('a new drawing size comes before the picture, never after: it empties the canvas',()=>{
  const {stage}=rig(), order:string[]=[]
  Object.assign(stage,{adaptToLoad(){order.push('size')},landscapeView(){order.push('picture')},drawDriver(){order.push('picture')}})
  stage.drawField(new Vector3(),new Vector3(0,0,1),58,1/60)
  assert.deepEqual(order,['size','picture'])
  order.length=0
  stage.drawSplit(state('top'),state('bottom'),1/60)
  assert.deepEqual(order,['size','picture','picture'])
})

test('a field paused before a resize is painted again from the same camera, once',()=>{
  const {stage,views,resize}=rig()
  assert.equal(stage.stale,false)
  const eye=new Vector3(1,2,3), target=new Vector3(4,5,6)
  stage.drawField(eye,target,58,1/60,undefined,7)
  eye.set(9,9,9)
  assert.equal(stage.stale,false)
  resize()
  assert.equal(stage.stale,true)
  stage.repaint()
  assert.deepEqual(views.at(-1),{eye:new Vector3(1,2,3),target:new Vector3(4,5,6),fov:58,dt:0,speed:7})
  assert.equal(stage.stale,false)
  stage.repaint()
  assert.equal(views.length,2)
})

test('a paused race or split race repaints its last live frame without advancing time',()=>{
  const {stage,calls,resize}=rig()
  stage.drawRace(state('live'),1/60)
  stage.drawRace(state('replay'),1/60,.5)
  stage.drawRace(state('primed'),0,undefined,true)
  resize()
  stage.repaint()
  assert.equal(calls.at(-1),'live:0:0:undefined')
  assert.equal(stage.stale,false)

  stage.drawSplit(state('top'),state('bottom'),1/60)
  resize()
  calls.length=0
  stage.repaint()
  assert.deepEqual(calls,['top:0:0:undefined','bottom:0:1:undefined'])
})

test('leaving the scene forgets the still, so a later resize paints nothing',()=>{
  const {stage,calls,resize}=rig()
  stage.drawRace(state('live'),1/60)
  stage.stop()
  resize()
  assert.equal(stage.stale,false)
  calls.length=0
  stage.repaint()
  assert.deepEqual(calls,[])
})

// Test 19: a dynamic split repainted while paused plans at dt = 0, which moves nothing (test 6).
test('19: a paused dynamic split repaints its still without advancing the planner',()=>{
  const {stage,calls,resize}=rig()
  const split=(stage as unknown as {split:{choice:string}}).split
  split.choice='dynamic'
  stage.drawSplit(state('top'),state('bottom'),1/60)
  resize()
  calls.length=0
  stage.repaint()
  assert.deepEqual(calls,['plan:0','mask','top:0:0:undefined','bottom:0:1:undefined'])
  stage.setSplitLayout('stack')
  assert.equal(stage.stale,true)
})
