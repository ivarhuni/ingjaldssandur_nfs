import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compileFunction } from 'node:vm'

// Run desktop/main.cjs against fake Electron and desktop modules, and record
// how it wires the renderer recovery on each platform.
async function launch(platform: string) {
  const watched: {win: unknown, load: () => Promise<void>}[] = []
  const app = Object.assign(new EventEmitter(), {
    commandLine: { appendSwitch() {} }, disableDomainBlockingFor3DAPIs() {}, quit() {}, exit() {},
    isPackaged: true, dock: { hide() {} }, setAboutPanelOptions() {}, getAppPath: () => '/app',
    whenReady: () => Promise.resolve(),
  })
  let win: (EventEmitter & {webContents: EventEmitter & {sent: string[]}, loads: string[]}) | undefined
  class BrowserWindow extends EventEmitter {
    webContents = Object.assign(new EventEmitter(), {
      sent: [] as string[], setWindowOpenHandler() {}, setBackgroundThrottling() {},
      isDestroyed: () => false, send(channel: string) { this.sent.push(channel) },
    })
    loads: string[] = []
    constructor() { super(); win = this as unknown as typeof win }
    static getAllWindows = () => []
    isDestroyed() { return false }
    loadURL(url: string) { this.loads.push(url); return Promise.resolve() }
    show() {}
  }
  const electron = {
    app, BrowserWindow, dialog: { showErrorBox() {} }, clipboard: {},
    Menu: { setApplicationMenu() {}, buildFromTemplate: () => ({}) },
    protocol: { registerSchemesAsPrivileged() {} },
    session: { defaultSession: { protocol: { handle() {} }, webRequest: { onBeforeRequest() {} },
      setPermissionCheckHandler() {}, setPermissionRequestHandler() {} } },
    ipcMain: { handle() {}, on() {}, off() {}, removeHandler() {} },
    powerSaveBlocker: {}, screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) },
  }
  const modules: Record<string, unknown> = {
    electron, 'node:path': { join: (...parts: string[]) => parts.join('/') },
    './assets.cjs': { gameAssets: () => () => {} },
    './accessibility-keys.cjs': { shortcutGuard: () => ({ suspend() {}, restore() {} }), win32Shortcuts: () => ({}) },
    './display-awake.cjs': { displayKeeper: () => ({}) },
    './instance.cjs': { claimInstance: () => true, focusWindow() {} },
    './native-input.cjs': { sdlLibrary: () => '', startInput() {}, afterFirstPaint: () => Promise.resolve() },
    './recovery.cjs': { lossText: '', watchForLoss: (options: {win: unknown, load: () => Promise<void>}) => {
      watched.push(options)
      return () => {}
    } },
    './scheme.cjs': { sandurScheme: () => ({ scheme: 'sandur' }) },
    './switches.cjs': { chromiumSwitches: () => [] },
    './window-size.cjs': { fitWindow: () => ({}) },
    './joysticks.cjs': { openJoysticks() {} },
    './lan.cjs': { createLan: () => ({ command() {}, close() {} }), addresses: () => [], inviteClipboard() {} },
    './brand.cjs': { title: 'Need For Sandur', configureIdentity() {}, aboutOptions: () => ({}) },
  }
  const require = (name: string) => {
    if (!(name in modules)) throw new Error('Unexpected module ' + name)
    return modules[name]
  }
  const source = readFileSync(new URL('../desktop/main.cjs', import.meta.url), 'utf8')
  const run = compileFunction(source, ['require', 'process', '__dirname', 'module', 'exports'])
  const fakeProcess = { platform, env: {}, argv: [], resourcesPath: '/resources' }
  try {
    run(require, fakeProcess, '/app/desktop', { exports: {} }, {})
    for (let n = 0; n < 5; n++) await new Promise(resolve => setImmediate(resolve))
  } finally {
    Reflect.deleteProperty(globalThis, 'sandurStartup')
  }
  return { watched, win: win! }
}

for (const platform of ['darwin', 'win32']) {
  test(platform + ' reloads the game to its menu after a lost renderer and tells the menu', async () => {
    const { watched, win } = await launch(platform)
    assert.equal(watched.length, 1, 'renderer recovery must be wired on ' + platform)
    assert.equal(watched[0].win, win)
    assert.deepEqual(win.loads, ['sandur://game/index.html'])
    await watched[0].load()
    assert.deepEqual(win.loads, ['sandur://game/index.html', 'sandur://game/index.html'])
    assert.deepEqual(win.webContents.sent, ['sandur:recovered'])
  })
}
