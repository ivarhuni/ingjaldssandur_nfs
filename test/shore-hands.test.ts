import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Inputs, type MenuHand, type Nav } from '../src/input'
import { Glide, Hands, holdFirst, holdNext } from '../src/shore/hands'

const hand = (id:string, held:readonly Nav[] = [], taps:readonly Nav[] = []):MenuHand => ({id, name:id, held, taps})
const told = (presses:ReturnType<Hands['read']>) => presses.map(p => p.hand + ' ' + p.nav + (p.again ? ' again' : ''))

test('a held key says it again after 340 ms and then steadily, no more often on a fast screen than on a slow one', () => {
  const times = (hz:number) => {
    const hands = new Hands(), at:number[] = []
    hands.read(0, [hand('wasd')])
    for (let n = 1; n <= 2 * hz; n++) for (const _ of hands.read(n * 1000 / hz, [hand('wasd', ['down'])])) at.push(n * 1000 / hz)
    return at
  }
  const [slow, usual, fast] = [30, 60, 120].map(times)
  assert.equal(usual[0], 1000 / 60)
  assert.ok(Math.abs(usual[1] - usual[0] - holdFirst) < 1000 / 60)
  assert.ok(Math.abs(slow.length - fast.length) <= 1 && Math.abs(usual.length - fast.length) <= 1)
  assert.ok(Math.abs((fast.at(-1)! - fast[1]) / (fast.length - 2) - holdNext) < 2)
})

test('two people press at once and neither takes the other one’s press', () => {
  const hands = new Hands()
  hands.read(0, [hand('one'), hand('two')])
  assert.deepEqual(told(hands.read(16, [hand('one', ['right']), hand('two')])), ['one right'])
  assert.deepEqual(told(hands.read(32, [hand('one', ['right']), hand('two', ['right'])])), ['two right'])
  assert.deepEqual(told(hands.read(48, [hand('one', ['right']), hand('two')])), [])
  assert.deepEqual(told(hands.read(64, [hand('one', ['right']), hand('two', ['right'])])), ['two right'])
})

test('what was held when the page opened means nothing until it is let go', () => {
  const hands = new Hands()
  assert.deepEqual(told(hands.read(0, [hand('one', ['confirm','down'])])), [])
  for (let now = 16; now < 2000; now += 16) assert.deepEqual(told(hands.read(now, [hand('one', ['confirm','down'])])), [])
  assert.deepEqual(told(hands.read(2000, [hand('one', ['down'])])), [])
  assert.deepEqual(told(hands.read(2016, [hand('one', ['confirm','down'])])), ['one confirm'])
  hands.still()
  assert.deepEqual(told(hands.read(2032, [hand('one', ['confirm'], ['up'])])), [], 'a tap from before is not heard either')
  assert.deepEqual(told(hands.read(2048, [hand('one', ['confirm'], ['confirm'])])), ['one confirm'], 'let go and pressed anew between two pictures')
  // Another page: only what was on the way then is meant for the old one.
  hands.still('held')
  assert.deepEqual(told(hands.read(2064, [hand('one', ['confirm','down'])])), ['one down'], 'pressed in the very next picture')
})

test('a pad that disappears has let go, and must come to rest before it counts again', () => {
  const hands = new Hands(), keys = hand('keys')
  hands.read(0, [keys, hand('pad')])
  hands.read(16, [keys, hand('pad', ['right'])])
  assert.equal(hands.holds('pad','right'), true)
  hands.read(32, [keys])
  assert.equal(hands.holds('pad','right'), false)
  for (let now = 48; now < 3000; now += 16) assert.deepEqual(told(hands.read(now, [keys, hand('pad', ['right','confirm'])])), [])
  assert.deepEqual(told(hands.read(3000, [keys, hand('pad', ['confirm'])])), [], 'half let go is not at rest')
  hands.read(3016, [keys, hand('pad')])
  assert.deepEqual(told(hands.read(3032, [keys, hand('pad', ['confirm'])])), ['pad confirm'])
  assert.deepEqual(told(hands.read(3048, [keys, hand('pad', ['confirm']), hand('new', ['down'])])), ['new down'],
    'a browser shows a pad at its first press, and that press counts')
})

test('a tap between two pictures counts, and the key that came last leads', () => {
  const hands = new Hands()
  hands.read(0, [hand('one')])
  assert.deepEqual(told(hands.read(16, [hand('one', [], ['down'])])), ['one down'])
  assert.deepEqual(told(hands.read(32, [hand('one', ['down'], ['down'])])), ['one down'])
  assert.deepEqual(told(hands.read(48, [hand('one', ['down','right'])])), ['one right'])
  const later:string[] = []
  for (let now = 64; now < 1000; now += 16) later.push(...told(hands.read(now, [hand('one', ['down','right'])])))
  assert.ok(later.length > 3 && later.every(s => s === 'one right again'))
})

test('an amount runs 60 % a second and comes to rest on the next step of 5', () => {
  const up = new Glide(.8, 1, 0)
  assert.ok(Math.abs(up.at(100) - .86) < 1e-9)
  up.release(120)
  assert.ok(up.at(130) > up.at(120))
  assert.equal(up.over(130), false)
  assert.equal(up.over(200), true)
  assert.ok(Math.abs(up.at(5000) - .9) < 1e-9)
  assert.equal(up.rest, .9)
  const down = new Glide(.12, -1, 0)
  down.release(10)
  assert.ok(Math.abs(down.at(1000) - .1) < 1e-9)
  const barely = new Glide(.5, 1, 0)
  barely.release(8)
  assert.ok(Math.abs(barely.at(1000) - .5) < 1e-9, 'a step it has hardly left holds it')
  for (const [from, dir, end] of [[.9, 1, 1], [.1, -1, 0]] as const) {
    const glide = new Glide(from, dir, 0)
    assert.equal(glide.at(9000), end)
    glide.release(9000)
    assert.equal(glide.at(9100), end)
    assert.equal(glide.over(9100), true)
  }
})

