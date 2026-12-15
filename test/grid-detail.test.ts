import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, InstancedMesh, Mesh, ShaderLib, Uniform, type MeshStandardMaterial, type WebGLRenderer } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { GridDetail, blocksDriver } from '../src/grid-detail'
import { applyDriverPlate, plateNames, plateOptions, plateStyle, setPlateSeed } from '../src/plates'
import { Race, localGridSize } from '../src/race'
import { roadSurface } from '../src/road-surface'
import { makeSpray } from '../src/spray'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const track = racingTracks[0], car = cars[0]
const grid = () => new Race(track, car, makeTune(car), false, 'pro', 0, false, undefined, undefined, false, localGridSize)

test('local grids reserve the player plate and deal distinct names without changing the garage', t => {
  t.after(() => setPlateSeed(0))
  const hraun = racingTracks.find(t => t.id === 'hraun')!
  const saebol = racingTracks.find(t => t.id === 'saebol')!
  for (const [seed, name] of [[0, 'Jói Afi'], [624, 'AB 624'], [97, 'rAkUr']] as const) {
    setPlateSeed(seed)
    applyDriverPlate(car.id, name, 'champion')
    const before = {...plateNames}
    for (const course of [hraun, saebol]) {
      const race = new Race(course, car, makeTune(car), false, 'rookie', 0, true)
      const {plates} = new GridDetail(race)
      assert.equal(plates[0], name)
      assert.equal(new Set(plates.map(s => s.toLowerCase())).size, localGridSize)
      assert.ok(plates.slice(1).every(s => plateOptions.includes(s)))
      // Fill gaps only after reserving each car's first choice.
      const first = new Set([name.toLowerCase()])
      for (const [seat, driver] of race.racers.entries()) {
        const preferred = before[driver.car.id]
        if (!first.has(preferred.toLowerCase())) assert.equal(plates[seat], preferred)
        first.add(preferred.toLowerCase())
      }
    }
    // Repeated models in a saved Cup still have one plate per seat.
    const rivals = Array(localGridSize - 1).fill(car)
    const round = (course: typeof track) => new GridDetail(new Race(course, car, makeTune(car), false, 'pro', 0, true, rivals))
    const field = round(hraun)
    assert.deepEqual(field.plates, round(saebol).plates)
    assert.equal(new Set(field.plates.map(s => s.toLowerCase())).size, localGridSize)
    field.rival(car, 1)
    assert.deepEqual(plateNames, before)
    assert.equal(plateStyle(car.id), 'champion')
  }
})

