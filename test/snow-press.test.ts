import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { landMaterial } from '../src/ground/land'
import { applySeason } from '../src/season'
import { footprint, lasts, pressSnow, snowKeeps, SnowPress, tracks as profiles } from '../src/snow-press'
import { blownLand, pressFade, pressParts, pressSure, pressUniforms, seams, stalks, trenchGLSL } from '../src/snow-skin'
import type { SkyLight } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'
import { active, backwardsLiterals } from './shader-text'
import { sum } from './glsl-sums'

const beach = tracks.find(t => t.id === 'saebol')!
const landName = 'ÍslandsDEM | valley floor and basalt plateaus'
function compiled(material: T.Material) {
  const base = material instanceof T.ShaderMaterial ? material : T.ShaderLib.standard
  const shader = {vertexShader:base.vertexShader, fragmentShader:base.fragmentShader, uniforms:{...base.uniforms}} as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}
/** The ground's shader before and after the season has gone over it: at night, where snow keeps its tracks. */
function season(world: T.Object3D, winter = true, light: SkyLight = 'aurora', pressed = true) {
  const {material} = world.getObjectByName(landName) as T.Mesh<T.BufferGeometry,T.Material>
  const before = compiled(material), key = material.customProgramCacheKey()
  applySeason(world,light,winter,pressed)
  const after = compiled(material)
  return {before,after,text:active(after.fragmentShader,{NUM_DIR_LIGHTS:1,NUM_SPOT_LIGHTS:2,...(material as T.Material & {defines?:Record<string,unknown>}).defines,...after.defines}),keys:[key,material.customProgramCacheKey()]}
}
/** High draws the ground with the material of ground/land.ts, which needs a graphics card for its pictures but not for its text. */
function highLand(light: SkyLight = 'aurora') {
  const world = new T.Group(), ground = new T.Mesh(new T.BufferGeometry(),landMaterial(new T.Vector3(0,1,0),new T.Vector2(),new T.Uniform(0),terrainFor(beach).runway,light))
  ground.name = landName
  world.add(ground)
  return world
}

