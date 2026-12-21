import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import * as T from 'three'
import type { Track } from '../src/types'

// The path is a variable so the untyped script loads as any.
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host, restore } = installBrowser()
after(restore)
const { Stage } = await import('../src/stage')
const { Race } = await import('../src/race')
const { readProfile } = await import('../src/profile')
const { cars, makeTune } = await import('../src/cars')
const { racingTracks } = await import('../src/tracks')
const { KeptPrograms, logFailedLinksOnly } = await import('../src/kept-programs')

test('a new race links only what the last one did not have', () => {
  const stage=new Stage(host,{...readProfile(null),quality:'high'})
  const {canvas}=stage as unknown as {canvas:T.WebGLRenderer}
  const gl=canvas.getContext() as unknown as {counts:{links:number, programsDeleted:number}}
  const start=(track:Track)=>{
    const links=gl.counts.links, tune=makeTune(cars[0])
    void stage.start(new Race(track,cars[0],tune,false,'rookie'),tune,undefined,'aurora')
    return gl.counts.links-links
  }
  const first=start(racingTracks[0])
  stage.stop()
  const again=start(racingTracks[0])
  assert.ok(first>80)
  assert.ok(again<first*.15,again+' of '+first+' programs linked again')
  const size=canvas.info.programs!.length
  for(let i=0;i<2;i++) {
    stage.stop()
    start(racingTracks[0])
    assert.equal(canvas.info.programs!.length,size,'programs pile up')
  }
  // Nothing is held once the next scene has drawn: its materials own every program.
  const live=canvas.info.programs!.reduce((sum,{usedTimes})=>sum+usedTimes,0)
  stage.stop()
  assert.equal(canvas.info.programs!.length,size)
  assert.ok(canvas.info.programs!.reduce((sum,{usedTimes})=>sum+usedTimes,0)<live)
})

test('a program goes when the scene after next does not use it', () => {
  const destroyed:number[]=[]
  const program=(id:number)=>({usedTimes:1,destroy(){destroyed.push(id)}})
  const programs=[program(0),program(1)]
  const kept=new KeptPrograms({info:{programs}} as unknown as T.WebGLRenderer)
  const custom=new T.ShaderMaterial(), scene=new T.Scene().add(new T.Mesh(new T.BufferGeometry(),custom))
  let retired=0
  custom.addEventListener('dispose',()=>{retired++})
  assert.ok(kept.hold(scene).has(custom))
  // The old scene's materials are disposed. The new scene uses program 1.
  programs[0].usedTimes--
  kept.release(new T.Scene())
  assert.deepEqual(destroyed,[0])
  assert.equal(programs.length,1)
  assert.equal(programs[0].usedTimes,1)
  assert.equal(retired,1)
})

test('the driver is asked for its logs only about a program that failed', () => {
  let asked=0
  const gl={LINK_STATUS:1,getProgramParameter:(p:{ok:boolean})=>p.ok,
    getProgramInfoLog:()=>{asked++;return 'broken'},getShaderInfoLog:()=>{asked++;return 'line 3'}}
  logFailedLinksOnly(gl as unknown as WebGL2RenderingContext)
  const read=gl as unknown as {getProgramInfoLog(p:object):string, getShaderInfoLog(s:object):string}
  assert.equal(read.getProgramInfoLog({ok:true}),'')
  assert.equal(read.getShaderInfoLog({}),'')
  assert.equal(asked,0)
  assert.equal(read.getProgramInfoLog({ok:false}),'broken')
  assert.equal(read.getShaderInfoLog({}),'line 3')
})
