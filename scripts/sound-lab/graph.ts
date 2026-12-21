// Renders the real audio graph in Playwright's headless shell: no window, no
// speakers, no GPU. The same scenes can run on the src tree of another commit.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, type Page } from 'playwright-core'
import { build, type Plugin } from 'vite'
// @ts-expect-error a plain script without types
import { testBrowser } from '../test-browser.mjs'
import type { Expect } from './subjects'
import type { Stereo } from './signal'

const here = import.meta.dirname, root = resolve(here, '../..'), work = join(root, '.studio/sound-lab')

// The src tree of a commit, kept in the ignored folder.
function tree(commit?: string) {
  if (!commit) return root
  const sha = execFileSync('git', ['rev-parse', '--verify', commit + '^{commit}'], {cwd: root, encoding: 'utf8'}).trim()
  const folder = join(work, 'trees', sha.slice(0, 12))
  // Handicap imports LAN rules from outside src. Include them only where they
  // existed, and fill in trees cached before that dependency was added.
  const missing = execFileSync('git', ['ls-tree', '--name-only', sha, '--', 'src', 'package.json', 'desktop/lan-rules.json'],
    {cwd: root, encoding: 'utf8'}).trim().split('\n').filter(file => file && !existsSync(join(folder, file)))
  if (missing.length) {
    mkdirSync(folder, {recursive: true})
    const archive = execFileSync('git', ['archive', sha, ...missing], {cwd: root, maxBuffer: 1 << 30})
    execFileSync('tar', ['-x', '-C', folder], {input: archive})
  }
  if (!existsSync(join(folder, 'node_modules'))) symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'))
  return folder
}

// Scene files whose game modules all exist in this tree. A scene for a module
// that a lane has just added has nothing to compare with in an older commit.
function sceneFiles(folder: string) {
  return readdirSync(join(here, 'scenes')).filter(f => f.endsWith('.ts')).sort().map(f => join(here, 'scenes', f)).filter(file => {
    const missing = [...readFileSync(file, 'utf8').matchAll(/from '\.\.\/\.\.\/\.\.\/(src\/[^']+)'/g)].map(m => m[1])
      .filter(m => !['', '.ts'].some(end => existsSync(join(folder, m + end))))
    if (missing.length) console.log('skipped ' + file.slice(here.length + 1) + ' in ' + folder + ': no ' + missing.join(', '))
    return !missing.length
  })
}

async function bundle(folder: string) {
  const page = join(here, 'page.ts'), plugin: Plugin = {
    name: 'sound-lab', enforce: 'pre',
    async resolveId(source, importer, options) {
      if (source === 'lab:entry' || source === 'lab:mixer') return '\0' + source
      if (folder === root || !importer) return null
      const found = await this.resolve(source, importer, {...options, skipSelf: true})
      if (!found?.id.startsWith(join(root, 'src') + sep)) return found
      return folder + found.id.slice(root.length)
    },
    load(id) {
      if (id === '\0lab:entry') return ["import {add} from " + JSON.stringify(page),
        ...sceneFiles(folder).map((f, i) => 'import * as s' + i + ' from ' + JSON.stringify(f) + '; add(s' + i + '.scenes, s' + i + '.kernels)'),
        'globalThis.labReady = true'].join('\n')
      if (id === '\0lab:mixer') return 'export {LabStudio as Studio, Soundtrack} from ' + JSON.stringify(join(folder, 'src/audio.ts'))
      return null
    },
    transform(code, id) {
      // Studio is not part of the game's interface. Show it to this build only.
      if (id === join(folder, 'src/audio.ts')) return code + '\nexport {Studio as LabStudio}\n'
    },
  }
  const result = await build({
    root, configFile: false, publicDir: false, base: './', logLevel: 'error', plugins: [plugin],
    build: {write: false, target: 'es2022', minify: false, assetsInlineLimit: () => true,
      rollupOptions: {input: 'lab:entry', shimMissingExports: true, output: {inlineDynamicImports: true}}},
  })
  if (!('output' in result)) throw new Error('unexpected build result')
  const entry = result.output.find(o => o.type === 'chunk' && o.isEntry)
  if (entry?.type !== 'chunk') throw new Error('the page did not build')
  const file = join(work, 'page', (folder === root ? 'now' : folder.split(sep).at(-1)) + '.html')
  mkdirSync(dirname(file), {recursive: true})
  // A file page is a secure context, which an AudioWorklet needs.
  writeFileSync(file, '<!doctype html><meta charset="utf-8"><script type="module">' + entry.code.replaceAll('</script', '<\\/script') + '</script>')
  return file
}

