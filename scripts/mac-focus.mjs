// Which app is in front on this Mac, and how a check borrows that place for as
// short a time as it can. Both packaged-app checks, check-mac-launch.mjs and
// check-native-input.mjs, go through here, so whoever works on this Mac keeps
// the keyboard except in the moments that prove the game takes focus.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

// The switch the packaged game reads (desktop/instance.cjs): its window opens
// without asking for focus.
export const quietSwitch = '--sandur-launch-inactive'

const pidOf = text => Number(/\bpid\s*=\s*(\d+)/.exec(text)?.[1]) || undefined
const nameOf = text => /^"([^"]*)"/m.exec(text)?.[1] ?? 'another app'
const idleOf = text => {
  const ns = /"HIDIdleTime" = (\d+)/.exec(text)?.[1]
  return ns === undefined ? Infinity : Number(ns) / 1e6
}
export const parse = { pidOf, nameOf, idleOf }

// The real Mac. lsappinfo and ioreg need no permission. Hiding, showing and
// raising an app go through System Events, as these checks always did. Where
// macOS refuses that, the owner's app is raised through AppKit instead.
export function macDesk(run = promisify(execFile)) {
  const text = async (file, ...args) => (await run(file, args, { encoding: 'utf8', maxBuffer: 16 << 20 })).stdout
  const events = (pid, property, value) => text('osascript', '-e',
    `tell application "System Events" to set ${property} of (first process whose unix id is ${pid}) to ${value}`)
  const tried = async work => { try { await work(); return true } catch { return false } }
  return {
    now: () => performance.now(),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    async front() {
      try {
        const info = await text('lsappinfo', 'info', (await text('lsappinfo', 'front')).trim())
        const pid = pidOf(info)
        return pid && { pid, name: nameOf(info) }
      } catch { return undefined }
    },
    // Milliseconds since anybody touched the keyboard, mouse or trackpad.
    async idle() {
      try { return idleOf(await text('ioreg', '-c', 'IOHIDSystem', '-d', '4', '-r', '-k', 'HIDIdleTime')) } catch { return Infinity }
    },
    raise: pid => tried(() => events(pid, 'frontmost', 'true')),
    visible: (pid, on) => tried(() => events(pid, 'visible', String(on))),
    raiseWithoutEvents: pid => tried(() => text('osascript', '-l', 'JavaScript', '-e',
      `ObjC.import("AppKit"); $.NSRunningApplication.runningApplicationWithProcessIdentifier(${pid}).activateWithOptions(2)`)),
    open: (app, args, quiet) => text('open', '-n', ...quiet ? ['-g'] : [], '-a', app, '--args', ...args),
    async processes() {
      return (await text('ps', '-axww', '-o', 'pid=,ppid=,command=')).split('\n')
        .map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
        .map(([, pid, ppid, command]) => ({ pid: Number(pid), ppid: Number(ppid), command }))
    },
    alive: pid => { try { process.kill(pid, 0); return true } catch { return false } },
    kill: (pid, signal) => { try { process.kill(pid, signal) } catch { /* It has gone. */ } },
  }
}

// Keeps the owner's app in front. Every wait of a check runs through rest(),
// which looks at the front app five times a second: it counts the time the
// game was there, remembers which app the owner used last, and hands focus
// back when the game turns up in front without being asked.
export function focusKeeper(desk, { say = console.log, look = 200, calm = 3000, patience = 120000 } = {}) {
  const ours = new Set()
  let owner, total = 0, last, wasOurs = false, waited = 0, uninvited = 0
  async function sample() {
    const front = await desk.front(), at = desk.now()
    const game = !!front && ours.has(front.pid)
    // A stretch counts when the game was in front at either end, so the
    // printed figure errs on the high side.
    if (last !== undefined && (game || wasOurs)) total += at - last
    last = at
    wasOurs = game
    if (front && !game) owner = front
    return game
  }
  async function giveBack() {
    if (!await sample()) return true
    if (!owner || owner.pid === undefined) return false
    for (const raise of [desk.raise, desk.raiseWithoutEvents]) {
      await raise(owner.pid)
      for (let i = 0; i < 4; i++) {
        if (!await sample()) return true
        await desk.sleep(50)
      }
    }
    say(`Could not give focus back to ${owner.name}`)
    return false
  }
  // `shown`: the check has just unhidden the game, which macOS may answer by
  // activating it. Focus then always goes back and nothing is counted.
  async function rest(ms, { front = false, shown = false } = {}) {
    for (const end = desk.now() + ms; desk.now() < end;) {
      await desk.sleep(Math.min(look, end - desk.now()))
      if (!await sample() || front) continue
      if (shown) { await giveBack(); continue }
      // Three times at most: somebody may have clicked the window on purpose.
      if (uninvited < 3) {
        uninvited++
        say(`The game came to the front unasked. Focus goes back to ${owner?.name ?? 'nobody'}`)
        await giveBack()
      }
    }
  }
  // Wait for a pause in the owner's typing before taking focus, for at most
  // `patience` over the whole run. Returns the time spent waiting.
  async function calmMoment() {
    const from = desk.now()
    while (waited + desk.now() - from < patience && await desk.idle() < calm) await rest(250)
    const spent = desk.now() - from
    waited += spent
    return spent
  }
  return {
    // Look before a launch, so the owner's app is known before the game can be in front.
    sample,
    add(pid) { ours.add(pid); uninvited = 0 },
    rest, giveBack, calmMoment,
    // Bring the game to the front, keep it there for `hold` ms and hand focus
    // back. 'refused': macOS did not let this process ask. 'missed': it
    // asked, and the game did not come to the front within 3 s.
    async borrow(pid, hold) {
      await sample()
      if (!await desk.raise(pid)) return 'refused'
      let came = await sample()
      for (const end = desk.now() + 3000; !came && desk.now() < end; came = await sample()) await desk.sleep(50)
      if (came) await rest(hold, { front: true })
      await giveBack()
      return came ? 'front' : 'missed'
    },
    get seconds() { return total / 1000 },
    report() { return `The game was in front for ${(total / 1000).toFixed(1)} s` },
  }
}

