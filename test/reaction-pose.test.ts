import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D, Quaternion, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { exposedSeat, heavyLock, itemKinds, poseFor, reactionClasses, reactionPoses, reactionFor, type ReactionPose } from '../src/item-core'
import { applyReaction, controlLocked, exposedTilt, poseAt, poseLength, poseLift, softFlip, stillPose, type ReactionMark } from '../src/reaction-pose'
import { racingTracks, tracks } from '../src/tracks'
import { Race } from '../src/race'
import { FinishReplay } from '../src/replay'
import { makeVehicle } from '../src/vehicle'

const kindOf=(pose:ReactionPose)=>pose==='shake' ? 'wobble' : pose==='hop' ? 'bounce' : pose==='spin' ? 'spin' : 'flip'
const marks:ReactionMark[]=reactionPoses.flatMap(pose=>[false,true].map(soft=>({kind:kindOf(pose),pose,soft})))
const samples=(mark:ReactionMark,motion=true,suppressed=false,exposed=false)=>{
  const out=[]
  const length=suppressed ? .25 : poseLength(mark)
  for(let t=0;t<=length+.05;t+=1/240) out.push({t,...poseAt(mark,t,3,motion,suppressed,exposed)})
  return out
}
const turn=(angle:number)=>Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))

test('every pose ends as the identity transform, from whole turns',()=>{
  for(const mark of marks)for(const motion of [true,false])for(const suppressed of [false,true]){
    const length=suppressed ? .25 : poseLength(mark)
    assert.deepEqual(poseAt(mark,length,1,motion,suppressed),{lift:0,yaw:0,roll:0,pitch:0})
    assert.deepEqual(poseAt(mark,length+3,1,motion,suppressed),{lift:0,yaw:0,roll:0,pitch:0})
    // Just before the end the car is already upright and on the road.
    const late=poseAt(mark,length-1e-4,1,motion,suppressed)
    assert.ok(late.lift<.01,mark.pose)
    if(motion)for(const angle of [late.yaw,late.roll,late.pitch])assert.ok(turn(angle)<.01,mark.pose+' '+angle)
  }
})

test('a flip peaks at 2.2 m, or 1.6 m and 0.8 s for an assisted driver',()=>{
  for(const pose of ['barrelRoll','frontFlip'] as const){
    const peak=(soft:boolean)=>Math.max(...samples({kind:'flip',pose,soft}).map(s=>s.lift))
    assert.ok(Math.abs(peak(false)-2.2)<.01,String(peak(false)))
    assert.ok(Math.abs(peak(true)-softFlip.lift)<.01,String(peak(true)))
    assert.equal(poseLength({kind:'flip',pose,soft:false}),1.2)
    assert.equal(poseLength({kind:'flip',pose,soft:true}),.8)
  }
  assert.equal(poseLift({kind:'flip',pose:'hopSpin',soft:false}),1.2)
  assert.equal(poseLift({kind:'spin',pose:'spin',soft:false}),.4)
  assert.equal(poseLift({kind:'bounce',pose:'hop',soft:false}),.6)
})

test('a barrel roll turns once about the length, a front flip about the width',()=>{
  const roll=samples({kind:'flip',pose:'barrelRoll',soft:false})
  assert.ok(Math.max(...roll.map(s=>Math.abs(s.roll)))>6.2)
  assert.ok(roll.every(s=>!s.pitch && !s.yaw))
  const flip=samples({kind:'flip',pose:'frontFlip',soft:false})
  assert.ok(Math.max(...flip.map(s=>Math.abs(s.pitch)))>6.2)
  assert.ok(flip.every(s=>!s.roll && !s.yaw))
})

test('a vehicle with a visible driver never rolls or pitches past 12 degrees',()=>{
  for(const car of cars.filter(c=>exposedSeat(c.id)))for(const kind of itemKinds)
    for(const offset of [0,.5,1,2,4,8,11])for(const assisted of [false,true]){
      const {reaction,pose}=reactionFor(kind,offset,assisted,true,{edge:offset>3,pelts:12,target:true})
      if(!reaction || !pose)continue
      for(const motion of [true,false])for(const s of samples({kind:reaction,pose,soft:assisted},motion,false,true))
        assert.ok(Math.abs(s.roll)<=exposedTilt+1e-9 && Math.abs(s.pitch)<=exposedTilt+1e-9,car.id+' '+kind+' '+pose)
    }
  for(const reaction of reactionClasses)assert.ok(!['barrelRoll','frontFlip'].includes(poseFor('mine',reaction,true)))
})

test('a loop, jump, ford run or ride shows the wobble only',()=>{
  for(const mark of marks)for(const s of samples(mark,true,true)){
    assert.equal(s.lift,0)
    assert.equal(s.yaw,0)
    assert.equal(s.pitch,0)
    assert.ok(Math.abs(s.roll)<=4*Math.PI/180+1e-9)
  }
  // The stage passes the stunt frame, the loop and the ford through applyReaction.
  const track=tracks.find(t=>t.id==='brekka') ?? tracks[0]
  const root=new Object3D()
  const flip:ReactionMark={kind:'flip',pose:'barrelRoll',soft:false}
  assert.equal(applyReaction(root,flip,.1,{distance:400,lateral:0,car:cars[0]},track,0,true,true),true)
  // A small roll about the centre, with no lift.
  assert.ok(Math.abs(root.position.y)<.002)
  assert.equal(root.quaternion.equals(new Quaternion()),false)
})

