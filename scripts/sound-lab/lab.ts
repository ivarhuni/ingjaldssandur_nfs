// The sound lab: renders the game's sounds without speakers, measures them and
// draws them. Nobody hears anything here, so a green run is evidence, not a verdict.
//
//   npm run sound-lab -- engines [--only cx30,lancer]
//   npm run sound-lab -- sounds  [--only bazooka]         surfaces and one-shots made in Node
//   npm run sound-lab -- scenes  [--only item-] [--base 8a896a8]
//   npm run sound-lab -- same    [--only road-] --base 8a896a8
//   npm run sound-lab -- cpu     [--base 8a896a8]
//   npm run sound-lab -- baseline
//
// engines and sounds run in Node alone. scenes renders the real audio graph in
// the headless shell; --base adds a second column from another commit. same
// fails unless every scene gives the audio engine exactly the same orders as that
// commit and the same samples, to the last-bit rounding of the browser. cpu times
// the graph and the kernels, and belongs under quiet-run. baseline rewrites
// baseline.json, the numbers of the sounds marked 'today'.
//
// --subjects file.ts adds a subject file from anywhere. --out DIR moves the
// output. WAV files, sheets and report.json go to .studio/sound-lab/<command>/.
// A run fails when a gate fails, except on a take called 'today'.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { driveMarks, surfaceSteps } from './cycles'
import { judge, judgeSound, surfaceChecks, surfaceNumbers, surfaceTable, type Report } from './judge'
import { writeSheet, type Panel } from './sheet'
import { loadSubjects } from './subjects'
import { writeWav } from './wav'

export const root = resolve(import.meta.dirname, '../..')
const baseline = join(import.meta.dirname, 'baseline.json')
const [command = 'help', ...rest] = process.argv.slice(2)
function option(name: string) {
  const i = rest.indexOf('--' + name)
  if (i < 0) return
  const value = rest[i + 1]
  if (!value || value.startsWith('--')) throw new Error('--' + name + ' needs a value')
  return value
}
const only = option('only')?.split(','), takes = option('take')?.split(',')
const wanted = (id: string) => !only || only.some(o => o.endsWith('-') ? id.startsWith(o) : id === o)
const out = resolve(option('out') ?? join(root, '.studio/sound-lab', command))

// The numbers of 1.4.0, kept after the code that made them is gone.
const past: Record<string, Report['numbers'] | undefined> = existsSync(baseline) ? JSON.parse(readFileSync(baseline, 'utf8')) : {}
const show = (v: number | number[]) => Array.isArray(v) ? v.join(' ') : String(v)
function print(report: Report) {
  console.log('\n' + report.kind + ' ' + report.id + ' [' + report.take + ']')
  const was = report.take === 'today' ? undefined : past[report.kind + '/' + report.id]
  for (const [name, value] of Object.entries(report.numbers)) console.log('  ' + name.padEnd(12) + show(value) +
    (was?.[name] === undefined || show(was[name]) === show(value) ? '' : '   (1.4.0: ' + show(was[name]) + ')'))
  for (const c of report.checks) console.log('  ' + (c.pass ? 'ok   ' : 'FAIL ') + c.name.padEnd(38) + String(c.value).padStart(8) +
    '   ' + [c.low === undefined ? '' : 'from ' + c.low, c.high === undefined ? '' : 'to ' + c.high].filter(Boolean).join(' '))
}

function save(reports: readonly Report[], sheets: boolean) {
  rmSync(out, {recursive: true, force: true})
  mkdirSync(out, {recursive: true})
  for (const r of reports) writeWav(join(out, r.id + '-' + r.take + '.wav'), r.sound)
  writeFileSync(join(out, 'report.json'), JSON.stringify(reports.map(({sound: _, ...r}) => r), null, 1))
  if (!sheets) return
  const columns = [...new Set(reports.map(r => r.take))], ids = [...new Set(reports.map(r => r.kind + '/' + r.id))]
  const panel = (id: string, take: string): Panel | undefined => {
    const r = reports.find(r => r.kind + '/' + r.id === id && r.take === take)
    if (!r) return
    const n = r.numbers, parts = r.kind === 'engine'
      ? ['centroid ' + n.centroid, 'cycle ' + n.cycle, 'idle ' + n.idleCycle, 'hnr ' + n.hnr, 'air ' + n.air, n.lufs + ' LUFS']
      : 'centroid' in n && !Array.isArray(n.centroid) ? [n.lufs + ' LUFS', n.truePeak + ' dBTP', 'centroid ' + n.centroid, 'under 120 Hz ' + n.low + ' dB'] : []
    return {sound: r.sound, title: r.id + ' / ' + r.take, note: parts.join('   '),
      marks: r.kind === 'engine' ? driveMarks : r.numbers.slip ? surfaceSteps.map(s => [s.from, s.slip ? 'slip ' + s.slip : s.speed + ' m/s'] as const) : []}
  }
  // Six rows a sheet keeps the type readable when the picture is opened.
  for (let i = 0; i < ids.length; i += 6) {
    const file = join(out, 'sheet-' + (i / 6 + 1) + '.png')
    writeSheet(file, ids.slice(i, i + 6).map(id => columns.map(take => panel(id, take))))
    console.log('sheet ' + file)
  }
}

