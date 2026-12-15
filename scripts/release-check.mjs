// Checks the builds in release/ against this clean checkout and stages
// independent, versioned copies with SHA256SUMS in release/v<version>/ for upload.
//   npm run release:check                       every build present
//   npm run release:check -- --require=win32-zip,win32-setup
// Keys: win32-zip, win32-setup, darwin-zip, darwin-dmg, html. With --require,
// exactly those are checked and staged, and each must exist.
//
// Every file must carry the build record of the checked-out commit, built with
// no uncommitted changes. The record is read from inside each file, never from
// a sibling: app.asar inside a ZIP, setup or disk image, and the meta tag in
// the HTML. So an older build of the same version cannot pass by sitting next
// to a fresh one. Reading a ZIP needs the system tar (bsdtar) or unzip, a setup
// needs 7-Zip and a disk image needs macOS.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { asarBuild, buildInfo } from './build-info.mjs'

const root = resolve(import.meta.dirname, '..')
const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')

function scratch(work) {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-release-'))
  try {
    return work(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function packed(asar) {
  if (!existsSync(asar)) throw new Error(`it lacks ${basename(asar)}`)
  return asarBuild(asar)
}

// Git's GNU tar on Windows and GNU tar on Linux cannot read ZIP files.
function fromZip(zip, member) {
  return scratch(dir => {
    if (process.platform === 'win32') {
      execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', dir, member], { stdio: 'pipe' })
    } else if (process.platform === 'darwin') {
      execFileSync('/usr/bin/tar', ['-xf', zip, '-C', dir, member], { stdio: 'pipe' })
    } else {
      execFileSync('unzip', ['-q', zip, member, '-d', dir], { stdio: 'pipe' })
    }
    return packed(join(dir, member))
  })
}

function sevenZip() {
  if (process.platform !== 'win32') return '7zz'
  for (const dir of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
    const file = dir && join(dir, '7-Zip', '7z.exe')
    if (file && existsSync(file)) return file
  }
  return '7z'
}

// 7-Zip extracts the payload of an NSIS setup with the installed folder layout.
function fromSetup(setup, member) {
  return scratch(dir => {
    execFileSync(sevenZip(), ['x', '-tNsis', '-y', '-bso0', '-bsp0', '-o' + dir, setup, member.split('/').join(sep)], { stdio: 'pipe' })
    return packed(join(dir, member))
  })
}

function fromDiskImage(image, member) {
  if (process.platform !== 'darwin') throw new Error('reading a disk image needs macOS')
  const mount = mkdtempSync(join(tmpdir(), 'sandur-release-'))
  execFileSync('hdiutil', ['attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', mount, image])
  try {
    return packed(join(mount, member))
  } finally {
    execFileSync('hdiutil', ['detach', '-quiet', mount])
    rmdirSync(mount)
  }
}

// scripts/build-info.mjs writes the label and full commit into this tag.
function fromHtml(file) {
  const tag = readFileSync(file, 'utf8').match(/<meta name="sandur-build"[^>]*>/)?.[0]
  const attribute = name => tag?.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]
  return tag ? { label: attribute('content'), commit: attribute('data-commit') } : null
}

export function releaseBuilds(name, version) {
  const app = `${name}.app/Contents/Resources/app.asar`
  // Local names stay stable for the existing scripts and links. Uploads carry the version.
  return {
    'win32-zip': {
      file: `${name}-win32-x64.zip`, as: `${name}-${version}-win32-x64.zip`,
      read: file => fromZip(file, `${name}-win32-x64/resources/app.asar`),
    },
    'win32-setup': {
      file: `${name}-setup.exe`, as: `${name}-${version}-win32-x64-setup.exe`,
      read: file => fromSetup(file, 'resources/app.asar'),
    },
    'darwin-zip': {
      file: `${name}-darwin-arm64.zip`, as: `${name}-${version}-darwin-arm64.zip`,
      read: file => fromZip(file, `${name}-darwin-arm64/${app}`),
    },
    'darwin-dmg': {
      file: `${name}-mac.dmg`, as: `${name}-${version}-darwin-arm64.dmg`,
      read: file => fromDiskImage(file, app),
    },
    html: { file: `${name}.html`, as: `${name}-${version}.html`, read: fromHtml },
  }
}

// expected is buildInfo() for the checkout being released.
export function checkRelease({ release, expected, required = null, log = console.log }) {
  if (expected.commit === 'unknown') throw new Error('release:check needs a Git checkout to know which commit the builds must come from.')
  if (expected.dirty) {
    throw new Error('release:check needs a clean checkout. Commit or stash the changes, rebuild, then check again.')
  }
  const builds = releaseBuilds(expected.name, expected.version)
  for (const key of required ?? []) if (!builds[key]) throw new Error(`Unknown build ${key}. Use ${Object.keys(builds).join(', ')}.`)
  const keys = required ?? Object.keys(builds).filter(key => existsSync(join(release, builds[key].file)))
  if (!keys.length) throw new Error('Nothing to check in release/. Package the game first.')

  // Check everything before staging anything.
  const checked = keys.map(key => {
    const build = builds[key]
    const file = join(release, build.file)
    if (!existsSync(file)) throw new Error(`Missing ${file} (${key})`)
    const digest = sha256(file)
    let found
    try {
      found = build.read(file)
    } catch (error) {
      throw new Error(`Cannot read the build record in ${build.file} (${key}): ${error.message}`)
    }
    if (!found?.label) throw new Error(`${build.file} has no build record. Rebuild it (${key}).`)
    if (found.label !== expected.label || found.commit !== expected.commit) {
      throw new Error(`${build.file} is ${found.label} from ${found.commit ?? 'an unrecorded commit'}, ` +
        `not this clean checkout, ${expected.label} from ${expected.commit}. Rebuild it (${key}).`)
    }
    return { ...build, key, path: file, digest }
  })

  const stage = join(release, 'v' + expected.version)
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  const sums = []
  for (const build of checked) {
    const target = join(stage, build.as)
    // Always an independent copy, never a hard link, so rebuilding a file in
    // release/ cannot change a staged one. Copy-on-write file systems clone it.
    copyFileSync(build.path, target, constants.COPYFILE_FICLONE)
    if (sha256(target) !== build.digest) throw new Error(`${build.file} changed while it was being checked. Run release:check again.`)
    sums.push(`${build.digest}  ${build.as}`)
    log(`${build.as}  ${expected.label}  ${(statSync(target).size / 1048576).toFixed(1)} MiB`)
  }
  sums.sort((a, b) => a.slice(66).localeCompare(b.slice(66)))
  writeFileSync(join(stage, 'SHA256SUMS'), sums.join('\n') + '\n')
  return { stage, sums }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const option = process.argv.find(arg => arg.startsWith('--require='))
  const required = option ? option.slice('--require='.length).split(',').filter(Boolean) : null
  const { stage, sums } = checkRelease({ release: join(root, 'release'), expected: buildInfo(), required })
  console.log(`\n${join(stage, 'SHA256SUMS')}\n${sums.join('\n')}`)
}