test('Motion off gives a 0.2 s hop and a static tilt',()=>{
  for(const mark of marks.filter(m=>m.pose!=='shake'))for(const exposed of [false,true]){
    const frames=samples(mark,false,false,exposed)
    const tilt=exposed ? exposedTilt : stillPose.tilt
    for(const s of frames.filter(f=>f.t<poseLength(mark))){
      assert.equal(s.yaw,0)
      assert.equal(s.pitch,0)
      assert.equal(Math.abs(s.roll),tilt)
      if(s.t>=stillPose.hop)assert.equal(s.lift,0)
    }
    assert.ok(Math.max(...frames.map(f=>f.lift))>.2)
  }
  assert.ok(samples({kind:'wobble',pose:'shake',soft:false},false).every(s=>!s.roll && !s.lift))
})

test('the pose turns about the car centre and lifts it off the road',()=>{
  const root=new Object3D()
  const track=tracks[0]
  const spin:ReactionMark={kind:'spin',pose:'spin',soft:false}
  // Pick a station away from loops and fords.
  let distance=300
  assert.equal(applyReaction(root,spin,.45,{distance,lateral:0,car:cars[0]},track,0,true,false),true)
  assert.ok(Math.abs(root.position.y-poseLift(spin))<.01,String(root.position.y))
  const up=new Vector3(0,1,0).applyQuaternion(root.quaternion)
  assert.ok(up.y>.999)
  assert.equal(applyReaction(new Object3D(),spin,poseLength(spin),{distance,lateral:0,car:cars[0]},track,0,true,false),false)
  assert.equal(applyReaction(new Object3D(),null,0,{distance,lateral:0,car:cars[0]},track,0,true,false),false)
})

test('lock durations: 0.55 s for a spin, 0.9 s for a flip, none assisted or lighter',()=>{
  const at=(kind:'spin'|'flip'|'bounce'|'wobble',react:number,soft=false)=>
    controlLocked({reaction:{kind,pose:'spin',soft},react})
  assert.equal(at('spin',.54),true)
  assert.equal(at('spin',.55),false)
  assert.equal(at('flip',.89),true)
  assert.equal(at('flip',.9),false)
  assert.equal(at('flip',0,true),false)
  assert.equal(at('bounce',0),false)
  assert.equal(at('wobble',0),false)
  assert.equal(controlLocked({reaction:null,react:0}),false)
  // A heavy vehicle (every Massey) is released sooner.
  const flip:ReactionMark={kind:'flip',pose:'hopSpin',soft:false}
  assert.equal(controlLocked({reaction:flip,react:.9*heavyLock-.01},true),true)
  assert.equal(controlLocked({reaction:flip,react:.9*heavyLock},true),false)
})

test('every vehicle whose build adds a driver figure is an exposed seat',()=>{
  const figures=new Set<string>()
  for(const car of cars){
    const model=makeVehicle(car,makeTune(car))
    model.root.traverse(node=>{
      const material=(node as {material?:{name?:string}|{name?:string}[]}).material
      const names=[node.name,...[material].flat().map(m=>m?.name ?? '')]
      if(names.includes('Driver and steering wheel') || names.includes('Graphite leathers'))figures.add(car.id)
    })
  }
  assert.ok(figures.has('motorbike') && [...figures].some(id=>id.startsWith('massey')))
  for(const id of figures)assert.ok(exposedSeat(id),id)
})

test('a flip in the last 400 m shows in the finish replay',()=>{
  const track=racingTracks[0], car=cars.find(c=>c.id==='cx30')!
  const race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  race.player.distance=track.length*track.laps-300
  race.player.speed=40
  race.items.player.reaction={kind:'flip',pose:'barrelRoll',soft:false}
  race.items.player.react=0
  const replay=new FinishReplay()
  const gas={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  for(let i=0;i<240;i++){race.step(1/120,gas);replay.record(race)}
  const frame=replay.sample(.5)!
  assert.equal(frame.player.reaction?.pose,'barrelRoll')
  assert.ok(frame.player.react!>.4 && frame.player.react!<.6,String(frame.player.react))
  assert.equal(replay.sample(1.9)!.player.reaction,null)
})

test('a car that finishes mid-pose lands upright and stays that way',()=>{
  const track=racingTracks[0], car=cars.find(c=>c.id==='cx30')!
  const finish=track.length*track.laps
  const gas={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  // A rival flipped 0.3 s before the line while the player races on.
  const race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  for(let i=0;i<240;i++)race.step(1/120,gas)
  const bot=race.racers[3], state=race.items.states[3]
  bot.distance=finish-9
  bot.speed=30
  state.reaction={kind:'flip',pose:'barrelRoll',soft:false}
  state.react=0
  for(let i=0;i<144;i++)race.step(1/120,gas)
  assert.notEqual(bot.finished,null)
  assert.equal(state.reaction,null)
  assert.equal(bot.reaction ?? null,null)
  // The player flipped 0.3 s before the line: the roll-out frame is upright.
  const solo=new Race(track,car,makeTune(car),false,'club')
  solo.countdown=0
  solo.player.distance=finish-9
  solo.player.speed=30
  solo.items.player.reaction={kind:'flip',pose:'barrelRoll',soft:false}
  solo.items.player.react=0
  const replay=new FinishReplay()
  for(let i=0;i<144;i++){solo.step(1/120,gas);replay.record(solo)}
  assert.notEqual(solo.player.finished,null)
  assert.equal(solo.items.player.reaction,null)
  assert.equal(solo.player.reaction ?? null,null)
  assert.equal(replay.sample(replay.duration+1.5)!.player.reaction ?? null,null)
})
