import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import * as T from 'three'
import type { Steps } from '../src/steps'

// The path is a variable so the untyped script loads as any.
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { restore } = installBrowser({})
after(restore)
const { pictureSteps, uploadSteps } = await import('../src/upload-ahead')
const { linkRace, linked } = await import('../src/link-ahead')
const { drain } = await import('../src/steps')

type GL = { counts: { links: number, draws: number, bufferData: number, bufferBytes: number, buffersDeleted: number, vaos: number, vaosDeleted: number } }
const canvas = new T.WebGLRenderer(), { counts } = canvas.getContext() as unknown as GL
const lens = new T.PerspectiveCamera(60, 1, .1, 500)
lens.position.set(0, 4, 30)

function yard() {
  const scene = new T.Scene(), sun = new T.DirectionalLight(), big = new T.SphereGeometry(6, 400, 300), many = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 5)
  const picture = new T.DataTexture(new Uint8Array(4 * 64), 8, 8)
  picture.needsUpdate = true
  const ball = new T.Mesh(big, new T.MeshStandardMaterial({ map: picture })), far = new T.LOD().addLevel(new T.Mesh(new T.BoxGeometry(2, 2, 2), ball.material), 0).addLevel(new T.Mesh(new T.BoxGeometry(3, 3, 3), ball.material), 90)
  const gone = new T.Mesh(new T.ConeGeometry(), ball.material)
  gone.visible = false
  sun.castShadow = true
  sun.position.set(3, 9, 5)
  scene.add(sun, ball, many, far, gone)
  return { scene, big, ball, gone, picture, many }
}

test('what was sent while the menu rests is not sent again by the first picture', () => {
  const { scene, big, gone, picture } = yard(), whole = { ...big.drawRange }
  const before = { ...counts }, target = canvas.getRenderTarget()
  drain(uploadSteps(canvas, [scene]))
  drain(pictureSteps(canvas, [scene]))
  assert.ok(counts.bufferBytes - before.bufferBytes > 3e6)
  assert.deepEqual({ ...big.drawRange }, whole)
  assert.equal(canvas.getRenderTarget(), target)
  assert.equal((canvas.properties.get(picture) as { __version: number }).__version, picture.version)
  const sent = counts.bufferData
  scene.traverse(node => { if (node instanceof T.InstancedMesh) node.visible = false })
  canvas.render(scene, lens)
  assert.equal(counts.bufferData, sent, 'the picture had to send a shape')
  // Whoever hides stays at home.
  gone.visible = true
  canvas.render(scene, lens)
  assert.ok(counts.bufferData > sent)
})

/** What the card holds now: lists, the ways they are laid, and the shapes Three counts. */
const held = () => ({ lists: counts.bufferData - counts.buffersDeleted, ways: counts.vaos - counts.vaosDeleted, shapes: canvas.info.memory.geometries })

test('a shape that changes into another is left to the first picture, and stops nothing', t => {
  const said = t.mock.method(console, 'error', () => {})
  const { scene, ball } = yard(), rope = new T.BoxGeometry()
  rope.morphAttributes.position = [new T.Float32BufferAttribute(new Float32Array(rope.attributes.position.count * 3), 3)]
  const mooring = new T.Mesh(rope, ball.material)
  assert.deepEqual(mooring.morphTargetInfluences, [0])
  scene.add(mooring)
  drain(uploadSteps(canvas, [scene]))
  const draws = counts.draws
  canvas.render(new T.Scene().add(mooring), lens)
  assert.equal(counts.draws, draws + 1)
  assert.equal(said.mock.callCount(), 0)
})

test('a large shape sent list by list leaves one shape on the card, and that one goes with its owner', () => {
  const { big, ball } = yard(), before = held()
  drain(uploadSteps(canvas, [ball]))
  assert.deepEqual(held(), { lists: before.lists + 4, ways: before.ways + 1, shapes: before.shapes + 1 })
  big.dispose()
  assert.deepEqual(held(), before)
})

test('a course that is dropped half way leaves nothing on the card, whoever goes first', () => {
  for (let after = 1; after <= 4; after++) for (const first of ['upload', 'course']) {
    const { big, ball } = yard(), before = held()
    const steps: Steps<void> = uploadSteps(canvas, [ball])
    for (let k = 0; k < after; k++) steps.next()
    assert.ok(held().lists > before.lists)
    if (first === 'upload') steps.return()
    big.dispose()
    if (first === 'course') steps.return()
    assert.deepEqual(held(), before, first + ' after ' + after)
  }
})

test('an upload that goes on after its course was dropped sends no more of it', () => {
  const { big, ball } = yard(), before = held(), steps: Steps<void> = uploadSteps(canvas, [ball])
  steps.next()
  big.dispose()
  drain(steps)
  assert.deepEqual(held(), before)
})

test('a race that was handed to the driver links nothing in its first picture', () => {
  canvas.shadowMap.enabled = true
  const { scene, ball, many } = yard()
  scene.fog = new T.FogExp2(0xffffff, .001)
  ball.castShadow = many.castShadow = true
  const shade = (name: string) => new T.ShaderMaterial({ name, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: '// ' + name + '\nvoid main() { gl_FragColor = vec4(1.); }' })
  ball.customDepthMaterial = shade('Shadow of the ball')
  // The plain shadow of the boxes is Three's own and the same for all.
  canvas.render(new T.Scene().add(new T.DirectionalLight()), lens)
  linkRace(canvas, scene, lens, scene, () => canvas.compile(scene, lens, scene))
  assert.equal(linked(canvas)(), true)
  const names = () => new Set((canvas.info.programs ?? []).map(program => program.name)), ready = names(), links = counts.links
  canvas.render(scene, lens)
  assert.deepEqual([...names()].filter(name => !ready.has(name) && name !== 'MeshDepthMaterial'), [])
  assert.ok(ready.has('Shadow of the ball'))
  assert.ok(counts.links - links <= 2, 'the boxes and their kind of plain shadow')
  assert.equal((canvas.info.programs ?? []).filter(program => program.name === 'Shadow of the ball').length, 1)
})
