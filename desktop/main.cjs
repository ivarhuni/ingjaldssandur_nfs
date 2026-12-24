'use strict'

const { app, BrowserWindow, Menu, dialog, protocol, session, ipcMain, clipboard } = require('electron')
const path = require('node:path')
const { gameAssets } = require('./assets.cjs')
const { shortcutGuard, win32Shortcuts } = require('./accessibility-keys.cjs')
const { displayKeeper } = require('./display-awake.cjs')
const { claimInstance, focusWindow, launchInactive, firstShow } = require('./instance.cjs')
const { sdlLibrary, startInput: startNativeInput, afterFirstPaint } = require('./native-input.cjs')
const { watchForLoss, lossText } = require('./recovery.cjs')
const { sandurScheme } = require('./scheme.cjs')
const { chromiumSwitches } = require('./switches.cjs')
const { fitWindow } = require('./window-size.cjs')
const { createLan, addresses, inviteClipboard } = require('./lan.cjs')
const { title, configureIdentity } = require('./brand.cjs')
const { pictureKeeper } = require('./pictures.cjs')

// Windows-only Electron APIs, on their own line so the shared require above stays unchanged.
const { powerSaveBlocker, screen } = require('electron')
// desktop/native-input.cjs starts the SDL host with this executable in Node
// mode. If that mode were ever switched off, the host would start a second
// game here. Leave at once and let the game fall back to browser gamepads.
if (process.env.SANDUR_PAD_HOST === '1') {
  app.exit(1)
  return
}
configureIdentity(app)
// On macOS and Windows a second launch on the same profile focuses the game and
// quits before it sets anything up. Electron keeps the lock in userData, so
// every --user-data-dir profile has its own. CommonJS allows this early return.
if (!claimInstance(app, process.platform, () => focusWindow(BrowserWindow.getAllWindows()[0]))) {
  app.quit()
  return
}
const benchmark = process.env.SANDUR_BACKGROUND_TEST === '1'
if (benchmark) app.dock?.hide()
const inactive = launchInactive(process.env, process.argv)
const windows = process.platform === 'win32'
// Windows: software HUD raster unless SANDUR_GPU_RASTER=1 or --sandur-gpu-raster.
for (const name of chromiumSwitches(process.platform, process.env, process.argv)) app.commandLine.appendSwitch(name)
// Windows: repeated GPU process losses must not block WebGL for the game, so
// its lost context can be restored each time.
if (windows) app.disableDomainBlockingFor3DAPIs()
const home = 'sandur://game/index.html'
// Windows: V8 code cache only with SANDUR_CODE_CACHE=1 or --sandur-code-cache.
protocol.registerSchemesAsPrivileged([sandurScheme(process.platform, process.env, process.argv)])

function setupLan(win) {
  const contents = win.webContents
  let hosted
  const game = event => event.sender === contents && event.senderFrame === contents.mainFrame &&
    event.senderFrame.url === home
  const lan = createLan(packet => {
    if (contents.isDestroyed()) return
    if (packet.type === 'room') hosted = packet.slot === 0 ? packet.invite : null
    if (packet.type === 'start') hosted = null
    if (packet.type === 'closed') hosted = undefined
    if (packet.type === 'start') contents.setBackgroundThrottling(false)
    if (packet.type === 'room' || packet.type === 'closed') contents.setBackgroundThrottling(!benchmark)
    contents.send('sandur:lan-event', packet)
  })
  const receive = (event, data) => {
    if (!game(event)) return
    if (data?.type === 'leave') {
      hosted = undefined
      contents.setBackgroundThrottling(!benchmark)
    }
    lan.command(data)
  }
  ipcMain.handle('sandur:lan-addresses', event => game(event) ? addresses(true) : [])
  ipcMain.handle('sandur:lan-invite', (event, action) =>
    game(event) && win.isFocused() && contents.isFocused() && inviteClipboard(clipboard, action, hosted))
  ipcMain.on('sandur:lan-command', receive)
  contents.on('did-start-navigation', event => {
    if (event.isMainFrame && !event.isSameDocument) {
      hosted = undefined
      lan.close()
    }
  })
  contents.on('render-process-gone', () => lan.close())
  // Notify guests before Chromium starts tearing down the renderer and
  // while the native event loop can still flush the farewell to each peer.
  const leave = () => lan.command({ type:'leave' })
  win.once('close', leave)
  win.once('closed', () => {
    leave()
    ipcMain.removeHandler('sandur:lan-addresses')
    ipcMain.removeHandler('sandur:lan-invite')
    ipcMain.off('sandur:lan-command', receive)
  })
}

// Windows: switch off the Sticky, Filter and Toggle Keys shortcuts while the
// game has focus, unless the player turned the feature on, and put them back
// on blur, close and quit. See desktop/accessibility-keys.cjs.
function guardShortcuts(win) {
  let guard
  try {
    guard = shortcutGuard(win32Shortcuts())
  } catch (error) {
    console.warn('Accessibility shortcuts stay as they are while the game has focus.', error)
    return
  }
  win.on('focus', guard.suspend)
  win.on('blur', guard.restore)
  win.once('closed', guard.restore)
  app.on('will-quit', guard.restore)
}

