import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'

const repository = resolve(import.meta.dirname, '..')

// Run the real CLI in a throwaway checkout. Stop before extraction by serving
// a broken archive. No network, installed SDL library or release is touched.
function fixture(t: TestContext) {
  const root = resolve(import.meta.dirname, '..')
  const scratch = join(root, '.studio')
  mkdirSync(scratch, { recursive: true })
  const cwd = mkdtempSync(join(scratch, 'desktop-package-'))
  t.after(() => rmSync(cwd, { force: true, recursive: true }))
  for (const name of ['scripts', 'desktop', 'dist', 'node_modules/electron']) {
    mkdirSync(join(cwd, name), { recursive: true })
  }
  for (const name of ['scripts/package-desktop.mjs', 'desktop/brand.cjs', 'package.json', 'node_modules/electron/package.json']) {
    copyFileSync(join(root, name), join(cwd, name))
  }
  writeFileSync(join(cwd, 'dist/index.html'), '')
  function run(platform: string, ...flags: string[]) {
    const mock = `
      Object.defineProperty(process, 'platform', { value: '${platform}' })
      globalThis.fetch = async () => new Response('broken archive')
    `
    return spawnSync(process.execPath, [
      '--import', 'data:text/javascript,' + encodeURIComponent(mock), 'scripts/package-desktop.mjs', ...flags,
    ], { cwd, env: { SystemRoot: cwd, ...process.env }, encoding: 'utf8' })
  }
  return { cwd, run }
}

test('only development launch tolerates a failed SDL download and it removes stale libraries', t => {
  const { cwd, run } = fixture(t)
  for (const [platform, file] of [['win32', 'SDL3.dll'], ['darwin', 'libSDL3.dylib']]) {
    const dir = join(cwd, 'node_modules/.cache/sandur', platform)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, file), 'wrong version')
    writeFileSync(join(dir, 'sdl-license.txt'), '')
    const launch = run(platform, '--prepare-optional')
    assert.equal(launch.status, 0, launch.stderr)
    assert.match(launch.stderr, /Bad checksum.*Continuing with keyboard and browser gamepads/)
    assert.equal(existsSync(join(dir, file)), false)
    const strict = run(platform, '--prepare')
    assert.equal(strict.status, 1)
    assert.match(strict.stderr, /Bad checksum/)
  }
})

test('Windows packaging and the Mac --windows option request only the x64 ZIP and require a valid checksum', t => {
  const { cwd, run } = fixture(t)
  for (const result of [run('win32'), run('darwin', '--windows')]) {
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Bad checksum for SDL3-.*-win32-x64\.zip/)
    assert.doesNotMatch(result.stdout, /darwin/)
  }
  assert.equal(existsSync(join(cwd, 'release')), false)
})

// Run the real installer CLI in a throwaway checkout on a small fake Windows game.
// A preloaded mock records the uninstall list and stops before 7-Zip. Optionally it
// first compiles the real NSIS script. Nothing is installed or extracted.
function installerFixture(t: TestContext) {
  mkdirSync(join(repository, '.studio'), { recursive: true })
  const cwd = mkdtempSync(join(repository, '.studio', 'installer-package-'))
  t.after(() => rmSync(cwd, { force: true, recursive: true }))
  for (const file of ['scripts/package-installers.mjs', 'desktop/brand.cjs', 'package.json',
    'desktop-install/windows.nsi', 'desktop-install/icon.ico']) {
    mkdirSync(join(cwd, dirname(file)), { recursive: true })
    copyFileSync(join(repository, file), join(cwd, file))
  }
  const { name } = JSON.parse(readFileSync(join(repository, 'package.json'), 'utf8'))
  const payload = [name + '.exe', 'resources/app.asar', 'resources/native/SDL3.dll',
    'resources/app.asar.unpacked/node_modules/koffi/build/koffi/win32_x64/koffi.node',
    'resources/references/images/note.jpg', 'resources-extra/notice.txt']
  for (const file of payload) {
    const path = join(cwd, 'release', name + '-win32-x64', file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, file)
  }
  const mock = `
    import cp from 'node:child_process'
    import { readFileSync, writeFileSync } from 'node:fs'
    import { syncBuiltinESMExports } from 'node:module'
    import { basename } from 'node:path'
    const real = cp.execFileSync
    cp.execFileSync = (command, args, options) => {
      if (/^makensis(\\.exe)?$/i.test(basename(command))) {
        const remove = args.find(arg => arg.slice(1).startsWith('DREMOVE=')).slice(9)
        writeFileSync('makensis.json', JSON.stringify({ remove: readFileSync(remove, 'utf8') }))
        if (process.env.SANDUR_TEST_MAKENSIS) return real(command, args, options)
      }
      throw new Error('Stopped before ' + basename(command))
    }
    syncBuiltinESMExports()
  `
  function build(compile: boolean) {
    const result = spawnSync(process.execPath, [
      '--import', 'data:text/javascript,' + encodeURIComponent(mock), 'scripts/package-installers.mjs', '--windows',
    ], { cwd, env: { ...process.env, SANDUR_TEST_MAKENSIS: compile ? '1' : '' }, encoding: 'utf8' })
    const recorded = join(cwd, 'makensis.json')
    const manifest: string = existsSync(recorded) ? JSON.parse(readFileSync(recorded, 'utf8')).remove : ''
    return { result, manifest }
  }
  return { payload, build }
}

