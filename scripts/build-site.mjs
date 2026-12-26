#!/usr/bin/env node
// Assembles the public website into a publishable folder: site/ plus the trailer films.
// Usage and the media slots: site/README.md. Node built-ins only; ffmpeg, ffprobe and cwebp are optional.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, createReadStream } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RELEASES = 'https://github.com/ivarhuni/ingjaldssandur_nfs/releases'
const MB = 1e6
// GitHub Pages takes 1 GB in all and 100 MB a file; these keep a visit light. A film loads only when played.
// The lead films and the archive films together leave 2 MB for subtitle tracks.
const BUDGET = { main: 23 * MB, archive: 8 * MB, media: 120 * MB, poster: 90 * 1e3 }
// How a film is encoded by tier (data-tier in index.html): the main trailers in 720p, the archive smaller.
const TIERS = { main: { width: 1280, height: 720, crf: 24, video: 2000 }, archive: { width: 1024, height: 576, crf: 25, video: 1300 } }
const AUDIO = 128 // kbit/s

const args = process.argv.slice(2)
const flag = name => args.includes('--' + name)
const option = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback }
if (flag('help') || flag('h')) {
  console.log(`Usage: node scripts/build-site.mjs [options]

  --out <dir>             output folder (default dist-site)
  --media <dir>           folder holding the source films <slot>.mp4 (default $SITE_MEDIA_DIR or media/)
  --version X.Y.Z         link the download buttons straight to that release's files
  --poster-at <slot>=<s>  take that slot's poster from second s of its film (repeatable)
  --keep-posters          keep the committed posters instead of taking new ones from the films
  --no-encode             copy films as they are instead of re-encoding them for the web
  --cache <dir>           encoded films are reused from here (default .studio/site-media)
  --serve [port]          after building, serve the folder on 127.0.0.1 (default port 4780)`)
  process.exit(0)
}

const out = resolve(repo, option('out', 'dist-site'))
const media = resolve(repo, option('media', process.env.SITE_MEDIA_DIR || 'media'))
const cache = resolve(repo, option('cache', '.studio/site-media'))
const version = option('version', '')
const posterAt = Object.fromEntries(args.flatMap((a, i) => (a === '--poster-at' && args[i + 1] ? [args[i + 1].split('=')] : [])))
if (version && !/^\d+\.\d+\.\d+$/.test(version)) fail('--version takes X.Y.Z')
if (out === repo || repo.startsWith(out + sep) || out === join(repo, 'site') || out.startsWith(join(repo, 'site') + sep) || out.split(sep).length < 4) fail('Refusing to replace ' + out)

const has = tool => spawnSync(tool, ['-version'], { stdio: 'ignore' }).error === undefined
const tools = { ffmpeg: has('ffmpeg'), ffprobe: has('ffprobe'), cwebp: spawnSync('cwebp', ['-version'], { stdio: 'ignore' }).error === undefined }
const run = (cmd, argv, opts = {}) => {
  const r = spawnSync(cmd, argv, { encoding: opts.encoding ?? 'utf8', maxBuffer: 64 * MB })
  if (r.status !== 0) throw new Error(cmd + ' failed: ' + String(r.stderr || r.error).slice(-600))
  return r.stdout
}
function fail(message) { console.error('build-site: ' + message); process.exit(1) }
const notes = []
const note = s => { notes.push(s); console.log(s) }

// 1. Copy the site. README.md and the agent notes document the folder and are not published.
rmSync(out, { recursive: true, force: true })
cpSync(join(repo, 'site'), out, { recursive: true, filter: p => !/(^|[\\/])(README\.md|AGENTS\.md|CLAUDE\.md|\.DS_Store)$/.test(p) && !p.endsWith(sep + 'media' + sep + '.gitkeep') })
mkdirSync(join(out, 'media'), { recursive: true })
let html = readFileSync(join(out, 'index.html'), 'utf8')

