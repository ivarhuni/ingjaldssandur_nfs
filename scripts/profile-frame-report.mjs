// Turn the JSON of one or more profile-frame.mjs runs into Markdown tables.
// node scripts/profile-frame-report.mjs <folder> [<folder to compare with>]
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function load(folder) {
  const scenes = {}
  let machine
  for (const name of (await readdir(folder)).filter(f => f.endsWith('.json')).sort()) {
    const report = JSON.parse(await readFile(join(folder, name), 'utf8'))
    machine ??= report
    // Modes can come from separate holds of the machine lock.
    for (const [key, scene] of Object.entries(report.scenes)) scenes[key] = { ...scenes[key], ...scene, errors: [...scenes[key]?.errors ?? [], ...scene.errors] }
  }
  return { machine, scenes }
}

const f = (v, digits = 2) => v === undefined || Number.isNaN(v) ? '–' : v.toFixed(digits)
const middle = a => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
const order = ['brekka', 'hals', 'night', 'split', 'town', 'roam', 'story']
const scriptParts = ['game step', 'input', 'HUD script', 'sound calls', 'scene update', 'matrices', 'cull and sort', 'draw: shadow pass', 'draw: world pass',
  'draw: set-up and resolve', 'draw: post passes', 'other script', 'GC']

// Script parts are the profiler's shares of the unprofiled script time.
export function script(scene) {
  const parts = scene.profile?.parts ?? {}, total = scene.serial?.script.mean
  const seen = scriptParts.reduce((n, key) => n + (parts[key] ?? 0), 0)
  return { total, scale: total / seen, parts: Object.fromEntries(scriptParts.map(key => [key, (parts[key] ?? 0) * total / seen])) }
}

// What the GPU saves when a part is left out: the median over every pair of every held frame.
export function gpu(scene) {
  if (!scene.gpu) return
  const names = [...new Set(scene.gpu.flatMap(h => Object.keys(h.lost)))]
  const lost = Object.fromEntries(names.map(name => [name, middle(scene.gpu.flatMap(h => h.lost[name] ?? []))]))
  const spread = Object.fromEntries(names.map(name => [name, middle(scene.gpu.flatMap(h => h.lost[name] ?? []).map(v => Math.abs(v - lost[name])))]))
  return { full: scene.gpu.reduce((n, h) => n + h.full, 0) / scene.gpu.length, lost, spread, uncapped: scene.gpu.map(h => h.uncapped) }
}

