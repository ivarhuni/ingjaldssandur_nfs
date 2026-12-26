import { writeFile } from 'node:fs/promises'
import { option, shoreGame } from './shore-game.mjs'

// What the shoreline menu costs: the same race with the old pause (?shore=0) and with the new one (?shore=1), in turns and in
// both orders, so that a busy or hot machine slows both alike. It measures what npx vite build made last.
//   node scripts/bench-shore-menu.mjs (--rounds=2, --size=1920x1080)
// The screen's own rate is off: the time from one picture to the next is what a picture takes. script: of that, what the game's
// own code takes. Layers: the pictures that the browser keeps for the page beside the game's own, at 4 bytes a pixel.
const rounds = Number(option('rounds') ?? 2), seconds = 5, all = []
const game = await shoreGame({args:['--disable-frame-rate-limit','--disable-gpu-vsync'], init:() => {
  const ask = window.requestAnimationFrame.bind(window), seen = window.pictures = []
  window.requestAnimationFrame = call => ask(t => {
    const begun = performance.now()
    call(t)
    if (window.counting) seen.push([begun, performance.now() - begun])
  })
}})
const middle = (list, share) => { const l = [...list].sort((a, b) => a - b);return Math.round(l[Math.min(l.length - 1, Math.floor(l.length * share))] * 100) / 100 }
async function count(s, what, hands) {
  await s.page.evaluate(() => { window.pictures.length = 0;window.counting = true })
  if (hands) for (const until = Date.now() + seconds * 1000; Date.now() < until;) await hands()
  else await s.rest(seconds * 1000)
  const seen = await s.page.evaluate(() => { window.counting = false;return window.pictures.splice(0) })
  const whole = seen.slice(1).map(([t], i) => t - seen[i][0]), script = seen.map(([, ms]) => ms)
  return {what, pictures:seen.length, ms:middle(whole, .5), slow:middle(whole, .95), worst:middle(whole, 1), script:middle(script, .5), scriptSlow:middle(script, .95)}
}
async function layers(s) {
  const cdp = await s.page.context().newCDPSession(s.page)
  let last
  cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) last = e.layers })
  await cdp.send('DOM.enable');await cdp.send('LayerTree.enable');await s.rest(500)
  const drawn = (last ?? []).filter(l => l.drawsContent).map(l => ({size:l.width + 'x' + l.height, mb:l.width * l.height * 4 / 1048576})).sort((a, b) => b.mb - a.mb)
  await cdp.detach()
  return {count:drawn.length, mb:Math.round(drawn.reduce((n, l) => n + l.mb, 0) * 10) / 10, largest:drawn.slice(0, 6).map(l => l.size)}
}
const turns = Array.from({length:rounds}, (_, n) => n % 2 ? [1, 0] : [0, 1]).flat()
try {
  for (const shore of turns) {
    const s = await game.open({assist:true, quality:'high'}, '?shore=' + shore), told = {shore}
    await s.race()
    told.race = await count(s, 'race')
    await s.pause();await s.rest(1500)
    told.rest = await count(s, 'pause, at rest')
    told.walk = await count(s, 'pause, the marker walks', () => s.key('ArrowDown'))
    if (shore) {
      await s.to('master')
      told.tide = await count(s, 'pause, a value is held and let go', async () => {
        await s.page.keyboard.down('ArrowLeft');await s.rest(500);await s.page.keyboard.up('ArrowLeft');await s.rest(700)
        await s.page.keyboard.down('ArrowRight');await s.rest(500);await s.page.keyboard.up('ArrowRight');await s.rest(700)
      })
    }
    told.layers = await layers(s)
    all.push(told)
    console.log((shore ? 'new' : 'old') + ' pause  ' + [told.race, told.rest, told.walk, told.tide].filter(Boolean).map(c => c.what + ': ' + c.ms + ' ms (95 % ' + c.slow + ', worst ' + c.worst + '), script ' + c.script + ' (' + c.scriptSlow + ')').join('\n           ')
      + '\n           layers ' + told.layers.count + ', ' + told.layers.mb + ' MB: ' + told.layers.largest.join(' '))
    await s.close()
  }
  await writeFile('.studio/check-shore/bench.json', JSON.stringify(all, null, 1))
  if (game.errors.length) throw Error(game.errors.join('\n'))
} finally { await game.close() }
