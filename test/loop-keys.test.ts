import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { cars, makeTune } from '../src/cars'
import { CircuitPlayback } from '../src/network-circuit-sim'
import { Race } from '../src/race'
import { applyRaceLoop, loopStations } from '../src/race-loops'
import { steelRings } from '../src/race-loop-art'
import { raceStunts } from '../src/race-stunts'
import { stuntCourse } from '../src/stunt-course'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

function fixture(track:Track) {
  const course = stuntCourse(track,'day',false,'none')
  const loop = course.root.getObjectByName('Festival loops')!
  assert.equal(loop.children.length,1)
  const mesh = loop.children[0]
  assert.ok(mesh instanceof Mesh)
  const shader = {...ShaderLib.standard,uniforms:{}} as WebGLProgramParametersWithUniforms
  mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
  const along:number[] = shader.uniforms.keyAlong.value
  const pressure:Float32Array = shader.uniforms.keyPressure.value
  return {course,mesh,along,pressure}
}

test('the three key rows meet the tyres on the twisted deck in both turns of pass & play',()=>{
  const car = cars[0]
  for (const track of racingTracks) for (const loop of steelRings(track)) {
    const {course,mesh,along,pressure} = fixture(track)
    const stations = loopStations(loop)
    assert.deepEqual(stations,[.4,.5,.6].map(u=>loop.start+(loop.end-loop.start)*u))
    for (const turn of [1,2] as const) {
      const race = new Race(track,car,makeTune(car),false,'rookie',turn)
      race.countdown = 0
      for (const lane of [-8,0,8]) for (const [row,d] of stations.entries()) {
        const frame = track.at(d)
        applyRaceLoop(track,d,frame,lane)
        const up = frame.right.clone().cross(frame.forward)
        const eye = frame.position.addScaledVector(frame.right,lane).add(up)
        const hit = new Raycaster(eye,up.negate(),0,2).intersectObject(mesh)[0]
        assert.ok(hit.uv && Math.abs(hit.uv.y-along[row])<.07,track.id)
        Object.assign(race.player,{distance:d,lateral:lane,speed:24})
        course.update(0,race,true)
        assert.ok(Math.max(...pressure)>.9)
        assert.ok(pressure.every((value,i)=>!value || i%3===row))
        course.update(0,race,false)
        assert.ok(!pressure.some(Boolean))
      }
    }
  }
})

test('LAN tyres on opposite sides respond independently, overlapping poses, replay seeks and retry leave no history',()=>{
  const track = racingTracks.find(track=>track.id==='brekka')!
  const {course,pressure} = fixture(track)
  const scene = new CircuitPlayback(track,cars.slice(0,3),1)
  scene.countdown = 0
  const crown = loopStations(raceStunts(track).loops[0])[1]
  const [local,rival,third] = scene.racers
  assert.equal(local,scene.player)
  Object.assign(local,{distance:crown-track.length,lateral:-8,speed:38})
  Object.assign(rival,{distance:crown+track.length,lateral:8,speed:38})
  course.update(1/60,scene,true)
  const both = pressure.slice()
  assert.ok(both[1]>.8 && both[19]>.8 && both[10]===0)
  Object.assign(third,{distance:crown+2,lateral:8,speed:38})
  course.update(0,scene,true)
  assert.deepEqual(pressure,both)
  for (const r of scene.racers) r.distance+=30
  course.update(0,scene,true)
  assert.ok(!pressure.some(Boolean))
  local.distance = rival.distance = crown
  course.update(0,scene,true)
  assert.deepEqual(pressure,both)
  course.reset()
  assert.ok(!pressure.some(Boolean))
})