const joystick = (id:string, index:number) => ({id, index, axes:[0,0,0,0], buttons:Array<number>(18).fill(0)})
function desk() {
  const bus = new EventTarget(), memory = new Map<string,string>(), pads:ReturnType<typeof joystick>[] = []
  const host = Object.assign(bus, {
    navigator:{getGamepads:() => pads.map(d => ({...d, connected:true, mapping:'standard', buttons:d.buttons.map(value => ({value, pressed:value > .5}))}))},
    localStorage:{getItem:(key:string) => memory.get(key), setItem:(key:string, val:string) => memory.set(key, val)},
  }) as unknown as Window
  const key = (code:string, down = true, repeat = false) => bus.dispatchEvent(
    Object.assign(new Event(down ? 'keydown' : 'keyup', {cancelable:true}), {code, repeat}))
  const input = new Inputs(host)
  const read = () => {
    input.poll()
    input.actions(false)
    return Object.fromEntries(input.hands().map(h => [h.pad ? h.name : h.id, [h.held.join(), h.taps.join()].join('|')]))
  }
  return {input, key, pads, read, host}
}

test('the two halves of the keyboard and every pad are hands of their own', () => {
  const {key, pads, read} = desk()
  pads.push(joystick('Xbox Wireless Controller', 0), joystick('DualSense', 1), joystick('DualShock 4', 2), joystick('Nintendo Switch Pro Controller', 3))
  key('KeyD');key('ArrowDown');key('Enter');key('Enter', false)
  pads[0].buttons[0] = 1;pads[1].buttons[13] = 1;pads[2].axes[0] = -1;pads[3].buttons[1] = 1
  assert.deepEqual(read(), {wasd:'right|right', arrows:'down|down', keys:'|confirm', Xbox:'confirm|', DualSense:'down|', 'DualShock 4':'left|', 'Switch Pro':'confirm|'})
  assert.deepEqual(read(), {wasd:'right|', arrows:'down|', keys:'|', Xbox:'confirm|', DualSense:'down|', 'DualShock 4':'left|', 'Switch Pro':'confirm|'})
  key('KeyD', true, true)
  assert.equal(read().wasd, 'right|', 'the keyboard’s own repeat is not a press')
})

test('a hand is still on its key after a page has changed, and nowhere after the window lost it', () => {
  const {input, key, read, host} = desk()
  key('ArrowRight')
  read()
  input.clear()
  assert.equal(read().arrows, 'right|')
  host.dispatchEvent(new Event('blur'))
  assert.equal(read().arrows, '|')
  key('ArrowRight', true, true)
  assert.equal(read().arrows, '|')
})

test('a stick that trembles at the edge is one press', () => {
  const {pads, read} = desk(), pad = joystick('Xbox Wireless Controller', 0)
  pads.push(pad)
  const hands = new Hands()
  hands.read(0, [hand('Xbox')])
  let presses = 0
  for (let n = 1; n < 20; n++) {
    pad.axes[0] = n % 2 ? .63 : .57
    presses += hands.read(n * 8, [hand('Xbox', (read().Xbox.split('|')[0] || undefined)?.split(',') as Nav[] ?? [])]).length
  }
  assert.equal(presses, 1)
  pad.axes[0] = .3
  assert.equal(read().Xbox, '|')
})

test('nobody walks the menu while a key is being bound, and the key that was bound does nothing until it is pressed again', () => {
  const {input, key, pads, read} = desk(), pad = joystick('Xbox Wireless Controller', 0)
  pads.push(pad)
  read()
  const hands = new Hands()
  hands.read(0, input.hands())
  input.begin('controller', 'boost', input.devices[0])
  assert.deepEqual(input.hands(), [])
  hands.read(16, input.hands())
  key('KeyS')
  assert.deepEqual(input.hands(), [])
  pad.buttons[0] = 1
  for (let n = 0; n < 4; n++) { input.poll();input.actions(false);assert.deepEqual(told(hands.read(32 + n, input.hands())), []) }
  assert.equal(input.capture, undefined)
  pad.buttons[0] = 0
  input.poll();hands.read(110, input.hands())
  pad.buttons[0] = 1
  input.poll()
  assert.deepEqual(told(hands.read(120, input.hands())), ['web:Xbox Wireless Controller confirm'])
})

test('a pad that comes back with a button down chooses nothing in a menu that has never seen it', () => {
  for (const [name, button] of [['Nintendo Switch Pro Controller', 1], ['Xbox Wireless Controller', 0], ['stick', 0]] as const) {
    const {input, pads, read} = desk(), pad = joystick(name === 'stick' ? 'DualSense' : name, 0), press = (on:boolean) => { if (name === 'stick') pad.axes[1] = on ? 1 : 0; else pad.buttons[button] = on ? 1 : 0 }
    pads.push(pad)
    // Somebody drives with it, and it is lost.
    press(true);input.poll();input.actions(true);input.drive()
    pads.pop();input.poll()
    input.clear()
    const hands = new Hands(), look = (now:number) => { input.poll();input.actions(false);return told(hands.read(now, input.hands())) }
    look(0)
    pads.push(pad)
    for (let now = 16; now < 1000; now += 16) assert.deepEqual(look(now), [], name)
    press(false);assert.deepEqual(look(1000), [])
    press(true);assert.equal(look(1016).length, 1, 'let go and pressed anew it counts')
    void read
  }
})
