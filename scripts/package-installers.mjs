// Run after npm run package:desktop. macOS needs Homebrew makensis, sevenzip and uv.
// On Windows, install NSIS 3 and 7-Zip and build the Windows desktop folder first.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import brand from '../desktop/brand.cjs'

const root = resolve(import.meta.dirname, '..')
const release = join(root, 'release')
const install = join(root, 'desktop-install')
const { name, version } = JSON.parse(readFileSync(join(root, 'package.json')))
const windows = process.platform === 'win32'
const [mode, ...extra] = process.argv.slice(2)
if (extra.length || (mode && mode !== '--windows')) throw new Error('Usage: node scripts/package-installers.mjs [--windows]')
const windowsOnly = windows || mode === '--windows'
const scratch = join(root, '.studio/installers')
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const run = (command, ...args) => execFileSync(command, args, { stdio: ['ignore', 'inherit', 'inherit'] })

// Compare every byte and symlink. The frameworks in the Mac bundle use relative links.
function inventory(folder, prefix = '', entries = new Map()) {
  for (const item of readdirSync(join(folder, prefix), { withFileTypes: true })) {
    const path = join(prefix, item.name)
    if (item.isDirectory()) inventory(folder, path, entries)
    else if (item.isSymbolicLink()) entries.set(path, 'link:' + readlinkSync(join(folder, path)))
    else {
      assert(item.isFile(), path)
      entries.set(path, hash(join(folder, path)))
    }
  }
  return entries
}

async function buildMac(work) {
  const folder = join(release, name + '-darwin-arm64')
  const app = name + '.app'
  const image = join(work, name + '-mac.dmg')
  const settings = join(work, 'disk.json')
  const background = join(work, 'guide.png')
  const retina = join(work, 'guide@2x.png')
  const title = 'Ingjaldssandur'
  const notices = ['LICENSE', 'LICENSES.chromium.html', 'version']
  run('sips', '-s', 'format', 'png', join(install, 'drag-to-applications.svg'), '--out', retina)
  run('sips', '-Z', '580', retina, '--out', background)
  writeFileSync(settings, JSON.stringify({
    title, background, icon: join(folder, app, 'Contents/Resources/sandur.icns'),
    'icon-size': 112, 'text-size': 13,
    window: { size: { width: 580, height: 306 } },
    contents: [
      { path: join(folder, app), x: 140, y: 169 },
      { type: 'link', path: '/Applications', x: 440, y: 169 },
      ...notices.map(file => ({ path: join(folder, file), x: 0, y: 0, hidden: true })),
    ],
  }))
  run('uvx', 'dmgbuild==2.0.0', '-s', settings, title, image)
  run('hdiutil', 'verify', '-quiet', image)
  const mount = join(work, 'mounted')
  mkdirSync(mount)
  run('hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', mount, image)
  try {
    assert.equal(readlinkSync(join(mount, 'Applications')), '/Applications')
    for (const file of notices) assert.equal(hash(join(mount, file)), hash(join(folder, file)), file)
    const bundle = join(mount, app)
    const executablePath = join(bundle, 'Contents/MacOS', name)
    run('lipo', executablePath, '-verify_arch', 'arm64')
    run('codesign', '--verify', '--deep', '--strict', bundle)
    const files = inventory(bundle)
    assert.deepEqual(files, inventory(join(folder, app)))
    console.log('Verified mounted Mac app,', files.size, 'files and links, notices and Applications link.')
    if (process.arch === 'arm64') {
      const { _electron } = await import('playwright-core')
      const game = await _electron.launch({
        executablePath, args: ['--user-data-dir=' + join(work, 'profile'), '--mute-audio'],
        env: { ...process.env, SANDUR_BACKGROUND_TEST: '1' }, timeout: 25000,
      })
      try {
        const page = await game.firstWindow({ timeout: 20000 })
        await page.waitForSelector('body[data-screen="home"]', { timeout: 20000 })
        assert.equal(page.url(), 'sandur://game/index.html')
        assert.equal(await page.title(), brand.title)
        assert.equal(await page.locator('html').getAttribute('lang'), 'is')
        console.log('Mounted app reached the Icelandic home screen using a disposable profile.')
      } finally {
        await game.close()
      }
    } else console.log('Skipped Apple Silicon game launch on this architecture.')
  } finally {
    run('hdiutil', 'detach', '-quiet', mount)
  }
  return image
}

