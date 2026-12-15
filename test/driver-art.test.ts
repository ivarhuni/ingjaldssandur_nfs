import test from 'node:test'
import assert from 'node:assert/strict'
import { driverPortrait } from '../src/driver-art'
import { drivers } from '../src/drivers'

test('every driver has distinct local artwork that can repeat on the same screen',()=>{
  const portraits=drivers.map(({id})=>driverPortrait(id))
  assert.equal(new Set(portraits).size,drivers.length)
  for (const svg of portraits) {
    assert.match(svg,/^<svg\b[^>]* viewBox="0 0 240 240"[^>]* aria-hidden="true"/)
    assert.ok(svg.endsWith('</svg>'))
    assert.doesNotMatch(svg,/\sid=|url\(|\bhref=|<script|<image|<text|NaN|undefined/)
  }
})

test('unknown saved driver names cannot become markup or address prototype members',()=>{
  for (const invalid of ['','toString','__proto__','"><image href="x">']) {
    assert.equal(driverPortrait(invalid),driverPortrait(drivers[0].id))
  }
})
