import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { fieldSpray } from '../src/field-spray'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { makeVehicle } from '../src/vehicle'

type Surface=Pick<ReturnType<typeof terrainFor>,'stripOffset'|'nearbyRoad'|'wet'|'inYard'>
type Layer=T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
const ground=(x:number,z:number)=>2+.05*x-.02*z
function vehicle(id:string) {
  const car=cars.find(c=>c.id===id)!
  return makeVehicle(car,makeTune(car))
}

function rig(patch:Partial<Surface>={},light:'day'|'sunset'|'aurora'='day') {
  const root=new T.Group()
  const nearbyRoad=patch.nearbyRoad??(()=>0)
  const land={stripOffset:()=>100,nearbyRoad,wet:()=>false,inYard:()=>false,...patch,
    roadEdge:(x:number,z:number)=>nearbyRoad(x,z)-3.6}
  const tick=fieldSpray({root,track:road624,ground,light,winter:false},land)
  assert.ok(tick)
  const car=vehicle('cx30')
  tick(0,car,0)
  // Particle layers only. The tread-print ring keeps its prints for half
  // a minute, through recoveries and swaps (test/field-spray.test.ts).
  const layers=(root.children as Layer[]).filter(layer=>layer.name!=='Wheel effect PRINT')
  const move=(steps:number,speed=20,hz=20)=>{
    for(let i=0;i<steps;i++) {
      car.root.translateZ(-speed/hz)
      tick(1/hz,car,speed)
    }
  }
  return {tick,car,layers,move}
}

function clear(layers:Layer[]) {
  for(const layer of layers) {
    assert.equal(layer.visible,false)
    assert.equal(layer.geometry.instanceCount,0)
  }
}

test('Dry summer gravel throws dust and chips from both rear treads on a slope',()=>{
  for(const light of ['day','sunset','aurora'] as const) {
    const {layers,car,move}=rig({},light)
    assert.deepEqual(layers.map(l=>l.name),['Wheel effect CLOUD','Wheel effect CHIP'])
    const tyre=car.axles.rearTyre!
    move(5)
    for(const layer of layers) {
      assert.ok(layer.visible)
      const {birth,shade,shape}=layer.geometry.attributes
      const sides=new Set<number>()
      for(let i=0;i<layer.geometry.instanceCount;i++) {
        const x=birth.getX(i),z=birth.getZ(i)
        sides.add(Math.sign(x))
        assert.ok(Math.abs(Math.abs(x)-tyre.x)<=tyre.width*.5)
        assert.ok(z<=car.axles.rear && z>=car.axles.rear-5)
        assert.ok(Math.abs(birth.getY(i)-ground(x,z))<.06)
        assert.ok(shade.getW(i)>0 && shape.getW(i)>=0)
      }
      assert.equal(sides.size,2)
    }
  }
})

test('Each tyre independently leaves the gravel for grass, runway, water or yard',()=>{
  for(const patch of [
    {nearbyRoad:(x:number)=>x<0?15:0}, {stripOffset:(x:number)=>x<0?-5:100},
    {wet:(x:number)=>x<0}, {inYard:(x:number)=>x<0},
  ]) {
    const {layers,move}=rig(patch)
    move(5)
    for(const {geometry} of layers) {
      assert.ok(geometry.instanceCount>0)
      for(let i=0;i<geometry.instanceCount;i++) assert.ok(geometry.attributes.birth.getX(i)>0)
    }
  }
})

test('A gap in the gravel gets no new particles, and both layers resume on the far side',()=>{
  const {layers,move}=rig({nearbyRoad:(_,z)=>z< -2 && z> -8?15:0})
  move(3)
  assert.ok(layers.every(l=>l.visible))
  move(6)
  for(const {geometry} of layers) {
    for(let i=0;i<geometry.instanceCount;i++) assert.ok(geometry.attributes.birth.getZ(i)>=-2)
  }
  move(5)
  for(const {geometry} of layers) {
    const zs=Array.from({length:geometry.instanceCount},(_,i)=>geometry.attributes.birth.getZ(i))
    assert.ok(zs.some(z=>z<=-8))
    assert.ok(zs.every(z=>z>=-2 || z<=-8))
  }
})

test('The gravel edge follows the actual taper into the narrow crossing',()=>{
  const land=terrainFor(road624)
  for(const [at,half] of [[bridge-100,3.6],[bridge-29,2.65],[bridge,1.7]]) {
    const {position,right}=road624.at(at)
    for(const side of [-1,1]) {
      const point=position.clone().addScaledVector(right,side*half)
      assert.ok(Math.abs(land.roadEdge(point.x,point.z))<.055)
    }
  }
})

test('The deck over Áin stays clear even on the centreline of 624',()=>{
  const {tick,car,layers,move}=rig()
  const {position,forward}=road624.at(bridge)
  car.root.position.copy(position)
  car.root.rotation.y=Math.atan2(-forward.x,-forward.z)
  tick(0,car,0,true)
  move(5)
  assert.ok(Math.abs(position.distanceTo(car.root.position)-5)<1e-4)
  clear(layers)
  // The wheels should start throwing grit again beyond the deck joint.
  move(3)
  assert.ok(Math.abs(position.distanceTo(car.root.position)-8)<1e-4)
  assert.ok(layers.every(layer=>layer.visible))
})

test('Dry emissions depend on distance above 4 m/s and freeze on pause',()=>{
  const run=(hz:number)=>{
    const {tick,car,layers,move}=rig()
    move(hz,4,hz)
    clear(layers)
    move(hz/2,12,hz)
    const counts=layers.map(l=>l.geometry.instanceCount)
    assert.ok(counts.every(n=>n>0))
    const age=layers[0].material.uniforms.seconds.value
    tick(0,car,12)
    assert.equal(layers[0].material.uniforms.seconds.value,age)
    assert.deepEqual(layers.map(l=>l.geometry.instanceCount),counts)
    return counts
  }
  assert.deepEqual(run(20),run(120))
})

test('Reverse throws dust along the reverse path, and recovery, jumps and swaps clear it',()=>{
  const {tick,car,layers,move}=rig()
  move(12,-8)
  for(const {geometry} of layers) {
    assert.ok(geometry.instanceCount>0)
    for(let i=0;i<geometry.instanceCount;i++) assert.ok(geometry.attributes.birth.getZ(i)>car.axles.rear)
  }
  assert.ok(layers[0].geometry.attributes.motion.getZ(0)>0)
  tick(.05,car,0,true)
  clear(layers)
  move(5)
  assert.ok(layers.every(l=>l.visible))
  car.root.position.z+=100
  tick(.05,car,20)
  clear(layers)
  move(5)
  assert.ok(layers.every(l=>l.visible))
  const tractor=vehicle('massey')
  tractor.root.position.copy(car.root.position)
  tick(.05,tractor,10)
  clear(layers)
})

test('The fixed dust and stone buffers empty at rest',()=>{
  const {layers,move}=rig()
  const buffers=layers.map(l=>l.geometry.attributes.birth.array)
  move(127,13)
  assert.equal(layers.length,2)
  for(const [i,layer] of layers.entries()) {
    const capacity=[96,160][i]
    assert.equal(layer.geometry.attributes.birth.array,buffers[i])
    assert.equal(layer.geometry.attributes.birth.count,capacity)
    assert.ok(layer.geometry.instanceCount<=capacity && layer.visible)
  }
  move(30,0)
  clear(layers)
})
