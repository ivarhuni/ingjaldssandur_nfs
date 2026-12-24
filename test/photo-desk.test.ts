import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { MiniElement, parse } from './mini-dom'
import { Inputs } from '../src/input'
import { keyboard, photoRoom } from './photo-room'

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

test('Enter is for the tool that is lit, the space bar and the button of a pad for the shutter', async t => {
  const room = await photoRoom(t), { photo, ui, log } = room, taken = () => { for (let i = 0; i < 3; i++) photo.draw(frame); return log.filter(l => l.startsWith('develop')).length }
  photo.draw(frame)
  let seen = true
  const paper = ui.querySelector('[data-photo=paper]')!, { matches } = paper
  paper.matches = selector => selector === ':focus-visible' ? seen : matches.call(paper, selector)
  paper.focus()
  room.key('Enter')
  photo.nav('confirm')
  assert.equal(taken(), 0)
  assert.ok(paper.classList.contains('on'))
  photo.nav('confirm')
  assert.equal(taken(), 1, 'a pad')
  room.key('Space')
  assert.equal(taken(), 2)
  // A mouse has been on the tool: nothing is lit, so Enter is the shutter again.
  seen = false
  room.key('Enter')
  photo.nav('confirm')
  assert.equal(taken(), 3)
})

test('half a Joy-Con reaches every tool and every value, and only half a Joy-Con is told so', async t => {
  let keys: ReturnType<NonNullable<Parameters<typeof photoRoom>[1]>['keys'] & object> = keyboard
  const room = await photoRoom(t, { keys: () => keys }), { photo, ui } = room
  const sign = (key: string) => { const k = ui.querySelector('[data-key=' + key + ']')!; return k.parentElement!.hidden ? '' : k.textContent }
  const press = (button: number, joy: 'right' | 'pair' = 'right') => { const buttons = Array(10).fill(0); photo.draw(frame, { joy, axes: [0, 0], buttons }); buttons[button] = 1; photo.draw(frame, { joy, axes: [0, 0], buttons }); photo.draw(frame, { joy, axes: [0, 0], buttons }); photo.draw(frame, { joy, axes: [0, 0], buttons: Array(10).fill(0) }) }
  photo.draw(frame)
  assert.equal(sign('fly'), 'WASD')
  assert.equal(sign('tool'), '')
  keys = { fly: 'Stick', look: '', place: 'R', car: 'ZR', tool: 'Y', change: 'B', shoot: 'X' }
  photo.draw(frame)
  assert.deepEqual(['fly', 'look', 'place', 'car', 'tool', 'change', 'shoot'].map(sign), ['Stick', '', 'R', 'ZR', 'Y', 'B', 'X'])
  const on = () => ui.querySelector('.photo-tools .on')!.dataset.photo, tools = [on()]
  for (let i = 0; i < 6; i++) { press(3); tools.push(on()) }
  assert.deepEqual(tools, ['light', 'lens', 'blur', 'speed', 'lean', 'paper', 'light'])
  press(3)
  const lens = () => ui.querySelector('[data-photo=lens]')!.textContent, seen = new Set<string>()
  for (let i = 0; i < 9; i++) { press(2); seen.add(lens()) }
  assert.ok(seen.size > 3, 'every lens, and round again: ' + [...seen])
  press(3, 'pair')
  assert.equal(on(), 'lens', 'a whole pad has its arrows')
  // The pad is unplugged: the signs are those of the keyboard again.
  keys = keyboard
  photo.draw(frame)
  assert.deepEqual(['fly', 'look', 'place', 'car', 'tool', 'change', 'shoot'].map(sign), ['WASD', 'Mouse', 'Q', 'E', '', '', '␣'])
})

test('a push of a stick takes the camera, and its name is the stick and not its click', () => {
  const pads = [{ id: 'Nintendo Switch Pro Controller', index: 0, axes: [0, 0, 0, 0], buttons: Array<number>(18).fill(0), connected: true, mapping: 'standard' }]
  const host = Object.assign(new EventTarget(), { navigator: { getGamepads: () => pads.map(p => ({ ...p, buttons: p.buttons.map(value => ({ value, pressed: value > .5 })) })) }, localStorage: { getItem: () => null, setItem() {} } })
  const input = new Inputs(host as unknown as Window)
  input.flying = 'camera'
  for (const axes of [[0, 0, 0, -1], [0, -1, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1]]) {
    host.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyW' }))
    host.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyW' }))
    pads[0].axes = [0, .1, 0, .2]
    input.poll()
    assert.equal(input.device, 'Keyboard', 'a stick that rests badly takes nothing')
    pads[0].axes = axes
    input.poll()
    assert.equal(input.device, 'Switch Pro', axes.join())
    assert.deepEqual(input.actions(false), [])
  }
  assert.deepEqual([input.stickLabel('left'), input.stickLabel('right'), input.placeLabel(4), input.placeLabel(5)], ['Left stick', 'Right stick', 'L', 'R'])
  pads[0].id = 'Joy-Con (R)'
  input.poll()
  assert.deepEqual([input.stickLabel('left'), input.stickLabel('right'), input.placeLabel(4), input.placeLabel(5), input.placeLabel(3), input.placeLabel(2)], ['Stick', '', 'R', 'ZR', 'Y', 'B'])
})

test('a print lies beside the tools and keeps its shape, on a wide and on a narrow screen', async () => {
  const css = (await readFile(new URL('../src/show/photo.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, ''), rule = (name: string) => css.split('\n').find(line => line.startsWith(name + ' {'))!
  const prints = rule('.photo-prints'), canvas = rule('.photo-prints canvas'), free = Number(prints.match(/--free:calc\(50vw - var\(--pad,4vh\) - ([\d.]+)vh\)/)![1])
  assert.match(canvas, /height:auto;width:auto;max-height:22vh;max-width:min\(38vh,var\(--free\)\)/)
  const tool = Number(rule('.photo-tools button').match(/width:([\d.]+)vh/)![1]), gap = Number(rule('.photo-tools').match(/gap:([\d.]+)vh/)![1])
  for (const [w, h] of [[1024, 768], [1280, 720], [1512, 982], [900, 740]]) {
    const vh = h / 100, pad = Math.min(200, Math.max(27, .056 * w)), wide = Math.min(38 * vh, w / 2 - pad - free * vh, 22 * vh * 2.39), tall = Math.min(22 * vh, wide / 2.39)
    // The card, its tilt of six degrees, the mark on its corner. And the row with its first tool in hand, a third larger.
    const right = pad + wide + 1.4 * vh + tall * .105 + 1.8 * vh, left = w / 2 - (6 * tool + 5 * gap + 3.2) / 2 * vh - tool * .2 * vh
    assert.ok(right < left, w + ' x ' + h + ': ' + right.toFixed() + ' < ' + left.toFixed())
    assert.ok(wide > 14 * vh, w + ' x ' + h + ' leaves a print to look at')
  }
})
