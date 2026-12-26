import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { height, language, option, shoreGame, width } from './shore-game.mjs'

// Pictures of the shoreline menu (?shore=1) with the real game behind it, on the real clock: Settings on the next grid,
// a race at rest, two people in every layout. It shows what npx vite build made last.
//   node scripts/shore-stills.mjs (--only=grid, race or split, --size=900x560, --en)
const only = option('only'), folder = '.studio/check-shore/look/' + width + 'x' + height + '-' + language, high = {assist:true, quality:'high'}
await mkdir(folder, {recursive:true})
const game = await shoreGame()
const start = async profile => {
  const s = await game.open(profile)
  return Object.assign(s, {async shot(name, rest = 1100) { await s.rest(rest);await s.page.screenshot({path:folder + '/' + name + '.jpg', quality:88}) }})
}
const graphicsRows = async (s, name) => {
  await s.to('quality');await s.key('Enter');await s.shot(name)
  for (const id of ['msaa','model','shader','particles','filter']) { await s.to(id);await s.shot(name + '-' + id) }
  await s.key('Escape')
}
try {
  if (!only || only === 'grid') {
    const s = await start(high), begun = Date.now()
    await s.act('settings');await s.shot('grid-0', 150)
    await s.shot('yard', 700);await s.to('level')
    await s.page.waitForSelector('body[data-sea="live"]')
    console.log('the next grid was seen after ' + (Date.now() - begun) + ' ms')
    await s.shot('grid')
    for (const id of ['level','level','camera','camera','camera','camera']) { await s.to(id);await s.key('ArrowRight');await s.shot('grid-' + id + '-' + ((await s.at()).value ?? '').replace(/[^\p{L}\d]+/gu, '')) }
    await s.to('split-layout');await s.shot('grid-split', 6000)
    for (const n of [0, 1, 2]) { await s.key('ArrowRight');await s.shot('grid-split-' + n) }
    await s.to('title-season');await s.shot('grid-season', 9000)
    await graphicsRows(s, 'grid-graphics')
    await s.key('Escape');await s.shot('home', 1500)
    await s.close()
  }
  if (!only || only === 'race') {
    const s = await start(high)
    await s.race();await s.pause()
    await s.shot('pause-0', 0);await s.shot('pause')
    for (let n = 0; n < 4; n++) { await s.to('camera');await s.key('ArrowRight');await s.shot('pause-camera-' + n) }
    await s.to('settings');await s.key('Enter');await graphicsRows(s, 'race-graphics')
    await s.key('Escape');await s.to('photo');await s.key('Enter');await s.shot('photo', 1500)
    await s.key('Escape');await s.shot('photo-back')
    await s.key('Escape');await s.shot('race', 400)
    await s.close()
  }
  if (!only || only === 'split') {
    const s = await start({...high, split:'side'})
    await s.pair();await s.pause();await s.shot('split')
    for (let n = 0; n < 3; n++) { await s.to('split-layout');await s.key('ArrowRight');await s.shot('split-' + n) }
    await s.to('master');await s.page.keyboard.down('ArrowLeft');await s.shot('split-ebb', 800);await s.page.keyboard.up('ArrowLeft')
    await s.key('Escape');await s.shot('split-race', 500)
    await s.close()
  }
  assert.deepEqual(game.errors, [])
} finally { await game.close() }
