import assert from 'node:assert/strict'
import test from 'node:test'

// The path is a variable so the untyped script loads as any, as in the
// other script tests.
const ledgerScript = '../scripts/program-ledger.mjs'
const { countProgramLinks, ledgerVerdict, readProgramLinks } = await import(ledgerScript)

const scope = globalThis as Record<string, unknown>

test('the page ledger counts each program link once, from install, in every context', () => {
  // The benchmark injects the functions' source into the game page, so check
  // copies rebuilt from that source too.
  for (const [install, read] of [[countProgramLinks, readProgramLinks],
    [new Function('return (' + countProgramLinks + ')')(), new Function('return (' + readProgramLinks + ')')()]]) {
    const linked: unknown[] = []
    class Context { linkProgram(program: unknown) { linked.push(program); return 'linked' } }
    scope.WebGL2RenderingContext = Context
    try {
      new Context().linkProgram('before install')
      assert.equal(read(), null)
      assert.equal(install(), 0)
      const gl = new Context()
      assert.equal(gl.linkProgram('sky'), 'linked')
      gl.linkProgram('sparks')
      // A second install neither resets the count nor wraps the method again.
      assert.equal(install(), 2)
      gl.linkProgram('rain')
      assert.equal(read(), 3)
      assert.deepEqual(linked, ['before install', 'sky', 'sparks', 'rain'])
    } finally {
      delete scope.WebGL2RenderingContext
      delete scope.sandurProgramLinks
    }
  }
})

test('the ledger fails a run when any program links after the HUD appears', () => {
  assert.equal(ledgerVerdict(212, 212), undefined)
  assert.match(ledgerVerdict(212, 214), /2 program links after the HUD appeared \(212 to 214\)/)
  assert.match(ledgerVerdict(undefined, 3), /no program link count/)
  assert.match(ledgerVerdict(null, null), /no program link count/)
})
