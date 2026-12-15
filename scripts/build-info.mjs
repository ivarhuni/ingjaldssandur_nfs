// Build metadata baked into every web, desktop and portable build.
// package.json `version` is the single source of truth for the version.
//   node scripts/build-info.mjs            prints the metadata as JSON
//   node scripts/build-info.mjs version    prints one field
import { execFileSync } from 'node:child_process'
import { closeSync, openSync, readFileSync, readSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Vite bundles this file into its config, so keep it free of CommonJS imports.
const root = resolve(import.meta.dirname, '..')

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

export function buildInfo() {
  const { name, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  // Git walks into parent repositories for unpacked source archives. Only a
  // checkout rooted here with a readable status can attest to this build.
  const head = git('rev-parse', '--show-prefix') === '' && git('rev-parse', '--verify', 'HEAD')
  const status = head ? git('status', '--porcelain', '--untracked-files=normal') : null
  const commit = head && status !== null ? head : 'unknown'
  const dirty = Boolean(status)
  // SOURCE_DATE_EPOCH pins the date for reproducible rebuilds.
  const epoch = Number(process.env.SOURCE_DATE_EPOCH)
  const built = new Date(Number.isFinite(epoch) && epoch > 0 ? epoch * 1000 : Date.now()).toISOString()
  const label = `${version}+${commit.slice(0, 7)}${dirty ? '.dirty' : ''}`
  const committed = commit === 'unknown' ? null : git('show', '-s', '--format=%cI', commit)
  return { name, version, commit, dirty, committed, built, label }
}

// Writes dist/build.json and a non-visual <meta name="sandur-build"> tag with
// the full commit in data-commit. The portable HTML keeps the tag only, because
// it must stay a single file.
export function buildInfoPlugin({ emit = true } = {}) {
  const info = buildInfo()
  return {
    name: 'sandur-build-info',
    transformIndexHtml: () => [{
      tag: 'meta', attrs: { name: 'sandur-build', content: info.label, 'data-commit': info.commit }, injectTo: 'head',
    }],
    generateBundle() {
      if (emit) this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify(info, null, 2) + '\n' })
    },
  }
}

// Reads one packed file from an Electron ASAR archive, or returns null if the
// archive lacks it or keeps it unpacked. The header is a JSON tree after a
// 16-byte prefix. File offsets count from the end of the header.
export function readAsarFile(archive, path) {
  const fd = openSync(archive, 'r')
  try {
    const head = Buffer.alloc(16)
    readSync(fd, head, 0, 16, 0)
    const json = Buffer.alloc(head.readUInt32LE(12))
    readSync(fd, json, 0, json.length, 16)
    let node = JSON.parse(json.toString('utf8'))
    for (const part of path.split('/')) node = node?.files?.[part]
    if (!node || node.unpacked || node.offset === undefined) return null
    const data = Buffer.alloc(node.size)
    readSync(fd, data, 0, node.size, 8 + head.readUInt32LE(4) + Number(node.offset))
    return data
  } finally {
    closeSync(fd)
  }
}

// The dist/build.json record packed into a desktop build's app.asar, or null.
export function asarBuild(archive) {
  const data = readAsarFile(archive, 'dist/build.json')
  return data ? JSON.parse(data.toString('utf8')) : null
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const info = buildInfo()
  const field = process.argv[2]
  console.log(field ? String(info[field]) : JSON.stringify(info, null, 2))
}
