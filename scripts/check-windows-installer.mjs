// Walks the Windows setup through a family's upgrade path as the current user:
// install N and save a profile, add a file of the player's own, upgrade to N+1
// with one shipped file removed, uninstall, reinstall over the player's file and
// the owner record that uninstall leaves, then uninstall again. Run it on a
// disposable Windows machine or account; there is no GitHub CI.
//
// On any other PC it is careful. It refuses to start, and refuses again just
// before the first install, if this account has the game installed, its folder,
// a Start menu shortcut, an Apps entry, a saved profile or a running copy.
// Cleanup runs only an uninstaller that this run installed, for an installation
// whose files this run built. It never deletes a folder recursively and keeps
// the player's file. The account profile is always kept.
//   node scripts/check-windows-installer.mjs
// Needs NSIS 3 and 7-Zip for npm run package:installers. N is this checkout's
// version. N+1 is built with the patch version raised in package.json, which is
// restored afterwards. release/ then holds the N+1 test build. Repackage before shipping.
import assert from 'node:assert/strict'
import { execFileSync, execSync, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import {
  closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync,
  renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { asarBuild } from './build-info.mjs'

const root = resolve(import.meta.dirname, '..')
const release = join(root, 'release')
const manifest = join(root, 'package.json')
const original = readFileSync(manifest, 'utf8')
const { name, version } = JSON.parse(original)
const next = version.replace(/^(\d+)\.(\d+)\.(\d+).*$/, (_, major, minor, patch) => `${major}.${minor}.${Number(patch) + 1}`)
const folder = join(release, `${name}-win32-x64`)
const logs = join(root, '.studio', 'installer-check')

// Read the install location, shortcut and registry key from the NSIS script itself.
const nsi = readFileSync(join(root, 'desktop-install/windows.nsi'), 'utf8')
const define = id => nsi.match(new RegExp(`^!define ${id} "(.*)"\\s*$`, 'm'))?.[1] ?? assert.fail(`windows.nsi lacks ${id}`)
const exe = define('GAME')
const startMenu = join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')
const installDir = define('DEST').replace('$LOCALAPPDATA', process.env.LOCALAPPDATA ?? '')
const game = join(installDir, exe)
const uninstaller = join(installDir, 'uninstall.exe')
const shortcut = define('LINK').replace('$SMPROGRAMS', startMenu)
const key = 'HKCU:\\' + define('KEY')
// desktop/brand.cjs keeps installed saves here unless --user-data-dir is given.
const profile = join(process.env.APPDATA ?? '', 'Need For Sandur')
const playerFile = join(installDir, 'player-notes.txt')
const playerNotes = 'Notes the player kept beside the game.\n'

const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')
// Long, case-folded paths, so 8.3 names such as RUNNER~1 and \\?\ prefixes compare equal.
const canonical = path => {
  try {
    return realpathSync.native(path).toLowerCase()
  } catch {
    return resolve(path).toLowerCase()
  }
}
const samePath = (a, b) => typeof a === 'string' && canonical(a) === canonical(b)

function powershell(script) {
  const command = "$ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n" + script
  try {
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }).trim()
  } catch (error) {
    throw new Error(`PowerShell failed: ${String(error.stderr || error.message).trim()}\n${script.trim().slice(0, 200)}`)
  }
}
const quote = text => `'${text.replaceAll("'", "''")}'`

// Every value under the Apps key, the shortcut target and running game processes in one PowerShell call.
function state() {
  return JSON.parse(powershell(`
    $entry = $null; $link = $null
    $item = Get-Item -LiteralPath ${quote(key)} -ErrorAction SilentlyContinue
    if ($item) { $entry = [ordered]@{}; foreach ($value in $item.GetValueNames()) { $entry[$value] = $item.GetValue($value) } }
    if (Test-Path -LiteralPath ${quote(shortcut)}) { $link = (New-Object -ComObject WScript.Shell).CreateShortcut(${quote(shortcut)}).TargetPath }
    $running = @(Get-CimInstance Win32_Process -Filter ${quote(`Name = '${exe}'`)} | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; path = $_.ExecutablePath } })
    ConvertTo-Json -Compress -Depth 3 -InputObject ([pscustomobject]@{ entry = $entry; link = $link; running = $running })`))
}

