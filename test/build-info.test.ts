import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const brand = require('../desktop/brand.cjs')
const script = '../scripts/build-info.mjs'
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'))

test('builds carry the package.json version, commit and dirty flag in build.json and a meta tag with the full commit', async () => {
  const { buildInfo, buildInfoPlugin } = await import(script)
  const info = buildInfo()
  assert.equal(info.version, version)
  assert.match(info.commit, /^([0-9a-f]{40}|unknown)$/)
  assert.equal(typeof info.dirty, 'boolean')
  assert.equal(info.label, `${version}+${info.commit.slice(0, 7)}${info.dirty ? '.dirty' : ''}`)
  assert.ok(!Number.isNaN(Date.parse(info.built)))

  const emitted: { fileName: string, source: string }[] = []
  const plugin = buildInfoPlugin()
  assert.deepEqual(plugin.transformIndexHtml(), [{
    tag: 'meta', attrs: { name: 'sandur-build', content: info.label, 'data-commit': info.commit }, injectTo: 'head',
  }])
  plugin.generateBundle.call({ emitFile: (file: { fileName: string, source: string }) => emitted.push(file) })
  assert.equal(emitted[0].fileName, 'build.json')
  assert.equal(JSON.parse(emitted[0].source).version, version)
  buildInfoPlugin({ emit: false }).generateBundle.call({ emitFile: () => assert.fail('single-file build emitted build.json') })
})

test('an unpacked source tree cannot claim an enclosing checkout or an ambient CI commit', t => {
  const scratch = join(import.meta.dirname, '../.studio')
  mkdirSync(scratch, { recursive: true })
  const dir = mkdtempSync(join(scratch, 'build-info-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'scripts'))
  copyFileSync(join(import.meta.dirname, script), join(dir, 'scripts/build-info.mjs'))
  copyFileSync(join(import.meta.dirname, '../package.json'), join(dir, 'package.json'))
  for (const ceiling of [undefined, dir]) {
    const output = execFileSync(process.execPath, ['scripts/build-info.mjs'], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: ceiling, GITHUB_SHA: 'a'.repeat(40) },
    })
    const info = JSON.parse(output)
    assert.equal(info.commit, 'unknown')
    assert.equal(info.committed, null)
  }
})

test('the About panel adds the build commit when build.json is present', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-about-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const app = { getVersion: () => '1.2.3', getAppPath: () => dir }
  assert.deepEqual(brand.aboutOptions(app), { applicationName: brand.title, applicationVersion: '1.2.3' })
  mkdirSync(join(dir, 'dist'))
  writeFileSync(join(dir, 'dist/build.json'), JSON.stringify({ version: '1.2.3', label: '1.2.3+abcdef0.dirty' }))
  assert.equal(brand.aboutOptions(app).version, 'abcdef0.dirty')
})
