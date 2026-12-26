import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { Texture, WebGLRenderer } from 'three'
import { deliverSkins, placeAhead, warmSkins, yardUniforms } from '../src/yard-skins'

test('surfaces that the card refuses leave no open picture and no sheet behind, and come at the second try', async t => {
  const said = t.mock.method(console, 'error', () => {}), open = new Set<object>(), sheets = new Map<Texture, boolean>()
  let pictures = 0, copies = 0
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, value: async () => {
    const picture = { width: 4, height: 4, close() { open.delete(picture) } }
    open.add(picture)
    pictures++
    return picture
  } })
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'createImageBitmap', saved); else Reflect.deleteProperty(globalThis, 'createImageBitmap') })
  const renderer = { capabilities: { getMaxAnisotropy: () => 4 },
    initTexture(sheet: Texture) { sheets.set(sheet, true); sheet.addEventListener('dispose', () => sheets.set(sheet, false)) },
    copyTextureToTexture() { if (++copies === 4) throw Error('Broken on purpose') } } as unknown as WebGLRenderer
  const file = readFileSync(new URL('../public/trackside/yard.skins', import.meta.url))
  deliverSkins(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
  await warmSkins()
  const first = pictures
  assert.equal(open.size, first)
  for (let k = 0; k < 100 && !said.mock.callCount(); k++) placeAhead(renderer, 0)
  assert.equal(said.mock.callCount(), 1)
  assert.equal(open.size, 0, 'pictures stay open')
  assert.deepEqual([...sheets.values()], [false, false], 'sheets nobody shows stay on the card')
  assert.equal(yardUniforms.yardOn.value, 0)
  await warmSkins()
  assert.equal(pictures, 2 * first)
  for (let k = 0; k < 100 && !yardUniforms.yardOn.value; k++) placeAhead(renderer, 0)
  assert.equal(yardUniforms.yardOn.value, 1)
  assert.equal(open.size, 0)
  assert.deepEqual([...sheets.values()], [false, false, true, true])
  assert.deepEqual([yardUniforms.yardColour.value, yardUniforms.yardRelief.value], [...sheets.keys()].slice(2))
})
