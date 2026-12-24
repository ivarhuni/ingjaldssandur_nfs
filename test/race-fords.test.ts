import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, holdGraphics } from '../src/graphics'
import { localGridSize, Race } from '../src/race'
import { fordDepth, fordLip, fordShore } from '../src/race-ford-depth'
import { makeFords } from '../src/race-fords'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

// Its first ford is driven through; Brekka's lies under a leap.
const circuit = racingTracks.find(t => t.id === 'astun')!
const {start,end} = raceStunts(circuit).fords[0]

test('both banks agree with the audio depth across lanes, lap seams and shared timed layouts', () => {
  for (const route of racingTracks) {
    const track = {...route,laps:1}
    const {fords, jumps} = raceStunts(track)
    const leapt = fords.filter(f => jumps.some(j => j.start < f.start && j.end > f.end))
    // Whoever leaps over a ford stays dry.
    for (const {start,end} of leapt) assert.equal(fordDepth(track,(start+end)/2),0)
    assert.equal(leapt.length,track.id === 'brekka' ? 1 : 0)
    assert.ok(fords.length > 0,track.id)
    for (const ford of fords) if (!leapt.includes(ford)) for (const lane of [-track.width/2,0,3.7,track.width/2]) {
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
  const race = new Race(circuit,car,makeTune(car),false,'rookie')
  const water = makeFords(circuit,'day')
  const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  const {wheel,wash} = wake.geometry.attributes
  const bank = circuit.width/2+1.8
  assert.equal(wake.material.uniforms.bankWidth.value,bank)
  race.countdown = 0
  const p = race.player
  p.speed = 42
  p.lateral = .28
  p.distance = circuit.length + start - p.halfLength*.58
  water.update(1/60,race,true)
  assert.equal(wake.geometry.instanceCount,1)
  assert.ok(Math.abs(wash.getZ(0)-p.lateral)<1e-5)
  const front = start+wash.getX(0)+wheel.getY(0)
  assert.ok(Math.abs(front-start)<1e-5)
  assert.ok(fordDepth(circuit,front,wash.getZ(0)-wheel.getX(0))>0)
  assert.equal(fordDepth(circuit,front,wash.getZ(0)+wheel.getX(0)),0)

  // The inside tyre of a sliding car can stay in the current while its
  // centre leaves the shingle. Keep its spray until the tail is clear.
  p.distance += 12
  p.lateral = bank+.3
  p.sideSpeed = 8
  water.update(1/60,race,true)
  assert.equal(wake.geometry.instanceCount,1)
  assert.ok(Math.abs(wheel.getW(0)-p.sideSpeed/p.speed)<1e-5)
  assert.equal(fordDepth(circuit,p.distance,p.lateral),0)
  assert.ok(fordDepth(circuit,p.distance,p.lateral-wheel.getX(0))>0)
  p.lateral += 10
  water.update(1/60,race,true)
  assert.equal(wake.visible,false)
})

test('one reusable spray draw follows player and rivals, including an opponent a lap ahead', () => {
  const car = cars.find(c => c.id==='motorbike')!
  const race = new Race(circuit,car,makeTune(car),false,'rookie')
  const water = makeFords(circuit,'aurora')
  const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  const {geometry:g,material} = wake
  assert.equal(material.forceSinglePass,true)
  assert.equal(wake.visible,false)
  for (const [i,r] of race.racers.entries()) {
    r.distance = start + 8 + 2*i + (i===2 ? circuit.length : 0)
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
    const {position,right} = circuit.at(r.distance)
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

// High throws its drops one by one: test/ford-splash.test.ts.
test('the fixed spray pool carries complete flights from the lip back to the water at every tier', t => {
  t.after(holdGraphics())
  for (const [quality,count] of [['low',388],['medium',582],['high',0]] as const) {
    activateGraphics({quality})
    const water = makeFords(circuit,'rain')
    const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
    const {geometry:g,material} = wake
    const {position,droplet} = g.attributes
    assert.ok(droplet instanceof T.BufferAttribute)
    assert.equal(material.defines.BREAKERS,quality==='high')
    assert.equal(g.index!.count/3,2568+2*count)
    let beads = 0, high = 0, low = 0
    for (let i=0; i<droplet.count; ++i) {
      if (droplet.getX(i)<0) continue
      const seed = new T.Vector4().fromBufferAttribute(droplet,i)
      for (let j=1; j<4; ++j) {
        assert.ok(seed.equals(new T.Vector4().fromBufferAttribute(droplet,i+j)))
        assert.equal(position.getZ(i+j),position.getZ(i))
      }
      // A drop leaves the lip at .9 m/s upwards. It must be descending
      // into the water before the CPU is allowed to retire its instance.
      const {z:height,w:flight} = seed
      const y = (s:number) => height + s*(.9 - 4.905*s)
      assert.ok(flight>.2 && flight<=.61)
      assert.ok(y(.09)>height && y(.8*flight)>y(.95*flight))
      assert.ok(Math.abs(y(flight))<.000001)
      if (height>1) ++high
      if (height<.2) ++low
      ++beads
      i+=3
    }
    assert.equal(beads,count)
    assert.ok(!count || high>.06*count && low>.2*count,'both high crests and low scatter')
  }
})

test('the receding wake follows the grade of every ford through the exit', () => {
  const car = cars.at(-1)!
  for (const track of racingTracks) {
    const race = new Race(track,car,makeTune(car),false,'rookie')
    race.countdown = 0
    Object.assign(race.player,{speed:42,lateral:0})
    const water = makeFords(track,'day')
    const wake = water.root.getObjectByName('Ford | bow waves and spray') as T.Mesh<T.InstancedBufferGeometry>
    const {origin,ahead} = wake.geometry.attributes
    let pattern: number | undefined
    for (const {start,end} of raceStunts(track).fords) for (let d=start; d<=end+14; d+=2) {
      race.player.distance = d
      water.update(1/60,race,true)
      assert.equal(wake.geometry.instanceCount,1)
      const phase = Math.floor(origin.getW(0)+.5)
      pattern ??= phase
      assert.equal(phase,pattern,'the slope must not change the spray pattern')
      const sag = origin.getW(0)-phase
      for (const back of [4,8,10,14]) {
        const y = origin.getY(0)-back*ahead.getY(0)+sag*(back/12)**2
        assert.ok(Math.abs(y-track.at(d-back).position.y)<.01,track.id+' at '+d+' minus '+back)
      }
    }
  }
})
