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

test('Aron is drawn bare-headed with his blond fringe, blue eyes and a neat row of small teeth',()=>{
  const svg=driverPortrait('aron')
  assert.match(svg,/fill="#f6df9f"/,'pale blond hair')
  assert.match(svg,/fill="#2a86df"/,'blue iris')
  // One row of upper teeth that touch: a single white band across the
  // smile, about half the height of the old pair of front teeth.
  const teeth=[...svg.matchAll(/fill="#fffbf3" d="([^"]+)"/g)]
  assert.equal(teeth.length,1)
  assert.equal(teeth[0][1].match(/M/g)?.length,1,'no gap between the teeth')
  // The points on the outline (not the curve controls): a band about 3 to
  // 4 units tall where the old front teeth were about 7.
  const ends=[...teeth[0][1].matchAll(/[MLQ]([^MLQZ]+)/g)].map(m=>m[1].trim().split(/[ ,]+/).map(Number).slice(-2))
  const xs=ends.map(p=>p[0]), ys=ends.map(p=>p[1])
  assert.ok(Math.max(...xs)-Math.min(...xs)>=24,'a row across the smile, not two front teeth')
  assert.ok(Math.max(...ys)-Math.min(...ys)<=4.5,'small teeth under the lip')
  // No helmet shell, visor, star earpiece or cape.
  assert.doesNotMatch(svg,/#0e3456|#127ca4|#b61f41|#142850/)
})

test('Aron’s card has a school-age face: almond eyes no wider than a sixth of his face',()=>{
  const svg=driverPortrait('aron')
  const extent=(d:string)=>{
    const n=d.match(/-?\d*\.?\d+/g)!.map(Number), xs=n.filter((_,i)=>i%2===0), ys=n.filter((_,i)=>i%2===1)
    return {w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}
  }
  // The face is the widest skin-coloured shape; each eye white is drawn about its own centre.
  const face=[...svg.matchAll(/fill="#ffd1ad" d="(M[^"]+)"/g)].map(m=>extent(m[1])).sort((a,b)=>b.w-a.w)[0]
  const whites=[...svg.matchAll(/fill="#ffffff" d="(M-[^"]+)"/g)].map(m=>extent(m[1]))
  assert.equal(whites.length,2)
  for(const eye of whites) {
    assert.ok(eye.h<eye.w,'eye '+eye.w+' x '+eye.h)
    assert.ok(eye.w<=face.w/6,'eye width '+eye.w+' on a face '+face.w+' wide')
  }
  // A longer face than wide.
  assert.ok(face.h>face.w*1.1,'face '+face.w+' x '+face.h)
})

test('unknown saved driver names cannot become markup or address prototype members',()=>{
  for (const invalid of ['','toString','__proto__','"><image href="x">']) {
    assert.equal(driverPortrait(invalid),driverPortrait(drivers[0].id))
  }
})

test('Aron’s card nose bridge starts below his lower lids as a thin line',()=>{
  const svg=driverPortrait('aron')
  // Both eyes are drawn about their own centres at the same height.
  const eyeY=[...svg.matchAll(/translate\((?:99|143) (\d+\.?\d*)\)/g)].map(m=>Number(m[1]))
  assert.equal(eyeY.length,2)
  const lid=svg.match(/d="(M-[^"]+)" stroke="#e8a58c"/)!
  const lidBottom=eyeY[0]+Math.max(...lid[1].match(/-?\d*\.?\d+/g)!.map(Number).filter((_,i)=>i%2===1))
  const bridge=[...svg.matchAll(/fill="none" d="M(1[01]\d\.?\d*) (\d+\.?\d*)[^"]*" stroke="#f0a688" stroke-width="([\d.]+)"/g)]
  assert.equal(bridge.length,1)
  const [,, top, width]=bridge[0].map(Number)
  assert.ok(top>=lidBottom,'bridge top '+top+' above the lower lid '+lidBottom)
  assert.ok(width<=2,'bridge stroke '+width)
})
