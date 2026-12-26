import assert from 'node:assert/strict'
import { shoreGame } from './shore-game.mjs'

// Two people with a controller each, in the game as it was built last: what is pressed in one moment, a menu that is shut in the
// middle of a change, and a controller that is lost while any page stands open. Real time, and the controllers are pretended.
const pads = () => {
  const pad = index => ({id:'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02e0)', index, connected:true, mapping:'standard', axes:[0,0,0,0], buttons:Array.from({length:18}, () => ({value:0, pressed:false, touched:false}))})
  window.shorePads = [pad(0), pad(1), pad(2)]
  window.shoreHere = [true, true, false]
  Object.defineProperty(navigator, 'getGamepads', {value:() => window.shorePads.map((p, i) => window.shoreHere[i] ? p : null)})
}
const gas = 7, chooses = 0, other = 2

export async function hands() {
  const game = await shoreGame({init:pads})
  try {
    const s = await game.open({assist:true, quality:'low'}), {page, at, key, to, on, rest} = s
    await page.setViewportSize({width:1280, height:720})
    page.setDefaultTimeout(60000)
    const frames = (n = 2) => page.evaluate(async n => { while (n--) await new Promise(requestAnimationFrame) }, n)
    const hold = async (pad, button, down) => {
      await page.evaluate(([pad, button, down]) => Object.assign(window.shorePads[pad].buttons[button], {value:Number(down), pressed:down, touched:down}), [pad, button, down])
      await frames(3)
    }
    const press = async (pad, button) => { await hold(pad, button, true);await hold(pad, button, false) }
    const here = async (pad, on) => { await page.evaluate(([pad, on]) => { window.shoreHere[pad] = on }, [pad, on]);await frames(4) }
    /** All of them between the same two pictures. */
    const together = async (...codes) => {
      const send = type => page.evaluate(([type, codes]) => { for (const code of codes) window.dispatchEvent(new KeyboardEvent(type, {code, key:code, bubbles:true, cancelable:true})) }, [type, codes])
      await send('keydown');await frames(2);await send('keyup');await frames(2)
    }
    const screen = () => page.evaluate(() => document.body.dataset.screen)
    /** The menu is shut and at rest: nothing of its pictures is on the page, and the game's picture is where it belongs. */
    const bare = async what => {
      await page.waitForFunction(() => document.getElementById('shore').hidden)
      await rest(700)
      const left = await page.evaluate(() => ({kept:document.querySelectorAll('.sl-cover').length, moved:document.getElementById('scene').style.transform, sea:document.body.dataset.sea, shore:document.body.dataset.shore}))
      assert.deepEqual([left.kept, left.moved || 'none', left.sea, left.shore], [0, 'none', undefined, undefined], what + ' leaves something of the menu on the page')
    }
    const waits = async (what, seat = 'P2') => {
      await page.waitForFunction(() => document.querySelector('#shore .sl-page:not([inert])')?.dataset.page === 'pause' && document.querySelector('#shore .sl-page:not([inert]) .sl-say:not([hidden])'))
      const now = await at()
      assert.deepEqual([now.page, now.focus, await screen()], ['pause', 'resume', 'pause'], what)
      assert.equal(await page.locator('#shore .sl-page:not([inert]) .sl-say').getAttribute('data-tag'), seat, what)
    }
    /** The controller comes back, comes to rest, and a press on it takes the seat again: the drive goes on. */
    const back = async pad => {
      await here(pad, true)
      if (await page.evaluate(([pad, gas]) => window.shorePads[pad].buttons[gas].pressed, [pad, gas])) {
        await press(pad, chooses);await rest(300);await waits('back with the gas still down')
        await hold(pad, gas, false)
      }
      await press(pad, chooses);await on('race');await bare('a controller that is back')
    }

    // Settings over the title: each row that changes the picture, shut in the same moment.
    await s.act('settings');await rest(900)
    for (const id of ['split-layout','level','camera','title-season']) {
      await to(id);await rest(400)
      await together('ArrowRight', 'Escape');await on('home');await bare(id + ' over the title')
      await s.act('settings');await rest(500)
    }
    await key('Escape');await on('home')
    console.log('nothing of the menu is left over the title')

    const start = async () => {
      await page.waitForFunction(() => document.body.dataset.screen === 'split')
      await s.act('split-go');await on('race');await rest(6500)
      await hold(0, gas, true);await hold(1, gas, true);await rest(2500)
    }
    await s.act('race');await page.waitForFunction(() => document.body.dataset.screen !== 'home')
    if (await screen() === 'players') await s.act('players-2')
    await start()
    const pause = async () => { await key('Escape');await on('pause');await rest(900) }
    for (const id of ['split-layout','camera','master']) for (const later of [0, 120]) {
      await pause();await to(id);await rest(300)
      if (later) { await key('ArrowRight');await rest(later);await key('Escape') }
      else await together('ArrowRight', 'Escape')
      await on('race');await bare(id + ' in the pause' + (later ? ', shut ' + later + ' ms later' : ''))
    }
    await pause();await to('settings');await key('Enter');await rest(700)
    for (const id of ['split-layout','camera']) {
      await to(id);await rest(300)
      await together('ArrowRight', 'Escape');await key('Escape');await on('race');await bare(id + ' in Settings')
      await pause();await to('settings');await key('Enter');await rest(700)
    }
    await key('Escape');await rest(200);await key('Escape');await on('race')
    console.log('nothing of the menu is left over a race')

    // The marker is on Main menu when the second controller goes: it is brought to Resume.
    await pause();await key('ArrowUp')
    assert.equal((await at()).focus, 'home')
    await here(1, false);await waits('lost with the marker on Main menu')
    // Nobody but the keyboard's own Enter gives the car to the keys.
    await press(0, chooses);await waits('the other one presses Resume');await key('Escape');await waits('Esc')
    await back(1)
    for (const [first, page] of [['settings'], ['settings', 'quality'], ['settings', 'controls'], ['settings', 'playlist'], ['settings', 'credits']]) {
      await pause();await to(first);await key('Enter');await rest(500)
      if (page) { await to(page);await key('Enter');await rest(500) }
      await here(1, false);await waits('lost in ' + (page ?? first));await back(1)
    }
    await pause();await to('photo');await key('Enter');await on('photo');await rest(500)
    await here(1, false);await waits('lost in Photo mode')
    await key('Enter');await on('race');await bare('Enter')
    assert.equal((await page.evaluate(() => document.body.dataset.screen)), 'race', 'Enter does what the pause says')
    await pause();await key('Escape');await on('race')
    console.log('every page gives way to the pause that waits')

    // A third controller holds a button from before the loss: it takes no seat with it, and a new press does.
    await pause();await here(1, true);await key('Escape');await on('race')
    const again = async () => { await pause();await to('home');await key('Enter');await on('home');await s.act('race');await page.waitForFunction(() => document.body.dataset.screen !== 'home');if (await screen() === 'players') await s.act('players-2');await start() }
    await again()
    await here(2, true);await rest(300)
    await hold(2, other, true);await rest(300)
    await here(1, false);await waits('lost with a button held on a third controller')
    await rest(1200);await waits('and it is held on')
    await hold(2, other, false);await press(2, other);await on('race')
    console.log('a held button takes no seat')

    // A cup asks before a round is thrown away. The controller goes while the question stands there: neither answer is given, and the pause waits.
    await pause();await to('home');await key('Enter');await on('home')
    await s.act('cup');await page.waitForFunction(() => document.body.dataset.screen !== 'home')
    if (await screen() === 'players') await s.act('players-2')
    await on('cup');await s.act('cup-start')
    await hold(2, gas, false);await start()
    for (const leaves of ['restart', 'home']) {
      await pause();await to(leaves);await key('Enter')
      await page.waitForFunction(() => document.querySelector('#shore .sl-page:not([inert])')?.dataset.page === 'departure')
      await rest(500);await here(2, false);await waits('lost under the question of ' + leaves)
      await press(0, chooses);await waits('Keep playing, pressed too late');await back(2)
    }
    console.log('a question gives way too')
  } finally {
    await game.close()
    assert.deepEqual(game.errors, [])
  }
}
if (process.argv[1]?.endsWith('shore-hands.mjs')) await hands()