// 2. Trailer slots: every <li class="trailer" data-slot="..."> in index.html. A slot marked data-optional is
// published only when its film is there; any other slot without a film shows its poster as "On its way".
const probe = file => JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate', '-of', 'json', file]))
const plural = (n, one, many) => (n % 10 === 1 && n % 100 !== 11 ? one : many)
function spoken(seconds) {
  const m = Math.floor(seconds / 60), s = seconds % 60
  const is = [m && m + ' ' + plural(m, 'mínúta', 'mínútur'), s && s + ' ' + plural(s, 'sekúnda', 'sekúndur')].filter(Boolean).join(' og ')
  const en = [m && m + ' ' + (m === 1 ? 'minute' : 'minutes'), s && s + ' ' + (s === 1 ? 'second' : 'seconds')].filter(Boolean).join(' ')
  return { is, en }
}
function encode(slot, src, info, tier) {
  const st = statSync(src)
  const { width, height, crf, video: cap } = TIERS[tier]
  // The cap follows the film's length, so a long film still lands under its budget (3% is kept for the container).
  const rate = Math.min(cap, Math.floor(BUDGET[tier] * 0.97 * 8 / 1000 / Number(info.format.duration) - AUDIO))
  const target = join(cache, [slot, 'av', height, crf, rate, st.size, Math.round(st.mtimeMs)].join('-') + '.mp4')
  if (existsSync(target)) return target
  mkdirSync(cache, { recursive: true })
  const video = info.streams.find(s => s.codec_type === 'video')
  const [num, den] = String(video.avg_frame_rate || '30/1').split('/').map(Number)
  const fps = Math.min(30, den ? num / den : 30)
  console.log('Encoding ' + slot + ' for the web (' + width + 'x' + height + ', H.264 High, CRF ' + crf + ', ' + rate + ' kbit/s cap)...')
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', 'scale=' + width + ':' + height + ':force_original_aspect_ratio=decrease,pad=' + width + ':' + height + ':(ow-iw)/2:(oh-ih)/2,fps=' + fps,
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', String(crf), '-maxrate', rate + 'k', '-bufsize', 2 * rate + 'k',
    '-c:a', 'aac', '-b:a', AUDIO + 'k', '-movflags', '+faststart', target + '.part.mp4'])
  cpSync(target + '.part.mp4', target)
  rmSync(target + '.part.mp4')
  return target
}
// A poster must show the subject: skip frames that are mostly dark or flat (black, fades, plain title cards).
function frameStats(film, t) {
  const raw = run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', film, '-frames:v', '1', '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-'], { encoding: 'buffer' })
  if (!raw.length) return { mean: 0, spread: 0 }
  const px = [...raw], mean = px.reduce((a, b) => a + b, 0) / px.length
  return { mean, spread: Math.sqrt(px.reduce((a, b) => a + (b - mean) ** 2, 0) / px.length) }
}
function poster(slot, film, duration, preferred) {
  const times = [...new Set([preferred, ...[0.45, 0.3, 0.6, 0.2, 0.75].map(f => Math.round(duration * f))].filter(t => t > 0 && t < duration - 1))]
  const tmp = join(cache, slot + '-poster.png')
  for (const t of times) {
    const { mean, spread } = frameStats(film, t)
    if (mean < 40 || spread < 20) { console.log('  poster ' + slot + ': skipped ' + t + ' s (mean ' + mean.toFixed(0) + ', spread ' + spread.toFixed(0) + ')'); continue }
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(t), '-i', film, '-frames:v', '1', '-vf', 'scale=1280:720', tmp])
    const dest = join(out, 'img', 'poster-' + slot + '.webp')
    for (const q of [74, 66, 58, 50, 42]) {
      run('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-metadata', 'none', tmp, '-o', dest])
      if (statSync(dest).size <= BUDGET.poster) break
    }
    rmSync(tmp, { force: true })
    return t
  }
  return null
}