// Opens nothing while somebody sits at the Mac: waits until nobody has touched
// it for `away` ms, for at most `most`. Returns the time spent waiting.
export async function nobodyThere(desk, { away = 180000, most = 1800000, say = console.log } = {}) {
  const from = desk.now()
  if (away > 0 && await desk.idle() < away) {
    say(`Somebody is using this Mac. Waiting until it has been left alone for ${Math.round(away / 1000)} s, at most ${Math.round(most / 60000)} minutes`)
    while (desk.now() - from < most && await desk.idle() < away) await desk.sleep(2000)
  }
  return desk.now() - from
}

// A Mac that exists only in memory: --dry-run prints what a check would do on
// it, and the tests drive the same steps through it. `slow` makes an app take
// that long to come to the front. `showRaises`: unhiding an app also
// activates it.
export function pretendDesk({ owner = { pid: 501, name: 'the app in use' }, say = () => {}, idle = Infinity, refuse = false, deaf = false, slow = 100, dies, obeys = true, showRaises = false } = {}) {
  let time = 0, next = 1000, front = owner
  const running = new Map([[owner.pid, { ...owner, ppid: 1, command: owner.name }]]), due = []
  const past = () => { for (const job of due.splice(0)) job.at <= time ? job.run() : due.push(job) }
  const later = (ms, run) => due.push({ at: time + ms, run })
  const stamp = line => say(`${(time / 1000).toFixed(1).padStart(6)} s  ${line}`)
  const name = pid => running.get(pid)?.name ?? 'pid ' + pid
  const bring = pid => later(slow, () => { if (running.has(pid)) front = running.get(pid) })
  const host = parent => {
    const pid = next++
    running.set(pid, { pid, ppid: parent, name: 'the SDL host', command: running.get(parent).command.split(' --')[0] + ' pad-host.cjs' })
  }
  const desk = {
    launches: [], running,
    now: () => time,
    async sleep(ms) { time += Math.max(1, ms); past() },
    async front() { past(); return front },
    async idle() { return typeof idle === 'function' ? idle(time) : idle },
    async raise(pid) {
      if (refuse) return false
      stamp(`bring ${name(pid)} to the front`)
      if (!(deaf && pid !== owner.pid)) bring(pid)
      return true
    },
    async raiseWithoutEvents(pid) { stamp(`bring ${name(pid)} to the front without System Events`); bring(pid); return true },
    async visible(pid, on) {
      if (refuse) return false
      stamp(`${on ? 'show' : 'hide'} ${name(pid)}`)
      if (!on && front.pid === pid) front = owner
      if (on && showRaises) bring(pid)
      return true
    },
    async open(app, args, quiet) {
      const pid = next++, number = desk.launches.push({ args, quiet, pid })
      stamp(`open -n ${quiet ? '-g ' : ''}${app.split('/').at(-1)} ${args.filter(arg => !arg.startsWith('--user-data-dir')).join(' ')}`)
      const exe = app + '/Contents/MacOS/' + app.split('/').at(-1).replace(/\.app$/, '')
      running.set(pid, { pid, ppid: 1, name: 'the game', command: exe + ' ' + args.join(' ') })
      host(pid)
      if (!quiet || !obeys) bring(pid)
      if (dies?.launch === number) later(dies.after, () => { desk.kill(pid); dies.then?.(time) })
    },
    async processes() { past(); return [...running.values()] },
    alive: pid => { past(); return running.has(pid) },
    kill(pid, signal = 'SIGTERM') {
      const gone = running.get(pid)
      if (!gone) return
      running.delete(pid)
      if (front.pid === pid) front = owner
      for (const child of running.values()) if (child.ppid === pid) running.delete(child.pid)
      // The game restarts a host that was killed.
      if (gone.ppid !== 1 && signal === 'SIGKILL') later(500, () => { if (running.has(gone.ppid)) host(gone.ppid) })
    },
  }
  return desk
}