async function until(what, test, seconds = 120) {
  let failure
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    try {
      if (await test()) return
    } catch (error) {
      failure = error
    }
  }
  assert.fail(`Timed out after ${seconds} s waiting until ${what}${failure ? `. Last error: ${failure.message}` : ''}`)
}

function files(dir, base = dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? files(join(dir, entry.name), base)
    : [relative(base, join(dir, entry.name))])
}

function step(text) {
  console.log(`\n== ${text}`)
}

// The installer and uninstaller stop when a game file cannot be opened for
// writing. Opening with r+ asks Windows the same question without changing it.
function locked(file) {
  try {
    closeSync(openSync(file, 'r+'))
    return false
  } catch (error) {
    // A read-only file refuses r+ too, but no process holds it.
    if (error.code === 'EPERM' && !(statSync(file).mode & 0o200)) return false
    return ['EBUSY', 'EPERM', 'EACCES'].includes(error.code)
  }
}

// Asks the Windows Restart Manager which processes hold a file.
const restartManager = `
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class SandurLocks {
  [StructLayout(LayoutKind.Sequential)]
  public struct UniqueProcess { public int Pid; public System.Runtime.InteropServices.ComTypes.FILETIME Started; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct ProcessInfo {
    public UniqueProcess Process;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string AppName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string ServiceName;
    public int Type; public int Status; public int Session;
    [MarshalAs(UnmanagedType.Bool)] public bool Restartable;
  }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint session, int flags, string key);
  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint session);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmRegisterResources(uint session, uint fileCount, string[] fileNames, uint processCount, UniqueProcess[] processes, uint serviceCount, string[] services);
  [DllImport("rstrtmgr.dll")] static extern int RmGetList(uint session, out uint needed, ref uint count, [In, Out] ProcessInfo[] info, ref uint reasons);
  public static string Holders(string file) {
    uint session;
    int error = RmStartSession(out session, 0, Guid.NewGuid().ToString());
    if (error != 0) return "Restart Manager error " + error;
    try {
      error = RmRegisterResources(session, 1, new string[] { file }, 0, null, 0, null);
      if (error != 0) return "Restart Manager error " + error;
      uint needed, count = 0, reasons = 0;
      error = RmGetList(session, out needed, ref count, null, ref reasons);
      if (error == 0) return "no process reported";
      if (error != 234) return "Restart Manager error " + error;
      ProcessInfo[] info = new ProcessInfo[needed];
      count = needed;
      error = RmGetList(session, out needed, ref count, info, ref reasons);
      if (error != 0) return "Restart Manager error " + error;
      List<string> holders = new List<string>();
      for (int i = 0; i < count; i++) holders.Add(info[i].AppName + " (pid " + info[i].Process.Pid + ")");
      return string.Join(", ", holders.ToArray());
    } finally {
      RmEndSession(session);
    }
  }
}
'@
`

// Names the locked files under dir and the processes holding them.
function lockReport(dir) {
  if (!existsSync(dir)) return `${dir} no longer exists.`
  const busy = files(dir).map(file => join(dir, file)).filter(locked)
  if (!busy.length) return `No file under ${dir} is locked now.`
  let holders
  try {
    holders = powershell(`${restartManager}
      foreach ($file in @(${busy.slice(0, 12).map(quote).join(', ')})) { $file + ' is held by ' + [SandurLocks]::Holders($file) }`)
  } catch (error) {
    holders = `Restart Manager could not name the holders: ${error.message}`
  }
  return `${busy.length} locked file(s) under ${dir}:\n${holders}`
}

// NSIS exit codes: 1 means cancelled and 2 means the script stopped itself.
function exitText(result) {
  if (result.error) return `could not run: ${result.error.message}`
  if (result.status === null) return `was stopped by ${result.signal}`
  const reasons = {
    1: 'cancelled',
    2: 'stopped by windows.nsi: a game file was in use, the folder belongs to something else or the Apps entry names another folder',
  }
  return `exited with ${result.status}${reasons[result.status] ? ` (${reasons[result.status]})` : ''}`
}

