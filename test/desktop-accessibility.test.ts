import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

// Fakes only: never call the real SystemParametersInfoW from a test, because
// it would change this computer's accessibility settings.
const require = createRequire(import.meta.url)
const { quiet, shortcutGuard, win32Shortcuts } = require('../desktop/accessibility-keys.cjs')

type Struct = Record<string, number>
type Name = 'stickyKeys' | 'filterKeys' | 'toggleKeys'

test('only the shortcut bits of a feature that is off are cleared', () => {
  for (const [flags, expected] of [
    [0, 0],
    [0x4, 0], // hotkey active
    [0x8, 0], // confirm hotkey
    [0xC, 0],
    [0x1FE, 0x1F2], // Windows' default Sticky Keys flags: off, shortcut on
    [0x7E, 0x72],
    [0x80000004, 0x80000000],
    [0x1, 0x1], // feature on: unchanged
    [0x1FF, 0x1FF],
    [0xD, 0xD],
  ]) assert.equal(quiet(flags), expected, flags.toString(16))
})

function system(initial: Partial<Record<Name, Struct>>, unreadable: Name[] = []) {
  const state = structuredClone(initial)
  const reads: Name[] = [], writes: [Name, Struct][] = []
  return {
    state, reads, writes,
    read(name: Name) {
      reads.push(name)
      return unreadable.includes(name) || !state[name] ? undefined : { ...state[name] }
    },
    write(name: Name, struct: Struct) {
      writes.push([name, { ...struct }])
      state[name] = { ...struct }
      return true
    },
  }
}

const defaults = {
  stickyKeys: { cbSize: 8, dwFlags: 0x1FE },
  filterKeys: { cbSize: 24, dwFlags: 0x7E, iWaitMSec: 1000, iDelayMSec: 500, iRepeatMSec: 300, iBounceMSec: 0 },
  toggleKeys: { cbSize: 8, dwFlags: 0x1 | 0xC }, // turned on by the player
}

test('focus clears the hotkeys of features that are off and blur restores the exact structs', () => {
  const api = system(defaults)
  const guard = shortcutGuard(api)
  guard.suspend()
  assert.deepEqual(api.writes, [
    ['stickyKeys', { cbSize: 8, dwFlags: 0x1F2 }],
    ['filterKeys', { ...defaults.filterKeys, dwFlags: 0x72 }],
  ])
  assert.deepEqual(api.state.toggleKeys, defaults.toggleKeys)
  guard.suspend()
  assert.equal(api.reads.length, 3)
  assert.equal(api.writes.length, 2)

  guard.restore()
  assert.deepEqual(api.writes.slice(2), [['stickyKeys', defaults.stickyKeys], ['filterKeys', defaults.filterKeys]])
  assert.deepEqual(api.state, defaults)
  guard.restore()
  assert.equal(api.writes.length, 4)

  // The next focus reads the settings again.
  guard.suspend()
  assert.equal(api.reads.length, 8) // three on each focus, two on restore
  assert.equal(api.state.stickyKeys?.dwFlags, 0x1F2)
  guard.restore()
  assert.deepEqual(api.state, defaults)
})

test('blur preserves accessibility changes made by another program while focused', () => {
  const api = system(defaults)
  const guard = shortcutGuard(api)
  guard.suspend()
  api.state.stickyKeys!.dwFlags |= 1
  api.state.filterKeys!.iWaitMSec = 2300
  guard.restore()
  assert.equal(api.state.stickyKeys!.dwFlags, 0x1F3)
  assert.deepEqual(api.state.filterKeys, { ...defaults.filterKeys, iWaitMSec: 2300 })
  assert.deepEqual(api.writes.map(([name]) => name), ['stickyKeys', 'filterKeys', 'filterKeys'])
})

test('close retries a rejected restore and leaves changed shortcuts alone', () => {
  const api = system(defaults)
  let refuse = false
  const guard = shortcutGuard({ ...api, write: (name: Name, value: Struct) => !refuse && api.write(name, value) })
  guard.suspend()
  api.state.stickyKeys!.dwFlags |= 0x4
  refuse = true
  guard.restore()
  assert.equal(api.state.filterKeys!.dwFlags, 0x72)
  refuse = false
  guard.restore()
  assert.equal(api.state.stickyKeys!.dwFlags, 0x1F6)
  assert.deepEqual(api.state.filterKeys, defaults.filterKeys)
})

test('a feature that could not be read is never written', () => {
  const partial = system(defaults, ['filterKeys'])
  const guard = shortcutGuard(partial)
  guard.suspend()
  guard.restore()
  assert.deepEqual(partial.writes.map(([name]) => name), ['stickyKeys', 'stickyKeys'])

  const none = system(defaults, ['stickyKeys', 'filterKeys', 'toggleKeys'])
  const blind = shortcutGuard(none)
  blind.suspend()
  blind.restore()
  assert.equal(none.writes.length, 0)

  const on = system({ stickyKeys: { cbSize: 8, dwFlags: 0x1FF } })
  const kept = shortcutGuard(on)
  kept.suspend()
  kept.restore()
  assert.equal(on.writes.length, 0)
})

