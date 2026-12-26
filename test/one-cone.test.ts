import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { Group, ShaderChunk, SpotLight, Sprite, Vector3 } from 'three'
import { lampGlow } from '../src/body-glow'
import { cars, makeTune } from '../src/cars'
import { beamGLSL, coneLight, coneShape, lampGLSL, lampNumber, paintedGLSL, tailSlot } from '../src/lamp-light'
import { dippedBeams } from '../src/roam-lights'
import { storyBook } from '../src/story-book'
import { makeStoryVehicle, storyTool } from '../src/story-machinery'
import { makeTrailVehicle } from '../src/trail-vehicles'
import { makeVehicle } from '../src/vehicle'
import { aimHeadlights, aimLamps, aimSearch, coneStrength, headlightsOff, lampsOff, lampsOver } from '../src/vehicle-light'

const deg = 180 / Math.PI
/** What reaches level ground from a pair at this height, with the lean the materials give it (lamp-light.ts). */
function onGround(high: number, half: number, x: number, z: number) {
  const l = Math.hypot(x, high, z), up = high / l + .34, flat = Math.hypot(x, z) / l
  return (coneLight(x - half, -high, z) + coneLight(x + half, -high, z)) * up / Math.hypot(up, flat)
}

test('one cone: 30 degrees wide, best 4 to 8 metres ahead, softly gone at 25, whatever carries it', () => {
  // Snowmobile, quad, car, van, tractor.
  for (const [high, half] of [[.78, .18], [.84, .36], [.66, .72], [.9, .75], [1.45, .5]]) {
    const at = (z: number, x = 0) => onGround(high, half, x, z), along = Array.from({ length: 121 }, (_, i) => at(.25 * i))
    const top = Math.max(...along), best = along.indexOf(top) * .25
    assert.ok(best >= 4 && best <= 8, high + ' m high: brightest ' + best + ' m ahead')
    assert.ok(at(.5, half) > .2 * top, high + ' m high: it begins at the glass')
    for (let z = 4; z <= 8; z++) assert.ok(at(z) > .85 * top, 'one calm bright field')
    assert.ok(at(17) > .3 * top && at(25) > .03 * top && at(25) < .2 * top && at(30.01) === 0)
    // No step anywhere along it.
    for (let i = 7; i < along.length; i++) assert.ok(Math.abs(along[i] - along[i - 1]) < .16 * top, 'no edge at ' + .25 * i + ' m')
    // How wide it is where it is half as bright, once the two lamps have become one.
    let wide = 0
    while (at(15, wide) > at(15) / 2) wide += .01
    assert.ok(2 * Math.atan((wide - half * .5) / 15) * deg > 27 && 2 * Math.atan(wide / 15) * deg < 35, String(2 * Math.atan(wide / 15) * deg))
  }
})

test('what stands up in the cone is lit, the air over it and what is beside the machine is not', () => {
  // Heights over the lamp: a post, a sheep, a bank of snow.
  for (const [z, up] of [[5, .15], [8, .3], [12, .6]]) assert.ok(coneLight(0, up, z) > .25, z + ' m')
  assert.ok(coneLight(0, 6, 12) === 0 && coneLight(6, -.6, 3) < .01 && coneLight(0, -.6, -1) === 0)
  // The numbers of the test are those of the picture.
  for (const n of [coneShape.side, coneShape.glass, coneShape.near, coneShape.best, coneShape.fades, coneShape.round, ...coneShape.over]) assert.ok(beamGLSL.includes(n.toFixed(4)))
  assert.match(ShaderChunk.lights_fragment_end, /ownLight\( lampPlace, lampV, lampAt \)/)
})

test('every machine of a mission aims the lamps of its own body, level on the ground before it', () => {
  const spec = cars.find(c => c.id === 'cx30')!, massey = cars.find(c => c.id === 'massey')!
  const machines = [makeVehicle(spec, makeTune(spec)), makeVehicle(massey, makeTune(massey)), makeTrailVehicle('quad', spec, makeTune(spec)), makeTrailVehicle('sled', spec, makeTune(spec))]
  for (const car of machines) for (const slope of [0, .12]) {
    const ground = (_x: number, z: number) => 40 - z * slope, run = { x: 12, z: -30, yaw: 0 }
    car.root.position.set(run.x, ground(run.x, run.z), run.z)
    // A nose that dives does not take the light with it.
    car.root.rotation.x = Math.atan(slope) - .05
    const beam = dippedBeams({ light: 'aurora', ground }, car)
    beam(run)
    const at = [0, 1, 2].map(i => lampNumber(0, i)), way = new Vector3(lampNumber(3, 0), lampNumber(3, 1), lampNumber(3, 2))
    const over = at[1] - ground(at[0], at[2])
    assert.ok(over > .3 && over < 2 && at[2] < run.z, 'the light starts at the glass, ' + over + ' m over the ground')
    assert.ok(Math.abs(way.y / -way.z - slope) < .02, 'along the ground: ' + way.y / -way.z)
    assert.ok(lampNumber(2, 3) === 1 && lampNumber(5, 2) === coneShape.long && lampNumber(6, 3) > 0)
    // The red begins behind the machine.
    const back = [0, 1, 2].map(i => lampNumber(7, i) - at[i])
    assert.ok(back[2] > 1 && Math.abs(back[0]) < 1e-3 && lampNumber(7, 3) > 0)
    assert.ok(Math.abs(lampNumber(tailSlot, 2) + way.z) < 1e-6 && lampNumber(tailSlot, 3) > 0, 'it looks the other way')
    beam.off()
    assert.equal(lampNumber(2, 3) + lampNumber(7, 3), 0)
  }
  // By day there is nothing to aim and nothing to pay.
  dippedBeams({ light: 'day', ground: () => 0 }, machines[0])({ x: 0, z: 0, yaw: 0 })
  assert.equal(lampNumber(2, 3), 0)
})

