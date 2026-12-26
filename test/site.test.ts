import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { itemKinds, itemName } from '../src/item-core'
import { soundtrack } from '../src/soundtrack-list'

const repo = fileURLToPath(new URL('..', import.meta.url))
const site = join(repo, 'site')
const page = readFileSync(join(site, 'index.html'), 'utf8')
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(match => match[1])
const section = (html: string, id: string) => html.match(new RegExp('<section class="[^"]*" id="' + id + '"[\\s\\S]*?</section>'))?.[0] ?? ''
const slots = (html: string) => all(html, /<li class="trailer" data-slot="([a-z0-9-]+)"/g)

// Any release: the builder takes the version as an argument and writes it into every link.
const version = '1.6.1'
const tag = 'v' + version.replaceAll('.', '\\.')

function withTemp(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-site-'))
  try { run(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}
function build(dir: string, media: string, ...extra: string[]) {
  const out = join(dir, 'out', 'dist')
  const result = spawnSync(process.execPath, [join(repo, 'scripts/build-site.mjs'), '--out', out, '--media', media, '--cache', join(dir, 'cache'), '--version', version, ...extra], { encoding: 'utf8' })
  return { out, result, html: result.status === 0 ? readFileSync(join(out, 'index.html'), 'utf8') : '' }
}

const films = ['moka-fjarhusin', 'dalurinn', 'allt-i-botn', 'heim-i-hlad', 'hjolfor', 'ljosin-i-dalnum']

test('the page shows Moka fjárhúsin first, then the five films made on 24 December 2026, and no earlier one', () => {
  const main = section(page, 'stiklur')
  assert.deepEqual(slots(main), films)
  assert.deepEqual(slots(page), films)
  assert.doesNotMatch(page, /safn|Eldri stiklur|Earlier trailers/)
  assert.match(main, /data-slot="moka-fjarhusin"[^>]*data-poster-at="38\.9"/)
  assert.match(main, /data-title="Moka fjárhúsin"/)
  assert.match(main, /data-en="The new adventure · Mucking Out">Nýja ævintýrið</)
  assert.match(main, /data-slot="dalurinn"[^>]*data-poster-at="14\.13"/)
  assert.match(main, /data-title="Dalurinn"/)
  assert.match(main, /data-en="The whole game · The Valley">Leikurinn allur</)
  assert.match(main, /data-slot="allt-i-botn"[^>]*data-poster-at="3\.5"/)
  assert.match(main, /data-title="Allt í botn!"/)
  assert.match(main, /data-en="Racing · Flat Out!">Kappakstur</)
  assert.match(main, /data-slot="heim-i-hlad"[^>]*data-poster-at="41"/)
  assert.match(main, /data-title="Heim í hlað"/)
  assert.match(main, /data-en="The farm · Back Home">Sveitin</)
  assert.match(main, /data-slot="hjolfor"[^>]*data-poster-at="35\.5"/)
  assert.match(main, /data-title="Hjólför"/)
  assert.match(main, /data-en="Into the heath · Tyre Tracks">Út í móa</)
  assert.match(main, /data-slot="ljosin-i-dalnum"[^>]*data-poster-at="49\.5"/)
  assert.match(main, /data-title="Ljósin í dalnum"/)
  assert.match(main, /data-en="Night · Lights in the Valley">Nóttin</)
  assert.equal(all(main, /data-tier="(main)"/g).length, films.length)
  assert.deepEqual(all(section(page, 'leikleidir'), /data-play="([a-z0-9-]+)"/g), ['dalurinn', 'allt-i-botn'])
  // From 1.7.0 Christmas opens the page: the hero is the yard at Brekka on Christmas Eve, and its two adventures are the first cards.
  assert.match(page, /<img src="img\/hero-1672\.webp"[^>]*alt="Brekka á aðfangadagskvöld/)
  const fields = section(page, 'nytt')
  assert.match(fields, /data-en="Home for Christmas">Heim fyrir jól</)
  assert.match(fields, /data-en="The Christmas submarine">Jólakafbáturinn</)
  assert.match(fields, /data-en="New in the valley">Nýtt í dalnum</)
  assert.match(fields, /data-en="A workshop in the barn">Verkstæði í hlöðunni</)
  assert.match(fields, /data-en="Behind the wheel">Undir stýri</)
  // Since 1.6.0 the heath is open in every race, without a switch and without a lost record.
  assert.match(fields, /data-en="Out into the heath">Út í móa</)
  assert.match(fields, /Records still count\."[^<]*Metin vistast samt\./)
  assert.doesNotMatch(fields, /Út fyrir braut|Met eru ekki skráð/)
})

// The song each film was cut to, by its id on the release playlist, and the credit its tile shows.
const trailerSongs: Record<string, [id: string, credit: string]> = {
  'moka-fjarhusin': ['lax', 'Xzibit · LAX'],
  dalurinn: ['riders-on-the-storm', 'Snoop Dogg feat. The Doors · Riders on the Storm'],
  hjolfor: ['back-on-a-mission', 'Cirrus · Back on a Mission'],
  'ljosin-i-dalnum': ['switch-twitch', 'Fluke · Switch/Twitch'],
  'heim-i-hlad': ['nothing-but-you', 'Paul van Dyk · Nothing but You'],
  'allt-i-botn': ['rush-hour', 'Christopher Lawrence · Rush Hour'],
}

test('every trailer credits its own song, and the game plays every one of them', () => {
  const shipped = new Set<string>(soundtrack.map(song => song.id))
  const credits = films.map(slot => {
    const tile = page.match(new RegExp('<li class="trailer" data-slot="' + slot + '"[\\s\\S]*?</li>'))![0]
    const [credit, ...more] = all(tile, /<span class="song">[\s\S]*?<span lang="en">([^<]+)<\/span>/g)
    assert.ok(credit && !more.length, slot)
    return credit.replaceAll('&amp;', '&')
  })
  assert.deepEqual([...films].sort(), Object.keys(trailerSongs).sort())
  for (const [i, slot] of films.entries()) {
    const [id, credit] = trailerSongs[slot]
    assert.equal(credits[i], credit, slot)
    assert.ok(shipped.has(id), slot + ': ' + id + ' is not on the release playlist')
  }
  assert.equal(new Set(credits).size, films.length)
})

test('every picture exists, and every tile opens a gallery picture or a film that is always on the page', () => {
  for (const image of new Set(all(page, /["' ,]img\/([A-Za-z0-9._-]+)/g))) {
    assert.ok(existsSync(join(site, 'img', image)), image)
  }
  const shots = all(page, /data-shot="([a-z0-9-]+)"/g)
  assert.equal(new Set(shots).size, shots.length)
  assert.equal(shots.length, 41)
  assert.ok(shots.includes('vadid') && shots.includes('massey-regn'))
  assert.ok(shots.includes('neon') && shots.includes('motordynur'))
  assert.deepEqual(all(page, /data-i="(\d+)"/g), shots.map((_, i) => String(i)))
  assert.deepEqual(all(section(page, 'nytt'), /data-show="([a-z0-9-]+)"/g).slice(0, 7), ['heim-fyrir-jol', 'jolakafbaturinn', 'nyr-dalur', 'verkstaedi', 'undir-styri', 'ut-i-moa', 'billjos'])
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
  // Twelve have a picture of their own, the farm's eight stand in the line below them by the names the game gives them.
  // Nobody is dealt the jumper or the umbrella any more (src/item-core.ts), so the site does not promise them.
  const farm = ['egg', 'slurry', 'waffle', 'crane', 'ram', 'balloon', 'elf', 'geyser'], gone = ['jumper', 'umbrella']
  const names = (language: 'is' | 'en') => { setLanguage(language); return itemKinds.filter(kind => !farm.includes(kind) && !gone.includes(kind)).map(itemName) }
  try {
    const is = names('is'), en = names('en')
    assert.deepEqual(shown, is.map((name, i) => name + ' / ' + en[i]))
    const line = section(page, 'nytt').match(/<p class="note" data-en="([^"]+)">([^<]+)</)!
    for (const [language, words] of [['en', line[1]], ['is', line[2]]] as const) {
      setLanguage(language)
      for (const kind of farm) assert.ok(words.toLowerCase().replace('’', "'").includes(itemName(kind as typeof itemKinds[number]).toLowerCase()), itemName(kind as typeof itemKinds[number]))
    }
  } finally { setLanguage('en') }
})

test('without films all six posters wait, and the six download buttons target the chosen tag', () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  const { result, html, out } = build(dir, media)
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(html), films)
  assert.equal(all(html, /(data-state="pending")/g).length, films.length)
  assert.doesNotMatch(html, / href="media\/|data-optional/)
  assert.match(html, /<html lang="is" class="no-js" data-direct>/)
  assert.match(html, new RegExp('releases/tag/' + tag + '" data-release-link'))
  assert.doesNotMatch(html, /releases\/latest/)
  assert.match(html, new RegExp('data-release-label data-en="Release ' + tag + ' on GitHub">Útgáfa ' + tag + ' á GitHub<'))
  for (const [os, file] of [['mac', 'darwin-arm64.dmg'], ['win', 'win32-x64-setup.exe']]) {
    const hrefs = all(html, new RegExp('href="([^"]+)" data-dl="' + os + '"', 'g'))
    assert.deepEqual(hrefs, Array(3).fill('https://github.com/ivarhuni/ingjaldssandur_nfs/releases/download/v' + version + '/need-for-sandur-' + version + '-' + file))
  }
  assert.ok(!existsSync(join(out, 'README.md')) && !existsSync(join(out, 'AGENTS.md')))
}))

const tools = ['ffmpeg', 'ffprobe', 'cwebp'].every(tool => spawnSync(tool, ['-version'], { stdio: 'ignore' }).error === undefined)
test('six films build in 720p with posters, durations, local links and the Icelandic subtitle track', { skip: !tools && 'needs ffmpeg, ffprobe and cwebp' }, () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  const source = join(dir, 'film.mp4')
  const make = (...args: string[]) => {
    const made = spawnSync('ffmpeg', ['-loglevel', 'error', ...args], { encoding: 'utf8' })
    assert.equal(made.status, 0, made.stderr)
  }
  make('-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=8:duration=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', source)
  copyFileSync(source, join(media, 'hjolfor.mp4'))
  const preview = build(dir, media, '--no-encode', '--keep-posters')
  assert.equal(preview.result.status, 0, preview.result.stderr)
  assert.equal(all(preview.html, /(data-state="ready")/g).length, 1)
  assert.equal(all(preview.html, /(data-state="pending")/g).length, films.length - 1)
  assert.deepEqual(all(section(preview.html, 'stiklur'), / href="media\/([a-z-]+)\.mp4"/g), ['hjolfor'])
  for (const slot of films) copyFileSync(source, join(media, slot + '.mp4'))
  const subtitles = join(dir, 'hjolfor.srt')
  writeFileSync(subtitles, '1\n00:00:00,000 --> 00:00:02,000\nHjólför í móanum\n')
  make('-y', '-i', source, '-i', subtitles, '-c:v', 'copy', '-c:s', 'mov_text', join(media, 'hjolfor.mp4'))
  const { result, html, out } = build(dir, media,
    '--poster-at', 'dalurinn=1.5', '--poster-at', 'heim-i-hlad=1.75', '--poster-at', 'allt-i-botn=1.5')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(html), films)
  assert.match(result.stdout, /dalurinn: .*poster from 1\.5 s/)
  assert.match(result.stdout, /heim-i-hlad: .*poster from 1\.75 s/)
  assert.match(html, /data-vtt="media\/hjolfor\.is\.vtt"/)
  // The same original gives the same poster at the same instant.
  const posterAt = (slot: string) => readFileSync(join(out, 'img', 'poster-' + slot + '.webp'))
  assert.ok(posterAt('dalurinn').equals(posterAt('allt-i-botn')), 'posters should use the original master')
  const dest = join(out, 'media')
  assert.match(readFileSync(join(dest, 'hjolfor.is.vtt'), 'utf8'), /Hjólför í móanum/)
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
    assert.equal(dimensions.stdout.trim(), '1280,720', slot)
  }
}))
