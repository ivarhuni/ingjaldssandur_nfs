import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { itemKinds, itemName } from '../src/item-core'

const repo = fileURLToPath(new URL('..', import.meta.url))
const site = join(repo, 'site')
const page = readFileSync(join(site, 'index.html'), 'utf8')
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(match => match[1])
const section = (html: string, id: string) => html.match(new RegExp('<section class="[^"]*" id="' + id + '"[\\s\\S]*?</section>'))?.[0] ?? ''
const slots = (html: string) => all(html, /<li class="trailer" data-slot="([a-z0-9-]+)"/g)

function withTemp(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-site-'))
  try { run(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}
function build(dir: string, media: string, ...extra: string[]) {
  const out = join(dir, 'out', 'dist')
  const result = spawnSync(process.execPath, [join(repo, 'scripts/build-site.mjs'), '--out', out, '--media', media, '--cache', join(dir, 'cache'), '--version', '1.5.1', ...extra], { encoding: 'utf8' })
  return { out, result, html: result.status === 0 ? readFileSync(join(out, 'index.html'), 'utf8') : '' }
}

const premieres = ['hjolfor', 'heim-i-hlad']
const archive = ['ljosin-i-dalnum', 'grjot-og-glod', 'heim-fyrir-jol', 'allt-i-botn', 'megatrailer', 'saman', 'a-fullri-ferd']
const films = [...premieres, ...archive]

test('1.5.1 opens with the two new films and keeps all seven earlier films after the gallery', () => {
  const main = section(page, 'stiklur'), older = section(page, 'safn')
  assert.deepEqual(slots(main), premieres)
  assert.deepEqual(slots(older), archive)
  assert.match(main, /data-title="Hjólför"/)
  assert.match(main, /data-en="Racing · Tyre Tracks"/)
  assert.match(main, /data-title="Heim í hlað"/)
  assert.match(main, /data-en="Story · Back Home"/)
  assert.match(older, /data-slot="grjot-og-glod"[^>]*data-poster-at="34\.8"/)
  assert.ok(page.indexOf('id="safn"') > page.indexOf('id="myndir"'))
  assert.equal(all(main, /data-tier="(main)"/g).length, premieres.length)
  assert.equal(all(older, /data-tier="(archive)"/g).length, archive.length)
  assert.deepEqual(all(section(page, 'leikleidir'), /data-play="([a-z0-9-]+)"/g), ['heim-i-hlad', 'hjolfor'])
  const fields = section(page, 'nytt')
  assert.match(fields, /data-en="Drive off track">Út fyrir braut</)
  assert.match(fields, /No records are saved\."[^<]*Met eru ekki skráð\./)
  assert.match(fields, /data-en="Out onto the grass">Út á tún</)
  assert.match(fields, /data-en="Back to the road">Inn á braut</)
})

test('every picture exists, and every tile opens a gallery picture or a film that is always on the page', () => {
  for (const image of new Set(all(page, /["' ,]img\/([A-Za-z0-9._-]+)/g))) {
    assert.ok(existsSync(join(site, 'img', image)), image)
  }
  const shots = all(page, /data-shot="([a-z0-9-]+)"/g)
  assert.equal(new Set(shots).size, shots.length)
  assert.equal(shots.length, 32)
  assert.ok(shots.includes('neon') && shots.includes('motordynur'))
  assert.deepEqual(all(page, /data-i="(\d+)"/g), shots.map((_, i) => String(i)))
  assert.deepEqual(all(section(page, 'nytt'), /data-show="([a-z0-9-]+)"/g).slice(0, 5), ['vettlingur', 'aron', 'vasar', 'astun-tveir', 'drivers'])
  assert.match(page, new RegExp('<b data-vc>01</b> / ' + shots.length + '</p>'))
  for (const name of all(page, /data-show="([a-z0-9-]+)"/g)) assert.ok(shots.includes(name), name)
  for (const name of all(page, /data-play="([a-z0-9-]+)"/g)) assert.ok(slots(page).includes(name), name)
})

test('the tabs and the scripted sections are the same list, and every inner link has its target', () => {
  const tabs = all(page.match(/<div class="tabs">[\s\S]*?<\/div>/)![0], /<a href="#([a-z]+)"/g)
  const scripted = readFileSync(join(site, 'js/site.js'), 'utf8').match(/const sections = \[([^\]]+)\]/)![1]
  assert.deepEqual(all(scripted, /'([a-z]+)'/g), tabs)
  for (const id of all(page, /<a [^>]*href="#([a-z-]+)"/g)) assert.ok(page.includes('id="' + id + '"'), id)
})

test('the race items carry the names the game gives them, in both languages', () => {
  const shown = [...section(page, 'nytt').matchAll(/<span class="name" data-en="([^"]+)">([^<]+)<\/span>/g)].map(([, en, is]) => is + ' / ' + en)
  const names = (language: 'is' | 'en') => { setLanguage(language); return itemKinds.map(itemName) }
  try {
    const is = names('is'), en = names('en')
    assert.deepEqual(shown, is.map((name, i) => name + ' / ' + en[i]))
  } finally { setLanguage('en') }
})

test('without films all nine posters wait, and the six download buttons target the chosen tag', () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  const { result, html, out } = build(dir, media)
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(html), films)
  assert.equal(all(html, /(data-state="pending")/g).length, films.length)
  assert.doesNotMatch(html, / href="media\/|data-optional/)
  assert.match(html, /<html lang="is" class="no-js" data-direct>/)
  assert.match(html, /releases\/tag\/v1\.5\.1" data-release-link/)
  assert.doesNotMatch(html, /releases\/latest/)
  assert.match(html, /data-release-label data-en="Release v1\.5\.1 on GitHub">Útgáfa v1\.5\.1 á GitHub</)
  for (const [os, file] of [['mac', 'darwin-arm64.dmg'], ['win', 'win32-x64-setup.exe']]) {
    const hrefs = all(html, new RegExp('href="([^"]+)" data-dl="' + os + '"', 'g'))
    assert.deepEqual(hrefs, Array(3).fill('https://github.com/ivarhuni/ingjaldssandur_nfs/releases/download/v1.5.1/need-for-sandur-1.5.1-' + file))
  }
  assert.ok(!existsSync(join(out, 'README.md')) && !existsSync(join(out, 'AGENTS.md')))
}))

const tools = ['ffmpeg', 'ffprobe', 'cwebp'].every(tool => spawnSync(tool, ['-version'], { stdio: 'ignore' }).error === undefined)
test('nine films build at both sizes with posters, durations, local links and the Icelandic subtitle track', { skip: !tools && 'needs ffmpeg, ffprobe and cwebp' }, () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  const source = join(dir, 'film.mp4')
  const make = (...args: string[]) => {
    const made = spawnSync('ffmpeg', ['-loglevel', 'error', ...args], { encoding: 'utf8' })
    assert.equal(made.status, 0, made.stderr)
  }
  make('-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=8:duration=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', source)
  for (const slot of archive) copyFileSync(source, join(media, slot + '.mp4'))
  const preview = build(dir, media, '--no-encode', '--keep-posters')
  assert.equal(preview.result.status, 0, preview.result.stderr)
  assert.equal(all(preview.html, /(data-state="ready")/g).length, archive.length)
  assert.equal(all(preview.html, /(data-state="pending")/g).length, premieres.length)
  assert.doesNotMatch(section(preview.html, 'stiklur'), / href="media\//)
  for (const slot of archive) assert.ok(preview.html.includes('href="media/' + slot + '.mp4"'))
  for (const slot of premieres) copyFileSync(source, join(media, slot + '.mp4'))
  const subtitles = join(dir, 'saman.srt')
  writeFileSync(subtitles, '1\n00:00:00,000 --> 00:00:02,000\nSaman á Brekku\n')
  make('-y', '-i', source, '-i', subtitles, '-c:v', 'copy', '-c:s', 'mov_text', join(media, 'saman.mp4'))
  const { result, html, out } = build(dir, media,
    '--poster-at', 'hjolfor=1.5', '--poster-at', 'heim-i-hlad=1.75', '--poster-at', 'ljosin-i-dalnum=1.5')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(html), films)
  assert.match(result.stdout, /hjolfor: .*poster from 1\.5 s/)
  assert.match(result.stdout, /heim-i-hlad: .*poster from 1\.75 s/)
  assert.match(html, /data-vtt="media\/saman\.is\.vtt"/)
  // Two tiers of the same original must give identical posters at the same instant.
  const posterAt = (slot: string) => readFileSync(join(out, 'img', 'poster-' + slot + '.webp'))
  assert.ok(posterAt('hjolfor').equals(posterAt('ljosin-i-dalnum')), 'posters should use the original master')
  const dest = join(out, 'media')
  assert.match(readFileSync(join(dest, 'saman.is.vtt'), 'utf8'), /Saman á Brekku/)
  assert.ok(readdirSync(dest).reduce((n, f) => n + statSync(join(dest, f)).size, 0) <= 120e6)
  for (const slot of films) {
    const tile = html.match(new RegExp('<li class="trailer" data-slot="' + slot + '"[\\s\\S]*?</li>'))![0]
    assert.match(tile, /^<li[^>]* data-state="ready"[^>]*>/)
    assert.ok(tile.includes(' href="media/' + slot + '.mp4"'))
    assert.match(tile, / · 0:03</)
    assert.match(tile, /aria-label="Spila stikluna [^"]+, 3 sekúndur" data-en-aria-label="Play the trailer [^"]+, 3 seconds"/)
    const poster = statSync(join(out, 'img/poster-' + slot + '.webp')).size
    assert.ok(poster > 1000 && poster <= 90_000, slot)
    const dimensions = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(dest, slot + '.mp4')], { encoding: 'utf8' })
    assert.equal(dimensions.stdout.trim(), premieres.includes(slot) ? '1280,720' : '1024,576', slot)
  }
}))
