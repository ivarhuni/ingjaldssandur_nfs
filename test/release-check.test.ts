import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const script = '../scripts/release-check.mjs'
const info = '../scripts/build-info.mjs'
const commit = 'a'.repeat(40)
const expected = { name: 'need-for-sandur', version: '1.2.3', commit, dirty: false, label: `1.2.3+${'a'.repeat(7)}` }
const html = (label: string, sha?: string) =>
  `<html><head><meta name="sandur-build" content="${label}"${sha ? ` data-commit="${sha}"` : ''}></head></html>`
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
const quiet = () => {}

function releaseDir(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-release-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

// Minimal Electron ASAR: a 16-byte pickle prefix, the JSON header, then file data.
function asar(files: Record<string, string>) {
  const tree: { files: Record<string, unknown> } = { files: {} }
  const data: Buffer[] = []
  let offset = 0
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split('/')
    let node = tree
    for (const part of parts.slice(0, -1)) node = (node.files[part] ??= { files: {} }) as typeof tree
    const body = Buffer.from(text)
    node.files[parts.at(-1)!] = { size: body.length, offset: String(offset) }
    data.push(body)
    offset += body.length
  }
  const json = Buffer.from(JSON.stringify(tree))
  const padded = Math.ceil(json.length / 4) * 4
  const head = Buffer.alloc(16 + padded)
  head.writeUInt32LE(4, 0)
  head.writeUInt32LE(8 + padded, 4)
  head.writeUInt32LE(4 + padded, 8)
  head.writeUInt32LE(json.length, 12)
  json.copy(head, 16)
  return Buffer.concat([head, ...data])
}

test('build-info reads a packed file from an ASAR archive', async t => {
  const { asarBuild, readAsarFile } = await import(info)
  const dir = releaseDir(t)
  const file = join(dir, 'app.asar')
  writeFileSync(file, asar({ 'dist/index.html': '<html>', 'dist/build.json': JSON.stringify(expected) }))
  assert.equal(readAsarFile(file, 'dist/index.html')?.toString(), '<html>')
  assert.equal(readAsarFile(file, 'dist/missing.json'), null)
  assert.deepEqual(asarBuild(file), expected)
})

test('release:check stages independent copies that a rebuild in place cannot change', async t => {
  const { checkRelease } = await import(script)
  const release = releaseDir(t)
  const source = join(release, 'need-for-sandur.html')
  writeFileSync(source, html(expected.label, commit))
  const { stage, sums } = checkRelease({ release, expected, required: ['html'], log: quiet })
  const staged = join(stage, 'need-for-sandur-1.2.3.html')
  assert.deepEqual(sums, [`${sha256(staged)}  need-for-sandur-1.2.3.html`])
  assert.equal(readFileSync(join(stage, 'SHA256SUMS'), 'utf8'), sums.join('\n') + '\n')

  // package:portable rewrites release/need-for-sandur.html in place.
  writeFileSync(source, html(expected.label, commit) + '<!-- rebuilt -->')
  assert.equal(`${sha256(staged)}  need-for-sandur-1.2.3.html`, sums[0], 'The staged copy kept its checksum')
})

test('release:check refuses builds that are not from this exact clean commit', async t => {
  const { checkRelease } = await import(script)
  const release = releaseDir(t)
  const file = join(release, 'need-for-sandur.html')
  const check = (overrides = {}) => checkRelease({ release, expected: { ...expected, ...overrides }, required: ['html'], log: quiet })

  writeFileSync(file, html(`1.2.3+${'b'.repeat(7)}`, 'b'.repeat(40)))
  assert.throws(check, /is 1\.2\.3\+bbbbbbb from b{40}, not this clean checkout/, 'An older build of the same version')
  writeFileSync(file, html(expected.label))
  assert.throws(check, /from an unrecorded commit/, 'A build without the full commit')
  writeFileSync(file, html(`${expected.label}.dirty`, commit))
  assert.throws(check, /not this clean checkout/, 'A build with uncommitted changes')
  writeFileSync(file, '<html></html>')
  assert.throws(check, /has no build record/)
  writeFileSync(file, html(expected.label, commit))
  assert.throws(() => check({ dirty: true }), /needs a clean checkout/)
  assert.throws(() => checkRelease({ release, expected, required: ['html', 'win32-zip'], log: quiet }), /Missing .*need-for-sandur-win32-x64\.zip/)
  assert.throws(() => checkRelease({ release, expected, required: ['exe'], log: quiet }), /Unknown build exe/)
})

test('release:check reads the build record from inside a ZIP, not from the app folder beside it',
  { skip: process.platform === 'linux' && 'Creating the test ZIP uses bsdtar' }, async t => {
    const { checkRelease } = await import(script)
    const release = releaseDir(t)
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar'
    const pack = (build: object) => {
      const content = join(release, 'content')
      rmSync(content, { recursive: true, force: true })
      mkdirSync(join(content, 'need-for-sandur-win32-x64/resources'), { recursive: true })
      writeFileSync(join(content, 'need-for-sandur-win32-x64/resources/app.asar'), asar({ 'dist/build.json': JSON.stringify(build) }))
      rmSync(join(release, 'need-for-sandur-win32-x64.zip'), { force: true })
      execFileSync(tar, ['-cf', join(release, 'need-for-sandur-win32-x64.zip'), '--format=zip', '-C', content, 'need-for-sandur-win32-x64'])
    }
    const check = () => checkRelease({ release, expected, required: ['win32-zip'], log: quiet })
    pack(expected)
    assert.match(check().sums[0], /need-for-sandur-1\.2\.3-win32-x64\.zip$/)
    pack({ ...expected, label: `1.2.3+${'c'.repeat(7)}`, commit: 'c'.repeat(40) })
    assert.throws(check, /need-for-sandur-win32-x64\.zip is 1\.2\.3\+ccccccc/)
  })
