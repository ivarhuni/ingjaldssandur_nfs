import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { chromiumSwitches } = require('../desktop/switches.cjs')
const { sandurScheme } = require('../desktop/scheme.cjs')

test('Windows keeps software HUD raster by default and an env variable or flag restores GPU raster', () => {
  assert.deepEqual(chromiumSwitches('win32', {}, ['need-for-sandur.exe']),
    ['disable-gpu-rasterization', 'force_high_performance_gpu'])
  for (const [env, argv] of [
    [{ SANDUR_GPU_RASTER: '1' }, []],
    [{}, ['need-for-sandur.exe', '--sandur-gpu-raster']],
  ] as const) assert.deepEqual(chromiumSwitches('win32', env, argv), ['force_high_performance_gpu'])
  for (const value of ['0', '', 'yes']) {
    assert.ok(chromiumSwitches('win32', { SANDUR_GPU_RASTER: value }, []).includes('disable-gpu-rasterization'))
  }
  assert.deepEqual(chromiumSwitches('darwin', { SANDUR_GPU_RASTER: '1' }, ['--sandur-gpu-raster']), [])
  assert.deepEqual(chromiumSwitches('darwin', {}, []), [])
})

test('the V8 code cache for the game scheme is off unless asked for on Windows', () => {
  const base = { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
  for (const [env, argv] of [
    [{ SANDUR_CODE_CACHE: '1' }, []],
    [{}, ['need-for-sandur.exe', '--sandur-code-cache']],
  ] as const) {
    const scheme = sandurScheme('win32', env, argv)
    assert.equal(scheme.scheme, 'sandur')
    assert.deepEqual(scheme.privileges, { ...base, codeCache: true })
  }
  for (const [platform, env, argv] of [
    ['win32', {}, ['need-for-sandur.exe']],
    ['win32', { SANDUR_CODE_CACHE: '0' }, []],
    ['darwin', { SANDUR_CODE_CACHE: '1' }, ['--sandur-code-cache']],
    ['darwin', {}, []],
  ] as const) {
    const scheme = sandurScheme(platform, env, argv)
    assert.deepEqual(scheme, { scheme: 'sandur', privileges: base })
    assert.equal('codeCache' in scheme.privileges, false)
  }
})
