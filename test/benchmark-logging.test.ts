import assert from 'node:assert/strict'
import test from 'node:test'

// Drawing-buffer and recovery helpers for scripts/benchmark-windows.mjs (W5).
// The path is a variable so the untyped script loads as any, as in the other
// script tests.
const captureScript = '../scripts/benchmark-capture.mjs'
const { acrossRetries, gameGpuProcesses, processQuery, recordBuffer, recoveryResult, recoveryVerdict, sizeAt, stopScript } =
  await import(captureScript)

test('the buffer series keeps an entry only when the size changes and ignores non-sizes', () => {
  // The script injects the function's source into the game page, so check a
  // copy rebuilt from that source too.
  const injected = new Function(`return (${recordBuffer})`)()
  for (const record of [recordBuffer, injected]) {
    const series: unknown[] = []
    const frames: [number, unknown, unknown][] = [
      [0.4, 1920, 1080], [16.6, 1920, 1080], [33.3, 1536, 864], [50, 1536, 864],
      [66.6, null, null], [83.3, undefined, 1080], [99.9, NaN, 864], [116.6, 1920, 1080], [133.3, 0, 0],
    ]
    for (const [t, w, h] of frames) assert.equal(record(series, t, w, h), series)
    assert.deepEqual(series, [
      { t: 0, w: 1920, h: 1080 }, { t: 33, w: 1536, h: 864 }, { t: 117, w: 1920, h: 1080 }, { t: 133, w: 0, h: 0 },
    ])
  }
})

test('each Retry is checked against the size before the key and just after the new race', () => {
  const series = [{ t: 0, w: 1920, h: 1080 }, { t: 4000, w: 1536, h: 864 }, { t: 9000, w: 1920, h: 1080 }]
  assert.equal(sizeAt(series, -1), null)
  assert.equal(sizeAt(series, 3999), '1920x1080')
  assert.equal(sizeAt(series, 4000), '1536x864')
  assert.deepEqual(acrossRetries(series, [{ at: 3000, ms: 15 }, { at: 5000, ms: 20 }, { at: 8800, ms: 18 }]), [
    { at: 3000, ms: 15, before: '1920x1080', after: '1920x1080', kept: true },
    { at: 5000, ms: 20, before: '1536x864', after: '1536x864', kept: true },
    // The size went back to full within 500 ms of the restart: not kept.
    { at: 8800, ms: 18, before: '1536x864', after: '1920x1080', kept: false },
  ])
  assert.deepEqual(acrossRetries([], [{ at: 10, ms: 5 }]), [{ at: 10, ms: 5, before: null, after: null, kept: false }])
})

test('only a GPU process descending from the game main process is chosen', () => {
  const exe = 'C:\\Users\\p\\AppData\\Local\\Programs\\need-for-sandur\\need-for-sandur.exe'
  const row = (pid: number, parent: number, created: number | null, type?: string, path: string | null = exe) =>
    ({ pid, parent, created, path, command: `"${path}"${type ? ` --type=${type}` : ''} --user-data-dir=C:\\tmp\\p` })
  const table = [
    // Playwright starts the game through cmd.exe, which is not in the table.
    row(100, 50, 1000),
    row(101, 100, 1100, 'gpu-process', exe.toUpperCase()),
    row(102, 100, 1100, 'renderer'),
    row(103, 100, 1150, 'utility --utility-sub-type=network.mojom.NetworkService'),
    // A second copy of the game with its own GPU process.
    row(900, 40, 500), row(901, 900, 600, 'gpu-process'),
    // A PID reused after the game's real child ended: older than its parent.
    row(104, 100, 900, 'gpu-process'),
    // Another program's GPU process under the game, and one without a start time.
    row(105, 100, 1200, 'gpu-process', 'C:\\Other\\app.exe'),
    row(106, 100, null, 'gpu-process'),
    // A switch that only starts like the real one, and a parent loop.
    row(107, 100, 1300, 'gpu-processor'),
    row(108, 109, 1400, 'gpu-process'), row(109, 108, 1400, 'gpu-process'),
  ]
  assert.deepEqual(gameGpuProcesses(table, 100), [101])
  assert.deepEqual(gameGpuProcesses(table, 900), [901])
  // A deeper chain still leads to the game, and the caller refuses two matches.
  assert.deepEqual(gameGpuProcesses([...table, row(110, 102, 1500, 'gpu-process')], 100), [101, 110])
  assert.deepEqual(gameGpuProcesses(table, 4242), [])
  assert.deepEqual(gameGpuProcesses(table.map(r => r.pid === 100 ? { ...r, path: null } : r), 100), [])
})

