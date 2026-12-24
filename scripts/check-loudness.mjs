// Loudness release check. Meters the real mixer with EBU R128 (ffmpeg ebur128):
// - every shipped song's lufs entry against its MP3,
// - songs at the fresh faders and at the louder legacy settings,
// - how far crashes, landings and booms rise over the median song at the default
//   and the maximum music fader (bump: the largest 100 ms-step rise in momentary
//   loudness over the song alone),
// - true peak of every render, including a pile-up at all faders full,
// - the import-time meter on the loudest and the quietest shipped song.
// Needs ffmpeg. Browser: SANDUR_HEADLESS_SHELL=1 SANDUR_SHELL_PATH=<chrome-headless-shell>.
// Writes WAVs and result.json to .studio/loudness-check/.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { build } from 'vite'
import { testBrowser } from './test-browser.mjs'

const run = promisify(execFile)
const root = resolve(import.meta.dirname, '..')
const out = join(root, '.studio', 'loudness-check')
mkdirSync(out, {recursive:true})
const songsDir = join(root, 'public', 'soundtrack')
const list = readFileSync(join(root, 'src', 'soundtrack-list.ts'), 'utf8')
const catalogue = [...list.matchAll(/"id": "([^"]+)".*?"file": "([^"]+)", "lufs": (-?[\d.]+)/g)].map(m => ({id:m[1], file:m[2], lufs:+m[3]}))
assert.equal(catalogue.length, 12)
const byLevel = [...catalogue].sort((a, b) => a.lufs - b.lufs), quietest = byLevel[0].id, loudest = byLevel.at(-1).id

const ffmpeg = async (args) => { const {stdout, stderr} = await run('ffmpeg', ['-nostats', '-hide_banner', ...args], {maxBuffer:1 << 30, encoding:'buffer'}); return {stdout, log:stderr.toString()} }
const meter = async file => {
  const {log} = await ffmpeg(['-i', file, '-af', 'ebur128=peak=true:metadata=1,ametadata=mode=print:key=lavfi.r128.M', '-f', 'null', '-'])
  const t = [...log.matchAll(/pts_time:([\d.]+)/g)].map(m => +m[1]), M = [...log.matchAll(/lavfi\.r128\.M=(-?[\d.]+)/g)].map(m => +m[1])
  return {I:+log.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)[1], TP:+log.match(/Peak:\s+(-?[\d.]+) dBFS/)[1], frames:t.map((x, i) => ({t:x, M:M[i]}))}
}
const segment = async file => (await ffmpeg(['-v', 'error', '-ss', '60', '-t', '14', '-i', file, '-ac', '2', '-ar', '48000', '-f', 'f32le', '-'])).stdout.toString('base64')

// 1. The shipped values against the files.
const measured = await Promise.all(catalogue.map(async s => ({...s, actual:(await meter(join(songsDir, s.file))).I})))
for (const s of measured) assert.ok(Math.abs(s.actual - s.lufs) <= .15, s.id + ': ' + s.lufs + ' listed, ' + s.actual + ' measured')

// 2. Render.
const median = 'black-betty', songIds = [median, 'riders-on-the-storm', loudest, quietest]
const pcm = Object.fromEntries(await Promise.all(songIds.map(async id => [id, await segment(join(songsDir, id + '.mp3'))])))
const fresh = [.7, .4, .85], defaults = [.8, .65, .85], musicMax = [.8, 1, .85], allMax = [1, 1, 1]
const jobs = [
  ...songIds.map(id => ({name:'fresh_' + id, id, song:pcm[id], faders:fresh, scene:id === 'riders-on-the-storm' ? 'menu' : 'race'})),
  ...songIds.map(id => ({name:'song_' + id, id, song:pcm[id], faders:defaults, scene:id === 'riders-on-the-storm' ? 'menu' : 'race'})),
  {name:'song_max_' + median, id:median, song:pcm[median], faders:musicMax},
]
const events = ['crash_max', 'crash_mid', 'landing', 'ringout_boom', 'boom', 'pileup', 'town_topple', 'town_blast']
for (const event of events) {
  jobs.push({name:'fresh_' + event, id:median, song:pcm[median], faders:fresh, event})
  jobs.push({name:'mix_' + event, id:median, song:pcm[median], faders:defaults, event})
  jobs.push({name:'max_' + event, id:median, song:pcm[median], faders:musicMax, event})
}
jobs.push({name:'allmax_pileup', id:median, song:pcm[median], faders:allMax, event:'pileup'})
const imports = Object.fromEntries([loudest, quietest].map(id => [id, readFileSync(join(songsDir, id + '.mp3')).toString('base64')]))

