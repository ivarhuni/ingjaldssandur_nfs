import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { height, language, option, shoreGame, width } from './shore-game.mjs'

// Pictures of who sits where, in the real game with controllers made up in the browser: one is unplugged on the road,
// another one takes its seat, and Enter goes on with the keyboard. It shows what npx vite build made last.
//   node scripts/seats-stills.mjs (--only=race, keys, solo, story or arena, --size=900x560, --en)
const only = option('only'), folder = '.studio/check-seats/look/' + width + 'x' + height + '-' + language, high = {assist:true, quality:'high'}
await mkdir(folder, {recursive:true})
const game = await shoreGame({init:() => {
  window.pads = []
  window.plug = (index, id = 'DualSense Wireless Controller') => { window.pads.push({id, index, connected:true, mapping:'standard', axes:[0,0,0,0], buttons:Array.from({length:18}, () => ({value:0, pressed:false, touched:false}))}) }
  window.pull = index => { window.pads = window.pads.filter(p => p.index !== index) }
  Object.defineProperty(navigator, 'getGamepads', {value:() => window.pads})
}})
const start = async (name, pads) => {
  const s = await game.open(high)
  await s.page.evaluate(n => { for (let i = 0; i < n; i++) window.plug(i) }, pads)
  await s.rest(300)
  const button = async (index, i, on) => { await s.page.evaluate(([index, i, on]) => { const b = window.pads.find(p => p.index === index).buttons[i];b.value = +on;b.pressed = on }, [index, i, on]);await s.rest(80) }
  return Object.assign(s, {
    async shot(what, rest = 900) { await s.rest(rest);await s.page.screenshot({path:folder + '/' + name + '-' + what + '.jpg', quality:88}) },
    hold:(index, i) => button(index, i, true), let:(index, i) => button(index, i, false),
    async press(index, i) { await button(index, i, true);await button(index, i, false) },
    pull:index => s.page.evaluate(i => window.pull(i), index), plug:index => s.page.evaluate(i => window.plug(i), index),
    screen:() => s.page.evaluate(() => document.body.dataset.screen),
    said:() => s.page.evaluate(() => document.querySelector('#shore .sl-page:not([inert]) .sl-say')?.innerText ?? ''),
  })
}
const plays = {
  async race() {
    const s = await start('race', 2)
    await s.pair();for (const k of ['w','ArrowUp']) await s.page.keyboard.up(k)
    await s.hold(0, 7);await s.hold(1, 7);await s.rest(2500);await s.shot('drive', 0)
    await s.pull(1);await s.on('pause');await s.shot('lost')
    console.log('lost:', await s.said())
    await s.let(0, 7);await s.press(0, 0);assert.equal(await s.screen(), 'pause', 'the other one does not drive on alone')
    await s.shot('refused', 100)
    await s.plug(4);await s.rest(200);await s.hold(4, 3);await s.on('race');await s.let(4, 3);await s.hold(4, 7);await s.hold(0, 7);await s.shot('back', 2500)
    await s.close()
  },
  async keys() {
    const s = await start('keys', 2)
    await s.pair();for (const k of ['w','ArrowUp']) await s.page.keyboard.up(k)
    await s.pull(0);await s.on('pause');await s.shot('lost');console.log('lost:', await s.said())
    await s.key('Enter');await s.on('race');await s.page.keyboard.down('w');await s.shot('back', 2500)
    await s.page.keyboard.up('w');await s.pull(1);await s.on('pause');await s.shot('second');console.log('second:', await s.said())
    await s.key('Enter');await s.on('race');await s.shot('shared', 1500)
    await s.close()
  },
  async solo() {
    const s = await start('solo', 1)
    await s.race();await s.page.keyboard.up('ArrowUp');await s.hold(0, 7);await s.rest(2000)
    await s.pull(0);await s.on('pause');await s.shot('lost');console.log('solo:', await s.said())
    await s.key('Escape');assert.equal(await s.screen(), 'pause', 'Esc does not drive on with nothing')
    await s.plug(0);await s.rest(200);await s.press(0, 1);await s.on('race');await s.shot('back')
    await s.close()
  },
  /** Two in one car: whose controller is gone is waited for there as well. */
  async story() {
    const s = await start('story', 2)
    await s.act('story');await s.on('players');await s.act('players-2')
    for (let n = 0; n < 12 && !['field','race'].includes(await s.screen()); n++) { await s.key('Enter');await s.rest(1500) }
    await s.rest(6000);await s.shot('drive')
    await s.pull(1);await s.page.waitForFunction(() => ['field-pause','pause'].includes(document.body.dataset.screen));await s.shot('lost');console.log('story:', await s.said())
    await s.plug(1);await s.rest(200);await s.press(1, 0);await s.rest(300);assert.ok(['field','race'].includes(await s.screen()));await s.shot('back')
    await s.close()
  },
  /** Karmageddon for four: three controllers and the keyboard. */
  async arena() {
    const s = await start('arena', 3)
    await s.act('events');await s.on('events');await s.act('arena');await s.on('players');await s.act('players-2');await s.on('activity')
    await s.act('play-field');await s.on('field');await s.rest(2500)
    await s.page.keyboard.press('w');await s.rest(400)
    for (const i of [0, 1, 2]) { await s.press(i, 7);await s.rest(400) }
    await s.shot('sat')
    // It begins when everybody holds the gas.
    await s.page.keyboard.down('w');for (const i of [0, 1, 2]) await s.hold(i, 7)
    await s.rest(9000);await s.page.keyboard.up('w');for (const i of [0, 1]) await s.let(i, 7)
    await s.shot('round')
    await s.pull(2);await s.on('field-pause');await s.shot('lost');console.log('arena:', await s.said())
    await s.press(0, 0);assert.equal(await s.screen(), 'field-pause')
    await s.plug(5);await s.rest(200);await s.press(5, 0);await s.on('field');await s.shot('back')
    await s.close()
  },
}
try {
  for (const [name, play] of Object.entries(plays)) if (!only || only === name) await play()
  assert.deepEqual(game.errors, [])
} finally { await game.close() }
