import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { localGridSize, Race } from '../src/race'
import { fordDepth, fordLip, fordShore } from '../src/race-ford-depth'
import { makeFords } from '../src/race-fords'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

const brekka = racingTracks.find(t => t.id === 'brekka')!
const {start,end} = raceStunts(brekka).fords[0]

test('both banks agree with the audio depth across lanes, lap seams and shared timed layouts', () => {
  for (const route of racingTracks) {
    const track = {...route,laps:1}
    const {fords} = raceStunts(track)
    assert.ok(fords.length > 0,track.id)
    for (const ford of fords) for (const lane of [-track.width/2,0,3.7,track.width/2]) {
      const offset = fordShore(lane)
      const depth = (d: number) => fordDepth(track,d+offset,lane)
      assert.equal(depth(ford.start-.1),0)
      assert.ok(Math.abs(depth(ford.start+fordLip*.5)-.5) < .0001)
      assert.equal(depth(ford.start+fordLip+1),1)
      assert.ok(Math.abs(depth(ford.end-fordLip*.5)-.5) < .0001)
      assert.equal(depth(ford.end+.1),0)
      assert.equal(depth(track.length*2+ford.start+6),1)
      assert.equal(depth(ford.end-track.length-6),1)
      assert.equal(fordDepth(track,ford.start+6,track.width),0)
    }
  }
  for (const track of [...tracks,road624]) {
    assert.equal(fordDepth(track,start+10),0)
    assert.equal(makeFords(track,'day').root.children.length,0)
  }
})

test('each current follows the road grade above the original lane, including the winter shores', () => {
  for (const track of racingTracks) {
    const winter = track.id === 'hraun'
    const {root} = makeFords(track,'day',winter)
    const surfaces: T.Mesh<T.BufferGeometry,T.ShaderMaterial>[] = []
    root.traverse(o => { if (o instanceof T.Mesh && o.geometry.hasAttribute('channel')) surfaces.push(o) })
    const {fords} = raceStunts(track)
    assert.equal(surfaces.length,fords.length)
    for (const [i,surface] of surfaces.entries()) {
      assert.equal(surface.material.defines.WINTER,winter)
      assert.equal(surface.material.depthWrite,false)
      assert.equal(surface.material,surfaces[0].material)
      const {channel,position,normal} = surface.geometry.attributes
      for (let j = 0; j < position.count; ++j) {
        assert.ok(normal.getY(j) > .85)
        if (Math.abs(channel.getX(j)) > track.width/2 || channel.getW(j) < fordLip) continue
        const y = track.at(fords[i].start + channel.getY(j)).position.y
        assert.ok(Math.abs(position.getY(j)-y-.1) < .001,track.id+' at '+j)
      }
    }
  }
})

test('the wake carries the raw station and lane for independent inside and outside tyre strikes', () => {
  const car = cars.find(c => c.id==='cx30')!
  const race = new Race(brekka,car,makeTune(car),false,'rookie')
  const water = makeFords(brekka,'day')
  const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  const {wheel,wash} = wake.geometry.attributes
  const bank = brekka.width/2+1.8
  assert.equal(wake.material.uniforms.bankWidth.value,bank)
  race.countdown = 0
  const p = race.player
  p.speed = 42
  p.lateral = .28
  p.distance = brekka.length + start - p.halfLength*.58
  water.update(1/60,race,true)
  assert.equal(wake.geometry.instanceCount,1)
  assert.ok(Math.abs(wash.getZ(0)-p.lateral)<1e-5)
  const front = start+wash.getX(0)+wheel.getY(0)
  assert.ok(Math.abs(front-start)<1e-5)
  assert.ok(fordDepth(brekka,front,wash.getZ(0)-wheel.getX(0))>0)
  assert.equal(fordDepth(brekka,front,wash.getZ(0)+wheel.getX(0)),0)

  // The inside tyre of a sliding car can stay in the current while its
  // centre leaves the shingle. Keep its spray until the tail is clear.
  p.distance += 12
  p.lateral = bank+.3
  p.sideSpeed = 8
  water.update(1/60,race,true)
  assert.equal(wake.geometry.instanceCount,1)
  assert.ok(Math.abs(wheel.getW(0)-p.sideSpeed/p.speed)<1e-5)
  assert.equal(fordDepth(brekka,p.distance,p.lateral),0)
  assert.ok(fordDepth(brekka,p.distance,p.lateral-wheel.getX(0))>0)
  p.lateral += 10
  water.update(1/60,race,true)
  assert.equal(wake.visible,false)
})

test('one reusable spray draw follows player and rivals, including an opponent a lap ahead', () => {
  const car = cars.find(c => c.id==='motorbike')!
  const race = new Race(brekka,car,makeTune(car),false,'rookie')
  const water = makeFords(brekka,'aurora')
  const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  const {geometry:g,material} = wake
  assert.equal(material.forceSinglePass,true)
  assert.equal(wake.visible,false)
  for (const [i,r] of race.racers.entries()) {
    r.distance = start + 8 + 2*i + (i===2 ? brekka.length : 0)
    r.speed = 39
    r.lateral = (i%3-1)*4
  }
  water.update(1/60,race,true)
  assert.equal(g.instanceCount,0,'the countdown leaves the grid dry')
  race.countdown = 0
  water.update(1/60,race,true)
  assert.equal(g.instanceCount,localGridSize)
  const {origin,wheel,wash} = g.attributes
  assert.equal(wheel.getX(0),0,'one motorcycle tyre per axle')
  for (const [i,r] of race.racers.entries()) {
    const {position,right} = brekka.at(r.distance)
    position.addScaledVector(right,r.lateral)
    assert.ok(position.distanceTo(new T.Vector3().fromBufferAttribute(origin,i)) < .001)
    assert.ok(Math.abs(wash.getX(i)+wash.getY(i)-(end-start)) < .001)
  }
  const clock = material.uniforms.seconds.value
  water.update(0,race,true)
  water.update(1/30,race,false)
  assert.equal(material.uniforms.seconds.value,clock)
  assert.equal(material.uniforms.motion.value,0)
  race.player.distance = start-12
  water.update(1/60,race,true)
  assert.equal(g.instanceCount,localGridSize-1,'rivals splash before the player arrives')
  for (const d of race.racers) d.speed = 0
  water.update(1/60,race,true)
  assert.equal(wake.visible,false)
  race.player.distance = end+4
  race.player.speed = 45
  water.update(1/60,race,true)
  assert.equal(g.instanceCount,1,'airborne water outlives the exit lip')
  race.player.distance += 55
  water.update(1/60,race,true)
  assert.equal(g.instanceCount,0)
  water.reset()
  assert.equal(material.uniforms.seconds.value,0)
  assert.equal(wake.visible,false)
  assert.equal(g.attributes.origin,origin)
})