test('the PowerShell scripts read by executable name and stop only the exact process', () => {
  const query = processQuery('need-for-sandur.exe')
  assert.match(query, /Get-CimInstance Win32_Process -Filter "Name = 'need-for-sandur\.exe'"/)
  assert.match(query, /ConvertTo-Json -InputObject \$rows -Compress/)
  assert.doesNotMatch(query, /Stop-Process/)
  for (const name of ["x.exe' OR Name LIKE '%", 'Electron', 'need for sandur.exe']) assert.throws(() => processQuery(name), /Unexpected/)

  const stop = stopScript({ pid: 4242, parent: 4100, created: 1765000000123 })
  assert.match(stop, /-Filter "ProcessId = 4242"/)
  assert.match(stop, /ParentProcessId -eq 4100 /)
  assert.match(stop, /-match '\\s--type=gpu-process\(\\s\|\$\)'/)
  assert.match(stop, /ToUnixTimeMilliseconds\(\) -eq 1765000000123\)/)
  assert.equal(stop.match(/Stop-Process/g)?.length, 1)
  assert.match(stop, /Stop-Process -Id 4242 -Force/)
  assert.match(stop, /else \{ 'changed' \}/)
  for (const bad of [{ pid: '4242', parent: 4100, created: 1 }, { pid: 0, parent: 4100, created: 1 },
    { pid: 4242, parent: -1, created: 1 }, { pid: 4242.5, parent: 4100, created: 1 }, { pid: 4242, parent: 4100 }]) {
    assert.throws(() => stopScript(bad), /Unexpected process/)
  }
})

const screen = (at: number, name: string) => ({ at, type: 'screen', screen: name })
const load = (at: number) => ({ at, type: 'load' })

test('a recovery passes with the recovery screen, exactly one load and then the menu', () => {
  const events = [load(100), screen(150, 'home'), screen(900, 'race'),
    screen(1040, 'recovery'), load(1700), screen(1720, 'home')]
  assert.deepEqual(recoveryResult(events, { lostAt: 1000, restoredAt: 1500 }), {
    ok: true, problems: [], loads: 1, recoveryMs: 40, homeMs: 220, since: 'restore',
    timeline: [{ t: 40, type: 'screen', screen: 'recovery' }, { t: 700, type: 'load' }, { t: 720, type: 'screen', screen: 'home' }],
  })
  const gpu = recoveryResult(events, { lostAt: 1000, next: { frames: 300, contextLost: false } })
  assert.equal(gpu.ok, true)
  assert.equal(gpu.homeMs, 720)
  assert.equal(gpu.since, 'loss')
})

test('a second load, a missing recovery screen, no menu or a slow menu fail', () => {
  // The old main-process reload on top of the game's own.
  const twice = recoveryResult([screen(1040, 'recovery'), load(1600), screen(1620, 'home'), load(2100), screen(2130, 'home')], { lostAt: 1000 })
  assert.equal(twice.ok, false)
  assert.equal(twice.loads, 2)
  assert.deepEqual(twice.problems, ['2 loads instead of 1'])

  // A renderer that died with the GPU process: reloaded, never showed recovery.
  assert.deepEqual(recoveryResult([load(1200), screen(1300, 'home')], { lostAt: 1000 }).problems, ['no recovery screen'])
  // The context never came back: still on the recovery screen.
  assert.deepEqual(recoveryResult([screen(1040, 'recovery')], { lostAt: 1000 }).problems,
    ['0 loads instead of 1', 'no menu after a load'])
  // A home screen before the load does not count as the return.
  assert.deepEqual(recoveryResult([screen(1040, 'recovery'), screen(1100, 'home'), load(1200)], { lostAt: 1000 }).problems,
    ['no menu after a load'])
  assert.deepEqual(recoveryResult([screen(1040, 'recovery'), load(16000), screen(16100, 'home')], { lostAt: 1000 }).problems,
    ['menu after 15100 ms, over 15000 ms'])
})

test('the race after a recovery must draw frames on a live context', () => {
  const back = [screen(1040, 'recovery'), load(1600), screen(1620, 'home')]
  const problems = (next: object) => recoveryResult(back, { lostAt: 1000, next }).problems
  assert.deepEqual(problems({ frames: 3, contextLost: false }), ['next race drew 3 frames'])
  assert.deepEqual(problems({ frames: 300, contextLost: true }), ['next race drew 300 frames on a lost context'])
  assert.deepEqual(problems({ frames: 0, error: 'Frame clock stalled' }), ['next race failed: Frame clock stalled'])
})

test('the verdict line passes only when every case that ran passed', () => {
  const context = { name: 'context', ok: true, problems: [], loads: 1, recoveryMs: 40, homeMs: 220, since: 'restore' }
  const gpu = { name: 'gpu-process', ok: true, problems: [], loads: 1, recoveryMs: 310, homeMs: 2100, since: 'loss', next: { frames: 300 } }
  assert.deepEqual(recoveryVerdict([context, gpu]), { pass: true, line:
    'Recovery PASS · context: recovery screen after 40 ms, 1 load, menu 220 ms after the restore · ' +
    'gpu-process: recovery screen after 310 ms, 1 load, menu 2100 ms after the loss, next race 300 frames' })
  const failed = { ...gpu, ok: false, problems: ['2 loads instead of 1'] }
  assert.deepEqual(recoveryVerdict([context, failed]), { pass: false, line:
    'Recovery FAIL · context: recovery screen after 40 ms, 1 load, menu 220 ms after the restore · gpu-process: 2 loads instead of 1' })
  const skipped = { name: 'gpu-process', skipped: 'Windows only' }
  assert.equal(recoveryVerdict([context, skipped]).pass, true)
  assert.match(recoveryVerdict([context, skipped]).line, /gpu-process skipped \(Windows only\)$/)
  assert.equal(recoveryVerdict([skipped]).pass, false)
})