test('a write that Windows refuses is not restored later', () => {
  const api = system(defaults)
  const refused = { ...api, write: (name: Name, struct: Struct) => { api.writes.push([name, struct]); return false } }
  const guard = shortcutGuard(refused)
  guard.suspend()
  guard.restore()
  assert.equal(api.writes.length, 2)
})

test('the Win32 binding declares SystemParametersInfoW with in-out structs and session-only writes', () => {
  const declared: { convention: string, name: string, result: string, params: unknown[] }[] = []
  const calls: { action: number, size: number, value: Struct, winIni: number }[] = []
  const state: Record<number, Struct> = {
    0x3A: { cbSize: 0, dwFlags: 0x1FE },
    0x32: { cbSize: 0, dwFlags: 0x7E, iWaitMSec: 1000, iDelayMSec: 500, iRepeatMSec: 300, iBounceMSec: 0 },
  }
  const libraries: string[] = []
  const koffi = {
    load(name: string) {
      libraries.push(name)
      return {
        func(convention: string, name: string, result: string, params: unknown[]) {
          declared.push({ convention, name, result, params })
          return (action: number, size: number, value: Struct, winIni: number) => {
            calls.push({ action, size, value: { ...value }, winIni })
            if (action === 0x34) throw new Error('binding failed')
            const get = { 0x3A: 0x3A, 0x32: 0x32 }[action]
            if (get !== undefined) {
              if (value.cbSize !== size) return 0
              Object.assign(value, state[get], { cbSize: size })
              return 1
            }
            if (action === 0x3B || action === 0x33) {
              state[action - 1] = { ...value }
              return 1
            }
            return 0
          }
        },
      }
    },
    struct: (fields: Record<string, string>) => ({ fields }),
    sizeof: (type: { fields: Record<string, string> }) => 4 * Object.keys(type.fields).length,
    pointer: (type: unknown) => ({ pointer: type }),
    inout: (type: unknown) => ({ inout: type }),
  }
  const api = win32Shortcuts(koffi)
  assert.deepEqual(libraries, ['user32.dll'])
  assert.equal(declared.length, 3)
  const fields = declared.map(d => Object.keys(((d.params[2] as any).inout.pointer.fields)))
  assert.deepEqual(fields, [
    ['cbSize', 'dwFlags'],
    ['cbSize', 'dwFlags', 'iWaitMSec', 'iDelayMSec', 'iRepeatMSec', 'iBounceMSec'],
    ['cbSize', 'dwFlags'],
  ])
  for (const d of declared) {
    assert.deepEqual([d.convention, d.name, d.result], ['__stdcall', 'SystemParametersInfoW', 'int'])
    assert.equal(d.params[0], 'uint32')
    assert.equal(d.params[1], 'uint32')
    assert.equal(d.params[3], 'uint32')
    assert.ok(Object.values((d.params[2] as any).inout.pointer.fields).every(type => type === 'uint32'))
  }

  assert.deepEqual(api.read('stickyKeys'), { cbSize: 8, dwFlags: 0x1FE })
  assert.deepEqual(api.read('filterKeys'),
    { cbSize: 24, dwFlags: 0x7E, iWaitMSec: 1000, iDelayMSec: 500, iRepeatMSec: 300, iBounceMSec: 0 })
  assert.equal(api.read('toggleKeys'), undefined) // the call threw
  assert.equal(api.write('toggleKeys', { cbSize: 8, dwFlags: 0 }), false) // no such action here: returns 0

  const guard = shortcutGuard(api)
  guard.suspend()
  assert.equal(state[0x3A].dwFlags, 0x1F2)
  assert.equal(state[0x32].dwFlags, 0x72)
  assert.equal(state[0x32].iRepeatMSec, 300)
  guard.restore()
  assert.deepEqual(state[0x3A], { cbSize: 8, dwFlags: 0x1FE })
  assert.deepEqual(state[0x32], { cbSize: 24, dwFlags: 0x7E, iWaitMSec: 1000, iDelayMSec: 500, iRepeatMSec: 300, iBounceMSec: 0 })

  // winuser.h: SPI_GET/SETFILTERKEYS 0x32/0x33, SPI_GET/SETTOGGLEKEYS 0x34/0x35,
  // SPI_GET/SETSTICKYKEYS 0x3A/0x3B. uiParam is the struct size; fWinIni is 0.
  assert.deepEqual([...new Set(calls.map(c => c.action))].sort(), [0x32, 0x33, 0x34, 0x35, 0x3A, 0x3B])
  for (const call of calls) {
    assert.equal(call.winIni, 0)
    assert.equal(call.size, [0x32, 0x33].includes(call.action) ? 24 : 8)
    assert.equal(call.value.cbSize, call.size)
  }
})
