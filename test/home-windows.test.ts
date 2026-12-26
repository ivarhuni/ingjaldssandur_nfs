import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { dwelling } from '../src/farm-buildings'
import { FarmKit } from '../src/farm-kit'
import { clearFarms, deliverFarms, farmFiles } from '../src/farm-models'
import { parcels } from '../src/farm-parcels'
import { farmSurfaces } from '../src/farm-surface'
import { homeWindows, type HomeWindow } from '../src/lit-homes'

const [glass, lamp] = ['glass', 'lamp'].map(name => farmSurfaces.indexOf(name))
const homes = ['brekka', 'astun', 'saebol', 'west', 'south', 'vonarland', 'hraun'] as const
// What the hand-built house does not have where the model has it: two panes behind the shed roofs, and a door 1.7 m further on.
const elsewhere = ['west -5.58 -6.60', 'west -5.58 5.20', 'hraun 5.77 1.86']

test('the same windows burn at every farm, whether the houses are models or built by hand', t => {
  t.after(clearFarms)
  for (const name of farmFiles.filter(name => name.endsWith('.farm'))) {
    const b = readFileSync('public/farms/' + name)
    deliverFarms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  }
  const rooms = new Map(homes.map(id => [id, homeWindows(id, glass, lamp) as readonly (HomeWindow & { lit: boolean })[]]))
  clearFarms()
  const wrong: string[] = []
  for (const id of homes) {
    const [, , , , w, d] = parcels.find(([key]) => key === id)!
    const kit = new FarmKit(() => 0, 'aurora'), burning: T.Vector3[] = [], draw = kit.draw.bind(kit)
    kit.draw = (shape, colour, matrix) => {
      // The lamps over the doors are panes too, but thin.
      const { x, y } = new T.Vector3().setFromMatrixScale(matrix)
      if (shape === 'pane' && Math.min(x, y) > .2) burning.push(new T.Vector3().setFromMatrixPosition(matrix))
      draw(shape, colour, matrix)
    }
    dwelling(kit.world, id, w, d)
    // Doors and the sea room have their glass on the near skin alone: kind 2, and 1 where it is lit.
    kit.finish().traverse(o => {
      const { position, finish } = (o as T.Mesh).geometry?.attributes ?? {}
      if (finish) for (let i = 0; i < position.count; i += 4) if (finish.getX(i) === 2 && finish.getY(i) > .5) {
        burning.push(new T.Vector3().fromBufferAttribute(position, i).lerp(new T.Vector3().fromBufferAttribute(position, i + 2), .5))
      }
    })
    const windows = rooms.get(id)!, name = (x: number, z: number) => `${id} ${x.toFixed(2)} ${z.toFixed(2)}`
    assert.ok(windows.length > 5, id)
    for (const { x, y, z, nx, nz, lit } of windows) {
      // Along the wall the two houses agree to a hand or two, in height to less than a floor.
      const near = burning.filter(at => {
        const dx = at.x - x, dz = at.z - z
        return Math.abs(dx * nz - dz * nx) < 1 && Math.abs(dx * nx + dz * nz) < 1.2 && Math.abs(at.y - y) < 1.6
      })
      if (near.length > 0 !== lit && !elsewhere.includes(name(x, z))) wrong.push(`${name(x, z)} at ${y.toFixed(2)} ${lit ? 'is dark' : 'burns'} by hand`)
    }
  }
  assert.deepEqual(wrong, [])
})
