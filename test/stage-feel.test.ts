import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, PerspectiveCamera, SpotLight, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { DescentCamera } from '../src/descent-camera'
import { type Impact, impacts } from '../src/impact-events'
import { Race } from '../src/race'
import { makeJumpPose } from '../src/race-jumps'
import { Motion } from '../src/replay'
import { Stage } from '../src/stage'
import { makeTrackFrame, racingTracks } from '../src/tracks'

const brekka = racingTracks.find(t=>t.id==='brekka')!
// The replay lens offsets its view by the window size.
Object.assign(globalThis,{innerWidth:1280,innerHeight:720})

// The real Stage draw without a WebGL context, with a spray that records
// what the stage hands it.
function rig() {
  const car=cars[0]
  const race=new Race(brekka,car,makeTune(car),false,'club',1)
  race.countdown=0
  race.player.distance=300
  race.player.speed=30
  const vehicles=race.racers.map(()=>({root:new Group(),update(){},lamps:{frame:new Group(),front:[0,.8,-1],rear:[0,.8,1],halfWidth:.9,emission:new Vector3()}}))
  const idle={update(){}}
  const causes:unknown[]=[], bursts:Impact[]=[]
  const spray={update(...args:unknown[]){causes.push(args[5])},burst(e:Readonly<Impact>){bursts.push({...e})}}
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    p:{camera:0,motion:true,quality:'performance'},vehicles,view:new PerspectiveCamera(68,16/9,.11,6500),chase:new Chase(),
    beams:[new SpotLight(),new SpotLight()],descentCamera:new DescentCamera(),
    driving:makeTrackFrame(),rival:makeTrackFrame(),cameraLane:makeTrackFrame(),
    ahead:makeTrackFrame(),here:new Vector3(),aim:new Vector3(),jump:makeJumpPose(),
    road:new Group(),world:new Group(),stunts:idle,vapour:idle,spray,sky:idle,
    shadows:{follow(){}},obstructing:[],renderView(){},liveRace:race,
  })
  return {race,stage,causes,bursts,motion:new Motion(race)}
}

function heard() {
  const events:Impact[]=[]
  const stop=impacts.subscribe(e=>events.push({...e}))
  return {events,stop}
}

test('the live race names its contact cause to the spray through the interpolated view',()=>{
  const {race,stage,causes,motion}=rig()
  race.impactKind='fence'
  const view=motion.view(1)
  assert.equal((view as {impactKind?:unknown}).impactKind,undefined)
  stage.drawRace(view,1/60)
  assert.equal(causes.at(-1),'fence')
  // A replay has no live race to ask.
  stage.drawRace(view,1/60,0)
  assert.equal(causes.at(-1),undefined)
})

test('a world event reaches the spray; a seat event is left to its contact patch',()=>{
  const {stage,bursts}=rig()
  stage.drawRace(rig().motion.view(1),0)
  impacts.emit({kind:'boom',intensity:.8,cause:'blast',x:4,y:1,z:-9})
  impacts.emit({kind:'crash',intensity:.8,cause:'car',seat:0})
  assert.equal(bursts.length,1)
  assert.deepEqual([bursts[0].kind,bursts[0].cause,bursts[0].x,bursts[0].z,bursts[0].seat],['boom','blast',4,-9,-1])
})

test('the stage emits a contact once, only in a live, moving, unprimed draw',()=>{
  for(const mode of ['live','prime','replay','paused'] as const) {
    const {race,stage,motion}=rig()
    const {events,stop}=heard()
    try {
      for(const impact of [0,0,.6,.6,.6]) {
        race.impact=impact
        stage.drawRace(motion.view(1),mode==='paused' ? 0 : 1/60,mode==='replay' ? 0 : undefined,mode==='prime')
      }
    } finally { stop() }
    const own=events.filter(e=>e.seat===0)
    if(mode!=='live') {
      assert.equal(own.length,0,mode)
      continue
    }
    assert.equal(own.length,1)
    assert.equal(own[0].kind,'crash')
    assert.equal(own[0].audio,false)
    assert.ok(own[0].intensity>0)
  }
})