// Reload the game to its menu after its renderer is lost, on macOS and
// Windows, and tell the reloaded menu so it can show a short notice. A lost GPU
// process is left to the game's own WebGL recovery, which returns to the menu
// once. Repeated losses of either stop with one message. See desktop/recovery.cjs.
function recoverFromLoss(win) {
  const load = () => win.loadURL(home).then(() => {
    if (!win.isDestroyed()) win.webContents.send('sandur:recovered')
  })
  const stop = watchForLoss({ app, win, load, giveUp: () => {
    dialog.showErrorBox(title, lossText)
    app.quit()
  } })
  win.once('closed', stop)
}

// Native wheels, pedals and Joy-Cons through SDL in a supervised child
// process. On Windows, moving them also keeps the display awake. See
// desktop/native-input.cjs and desktop/pad-host.cjs.
function startInput(win) {
  const input = startNativeInput(win, {
    library: sdlLibrary(app, process.platform, process.resourcesPath),
    awake: windows ? displayKeeper({ blocker: powerSaveBlocker }) : undefined,
    scanAtStart: inactive,
  })
  // Controller vibration from the game's own document only.
  const contents = win.webContents
  const rumble = (event, index, effect) => {
    if (event.sender === contents && event.senderFrame === contents.mainFrame &&
        event.senderFrame.url === home) input.rumble(index, effect)
  }
  ipcMain.on('sandur:rumble', rumble)
  win.once('closed', () => ipcMain.off('sandur:rumble', rumble))
}

// Photographs from the game's own document only, into this account's pictures.
function keepPictures(win) {
  const contents = win.webContents, keep = pictureKeeper(() => app.getPath('pictures'))
  ipcMain.handle('sandur:picture', (event, name, bytes) => event.sender === contents && event.senderFrame === contents.mainFrame &&
    event.senderFrame.url === home && keep(name, bytes))
  win.once('closed', () => ipcMain.removeHandler('sandur:picture'))
}

app.whenReady().then(async () => {
  app.setAboutPanelOptions(require('./brand.cjs').aboutOptions(app))
  const local = session.defaultSession
  local.protocol.handle('sandur', gameAssets(path.join(app.getAppPath(), 'dist')))
  local.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_request, done) => done({ cancel: true }))
  const permitted = (contents, permission) => permission === 'fullscreen' && contents?.getURL() === home
  local.setPermissionCheckHandler(permitted)
  local.setPermissionRequestHandler((contents, permission, reply) => reply(permitted(contents, permission)))

  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
    { label: title, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'quit' }] },
    { role: 'windowMenu' },
  ]) : null)
  const win = new BrowserWindow({
    title, width: 1440, height: 900, minWidth: 900, minHeight: 560,
    // Windows: fit 1366 x 768 screens and 150 % displays, still centred.
    ...(windows ? fitWindow(screen.getPrimaryDisplay().workAreaSize) : {}),
    backgroundColor: '#081526', show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      devTools: !app.isPackaged, spellcheck: false, backgroundThrottling: !benchmark,
      // The menu song starts at launch, before any key press. This is also
      // Electron's default: https://www.electronjs.org/docs/latest/api/structures/web-preferences
      autoplayPolicy: 'no-user-gesture-required',
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  setupLan(win)
  keepPictures(win)
  recoverFromLoss(win)
  if (windows) guardShortcuts(win)
  // Changing language reloads the document to rebuild every translated menu.
  // Restrict this to the already loaded game, including the exact path.
  win.webContents.on('will-navigate', event => {
    if (event.url !== home || win.webContents.getURL() !== home) event.preventDefault()
  })
  win.webContents.on('before-input-event', (event, input) => {
    if (input.code === 'F11' || (input.alt && input.code === 'Enter')) {
      event.preventDefault()
      if (input.type === 'keyDown' && !input.isAutoRepeat) win.setFullScreen(!win.isFullScreen())
    }
  })
  if (!benchmark) win.once('ready-to-show', () => firstShow(win, inactive))
  // Startup marks in ms since the main process began, for scripts/benchmark-windows.mjs.
  const startup = globalThis.sandurStartup = {}
  win.once('ready-to-show', () => { startup.painted = performance.now() })
  // Windows: open SDL after the first paint, or after 3 s for a window that is
  // never shown, so its initialisation does not delay the window.
  const painted = afterFirstPaint(win, { platform: process.platform })
  await win.loadURL(home)
  startup.loaded = performance.now()
  await painted
  if (windows) await new Promise(resolve => setImmediate(resolve))
  if (win.isDestroyed()) return
  startup.sdlStart = performance.now()
  startInput(win)
  startup.sdlEnd = performance.now()
}).catch(error => {
  dialog.showErrorBox(title, error.message)
  app.exit(1)
})

app.on('window-all-closed', () => app.quit())
