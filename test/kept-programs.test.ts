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
const { raceStunts } = await import('../src/race-stunts')
const { finishBeforeDelete, KeptPrograms, logFailedLinksOnly } = await import('../src/kept-programs')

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
  assert.ok(again<first*.02,again+' of '+first+' programs linked again')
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

// Linking takes tens of milliseconds, a frame has eight. So once the lights are
// green nothing may ask for a program that is not there yet: no weapon, no
// blast, no ford, no camera and no first look into the sun.
test('nothing links while the cars are racing', async () => {
  const profile={...readProfile(null),quality:'high' as const}
  const stage=new Stage(host,profile), inside=stage as unknown as {canvas:T.WebGLRenderer}
  const gl=inside.canvas.getContext() as unknown as {counts:{links:number}}
  const kinds=['turbo','ride','firework','wave','bazooka','homing','balebomb','mine','shield','jet'] as const
  for(const [id,light,camera] of [['brekka','rain',3],['saebol','sunset',0],['airport','day',0]] as const) {
    profile.camera=camera
    const track=racingTracks.find(t=>t.id===id)!, tune=makeTune(cars[0]), race=new Race(track,cars[0],tune,false,'rookie')
    race.items.setSeed(624); race.seedGrid(624)
    await stage.start(race,tune,undefined,light)
    race.countdown=0
    const ready=gl.counts.links, ford=raceStunts(track).fords[0]
    for(let i=0;i<300;i++) {
      for(let k=0;k<4;k++) race.step(1/120,{steer:Math.sin(i*.1)*.4,throttle:1,brake:0} as never)
      if(i===30 && ford) Object.assign(race.player,{distance:ford.start-20,speed:40})
      if(i%27===10) {
        Object.assign(race.items.states[0],{held:null,rolling:0,active:kinds[Math.floor(i/27)%kinds.length],activeLeft:.8})
        race.items.events.push({id:9000+i,kind:'blast',racer:1,owner:0,item:(['firework','bazooka','balebomb'] as const)[i%3],radius:7,distance:race.player.distance+30,lateral:0,age:0} as never)
      }
      // Every camera, and the first look out of the seat.
      if(i>=210 && i%30===0) profile.camera=(profile.camera+1)%4
      stage.drawRace(race,1/30)
      assert.equal(gl.counts.links,ready,id+' in '+light+': a program was linked in frame '+i)
    }
    stage.stop()
  }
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

test('what the workshop and the tour throw away after a race goes at once', () => {
  const kept=new KeptPrograms({info:{programs:[]}} as unknown as T.WebGLRenderer), gone:string[]=[]
  const shader=(name:string)=>{
    const material=new T.ShaderMaterial()
    material.addEventListener('dispose',()=>{gone.push(name)})
    return material
  }
  const race=shader('race')
  kept.hold(new T.Scene().add(new T.Mesh(new T.BufferGeometry(),race)))
  race.dispose()
  kept.settle()
  // What hangs on the race's shader beside its program may be gone already.
  const before=gone.length
  shader('tour').dispose()
  assert.deepEqual(gone.slice(before),['tour'])
  kept.release(new T.Scene())
  assert.deepEqual(gone.toSorted(),['race','tour'])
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

test('a program that is still linking is deleted when its link is done, any other at once', () => {
  const done=new Map<object,boolean>(), gone:object[]=[], waiting:(()=>void)[]=[]
  let extension:object|null={}, asked=0
  const gl={
    getExtension:()=>extension,
    getProgramParameter:(program:object)=>{asked++;return done.get(program) ?? true},
    deleteProgram:(program:object)=>{gone.push(program)},
    isContextLost:()=>false,
  }
  finishBeforeDelete(gl as unknown as WebGL2RenderingContext,again=>{waiting.push(again)})
  const read=gl as unknown as {getProgramParameter(p:object,what:number):boolean, deleteProgram(p:object):void}
  const quick={}, slow={}, unasked={}, never={}
  assert.equal(read.getProgramParameter(quick,0x91b1),true)
  read.deleteProgram(quick)
  assert.deepEqual(gone,[quick])
  done.set(slow,false)
  assert.equal(read.getProgramParameter(slow,0x91b1),false)
  read.deleteProgram(slow)
  waiting.shift()!()
  assert.deepEqual(gone,[quick])
  done.set(slow,true)
  waiting.shift()!()
  assert.deepEqual([gone.length,gone[1]===slow,waiting.length],[2,true,0])
  // Chrome asks about a program nobody else asked after as well.
  done.set(unasked,false)
  read.deleteProgram(unasked)
  assert.deepEqual([gone.length,waiting.length],[2,1])
  // Whoever still waits for it hears that it is over, and a second delete is none.
  assert.equal(read.getProgramParameter(unasked,0x91b1),true)
  read.deleteProgram(unasked)
  assert.equal(waiting.length,1)
  done.set(unasked,true)
  waiting.shift()!()
  assert.deepEqual([gone.length,gone[2]===unasked,waiting.length],[3,true,0])
  // A driver that never answers holds nothing for ever.
  done.set(never,false)
  read.getProgramParameter(never,0x91b1)
  read.deleteProgram(never)
  let n=0
  while(waiting.length && n++<5000) waiting.shift()!()
  assert.deepEqual([gone.length,n<=1500],[4,true])
  // A driver that cannot be asked is not asked.
  extension=null
  asked=0
  read.deleteProgram({})
  assert.deepEqual([gone.length,asked],[5,0])
})
