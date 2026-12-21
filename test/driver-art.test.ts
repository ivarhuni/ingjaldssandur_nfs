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

const numbers=(d:string)=>d.match(/-?\d*\.?\d+/g)!.map(Number)
const extent=(d:string)=>{
  const n=numbers(d), xs=n.filter((_,i)=>i%2===0), ys=n.filter((_,i)=>i%2===1)
  return {w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}
}
const shapes=(svg:string,fill:string)=>[...svg.matchAll(new RegExp('fill="'+fill+'" d="(M[^"]+)"','g'))].map(m=>m[1])

test('Aron is drawn bare-headed with afi’s wave in blond, blue eyes and a closed smile',()=>{
  const svg=driverPortrait('aron')
  assert.match(svg,/fill="#3d8fd6"/,'blue iris')
  // The wave climbs to his left, the right side of the card. Read the points on the outline, not the curve controls.
  const wave=shapes(svg,'#e0b656').sort((a,b)=>b.length-a.length)[0]
  const outline=[...wave.matchAll(/[MLQ]([^MLQZ]+)/g)].map(m=>numbers(m[1]).slice(-2))
  const top=(from:number,to:number)=>Math.min(...outline.filter(([x])=>x>=from&&x<=to).map(([,y])=>y))
  assert.ok(top(60,90)-top(130,190)>=18,'the hair leans to his left by '+(top(60,90)-top(130,190)))
  // One closed line, higher on his left. No teeth, tongue or dark mouth.
  const lips=[...svg.matchAll(/d="(M[^"]+)" stroke="#b8605a"/g)]
  assert.equal(lips.length,1)
  const [,right,,,,left]=numbers(lips[0][1])
  assert.ok(left<right,'his left corner at '+left+', his right at '+right)
  assert.doesNotMatch(svg,/#fffbf3|#ff7f8a|#6b1d31/)
  // No helmet shell, visor, star earpiece or cape.
  assert.doesNotMatch(svg,/#0e3456|#127ca4|#b61f41|#142850/)
})

test('Aron’s card is a three-quarter view with almond eyes no wider than a sixth of his face',()=>{
  const svg=driverPortrait('aron')
  // The face is the widest skin-coloured shape; each eye white is drawn about its own centre.
  const outline=shapes(svg,'#f7c49e').sort((a,b)=>extent(b).w-extent(a).w)[0], face=extent(outline)
  const whites=shapes(svg,'#fbfaf6').map(extent)
  assert.equal(whites.length,2)
  for(const eye of whites) {
    assert.ok(eye.h<eye.w*.75,'eye '+eye.w+' x '+eye.h)
    assert.ok(eye.w<=face.w/6,'eye width '+eye.w+' on a face '+face.w+' wide')
  }
  // A longer face than wide.
  assert.ok(face.h>face.w*1.1,'face '+face.w+' x '+face.h)
  // Lean below the eyes, with a corner at the height of the mouth and a short flat chin.
  const points=[...outline.matchAll(/[MLQ]([^MLQZ]+)/g)].map(m=>numbers(m[1]).slice(-2))
  const across=(from:number,to:number)=>{const at=points.filter(([,y])=>y>=from&&y<=to).map(([x])=>x);return Math.max(...at)-Math.min(...at)}
  const jaw=across(158,164)/across(120,130), chin=across(188,189)/across(120,130)
  assert.ok(jaw>.78&&jaw<.86,'jaw '+jaw.toFixed(2)+' of the width at the eyes')
  assert.ok(chin>.15&&chin<.4,'chin '+chin.toFixed(2))
  // He turns toward afi: the far eye is narrower and both sit off the middle of the face.
  const eyes=[...svg.matchAll(/translate\((\d+) 128\) scale\(([\d.]+) 1\)/g)].map(m=>[Number(m[1]),Number(m[2])])
  assert.equal(eyes.length,2)
  assert.ok(eyes[0][1]<eyes[1][1])
  const xs=numbers(outline).filter((_,i)=>i%2===0)
  assert.ok((eyes[0][0]+eyes[1][0])/2<(Math.min(...xs)+Math.max(...xs))/2-5)
})

test('unknown saved driver names cannot become markup or address prototype members',()=>{
  for (const invalid of ['','toString','__proto__','"><image href="x">']) {
    assert.equal(driverPortrait(invalid),driverPortrait(drivers[0].id))
  }
})

test('Aron’s card nose starts below his lower lids',()=>{
  const svg=driverPortrait('aron')
  // Both eyes are drawn about their own centres at the same height.
  const eyeY=[...svg.matchAll(/translate\((?:89|137) (\d+\.?\d*)\)/g)].map(m=>Number(m[1]))
  assert.equal(eyeY.length,2)
  const lid=svg.match(/d="(M-6[^"]+)" stroke="#a95f48"/)!
  const lidBottom=eyeY[0]+Math.max(...numbers(lid[1]).filter((_,i)=>i%2===1))
  const nose=shapes(svg,'#dd9774').concat(shapes(svg,'#ffe0c4')).filter(d=>/^M105/.test(d))
  assert.equal(nose.length,2)
  for(const d of nose) {
    const top=Math.min(...numbers(d).filter((_,i)=>i%2===1))
    assert.ok(top>=lidBottom,'nose top '+top+' above the lower lid '+lidBottom)
  }
})
