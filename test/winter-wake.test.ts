import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { activateGraphics, tiers } from '../src/graphics'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { fitRoadDust } from '../src/road-dust'
import type { SkyLight } from '../src/sky'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const farm = tracks.find(t => t.id === 'brekka')!
const runway = tracks.find(t => t.id === 'airport')!
const car = cars.find(c => c.id === 'cx30')!
test.afterEach(() => activateGraphics({quality:'low'}))

function drive(winter:boolean, track=farm, light:SkyLight='day', lateral=0, start=160, frames=24) {
  const race = new Race(track,car,makeTune(car),false,'club',1)
  race.countdown = 0
  race.player.speed = 30
  race.player.lateral = lateral
  const spray = makeSpray(track,light,true,undefined,winter)
  const layers = spray.root.children as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[]
  const cloud = layers.find(layer => layer.material.defines.CLOUD)!
  function run() {
    for (let i=0; i<=frames; i++) {
      race.player.distance = start + i * .5
      spray.update(1/60,race)
    }
    return layers.map(({geometry}) => {
      const birth = geometry.getAttribute('birth') as T.InterleavedBufferAttribute
      return birth.data.array.slice(0,geometry.instanceCount * 16)
    })
  }
  return {cloud,records:run(),retry(){spray.reset();return run()}}
}

test('dry High gravel sculpts powder using the original pools and a repeatable emission sequence', () => {
  activateGraphics({quality:'high'})
  const dry = drive(false), snowy = drive(true)
  assert.equal(snowy.cloud.material.defines.POWDER,1)
  assert.equal(snowy.records.length,4)
  assert.deepEqual(snowy.records.map(a => a.length),dry.records.map(a => a.length))
  const color = snowy.cloud.geometry.getAttribute('shade')
  assert.ok(snowy.cloud.geometry.instanceCount > 10)
  assert.ok(color.getZ(0) > color.getX(0))
  assert.ok(color.getW(0) < dry.cloud.geometry.getAttribute('shade').getW(0))
  assert.deepEqual(snowy.retry(),snowy.records)
  const deck = drive(true,road624,'day',0,bridge-1,7)
  assert.equal(deck.cloud.geometry.instanceCount,0)
})

test('the packed line throws a thinner plume, tinted by the sky', () => {
  activateGraphics({quality:'high'})
  const track = tracks.find(t => t.id === 'alfadalur')!
  const plume = (lateral:number, sky:SkyLight) => {
    const {geometry} = drive(true,track,sky,lateral,110).cloud
    const shade = geometry.getAttribute('shade')
    let opacity = 0
    for (let i=0; i<geometry.instanceCount; i++) opacity += shade.getW(i)
    return {opacity:opacity/geometry.instanceCount, blue:shade.getZ(0), red:shade.getX(0)}
  }
  const crown=plume(0,'day'), sunset=plume(0,'sunset'), night=plume(0,'aurora')
  assert.ok(plume(2.7,'day').opacity < crown.opacity)
  assert.ok(sunset.red > sunset.blue && night.blue > night.red)
  assert.ok(night.blue < crown.blue)
})

test('rain, runway and lower particle settings preserve the original spray records', () => {
  for (const quality of tiers) {
    activateGraphics({quality})
    for (const [track,sky] of [[farm,'rain'],[runway,'aurora'],[farm,'day']] as const) {
      if (quality === 'high' && track === farm && sky === 'day') continue
      const cold = drive(true,track,sky)
      assert.equal(cold.cloud.material.defines.POWDER,undefined)
      assert.deepEqual(cold.records,drive(false,track,sky).records)
    }
  }
})

test('snow fills grooves and sills only on dry gravel at High particle detail', () => {
  const read = (wet:boolean,winter:boolean) => {
    const model = makeVehicle(car,makeTune(car))
    const amount = fitRoadDust(model,farm,new T.Texture(),wet,winter)
    function compile(name:string) {
      const mesh = model.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
      const shader = {...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
      mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      return {key:mesh.material.customProgramCacheKey(),u:shader.uniforms}
    }
    const tire = compile('Tire'), body = compile('Bodywork')
    assert.equal(tire.u.treadDust,amount)
    assert.equal(body.u.dustAmount,amount)
    return {key:tire.key, hue:tire.u.treadPigment.value as T.Color, tone:body.u.dustTone.value as T.Vector4}
  }
  for (const particles of tiers) {
    activateGraphics({quality:'low',graphics:{particles,shader:particles==='high'?'low':'high'}})
    assert.deepEqual(read(true,true),read(true,false))
    const cold=read(false,true), warm=read(false,false)
    if (particles !== 'high') assert.deepEqual(cold,warm)
    else {
      assert.notEqual(cold.key,warm.key)
      assert.ok(cold.hue.b > cold.hue.r && cold.hue.b > warm.hue.b)
      assert.ok(cold.tone.z > cold.tone.x && cold.tone.w < warm.tone.w)
    }
  }
})
