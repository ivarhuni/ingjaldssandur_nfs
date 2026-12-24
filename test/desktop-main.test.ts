import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createRequire } from 'node:module'
import { compileFunction } from 'node:vm'

const instance = createRequire(import.meta.url)('../desktop/instance.cjs')

// Run desktop/main.cjs against fake Electron and desktop modules, and record
// how it wires the renderer recovery on each platform.
async function launch(platform: string, argv: string[] = []) {
  const shown: string[] = [], inputs: { scanAtStart?: boolean }[] = []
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
    show() { shown.push('show') }
    showInactive() { shown.push('showInactive') }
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
    './instance.cjs': { ...instance, claimInstance: () => true },
    './native-input.cjs': { sdlLibrary: () => '', startInput: (_win: unknown, options: { scanAtStart?: boolean }) => { inputs.push(options) }, afterFirstPaint: () => Promise.resolve() },
    './recovery.cjs': { lossText: '', watchForLoss: (options: {win: unknown, load: () => Promise<void>}) => {
      watched.push(options)
      return () => {}
    } },
    './scheme.cjs': { sandurScheme: () => ({ scheme: 'sandur' }) },
    './switches.cjs': { chromiumSwitches: () => [] },
    './window-size.cjs': { fitWindow: () => ({}) },
    './joysticks.cjs': { openJoysticks() {} },
    './pictures.cjs': { pictureKeeper: () => async () => false },
    './lan.cjs': { createLan: () => ({ command() {}, close() {} }), addresses: () => [], inviteClipboard() {} },
    './brand.cjs': { title: 'Need For Sandur', configureIdentity() {}, aboutOptions: () => ({}) },
  }
  const require = (name: string) => {
    if (!(name in modules)) throw new Error('Unexpected module ' + name)
    return modules[name]
  }
  const source = readFileSync(new URL('../desktop/main.cjs', import.meta.url), 'utf8')
  const run = compileFunction(source, ['require', 'process', '__dirname', 'module', 'exports'])
  const fakeProcess = { platform, env: {}, argv, resourcesPath: '/resources' }
  try {
    run(require, fakeProcess, '/app/desktop', { exports: {} }, {})
    for (let n = 0; n < 5; n++) await new Promise(resolve => setImmediate(resolve))
  } finally {
    Reflect.deleteProperty(globalThis, 'sandurStartup')
  }
  win!.emit('ready-to-show')
  return { watched, win: win!, shown, inputs }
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

test('a player gets a focused window, and only the release checks ask for a quiet one', async () => {
  for (const platform of ['darwin', 'win32']) {
    const player = await launch(platform)
    assert.deepEqual(player.shown, ['show'])
    assert.deepEqual(player.inputs.map(options => options.scanAtStart), [false])
  }
  const check = await launch('darwin', ['--sandur-launch-inactive'])
  assert.deepEqual(check.shown, ['showInactive'])
  assert.deepEqual(check.inputs.map(options => options.scanAtStart), [true])
  assert.equal(instance.launchInactive({ SANDUR_LAUNCH_INACTIVE: '1' }, []), true)
  assert.equal(instance.launchInactive({ SANDUR_LAUNCH_INACTIVE: '0' }, ['--mute-audio']), false)
})
