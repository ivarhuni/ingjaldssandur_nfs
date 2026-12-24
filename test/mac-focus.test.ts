import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const focus = '../scripts/mac-focus.mjs', launch = '../scripts/check-mac-launch.mjs', native = '../scripts/check-native-input.mjs'
const { parse, focusKeeper, pretendDesk, quietSwitch } = await import(focus)
const { launchRounds, mainProcess, crashesOf } = await import(launch)
const { toggleFocus } = await import(native)
const app = '/scratch/need-for-sandur.app', executable = app + '/Contents/MacOS/need-for-sandur'
const owner = { pid: 501, name: 'Editor' }

async function rounds({ away = 0, ...options }: { away?: number; [name: string]: unknown } = {}, count = 8) {
  const lines: string[] = [], say = (line: string) => { lines.push(line) }
  const desk = pretendDesk({ owner, ...options }), keeper = focusKeeper(desk, { say })
  const result = await launchRounds({ desk, keeper, app, executable, rounds: count, profile: (n: number) => '/p/' + n, say, away })
  const { failed, refused, pids } = result as { failed: boolean; refused: boolean; pids: Set<number> }
  return { failed, refused, pids, desk, keeper, lines }
}
async function toggles(options = {}, seconds = 60) {
  const log: string[] = [], lines: string[] = []
  const desk = pretendDesk({ owner, ...options }), keeper = focusKeeper(desk, { say: (line: string) => { lines.push(line) } })
  const pids = await toggleFocus({ desk, keeper, app, executable, profile: '/p', seconds, log })
  return { desk, keeper, log, lines, pids }
}

test('reads the front app and the time since the last key from macOS', () => {
  const info = '"Google Chrome" ASN:0x0-0x65bd5b7: (in front) \n    bundleID="com.google.Chrome"\n    pid = 4506 !cgsConnection !signalled type=[ NULL ]\n'
  assert.equal(parse.pidOf(info), 4506)
  assert.equal(parse.nameOf(info), 'Google Chrome')
  assert.equal(parse.pidOf(''), undefined)
  assert.equal(parse.idleOf('  |   "HIDIdleTime" = 9242032082333\n'), 9242032.082333)
  assert.equal(parse.idleOf(''), Infinity)
})

test('only the first of nine launches may take focus, and the owner gets it back', async () => {
  const { desk, keeper, failed, refused, pids, lines } = await rounds()
  assert.equal(failed, false)
  assert.equal(refused, false)
  assert.equal(pids.size, 9)
  assert.deepEqual(desk.launches.map((l: { quiet: boolean }) => l.quiet), [false, ...Array(8).fill(true)])
  for (const { quiet, args } of desk.launches) assert.equal(args.includes(quietSwitch), quiet)
  assert.equal((await desk.front()).pid, owner.pid)
  assert.ok(keeper.seconds > 3 && keeper.seconds < 8, keeper.report())
  assert.equal(lines.filter(line => line.includes('ran for')).length, 9)
  assert.ok(!lines.some(line => line.includes('unasked')))
})

test('a launch that dies fails the check', async () => {
  const { failed, lines } = await rounds({ dies: { launch: 4, after: 3000 } })
  assert.equal(failed, true)
  assert.ok(lines.some(line => /^Launch 4: pid \d+ exited after about \d s$/.test(line)))
  const gone = await rounds({ dies: { launch: 1, after: 1 } })
  assert.equal(gone.failed, true)
  assert.ok(gone.lines.includes('Launch 1: the app was gone before it could be seen'))
})

test('no window opens while somebody uses the Mac, and one closed by hand is opened again', async () => {
  const waits = await rounds({ idle: (ms: number) => ms < 60000 ? 100 : ms - 60000, away: 180000 })
  assert.equal(waits.failed, false)
  assert.equal(waits.lines.filter(line => line.startsWith('Somebody is using this Mac')).length, 1)
  assert.ok(waits.desk.now() > 240000)
  // Somebody comes back for the fourth launch and quits it.
  let touched = -1e9
  const closed = await rounds({ idle: (ms: number) => ms - touched, dies: { launch: 4, after: 3000, then: (ms: number) => { touched = ms } }, away: 180000 })
  assert.equal(closed.failed, false)
  assert.equal(closed.desk.launches.length, 10)
  assert.ok(closed.lines.some(line => line.startsWith('Launch 4: ') && line.includes('exited')))
  // Nobody near the Mac: a launch that dies is a fault.
  const alone = await rounds({ dies: { launch: 4, after: 3000 }, away: 180000 })
  assert.equal(alone.failed, true)
  assert.equal(alone.desk.launches.length, 9)
})

