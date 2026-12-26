import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Load, Lump, mousse, Stain } from '../src/missions/moka/mousse'

// What can go wrong with the muck without anybody seeing it in a still picture.

test('a bed that is tipped is empty in the very next picture, at any frame rate', () => {
  for (const hz of [30, 60, 144]) {
    const load = new Load(mousse(), { wide: 2.4, long: 5, high: 1.2 })
    load.fill(1); load.update(1 / hz)
    assert.ok(load.mesh.visible, 'a full one is seen')
    // As tip.ts does it in the tick in which the last of it has gone over the edge.
    load.slide(1); load.slide(0); load.fill(0); load.update(1 / hz)
    assert.equal(load.mesh.visible, false, 'the old load lies in the bed again at ' + hz + ' Hz')
  }
})

/** One in his clothes, without a head: it is the cloth that these two are about. */
const dressed = () => {
  const person = new T.Group(), cloth = new T.MeshLambertMaterial(), body = new T.Mesh(new T.CylinderGeometry(.2, .2, 1.8, 12, 40).translate(0, .9, 0), cloth)
  person.add(body)
  return { person, body, cloth }
}
test('the clothes leave nothing on the graphics card, however often they were dirty', () => {
  const { person, body, cloth } = dressed(), g = body.geometry, card = new Set<unknown>()
  // The card as three keeps it: what is drawn is sent, and dispose() frees what the geometry holds at that moment.
  const drawn = () => { for (const a of Object.values(g.attributes)) card.add(a) }
  g.addEventListener('dispose', () => { for (const a of Object.values(g.attributes)) card.delete(a) })
  drawn()
  const clean = card.size
  for (let visit = 0; visit < 3; visit++) {
    const stain = new Stain(person)
    stain.cover(1); drawn(); stain.dispose()
    assert.equal(body.material, cloth, 'his own paint is back')
    assert.equal(card.size, clean + 1, 'one more, and the same one every time')
  }
  g.dispose()
  assert.equal(card.size, 0)
})
test('the muck round the ankles has a thickness from the soles up, on every card', () => {
  const { person, body } = dressed(), stain = new Stain(person), shader = { vertexShader: '#include <begin_vertex>', fragmentShader: '', uniforms: {} }
  ;(body.material as T.Material).onBeforeCompile(shader as unknown as T.WebGLProgramParametersWithUniforms, undefined as unknown as T.WebGLRenderer)
  const said = /float (top = [^;]+);/.exec(shader.vertexShader)?.[1]
  assert.ok(said, 'the shader works out how thick it lies')
  // The very line of the shader, counted here. pow() of a negative number is anything at all in GLSL: here it is no number.
  const clamp = (v: number) => Math.min(1, Math.max(0, v)), glsl = {
    mix: (a: number, b: number, k: number) => a + (b - a) * k, step: (a: number, v: number) => +(v >= a), exp: Math.exp,
    smoothstep: (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k) }, pow: (a: number, b: number) => a < 0 ? NaN : a ** b,
  }
  const ankle = new Function(...Object.keys(glsl), 'stand', 'stainAt', 'let ' + said + '; return ankle') as (...a: unknown[]) => number
  const high = 1.8, at = (y: number) => ankle(...Object.values(glsl), { x: 0, y, z: 0, w: 2 }, { x: 1, y: 99, z: 1.5, w: high })
  for (let y = 0; y < high; y += .01) assert.ok(at(y) >= 0 && at(y) <= 1, 'no thickness at ' + y.toFixed(2) + ' m: ' + at(y))
  assert.ok(at(high * .085) > .99, 'thickest at the ankle')
  assert.ok(Math.abs(at(high * .085 - .03) - at(high * .085 + .03)) < 1e-6, 'as much below it as above')
  stain.dispose()
})
test('what has lain there all winter does not gleam until it is pulled loose', () => {
  const lump = new Lump(mousse(), 5, { big: true }), wet = () => (lump.mesh.geometry.attributes.muck.array as Float32Array)[3]
  assert.ok(wet() < .3)
  lump.update(1 / 60)
  assert.ok(wet() < .3, 'the first picture made it freshly cut')
  lump.fresh(); lump.update(1 / 60)
  assert.ok(wet() > .9, 'pulled loose it is wet')
  lump.mesh.geometry.dispose()
})
