import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

// Helpers for scripts/benchmark-windows.mjs (W5): profile caches, option
// checks and PresentMon. The paths are variables so the untyped scripts load
// as any, as in the other script tests.
const cacheScript = '../scripts/benchmark-cache.mjs'
const captureScript = '../scripts/benchmark-capture.mjs'
const { cacheSizes, codeCacheSize, parseCacheIndex } = await import(cacheScript)
const { cpuThrottle, presentMonArgs, presentMonResult, summarisePresentMon } = await import(captureScript)

function index(entries: number, bytes: number, magic = 0xC103CAC3) {
  const header = Buffer.alloc(64)
  header.writeUInt32LE(magic, 0)
  header.writeUInt32LE(0x30000, 4) // version 3.0
  header.writeInt32LE(entries, 8)
  header.writeInt32LE(-1, 12) // the old 2.x byte count is ignored
  header.writeBigInt64LE(BigInt(bytes), 48)
  return header
}

test('the GPUCache index header gives its entry count and bytes', () => {
  assert.deepEqual(parseCacheIndex(index(89, 1_226_752)), { version: 0x30000, entries: 89, bytes: 1_226_752 })
  assert.equal(parseCacheIndex(index(89, 1, 0x12345678)), null)
  assert.equal(parseCacheIndex(Buffer.alloc(40)), null)
  assert.equal(parseCacheIndex(null), null)
})

test('cache sizes come from the profile and missing caches are null', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'sandur-cache-'))
  t.after(() => rmSync(profile, { recursive: true, force: true }))
  assert.deepEqual(await cacheSizes(profile), { entries: null, bytes: null, codeCacheBytes: null, codeCacheFiles: null })

  const js = join(profile, 'Code Cache', 'js')
  mkdirSync(join(js, 'index-dir'), { recursive: true })
  writeFileSync(join(js, 'index'), Buffer.alloc(24))
  writeFileSync(join(js, 'index-dir', 'the-real-index'), Buffer.alloc(40))
  assert.deepEqual(await codeCacheSize(js), { bytes: 0, files: 0 })
  writeFileSync(join(js, '0123456789abcdef_0'), Buffer.alloc(3000))
  writeFileSync(join(js, 'fedcba9876543210_0'), Buffer.alloc(500))
  mkdirSync(join(profile, 'GPUCache'))
  writeFileSync(join(profile, 'GPUCache', 'index'), index(12, 4096))
  assert.deepEqual(await cacheSizes(profile), { entries: 12, bytes: 4096, codeCacheBytes: 3500, codeCacheFiles: 2 })
})

test('the CPU throttle rate must be at least 1', () => {
  assert.equal(cpuThrottle(undefined), undefined)
  assert.equal(cpuThrottle('1'), 1)
  assert.equal(cpuThrottle('4'), 4)
  assert.equal(cpuThrottle('2.5'), 2.5)
  for (const value of ['0', '0.5', '-4', 'fast', '', 'Infinity']) assert.throws(() => cpuThrottle(value), /at least 1/, value)
})

test('PresentMon runs for one timed window on the game executable', () => {
  assert.deepEqual(presentMonArgs({ processName: 'need-for-sandur.exe', seconds: 12, output: 'C:\\out.csv' }), [
    '--process_name', 'need-for-sandur.exe', '--output_file', 'C:\\out.csv', '--timed', '12',
    '--terminate_after_timed', '--session_name', 'SandurBenchmark', '--stop_existing_session', '--no_console_stats',
  ])
  assert.equal(presentMonArgs({ processName: 'x.exe', seconds: 2.5, output: 'o' })[5], '3')
})

test('the PresentMon summary counts displayed intervals over 1.5 refresh intervals', () => {
  const head = 'Application,ProcessID,SwapChainAddress,PresentRuntime,SyncInterval,PresentFlags,AllowsTearing,PresentMode,MsBetweenPresents,MsBetweenDisplayChange'
  const row = (mode: string, display: string) => `need-for-sandur.exe,4242,0x1,DXGI,1,0,0,${mode},4.17,${display}`
  const flip = 'Hardware: Independent Flip', composed = 'Composed: Flip'
  const csv = [head,
    ...Array.from({ length: 16 }, () => row(flip, '4.17')),
    row(flip, '8.33'), row(flip, '12.5'), row(composed, '4.17'), row(flip, 'NA'), row(flip, '0'), ''].join('\r\n')
  const summary = summarisePresentMon(csv, 1000 / 240)
  assert.equal(summary.presents, 21)
  assert.equal(summary.displayed, 19)
  assert.equal(summary.p50, 4.17)
  assert.equal(summary.p99, 12.5)
  assert.equal(summary.max, 12.5)
  assert.equal(summary.limitMs, 6.25)
  assert.equal(summary.overLimit, 2)
  assert.equal(summary.presentMode, flip)

  // PresentMon 1.x spelling and an empty capture.
  const v1 = summarisePresentMon('Application,PresentMode,msBetweenDisplayChange\nx.exe,Composed: Flip,16.7\n', 1000 / 60)
  assert.equal(v1.displayed, 1)
  assert.equal(v1.overLimit, 0)
  assert.deepEqual(summarisePresentMon(head + '\n', 4), {
    presents: 0, displayed: 0, p50: null, p95: null, p99: null, max: null, overLimit: 0, limitMs: 6, presentMode: null,
  })
  assert.match(summarisePresentMon('Application,ProcessID\n', 4).error, /MsBetweenDisplayChange/)
})

test('a requested PresentMon capture needs a successful exit and displayed frames from that run', () => {
  const csv = 'Application,DisplayedTime\nx.exe,NA\nx.exe,16.7\n'
  assert.equal(presentMonResult(0, csv, 16.7).displayed, 1)
  assert.equal(presentMonResult(0, csv, 16.7).p50, 16.7)
  for (const exit of [1, null, 'timeout']) assert.match(presentMonResult(exit, csv, 16.7).error, /exit/)
  assert.match(presentMonResult(0, '', 16.7).error, /no CSV/)
  assert.match(presentMonResult(0, 'Application,DisplayedTime\nx.exe,NA', 16.7).error, /no displayed frames/)
  assert.match(presentMonResult(0, 'Application,ProcessID', 16.7).error, /MsBetweenDisplayChange/)
})
