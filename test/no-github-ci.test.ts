import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

// Owner ruling, 17 December 2026: the local CI on the maintainer's Mac is the
// only CI. GitHub Actions is switched off in both repositories, and a .github/
// folder would bring workflow or Dependabot runs back if it were switched on.
const root = join(import.meta.dirname, '..')

test('the tree keeps no GitHub workflow folder', () => {
  assert.equal(existsSync(join(root, '.github')), false)
})

test('npm run ci starts the local CI script', () => {
  const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(scripts.ci, 'zsh scripts/local-ci.zsh')
  assert.ok(existsSync(join(root, 'scripts/local-ci.zsh')))
})
