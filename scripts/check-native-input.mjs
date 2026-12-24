// Launch the packaged Mac app through LaunchServices on a scratch profile,
// hide, show and refocus it repeatedly, then kill its SDL host once. Passes
// when the game stays up, the host is restarted, both exit together and no
// new crash report names the game's or the host's process.
//   node scripts/check-native-input.mjs [path/to/need-for-sandur.app] [--dry-run]
// The app opens without focus. Each focus step waits for a pause in the
// owner's typing, holds the front for 0.4 s and hands it back at once.
// SANDUR_FOCUS_SECONDS sets the toggling time (default 60). System Events
// needs Accessibility access for the terminal that runs this. --dry-run
// prints every step with its time and opens nothing.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mainProcess } from './check-mac-launch.mjs'
import { focusKeeper, macDesk, nobodyThere, pretendDesk, quietSwitch } from './mac-focus.mjs'

const root = resolve(import.meta.dirname, '..')
const app = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? join(root, 'release/need-for-sandur-darwin-arm64/need-for-sandur.app'))
const executable = join(app, 'Contents/MacOS/need-for-sandur')
const seconds = Number(process.env.SANDUR_FOCUS_SECONDS ?? 60)
const reports = join(homedir(), 'Library/Logs/DiagnosticReports')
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
// Everything up to the clean exit, on the real Mac or on a pretend one.
export async function toggleFocus({ desk, keeper, app, executable, profile, seconds, log, started = () => {} }) {
  const { alive } = desk
  async function waitFor(what, find, ms = 20000) {
    for (const end = desk.now() + ms; desk.now() < end; await keeper.rest(250)) {
      const found = await find()
      if (found) return found
    }
    throw new Error('Timed out waiting for ' + what)
  }
  await keeper.sample()
  await desk.open(app, ['--user-data-dir=' + profile, '--mute-audio', quietSwitch], true)
  const main = await waitFor('the game', async () => mainProcess(await desk.processes(), executable, profile))
  started(main.pid)
  keeper.add(main.pid)
  const hostOf = async parent => (await desk.processes()).find(p => p.ppid === parent && p.command.includes('pad-host.cjs'))
  // The host starts after the game document loads, which is slow on a busy machine.
  const host = await waitFor('the SDL host', () => hostOf(main.pid), 60000)
  log.push(`game ${main.pid}, SDL host ${host.pid}`)
  // Let the window paint and SDL finish its first scan before toggling.
  await keeper.rest(3000)
  const refused = name => { throw new Error(`System Events could not ${name} the game. Give this terminal Accessibility access.`) }
  const steps = [
    ['hide', async () => await desk.visible(main.pid, false) || refused('hide')],
    ['show', async () => await desk.visible(main.pid, true) || refused('show')],
    ['focus', async () => {
      const came = await keeper.borrow(main.pid, 400)
      if (came === 'refused') refused('focus')
      if (came === 'missed') throw new Error('The game did not come to the front when asked.')
    }],
  ]
  let count = 0
  for (let end = desk.now() + seconds * 1000; desk.now() < end; count++) {
    const [name, act] = steps[count % steps.length]
    // Waiting for the owner to pause adds to the run, not to the toggling time.
    if (name === 'focus') end += await keeper.calmMoment()
    await act()
    await keeper.rest(1500, { shown: name === 'show' })
    if (!alive(main.pid)) throw new Error(`The game exited after ${count + 1} steps (last: ${name}).`)
  }
  log.push(`${count} hide, show and focus steps over ${seconds} s`)
  const steady = await hostOf(main.pid)
  if (steady?.pid !== host.pid) throw new Error('The SDL host was replaced while toggling: ' + JSON.stringify(steady))
  desk.kill(host.pid, 'SIGKILL')
  const replacement = await waitFor('a restarted SDL host', async () => { const p = await hostOf(main.pid); return p?.pid !== host.pid && p }, 5000)
  log.push(`killed host ${host.pid}, restarted as ${replacement.pid}`)
  if (!alive(main.pid)) throw new Error('The game exited with its SDL host.')
  desk.kill(main.pid, 'SIGTERM')
  await waitFor('the game to quit', () => !alive(main.pid), 10000)
  await waitFor('the SDL host to leave with the game', () => !alive(replacement.pid), 5000)
  log.push('game and host exited')
  return new Set([main.pid, host.pid, replacement.pid])
}

async function main() {
  const log = []
  if (process.argv.includes('--dry-run')) {
    const desk = pretendDesk({ say: console.log }), keeper = focusKeeper(desk)
    await toggleFocus({ desk, keeper, app, executable, profile: '/profile', seconds, log })
    console.log(log.join('\n'))
    console.log(`Dry run: nothing was opened. ${keeper.report()} on a Mac that answers in 0.1 s`)
    return
  }
  if (process.platform !== 'darwin') throw new Error('This check drives the macOS app.')
  mkdirSync(join(root, '.studio'), { recursive: true })
  const profile = mkdtempSync(join(root, '.studio', 'native-input-'))
  const before = crashReports(), desk = macDesk(), keeper = focusKeeper(desk)
  let game
  try {
    await nobodyThere(desk)
    const ours = await toggleFocus({ desk, keeper, app, executable, profile, seconds, log, started: pid => { game = pid } })
    await desk.sleep(2000) // ReportCrash writes reports shortly after a crash.
    // Other copies of the game on this Mac write reports under the same name.
    // A report this check cannot read counts against it.
    const fresh = [...crashReports()].filter(name => !before.has(name))
    const crashes = fresh.filter(name => { const pid = reportPid(name); return pid === undefined || ours.has(pid) })
    const others = fresh.filter(name => !crashes.includes(name))
    if (others.length) log.push('ignored reports from other processes: ' + others.map(name => `${name} (pid ${reportPid(name)})`).join(', '))
    if (crashes.length) throw new Error('New crash reports: ' + crashes.join(', '))
    log.push('no new crash reports')
    console.log(log.join('\n'))
  } finally {
    console.log(keeper.report())
    if (game && desk.alive(game)) desk.kill(game, 'SIGKILL')
    rmSync(profile, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