// The game has exited only when no process of it remains and the installer
// could open every file in its folder for writing.
async function waitClosed(dir, what, seconds = 60) {
  await until(what, () => !state().running.length && !files(dir).some(file => locked(join(dir, file))), seconds)
    .catch(error => {
      throw new Error(`${error.message}\nGame processes: ${JSON.stringify(state().running)}\n${lockReport(dir)}`)
    })
}

// Evidence that the installation is this run's, for cleanup.
const builtGames = new Set()
const installedUninstallers = new Set()
let settingUp = false

function build(label, expected) {
  step(`Build ${label}`)
  execSync('npm run package:windows', { cwd: root, stdio: 'inherit' })
  const record = asarBuild(join(folder, 'resources/app.asar'))
  assert.equal(record?.version, expected, `The ${label} build records version ${record?.version}`)
  builtGames.add(sha256(join(folder, exe)))
  console.log(`Built ${record.label}`)
  return record.label
}

function stage(source, target, label) {
  copyFileSync(source, target)
  console.log(`Staged ${basename(target)}, ${label}, SHA-256 ${sha256(target)}`)
  return target
}

// Refuses unless this account is clean. Before the reinstall, the earlier
// uninstall must have left only the player's file and the owner record that
// lets setup reuse that folder.
function guard(when, { leftover = false } = {}) {
  const { entry, link, running } = state()
  const found = []
  const values = entry ? Object.keys(entry) : []
  const ownerRecord = values.length === 1 && values[0] === 'InstallLocation' && samePath(entry.InstallLocation, installDir)
  if (entry && !(leftover && ownerRecord)) found.push(`an Apps entry at ${key} with ${values.join(', ') || 'no values'}`)
  if (leftover && !ownerRecord) found.push(`no owner record at ${key} with only InstallLocation`)
  const contents = existsSync(installDir) ? readdirSync(installDir) : null
  const playerOnly = contents?.length === 1 && contents[0] === basename(playerFile) && readFileSync(playerFile, 'utf8') === playerNotes
  if (contents && !(leftover && playerOnly)) found.push(`${installDir} containing ${contents.join(', ') || 'nothing'}`)
  if (leftover && !playerOnly) found.push(`no ${basename(playerFile)} alone in ${installDir}`)
  if (link !== null) found.push(shortcut)
  if (!leftover && existsSync(profile)) found.push(`a saved profile at ${profile}`)
  if (running.length) found.push(`a running ${exe}, process ${running.map(item => item.pid).join(', ')}`)
  if (found.length) {
    throw new Error(`Stopped ${when}. Found ${found.join(', ')}. ` + (leftover
      ? 'The uninstall should leave only the player file and the owner record.'
      : 'This check installs and removes the game for this account. Run it on a clean machine or account.'))
  }
}

function install(setup, expected) {
  step(`Install ${expected} silently for the current user from ${basename(setup)}`)
  const result = spawnSync(setup, ['/S'], { stdio: 'inherit', timeout: 300_000 })
  if (existsSync(uninstaller)) installedUninstallers.add(sha256(uninstaller))
  if (result.error || result.status !== 0) throw new Error(`${basename(setup)} ${exitText(result)}.\n${lockReport(installDir)}`)
  const { entry, link } = state()
  assert.equal(entry?.DisplayVersion, expected, 'Apps entry version')
  assert.ok(samePath(entry?.InstallLocation, installDir), `Apps entry location ${entry?.InstallLocation}`)
  assert.equal(entry?.UninstallString?.toLowerCase(), `"${uninstaller}"`.toLowerCase())
  assert.ok(samePath(link, game), `Start menu shortcut target ${link}`)
  for (const file of [game, uninstaller, join(installDir, 'resources/app.asar'), join(installDir, 'resources/native/SDL3.dll'),
    join(installDir, 'resources/app.asar.unpacked/node_modules/koffi/build/koffi/win32_x64/koffi.node')]) {
    assert.ok(existsSync(file), `Missing ${file}`)
  }
  const installed = asarBuild(join(installDir, 'resources/app.asar'))
  assert.equal(installed?.version, expected, 'Installed build version')
  console.log(`Installed ${installed.label} in ${installDir}`)
}