interface Listed { name: string; seconds: number; takes: number; strip: boolean; expect?: Expect; surface?: {squeals: boolean} }
interface Cost { reduction?: number; nodes: number; events: number; seconds: number; byType: Record<string, number>; after: {nodes: number; events: number} }

async function open<T>(files: readonly string[], use: (pages: Page[]) => Promise<T>) {
  const browser = await chromium.launch(testBrowser(['--mute-audio', '--disable-gpu']))
  try {
    const errors: string[] = []
    const pages = await Promise.all(files.map(async file => {
      const page = await browser.newPage()
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(pathToFileURL(file).href)
      await page.waitForFunction(() => (globalThis as any).labReady, undefined, {timeout: 20000})
        .catch(() => { throw new Error('the lab page did not start: ' + errors.join('; ')) })
      return page
    }))
    const result = await use(pages)
    if (errors.length) throw new Error(errors.join('; '))
    return result
  } finally { await browser.close() }
}

const list = (page: Page) => page.evaluate(() => (globalThis as any).lab.list()) as Promise<Listed[]>
async function render(page: Page, name: string, take: number, traced = false): Promise<Stereo & {cost: Cost; trace: {steps: number; print: string}}> {
  const made = await page.evaluate(([n, t, y]) => (globalThis as any).lab.render(n, t, y), [name, take, traced] as const)
  const samples = (text: string) => { const b = Buffer.from(text, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }
  return {left: samples(made.left), right: samples(made.right), rate: 48000, cost: made.cost, trace: made.trace}
}

export interface Rendered { scene: string; takes: Stereo[]; expect?: Expect; surface?: {squeals: boolean}; cost: Cost }
export async function renderScenes(commit: string | undefined, wanted: (name: string) => boolean): Promise<Rendered[]> {
  return open([await bundle(tree(commit))], async ([page]) => {
    const out: Rendered[] = []
    for (const s of (await list(page)).filter(s => wanted(s.name))) {
      const takes: Stereo[] = []
      let cost!: Cost
      for (let i = 0; i < (s.strip ? 1 : s.takes); i++) {
        const whole = await render(page, s.name, i)
        cost ??= whole.cost
        if (!s.strip) { takes.push(whole); continue }
        const n = Math.round(s.seconds * whole.rate)
        for (let k = 0; k < s.takes; k++) takes.push({left: whole.left.slice(k * n, (k + 1) * n), right: whole.right.slice(k * n, (k + 1) * n), rate: whole.rate})
      }
      out.push({scene: s.name, takes, expect: s.expect, surface: s.surface, cost})
    }
    return out
  })
}

// Last-bit rounding, which differs from run to run (see trace in page.ts). The
// glue compressor on the impact bus raises it to about 2e-6, or -114 dBFS.
const roundingFloor = 4e-6
// Each scene on the old tree, on the old tree again and on this one. Two trees
// match when the audio engine is told exactly the same things in the same order
// and the samples differ by no more than rounding. The second run of the old
// tree shows that the scene repeats, without which a match means nothing.
export async function compareTrees(commit: string, wanted: (name: string) => boolean) {
  const [before, now] = await Promise.all([bundle(tree(commit)), bundle(root)])
  return open([before, before, now], async pages => {
    const lines: {scene: string; same: boolean; detail: string}[] = []
    for (const s of (await list(pages[0])).filter(s => wanted(s.name))) {
      const [a, again, b] = await Promise.all(pages.map(page => render(page, s.name, 0, true)))
      const gap = (x: Stereo, y: Stereo) => {
        let most = x.left.length === y.left.length ? 0 : Infinity
        for (const c of ['left', 'right'] as const) for (let i = 0; i < x[c].length; i++) most = Math.max(most, Math.abs(x[c][i] - y[c][i]))
        return most
      }
      const repeat = gap(a, again), change = gap(a, b)
      let peak = 0
      for (const x of a.left) peak = Math.max(peak, Math.abs(x))
      const bad = a.trace.print !== again.trace.print || !(repeat <= roundingFloor) ? 'does not repeat on the old tree, by ' + repeat.toExponential(1)
        : peak < 1e-4 ? 'silent on the old tree'
        : a.trace.print !== b.trace.print ? 'the engine is told other things: ' + a.trace.steps + ' steps before, ' + b.trace.steps + ' now'
        : !(change <= roundingFloor) ? 'samples differ by ' + change.toExponential(1) : ''
      lines.push({scene: s.name, same: !bad, detail: bad || a.trace.steps + ' identical steps, ' + a.left.length * 2 + ' samples within ' +
        change.toExponential(1) + ' (the old tree against itself ' + repeat.toExponential(1) + '), peak ' + peak.toFixed(3)})
    }
    return lines
  })
}

const median = (x: number[]) => x.sort((a, b) => a - b)[x.length >> 1]
// Audio thread time, in the headless shell. Old and new take turns.
export async function timings(commit?: string) {
  const files = [...(commit ? [await bundle(tree(commit))] : []), await bundle(root)]
  return open(files, async pages => {
    const names = files.length > 1 ? ['today', 'next'] : ['now'], out: Record<string, unknown> = {}
    const scenes = (await list(pages[0])).filter(s => s.name.startsWith('cpu-'))
    for (const s of scenes) {
      const first = names.map(() => [] as number[]), nodes = names.map(() => [] as number[])
      const runs = names.map(() => [] as number[]), main = names.map(() => [] as number[]), idle: number[] = [], cost: Cost[] = []
      for (let i = 0; i < 5; i++) for (const [k, page] of pages.entries()) {
        idle.push(await page.evaluate(n => (globalThis as any).lab.idle(n), s.seconds))
        const r = await page.evaluate(n => (globalThis as any).lab.time(n), s.name) as {ms: number; main: number; first: {ms: number; nodes: number}; cost: Cost}
        first[k].push(r.first.ms); nodes[k].push(r.first.nodes)
        runs[k].push(r.ms - r.main); main[k].push(r.main); cost[k] = r.cost
      }
      const rest = median(idle)
      names.forEach((name, k) => {
        const c = cost[k], steady = c.seconds - .5, audio = median(runs[k]) - rest
        out[s.name + ' ' + name] = {seconds: s.seconds, audioMs: Math.round(audio), shareOfOneCore: (audio / s.seconds / 10).toFixed(2) + ' %',
          firstFrameGameMs: +median(first[k]).toFixed(2), firstFrameNodes: median(nodes[k]),
          gameCodeMs: Math.round(median(main[k])), emptyRunMs: Math.round(rest),
          nodesInTheFirstHalfSecond: c.after.nodes, nodesPerSecondAfter: Math.round((c.nodes - c.after.nodes) / steady),
          parameterEventsPerSecond: Math.round((c.events - c.after.events) / steady)}
      })
    }
    for (const [k, page] of pages.entries()) for (const name of await page.evaluate(() => (globalThis as any).lab.kernels()) as string[]) {
      const ns: number[] = []
      for (let i = 0; i < 5; i++) ns.push(await page.evaluate(n => (globalThis as any).lab.kernel(n, 20), name))
      const cost = median(ns)
      out['kernel ' + name + ' ' + names[k]] = {nsPerSample: cost.toFixed(1), shareOfOneCore: (cost * 48000 / 1e7).toFixed(2) + ' %'}
    }
    return out
  })
}
