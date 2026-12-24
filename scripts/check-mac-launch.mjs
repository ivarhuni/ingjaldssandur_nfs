// Launch the packaged Mac app again and again through LaunchServices, each time
// on a disposable profile. The first launch is a player's: it comes to the
// front, stays up for 30 s and is hidden, shown and refocused. Startup crashes
// can be racy, so quick relaunches of 8 s follow; those open without taking
// focus. Any exit, and any new crash report from a process launched here or
// one that cannot be read, fails the check. No window opens while somebody uses
// the Mac. If somebody comes back and a window goes while they are at the keys,
// they may have closed it: that launch is made again, three times at most.
//   node scripts/check-mac-launch.mjs <path/to/need-for-sandur.app> [--rounds=8]
//     [--away=180] [--publish] [--evidence=dir] [--dry-run]
// --away: seconds the Mac has to be left alone before a window opens, 0 for none.
// --publish fails when macOS refuses the hide, show or focus steps.
// --dry-run prints every step with its time and opens nothing.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { focusKeeper, macDesk, nobodyThere, pretendDesk, quietSwitch } from './mac-focus.mjs'

// The process and parent IDs in a crash report, whose JSON body follows a
// one-line header. Undefined when it cannot be read.
export function reportPids(text) {
  try {
    const { pid, parentPid } = JSON.parse(text.slice(text.indexOf('\n') + 1))
    return typeof pid === 'number' ? { pid, parent: parentPid } : undefined
  } catch { return undefined }
}

// New reports that count against this check. Other copies of the game may run
// at the same time, so a readable report from another process is ignored.
export function crashesOf(fresh, read, pids, say) {
  return fresh.filter(name => {
    const from = reportPids(read(name))
    if (!from) { say(`Crash report ${name} cannot be read, so it counts`); return true }
    if (pids.has(from.pid) || pids.has(from.parent)) return true
    say(`Ignored crash report ${name} from pid ${from.pid} (parent ${from.parent}), not launched here`)
    return false
  })
}

// The game's main process for one profile, never the SDL input host, which
// runs the same executable with pad-host.cjs.
export const mainProcess = (list, executable, profile) => list.find(p => p.ppid === 1 &&
  p.command.startsWith(executable + ' ') && p.command.includes('--user-data-dir=' + profile) && !p.command.includes('pad-host.cjs'))

export async function launchRounds({ desk, keeper, app, executable, rounds, profile, say, away = 0 }) {
  const pids = new Set()
  let failed = false, refused = false, again = 0
  const step = async (what, done) => { if (!await done) { refused = true; say(`System Events could not ${what}`) } }
  for (let round = 1; round <= rounds + 1; round++) {
    const first = round === 1, seconds = first ? 30 : 8, folder = profile(round + (again ? '-' + again : ''))
    await nobodyThere(desk, { away: first ? away : Math.min(away, 60000), say })
    const opened = desk.now()
    if (first) await keeper.calmMoment()
    await keeper.sample()
    await desk.open(app, ['--user-data-dir=' + folder, '--mute-audio', ...first ? [] : [quietSwitch]], !first)
    let pid
    for (const end = desk.now() + 10000; !pid && desk.now() < end;) {
      await desk.sleep(250)
      pid = mainProcess(await desk.processes(), executable, folder)?.pid
    }
    if (!pid) { failed = true; say(`Launch ${round}: the app was gone before it could be seen`); continue }
    pids.add(pid)
    keeper.add(pid)
    let up = true, front = false
    for (let second = 1; second <= seconds && up; second++) {
      // The window opens and the input host starts in the first four seconds
      // with the game in front, as they do for a player. Then the owner gets
      // the keyboard back until the second focus step.
      if (first && second === 4 && !front) {
        const came = await keeper.borrow(pid, 1000)
        front = came === 'front'
        if (!front) { refused = true; say(came === 'refused' ? 'System Events could not bring the game to the front' : 'The game did not come to the front when asked') }
      }
      if (first && second === 5) await keeper.giveBack()
      if (first && second === 10) await step('hide the game', desk.visible(pid, false))
      if (first && second === 12) await step('show the game', desk.visible(pid, true))
      if (first && second === 20) {
        await keeper.calmMoment()
        const came = await keeper.borrow(pid, 500)
        if (came !== 'front') { refused = true; say(came === 'refused' ? 'System Events could not refocus the game' : 'The game did not come back to the front when asked') }
      }
      const opening = first && second < 5
      await keeper.rest(1000, { front: opening, shown: first && second === 12 })
      if (opening && await keeper.sample()) front = true
      up = desk.alive(pid)
      if (!up) say(`Launch ${round}: pid ${pid} exited after about ${second} s`)
    }
    if (!up) {
      if (away > 0 && again < 3 && await desk.idle() < desk.now() - opened) {
        again++
        round--
        say('Somebody was at the Mac just then and may have closed it. The same launch again')
      } else failed = true
      continue
    }
    await keeper.giveBack()
    desk.kill(pid, 'SIGTERM')
    for (let i = 0; i < 20 && desk.alive(pid); i++) await keeper.rest(250)
    desk.kill(pid, 'SIGKILL')
    say(`Launch ${round}: pid ${pid} ran for ${seconds} s${first ? ', in front, hidden, shown and refocused' : ' without taking focus'}`)
  }
  return { pids, failed, refused }
}

