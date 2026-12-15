import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import brand from '../desktop/brand.cjs'

const root = resolve(import.meta.dirname, '..')
const modules = join(root, 'node_modules')
const cache = join(modules, '.cache', 'sandur')
const out = join(root, 'release')
const pkg = JSON.parse(readFileSync(join(root, 'package.json')))
const electronVersion = JSON.parse(readFileSync(join(modules, 'electron', 'package.json'))).version
const { title } = brand
const version = '3.4.22'
const targets = {
  darwin: {
    arch: 'arm64', file: 'libSDL3.dylib', archive: `SDL3-${version}.dmg`,
    archiveHash: '9f5e89a9280b25ed82fc74f647d56fc75e5aac10da3e79851db43c9725365231',
    binaryHash: 'e044f364e4ad7b607fdbf8c020fbdc086ad5208e195f34b9c0c5cf6cc2795385',
  },
  win32: {
    arch: 'x64', file: 'SDL3.dll', archive: `SDL3-${version}-win32-x64.zip`,
    archiveHash: '274a51d063f1e66dc4a529af80e52e5f9de382be3f045b84f0560d76b277f417',
    binaryHash: '6cffcf8abea2d0368ac7685e1e9bdf02a4f8d02bc33f623801f5898de70c9aa1',
  },
}
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const run = (program, ...args) => execFileSync(program, args, { stdio: ['ignore', 'ignore', 'inherit'] })
// Use the OS libarchive tool. Git's GNU tar on Windows cannot read ZIP files.
const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar'

// Downloads happen at build time only. Never fetch executable code on game launch.
async function prepare(platform, work, optional = false) {
  const target = targets[platform]
  if (!target) throw new Error('Desktop targets are macOS and Windows.')
  const dir = join(cache, platform)
  const binary = join(dir, target.file)
  const license = join(dir, 'sdl-license.txt')
  if (existsSync(binary)) {
    if (hash(binary) !== target.binaryHash) {
      // Never let a development launch load a stale binary if the fetch fails.
      renameSync(binary, join(work, 'stale-' + target.file))
    } else if (optional || existsSync(license)) return dir
  }

  console.log(`Preparing SDL ${version} for ${platform}`)
  const source = `https://github.com/libsdl-org/SDL/releases/download/release-${version}/${target.archive}`
  const response = await fetch(source, { signal: AbortSignal.timeout(optional ? 12_000 : 120_000) })
  if (!response.ok) throw new Error(`${source} returned HTTP ${response.status}`)
  const archive = join(work, target.archive)
  writeFileSync(archive, new Uint8Array(await response.arrayBuffer()))
  if (hash(archive) !== target.archiveHash) throw new Error(`Bad checksum for ${target.archive}`)

  mkdirSync(dir, { recursive: true })
  const extracted = join(work, platform)
  const candidate = join(work, target.file)
  mkdirSync(extracted)
  if (platform === 'darwin') {
    run('hdiutil', 'attach', '-quiet', '-nobrowse', '-readonly', '-mountpoint', extracted, archive)
    try {
      copyFileSync(join(extracted, 'SDL3.xcframework/macos-arm64_x86_64/SDL3.framework/SDL3'), candidate)
      copyFileSync(join(extracted, 'LICENSE.txt'), license)
    } finally {
      run('hdiutil', 'detach', '-quiet', extracted)
    }
  } else {
    run(tar, '-xf', archive, '-C', extracted, target.file, 'LICENSE.txt')
    copyFileSync(join(extracted, target.file), candidate)
    copyFileSync(join(extracted, 'LICENSE.txt'), license)
  }
  if (hash(candidate) !== target.binaryHash) throw new Error(`Bad checksum for ${target.file}`)
  renameSync(candidate, binary)
  return dir
}

function buildMacIcon(work) {
  const png = join(work, 'icon.png')
  const icons = join(work, 'sandur.iconset')
  mkdirSync(icons)
  run('sips', '-s', 'format', 'png', join(root, 'desktop/icon.svg'), '--out', png)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const filename = `icon_${size}x${size}${scale === 1 ? '' : '@2x'}.png`
      run('sips', '-Z', String(size * scale), png, '--out', join(icons, filename))
    }
  }
  run('iconutil', '-c', 'icns', icons, '-o', join(work, 'sandur.icns'))
}