test('the Windows uninstall list deletes only payload files, then payload folders deepest first', t => {
  const { payload, build } = installerFixture(t)
  const { result, manifest } = build(false)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Stopped before makensis/)
  const macro = (name: string) => {
    const body = manifest.match(new RegExp('^!macro ' + name + '\\n([\\s\\S]*?)^!macroend$', 'm'))
    assert(body, name)
    return body[1].trim().split('\n')
  }
  const windows = (path: string) => '$INSTDIR\\' + path.split('/').join('\\')
  assert.deepEqual(macro('RemovePayloadFiles').sort(), payload.map(file => 'Delete "' + windows(file) + '"').sort())
  const folders = new Set(payload.flatMap(file => file.split('/').slice(0, -1)
    .map((_, index, parts) => parts.slice(0, index + 1).join('/'))))
  const dirs = macro('RemovePayloadDirs').map(line => line.replace(/^RMDir "(.*)"$/, '$1'))
  assert.deepEqual([...dirs].sort(), [...folders].map(windows).sort())
  dirs.forEach((dir, index) => assert(!dirs.slice(index + 1).some(later => later.startsWith(dir + '\\')), dir))
  assert.doesNotMatch(manifest, /\/r\b|[*?]/)
})

test('the Windows installer script compiles with warnings as errors', t => {
  if (spawnSync('makensis', ['-VERSION']).error) {
    t.skip('makensis is not installed')
    return
  }
  const { build } = installerFixture(t)
  const { result } = build(true)
  assert.match(result.stderr, /Stopped before 7z/, result.stdout + result.stderr)
})

test('updates run only the owned previous uninstaller in place, fail closed and never remove recursively', () => {
  const script = readFileSync(join(repository, 'desktop-install/windows.nsi'), 'utf8')
  const section = (name: string) => {
    const start = script.indexOf('Section "' + name + '"')
    assert(start >= 0, name)
    return script.slice(start, script.indexOf('SectionEnd', start)).replace(/\s+/g, ' ')
  }
  const install = section('Install')
  const update = install.indexOf([
    '${If} $R0 == "$INSTDIR"', '${AndIf} ${FileExists} "$INSTDIR\\uninstall.exe"', 'ClearErrors',
    'ExecWait \'"$INSTDIR\\uninstall.exe" /S _?=$INSTDIR\' $1',
    '${If} ${Errors}', '${OrIf} $1 != "0"', '${OrIf} ${FileExists} "$INSTDIR\\${GAME}"', 'Goto failed',
  ].join(' '))
  assert(update > install.indexOf('!insertmacro CheckClosed'), 'Previous uninstaller runs after the game is closed')
  assert(update < install.indexOf('File /r'), 'Previous uninstaller runs before new files are copied')
  const uninstall = section('Uninstall')
  const order = ['!insertmacro CheckClosed', 'ClearErrors !insertmacro RemovePayloadFiles',
    '${If} ${Errors} MessageBox MB_ICONSTOP|MB_OK "$(InUse)" /SD IDOK SetErrorLevel 2 Abort ${EndIf}',
    '!insertmacro RemovePayloadDirs', 'RMDir "$INSTDIR"', 'DeleteRegKey HKCU "${KEY}"',
    '${If} ${FileExists} "$INSTDIR\\*.*" WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR" ${EndIf}',
  ].map(step => uninstall.indexOf(step))
  assert(order.every((at, index) => at >= 0 && (index === 0 || at > order[index - 1])), String(order))
  assert.doesNotMatch(script, /RMDir\s+\/r|Delete\s+(\/REBOOTOK\s+)?"[^"]*[*?]|ReadRegStr[^\n]*UninstallString/i)
})