async function main() {
  const args = process.argv.slice(2)
  const option = (name, fallback) => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
  const path = args.find(arg => !arg.startsWith('--'))
  const dry = args.includes('--dry-run'), publish = args.includes('--publish')
  const rounds = Number(option('rounds', 8)), away = Number(option('away', 180)) * 1000, say = console.log
  if (!path || !Number.isInteger(rounds) || rounds < 0 || !(away >= 0)) throw new Error('Usage: check-mac-launch.mjs <app> [--rounds=8] [--away=180] [--publish] [--evidence=dir] [--dry-run]')
  const app = resolve(path)
  if (dry) {
    const desk = pretendDesk({ say }), keeper = focusKeeper(desk, { say })
    await launchRounds({ desk, keeper, app, executable: join(app, 'Contents/MacOS', app.split('/').at(-1).replace(/\.app$/, '')), rounds, profile: round => '/profile-' + round, say })
    say(`Dry run: nothing was opened. ${keeper.report()} on a Mac that answers in 0.1 s`)
    return
  }
  if (process.platform !== 'darwin') throw new Error('This check drives the macOS app.')
  const name = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleExecutable', join(app, 'Contents/Info.plist')], { encoding: 'utf8' }).trim()
  const folder = join(homedir(), 'Library/Logs/DiagnosticReports')
  const reports = () => readdirSync(folder).filter(file => file.includes(name))
  const before = new Set(reports()), desk = macDesk(), keeper = focusKeeper(desk, { say })
  const profiles = mkdtempSync(join(tmpdir(), 'sandur-launch-'))
  try {
    const { pids, failed, refused } = await launchRounds({ desk, keeper, app, executable: join(app, 'Contents/MacOS', name), rounds, profile: round => join(profiles, String(round)), say, away })
    await desk.sleep(20000) // A report can be written seconds after the crash.
    const crashes = crashesOf(reports().filter(file => !before.has(file)), file => readFileSync(join(folder, file), 'utf8'), pids, say)
    say(keeper.report())
    const evidence = option('evidence')
    for (const file of crashes) {
      say('New crash report: ' + file)
      if (evidence) copyFileSync(join(folder, file), join(evidence, file))
    }
    if (failed || crashes.length) throw new Error('The packaged app did not stay up')
    if (refused && publish) throw new Error('The focus, hide or show steps did not run, so this check did not exercise them. Let this terminal control System Events, then resume.')
    if (refused) say('Note: some focus, hide or show steps did not run. Publishing would fail here.')
    say(`All ${rounds + 1} launches stayed up with no new crash report`)
  } finally {
    rmSync(profiles, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
