import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { dwelling } from '../src/farm-buildings'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { activateGraphics } from '../src/graphics'
import { homesGLSL, homesLit, homeBeats, turnAt } from '../src/lit-homes'
import { neon } from '../src/neon-save'
import { makeScenery } from '../src/scenery'
import { tracks } from '../src/tracks'

const homes = ['brekka', 'astun', 'saebol', 'west', 'south', 'vonarland', 'hraun'] as const
function build(id: typeof homes[number], quality: 'low' | 'medium' = 'low', light: 'aurora' | 'day' = 'aurora') {
  activateGraphics({ quality })
  const [, , , , w, d] = parcels.find(([key]) => key === id)!, kit = new FarmKit(() => 0, light)
  dwelling(kit.world.at(40, 0, -25, .7), id, w, d)
  return kit.finish()
}
const compiled = (mesh: T.Mesh, lib: { vertexShader: string, fragmentShader: string }) => {
  const shader = { ...lib, uniforms: {} as Record<string, T.IUniform> }, material = mesh.material as T.Material
  material.onBeforeCompile(shader as never, {} as T.WebGLRenderer)
  return shader
}

test('the houses that Low builds by hand go dark with their sign and keep one candle, whoever looks', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  for (const id of homes) {
    const root = build(id), panes = root.getObjectByName('Farms · pane') as T.InstancedMesh, turns = panes.geometry.getAttribute('homeTurn')
    assert.equal(turns.count, panes.count, id)
    const m = new T.Matrix4(), n = new T.Vector3(), candles: { n: T.Vector3, past: number[] }[] = [], came = new Set<number>()
    for (let i = 0; i < panes.count; i++) {
      const turn = turns.getX(i)
      assert.ok(turn > 0 && turn < 1, id + ' has a pane that no sign puts out')
      came.add(turn)
      panes.getMatrixAt(i, m)
      if (turns.getY(i)) candles.push({ n: n.setFromMatrixColumn(m, 2).normalize().clone(), past: [turns.getZ(i), turns.getW(i)] })
    }
    assert.ok(came.size > 2 && Math.max(...came) <= turnAt(homeBeats.windows.at(-1)!) + 1e-6, id + ' comes on in turn')
    // farmCandle in the paint: one from each side, and never two. The skin has candles where there is no pane behind the glass.
    root.traverse(o => {
      const { homeTurn, finish, normal } = (o as T.Mesh).geometry?.attributes ?? {}
      if (finish && homeTurn) for (let i = 0; i < finish.count; i += 4) if (homeTurn.getY(i) && !candles.some(c => c.n.dot(n.fromBufferAttribute(normal, i)) > .9)) {
        candles.push({ n: n.clone(), past: [homeTurn.getZ(i), homeTurn.getW(i)] })
      }
    })
    for (let i = 0; i < 72; i++) {
      const x = Math.cos((i + .5) * Math.PI / 36), z = Math.sin((i + .5) * Math.PI / 36)
      const seen = candles.filter(({ n, past }) => {
        const ahead = n.x * x + n.z * z, side = n.x * z - n.z * x
        return ahead > 0 && Math.max(ahead, past[side > 0 ? 0 : 1]) > .7075
      })
      assert.ok(seen.length <= 1, id + ' shows ' + seen.length + ' candles from ' + i * 5 + ' degrees')
    }
    assert.ok(candles.length, id + ' has no candle')
    const { vertexShader, uniforms } = compiled(panes, T.ShaderLib.basic)
    assert.ok(vertexShader.includes(homesGLSL) && /homeOn = farmOn\(/.test(vertexShader) && /vColor\.rgb = mix\(/.test(vertexShader))
    assert.equal(uniforms.farmHomes, homesLit)
  }
})

test('by day, and where the houses are models, nothing of it is asked', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  assert.equal(build('brekka', 'low', 'day').getObjectByName('Farms · pane'), undefined)
  const medium = build('brekka', 'medium').getObjectByName('Farms · pane') as T.InstancedMesh
  assert.equal(medium.geometry.getAttribute('homeTurn'), undefined)
})

test('the valley of Low says before a picture how far each home has come', t => {
  activateGraphics({ quality: 'low' })
  const now = performance.now
  t.after(() => { neon.show(); performance.now = now })
  const root = makeScenery(tracks.find(({ id }) => id === 'brekka')!, 'aurora'), meshes: T.Mesh[] = []
  root.traverse(o => { if ((o as T.Mesh).geometry?.getAttribute('homeTurn')) meshes.push(o as T.Mesh) })
  assert.ok(meshes.some(m => m.name === 'Farms · pane') && meshes.some(m => m.name === 'Farms · halo') && meshes.some(m => m.name === 'Farm contact shadows'))
  const draw = (at: number) => { performance.now = () => at; Reflect.apply(meshes[0].onBeforeRender, meshes[0], []) }
  neon.show({ brekka: 'off' })
  draw(1e6)
  const lit = () => homesLit.value.filter(v => v.x < 1e6).map(v => v.z)
  assert.ok(lit().includes(0), 'Brekka is dark')
  neon.show({ brekka: 'on' })
  for (let i = 1; i < 300; i++) draw(1e6 + i * 16)
  assert.ok(lit().includes(1), 'and comes back with its sign')
})