test('a full grid keeps local lights, independent animated parts and shared distant geometry', () => {
  // Resumed Cups may still contain two independent seats in the same model.
  const rivals = grid().racers.slice(1).map(r=>r.car)
  rivals[1] = rivals[0]
  const race = new Race(track, car, makeTune(car), false, 'pro', 0, false, rivals)
  const plates = {...plateNames}
  const detail = new GridDetail(race)
  const models = race.racers.map((r, i) => i ? detail.rival(r.car, i) : makeVehicle(car, makeTune(car)))
  assert.deepEqual(plateNames, plates)
  const shells = new Map<string,Mesh>()
  for (const [i, model] of models.entries()) {
    const r = race.racers[i]
    const pose = track.at(r.distance)
    model.root.position.copy(pose.position).addScaledVector(pose.right,r.lateral)
    if (!i) continue
    const shell = model.root.getObjectByName('Distant rival')
    assert.ok(shell instanceof Mesh)
    const shared = shells.get(r.car.id)
    if (shared) {
      assert.equal(shell.geometry, shared.geometry)
      assert.notEqual(shell.material, shared.material)
      const a = model.root.getObjectByName('Tire'), b = shared.parent!.getObjectByName('Tire')
      assert.ok(a instanceof Mesh && b instanceof Mesh)
      assert.equal(a.geometry,b.geometry)
      for (const name of ['Rear wiper', 'Driver and steering wheel']) {
        const own = model.root.getObjectByName(name), other = shared.parent!.getObjectByName(name)
        if (own instanceof Mesh && other instanceof Mesh) assert.notEqual(own.geometry, other.geometry)
      }
    }
    shell.geometry.computeBoundingBox()
    assert.ok(shell.geometry.boundingBox.min.y < .01)
    if (isTractor(r.car)) assert.ok(shell.geometry.boundingBox.max.y > 2)
    shells.set(r.car.id,shell)
  }
  assert.equal(shells.size, localGridSize-2)
  assert.deepEqual(detail.follow(models).map(m=>models.indexOf(m)), [0,11,10,9])
  detail.lineUp(models)
  assert.equal(detail.vapour(race).racers[1],race.racers[11])
  assert.equal(models[1].root.getObjectByName('Racing detail')!.visible,false)
  assert.equal(models[1].root.getObjectByName('Distant rival')!.visible,true)
  models[1].root.position.copy(models[0].root.position)
  models[11].root.visible=false
  assert.deepEqual(detail.follow(models).map(m=>models.indexOf(m)), [0,1,10,9])
  assert.equal(detail.vapour(race).racers[1],race.racers[11], 'the exhaust bank stays with its original seat')
  assert.equal(models[1].root.getObjectByName('Racing detail')!.visible,true)
  assert.equal(models[1].root.getObjectByName('Distant rival')!.visible,false)

  const spray=makeSpray(track,'rain')
  race.countdown=0
  for (let step=0; step<18; step++) {
    for (const [i,r] of race.racers.entries()) if(i===11) {
      r.speed=25
      r.distance+=r.speed/60
    }
    if (step===5) {
      models[11].root.visible=true
      detail.follow(models)
    }
    spray.update(1/60,race,true,models,detail.nearby)
    const layer=spray.root.getObjectByName('Wheel effect CHIP') as Mesh
    if (step<=5) assert.equal(layer.visible,false,'rejoining cannot draw a trail across the old gap')
    if (step===17) assert.ok(layer.visible,'last grid seat can throw spray')
  }
  spray.reset()
  assert.ok(spray.root.children.every(c=>!c.visible))
})

test('the launch chalk tracks all mirrored seats, then stays put as the race starts', () => {
  const race=grid()
  const surface=roadSurface(track,new Uniform(0),'day')
  const shader={...ShaderLib.standard,uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  surface.material.onBeforeCompile(shader,{} as WebGLRenderer)
  const slots=shader.uniforms.gridSlots.value as Float32Array
  assert.equal(slots.length,2*localGridSize)
  for(const seed of [0,1]) {
    race.seedGrid(seed)
    surface.markGrid(race.racers)
    for (const [i,r] of [...race.racers.slice(1),race.player].entries()) {
      assert.equal(slots[i*2],Math.fround(r.lateral))
      assert.equal(slots[i*2+1],Math.fround(r.distance))
    }
  }
  const original=slots.slice()
  race.player.distance+=100
  assert.deepEqual(slots,original)
  surface.markGrid(race.racers.slice(0,4))
  assert.ok(slots.every(v=>v===0))
})

test('each car can show a shield in a full field at the same time', () => {
  const race=grid()
  const powers=new TrackPowers(track,'day')
  for (const state of race.items.states) state.shield=1
  powers.update(race,race,true)
  const guards=powers.root.getObjectByName('Blue guard') as InstancedMesh
  assert.equal(guards.count,localGridSize)
  powers.update(race,race,false,false,true)
  assert.equal(guards.count,localGridSize-1)
})


test('the follow lens rejects an overtaken truck but keeps nearby passing traffic and other switchbacks',()=>{
  const eye=new Vector3(0,2.7,6.5), focus=new Vector3()
  assert.ok(blocksDriver(eye,focus,new Vector3(.25,0,6.5),true))
  assert.ok(blocksDriver(eye,focus,new Vector3(.1,0,4),false))
  for(const [x,y,z] of [[0,0,-3],[2,0,4],[0,-6,4],[0,5,3],[0,0,10]]) {
    assert.equal(blocksDriver(eye,focus,new Vector3(x,y,z),true),false)
  }
})
