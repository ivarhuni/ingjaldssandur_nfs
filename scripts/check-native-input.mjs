// Launch the packaged Mac app through LaunchServices on a scratch profile,
// hide, show and refocus it repeatedly, then kill its SDL host once. Passes
// when the game stays up, the host is restarted, both exit together and no
// new crash report names the game's or the host's process.
//   node scripts/check-native-input.mjs [path/to/need-for-sandur.app]
// SANDUR_FOCUS_SECONDS sets the toggling time (default 60). System Events
// needs Accessibility access for the terminal that runs this.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const app = resolve(process.argv[2] ?? join(root, 'release/need-for-sandur-darwin-arm64/need-for-sandur.app'))
const executable = join(app, 'Contents/MacOS/need-for-sandur')
const seconds = Number(process.env.SANDUR_FOCUS_SECONDS ?? 60)
const reports = join(homedir(), 'Library/Logs/DiagnosticReports')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const crashReports = () => new Set(readdirSync(reports).filter(name => /^(need-for-sandur|Electron)[-_].*\.ips$/.test(name)))
// The crashed process ID from a report's body, which follows a one-line header.
function reportPid(name) {
  try {
    const text = readFileSync(join(reports, name), 'utf8')
    return JSON.parse(text.slice(text.indexOf('\n') + 1)).pid
  } catch {
    return undefined
  }
}
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
const processes = () => execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' })
  .split('\n').map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
  .map(([, pid, ppid, command]) => ({ pid: Number(pid), ppid: Number(ppid), command }))
const system = (pid, property, value) => execFileSync('osascript', ['-e',
  `tell application "System Events" to set ${property} of (first process whose unix id is ${pid}) to ${value}`])
async function waitFor(what, find, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const found = find()
    if (found) return found
  }
  throw new Error('Timed out waiting for ' + what)
}

if (process.platform !== 'darwin') throw new Error('This check drives the macOS app.')
mkdirSync(join(root, '.studio'), { recursive: true })
const profile = mkdtempSync(join(root, '.studio', 'native-input-'))
const before = crashReports()
const log = []
let main
try {
  execFileSync('open', ['-n', '-a', app, '--args', '--user-data-dir=' + profile, '--mute-audio'])
  main = await waitFor('the game', () => processes().find(p =>
    p.command.startsWith(executable + ' ') && p.command.includes('--user-data-dir=' + profile)))
  const hostOf = parent => processes().find(p => p.ppid === parent && p.command.includes('pad-host.cjs'))
  // The host starts after the game document loads, which is slow on a busy machine.
  const host = await waitFor('the SDL host', () => hostOf(main.pid), 60000)
  log.push(`game ${main.pid}, SDL host ${host.pid}`)
  // Let the window paint and SDL finish its first scan before toggling.
  await sleep(3000)
  const steps = [
    ['hide', 'visible', 'false'], ['show', 'visible', 'true'], ['focus', 'frontmost', 'true'],
  ]
  let count = 0
  for (const end = Date.now() + seconds * 1000; Date.now() < end; count++) {
    const [name, property, value] = steps[count % steps.length]
    system(main.pid, property, value)
    await sleep(1500)
    if (!alive(main.pid)) throw new Error(`The game exited after ${count + 1} steps (last: ${name}).`)
  }
  log.push(`${count} hide, show and focus steps over ${seconds} s`)
  const steady = hostOf(main.pid)
  if (steady?.pid !== host.pid) throw new Error('The SDL host was replaced while toggling: ' + JSON.stringify(steady))
  process.kill(host.pid, 'SIGKILL')
  const replacement = await waitFor('a restarted SDL host', () => { const p = hostOf(main.pid); return p?.pid !== host.pid && p }, 5000)
  log.push(`killed host ${host.pid}, restarted as ${replacement.pid}`)
  if (!alive(main.pid)) throw new Error('The game exited with its SDL host.')
  process.kill(main.pid, 'SIGTERM')
  await waitFor('the game to quit', () => !alive(main.pid), 10000)
  await waitFor('the SDL host to leave with the game', () => !alive(replacement.pid), 5000)
  log.push('game and host exited')
  await sleep(2000) // ReportCrash writes reports shortly after a crash.
  // Other copies of the game on this Mac write reports under the same name.
  // A report this check cannot read counts against it.
  const ours = new Set([main.pid, host.pid, replacement.pid])
  const fresh = [...crashReports()].filter(name => !before.has(name))
  const crashes = fresh.filter(name => { const pid = reportPid(name); return pid === undefined || ours.has(pid) })
  const others = fresh.filter(name => !crashes.includes(name))
  if (others.length) log.push('ignored reports from other processes: ' + others.map(name => `${name} (pid ${reportPid(name)})`).join(', '))
  if (crashes.length) throw new Error('New crash reports: ' + crashes.join(', '))
  log.push('no new crash reports')
  console.log(log.join('\n'))
} finally {
  if (main && alive(main.pid)) process.kill(main.pid, 'SIGKILL')
  rmSync(profile, { recursive: true, force: true })
}
