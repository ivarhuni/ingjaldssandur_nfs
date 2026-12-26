import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Scene, Vector3, WebGLCoordinateSystem, WebGLCubeRenderTarget, type Object3D, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { worldDrawing } from '../src/light-formats'
import { PaintList } from '../src/paint-list'
import { ReflectedRivals } from '../src/reflected-rivals'
import { Stage } from '../src/stage'
import { Surroundings } from '../src/surroundings'

test('a paint reflection borrows every silhouette and always restores the lens choices', () => {
  const mirror = new ReflectedRivals()
  const rivals = [0, 3, 7, 12, 16].map(x => {
    const root = new Group(), close = new Group(), distant = new Group()
    root.position.x = x
    root.add(close, distant)
    distant.visible = false
    return { car: { root }, close, distant }
  })
  rivals[3].car.root.visible = false
  rivals[4].close.visible = false
  rivals[4].distant.visible = true
  const visible = () => rivals.map(({ close, distant }) => [close.visible, distant.visible])
  const initial = visible()
  assert.throws(() => mirror.draw(rivals, () => {
    assert.deepEqual(visible(), [[false, true], [false, true], [false, true], initial[3], initial[4]])
    throw Error('context lost')
  }), /context lost/)
  assert.deepEqual(visible(), initial)
})

test('rivals wear their one-piece bodies in the paint, whatever the screen is cut into', t => {
  t.mock.getter(Surroundings, 'live', () => true)
  const root = new Group()
  root.userData.lacquer = true
  let simplified = 0, faces = 0
  const stage = Object.assign(Object.create(Stage.prototype), {
    mode: 'race', vehicles: [{ root }],
    grid: { reflect(paint: () => void) { simplified++; paint() } },
    surroundings: [{ follow() { faces++ } }],
  })
  for (const split of [undefined, { w: 0 }, { w: .75 }, { w: 1 }]) {
    stage.split = split
    stage.lookAround(0, { position: new Vector3() })
    assert.equal(simplified, faces)
  }
  assert.equal(faces, 4)
})

// Metal makes a new pipeline for every kind of target. The world is only ever
// drawn into targets like the main picture, so the paint costs no second set.
test('the paint sees the world through a plate like the main picture, one side after another', () => {
  const scene = new Scene(), eye = new Vector3(2, 4, 6), worlds: unknown[][] = [], sides: number[] = [], was = { ...worldDrawing }
  let target: WebGLRenderTarget | null = null, side = 0
  const renderer = {
    coordinateSystem: WebGLCoordinateSystem,
    shadowMap: { autoUpdate: true, needsUpdate: false }, autoClear: false, info: { autoReset: true },
    getRenderTarget: () => target,
    setRenderTarget(t: WebGLRenderTarget | null, face = 0) { target = t; side = face },
    render(drawn: Object3D) {
      const cube = target instanceof WebGLCubeRenderTarget
      assert.equal(drawn === scene, !cube, 'the world never goes straight into the cube')
      if (cube) sides.push(side)
      else worlds.push([target!.samples, target!.stencilBuffer, target!.scissorTest ? target!.scissor.z : target!.width])
    },
  }
  const paint = new Surroundings(renderer as unknown as WebGLRenderer)
  try {
    Object.assign(worldDrawing, { samples: 4, stencil: false })
    // The warm-up is clipped and leaves all six sides and the first turn for live play.
    paint.prime(scene, eye)
    assert.deepEqual([worlds, sides], [[[4, false, 1]], [0]])
    assert.equal(target, null)
    assert.equal(renderer.shadowMap.autoUpdate, true)
    assert.equal(renderer.info.autoReset, true)
    assert.equal(renderer.autoClear, false)
    paint.follow(scene, eye, [])
    paint.follow(scene, eye, [])
    assert.deepEqual(sides.slice(1), [0, 1, 2, 3, 4, 5, 0])
    assert.deepEqual(worlds.slice(1), sides.slice(1).map(() => [4, false, 256]))
    // A split screen and another choice of edges in Graphics.
    Object.assign(worldDrawing, { samples: 2, stencil: true })
    paint.follow(scene, eye, [])
    assert.deepEqual([worlds.at(-1), sides.at(-1)], [[2, true, 256], 1])
  } finally {
    Object.assign(worldDrawing, was)
    paint.close()
  }
})

test('two halves, and all six sides of a cube, spend on new shapes what one side of one picture does', t => {
  t.mock.getter(Surroundings, 'live', () => true)
  let spent = 0, sides = 0
  t.mock.method(PaintList.prototype, 'gather', (_scene: Scene, _lens: unknown, _eye: unknown, spare = .4) => { spent += spare; sides++; return [] })
  const renderer = { coordinateSystem: WebGLCoordinateSystem, shadowMap: {}, info: {}, getRenderTarget: () => null, setRenderTarget() {}, render() {} }
  const roots = [0, 40].map(x => { const root = new Group(); root.position.x = x; root.userData.lacquer = true; return root })
  const stage = Object.assign(Object.create(Stage.prototype), { mode: 'race', canvas: renderer, scene: new Scene(), vehicles: roots.map(root => ({ root })) })
  const picture = (split: boolean) => {
    spent = sides = 0
    stage.split = split ? { w: 1 } : undefined
    for (const seat of split ? [0, 1] : [0]) stage.lookAround(seat, { position: roots[seat].position.clone() })
    assert.ok(Math.abs(spent - .4) < 1e-9, sides + ' sides had ' + spent + ' ms')
    return sides
  }
  try {
    // The first look, and wherever a car has just been put, takes all six.
    assert.equal(picture(true), 12)
    assert.equal(picture(true), 2)
    assert.equal(picture(false), 1)
    for (const root of roots) root.position.z += 300
    assert.equal(picture(false), 6)
  } finally {
    for (const around of stage.surroundings) around.close()
  }
})