// Windows runs uninstall.exe, which copies itself to %TEMP%, starts the copy
// with _?=<folder> and exits at once with 0, so its exit code says nothing.
// Making that copy here runs the same uninstaller and returns its exit code.
let copies = 0
function runUninstaller(work) {
  const copy = join(work, `uninstall-${++copies}.exe`)
  copyFileSync(uninstaller, copy)
  try {
    // NSIS reads everything after _?= as the folder, unquoted, so pass the command line verbatim.
    return spawnSync(copy, ['/S', `_?=${installDir}`], {
      argv0: `"${copy}"`, windowsVerbatimArguments: true, stdio: 'inherit', timeout: 180_000,
    })
  } finally {
    rmSync(copy, { force: true })
  }
}

async function uninstall(work) {
  step('Uninstall silently')
  await waitClosed(installDir, 'the game has released its files')
  const result = runUninstaller(work)
  if (result.error || result.status !== 0) throw new Error(`The uninstaller ${exitText(result)}.\n${lockReport(installDir)}`)
  const { entry, link } = state()
  assert.equal(existsSync(uninstaller), false, 'The uninstaller removed itself')
  assert.equal(existsSync(game), false, 'The uninstaller removed the game')
  assert.equal(entry?.DisplayName, undefined, 'The uninstaller removed the Apps entry')
  assert.equal(link, null, 'Start menu shortcut removed')
  assert.ok(existsSync(join(profile, 'Local Storage')), 'Saved profile survives uninstall')
}

// Why the installation at installDir may not be this run's, or null.
function doubt() {
  if (!settingUp) return 'this run never started setup'
  const { entry } = state()
  if (!samePath(entry?.InstallLocation, installDir)) return `the Apps entry names ${entry?.InstallLocation ?? 'no folder'}`
  if (![version, next].includes(entry?.DisplayVersion)) return `the Apps entry has version ${entry?.DisplayVersion ?? 'none'}`
  if (!existsSync(game) || !builtGames.has(sha256(game))) return `${game} is not an executable this run built`
  if (!existsSync(uninstaller) || !installedUninstallers.has(sha256(uninstaller))) return `${uninstaller} is not one this run installed`
  return null
}

// Diagnostics for a game that reached its menu without native input.
async function diagnose(app, page, pid, host, native, output) {
  const lines = [host
    ? `Modules matching sdl or koffi in the SDL host ${host} of main process ${pid}: ${native.length ? native.join(', ') : 'none'}`
    : `No SDL host (desktop/pad-host.cjs) runs under main process ${pid}`]
  const add = async (label, read) => {
    try {
      lines.push(`${label}: ${JSON.stringify(await read(), null, 1)}`)
    } catch (error) {
      lines.push(`${label} unavailable: ${error.message.split('\n')[0]}`)
    }
  }
  await add('Main process', () => app.evaluate(({ app, BrowserWindow }) => ({
    pid: process.pid, execPath: process.execPath, resourcesPath: process.resourcesPath, appPath: app.getAppPath(),
    required: Object.keys(process.getBuiltinModule('module')._cache ?? {}).filter(path => /koffi|joysticks/i.test(path)),
    windows: BrowserWindow.getAllWindows().map(win => ({
      url: win.webContents.getURL(), isLoading: win.webContents.isLoading(),
      isLoadingMainFrame: win.webContents.isLoadingMainFrame(), isWaitingForResponse: win.webContents.isWaitingForResponse(),
      focused: win.isFocused(), visible: win.isVisible(),
      // desktop/main.cjs adds these in startInput(), which runs once loadURL() resolves.
      focusListeners: win.listenerCount('focus'), blurListeners: win.listenerCount('blur'),
    })),
  })))
  await add('Page', () => page.evaluate(() => {
    const finished = new Set(performance.getEntriesByType('resource').map(entry => entry.name))
    const navigation = performance.getEntriesByType('navigation')[0]
    const referenced = [...document.querySelectorAll('[src], link[href]')]
      .map(node => node.currentSrc || node.src || node.href).filter(url => url && !/^(data|blob):/.test(url))
    return {
      readyState: document.readyState, loadEventEnd: navigation?.loadEventEnd ?? null, fonts: document.fonts?.status ?? null,
      finishedResources: finished.size,
      // Resource timing lists a request only after it finishes.
      pending: [...new Set(referenced)].filter(url => !finished.has(url)),
      incompleteImages: [...document.images].filter(image => !image.complete).map(image => image.currentSrc || image.src),
      media: [...document.querySelectorAll('audio, video')].map(media => ({
        src: media.currentSrc || media.src, networkState: media.networkState, readyState: media.readyState, preload: media.preload,
      })),
    }
  }))
  await add('Game processes', () => powershell(`
    Get-CimInstance Win32_Process -Filter ${quote(`Name = '${exe}'`)} | ForEach-Object {
      $type = if ($_.CommandLine -match '--type=(\\S+)') { $Matches[1] } elseif ($_.CommandLine -match 'pad-host\\.cjs') { 'SDL host' } else { 'main' }
      '{0} (parent {1}) {2} {3}' -f $_.ProcessId, $_.ParentProcessId, $type, $_.ExecutablePath }`).split(/\r?\n/))
  lines.push(`Game output:\n${output.trim() || '(none)'}`)
  return lines.join('\n')
}