test('the snow of the near land on High carries broken ridges, not the combed lumps that ran into streaks', t => {
  activateGraphics({quality:'high'})
  t.after(() => activateGraphics({quality:'low'}))
  const {before,after,text:night,keys} = season(highLand())
  // The seam in ground/land-glsl.ts: when these lines change there, src/snow-skin.ts has to follow.
  for (const [name,line] of Object.entries(seams)) assert.equal(before.fragmentShader.split(line).length,2,'the line of "' + name + '" has moved')
  assert.equal(after.defines?.WINTER,1)
  assert.equal(after.defines?.PRESSED_SNOW,1)
  assert.match(keys[1],/-season-valley-pressed$/)
  assert.ok(after.uniforms.snowPress === pressUniforms.snowPress,'it reads the tracks')
  assert.match(night,/#define AURORA/)
  assert.ok(/vec2 blownSnow\(vec2 p[\s\S]*void main\(\) \{[\s\S]*vec2 s = \(blownSnow\(base,dx,dy,range,/.test(night),'the ridges are in')
  assert.match(night,/void main\(\) \{[\s\S]*Rut rut = rutAt\([\s\S]*rut\.slope/,'and so are the tracks')
  assert.ok(!/comb\.gb|smoothstep\(\.9988,\.9999/.test(night),'and the combed lumps and the winks are out')
  assert.match(night,/bentUp = normalize\(bentUp \+ sunWay \* past/,'no crumb of open snow turns past the light of the moon')
  assert.match(night,/raking = mix\(1\.,clamp\(lit \/ max\(\.012,faces\),0\.,2\.2\),moonlit\)/,'the second light of the night never bursts into specks where the moon only grazes')
  assert.match(night,/vec3 toLamp = normalize\(lampFrom/,'the ridges behind a car are lit from its tail lamps')
  assert.deepEqual(backwardsLiterals(night).filter(step => !backwardsLiterals(before.fragmentShader).includes(step)),[],'no step of the snow runs backwards')
  // Its edges are sums, which that list cannot weigh.
  assert.ok(night.includes('glint * (1. - smoothstep(.35 * size,size,length(spot))) * iced'),'a glint fades from its middle outwards')
  assert.doesNotMatch(night,/smoothstep\(size,/)
  const {text:day} = season(highLand('day'),true,'day')
  assert.doesNotMatch(day,/#define AURORA|raking = mix|sunWay \* past/,'the sun needs none of it')
  const summer = season(highLand(),false)
  assert.ok(summer.after.fragmentShader === summer.before.fragmentShader,'summer keeps its ground')
})

test('a race and a flashback, whose snow keeps no tracks, get a ground on High that a graphics card takes', t => {
  activateGraphics({quality:'high'})
  t.after(() => activateGraphics({quality:'low'}))
  for (const light of ['aurora','rain','sunset','day'] as const) {
    const {after,text,keys} = season(highLand(light),true,light,false)
    assert.equal(after.defines?.PRESSED_SNOW,undefined)
    assert.match(keys[1],/-season-valley$/)
    assert.match(text,/vec2 s = \(?blownSnow\([\s\S]*\n\s*sunlit = mix\(sunlit,1\.,iced\);/,light)
    assert.doesNotMatch(text,/rutAt\(base/)
  }
})

test('dead grass stands in the snow or lies under it: the lines that pressed it flat are where the season looks for them', () => {
  for (const [file,from] of stalks) assert.equal(readFileSync(new URL('../src/' + file,import.meta.url),'utf8').split(from).length,2,file + ': "' + from + '" has moved')
})

test('Medium and Low get the ridges in their painted snow, by night with a bright and a shaded side, and Low reads no tracks', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['medium','low'] as const) {
    activateGraphics({quality})
    // The stage asks for tracks whatever the setting, and Low says no by itself.
    const {after,text:night,keys} = season(makeWorld(beach,'aurora')), low = quality === 'low'
    assert.equal(after.defines?.WINTER,1)
    assert.match(night,/float relief = \.30 \* sin\(wave\)/)
    assert.ok(!/BLOWN_SNOW|float sheet =/.test(night),'the sheet without ridges is out')
    assert.equal(after.defines?.PRESSED_SNOW,low ? undefined : 1)
    assert.equal(keys[1].endsWith('-season-valley-pressed'),!low,keys[1])
    assert.equal('snowPress' in after.uniforms,!low)
    assert.equal(/\bsnowPress\b/.test(after.fragmentShader),!low)
    assert.equal(/Rut rut = rutAt\(/.test(night),!low)
    assert.match(season(makeWorld(beach,'day'),true,'day').text,/float relief = -\.20 \*/)
  }
})

test('a land shader without the snow block passes through unchanged', () => {
  const plain = 'void main() { gl_FragColor = vec4(1.); }'
  assert.equal(blownLand(plain),plain)
})

/** A field without a road, a yard or water, and the calls that the press makes on a renderer. */
const field = { height:() => 0, roadEdge:(_x: number, z: number) => z + 500, inYard:() => false, stripOffset:() => 50, wet:() => false }
function easel() {
  let target: T.WebGLRenderTarget | null = null
  const drawn: { material: string, part: number[] }[] = []
  const renderer = {
    autoClear:true, shadowMap:{autoUpdate:true,needsUpdate:false}, getRenderTarget:() => target,
    setRenderTarget(next: T.WebGLRenderTarget | null) { target = next },
    render(scene: T.Scene) {
      const {geometry,material} = scene.children[0] as T.Mesh<T.BufferGeometry,T.Material>
      if (!(geometry instanceof T.InstancedBufferGeometry) || geometry.instanceCount) drawn.push({material:material.name,part:target!.viewport.toArray()})
    },
  }
  return {renderer:renderer as unknown as T.WebGLRenderer,drawn,target:() => target}
}
/** A machine that goes along z, a step a frame. */
function machine(rear = 1.3, rearTyre = {x:.75,width:.22}) {
  const root = new T.Group()
  return {root,axles:{front:-1.3,rear,radius:.33,rearTyre},to(x: number, z: number) { root.position.set(x,0,z); root.updateMatrixWorld() }}
}

test('a wheel leaves the place it rolled over pressed down, and half a metre aside the snow is untouched', () => {
  const press = new SnowPress(field), car = machine(), rim = profiles.tyre.floor + profiles.tyre.wall + .01
  for (let z = 30; z > -9; z -= .6) { car.to(5,z); press.part([car],1/30) }
  for (const side of [-1,1]) {
    assert.ok(Math.abs(press.at(5 + side * .75,0) + profiles.tyre.depth) < .001,'the floor lies twelve centimetres down')
    assert.ok(press.at(5 + side * (.75 + rim),0) > .04,'a rim stands beside it')
    assert.equal(press.at(5 + side * 1.25,0),0)
  }
  // The belly brushes the snow between the wheels, no more than that.
  assert.ok(Math.abs(press.at(5,0) + profiles.belly.depth) < .001)
  press.dispose()
})

test('a snowmobile presses one trench as wide as its belt and a line under each ski', () => {
  const press = new SnowPress(field), sled = machine(.722,{x:0,width:.474})
  for (let z = 10; z > -10; z -= .5) { sled.to(0,z); press.part([sled],1/30) }
  assert.ok(Math.abs(press.at(.2,0) + profiles.belt.depth) < .001)
  for (const side of [-1,1]) assert.ok(Math.abs(press.at(side * .565,0) + profiles.ski.depth) < .001)
  assert.equal(press.at(1,0),0)
  press.dispose()
})

test('where two tracks cross the newer wheel cuts the older rim, and its own rim leaves the older trench open', () => {
  const press = new SnowPress(field), older = machine(), newer = machine()
  for (let z = 10; z > -10; z -= .5) { older.to(0,z); press.part([older],1/30) }
  newer.root.rotation.y = -Math.PI / 2
  for (let x = -10; x < 10; x += .5) { newer.to(x,0); press.part([newer],1/30) }
  for (const a of [-.75,.75]) for (const b of [-.75,.75]) {
    assert.ok(Math.abs(press.at(a,b) + profiles.tyre.depth) < .001,'open where they meet')
    for (const aside of [-.2,.2]) {
      assert.ok(Math.abs(press.at(a,b + aside) + profiles.tyre.depth) < .001,'the older trench runs on')
      assert.ok(Math.abs(press.at(a + aside,b) + profiles.tyre.depth) < .001,'and the newer one')
    }
  }
  press.dispose()
})

test('nothing is pressed on a road, in a yard or in water, nor in the air', () => {
  for (const land of [{...field,roadEdge:() => -1},{...field,inYard:() => true},{...field,wet:() => true},{...field,height:() => -4}]) {
    const press = new SnowPress(land), car = machine()
    for (let z = 10; z > -10; z -= .5) { car.to(0,z); press.part([car],1/30) }
    assert.equal(press.at(.75,0),0)
    assert.equal(press.lines,0)
    press.dispose()
  }
})

test('a plough stands in its own cleared lane and leaves nothing in the snow under it', () => {
  const press = new SnowPress(field), plough = machine(), thrown: number[] = []
  plough.root.userData.clearsSnow = true
  const plume = {throw:() => { thrown.push(1) }} as unknown as Parameters<SnowPress['part']>[2]
  for (let z = 10; z > -10; z -= .5) { plough.to(0,z); press.part([plough],1/30,plume,new T.Vector3()) }
  assert.equal(press.lines,0)
  assert.equal(thrown.length,0)
  delete plough.root.userData.clearsSnow
  for (let z = 10; z > -10; z -= .5) { plough.to(0,z); press.part([plough],1/30,plume,new T.Vector3()) }
  assert.ok(press.lines && thrown.length,'the same machine without a plough leaves both')
  press.dispose()
})

test('the track of the last forty metres lies whole, and behind it the drift has filled it, near by and from afar', () => {
  const press = new SnowPress(field), car = machine(), {renderer,drawn} = easel(), eye = new T.Vector3()
  let redrawn = 0
  for (let z = 100; z > -100; z -= .5) {
    car.to(3,z)
    press.part([car],1/30)
    press.prepare(renderer,eye.set(3,3,z + 7))
    redrawn += drawn.filter(d => d.material.startsWith('Snow · a fresh square')).length
    drawn.length = 0
  }
  const rear = -99.5 + car.axles.rear
  for (let z = rear + 1; z < rear + lasts.whole - 3; z++) {
    assert.ok(press.at(3.75,z) < -profiles.tyre.depth + .001,'whole at ' + z)
    assert.ok(press.trodden(3.75,z) > .8,'trodden at ' + z)
  }
  const deep = [27,32,36,40].map(m => -press.at(3.75,rear + m))
  assert.ok(deep.every((d,i) => !i || d < deep[i - 1]) && deep[3] < .02,'it fills up step by step: ' + deep)
  for (let z = rear + lasts.filled + 3; z < 98; z++) for (const x of [2.25,3,3.75]) assert.ok(!press.at(x,z) && !press.trodden(x,z),'nothing left at ' + z)
  // One square at a time, and not in every picture.
  assert.ok(redrawn > 5 && redrawn < 200,redrawn + ' squares drawn again in 400 pictures')
  assert.equal(pressUniforms.pressOn.value,1)
  // Whoever stands still keeps what lies behind him.
  for (let i = 0; i < 3000; i++) press.part([car],1/30)
  assert.ok(press.at(3.75,rear + 20) < -.1)
  press.dispose()
  assert.equal(pressUniforms.pressOn.value,0)
})

test('whoever turns in a field draws no closed ring, and what feet have trodden there stays', () => {
  const press = new SnowPress(field), car = machine(), who = {}
  for (let z = 0; z <= 2; z += .05) { press.part([],1/30); footprint(who,0,0,z,0) }
  // Three times round, eleven metres from the middle: the ring is 69 metres long.
  for (let a = 0; a < 6 * Math.PI; a += .04) { car.root.rotation.y = -a; car.to(11 * Math.cos(a),11 * Math.sin(a)); press.part([car],1/30) }
  const round = Array.from({length:360},(_,i) => i * Math.PI / 180).filter(a => [10.25,11.75].some(r => press.at(r * Math.cos(a),r * Math.sin(a)) < -.02)).length
  assert.ok(round > 110 && round < 260,round + ' of 360 degrees')
  const prints = Array.from({length:200},(_,i) => Math.min(press.at(.09,i / 100),press.at(-.09,i / 100)))
  assert.ok(Math.min(...prints) < -profiles.foot.depth + .001)
  press.dispose()
})

test('whoever turns on full lock and parks stands in no closed ring, near by or from afar, and what has filled up stays filled', () => {
  // The rear axle goes round so far from the middle: a car on full lock, a quad bike, and one that goes round backwards.
  for (const [radius, way] of [[5,1],[3.6,1],[7,1],[5,-1]]) for (const rounds of [1,1.3,2.6]) {
    const press = new SnowPress(field), car = machine(), {renderer,drawn} = easel(), eye = new T.Vector3()
    const circles = Array.from({length:40},(_,i) => radius - 2 + i * .1), degrees = Array.from({length:120},(_,i) => i * Math.PI / 60)
    const deepest = () => degrees.map(a => Math.min(...circles.map(r => press.at(r * Math.cos(a),r * Math.sin(a)))))
    // What the picture shows: a place there changes only when a wheel goes over it or its square is drawn again.
    const seen = degrees.map(() => circles.map(() => 0))
    const look = () => {
      const wiped = new Set(drawn.filter(d => d.material === 'Snow · a fresh square 0').map(d => d.part[0] / 512 + ',' + d.part[1] / 512))
      drawn.length = 0
      for (const [i,a] of degrees.entries()) for (const [k,r] of circles.entries()) {
        const x = r * Math.cos(a), z = r * Math.sin(a), whole = wiped.has((Math.floor(x / 16) & 3) + ',' + (Math.floor(z / 16) & 3))
        if (whole || Math.hypot(x - car.root.position.x,z - car.root.position.z) < 3) seen[i][k] = Math.min(whole ? 1 : seen[i][k],press.at(x,z))
      }
    }
    const go = (a: number) => {
      // Nose along the way, or against it; the rear axle keeps the circle.
      const nx = -Math.sin(a) * way, nz = Math.cos(a) * way
      car.root.rotation.y = Math.atan2(-nx,-nz)
      car.to(radius * Math.cos(a) + nx * 1.3,radius * Math.sin(a) + nz * 1.3)
      press.part([car],1/30)
      press.prepare(renderer,eye.set(0,3,8))
      look()
    }
    const end = rounds * 2 * Math.PI, name = radius + ' m, ' + way + ', ' + rounds + ' rounds: '
    for (let a = 0; a < end; a += .16 / radius) go(a)
    // It stands, and the picture has time to follow.
    for (let i = 0; i < 90; i++) go(end)
    const deep = deepest(), open = deep.filter(d => d > -.02).length * 3, whole = deep.filter(d => d < -.1).length * 3
    assert.ok(open >= 30,name + 'only ' + open + ' degrees are open')
    assert.ok(whole >= 120,name + 'only ' + whole + ' degrees are left')
    const shown = seen.filter(all => Math.min(...all) > -.02).length * 3
    assert.ok(shown >= open - 12,name + 'the picture shows only ' + shown + ' of ' + open + ' open degrees')
    const far = degrees.filter(a => circles.every(r => press.trodden(r * Math.cos(a),r * Math.sin(a)) < .15)).length * 3
    assert.ok(far >= 25,name + 'from afar only ' + far + ' degrees are open')
    // Away on the other lock: what had filled up, or half filled up, does not come out of the snow again. Four millimetres are what it turns between two marks.
    car.root.rotation.y = 0
    for (let a = 0; a < 3; a += .03) { car.to(60 + 5 * Math.cos(a),-5 * Math.sin(a)); press.part([car],1/30) }
    for (const [i,d] of deepest().entries()) assert.ok(d > deep[i] - .004,name + 'an arc came back: ' + deep[i] + ', ' + d)
    press.dispose()
  }
})

test('a way that winds keeps its twenty-four metres', () => {
  const press = new SnowPress(field), car = machine()
  let z = 60
  for (let x = 0; z > 0; z -= .2) {
    x = Math.sin(z / 1.5)
    car.root.rotation.y = Math.atan2(.667 * Math.cos(z / 1.5),1)
    car.to(x,z); press.part([car],1/30)
  }
  for (let back = 4; back < 17; back++) {
    const at = back + 1.3, x = Math.sin(at / 1.5)
    const floor = Math.min(...Array.from({length:60},(_,i) => press.at(x + i * .03,at)))
    assert.ok(floor < -profiles.tyre.depth + .01,'whole ' + back + ' m behind: ' + floor)
  }
  press.dispose()
})

test('a ploughed lane keeps no track and has a bank of a hand and more along both sides, with a gap where a wheel has crossed it', () => {
  const press = new SnowPress(field), car = machine(), half = 1.75
  press.plough([{points:[[0,-40],[0,40]],half}])
  for (const side of [-1,1]) for (let z = -30; z < 30; z += 2) {
    const top = Math.max(...Array.from({length:12},(_,i) => press.at(side * (half + .1 + i * .06),z)))
    assert.ok(top > .07 && top < .2,'the bank stands ' + top + ' m high at ' + z)
  }
  for (let z = 30; z > -30; z -= .5) { car.to(0,z); press.part([car],1/30) }
  assert.equal(press.at(.75,0),0,'the lane is packed hard')
  car.root.rotation.y = -Math.PI / 2
  for (let x = -8; x < 8; x += .4) { car.to(x,5); press.part([car],1/30) }
  assert.ok(press.at(half + .5,5.75) < .03,'a wheel went through')
  assert.ok(press.at(5,5.75) < -.1,'and into the field')
  press.reset()
  assert.ok(press.at(half + .38,0) > .07 && !press.at(5,5.75),'a new visit finds the banks and nothing else')
  press.dispose()
})

test('the bank of a ploughed lane grows out of the snow with the metres, and no square of the picture ever steps in with a piece of it', () => {
  // The land reads the relief by this weight and no other.
  assert.ok(trenchGLSL.includes(`(1. - smoothstep(${pressFade.map(m => m.toFixed(1)).join(',')},distance(q,pressLens)))`))
  assert.match(trenchGLSL,/rut\.slope = [^;]*\* near;/)
  const relief = (x: number, z: number) => { const {x:a,y:b} = pressUniforms.pressLens.value; return 1 - T.MathUtils.smoothstep(Math.hypot(x - a,z - b),pressFade[0],pressFade[1]) }
  const holds = (x: number, z: number) => { const a = Math.floor(x / 16), b = Math.floor(z / 16), o = pressUniforms.pressNear.value[(a & 3) + (b & 3) * pressParts]; return o.x === a && o.y === b }
  assert.ok(pressFade[1] + 1.5 <= pressSure)
  // The long straight of the Brekka lane, driven from end to end, looking ahead, aside and back.
  for (const turn of [0,.7,2.4,Math.PI]) {
    const press = new SnowPress(field), {renderer} = easel(), eye = new T.Vector3(), lens = new T.Object3D()
    press.plough([{points:[[260,-31],[20,-13]],half:1.75}])
    const lane = (x: number) => -31 + (260 - x) * 18 / 240, places = Array.from({length:240},(_,i) => 20 + i)
    let before: number[] = [], most = 0
    for (let x = 230; x > 50; x -= .5) {
      eye.set(x,3,lane(x))
      lens.position.copy(eye)
      lens.rotation.set(-.2,Math.PI / 2 + turn,0,'YXZ')
      lens.updateMatrixWorld()
      press.prepare(renderer,eye,lens.quaternion)
      const now = places.map(at => relief(at,lane(at) + 2.1))
      for (const [i,much] of now.entries()) {
        if (much) for (const reach of [-1.5,0,1.5]) for (const side of [-1.5,1.5]) assert.ok(holds(places[i] + reach,lane(places[i]) + 2.1 + side),`${places[i] - x} m from the lens at ${x} the bank would step in`)
        if (before.length) most = Math.max(most,Math.abs(much - before[i]))
      }
      before = now
      if (!turn) for (const near of [6,14,24,28]) assert.ok(relief(x - near,lane(x - near) + 2.1) > .9,near + ' m ahead it stands')
    }
    assert.ok(most < .15,'in half a metre it grows by ' + most)
    press.dispose()
  }
})

test('a hill of a mission presses its own snow, however high it lies, and nothing while the car is in the air', () => {
  const press = new SnowPress({...field,height:() => -9}), who = {}
  for (let z = 20; z > -20; z -= .4) pressSnow(who,'left',4,z,Math.abs(z) < 5 ? 0 : 1)
  assert.ok(press.at(4,12) < -.1 && press.at(4,-12) < -.1)
  assert.equal(press.at(4,0),0)
  press.dispose()
  pressSnow(who,'left',4,0)
})

test('whoever walks leaves a print under each foot in turn, and whoever stays stands in two', () => {
  const press = new SnowPress(field), who = {}, {depth} = profiles.foot
  for (let z = 0; z <= 3; z += .02) { press.part([],1/30); footprint(who,0,0,z,0) }
  const under = (side: number) => Array.from({length:300},(_,i) => press.at(.09 * side,i / 100) < -depth + .001)
  for (const side of [-1,1]) {
    const steps = under(side).filter((down,i,all) => down && !all[i - 1]).length
    assert.ok(steps >= 3 && steps <= 5,steps + ' prints on one side')
  }
  assert.ok(!under(-1).some((down,i) => down && under(1)[i]),'never both feet at once')
  for (let i = 0; i < 12; i++) { press.part([],1/30); footprint(who,.2,0,3.1,Math.PI / 2) }
  for (const side of [-1,1]) assert.ok(Math.abs(press.at(.2,3.1 + .09 * side) + depth) < .001,'he stands in two')
  // Nobody prints the snow from a step or a wagon.
  const high = {}
  for (let i = 0; i < 12; i++) footprint(high,8,.5,8,0)
  assert.equal(press.at(8.09,8),0)
  assert.equal(snowKeeps(0,0),true)
  press.dispose()
  assert.equal(snowKeeps(0,0),false)
  footprint(who,0,0,0,0)
})

test('the steep turf bank of a river keeps its snow, and a mountain as steep does not', () => {
  const {text} = season(highLand('day'),true,'day'), found = [...text.matchAll(/catches = mix\(catches,(smoothstep\([^;]*\)),\(1\. - stony\) \* \(1\. - wall\)\);/g)]
  assert.equal(found.length,1)
  const catches = sum(found[0][1]), at = (mount: number) => catches({mount, up: {y: .6}, small: {r: .5}})
  assert.ok(at(0) > .99 && at(1) < .4, at(0) + ' and ' + at(1))
})
