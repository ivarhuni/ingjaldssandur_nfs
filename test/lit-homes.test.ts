import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { clearFarms, deliverFarms, farmFiles, farmShape } from '../src/farm-models'
import { farmSurfaces } from '../src/farm-surface'
import { HomePower, homeBeats, homeShape, homeWindows, lampAt, turnAt, type FilmHomes } from '../src/lit-homes'
import { allNeon, neon, NeonBook, type NeonPlace } from '../src/neon-save'
import type { Glow } from '../src/lamp-field'
import { makeScenery } from '../src/scenery'
import { tracks } from '../src/tracks'

const [glass, lamp] = ['glass', 'lamp'].map(name => farmSurfaces.indexOf(name))
const dwellings = ['brekka', 'astun', 'saebol', 'west', 'south', 'vonarland', 'hraun']
const homes: readonly NeonPlace[] = ['brekka', 'astun', 'saebol', 'hall', 'hraun']
function evening(options: { seen?: boolean, mission?: boolean } = {}) {
  const book = new NeonBook(() => ({ getItem: () => null, setItem() {} })), is = { seen: true, mission: false, ...options }
  return { book, is, power: new HomePower(book, () => is.seen, () => is.mission) }
}
function furnish(t: { after(work: () => void): void }) {
  t.after(clearFarms)
  for (const name of farmFiles.filter(name => name.endsWith('.farm'))) {
    const b = readFileSync('public/farms/' + name)
    deliverFarms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  }
}
/** Draws at sixty frames a second up to this moment. */
function draw(power: HomePower, from: number, to: number) { for (let t = from; t <= to + 1e-9; t += 1 / 60) power.update(t) }

test('every house is lit until the family has seen the lights go out', () => {
  const { power, is } = evening({ seen: false })
  draw(power, 0, 1)
  for (const id of homes) assert.equal(power.of.get(id), 1, id)
  is.seen = true
  draw(power, 1, 2)
  for (const id of homes) assert.equal(power.of.get(id), 0, id)
})

test('every house is lit inside a mission, from its first picture to its last', () => {
  const { power, is, book } = evening({ mission: true })
  draw(power, 0, 1)
  for (const id of homes) assert.equal(power.of.get(id), 1, id)
  // Heim fyrir jól puts out every sign and lights its own windows.
  book.show(allNeon('off'))
  draw(power, 1, 1.5)
  for (const id of homes) assert.equal(power.of.get(id), 1, id)
  book.show()
  // The card of the mission stands over the same valley.
  is.mission = false
  draw(power, 1.5, 3)
  for (const id of homes) assert.equal(power.of.get(id), 1, id)
  // The next valley is drawn after a loading card.
  draw(power, 8, 9)
  for (const id of homes) assert.equal(power.of.get(id), 0, id)
})

test('the house at a lever is dark however quickly it comes after a mission', () => {
  for (const how of ['another valley', 'the same valley']) {
    const { power, is, book } = evening({ mission: true, seen: how === 'another valley' })
    draw(power, 0, 1)
    is.mission = false
    draw(power, 1, 2)
    assert.equal(power.of.get('hall'), 1, 'the card of the mission')
    book.show({ hall: 'off' })
    power.update(2.1, how === 'another valley')
    assert.equal(power.of.get('hall'), 0, how)
    draw(power, 2.1, 3)
    assert.equal(power.of.get('hall'), 0, how)
  }
})

test('a house follows its own sign: porch, windows one after another, and the yard', () => {
  const { power, book } = evening()
  draw(power, 0, 1)
  assert.equal(power.of.get('brekka'), 0)
  book.light('brekka')
  const on = (turn: number) => lampAt(turn, power.of.get('brekka')!) > .5
  const beats = [homeBeats.porch, ...homeBeats.windows, homeBeats.yard], came: number[] = []
  for (let t = 1; t < 6; t += 1 / 60) {
    power.update(t)
    beats.forEach((s, i) => { if (came[i] === undefined && on(turnAt(s))) came[i] = t - 1 })
  }
  beats.forEach((s, i) => assert.ok(came[i] >= s && came[i] < s + .13, s + ' came at ' + came[i]))
  for (let i = 1; i < homeBeats.windows.length; i++) {
    const step = homeBeats.windows[i] - homeBeats.windows[i - 1]
    assert.ok(step > .249 && step < .401, 'steps of a quarter to four tenths of a second')
  }
  assert.equal(power.of.get('brekka'), 1)
  assert.equal(power.of.get('astun'), 0, 'nobody else has pulled a lever')
})

test('a film shows its own evening, and a house goes dark with its sign without a jump', () => {
  const { power, book } = evening({ seen: false })
  book.show({ hall: 'on' })
  draw(power, 0, 1)
  assert.equal(power.of.get('hall'), 1)
  book.show({ hall: 'stutter' })
  draw(power, 1, 2)
  assert.equal(power.of.get('hall'), 1, 'the tubes flicker, the house waits')
  book.show({ hall: 'off' })
  let last = 1
  for (let t = 2; t < 2.5; t += 1 / 60) {
    power.update(t)
    const now = power.of.get('hall')!
    assert.ok(now <= last && last - now < .1)
    last = now
  }
  assert.equal(last, 0)
})