function windowsTool(tool, subfolder) {
  if (windows) {
    for (const dir of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
      if (!dir) continue
      const file = join(dir, subfolder, tool + '.exe')
      if (existsSync(file)) return file
    }
  }
  return tool
}

function buildWindows(work) {
  const folder = join(release, name + '-win32-x64')
  const installer = join(work, name + '-setup.exe')
  const files = inventory(folder)
  for (const file of [name + '.exe', 'resources/app.asar', 'resources/native/SDL3.dll',
    'resources/app.asar.unpacked/node_modules/koffi/build/koffi/win32_x64/koffi.node']) {
    assert(files.has(join(file)), 'Missing ' + file + ' in ' + folder)
  }
  // Compile the uninstall list from the same tree. Never recursively remove a user directory.
  // Files and folders are separate macros so the uninstaller can stop on a locked file first.
  // The generated uninstall.exe runs in place during updates and cannot delete itself.
  const remove = ['!macro RemovePayloadFiles']
  const dirs = new Set()
  for (const [path, digest] of files) {
    assert(!digest.startsWith('link:') && !/["$*?\r\n]/.test(path), 'Unexpected Windows payload path ' + path)
    assert.notEqual(path.toLowerCase(), 'uninstall.exe', 'The payload must not contain uninstall.exe')
    remove.push('Delete "$INSTDIR\\' + path.split(sep).join('\\') + '"')
    for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) dirs.add(dir)
  }
  remove.push('!macroend', '!macro RemovePayloadDirs')
  for (const dir of [...dirs].sort().reverse()) remove.push('RMDir "$INSTDIR\\' + dir.split(sep).join('\\') + '"')
  remove.push('!macroend')
  const manifest = join(work, 'remove.nsh')
  writeFileSync(manifest, remove.join('\n') + '\n')
  const option = windows ? '/' : '-'
  // 7-Zip can extract the game but omits the generated uninstaller with NSIS 3.13
  // and Modern UI plug-ins. Keep the compiler's install/uninstall summary as well.
  run(windowsTool('makensis', 'NSIS'), option + 'V3', option + 'WX', option + 'INPUTCHARSET', 'UTF8',
    option + 'DAPPNAME=' + brand.title, option + 'DVERSION=' + version,
    option + 'DPAYLOAD=' + folder, option + 'DREMOVE=' + manifest, option + 'DOUTPUT=' + installer,
    join(install, 'windows.nsi'))
  const sevenZip = windowsTool(windows ? '7z' : '7zz', '7-Zip')
  const unpacked = join(work, 'extracted')
  run(sevenZip, 'x', '-tNsis', '-y', '-bso0', '-o' + unpacked, installer)
  const extracted = inventory(unpacked)
  for (const [path, digest] of files) assert.equal(extracted.get(path), digest, path)
  const exe = readFileSync(join(unpacked, name + '.exe'))
  const pe = exe.readUInt32LE(0x3c)
  assert.equal(exe.readUInt32LE(pe), 0x4550, 'Invalid Windows executable')
  assert.equal(exe.readUInt16LE(pe + 4), 0x8664, 'Expected x64 game executable')
  const asInvoker = '<requestedExecutionLevel level="asInvoker"'
  assert(readFileSync(installer).includes(asInvoker), 'Unexpected installer privilege manifest')
  assert(exe.includes(asInvoker), 'Unexpected game privilege manifest')
  console.log('Verified Windows x64, asInvoker manifests and', files.size, 'matching files in NSIS. No Windows installation performed.')
  return installer
}

if (!windowsOnly && process.platform !== 'darwin') throw new Error('Build the Mac disk image on macOS.')
mkdirSync(scratch, { recursive: true })
const work = mkdtempSync(join(scratch, 'build-'))
try {
  const outputs = [buildWindows(work)]
  if (!windowsOnly) outputs.push(await buildMac(work))
  for (const output of outputs) {
    const target = join(release, basename(output))
    renameSync(output, target)
    console.log(target + ' (SHA-256 ' + hash(target) + ')')
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