const loadedModules = pid => powershell(`(Get-Process -Id ${pid} -ErrorAction Stop).Modules | ForEach-Object { $_.FileName }`)
  .split(/\r?\n/).filter(Boolean)
// Process IDs of the SDL hosts (desktop/pad-host.cjs) that the game process started.
const padHosts = pid => JSON.parse(powershell(`ConvertTo-Json -Compress -InputObject @(
  Get-CimInstance Win32_Process -Filter ${quote(`ParentProcessId = ${pid}`)} |
    Where-Object { $_.CommandLine -match 'pad-host\\.cjs' } | ForEach-Object { $_.ProcessId })`) || '[]')

async function closeGame(app, dir) {
  await app.close().catch(error => console.warn(`Playwright could not close the game: ${error.message}`))
  await waitClosed(dir, 'the game has exited and released its files')
}

// Opens the game the way the Start menu does and waits for the title menu. The
// check passes only if the game's SDL host loads SDL and Koffi from the game's
// own folder, the game process itself does not load SDL, and nothing is fetched
// from the network. Without userData the game uses the real profile.
async function play(executablePath, { expected, userData, visit }) {
  const { _electron } = await import('playwright-core')
  const dir = dirname(executablePath)
  const args = ['--mute-audio', ...(userData ? [`--user-data-dir=${userData}`] : [])]
  const app = await _electron.launch({ executablePath, args, env: { ...process.env, SANDUR_BACKGROUND_TEST: '0' }, timeout: 90_000 })
  // On Windows Playwright starts Electron through cmd.exe, so app.process() is
  // that shell. The game's own output still arrives on its pipes.
  let output = ''
  app.process().stdout?.on('data', chunk => { output += chunk })
  app.process().stderr?.on('data', chunk => { output += chunk })
  app.on('console', message => { output += `[main ${message.type()}] ${message.text()}\n` })
  try {
    const page = await app.firstWindow({ timeout: 90_000 })
    await page.waitForSelector('body[data-screen="home"]', { timeout: 90_000 })
    await page.locator('nav button[data-act]').first().waitFor({ timeout: 30_000 })
    const main = await app.evaluate(({ app }) => ({
      version: app.getVersion(), saves: app.getPath('userData'), pid: process.pid, resources: process.resourcesPath,
    }))
    assert.equal(main.version, expected, 'Game version')
    assert.equal((await page.locator('meta[name="sandur-build"]').getAttribute('content'))?.split('+')[0], expected)
    assert.ok(samePath(main.saves, userData ?? profile), `Profile folder ${main.saves}`)
    assert.ok(samePath(main.resources, join(dir, 'resources')), `The game runs from ${main.resources}, not ${dir}`)
    const external = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name)
      .filter(url => !/^(sandur|data|blob):/.test(url)))
    assert.deepEqual(external, [], 'Network requests')
    // desktop/native-input.cjs starts desktop/pad-host.cjs from the game
    // executable in Node mode, and only that child loads SDL3.dll and Koffi's
    // SDL binding. Ask those processes, not the shell.
    const sdl = join(dir, 'resources/native/SDL3.dll')
    const wanted = [sdl, join(dir, 'resources/app.asar.unpacked/node_modules/koffi/build/koffi/win32_x64/koffi.node')]
    let host
    let native = []
    await until(`the SDL host loads SDL3.dll and Koffi from ${dir}`, () => {
      host = padHosts(main.pid)[0]
      native = host ? loadedModules(host).filter(path => /sdl|koffi/i.test(path)) : []
      return wanted.every(file => native.some(path => samePath(path, file)))
    }, 30).catch(async error => {
      throw new Error(`${error.message}\n${await diagnose(app, page, main.pid, host, native, output)}`)
    })
    // The main process may load Koffi for the accessibility shortcuts, never SDL.
    assert.deepEqual(loadedModules(main.pid).filter(path => samePath(path, sdl)), [], 'SDL3.dll stays out of the game process')
    assert.doesNotMatch(output, /Native joystick input unavailable/)
    mkdirSync(logs, { recursive: true })
    await page.screenshot({ path: join(logs, `${expected}-${Date.now()}.png`) })
    const result = await visit?.(page)
    console.log(`Reached the ${await page.locator('html').getAttribute('lang')} title menu of ${main.version} ` +
      `with SDL3 and Koffi loaded from ${dir} into the SDL host ${host} of process ${main.pid}`)
    return result
  } finally {
    await closeGame(app, dir)
  }
}

