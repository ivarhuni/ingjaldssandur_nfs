import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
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
  const result = spawnSync(process.execPath, [join(repo, 'scripts/build-site.mjs'), '--out', out, '--media', media, '--cache', join(dir, 'cache'), '--version', '1.4.0', ...extra], { encoding: 'utf8' })
  return { out, result, html: result.status === 0 ? readFileSync(join(out, 'index.html'), 'utf8') : '' }
}

test('the two main films lead, the third has an optional slot and older films sit in the archive', () => {
  assert.deepEqual(slots(section(page, 'stiklur')), ['heim-fyrir-jol', 'allt-i-botn', 'megatrailer'])
  assert.deepEqual(slots(section(page, 'safn')), ['saman', 'a-fullri-ferd'])
  assert.ok(page.indexOf('id="safn"') > page.indexOf('id="myndir"'), 'the archive comes after the pictures')
  assert.match(page, /data-slot="megatrailer" data-tier="main"[^>]* data-optional hidden>/)
  assert.equal(all(section(page, 'stiklur'), /data-tier="(main)"/g).length, 3)
  assert.equal(all(section(page, 'safn'), /data-tier="(archive)"/g).length, 2)
})

test('every picture exists, and every tile opens a gallery picture or a film that is always on the page', () => {
  for (const image of new Set(all(page, /["' ,]img\/([A-Za-z0-9._-]+)/g))) {
    if (image !== 'poster-megatrailer.webp') assert.ok(existsSync(join(site, 'img', image)), image)
  }
  const shots = all(page, /data-shot="([a-z0-9-]+)"/g)
  assert.equal(new Set(shots).size, shots.length)
  assert.match(page, new RegExp('<b data-vc>01</b> / ' + shots.length + '</p>'))
  for (const name of all(page, /data-show="([a-z0-9-]+)"/g)) assert.ok(shots.includes(name), name)
  for (const name of all(page, /data-play="([a-z0-9-]+)"/g)) assert.ok(slots(page).includes(name) && name !== 'megatrailer', name)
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

test('without films the page stays whole: waiting tiles, no third slot, no home path', () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  const { result, html, out } = build(dir, media, '--keep-posters')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(html), ['heim-fyrir-jol', 'allt-i-botn', 'saman', 'a-fullri-ferd'])
  assert.equal(all(html, /(data-state="pending")/g).length, 4)
  assert.doesNotMatch(html, /megatrailer|data-optional/)
  assert.doesNotMatch(html, / href="media\//)
  assert.match(html, /releases\/download\/v1\.4\.0\/need-for-sandur-1\.4\.0-darwin-arm64\.dmg/)
  assert.ok(!existsSync(join(out, 'README.md')) && !existsSync(join(out, 'AGENTS.md')))
}))

const tools = ['ffmpeg', 'ffprobe', 'cwebp'].every(tool => spawnSync(tool, ['-version'], { stdio: 'ignore' }).error === undefined)
test('a third film takes the last place among the main ones with its own poster and length', { skip: !tools && 'needs ffmpeg, ffprobe and cwebp' }, () => withTemp(dir => {
  const media = join(dir, 'media')
  mkdirSync(media)
  for (const slot of ['megatrailer', 'saman']) {
    const made = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30:duration=4', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', join(media, slot + '.mp4')], { encoding: 'utf8' })
    assert.equal(made.status, 0, made.stderr)
  }
  const { result, html, out } = build(dir, media, '--poster-at', 'megatrailer=1.5')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(slots(section(html, 'stiklur')), ['heim-fyrir-jol', 'allt-i-botn', 'megatrailer'])
  const third = html.match(/<li class="trailer" data-slot="megatrailer"[\s\S]*?<\/li>/)![0]
  assert.match(third, /^<li[^>]* data-state="ready"[^>]*>/)
  assert.doesNotMatch(third, /^<li[^>]*(hidden|data-optional)/)
  assert.match(third, / href="media\/megatrailer\.mp4"/)
  assert.match(third, / · 0:04</)
  assert.ok(statSync(join(out, 'img/poster-megatrailer.webp')).size > 1000)
  const height = (slot: string) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=height', '-of', 'csv=p=0', join(out, 'media', slot + '.mp4')], { encoding: 'utf8' }).stdout.trim()
  assert.equal(height('megatrailer'), '720')
  assert.equal(height('saman'), '576')
}))