export function tables({ scenes }) {
  const keys = order.filter(key => scenes[key]), out = []
  const row = (name, pick) => out.push('| ' + name + ' | ' + keys.map(key => { try { return pick(scenes[key], key) ?? '–' } catch { return '–' } }).join(' | ') + ' |')
  const head = title => out.push('', '**' + title + '**', '', '| | ' + keys.join(' | ') + ' |', '|---|' + keys.map(() => '---:|').join(''))

  head('Frame, ms')
  row('Uncapped frame, median', s => f(s.free.interval.p50))
  row('Uncapped frame, 95th percentile', s => f(s.free.interval.p95))
  row('Frames a second, uncapped', s => f(1000 / s.free.interval.p50, 0))
  row('Script on the main thread', s => f(s.serial.script.mean))
  row('Style, layout, paint', s => f(['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'HitTest'].reduce((n, k) => n + (s.trace.work[k] ?? 0), 0)))
  row('GPU process, main thread', s => f(s.trace.threads.CrGpuMain.cpu))
  row('Browser compositor thread', s => f(s.trace.threads.VizCompositorThread.cpu))
  row('Sound worklet thread', s => f(s.trace.threads['Realtime AudioWorklet thread']?.cpu))
  row('GPU, world to last pass (timer query)', s => f(s.serial.gpu?.mean))
  row('GPU, whole browser (macOS counter)', s => f(s.free.process.best))

  head('Script by part, ms')
  for (const key of scriptParts) row(key, s => f(script(s).parts[key]))
  row('Profiler overhead factor', s => f(1 / script(s).scale))

  head('GPU by part, ms saved when left out')
  const names = [...new Set(keys.flatMap(key => Object.keys(gpu(scenes[key])?.lost ?? {})))]
  row('whole frame, held', s => f(gpu(s).full))
  for (const name of names) row(name, s => { const g = gpu(s); return g.lost[name] === undefined ? '–' : f(g.lost[name]) + ' ±' + f(g.spread[name], 1) })

  head('Submission, per frame')
  const pass = (s, name, field) => s.count.passes[name]?.[field] ?? 0
  const all = (s, field) => Object.keys(s.count.passes).reduce((n, name) => n + pass(s, name, field), 0)
  row('Draw calls: world', s => f(pass(s, 'main', 'draws'), 0))
  row('Draw calls: shadow', s => f(pass(s, 'shadow', 'draws'), 0))
  row('Draw calls: full-screen passes', s => f(all(s, 'draws') - pass(s, 'main', 'draws') - pass(s, 'shadow', 'draws'), 0))
  row('Triangles: world, thousands', s => f(pass(s, 'main', 'triangles') / 1000, 0))
  row('Triangles: shadow, thousands', s => f(pass(s, 'shadow', 'triangles') / 1000, 0))
  for (const [field, title] of [['programChanges', 'Program changes'], ['vertexArrays', 'Vertex array binds'], ['textureBinds', 'Texture binds'], ['uniforms', 'Uniform calls'],
    ['otherState', 'Other state calls'], ['calls', 'All WebGL calls'], ['bufferUploads', 'Buffer uploads']]) row(title, s => f(all(s, field), 0))
  row('Buffer upload, KB', s => f(all(s, 'bufferBytes') / 1024, 0))
  row('Texture uploads', s => f(all(s, 'textureUploads'), 2))
  row('Programs / textures / geometries', s => [s.count.programs, s.count.textures, s.count.geometries].join(' / '))
  row('Scene nodes / visible / meshes', s => [s.count.tree.objects, s.count.tree.visible, s.count.tree.meshes].join(' / '))
  row('Nodes that rebuild their matrix', s => s.count.tree.autoUpdate)
  row('World target', s => { const t = s.count.targets.world; return t.width + '×' + t.height + ' ×' + t.samples })
  row('Shadow map', s => s.count.targets.shadow ? s.count.targets.shadow.width + '²' : '–')
  row('Sound parameter calls', s => f((s.count.sound['param schedule'] ?? 0) + (s.count.sound['param value'] ?? 0), 0))
  row('Sound nodes connected', s => f(s.count.sound.connect ?? 0, 1))
  row('DOM writes', s => f(Object.values(s.count.dom).reduce((a, b) => a + b, 0), 1))
  row('Heap collected, KB', s => f(s.trace.collectedKB, 0))
  return out.join('\n')
}

export function comparison(a, b) {
  const rows = ['| Scene | Measure | A | B | B against A |', '|---|---|---:|---:|---:|']
  for (const key of order) {
    const x = a.scenes[key], y = b.scenes[key]
    if (!x || !y) continue
    for (const [name, pick] of [['GPU, whole browser', s => s.free?.process?.best], ['uncapped frame', s => s.free?.interval.p50], ['script', s => s.serial?.script.mean], ['GPU frame', s => s.serial?.gpu?.mean], ['GPU held frame', s => gpu(s)?.full]]) {
      const p = pick(x), q = pick(y)
      if (p !== undefined && q !== undefined) rows.push('| ' + [key, name, f(p), f(q), (q >= p ? '+' : '') + f(100 * (q / p - 1), 1) + ' %'].join(' | ') + ' |')
    }
  }
  return rows.join('\n')
}

if (import.meta.main) {
  const [first, second] = process.argv.slice(2)
  const a = await load(first)
  console.log(second ? comparison(a, await load(second)) : tables(a))
  for (const [key, scene] of Object.entries(a.scenes)) if (scene.errors?.length) console.log(key + ' errors: ' + scene.errors.join('; '))
}