const {output} = await build({
  root, configFile:false, publicDir:false, base:'./', logLevel:'error',
  plugins:[{name:'loudness-bench', enforce:'pre', transform(code, id) {
    if (id.endsWith('/src/audio.ts')) return code + '\nexport { Studio as BenchStudio }\n'
  }}],
  build:{write:false, target:'es2022', assetsInlineLimit:() => true,
    rollupOptions:{input:join(root, 'scripts', 'loudness-bench.js'), output:{inlineDynamicImports:true}}},
})
const code = output.find(o => o.type === 'chunk' && o.isEntry).code
// AudioWorklet needs a secure context. Give the inline bundle the same
// local-file origin and offline environment as the portable racing check.
const bench = join(out, 'bench-' + process.pid + '.html')
const browser = await chromium.launch(testBrowser(['--mute-audio']))
let result
try {
  writeFileSync(bench, '<!doctype html><meta charset="utf-8"><script type="module">' + code.replaceAll('</script', '<\\/script') + '</script>')
  const page = await browser.newPage({offline:true})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(pathToFileURL(bench).href)
  await page.waitForFunction(() => !!window.bench)
  const started = Date.now()
  result = {renders:{}, imports:{}}
  for (const job of jobs) result.renders[job.name] = await page.evaluate(j => window.bench.render(j), job)
  for (const [id, bytes] of Object.entries(imports)) result.imports[id] = await page.evaluate(b => window.bench.measure(b), bytes)
  result.ms = Date.now() - started
  assert.deepEqual(errors, [])
} finally { await browser.close(); rmSync(bench, {force:true}) }

// 3. Meter.
const wav = (b64, file) => {
  const f32 = Buffer.from(b64, 'base64'), h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + f32.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20)
  h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(f32.length, 40)
  writeFileSync(file, Buffer.concat([h, f32]))
  return file
}
const m = Object.fromEntries(await Promise.all(Object.entries(result.renders).map(async ([name, b64]) => [name, await meter(wav(b64, join(out, name + '.wav')))])))
const bump = (mix, song) => { let best = -99; for (let i = 0; i < song.length; i++) if (song[i].t >= 5.9 && song[i].t <= 9.8 && mix[i]) best = Math.max(best, mix[i].M - song[i].M); return +best.toFixed(2) }
const table = {}
for (const event of events) table[event] = {
  fresh:bump(m['fresh_' + event].frames, m['fresh_' + median].frames),
  default:bump(m['mix_' + event].frames, m['song_' + median].frames),
  musicMax:bump(m['max_' + event].frames, m['song_max_' + median].frames),
  truePeak:Math.max(m['fresh_' + event].TP, m['mix_' + event].TP, m['max_' + event].TP),
}
const songs = Object.fromEntries(songIds.map(id => [id, m['song_' + id].I]))
songs[median + ' (music max)'] = m['song_max_' + median].I
const importsTable = Object.fromEntries(Object.entries(result.imports).map(([id, r]) => {
  const file = measured.find(s => s.id === id).actual
  return [id, {file, measuredAtImport:r.lufs, level:+(file + r.trimDb).toFixed(1)}]
}))
const freshSongs = Object.fromEntries(songIds.map(id => [id, m['fresh_' + id].I]))
const summary = {freshSongs, songs, events:table, imports:importsTable, worstTruePeak:Math.max(...Object.values(m).map(x => x.TP)),
  allMaxPileupTruePeak:m.allmax_pileup.TP, renderMs:Math.round(result.ms)}
writeFileSync(join(out, 'result.json'), JSON.stringify(summary, null, 1))
console.log(JSON.stringify(summary, null, 1))

// 4. Targets. Cover the new profile and retain the louder music stress case.
for (const [id, I] of Object.entries(freshSongs)) assert.ok(Math.abs(I + 21.4) <= 1, id + ' at ' + I + ' LUFS, target -21.4 ±1')
for (const [event, min] of Object.entries({boom:6,ringout_boom:6,town_topple:6,town_blast:6,crash_max:4.5,landing:4}))
  assert.ok(table[event].fresh >= min, event + ' under +' + min + ' LU at fresh faders')
for (const [id, I] of Object.entries(songs)) if (!id.includes('max')) assert.ok(Math.abs(I + 16) <= 1, id + ' at ' + I + ' LUFS, target -16 ±1')
assert.ok(table.boom.default >= 6 && table.ringout_boom.default >= 6, 'boom under +6 LU at default faders')
assert.ok(table.town_topple.default >= 6 && table.town_blast.default >= 6, 'Kassaveisla topple or blast under +6 LU at default faders')
assert.ok(table.town_topple.musicMax >= 5 && table.town_blast.musicMax >= 5, 'Kassaveisla topple or blast under +5 LU at the music fader top')
assert.ok(table.crash_max.default >= 4.5, 'crash under +4.5 LU at default faders')
assert.ok(table.landing.default >= 4, 'landing under +4 LU at default faders')
assert.ok(table.boom.musicMax >= 5 && table.ringout_boom.musicMax >= 5, 'boom under +5 LU at the music fader top')
assert.ok(table.crash_max.musicMax >= 3.5, 'crash under +3.5 LU at the music fader top')
assert.ok(summary.worstTruePeak <= -1, 'true peak over -1 dBTP')
// Each shipped song before the faders: its file's loudness plus its trim.
const reference = +readFileSync(join(root, 'src', 'music-loudness.ts'), 'utf8').match(/songReferenceLufs = (-?[\d.]+)/)[1]
const shipped = measured.map(s => s.actual + reference - s.lufs).sort((a, b) => a - b)
const library = (shipped[shipped.length / 2 - 1] + shipped[shipped.length / 2]) / 2
summary.libraryMedian = +library.toFixed(2)
for (const [id, r] of Object.entries(importsTable)) {
  assert.ok(Math.abs(r.level - library) <= 1.5, 'import ' + id + ' lands at ' + r.level + ', library median ' + library)
}
writeFileSync(join(out, 'result.json'), JSON.stringify(summary, null, 1))
console.log('loudness check passed')
