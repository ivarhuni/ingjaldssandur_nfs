// Option checks, PresentMon, drawing-buffer and recovery helpers for
// scripts/benchmark-windows.mjs.

// Chrome DevTools CPU throttling: 1 is no throttling, 4 is four times slower.
export function cpuThrottle(value) {
  if (value === undefined) return undefined
  const rate = Number(value)
  if (value === '' || !Number.isFinite(rate) || rate < 1) {
    throw Error('--cpu-throttle needs a rate of at least 1, for example --cpu-throttle=4')
  }
  return rate
}

// PresentMon 2.x console options. The benchmark only runs a PresentMon that
// the user passes with --presentmon=<path>; it never downloads one.
export function presentMonArgs({ processName, seconds, output, session = 'SandurBenchmark' }) {
  return ['--process_name', processName, '--output_file', output, '--timed', String(Math.max(1, Math.ceil(seconds))),
    '--terminate_after_timed', '--session_name', session, '--stop_existing_session', '--no_console_stats']
}

const quantile = (sorted, q) => sorted.length
  ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2)
  : null

// Displayed-frame intervals from a PresentMon CSV. Frames that were never
// displayed have no interval (NA in 2.x, 0 in 1.x) and are left out.
export function summarisePresentMon(csv, refreshMs) {
  const [head = '', ...rows] = csv.split(/\r?\n/).filter(line => line.trim())
  const header = head.split(',').map(name => name.trim().toLowerCase())
  // Early 2.x reports use DisplayedTime for the current displayed frame.
  const change = header.indexOf('msbetweendisplaychange')
  const interval = change >= 0 ? change : header.indexOf('displayedtime')
  const mode = header.indexOf('presentmode')
  if (interval < 0) return { displayed: 0, presents: rows.length, error: 'No MsBetweenDisplayChange or DisplayedTime column' }
  const ms = [], modes = new Map()
  for (const row of rows) {
    const cells = row.split(',')
    const value = Number(cells[interval])
    if (Number.isFinite(value) && value > 0) ms.push(value)
    const name = cells[mode]?.trim()
    if (name) modes.set(name, (modes.get(name) ?? 0) + 1)
  }
  const sorted = [...ms].sort((a, b) => a - b)
  const limit = +(refreshMs * 1.5).toFixed(2)
  return {
    presents: rows.length, displayed: ms.length,
    p50: quantile(sorted, .5), p95: quantile(sorted, .95), p99: quantile(sorted, .99),
    max: sorted.length ? +sorted.at(-1).toFixed(2) : null,
    overLimit: ms.filter(value => value > limit).length, limitMs: limit,
    presentMode: [...modes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  }
}

// A failed or empty capture cannot supply evidence for the requested run.
export function presentMonResult(exit, csv, refreshMs) {
  if (exit !== 0) return { error: `PresentMon exit: ${exit}` }
  if (!csv) return { error: 'PresentMon wrote no CSV. Run from an elevated prompt or join Performance Log Users.' }
  const result = summarisePresentMon(csv, refreshMs)
  if (!result.error && !result.displayed) return { ...result, error: 'PresentMon recorded no displayed frames' }
  return result
}

// Drawing-buffer series: adds { t, w, h } only when the size differs from the
// last entry and ignores anything that is not a size. benchmark-windows.mjs
// injects this function's source into the game page, so it must not use
// anything from outside itself.
export function recordBuffer(series, t, w, h) {
  if (!Number.isFinite(w) || !Number.isFinite(h)) return series
  const last = series[series.length - 1]
  if (!last || last.w !== w || last.h !== h) series.push({ t: Math.round(t), w, h })
  return series
}

// The size in force at time t, as "WxH": the last entry at or before t.
export function sizeAt(series, t) {
  let size = null
  for (const entry of series) {
    if (entry.t > t) break
    size = `${entry.w}x${entry.h}`
  }
  return size
}

// Whether each Retry kept the drawing-buffer size: the size when the key was
// pressed against the size settleMs after the new race's first frame.
// retries are { at, ms } on the series clock.
export function acrossRetries(series, retries, settleMs = 500) {
  return retries.map(({ at, ms }) => {
    const before = sizeAt(series, at)
    const after = sizeAt(series, at + ms + settleMs)
    return { at, ms, before, after, kept: before !== null && before === after }
  })
}

// This game's GPU processes in a table of Win32_Process rows { pid, parent,
// path, command, created }: a --type=gpu-process command line, the same
// executable as the game's main process and a parent chain that reaches
// mainPid, each parent started no later than its child. A reused PID or
// another program's GPU process never matches.
export function gameGpuProcesses(table, mainPid) {
  const byPid = new Map(table.map(row => [row.pid, row]))
  const exe = byPid.get(mainPid)?.path?.toLowerCase()
  if (!exe) return []
  const started = row => Number.isFinite(row?.created)
  const descends = row => {
    const seen = new Set()
    for (let child = row; ;) {
      if (seen.has(child.pid)) return false
      seen.add(child.pid)
      const parent = byPid.get(child.parent)
      if (!started(parent) || !started(child) || parent.created > child.created) return false
      if (parent.pid === mainPid) return true
      child = parent
    }
  }
  return table.filter(row => row.pid !== mainPid && /\s--type=gpu-process(\s|$)/.test(row.command ?? '') &&
    row.path?.toLowerCase() === exe && descends(row)).map(row => row.pid)
}

// PowerShell, for -EncodedCommand, that lists every process of one executable
// as JSON rows for gameGpuProcesses(). It only reads.
export function processQuery(exeName) {
  if (!/^[\w.-]+\.exe$/i.test(exeName)) throw Error(`Unexpected executable name ${exeName}`)
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    `$rows = @(Get-CimInstance Win32_Process -Filter "Name = '${exeName}'" | ForEach-Object {`,
    '  [pscustomobject]@{ pid = [int]$_.ProcessId; parent = [int]$_.ParentProcessId; path = $_.ExecutablePath; command = $_.CommandLine;',
    '    created = $(if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() }) } })',
    'ConvertTo-Json -InputObject $rows -Compress',
  ].join('\n')
}

