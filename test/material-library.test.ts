import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as T from 'three'
import book from '../src/material-book.json'
import { cardOf, groundGLSL, grounds, nearGrounds } from '../src/material-glsl'
import { dressFitting, dressGround, fittings, groundUniforms, hangMaterials, hasMaterial, libraryMaterial, metreUV } from '../src/material-library'

const folder = join(import.meta.dirname, '../public/materials')
test('every surface in the book has its two pictures and is known to the library', () => {
  const known: readonly string[] = [...grounds, ...fittings]
  let bytes = 0
  for (const id of Object.keys(book)) {
    assert(known.includes(id), id + ' is in no list')
    for (const end of ['c', 'n']) {
      const file = join(folder, id + '-' + end + '.webp')
      assert(existsSync(file), file)
      assert.equal(readFileSync(file).subarray(8, 12).toString(), 'WEBP')
      bytes += statSync(file).size
    }
    const card = cardOf(id)
    assert(card.size >= .5 && card.size <= 20 && card.depth > 0 && card.depth < 3, id)
    for (const c of card.colour) assert(c > .003 && c < .95, id + ' has a colour no surface has')
  }
  assert(bytes < 40e6, 'The library has grown to ' + (bytes / 1e6).toFixed(1) + ' MB')
})
test('without files everything keeps its old look and nothing asks the graphics card', async () => {
  assert.equal(hasMaterial('gravel-loose'), false)
  await hangMaterials(undefined as never)
  const plain = new T.MeshStandardMaterial(), before = plain.onBeforeCompile
  assert.equal(dressGround(plain, 'gravel-loose').onBeforeCompile, before)
  const steel = libraryMaterial('galvanised', { color: '#ffffff' })
  assert.equal(steel.map, null)
  assert.equal(libraryMaterial('corrugated', { paint: '#14233b' }).color.getHexString(), '14233b')
})
test('the shader names every layer', () => {
  grounds.forEach((id, i) => assert(groundGLSL.includes('#define GROUND_' + id.toUpperCase().replace(/-/g, '_') + ' ' + i + '\n')))
  assert.equal((groundGLSL.match(/groundSize\[\d+\] = float\[\]\(([^)]*)\)/)?.[1] ?? '').split(',').length, grounds.length)
})
test('gravel and turf keep the sharp arrays, the rest shares the smaller pair', () => {
  assert.deepEqual(grounds.slice(0, nearGrounds), ['gravel-loose', 'gravel-hard', 'turf'])
  assert.equal(groundUniforms.groundColour.value.image.depth, nearGrounds)
  assert.equal(groundUniforms.groundReliefFar.value.image.depth, grounds.length - nearGrounds)
  const near = groundGLSL.replace(/#ifndef GROUND_NEAR[\s\S]*?#endif/g, '')
  assert(!near.includes('Far,') && !near.includes('groundColourFar'), 'GROUND_NEAR leaves the second pair out')
  assert.deepEqual(Object.keys(Object.assign({}, groundUniforms)), ['groundColour', 'groundRelief', 'groundColourFar', 'groundReliefFar'])
})
test('paint goes on last and leaves the owner\'s own shader alone', () => {
  const wall = new T.MeshStandardMaterial(); let mine = 0
  wall.onBeforeCompile = () => { mine++ }
  const key = wall.customProgramCacheKey()
  dressFitting(wall, '#ff0000')
  const shader = { uniforms: {} as { libraryPaint?: { value: T.Color } }, vertexShader: '', fragmentShader: T.ShaderLib.standard.fragmentShader }
  wall.onBeforeCompile(shader as never, undefined as never)
  assert.equal(mine, 1)
  assert(!('libraryPaint' in shader.uniforms), 'without pictures there is nothing to paint')
  wall.map = wall.aoMap = new T.Texture()
  wall.onBeforeCompile(shader as never, undefined as never)
  const paint = (shader.uniforms as { libraryPaint?: { value: T.Color } }).libraryPaint!.value
  assert(paint.r > 1 && paint.g === 0)
  assert.equal((shader.fragmentShader.match(/directLight\.color \*= mix\(librarySurface/g) ?? []).length, 3)
  assert.notEqual(wall.customProgramCacheKey(), key)
})
test('metreUV measures in metres, v is up on walls', () => {
  const g = metreUV(new T.BoxGeometry(4, 2, 1)), uv = g.getAttribute('uv'), p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) < .5) assert.equal(uv.getY(i), Math.fround(p.getY(i)))
  const u = Array.from({ length: uv.count }, (_, i) => uv.getX(i))
  assert.equal(Math.max(...u) - Math.min(...u), 4)
})
