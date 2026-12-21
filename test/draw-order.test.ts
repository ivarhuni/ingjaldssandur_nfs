import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drawLast, solidOrder } from '../src/draw-order'

function fixture() {
  const programs = new Map<T.Material, { id: number }>()
  const order = solidOrder({ get: m => ({ currentProgram: programs.get(m) }) })
  let id = 0
  const item = (material: T.Material, z = 0, renderOrder = 0, groupOrder = 0) =>
    ({ id: id++, material, z, renderOrder, groupOrder }) as unknown as T.RenderItem
  return { programs, order, item }
}

test('solid objects are drawn one program at a time, then one material at a time, near to far', () => {
  const { programs, order, item } = fixture()
  const paint = [0, 1, 2].map(() => new T.MeshStandardMaterial()), glass = [0, 1, 2].map(() => new T.MeshBasicMaterial())
  for (const m of paint) programs.set(m, { id: 9 })
  for (const m of glass) programs.set(m, { id: 4 })
  const items = [0, 1, 2].flatMap(i => [item(paint[i], 5), item(glass[i], 3), item(paint[i], 1)])
  const sorted = items.slice().sort(order)
  assert.deepEqual(sorted.slice(0, 3).map(i => i.material), glass)
  assert.deepEqual(sorted.slice(3).map(i => [paint.indexOf(i.material as T.MeshStandardMaterial), i.z]),
    [[0, 1], [0, 5], [1, 1], [1, 5], [2, 1], [2, 5]])
})

test('explicit orders still come first, and the ground comes after everything of its own order', () => {
  const { programs, order, item } = fixture()
  const ground = new T.ShaderMaterial(), car = new T.MeshStandardMaterial(), sky = new T.ShaderMaterial(), fresh = new T.MeshBasicMaterial()
  programs.set(ground, { id: 1 })
  programs.set(sky, { id: 2 })
  programs.set(car, { id: 50 })
  drawLast(ground)
  const apron = item(car, 0, -2), dome = item(sky, 0, 10000), grouped = item(car, 0, 0, 1)
  const sorted = [dome, grouped, item(ground, .1), item(fresh), item(car, 9), apron].sort(order)
  assert.deepEqual(sorted.map(i => i.material), [car, car, fresh, ground, sky, car])
  assert.equal(sorted[0], apron)
  assert.equal(sorted.at(-1), grouped)
})

test('a material takes its place among the programs as soon as it has one', () => {
  const { programs, order, item } = fixture()
  const a = new T.MeshBasicMaterial(), b = new T.MeshBasicMaterial()
  programs.set(a, { id: 8 })
  assert.deepEqual([item(b), item(a)].sort(order).map(i => i.material), [a, b])
  programs.set(b, { id: 3 })
  assert.deepEqual([item(a), item(b)].sort(order).map(i => i.material), [b, a])
})