const token = randomUUID()
async function seedProfile(page) {
  assert.equal(await page.locator('html').getAttribute('lang'), 'is', 'A new profile opens in Icelandic')
  await page.evaluate(token => {
    localStorage.setItem('sandur.language', 'en')
    localStorage.setItem('sandur.installer-check', token)
  }, token)
  await page.waitForTimeout(1500)
}
async function readProfile(page) {
  assert.equal(await page.locator('html').getAttribute('lang'), 'en', 'The game read the saved language')
  assert.equal(await page.evaluate(() => localStorage.getItem('sandur.installer-check')), token, 'Saved profile marker')
}

if (process.platform !== 'win32') throw new Error('Run the Windows installer check on Windows.')
if (next === version) throw new Error(`Cannot derive the next version from ${version}`)
guard('before building')

// The long form, so the ZIP launch below does not run from an 8.3 path such as C:\Users\RUNNER~1.
const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'sandur-installer-')))
let removed
try {
  const labelN = build(`version ${version}`, version)
  const shipped = files(folder)
  execSync('npm run package:installers', { cwd: root, stdio: 'inherit' })
  // release/ keeps one setup name. Copy N now, before the N+1 build replaces it.
  const setupN = stage(join(release, `${name}-setup.exe`), join(work, `${name}-${version}-setup.exe`), labelN)
  const zipN = stage(join(release, `${name}-win32-x64.zip`), join(work, `${name}-${version}-win32-x64.zip`), labelN)

  let labelNext
  try {
    const raised = original.replace(`"version": "${version}"`, `"version": "${next}"`)
    assert.notEqual(raised, original, 'Could not raise the version in package.json')
    writeFileSync(manifest, raised)
    // The raised package.json marks this test build .dirty.
    labelNext = build(`version ${next} without one previously shipped file`, next)
    removed = files(join(folder, 'resources/references')).filter(file => file.endsWith('.md')).sort()[0]
    assert.ok(removed, 'No reference document to remove')
    removed = join('resources/references', removed)
    rmSync(join(folder, removed))
    execSync('npm run package:installers', { cwd: root, stdio: 'inherit' })
  } finally {
    writeFileSync(manifest, original)
  }
  const setupNext = stage(join(release, `${name}-setup.exe`), join(work, `${name}-${next}-setup.exe`), labelNext)
  assert.ok(shipped.includes(removed) && !files(folder).includes(removed))

  // The builds took minutes. Check again that nothing has appeared since.
  guard('right before setup')
  settingUp = true
  install(setupN, version)
  for (const file of shipped) assert.ok(existsSync(join(installDir, file)), `Installed ${file}`)
  await play(game, { expected: version, visit: seedProfile })
  assert.ok(existsSync(join(profile, 'Local Storage')), `Saved profile in ${profile}`)
  writeFileSync(playerFile, playerNotes)

  install(setupNext, next)
  assert.equal(existsSync(join(installDir, removed)), false, `The update removed ${removed}`)
  assert.equal(readFileSync(playerFile, 'utf8'), playerNotes, 'The update kept a file the game did not install')
  await play(game, { expected: next, visit: readProfile })

  await uninstall(work)
  assert.deepEqual(readdirSync(installDir), [basename(playerFile)], 'Uninstall removed every game file and only the game files')
  assert.deepEqual(Object.keys(state().entry ?? {}), ['InstallLocation'], 'Uninstall kept only the owner record of the folder')

  guard('before the reinstall', { leftover: true })
  install(setupNext, next)
  assert.equal(readFileSync(playerFile, 'utf8'), playerNotes, 'The reinstall kept the player file')
  await play(game, { expected: next, visit: readProfile })
  // The player clears out their notes, so the last uninstall can show that it removes everything else.
  rmSync(playerFile)
  await uninstall(work)
  assert.equal(existsSync(installDir), false, 'Uninstall removed the install folder')
  assert.equal(state().entry, null, 'Uninstall removed the Apps entry')

  step('Run the ZIP from a path with spaces and Icelandic letters')
  // Extract with plain names, then move the game so only the launch sees the unusual path.
  const extracted = join(work, 'zip')
  const unusual = join(work, 'Prófun með bil – Þórsmörk', `${name}-win32-x64`)
  mkdirSync(extracted)
  mkdirSync(join(unusual, '..'))
  execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zipN, '-C', extracted])
  renameSync(join(extracted, `${name}-win32-x64`), unusual)
  await play(join(unusual, exe), { expected: version, userData: join(work, 'zip-profile') })
  console.log(`\nWindows installer check passed: install ${labelN}, update to ${labelNext} without ${removed}, ` +
    'uninstall and reinstall over a player file with the same profile, and the ZIP from a non-ASCII path.')
} finally {
  const tidy = async (what, action) => {
    try {
      await action()
    } catch (error) {
      console.error(`Cleanup could not ${what}: ${error.message}`)
    }
  }
  // Uninstall only with evidence that this run installed these files, and only
  // with the uninstaller this run installed. Never delete the folder outright.
  await tidy('uninstall', async () => {
    if (!state().entry?.DisplayName) return
    const reason = doubt()
    if (reason) {
      console.error(`Cleanup left ${installDir} alone because ${reason}.`)
      return
    }
    step('Cleanup: uninstall what this run installed')
    await waitClosed(installDir, 'the game has closed before the cleanup uninstall')
    const result = runUninstaller(work)
    if (result.error || result.status !== 0) throw new Error(`the uninstaller ${exitText(result)}.\n${lockReport(installDir)}`)
  })
  await tidy('list what remains', () => {
    const { entry, link } = state()
    const left = [
      existsSync(installDir) && `${installDir} with ${readdirSync(installDir).join(', ') || 'nothing in it'}`,
      entry && `${key} with ${Object.keys(entry).join(', ') || 'no values'}`,
      link !== null && shortcut,
    ].filter(Boolean)
    if (left.length) console.log(`Left in place: ${left.join('; ')}. Remove them by hand on a machine that is not disposable.`)
  })
  // Even a failed build or pre-install guard can leave an unrelated save at
  // this path. The disposable runner owns its account and its entire lifetime.
  if (existsSync(profile)) console.log(`Kept the profile at ${profile}. Delete it only if it belongs to this test.`)
  await tidy('remove the scratch folder', () => rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }))
}
