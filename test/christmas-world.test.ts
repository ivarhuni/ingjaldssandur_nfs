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
  const play=new ChristmasDrive(false)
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

test('lanterns and arches trace all four 624 legs, one arch ahead at a time and nothing in the air',()=>{
  const {play,world,root,node,run}=fixture()
  for(const stop of christmasStops) {
    play.phase='drive'
    play.arrival=0
    world.update(1/60,run)
    const route=node(stop.name)
    assert.equal(route.children.length,play.posts.length)
    assert.equal(route.getObjectByName('Jólaljós · star'),undefined)
    for(const [i,post] of play.posts.entries()) {
      play.target=i
      world.update(1/60,post)
      assert.ok(route.children[i].visible&&route.visible)
      const seen=route.children.filter(m=>m.visible)
      assert.ok(seen.length<=6)
      assert.ok(route.children.filter((m,j)=>j>=i&&m.visible&&m.name.endsWith('arch')).length<=1)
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

test('the lights of a house follow the held pedal, bulb after bulb, and wait where he lets go',()=>{
  const {play,world,run,circuit,node}=fixture()
  play.phase='game'
  play.place(run)
  const {power,bulbs}=circuit('hraun')
  for(const glow of [.25,.5,.75]) {
    play.glow=glow
    for(let i=0;i<60;i++)world.update(1/60,run)
    assert.equal(power.value,glow)
    assert.ok(bulbs.visible)
    assert.ok(!node('vonarland').visible||!circuit('vonarland').bulbs.visible)
  }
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
  play.phase='finale'
  world.update(.5,run)
  assert.ok(node('stardust').visible)
  for(let i=0;i<30;i++)world.update(.1,run)
  assert.equal(node('stardust').visible,false,'the spiral rises once')
})

test('reduced motion freezes the lights, skips flying crystals and completes the reveal immediately',()=>{
  const {play,world,run,root,circuit}=fixture(false)
  assert.equal(root.getObjectByName('Jólaljós · snow'),undefined)
  assert.equal(root.getObjectByName('Jólaljós · stardust'),undefined)
  play.phase='game'
  play.light(run)
  world.update(1/60,run)
  assert.equal(circuit('hraun').power.value,1)
  world.update(3,run)
  assert.equal(circuit('hraun').clock.value,0)
})

test('no lantern, arch or house paints a patch of light on the snow',()=>{
  const {root}=fixture()
  root.traverse(o=>assert.equal(o.userData.glows?.length??0,0,o.name))
})
