import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Scene, Vector3, WebGLCoordinateSystem, type WebGLRenderer, type WebGLCubeRenderTarget } from 'three'
import { ReflectedRivals } from '../src/reflected-rivals'
import { Stage } from '../src/stage'
import { Surroundings } from '../src/surroundings'

test('a paint reflection borrows only distant silhouettes and always restores the lens choices', () => {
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
  assert.throws(() => mirror.draw(rivals, new Vector3(), () => {
    assert.deepEqual(visible(), [initial[0], initial[1], [false, true], initial[3], initial[4]])
    throw Error('context lost')
  }), /context lost/)
  assert.deepEqual(visible(), initial)
  mirror.draw(rivals, new Vector3(7, 0, 0), () => {
    assert.deepEqual(visible(), [[false, true], initial[1], initial[2], initial[3], initial[4]])
  })
  assert.deepEqual(visible(), initial)
})

test('only fully separated panes simplify the cars in paint reflections', t => {
  t.mock.getter(Surroundings, 'live', () => true)
  const root = new Group()
  root.userData.lacquer = true
  let simplified = 0, faces = 0
  const stage = Object.assign(Object.create(Stage.prototype), {
    mode: 'race', vehicles: [{ root }],
    grid: { reflect(_at: Vector3, paint: () => void) { simplified++; paint() } },
    surroundings: [{ follow() { faces++ } }],
  })
  for (const split of [undefined, { w: 0 }, { w: .75 }, { w: 1 }]) {
    stage.split = split
    stage.lookAround(0, { position: new Vector3() })
    assert.equal(simplified, split?.w === 1 ? 1 : 0)
  }
  assert.equal(faces, 4)
})

test('the clipped paint warm-up leaves all six faces and the first turn for live play', () => {
  const scene = new Scene(), eye = new Vector3(2, 4, 6), draws: number[][] = []
  let target: WebGLCubeRenderTarget | null = null
  const renderer = {
    coordinateSystem: WebGLCoordinateSystem,
    shadowMap: { autoUpdate: true, needsUpdate: false }, autoClear: false, info: { autoReset: true },
    getRenderTarget: () => target,
    setRenderTarget(t: WebGLCubeRenderTarget | null, face: number) {
      target = t
      if (t) draws.push([face, t.scissorTest ? t.scissor.z : t.width])
    },
    render() {},
  }
  const paint = new Surroundings(renderer as unknown as WebGLRenderer)
  try {
    paint.prime(scene, eye)
    assert.deepEqual(draws, [[0, 1]])
    assert.equal(target, null)
    assert.equal(renderer.shadowMap.autoUpdate, true)
    assert.equal(renderer.info.autoReset, true)
    assert.equal(renderer.autoClear, false)
    paint.follow(scene, eye, [])
    paint.follow(scene, eye, [])
    assert.deepEqual(draws.slice(1), [0, 1, 2, 3, 4, 5, 0].map(i => [i, 256]))
  } finally {
    paint.close()
  }
})
