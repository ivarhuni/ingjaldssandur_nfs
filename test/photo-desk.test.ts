import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { MiniElement, parse } from './mini-dom'
import { photoRoom } from './photo-room'

const frame = 1 / 60

test('a photograph shows the light that was chosen, however quickly the shutter is pressed', async t => {
  const room = await photoRoom(t, { light: 'aurora' }), { photo, log } = room
  photo.draw(frame)
  photo.nav('up')
  room.key('Space')
  for (let i = 0; i < 12; i++) photo.draw(.125)
  assert.ok(!log.some(l => l.startsWith('develop')), 'nothing is taken in the old light')
  await room.light()
  log.length = 0
  for (let i = 0; i < 6; i++) photo.draw(frame)
  assert.equal(log[0], 'draw rain', 'the new light is seen first')
  assert.deepEqual(log.filter(l => l.startsWith('develop')), ['develop rain'], 'one press, one photograph')
  // And when the light changes after the press, the picture is of the light that is lit.
  room.key('Space')
  photo.draw(frame)
  photo.nav('up')
  photo.draw(frame)
  assert.equal(log.filter(l => l.startsWith('develop')).at(-1), 'develop rain')
})

test('every print is marked by its own file, and the second waits for the first', async t => {
  const room = await photoRoom(t), { photo, saves } = room
  const shoot = () => { room.key('Space'); photo.draw(frame); photo.draw(frame) }
  photo.draw(frame)
  shoot()
  await room.settled()
  shoot()
  await room.settled()
  assert.deepEqual(room.prints(), ['', ''])
  assert.equal(saves.length, 1, 'the disk takes one at a time')
  saves[0](true)
  await room.settled()
  assert.deepEqual(room.prints(), ['kept', ''])
  assert.equal(saves.length, 2)
  saves[1](false)
  await room.settled()
  assert.deepEqual(room.prints(), ['kept', 'lost'])
})

test('hiding the controls leaves the paper, the flash and the shutter of the light on the picture', async () => {
  const hiding = (await Promise.all(['src/style.css', 'src/show/photo.css'].map(name => readFile(new URL('../' + name, import.meta.url), 'utf8')))).join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(line => line.includes('clean') && line.includes('visibility:hidden'))
    .map(line => line.slice(0, line.indexOf('{')).trim().replace(/:not\(([^)]*)\)/g, (_, list: string) => list.split(',').map(one => ':not(' + one + ')').join('')))
  assert.ok(hiding.length >= 2)
  const body = new MiniElement('body')
  body.dataset.screen = 'photo'
  body.append(...parse('<main id="ui" class="clean"><header></header><div class="photo-desk"><canvas class="photo-paper"></canvas><div class="photo-tools"></div><div class="photo-iris"></div><div class="photo-flash"></div></div></main>'))
  const page = new MiniElement('html')
  page.append(body)
  const hidden = new Set(hiding.flatMap(rule => page.querySelectorAll(rule)))
  const seen = (name: string) => { for (let el: MiniElement | undefined = page.querySelector(name)!; el; el = el.parent) if (hidden.has(el)) return false; return true }
  assert.deepEqual(['.photo-paper', '.photo-flash', '.photo-iris', '.photo-tools', 'header'].map(seen), [true, true, true, false, false])
})
