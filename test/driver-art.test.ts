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

test('Aron is drawn bare-headed with his blond fringe, blue eyes and gapped front teeth',()=>{
  const svg=driverPortrait('aron')
  assert.match(svg,/fill="#f6df9f"/,'pale blond hair')
  assert.match(svg,/fill="#2a86df"/,'blue iris')
  // Two separate milk teeth, so the gap between them shows.
  const teeth=svg.match(/fill="#fffbf3" d="([^"]+)"/)
  assert.ok(teeth)
  assert.equal(teeth[1].match(/M/g)?.length,2)
  // No helmet shell, visor, star earpiece or cape.
  assert.doesNotMatch(svg,/#0e3456|#127ca4|#b61f41|#142850/)
})

test('unknown saved driver names cannot become markup or address prototype members',()=>{
  for (const invalid of ['','toString','__proto__','"><image href="x">']) {
    assert.equal(driverPortrait(invalid),driverPortrait(drivers[0].id))
  }
})
