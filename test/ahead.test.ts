import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { after, test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import type { Car, VehicleModel } from '../src/types'

// Work ahead of its time may fail. Whoever needs the thing then makes it, and
// everything that stood by is as it was. test/first-race.test.ts breaks each
// of them ahead of a whole race.

const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { restore } = installBrowser({})
after(restore)
const { linkCasters } = await import('../src/link-ahead')
const { linkSteps } = await import('../src/valley')
const { GarageAhead } = await import('../src/garage-ready')
const { StripBank } = await import('../src/strip-bank')
const { hayAt, prepareHay } = await import('../src/hayfields')
const { plots } = await import('../src/hay-plots')
const { drain } = await import('../src/steps')

const canvas = new T.WebGLRenderer(), { counts } = canvas.getContext() as unknown as { counts: { draws: number } }
canvas.shadowMap.enabled = true
const lens = new T.PerspectiveCamera(60, 1, .1, 500)
lens.position.z = 30
const quiet = (t: TestContext) => t.mock.method(console, 'error', () => {})

/** Five things that throw a shadow, each with a child that throws one of its own. */
function yard() {
  const scene = new T.Scene(), sun = new T.DirectionalLight(), root = new T.Group()
  scene.fog = new T.FogExp2(0xffffff, .001)
  scene.environment = new T.Texture()
  sun.castShadow = true
  sun.position.set(3, 9, 5)
  const thing = (size: number) => {
    const mesh = new T.Mesh(new T.BoxGeometry(size, size, size), new T.MeshStandardMaterial())
    mesh.castShadow = true
    mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
    // A program of its own for each.
    mesh.customDepthMaterial.onBeforeCompile = () => {}
    return mesh
  }
  const things = [1, 2, 3, 4, 5].map(k => { const mesh = thing(k), child = thing(.5); root.add(mesh.add(child)); return [mesh, child] }).flat()
  scene.add(sun, root)
  const look = () => ({ fog: scene.fog, light: scene.environment, target: canvas.getRenderTarget(), all: things.map(({ material, children }) => [material, children]) })
  return { scene, root, things, look }
}

for (const at of ['compile', 'setRenderTarget'] as const) test('a shadow that cannot be linked ahead is linked by its first draw: ' + at, t => {
  const said = quiet(t), { scene, root, things, look } = yard(), target = new T.WebGLRenderTarget(8, 8), handed: T.Object3D[] = []
  canvas.setRenderTarget(target)
  const before = look(), broken = t.mock.method(canvas, at, (batch: T.Object3D) => { if (at === 'compile') handed.push(...batch.children); throw Error('Broken on purpose') }, { times: 1 })
  linkCasters(canvas, [root], lens, scene)
  assert.equal(broken.mock.callCount(), 1)
  // Also a child of something that throws a shadow itself.
  if (at === 'compile') assert.deepEqual(new Set(handed), new Set(things))
  assert.deepEqual(look(), before)
  assert.ok(look().all.every(([material, children], k) => material === before.all[k][0] && children === before.all[k][1]))
  assert.equal(said.mock.callCount(), 1)
  broken.mock.restore()
  const draws = counts.draws
  canvas.render(scene, lens)
  assert.equal(counts.draws - draws, 2 * things.length, 'every thing and its shadow')
  canvas.setRenderTarget(null)
})

test('a valley whose programs the driver refuses is whole all the same, and says so a few times only', t => {
  const said = quiet(t), { scene, root, look } = yard(), before = look()
  const refused = t.mock.method(canvas, 'compile', () => { throw Error('Broken on purpose') })
  drain(linkSteps(canvas, lens, scene, [root]))
  assert.deepEqual(look(), before)
  assert.ok(refused.mock.callCount() <= 4 && said.mock.callCount() <= 4, refused.mock.callCount() + ' ' + said.mock.callCount())
})

test('a vehicle that cannot be made while the garage rests does not keep the next one out', t => {
  const said = quiet(t), made: string[] = [], renderer = { info: { programs: [] }, properties: { get: () => ({}) } } as unknown as T.WebGLRenderer
  const ahead = new GarageAhead(renderer, ['one', 'two', 'three'].map(id => ({ id }) as unknown as Car), function* (car) {
    const id: string = car.id
    yield
    if (id === 'two') throw Error('Broken on purpose')
    made.push(id)
    return { root: new T.Group() } as VehicleModel
  }, () => () => true)
  for (let k = 0; k < 40 && !ahead.step(0); k++);
  assert.ok(ahead.step(0))
  assert.deepEqual(made, ['one', 'three'])
  assert.equal(said.mock.callCount(), 1)
  ahead.close()
})

test('hay meadows that break while the menu is open are drawn by whoever stands on them', t => {
  const said = quiet(t), ring = plots[3][4] as unknown as { map?: unknown }
  assert.equal(prepareHay(0), false)
  ring.map = () => { throw Error('Broken on purpose') }
  for (let k = 0; k < 1e5 && !prepareHay(0); k++);
  assert.equal(said.mock.callCount(), 1)
  // The menu does not try again in every picture.
  assert.equal(prepareHay(0), true)
  assert.equal(said.mock.callCount(), 1)
  delete ring.map
  assert.ok(Number.isFinite(hayAt(0, 0)))
})

test('a sound that breaks while the menu is open is drawn behind the loading screen, and the line goes on', async t => {
  const said = quiet(t), made: number[] = []
  let broken = 1
  const recipe = (seconds: number, bad = false) => ({ seconds, get lufs() { if (bad && broken-- > 0) throw Error('Broken on purpose'); return -20 },
    draw: ({ mid }: { mid: { hit?: unknown, random(): number } }) => { mid.random() } })
  const family = { good: recipe(.1), bad: recipe(.2, true), last: recipe(.3) } as unknown as ConstructorParameters<typeof StripBank<'good' | 'bad' | 'last'>>[1]
  const ctx = () => ({ createBuffer: (_: number, length: number) => { made.push(length); return { copyToChannel() {} } } }) as unknown as BaseAudioContext
  const bank = new StripBank(ctx(), family), next = new StripBank(ctx(), { other: recipe(.4) } as never)
  bank.warm()
  next.warm()
  for (let k = 0; k < 200 && made.length < 2; k++) await new Promise(go => setTimeout(go, 5))
  assert.equal(said.mock.callCount(), 1)
  assert.equal(made.length, 2, 'the first of the one and all of the other')
  bank.finish()
  assert.equal(made.length, 4)
})

const src = fileURLToPath(new URL('../src/', import.meta.url))
const code = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.ts')).map(name => [name, readFileSync(src + name, 'utf8')] as const)
const where = (word: RegExp) => code.filter(([, text]) => word.test(text)).map(([name]) => name).sort()

test('programs and pictures are handed over ahead in one place, where a failure is caught', () => {
  assert.deepEqual(where(/\.compile\(/), ['link-ahead.ts'])
  assert.deepEqual(where(/\.compileAsync\(/), ['stage.ts'])
  assert.match(code.find(([name]) => name === 'stage.ts')![1], /aheadLater\('grid programs',\(\)=>this\.canvas\.compileAsync\(/)
  // The depth of the sun is needed at once and is not ahead of anything.
  assert.deepEqual(where(/\.initTexture\(/), ['stage.ts', 'sun-depth.ts', 'upload-ahead.ts', 'yard-skins.ts'])
})

test('the list of what is done ahead names everything that is, and nothing else', async () => {
  const { aheadParts } = await import('../src/ahead'), used = new Set<string>()
  for (const [name, text] of code) if (name !== 'ahead.ts') for (const [, part] of text.matchAll(/\b(?:begun|inSlices|aheadSteps|aheadNow|aheadLater)\(\s*'([^']+)'/g)) used.add(part)
  assert.deepEqual([...used].sort(), [...aheadParts].sort())
})