async function build(platform, work) {
  const { arch, file } = targets[platform]
  const source = await prepare(platform, work)
  const { packager } = await import('@electron/packager')
  const staging = join(work, `stage-${platform}`)
  const dir = join(staging, 'app')
  const native = join(staging, 'native')
  const references = join(staging, 'references')
  cpSync(join(root, 'docs'), references, { recursive: true, filter: p => basename(p) !== 'images' })
  const koffi = join(dir, 'node_modules/koffi')
  const addon = `build/koffi/${platform}_${arch}/koffi.node`
  mkdirSync(native, { recursive: true })
  mkdirSync(join(koffi, 'build/koffi', `${platform}_${arch}`), { recursive: true })
  for (const name of [file, 'sdl-license.txt']) copyFileSync(join(source, name), join(native, name))
  for (const name of ['index.js', 'package.json', 'LICENSE.txt', addon]) {
    copyFileSync(join(modules, 'koffi', name), join(koffi, name))
  }
  for (const name of Object.keys(pkg.dependencies)) {
    copyFileSync(join(modules, name, 'LICENSE'), join(native, `${basename(name)}-license.txt`))
  }
  cpSync(join(root, 'dist'), join(dir, 'dist'), { recursive: true })
  cpSync(join(root, 'desktop'), join(dir, 'desktop'), { recursive: true, filter: p => !p.endsWith('.svg') })
  const { name, version, main, description } = pkg
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, main, description, productName: title }))
  const [folder] = await packager({
    dir, out, name, arch, platform, electronVersion, appVersion: version,
    appBundleId: 'is.ingjaldssandur.need-for-sandur', appCategoryType: 'public.app-category.racing-games',
    win32metadata: { CompanyName: title, ProductName: title, FileDescription: title },
    icon: platform === 'win32' ? join(root, 'desktop-install/icon.ico') : undefined,
    extraResource: [native,references],
    overwrite: true, prune: false, asar: { unpack: '**/*.node' },
  })
  if (platform === 'darwin') {
    const app = join(folder, `${name}.app`)
    const plist = join(app, 'Contents/Info.plist')
    // CFBundleName must continue matching the helper executable prefixes.
    run('plutil', '-replace', 'CFBundleDisplayName', '-string', title, plist)
    run('plutil', '-replace', 'NSLocalNetworkUsageDescription', '-string', `Host or join a local game of ${title} on this network.`, plist)
    run('plutil', '-replace', 'CFBundleIconFile', '-string', 'sandur.icns', plist)
    copyFileSync(join(work, 'sandur.icns'), join(app, 'Contents/Resources/sandur.icns'))
    run('codesign', '--force', '--deep', '--timestamp=none', '--sign', '-', app)
    run('codesign', '--verify', '--deep', '--strict', app)
  }
  const zip = folder + '.zip'
  const temporary = join(work, basename(zip))
  if (platform === 'darwin') {
    run('ditto', '-c', '-k', '--norsrc', '--keepParent', folder, temporary)
    run('unzip', '-tq', temporary)
  } else {
    run(tar, '-cf', temporary, '--format=zip', '-C', out, basename(folder))
    // Read and CRC-check every member without writing a second copy to disk.
    run(tar, '-xOf', temporary)
  }
  renameSync(temporary, zip)
  console.log(`${zip} (SHA-256 ${hash(zip)})`)
}

mkdirSync(cache, { recursive: true })
const work = mkdtempSync(join(cache, 'build-'))
try {
  const [mode, ...extra] = process.argv.slice(2)
  if (extra.length || ![undefined, '--windows', '--prepare', '--prepare-optional'].includes(mode)) {
    throw new Error('Usage: node scripts/package-desktop.mjs [--windows | --prepare | --prepare-optional]')
  }
  if (mode === '--prepare' || mode === '--prepare-optional') {
    const optional = mode === '--prepare-optional'
    try {
      await prepare(process.platform, work, optional)
    } catch (error) {
      const target = targets[process.platform]
      // If the cache was unreadable, stop before Electron could load an unchecked library.
      if (!optional || (target && existsSync(join(cache, process.platform, target.file)))) throw error
      console.warn(`Native joystick setup failed (${error.message}). Continuing with keyboard and browser gamepads.`)
    }
  } else {
    if (!targets[process.platform]) throw new Error('Run desktop packaging on macOS or Windows.')
    if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Run npm run build before packaging.')
    if (process.platform === 'darwin' && mode !== '--windows') {
      buildMacIcon(work)
      await build('darwin', work)
    }
    await build('win32', work)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
