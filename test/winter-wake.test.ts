import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { activateGraphics, tiers } from '../src/graphics'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { fitRoadDust } from '../src/road-dust'
import { applySkyLighting, type SkyLight } from '../src/sky'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'
import { lightVolumes, volumeSky } from '../src/volume-atlas'

const farm = tracks.find(t => t.id === 'brekka')!
const runway = tracks.find(t => t.id === 'airport')!
const car = cars.find(c => c.id === 'cx30')!
test.afterEach(() => activateGraphics({quality:'low'}))

// Many particles below High shading: the wheel pools, which a race on High no longer fills (air-field.ts).
const pools = () => activateGraphics({quality:'low',graphics:{particles:'high'}})

function drive(winter:boolean, track=farm, light:SkyLight='day', lateral=0, start=160, frames=24) {
  const race = new Race(track,car,makeTune(car),false,'club',1)
  race.countdown = 0
  race.player.speed = 30
  race.player.lateral = lateral
  const spray = makeSpray(track,light,true,undefined,winter)
  const layers = spray.root.children.filter(o => o instanceof T.Mesh) as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[]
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

test('dry gravel sculpts powder using the original pools and a repeatable emission sequence', () => {
  pools()
  const dry = drive(false), snowy = drive(true)
  assert.equal(snowy.cloud.material.defines.POWDER,1)
  assert.equal(snowy.records.length,4)
  assert.deepEqual(snowy.records.map(a => a.length),dry.records.map(a => a.length))
  const shade = snowy.cloud.geometry.getAttribute('shade')
  assert.ok(snowy.cloud.geometry.instanceCount > 10)
  // Snow is a cool white, dust a warm grey, and darker.
  const tone = ({geometry}:typeof dry.cloud) => {
    const each = geometry.getAttribute('shade'), sum = [0,0,0]
    for (let i=0; i<geometry.instanceCount; i++) for (let j=0; j<3; j++) sum[j] += each.getComponent(i,j)/geometry.instanceCount
    return sum
  }
  const snow = tone(snowy.cloud), dust = tone(dry.cloud)
  assert.ok(snow[2] > snow[0] && dust[0] > dust[2] && snow[1] > 1.5*dust[1], snow + ' ' + dust)
  assert.ok(shade.getW(0) < dry.cloud.geometry.getAttribute('shade').getW(0))
  assert.deepEqual(snowy.retry(),snowy.records)
  const deck = drive(true,road624,'day',0,bridge-1,7)
  assert.equal(deck.cloud.geometry.instanceCount,0)
})

test('the packed line throws a thinner plume, tinted by the sky', () => {
  pools()
  const track = tracks.find(t => t.id === 'alfadalur')!
  const plume = (lateral:number, sky:SkyLight) => {
    const {geometry} = drive(true,track,sky,lateral,110).cloud
    const shade = geometry.getAttribute('shade')
    let opacity = 0
    for (let i=0; i<geometry.instanceCount; i++) opacity += shade.getW(i)
    return opacity/geometry.instanceCount
  }
  assert.ok(plume(2.7,'day') < plume(0,'day'))
  // The sky colours it through the light the volumes stand in.
  const lit = (sky:SkyLight) => {
    const scene = new T.Scene()
    applySkyLighting(scene,track,sky,true)
    lightVolumes(scene)
    return volumeSky.volumeKey.value.clone().add(volumeSky.volumeDome.value)
  }
  const day=lit('day'), sunset=lit('sunset'), night=lit('aurora')
  assert.ok(sunset.r > sunset.b && night.b > night.r)
  assert.ok(night.b < day.b)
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
    const amount = fitRoadDust(model,farm,wet,winter,wet ? 'rain' : 'day')
    function compile(name:string) {
      const mesh = model.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
      const shader = {...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
      mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      return {key:mesh.material.customProgramCacheKey(),u:shader.uniforms}
    }
    const tire = compile('Tire'), body = compile('Bodywork')
    assert.equal(tire.u.treadDust,amount.film)
    assert.equal(body.u.grimeLoad.value,amount.load)
    return {key:tire.key, hue:tire.u.treadPigment.value as T.Color, tone:body.u.grimeTone.value as T.Color}
  }
  for (const particles of tiers) {
    activateGraphics({quality:'low',graphics:{particles,shader:particles==='high'?'low':'high'}})
    assert.deepEqual(read(true,true),read(true,false))
    const cold=read(false,true), warm=read(false,false)
    if (particles !== 'high') assert.deepEqual(cold,warm)
    else {
      assert.notEqual(cold.key,warm.key)
      assert.ok(cold.hue.b > cold.hue.r && cold.hue.b > warm.hue.b)
      assert.ok(cold.tone.b > cold.tone.r && warm.tone.r > warm.tone.b)
    }
  }
})