function verdict(reports: readonly Report[]) {
  const gated = reports.filter(r => r.take !== 'today'), checks = gated.flatMap(r => r.checks), failed = checks.filter(c => !c.pass)
  const old = reports.filter(r => r.take === 'today').flatMap(r => r.checks)
  console.log('\n' + reports.length + ' sounds. Gates: ' + (checks.length - failed.length) + ' of ' + checks.length + ' pass.' +
    (old.length ? ' Today, not counted: ' + old.filter(c => c.pass).length + ' of ' + old.length + '.' : ''))
  if (failed.length) process.exitCode = 1
}

async function nodeReports(engines: boolean) {
  const reports: Report[] = []
  for (const s of await loadSubjects(option('subjects')?.split(',').map(f => resolve(f))))
    if ((s.kind === 'engine') === engines && wanted(s.id) && (!takes || takes.includes(s.take))) reports.push(await judge(s))
  return reports
}

if (command === 'engines' || command === 'sounds') {
  const reports = await nodeReports(command === 'engines')
  if (!reports.length) throw new Error('nothing to render')
  reports.forEach(print)
  save(reports, true)
  verdict(reports)
} else if (command === 'scenes' || command === 'same' || command === 'cpu' || command === 'baseline') {
  const graph = await import('./graph')
  const base = option('base')
  if (command === 'scenes') {
    const reports: Report[] = []
    for (const [tree, take] of [...(base ? [[base, 'today']] : []), [undefined, base ? 'next' : 'now']] as [string | undefined, string][])
      reports.push(...await sceneReports(graph, tree, take))
    reports.forEach(print)
    save(reports, true)
    verdict(reports)
  } else if (command === 'same') {
    if (!base) throw new Error('same needs --base <commit>')
    const lines = await graph.compareTrees(base, wanted)
    for (const l of lines) console.log((l.same ? 'same  ' : 'DIFF  ') + l.scene.padEnd(34) + l.detail)
    const different = lines.filter(l => !l.same)
    console.log('\n' + (lines.length - different.length) + ' of ' + lines.length + ' scenes match ' + base + '.')
    if (different.length || !lines.length) process.exitCode = 1
  } else if (command === 'cpu') console.log(JSON.stringify(await graph.timings(base), null, 1))
  else {
    const reports = [...(await nodeReports(true)), ...(await nodeReports(false))].filter(r => r.take === 'today')
    reports.push(...await sceneReports(graph, undefined, 'today'))
    const table = Object.fromEntries(reports.map(r => [r.kind + '/' + r.id, r.numbers]))
    writeFileSync(baseline, '{\n' + Object.entries(table).map(([k, v]) => ' ' + JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}\n')
    console.log(reports.length + ' sounds written to baseline.json')
  }
} else {
  console.log('sound lab: engines | sounds | scenes | same | cpu | baseline. Usage is at the top of scripts/sound-lab/lab.ts')
  if (command !== 'help') process.exitCode = 2
}

async function sceneReports(graph: typeof import('./graph'), tree: string | undefined, take: string) {
  const reports: Report[] = []
  for (const {scene, takes: made, expect, surface, cost} of await graph.renderScenes(tree, wanted)) {
    const report = judgeSound(scene, 'scene', take, made, expect)
    if (surface) {
      const steps = surfaceNumbers(made[0])
      report.numbers = surfaceTable(steps)
      report.checks.push(...surfaceChecks(steps, surface.squeals))
    }
    if (cost.reduction !== undefined) {
      const value = Number(cost.reduction.toFixed(4))
      report.numbers.over3dB = value
      report.checks.push({name: 'more than 3 dB of limiting, %', value, high: 1, pass: cost.reduction <= 1})
    }
    report.numbers.nodes = cost.nodes
    reports.push(report)
  }
  return reports
}