test('over snow the lamps stop down, and the brake makes the red stronger', () => {
  const spec = cars.find(c => c.id === 'cx30')!, car = makeVehicle(spec, makeTune(spec))
  lampsOver(true)
  aimLamps(car, { power: 1 })
  assert.equal(lampNumber(6, 3), Math.fround(coneStrength.snow))
  const red = lampNumber(7, 3)
  car.lamps.emission.x = 1
  aimLamps(car, { power: 1 })
  assert.ok(lampNumber(7, 3) > 2 * red)
  // A car whose lamps burn low (the drive home for Christmas) still has a breath of it.
  car.lamps.emission.x = -.66
  aimLamps(car, { power: 1 })
  assert.ok(lampNumber(7, 3) > 0 && lampNumber(7, 3) < red)
  car.lamps.emission.x = 0
  lampsOver(false)
  aimLamps(car, { power: 1 })
  assert.ok(lampNumber(6, 3) > 2 * coneStrength.snow)
  headlightsOff()
})

test('only a race has a skirt beside the cone, and the lamp of the helicopter lights what it points at', () => {
  const spec = cars.find(c => c.id === 'cx30')!, car = makeVehicle(spec, makeTune(spec))
  const beams = [new SpotLight(0xffffff, 1), new SpotLight(0xffffff, 1)] as const
  aimHeadlights(beams, car, 0, [], undefined, coneShape.long, 1)
  assert.equal(lampNumber(2, 3), 2)
  // The race that is left leaves no skirt behind in a mission.
  aimLamps(car, { power: 1 })
  assert.equal(lampNumber(2, 3), 1)
  assert.match(beamGLSL + ShaderChunk.lights_pars_begin, /if \(lampData\[2\]\.w > 1\.\) skirt/)

  aimSearch(new Vector3(0, 20, 0), new Vector3(6, 0, -8), 0, 9, 3)
  const to = new Vector3(6, -20, -8).normalize()
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(lampNumber(3, i) - to.getComponent(i)) < 1e-6)
  assert.ok(lampNumber(6, 3) > 0 && lampNumber(7, 3) === 0, 'and no red behind it')
  lampsOff()
  assert.equal(lampNumber(2, 3) + lampNumber(3, 3), 0)
})

test('the glow of a lamp is for whoever looks into it: from behind it has no size', () => {
  const shell = new Group()
  lampGlow(shell).add([.6, .7, -2], [.6, .8, 2])
  for (const name of ['Headlight glow', 'Taillight glow']) {
    const { material } = shell.getObjectByName(name) as Sprite
    const shader = { vertexShader: 'gl_Position = projectionMatrix * mvPosition;', fragmentShader: '', uniforms: {} }
    material.onBeforeCompile(shader as never, {} as never)
    assert.match(shader.vertexShader, name[0] === 'H' ? /-1\. \* normalize\( modelViewMatrix/ : /vec3 lampWay = 1\./)
    assert.match(shader.vertexShader, /smoothstep\( \.02, \.3, dot\( lampWay, lampEye \) \)/)
  }
})

test('painted ground takes the red behind the machine where it takes the cone before it', () => {
  assert.match(paintedGLSL, /vec3 underLamps\([^]*light = ownLight\(place,lampFrame\(place\),from\)[^]*return left \+ own \* gain \* [.\d]+ \* light/)
  assert.match(lampGLSL, /vec3 ownLight\([^]*if \(v\.z >= 0\.\) return lampData\[6\]\.rgb \* ownAhead\(v\);[^]*ownBehind\(place\)/)
})

test('the red of a trailer lies behind the trailer and turns with it', () => {
  const chapter = storyBook.find(c => c.id === 'bonfire')!, spec = cars.find(c => c.id === chapter.car)!
  const rig = makeStoryVehicle(spec, makeTune(spec), storyTool('bonfire')), arm = rig.root.getObjectByName('Drawbar')!
  const read = () => { aimLamps(rig, { power: 1 }); return [new Vector3(lampNumber(7, 0), lampNumber(7, 1), lampNumber(7, 2)), new Vector3(lampNumber(tailSlot, 0), lampNumber(tailSlot, 1), lampNumber(tailSlot, 2))] }
  const [at, way] = read()
  assert.ok(Math.abs(at.z - 5.68) < .01 && Math.abs(at.y - .636) < .01 && way.z > .999, 'the round lamps at its back: ' + at.toArray())
  const nose = lampNumber(3, 0)
  arm.rotation.y = .4
  const [there, turned] = read()
  assert.ok(there.x > 1 && Math.abs(turned.x - Math.sin(.4)) < 1e-6)
  assert.equal(lampNumber(3, 0), nose, 'the cone stays with the car')
  headlightsOff()
})

test('three names of painted light do not come back', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : []
  })
  for (const path of files(join(import.meta.dirname, '../src'))) assert.doesNotMatch(readFileSync(path, 'utf8'), /Free Roam · dipped beams|Rescue beam|Rescue pool of light/, path)
})
