import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { height, language, option, shoreGame, width } from './shore-game.mjs'

// Films of the shoreline menu with the real game behind it, thirty pictures to a second. The clock stands still while a picture
// is taken, so that every movement is seen as it would be on a machine that keeps up. Needs ffmpeg, and what npx vite build made last.
//   node scripts/shore-film-capture.mjs (--only=join, settings, pause or split, --size=900x560, --en)
const only = option('only'), folder = '.studio/check-shore/films', rate = 30, high = {assist:true, quality:'high'}
await mkdir(folder, {recursive:true})
const game = await shoreGame({init:() => {
  const real = performance.now.bind(performance), ask = window.requestAnimationFrame.bind(window)
  let held = false, at = 0, begun = 0, shift = 0, calls = []
  // Work that is done in slices looks at the clock while it runs: inside one picture the clock goes on, but never into the next.
  performance.now = () => held ? at + Math.min(30, real() - begun) : real() + shift
  window.requestAnimationFrame = call => held ? calls.push(call) : ask(t => { if (held) calls.push(call); else call(t + shift) })
  window.clock = {
    hold() { at = real() + shift;begun = real();held = true },
    step(ms) {
      at += ms
      begun = real()
      for (const call of calls.splice(0)) call(at)
      for (const move of document.getAnimations()) { move.pause();move.currentTime = Number(move.currentTime ?? 0) + ms }
    },
    go() { shift = at + 34 - real();held = false;for (const call of calls.splice(0)) window.requestAnimationFrame(call) },
  }
}})
/** act moves the hands and says how long the film goes on meanwhile, in seconds. */
async function film(name, s, act) {
  const file = folder + '/' + name + '-' + width + 'x' + height + '-' + language + '.mp4', {keyboard} = s.page
  const reel = spawn('ffmpeg', ['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate',String(rate),'-i','-','-c:v','libx264','-crf','18','-preset','medium','-pix_fmt','yuv420p','-movflags','+faststart','-an',file], {stdio:['pipe','inherit','inherit']})
  const done = new Promise((yes, no) => { reel.on('error', no);reel.on('exit', code => code ? no(Error('ffmpeg ' + code)) : yes()) })
  await s.page.evaluate(() => window.clock.hold())
  const wait = async seconds => {
    for (let n = Math.max(1, Math.round(seconds * rate)); n > 0; n--) {
      await s.page.evaluate(ms => window.clock.step(ms), 1000 / rate)
      if (!reel.stdin.write(await s.page.screenshot({type:'jpeg', quality:94}))) await new Promise(more => reel.stdin.once('drain', more))
    }
  }
  // A press is seen for one picture at least.
  const hold = async (key, seconds, rest) => { await keyboard.down(key);await wait(seconds);await keyboard.up(key);await wait(rest) }
  const press = (key, rest = .45) => hold(key, 0, rest)
  /** The marker walks to this row, one after another. */
  const to = async (id, each = .2, rest = .4) => {
    for (let n = 0; n < 40; n++) {
      const {rows, focus} = await s.at()
      if (focus === id) return wait(rest)
      await press(rows.indexOf(id) > rows.indexOf(focus) ? 'ArrowDown' : 'ArrowUp', each)
    }
    throw Error('no way to ' + id + ': ' + JSON.stringify(await s.at()))
  }
  await act({wait, hold, press, to, up:key => keyboard.up(key)})
  reel.stdin.end()
  await done
  await s.page.evaluate(() => window.clock.go())
  console.log(file)
}
try {
  // Where the painted yard and the game's own picture change places: in, the grid, home again, and turned back half way.
  if (!only || only === 'join') {
    const s = await game.open({...high, level:'club'})
    await film('join-1-cold', s, async ({wait, press, to}) => { await wait(.3);await s.act('settings');await wait(1);await to('split-layout', .1, .1);await to('master', .1, .3);await press('Escape', 1) })
    await s.act('settings');await s.to('level')
    const begun = Date.now()
    await s.page.waitForFunction(() => document.querySelector('#scene canvas') && document.body.dataset.sea === 'live')
    console.log('the grid is seen ' + (Date.now() - begun) + ' ms after a row has asked for it')
    await s.to('master');await s.key('Escape');await s.rest(1500)
    // The grid is built while the menu rests, under the painted yard, and comes when a row asks for it.
    await s.act('settings');await s.rest(15000)
    await film('join-2-grid', s, async ({wait, to}) => { await wait(.4);await to('level', .15, .1);await wait(1.5) })
    await s.page.waitForFunction(() => document.body.dataset.sea === 'live')
    await s.rest(500)
    await film('join-3-home', s, async ({wait, press}) => { await wait(.3);await press('Escape', 1.2) })
    await s.act('settings');await s.to('level');await s.page.waitForFunction(() => document.body.dataset.sea === 'live')
    await film('join-4-half', s, async ({wait, press}) => { await wait(.2);await press('Escape', .5);await s.act('settings');await wait(1.2) })
    await s.close()
    const r = await game.open(high)
    await r.race();await r.pause();await r.page.keyboard.up('ArrowUp');await r.rest(1200)
    await film('join-5-on', r, async ({wait, press}) => { await wait(.2);await press('Escape', .8);await press('Escape', 1) })
    await r.to('home')
    await film('join-6-leave', r, async ({wait, press}) => { await wait(.2);await press('Enter', 1.6) })
    await r.close()
  }
  if (!only || only === 'settings') {
    const s = await game.open({...high, level:'rookie'})
    // The next grid stands already: how long it takes is measured elsewhere, and a film with a clock of its own cannot show it.
    // A row that has something to show there calls it.
    await s.act('settings');await s.to('level');await s.page.waitForSelector('body[data-sea="live"]');await s.rest(1500);await s.to('master')
    await film('settings', s, async ({wait, hold, press, to}) => {
      await wait(.8);await hold('ArrowRight', .8, 1)
      await to('level');for (const n of [1, 2]) await press('ArrowRight', n)
      await to('camera');for (let n = 0; n < 4; n++) await press('ArrowRight', 1)
      await to('controls');await press('Enter', 1.2)
      for (const n of [1, 2, 3]) await press('ArrowDown', .1 * n)
      await press('Escape', 1.2)
    })
    await s.close()
  }
  if (!only || only === 'pause') {
    const s = await game.open(high)
    await s.race()
    await film('pause', s, async ({wait, hold, press, to, up}) => {
      await wait(.8);await press('Escape', 1.4);await up('ArrowUp')
      await to('master');await hold('ArrowLeft', 1, .8)
      await to('camera');for (let n = 0; n < 4; n++) await press('ArrowRight', 1)
      await to('settings');await press('Enter', 1)
      await to('quality', .07);await press('Enter', 1.2)
      for (const id of ['msaa','model','shader','particles','filter']) await to(id, 0, 1.2)
      for (const rest of [.9, .9, 1.5]) await press('Escape', rest)
    })
    await s.close()
  }
  if (!only || only === 'split') {
    const s = await game.open({...high, split:'side'})
    await s.pair()
    await film('split', s, async ({wait, hold, press, to, up}) => {
      await wait(.8);await press('Escape', 1.4)
      for (const key of ['w','ArrowUp']) await up(key)
      await to('master');await hold('ArrowLeft', .9, 1)
      await to('split-layout');for (let n = 0; n < 3; n++) await press('ArrowRight', 1.2)
      await to('camera');for (const n of [1, 2]) await press('ArrowRight', n)
      await press('Escape', 1.5)
    })
    await s.close()
  }
  if (game.errors.length) throw Error(game.errors.join('\n'))
} finally { await game.close() }
