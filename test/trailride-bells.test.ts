import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Box3,Group,Vector3,type Object3D} from 'three'
import {cars,makeTune} from '../src/cars'
import {keepPack} from '../src/creatures/pack'
import type {FieldContext} from '../src/field'
import {drivingSurface} from '../src/field-session'
import {road624} from '../src/road-624'
import {terrainFor} from '../src/terrain-height'
import {makeTrailVehicle} from '../src/trail-vehicles'
import {trailBells} from '../src/trailride-bells'
import {brekkaPen} from '../src/trailride-pen'
import {TrailDrive} from '../src/trailride-drive'

const bike=cars.find(c=>c.id==='motorbike')!,ground=drivingSurface(road624),land=terrainFor(road624)
const gas={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
  handbrake:false,reset:false,item:false}

test('five bells hang on real things beside the way, and every one rides home in the rack',()=>{
  const root=new Group(),play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  const quad=makeTrailVehicle('quad',bike,makeTune(bike),ground)
  root.add(quad.root)
  const bells=trailBells({root,ground,light:'day',motion:true} as unknown as FieldContext,play,quad.root)
  const all=[1,2,3,4,5].map(i=>root.getObjectByName('Bjalla '+i)!)
  const at=(o:Object3D)=>o.getWorldPosition(new Vector3())
  const {path,stops}=play.route
  all.forEach((bell,i)=>{
    const p=at(bell),off=path.reduce((d,q)=>Math.min(d,Math.hypot(q.x-p.x,q.z-p.z)),Infinity)
    assert.ok(off>1.9&&off<6.5,'bell '+(i+1)+' hangs '+off.toFixed(1)+' m from the way')
    assert.ok(Math.hypot(path[stops[i]].x-p.x,path[stops[i]].z-p.z)<7)
    const up=p.y-ground(p.x,p.z)
    assert.ok(up>1.1&&up<2.2,'bell '+(i+1)+' hangs at '+up.toFixed(2))
    assert.ok(!land.wet(p.x,p.z)&&!land.inYard(p.x,p.z))
  })
  play.advance()
  let clock=0
  for(;clock<200*30&&play.phase==='drive';clock++) {
    play.update(1/30,gas)
    quad.root.position.set(play.run.x,ground(play.run.x,play.run.z),play.run.z)
    quad.root.rotation.y=-play.run.yaw
    quad.root.updateMatrixWorld(true)
    bells(1/30)
  }
  assert.equal(play.phase,'outro')
  assert.ok(clock/30>115&&clock/30<142,'the ride takes '+(clock/30).toFixed(0)+' s')
  for(let i=0;i<40;i++)bells(1/30)
  assert.equal(all[0].visible,false,'the first one is on Kolla now')
  for(const bell of all) {
    let up:Object3D|null=bell
    while(up&&up!==quad.root)up=up.parent
    assert.equal(up,quad.root,bell.name+' is in the rack')
  }
})

test('from the map Kolla has her bell at the end, in the story hers is the one that is missing',()=>{
  // Only the modelled sheep wear one.
  const b=readFileSync(new URL('../public/animals/sheep.beast',import.meta.url))
  keepPack('sheep',b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer)
  for(const onTrail of [false,true]) {
    const root=new Group(),play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
    const ctx={root,ground,track:road624,light:'day',motion:true,onTrail} as unknown as FieldContext
    const quad=makeTrailVehicle('quad',bike,makeTune(bike),ground)
    root.add(quad.root)
    const bells=trailBells(ctx,play,quad.root),pen=brekkaPen(ctx,play)
    play.phase='outro'
    bells(1/30);pen.update(1/30)
    assert.equal(root.getObjectByName('Creatures · bell')!.visible,!onTrail)
    assert.equal(root.getObjectByName('Bjalla 1')!.visible,onTrail)
  }
})

test('a ride that goes on later has its bells in the rack already',()=>{
  const root=new Group(),saved=JSON.stringify({target:3,score:3,best:0})
  const play=new TrailDrive('quad',bike,makeTune(bike),true,{getItem:()=>saved,setItem(){}})
  const quad=makeTrailVehicle('quad',bike,makeTune(bike),ground)
  root.add(quad.root)
  const bells=trailBells({root,ground,light:'day',motion:true} as unknown as FieldContext,play,quad.root)
  bells(1/60)
  const home=[1,2,3,4,5].map(i=>root.getObjectByName('Bjalla '+i)!.parent===root)
  assert.deepEqual(home,[false,false,false,true,true])
})

test('the bell of the quad itself swings when it is rung, and hangs still again',()=>{
  const root=new Group(),play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  const quad=makeTrailVehicle('quad',bike,makeTune(bike),ground)
  root.add(quad.root)
  const bells=trailBells({root,ground,light:'day',motion:true} as unknown as FieldContext,play,quad.root)
  const own=quad.root.getObjectByName('Bjalla fjórhjólsins')!
  bells(1/30)
  assert.equal(own.rotation.z,0)
  let far=0
  bells(1/30,true)
  for(let i=0;i<90;i++){bells(1/30);far=Math.max(far,Math.abs(own.rotation.z))}
  assert.ok(far>.7,'it swings '+far.toFixed(2))
  assert.ok(Math.abs(own.rotation.z)<.02)
})

test('the pen at Brekka stands clear of the way with its three sheep, and the lens ends before Kolla',()=>{
  const root=new Group(),play=new TrailDrive('quad',bike,makeTune(bike),false,{getItem:()=>null,setItem(){}})
  const pen=brekkaPen({root,ground,track:road624,light:'day',motion:true} as unknown as FieldContext,play)
  const fence=new Box3().setFromObject(root.getObjectByName('Réttin á Brekku')!),middle=fence.getCenter(new Vector3())
  const clear=play.route.path.reduce((d,p)=>Math.min(d,Math.hypot(Math.max(fence.min.x-p.x,0,p.x-fence.max.x),Math.max(fence.min.z-p.z,0,p.z-fence.max.z))),Infinity)
  assert.ok(clear>1.2,'the way passes it at '+clear.toFixed(1)+' m')
  play.advance()
  while(play.phase==='drive')play.update(1/30,gas)
  const {run}=play,eye=new Vector3(),aim=new Vector3(),ride=new Vector3(run.x-6*Math.sin(run.yaw),ground(run.x,run.z)+2.6,run.z+6*Math.cos(run.yaw))
  let near=Infinity
  for(let i=0;i<30*7.8;i++) {
    play.time+=1/30
    pen.update(1/30)
    pen.lens(eye.copy(ride),aim.set(run.x,ride.y-1.6,run.z),55)
    near=Math.min(near,Math.hypot(eye.x-run.x,eye.z-run.z))
    assert.ok(eye.y-ground(eye.x,eye.z)>1.1)
  }
  assert.ok(near>3.5,'the quad comes as near as '+near.toFixed(1)+' m to the lens')
  assert.ok(Math.hypot(eye.x-middle.x,eye.z-middle.z)<7)
  assert.ok(Math.hypot(pen.floor.x-middle.x,pen.floor.z-middle.z)>6)
})