// PowerShell that ends one GPU process only if it is still the process that
// gameGpuProcesses() picked: the same PID, parent, start time and switch. It
// prints "stopped <epoch ms>" with the time just before Stop-Process, or
// "changed" without stopping anything.
export function stopScript({ pid, parent, created }) {
  if (![pid, parent, created].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw Error(`Unexpected process ${JSON.stringify({ pid, parent, created })}`)
  }
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    `$p = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"`,
    `if ($p -and $p.ParentProcessId -eq ${parent} -and $p.CommandLine -match '\\s--type=gpu-process(\\s|$)' -and $p.CreationDate -and ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() -eq ${created}) {`,
    '  $at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()',
    `  Stop-Process -Id ${pid} -Force`,
    '  "stopped $at"',
    "} else { 'changed' }",
  ].join('\n')
}

// One recovery case from the script's timeline of { at, type: 'load' } and
// { at, type: 'screen', screen } events in epoch ms. It expects the game's
// recovery screen after the loss at lostAt, exactly one main-frame load and
// then the home menu within limitMs of restoredAt: the restoreContext() call,
// or the loss itself when the game restores by itself. next, when given, is
// the race started afterwards: { frames, contextLost } or { error }.
export function recoveryResult(events, { lostAt, restoredAt = lostAt, limitMs = 15000, next } = {}) {
  const after = events.filter(event => event.at >= lostAt)
  const loads = after.filter(event => event.type === 'load')
  const screens = after.filter(event => event.type === 'screen')
  const shown = screens.find(event => event.screen === 'recovery')
  const home = loads.length ? screens.find(event => event.screen === 'home' && event.at >= loads[0].at) : undefined
  const problems = []
  if (!shown) problems.push('no recovery screen')
  if (loads.length !== 1) problems.push(`${loads.length} loads instead of 1`)
  if (!home) problems.push('no menu after a load')
  else if (home.at - restoredAt > limitMs) problems.push(`menu after ${home.at - restoredAt} ms, over ${limitMs} ms`)
  if (next?.error) problems.push(`next race failed: ${next.error}`)
  else if (next && !(next.frames >= 10 && next.contextLost === false)) {
    problems.push(`next race drew ${next.frames ?? 0} frames${next.contextLost ? ' on a lost context' : ''}`)
  }
  return {
    ok: problems.length === 0, problems, loads: loads.length,
    recoveryMs: shown ? shown.at - lostAt : null,
    homeMs: home ? home.at - restoredAt : null, since: restoredAt === lostAt ? 'loss' : 'restore',
    timeline: after.map(({ at, type, screen }) => type === 'load' ? { t: at - lostAt, type } : { t: at - lostAt, type, screen }),
  }
}

// The one-line verdict. It passes only when at least one case ran and every
// case that ran passed; a case is skipped only where it cannot run at all.
export function recoveryVerdict(cases) {
  const ran = cases.filter(c => !c.skipped)
  const pass = ran.length > 0 && ran.every(c => c.ok)
  const part = c => c.skipped ? `${c.name} skipped (${c.skipped})`
    : c.ok ? `${c.name}: recovery screen after ${c.recoveryMs} ms, ${c.loads} load, menu ${c.homeMs} ms after the ${c.since}` +
      (c.next ? `, next race ${c.next.frames} frames` : '')
    : `${c.name}: ${c.problems.join('; ')}`
  return { pass, line: `Recovery ${pass ? 'PASS' : 'FAIL'} · ${cases.map(part).join(' · ')}` }
}