test('a Mac that refuses System Events is reported, and the owner still gets focus back', async () => {
  const { refused, failed, desk } = await rounds({ refuse: true })
  assert.equal(refused, true)
  assert.equal(failed, false)
  assert.equal((await desk.front()).pid, owner.pid)
  await assert.rejects(toggles({ refuse: true }), /System Events could not hide the game/)
})

test('an older build that ignores the quiet switch is sent back behind the owner', async () => {
  const { keeper, desk, lines } = await rounds({ obeys: false }, 2)
  assert.equal(lines.filter(line => line === 'The game came to the front unasked. Focus goes back to Editor').length, 2)
  assert.equal((await desk.front()).pid, owner.pid)
  assert.ok(keeper.seconds < 8, keeper.report())
})

test('a Mac that activates the game when it is unhidden gets the focus back each time', async () => {
  const input = await toggles({ showRaises: true })
  const steps = Number(/^(\d+) hide, show and focus steps over 60 s$/.exec(input.log[1])?.[1])
  assert.equal((await input.desk.front()).pid, owner.pid)
  assert.ok(input.keeper.seconds < steps / 3 * 2.2, input.keeper.report())
  assert.ok(!input.lines.some(line => line.includes('unasked')))
  const launch = await rounds({ showRaises: true })
  assert.equal(launch.failed, false)
  assert.equal((await launch.desk.front()).pid, owner.pid)
  assert.ok(launch.keeper.seconds < 8, launch.keeper.report())
})

test('the input check keeps its steps and holds the front for a moment each time', async () => {
  const { desk, keeper, log, pids } = await toggles()
  assert.equal(desk.launches.length, 1)
  assert.equal(desk.launches[0].quiet, true)
  const steps = Number(/^(\d+) hide, show and focus steps over 60 s$/.exec(log[1])?.[1])
  // The run on record made 36 steps in 60 s (production/native-input.md).
  assert.ok(steps >= 33, log[1])
  assert.match(log[2], /^killed host \d+, restarted as \d+$/)
  assert.equal(log[3], 'game and host exited')
  assert.equal(pids.size, 3)
  assert.equal((await desk.front()).pid, owner.pid)
  assert.ok(keeper.seconds < steps / 3 * 1.1, keeper.report())
  await assert.rejects(toggles({ deaf: true }), /did not come to the front/)
})

test('focus steps wait for a pause in the typing, but not for ever', async () => {
  // Busy for the first 20 s, then away from the keyboard.
  const pause = await toggles({ idle: (ms: number) => ms < 20000 ? 100 : 9000 }, 12)
  const quiet = await toggles({}, 12)
  assert.equal(pause.log[1], quiet.log[1])
  assert.ok(pause.desk.now() > quiet.desk.now() + 10000)
  const busy = await toggles({ idle: 100 }, 12)
  assert.equal(busy.log[1], quiet.log[1])
  assert.ok(busy.desk.now() < quiet.desk.now() + 125000)
})

test('the game is told apart from its input host and from other copies', () => {
  const list = [
    { pid: 1, ppid: 1, command: executable + ' --user-data-dir=/other' },
    { pid: 2, ppid: 3, command: executable + ' /app/pad-host.cjs --user-data-dir=/p' },
    { pid: 3, ppid: 1, command: executable + ' --user-data-dir=/p --mute-audio' },
  ]
  assert.equal(mainProcess(list, executable, '/p')?.pid, 3)
  const report = (pid: number, parentPid: number) => '{"app":"x"}\n' + JSON.stringify({ pid, parentPid })
  const texts: Record<string, string> = { own: report(3, 1), host: report(9, 3), other: report(70, 1), torn: 'x\n{' }
  assert.deepEqual(crashesOf(Object.keys(texts), (name: string) => texts[name], new Set([3]), () => {}), ['own', 'host', 'torn'])
})

test('the release stage runs this check and keeps its publish rule', () => {
  const script = readFileSync(new URL('../scripts/release/publish-public.zsh', import.meta.url), 'utf8')
  assert.match(script, /stage mac-launch mac_launch/)
  assert.match(script, /node \$here\/\.\.\/check-mac-launch\.mjs/)
  assert.match(script, /flags\+=\(--publish\)/)
})
