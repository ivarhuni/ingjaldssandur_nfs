import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, tiers } from '../src/graphics'
import { Race } from '../src/race'
import { makeFords } from '../src/race-fords'
import { raceStunts } from '../src/race-stunts'
import { racingTracks } from '../src/tracks'

// A ford that is driven through; Brekka's lies under a leap.
const circuit = racingTracks.find(t => t.id === 'hraun')!, car = cars.find(c => c.id === 'cx30')!, {start} = raceStunts(circuit).fords[0]
type Pool = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
test.afterEach(() => activateGraphics({quality:'low'}))

function ford() {
  activateGraphics({quality:'high'})
  const water = makeFords(circuit,'day'), race = new Race(circuit,car,makeTune(car),false,'club',1)
  const splash = water.root.getObjectByName('Ford | splash') as Pool, drops = water.root.getObjectByName('Ford | drops') as Pool
  race.countdown = 0
  race.racers.slice(1).forEach((r,i) => { r.distance = start+300+20*i })
  Object.assign(race.player,{lateral:0,yaw:0,sideSpeed:0})
  /** Drive from a place in metres past the first wet stone, for so many metres. */
  const drive = (from:number, metres:number, speed:number, animate=true) => {
    for (let s=0; s<metres; s+=speed/60) {
      Object.assign(race.player,{distance:start+from+s,speed})
      water.update(1/60,race,animate)
    }
  }
  const counts = () => [splash.geometry.instanceCount,drops.geometry.instanceCount]
  return {water,race,splash,drops,drive,counts}
}

test('High throws real water from the wheels that are in the ford, and nothing before it', () => {
  const {water,race,splash,drops,drive,counts} = ford()
  drive(-20,12,30)
  assert.deepEqual(counts(),[0,0])
  assert.ok(!splash.visible && !drops.visible)
  drive(-8,24,30)
  const [heaps,beads] = counts()
  assert.ok(splash.visible && drops.visible && heaps>60 && beads>heaps*3,heaps+' heaps, '+beads+' drops')
  const {birth,motion,shape} = splash.geometry.attributes
  for (let i=0; i<heaps; i++) {
    const d = start+16, {forward,right} = circuit.at(d)
    const along = motion.getX(i)*forward.x+motion.getZ(i)*forward.z, out = motion.getX(i)*right.x+motion.getZ(i)*right.z
    assert.ok(along>0 && along<30,'water falls behind the car that threw it')
    assert.ok(Math.abs(out)<12 && motion.getY(i)>0)
    assert.ok(birth.getW(i)<=1.3 && motion.getW(i)>.1 && motion.getW(i)<2.2)
    assert.ok([shape.getX(i),shape.getY(i),shape.getZ(i)].every(v => v>0 && v<=2))
  }
  // Both sides get their wing.
  const side = Array.from({length:heaps},(_,i) => Math.sign(motion.getX(i)*circuit.at(start+16).right.x+motion.getZ(i)*circuit.at(start+16).right.z))
  assert.ok(side.filter(s => s<0).length>heaps*.3 && side.filter(s => s>0).length>heaps*.3)
  // Out of the water it falls, and is gone.
  drive(400,90,30)
  assert.ok(!splash.visible && !drops.visible)
  assert.deepEqual(counts(),[0,0])
  assert.ok(race.player.speed===30)
  water.reset()
})

test('the faster the car, the more water flies and the higher it goes', () => {
  const height = (speed:number) => {
    const {drops,drive} = ford()
    drive(4,8,speed)
    const {shape} = drops.geometry.attributes
    let most = 0
    for (let i=0; i<drops.geometry.instanceCount; i++) most = Math.max(most,shape.getY(i))
    return most
  }
  const [slow,quick] = [height(10),height(40)]
  assert.ok(quick>2*slow,slow+' and '+quick)
  const crawl = ford()
  crawl.drive(4,1,2)
  assert.deepEqual(crawl.counts(),[0,0],'a car that crawls through makes no splash')
})

test('a retry repeats the same splash, a standing clock adds none, and a full field stays inside the pools', () => {
  const {water,race,splash,drops,drive,counts} = ford()
  const records = () => [splash,drops].map(m => (m.geometry.attributes.birth as T.InterleavedBufferAttribute).data.array.slice(0,12*m.geometry.instanceCount))
  drive(0,14,30)
  const first = records(), before = counts()
  // The second lens of a split screen draws the same moment again.
  water.update(0,race,true)
  assert.deepEqual(counts(),before)
  const ring = splash.material.uniforms.recycle.value as T.Vector2, place = ring.x
  assert.ok(place>0)
  water.reset()
  assert.deepEqual(counts(),[0,0])
  assert.equal(ring.x,0,'a valley that is driven again starts like new')
  drive(0,14,30)
  assert.deepEqual(records(),first)
  assert.equal(ring.x,place)
  // Reduced motion throws nothing.
  water.reset()
  drive(0,14,30,false)
  assert.deepEqual(counts(),[0,0])
  // Twelve cars in the water at once.
  for (let k=0; k<240; k++) {
    race.racers.forEach((r,i) => Object.assign(r,{distance:start+4+(k*.5+i)%8,speed:45,lateral:(i%4-1.5)*2}))
    water.update(1/60,race,true)
  }
  const [heaps,beads] = counts()
  assert.equal(heaps,1500)
  assert.equal(beads,6144)
  const {array} = (splash.geometry.attributes.birth as T.InterleavedBufferAttribute).data
  assert.ok(array.every(Number.isFinite))
})

test('Low and Medium keep the drawn beads and make no pools', () => {
  for (const quality of tiers) {
    activateGraphics({quality})
    const {root} = makeFords(circuit,'day'), wake = root.getObjectByName('Ford | bow waves and spray') as Pool
    const seeds = wake.geometry.getAttribute('droplet') as T.BufferAttribute
    const beads = Array.from({length:seeds.count},(_,i) => seeds.getX(i)).filter(v => v>=0).length
    assert.equal(!!root.getObjectByName('Ford | splash'),quality==='high')
    assert.equal(beads>0,quality!=='high')
  }
})