test('a film with signs of its own says how its houses stand, seen or not', () => {
  const told: { value?: FilmHomes } = {}, book = new NeonBook(() => ({ getItem: () => null, setItem() {} }))
  const power = new HomePower(book, () => false, () => false, () => told.value)
  told.value = { hall: true, astun: true, saebol: false }
  book.show(allNeon('off'))
  draw(power, 0, 1)
  assert.deepEqual(homes.map(id => power.of.get(id)), [0, 1, 0, 1, 0])
  told.value = { hall: false, astun: true }
  draw(power, 1, 1.1)
  assert.ok(power.of.get('hall')! > 0 && power.of.get('hall')! < 1, 'dark with its sign, not at a stroke')
  draw(power, 1.1, 2)
  assert.deepEqual(homes.map(id => power.of.get(id)), [0, 1, 0, 0, 0])
})

test('each dwelling keeps its candle, and the windows of every wall come on in turn from the door', t => {
  furnish(t)
  for (const id of dwellings) {
    const windows = homeWindows(id, glass, lamp)
    assert.ok(windows.length > 3, id)
    // Whoever comes by sees one, from whatever side, and never two (farmCandle in the paint).
    const candles = windows.filter(w => w.candle > 0)
    for (let i = 0; i < 72; i++) {
      const x = Math.cos((i + .5) * Math.PI / 36), z = Math.sin((i + .5) * Math.PI / 36)
      const seen = candles.filter(w => {
        const ahead = w.nx * x + w.nz * z, side = w.nx * z - w.nz * x
        return ahead > 0 && Math.max(ahead, w.past[side > 0 ? 0 : 1]) > .7075
      })
      assert.equal(seen.length, 1, id + ' from ' + i * 5 + ' degrees')
    }
    // Hraun has an annex nine metres behind its front. Nobody before the house sees a candle in there.
    if (id === 'hraun') assert.ok(candles.some(w => w.nz > .9 && w.z > 7))
    for (const w of windows) assert.ok(w.turn > 0 && w.turn < 1, id)
    for (const level of [0, 1, 2] as const) {
      const shape = farmShape(id, level)
      if (!shape) continue
      homeShape(id, shape, glass, lamp)
      const turns = shape.getAttribute('homeTurn'), make = shape.getAttribute('make')
      let candles = 0
      for (let i = 0; i < turns.count; i++) {
        assert.ok(turns.getX(i) > 0 && turns.getX(i) < 1, id + level)
        if (turns.getY(i) > 0) { candles++; assert.equal(Math.round(make.getX(i) * 255), glass) }
      }
      assert.ok(candles >= 4, id + level + ' keeps its candle')
    }
  }
})

test('the light on the ground, the church and the lamps the cars see go dark and come back with their home', async t => {
  furnish(t)
  activateGraphics({ quality: 'high' })
  t.after(() => { neon.show(); activateGraphics({ quality: 'low' }) })
  const root = makeScenery(tracks.find(track => track.id === 'saebol')!, 'aurora'), camera = new T.PerspectiveCamera()
  const once = (vertex: string, name: string) => assert.ok(vertex.split('float farmOn(').length < 3 && vertex.split(' homeTurn;').length < 3, name)
  // Every paint is made ready as the graphics card would ask for it.
  const inside: { value: number }[] = [], ready = new Set<T.Material>(), glows: Glow[] = [], lods: T.LOD[] = []
  root.traverse(o => {
    glows.push(...(o.userData.glows as Glow[] | undefined) ?? [])
    if (o instanceof T.LOD && o.userData.model) lods.push(o)
    // A yard that is joined to its home twice has a program that does not link.
    for (const paint of [(o as T.Mesh).material ?? []].flat()) if (paint instanceof T.ShaderMaterial) once(paint.vertexShader, o.name)
    for (const paint of [(o as T.Mesh).material ?? []].flat()) if (!ready.has(paint) && (paint instanceof T.MeshLambertMaterial || paint instanceof T.MeshBasicMaterial || paint.userData.farm)) {
      ready.add(paint)
      const { vertexShader, fragmentShader, uniforms } = T.ShaderLib[paint instanceof T.MeshLambertMaterial ? 'lambert' : paint instanceof T.MeshBasicMaterial ? 'basic' : 'physical']
      const shader = { vertexShader, fragmentShader, uniforms: { ...uniforms }, defines: {} } as unknown as T.WebGLProgramParametersWithUniforms
      paint.onBeforeCompile(shader, {} as T.WebGLRenderer)
      once(shader.vertexShader, o.name)
      if (shader.uniforms.interior) inside.push(shader.uniforms.interior)
    }
  })
  assert.ok(lods.length > 10 && glows.length > 4 && inside.length)
  const light = () => [...inside.map(lamp => lamp.value), ...glows.map(glow => { const c = glow.colour as unknown as T.Color; return c.isColor ? c.r + c.g + c.b : 1 })]
  const drawn = async () => { await new Promise(done => setTimeout(done, 560)); for (const lod of lods) lod.update(camera) }
  await drawn()
  const full = light()
  assert.ok(full.every(k => k > 0))
  neon.show(allNeon('off'))
  await drawn()
  assert.ok(light().every(k => k === 0))
  neon.show(allNeon('on'))
  await drawn()
  assert.deepEqual(light(), full)
})
