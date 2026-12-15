'use strict'

// Shift is boost, so five taps raise the Sticky Keys prompt and a long Right
// Shift hold raises the Filter Keys prompt mid-race. Microsoft's guidance for
// games is to switch off only the shortcut while the game has focus, never a
// feature the player turned on, and to put the old settings back afterwards.

// winuser.h (Windows SDK 10.0.26100.0). The three structs share these bits:
// SKF_/FKF_/TKF_ ...ON 0x1, ...HOTKEYACTIVE 0x4, ...CONFIRMHOTKEY 0x8.
const featureOn = 0x1
const hotkeyBits = 0x4 | 0x8

function quiet(flags) {
  return flags & featureOn ? flags : (flags & ~hotkeyBits) >>> 0
}

const features = ['stickyKeys', 'filterKeys', 'toggleKeys']

// api.read(name) returns the whole struct, or undefined when the read failed.
// api.write(name, struct) returns whether Windows accepted it.
function shortcutGuard(api) {
  const saved = new Map()
  let focused = false
  return {
    suspend() {
      if (focused) return
      focused = true
      for (const name of features) {
        const original = api.read(name)
        if (!original) continue // Never write a struct that was not read.
        const dwFlags = quiet(original.dwFlags)
        if (dwFlags === original.dwFlags) continue
        if (api.write(name, { ...original, dwFlags })) saved.set(name, original.dwFlags & hotkeyBits)
      }
    },
    restore() {
      focused = false
      for (const [name, bits] of saved) {
        // These settings are shared across the desktop. Keep any new feature,
        // shortcut or timing choices and retry failed restores at close/quit.
        const current = api.read(name)
        if (!current) continue
        if ((current.dwFlags & (featureOn | hotkeyBits)) ||
            api.write(name, { ...current, dwFlags: (current.dwFlags | bits) >>> 0 })) saved.delete(name)
      }
    },
  }
}

// SPI_GET/SET... actions and struct layouts from winuser.h. Every field is a
// 32-bit UINT or DWORD.
const layouts = {
  stickyKeys: { get: 0x3A, set: 0x3B, fields: ['cbSize', 'dwFlags'] },
  filterKeys: { get: 0x32, set: 0x33,
    fields: ['cbSize', 'dwFlags', 'iWaitMSec', 'iDelayMSec', 'iRepeatMSec', 'iBounceMSec'] },
  toggleKeys: { get: 0x34, set: 0x35, fields: ['cbSize', 'dwFlags'] },
}

// The argument exists for tests that substitute the native binding. Writes
// pass fWinIni = 0: the change lasts for this session only and nothing is
// saved to the user's profile or broadcast.
function win32Shortcuts(koffi = require('koffi')) {
  const user32 = koffi.load('user32.dll')
  const bound = {}
  for (const [name, { get, set, fields }] of Object.entries(layouts)) {
    const type = koffi.struct(Object.fromEntries(fields.map(field => [field, 'uint32'])))
    const size = koffi.sizeof(type)
    // BOOL SystemParametersInfoW(UINT uiAction, UINT uiParam, PVOID pvParam, UINT fWinIni)
    const call = user32.func('__stdcall', 'SystemParametersInfoW', 'int',
      ['uint32', 'uint32', koffi.inout(koffi.pointer(type)), 'uint32'])
    bound[name] = { get, set, fields, size, call }
  }
  // These run from window events, so a failure becomes a skipped feature
  // instead of an exception in the main process.
  return {
    read(name) {
      const { get, fields, size, call } = bound[name]
      const struct = Object.fromEntries(fields.map(field => [field, 0]))
      struct.cbSize = size
      try {
        return call(get, size, struct, 0) ? struct : undefined
      } catch {
        return undefined
      }
    },
    write(name, struct) {
      const { set, size, call } = bound[name]
      try {
        return call(set, size, { ...struct, cbSize: size }, 0) !== 0
      } catch {
        return false
      }
    },
  }
}

module.exports = { quiet, shortcutGuard, win32Shortcuts, layouts }