let mediaBytes = 0
const slots = [...html.matchAll(/<li class="trailer" data-slot="([a-z0-9-]+)"[^>]*>[\s\S]*?<\/li>/g)]
if (!slots.length) fail('No trailer slots found in site/index.html')
for (const [block, slot] of slots) {
  const src = join(media, slot + '.mp4')
  const tier = (block.match(/^<li[^>]* data-tier="([a-z]+)"/) || [])[1]
  if (!TIERS[tier]) fail('Slot ' + slot + ' needs data-tier="main" or data-tier="archive"')
  const optional = /^<li[^>]* data-optional\b/.test(block)
  if (optional && !existsSync(src)) { html = html.replace(block, ''); note('Slot ' + slot + ': no film at ' + relative(repo, src) + '. Optional, so the page leaves it out.'); continue }
  if (!existsSync(src)) { note('Slot ' + slot + ': no film at ' + relative(repo, src) + '. The tile shows its poster as "On its way".'); continue }
  let film = src, info = null
  if (tools.ffprobe) info = probe(src)
  if (!flag('no-encode') && tools.ffmpeg && info) film = encode(slot, src, info, tier)
  if (film !== src) info = probe(film)
  const size = statSync(film).size
  if (size > BUDGET[tier]) {
    if (optional) html = html.replace(block, '')
    note('Slot ' + slot + ': ' + (size / MB).toFixed(1) + ' MB is over the ' + BUDGET[tier] / MB + ' MB budget for a' + (tier === 'main' ? ' main' : 'n archive') + ' film. Left out' + (optional ? '.' : '; the tile stays "On its way".'))
    continue
  }
  cpSync(film, join(out, 'media', slot + '.mp4'))
  mediaBytes += size
  const duration = info ? Math.floor(Number(info.format.duration) + 0.1) : 0 // whole seconds, as the player shows them
  let next = block.replace('data-state="pending"', 'data-state="ready"').replace(/ data-optional hidden(?=[ >])/, '').replace(/data-href="/, 'href="')
  if (duration) {
    const title = (block.match(/data-title="([^"]*)"/) || [, slot])[1]
    const words = spoken(duration)
    const clock = Math.floor(duration / 60) + ':' + String(duration % 60).padStart(2, '0')
    next = next.replace('<span class="dur" data-dur></span>', '<span class="dur" data-dur> · ' + clock + '</span>')
      .replace('<a class="tile"', '<a class="tile" aria-label="Spila stikluna ' + title + ', ' + words.is + '" data-en-aria-label="Play the trailer ' + title + ', ' + words.en + '"')
  }
  // Icelandic subtitles from the film's own subtitle stream, when it has one
  const vttWanted = /data-vtt="/.test(block)
  const subtitled = info && tools.ffmpeg && probe(src).streams.some(s => s.codec_type === 'subtitle')
  if (subtitled) {
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-map', '0:s:0', '-c:s', 'webvtt', join(out, 'media', slot + '.is.vtt')])
    mediaBytes += statSync(join(out, 'media', slot + '.is.vtt')).size
    if (!vttWanted) next = next.replace('<a class="tile"', '<a class="tile" data-vtt="media/' + slot + '.is.vtt"')
  } else if (vttWanted) next = next.replace(/ data-vtt="[^"]*"/, '')
  let t = null
  if (!flag('keep-posters') && tools.ffmpeg && tools.cwebp && duration) {
    const preferred = Number(posterAt[slot] ?? (block.match(/data-poster-at="(\d+(?:\.\d+)?)"/) || [])[1] ?? 0)
    // Do not upscale a 576p archive encode or carry its compression artifacts into the poster.
    t = poster(slot, src, duration, preferred)
  }
  html = html.replace(block, () => next)
  note('Slot ' + slot + ': ' + (size / MB).toFixed(1) + ' MB, ' + duration + ' s' + (subtitled ? ', Icelandic subtitles' : '') + (t !== null ? ', poster from ' + t + ' s' : ', committed poster'))
}
if (mediaBytes > BUDGET.media) fail('media/ is ' + (mediaBytes / MB).toFixed(1) + ' MB, over the ' + BUDGET.media / MB + ' MB budget')

// 3. Download buttons: straight to this version's files when the version is known. The links name the
// tag (v<version>), so they keep working after a later release becomes latest.
if (version) {
  const asset = { mac: 'need-for-sandur-' + version + '-darwin-arm64.dmg', win: 'need-for-sandur-' + version + '-win32-x64-setup.exe' }
  let n = 0
  html = html.replace(/href="https:\/\/github\.com\/ivarhuni\/ingjaldssandur_nfs\/releases\/latest" data-dl="(mac|win)"/g, (_, os) => { n++; return 'href="' + RELEASES + '/download/v' + version + '/' + asset[os] + '" data-dl="' + os + '"' })
  html = html.replaceAll('href="' + RELEASES + '/latest"', 'href="' + RELEASES + '/tag/v' + version + '"')
    .replace(/data-release-label data-en="[^"]*">[^<]*/, 'data-release-label data-en="Release v' + version + ' on GitHub">Útgáfa v' + version + ' á GitHub')
  html = html.replace('<html lang="is" class="no-js">', '<html lang="is" class="no-js" data-direct>')
  note('Download buttons: ' + n + ' links go straight to ' + asset.mac + ' and ' + asset.win + '.')
}

writeFileSync(join(out, 'index.html'), html)

// 4. Checks: the published tree carries no home paths or e-mail addresses, and stays within budget.
const files = []
const walk = dir => readdirSync(dir, { withFileTypes: true }).forEach(e => (e.isDirectory() ? walk(join(dir, e.name)) : files.push(join(dir, e.name))))
walk(out)
const textual = files.filter(f => /\.(html|css|js|svg|vtt|txt|json)$/.test(f))
for (const f of textual) {
  const s = readFileSync(f, 'utf8')
  if (/\/Users\/|\/home\/[a-z]/.test(s)) fail('Home path in ' + relative(out, f))
  const mail = s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)
  if (mail) fail('E-mail address ' + mail[0] + ' in ' + relative(out, f))
}
// A waiting tile names its film in data-href and data-vtt; everything else the page names must be there.
for (const [, ref] of html.replace(/ data-(?:href|vtt)="[^"]*"/g, '').matchAll(/["' ,]((?:img|media|fonts|css|js)\/[A-Za-z0-9._-]+)/g)) if (!existsSync(join(out, ref))) fail('index.html names ' + ref + ', which is not in the published folder')
const top = readdirSync(out).sort()
const allowed = ['.nojekyll', 'css', 'fonts', 'img', 'index.html', 'js', 'media']
const extra = top.filter(n => !allowed.includes(n))
if (extra.length) fail('Unexpected entries in the published folder: ' + extra.join(', '))
const weight = files.filter(f => !f.includes(sep + 'media' + sep)).reduce((a, f) => a + statSync(f).size, 0)
console.log('Built ' + relative(repo, out) + ': ' + files.length + ' files, ' + (weight / MB).toFixed(2) + ' MB without films, ' + (mediaBytes / MB).toFixed(1) + ' MB of films.')

// 5. Optional preview server, loopback only, with byte ranges for video seeking.
if (flag('serve')) {
  const port = Number(option('serve', '4780')) || 4780
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }
  createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (path.endsWith('/')) path += 'index.html'
    const file = join(out, path)
    if (!file.startsWith(out + sep) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('Not found'); return }
    const size = statSync(file).size, type = TYPES[extname(file)] || 'application/octet-stream'
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '')
    if (range) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]), end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': 'bytes ' + start + '-' + end + '/' + size, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 })
      createReadStream(file, { start, end }).pipe(res)
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' })
      createReadStream(file).pipe(res)
    }
  }).listen(port, '127.0.0.1', () => console.log('Serving http://127.0.0.1:' + port + '/ (Ctrl-C stops)'))
}
