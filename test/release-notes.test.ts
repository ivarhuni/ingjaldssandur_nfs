import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

// The newest release notes: Icelandic first, then the same in English. What is not
// on the trunk yet stands between <!-- IF name --> and <!-- END -->.
const dir = new URL('../scripts/release/notes/', import.meta.url)
const order = (name: string) => name.match(/\d+/g)!.map(Number).reduce((all, n) => all * 1000 + n, 0)
const newest = readdirSync(dir).filter(name => /^v\d+\.\d+\.\d+\.md$/.test(name)).sort((a, b) => order(a) - order(b)).at(-1)!
const text = readFileSync(new URL(newest, dir), 'utf8'), version = newest.slice(1, -3)

test('the newest notes say the same things in both languages, and at most sixteen', () => {
  const [before, icelandic, english, ...more] = text.split(/^## (?:Nýtt í|New in) .*$/m)
  assert.equal(before.trim(), '')
  assert.equal(more.length, 0)
  assert.ok(text.indexOf('## Nýtt í ' + version) === 0 && text.includes('\n## New in ' + version + '\n'))
  // One letter for every marker and every item, in order.
  const shape = (part: string) => part.match(/^(?:- \*\*|<!-- .* -->$)/gm)!
  assert.deepEqual(shape(icelandic), shape(english))
  const items = shape(icelandic).filter(line => line.startsWith('-')).length
  assert.ok(items > 0 && items <= 16, items + ' items')
})

test('every marker in the newest notes is closed before the next one opens', () => {
  const marks = text.match(/<!--.*?-->/g) ?? []
  marks.forEach((mark, i) => assert.match(mark, i % 2 ? /^<!-- END -->$/ : /^<!-- IF [a-z0-9-]+ -->$/))
  assert.equal(marks.length % 2, 0)
})
