import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { fastNormals } from '../src/fast-normals'

const bytes = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
function same(make: () => T.BufferGeometry, name: string) {
  const a = make(), b = make()
  a.computeVertexNormals()
  assert.equal(fastNormals(b), b)
  const x = a.attributes.normal, y = b.attributes.normal
  assert.ok(bytes(x.array as Float32Array).equals(bytes(y.array as Float32Array)), name)
  assert.equal((y as T.BufferAttribute).version, (x as T.BufferAttribute).version, name + ' uploads as often')
  assert.equal(y.itemSize, 3)
}

// A fold, a crease and corners used by many faces, in single precision.
function bent(columns: number, rows: number, wide = false) {
  const g = new T.PlaneGeometry(7.3, 4.1, columns, rows)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + .013 * Math.sin(i * 7.1), p.getY(i) * 1.07, Math.sin(p.getX(i) * 2.3) * Math.cos(p.getY(i) * 3.1))
  g.deleteAttribute('normal')
  if (wide) g.setIndex(new T.Uint32BufferAttribute(Array.from(g.index!.array), 1))
  return g
}

test('the fast normals are the normals of three, byte for byte', () => {
  same(() => bent(31, 17), '16-bit index')
  same(() => bent(31, 17, true), '32-bit index')
  same(() => bent(31, 17).toNonIndexed(), 'triangle list')
  same(() => new T.TorusKnotGeometry(1.3, .31, 160, 12), 'normals already there')
  same(() => new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([], 3)), 'no corners')
})

test('folded, flat and repeated corners match too', () => {
  const g = () => new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1e-20,0,0, 3e18,2,1, 0,-0,5e-39], 3))
    .setIndex([0,1,2, 2,1,0, 0,0,1, 3,3,3, 4,5,1, 1,4,1, 0,3,5])
  same(g, 'degenerate faces')
})

test('anything else goes through three itself', () => {
  same(() => {
    const g = bent(9, 5), from = g.attributes.position
    const mixed = new T.InterleavedBuffer(new Float32Array(from.count * 5), 5)
    for (let i = 0; i < from.count; i++) for (let k = 0; k < 3; k++) mixed.array[i * 5 + k] = from.array[i * 3 + k]
    return g.setAttribute('position', new T.InterleavedBufferAttribute(mixed, 3, 0))
  }, 'interleaved positions')
  same(() => bent(9, 5).setAttribute('position', new T.Float16BufferAttribute(Array.from({length: 180}, (_, i) => i % 7), 3)), 'half floats')
  const empty = new T.BufferGeometry()
  assert.equal(fastNormals(empty).attributes.normal, undefined)
})

test('the game computes its normals in one place', () => {
  const folder = new URL('../src/', import.meta.url)
  const slow = readdirSync(folder, {recursive: true, encoding: 'utf8'}).filter(f => f.endsWith('.ts') && f !== 'fast-normals.ts' &&
    readFileSync(new URL(f, folder), 'utf8').includes('.computeVertexNormals('))
  assert.deepEqual(slow, [])
})
