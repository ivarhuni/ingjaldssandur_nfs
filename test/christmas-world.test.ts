import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive, christmasStops } from '../src/christmas-drive'
import { ChristmasWorld } from '../src/christmas-world'
import { treeLocation } from '../src/christmas-world-sites'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'

const land=terrainFor(road624)
const ground=drivingSurface(road624)
const mazda=cars.find(c=>c.id==='cx30')!

function fixture(motion=true) {
  const root=new T.Group()
  const play=new ChristmasDrive(false,undefined,undefined,32)
  const run=new RoamDrive(land,mazda,makeTune(mazda))
  play.place(run)
  const world=new ChristmasWorld({root,ground,track:road624,light:'aurora',motion},play)
  world.update(0,run)
  const node=(label:string,parent:T.Object3D=root)=>{
    const obj=parent.getObjectByName('Jólaljós · '+label)
    assert.ok(obj,label)
    return obj
  }
  const circuit=(name:string)=>{
    const bulbs=node('bulbs',node(name))
    assert.ok(bulbs instanceof T.Mesh&&bulbs.material instanceof T.ShaderMaterial)
    assert.ok(bulbs.geometry instanceof T.InstancedBufferGeometry)
    return {bulbs,power:bulbs.material.uniforms.power,clock:bulbs.material.uniforms.clock}
  }
  return {play,world,run,root,node,circuit}
}

test('guide stars trace all four 624 legs, with the pickup footprint on the snow',()=>{
  const {play,world,root,node,run}=fixture()
  for(const stop of christmasStops) {
    play.phase='drive'
    play.arrival=0
    world.update(1/60,run)
    const route=node(stop.name)
    assert.equal(route.children.length,play.stars.length)
    for(const [i,star] of play.stars.entries()) {
      play.target=i
      world.update(1/60,star)
      const gate=route.children[i]
      assert.ok(gate.visible&&route.visible)
      assert.ok(route.children.filter(m=>m.visible).length<=6)
      const p=node('star',gate).position
      assert.ok(Math.hypot(p.x-star.x,p.z-star.z)<.001)
      assert.ok(p.y-ground(p.x,p.z)>1)
      if(star.bonus) {
        const ring=node('target',gate)
        assert.ok(ring instanceof T.Mesh)
        const xyz=ring.geometry.getAttribute('position')
        for(let j=0;j<xyz.count;j+=2) {
          const x=xyz.getX(j),z=xyz.getZ(j)
          assert.ok(Math.abs(Math.hypot(x-star.x,z-star.z)-star.radius)<.001)
          assert.ok(Math.abs(xyz.getY(j)-ground(x,z)-.07)<.001)
        }
      }
    }
    play.phase='game'
    world.update(.016,stop)
    assert.equal(route.visible,false)
    play.light(run)
  }
  world.update(2,run)
  root.traverse(o=>{
    if(o instanceof T.Mesh) {
      const g:T.BufferGeometry=o.geometry
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),o.name)
    }
    if(o instanceof T.InstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite),o.name)
  })
  world.dispose()
  assert.equal(root.children.length,1)
  assert.equal(root.children[0].visible,false)
})

test('the passenger call enlarges a blue star and collection carries it from the correct position',()=>{
  const {play,run,world,node}=fixture()
  play.phase='drive'
  const i=play.stars.findIndex(g=>g.bonus)
  assert.ok(i>0)
  play.target=i
  const goal=play.goal
  const token=node('star',node(play.stop.name).children[i])
  const input={throttle:1,steer:0,brake:0,handbrake:false,reset:false,clutch:0,
    boost:false,shiftUp:false,shiftDown:false,item:true}
  const step=(distance:number)=>{
    run.x=goal.x-distance*Math.sin(goal.yaw)
    run.z=goal.z+distance*Math.cos(goal.yaw)
    run.recovered=false
    play.update(1/60,run,input)
    world.update(1/60,run)
  }
  const resting=token.scale.x
  step(35)
  assert.equal(play.called,true)
  assert.ok(token.scale.x>resting)
  step(12)
  assert.equal(play.spark,1)
  const stars=node('stardust')
  assert.ok(stars.visible&&stars instanceof T.InstancedMesh)
  const m=new T.Matrix4()
  stars.getMatrixAt(0,m)
  assert.ok(Math.abs(m.elements[12]+run.x-goal.x)<.001)
  assert.ok(Math.abs(m.elements[14]+run.z-goal.z)<.001)
  play.spark=.88
  world.update(.108,run)
  stars.getMatrixAt(0,m)
  assert.ok(Math.abs(Math.hypot(m.elements[12],m.elements[14])-6)<.001)
})

test('each stop switches on its own circuit, then Sæból crowns the festival tree',()=>{
  const {play,world,circuit,node,run}=fixture()
  assert.equal(circuit('brekka').power.value,1)
  for(const name of ['hraun','vonarland','astun','saebol']) {
    play.phase='game'
    play.place(run)
    world.update(.1,run)
    const {bulbs,power}=circuit(name)
    assert.ok(node(name).visible)
    assert.equal(bulbs.visible,false)
    play.light(run)
    world.update(.4,run)
    assert.ok(bulbs.visible&&power.value>0&&power.value<1)
    world.update(1.8,run)
    assert.equal(power.value,1)
  }
  const crown=node('star',node('saebol'))
  assert.ok(Math.abs(crown.position.x-treeLocation.x)<.001)
  assert.ok(Math.abs(crown.position.z-treeLocation.z)<.001)
  assert.ok(crown.position.y-ground(treeLocation.x,treeLocation.z)>9)
  assert.ok(node('stardust').visible)
})

test('reduced motion freezes the lights, skips flying crystals and completes the reveal immediately',()=>{
  const {play,world,run,root,circuit}=fixture(false)
  assert.equal(root.getObjectByName('Jólaljós · snow'),undefined)
  assert.equal(root.getObjectByName('Jólaljós · stardust'),undefined)
  play.phase='game'
  play.light(run)
  world.update(1/60,run)
  assert.equal(circuit('hraun').power.value,1)
  play.spark=1
  world.update(3,run)
  assert.equal(circuit('hraun').clock.value,0)
})
