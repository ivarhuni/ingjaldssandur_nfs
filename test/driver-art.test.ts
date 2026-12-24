import test from 'node:test'
import assert from 'node:assert/strict'
import { aronInk } from '../src/aron-art'
import { driverPortrait } from '../src/driver-art'
import { gummiInk } from '../src/gummi-art'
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

const strokes=(svg:string)=>[...svg.matchAll(/<path fill="([^"]+)" d="(M[^"]+)"/g)].map(m=>({fill:m[1],d:m[2]}))
const box=(d:string)=>{
  // Points on the outline, not the controls of its curves.
  const p=[...d.matchAll(/[MLQ]([^MLQZ]+)/g)].map(m=>numbers(m[1]).slice(-2)), xs=p.map(([x])=>x), ys=p.map(([,y])=>y)
  return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),low:Math.max(...ys)}
}

test('Aron is four years old on his card: a round head, his eyes low in it, and narrow shoulders under it',()=>{
  const svg=driverPortrait('aron'), all=strokes(svg)
  const face=box(shapes(svg,aronInk.skin).sort((a,b)=>extent(b).w-extent(a).w)[0]), hair=box(shapes(svg,aronInk.hair)[0])
  const wide=face.right-face.left, high=face.low-hair.top
  assert.ok(wide/high>.62&&wide/high<.8,'head '+wide+' x '+high)
  // Round and full at the cheeks, with a small soft chin.
  const points=[...shapes(svg,aronInk.skin).sort((a,b)=>extent(b).w-extent(a).w)[0].matchAll(/[MLQ]([^MLQZ]+)/g)].map(m=>numbers(m[1]).slice(-2))
  const across=(from:number,to:number)=>{const at=points.filter(([,y])=>y>=from&&y<=to).map(([x])=>x);return Math.max(...at)-Math.min(...at)}
  assert.ok(across(158,180)>wide*.6,'cheeks')
  const eyes=[...svg.matchAll(/translate\(([\d.]+) (\d+)\) scale\(([\d.]+) [\d.]+\)/g)].map(m=>[Number(m[1]),Number(m[2]),Number(m[3])]).filter(([,y])=>y===131)
  assert.equal(eyes.length,2)
  assert.ok((131-hair.top)/high>.6,'his eyes sit '+((131-hair.top)/high).toFixed(2)+' of the way down his head')
  // Big eyes have been sent back twice: never wider than a sixth of the face.
  const white=extent(shapes(svg,'#fdfcf8')[0])
  for(const [,,k] of eyes)assert.ok(white.w*k<=wide/6,'eye '+white.w*k+' on a face '+wide+' wide')
  const coat=box(all.find(s=>s.fill==='#0b62c4')!.d), grown=extent(strokes(driverPortrait('joi')).find(s=>s.fill==='#e23a32')!.d)
  assert.ok(coat.right-coat.left<wide*1.3,'shoulders')
  assert.ok(coat.right-coat.left<grown.w*.75,'and narrower than Jói’s')
})

test('Aron is blond and blue-eyed, bare-headed, and grins with a gap in his milk teeth',()=>{
  const svg=driverPortrait('aron')
  assert.match(svg,new RegExp('fill="'+aronInk.iris+'"'))
  const teeth=[...shapes(svg,aronInk.tooth)[0].matchAll(/M[^MZ]+Z/g)].map(m=>box(m[0])).sort((a,b)=>a.left-b.left)
  const gaps=teeth.slice(1).map((tooth,i)=>tooth.left-teeth[i].right)
  assert.ok(Math.max(...gaps)>5,'the gap')
  assert.equal(gaps.filter(gap=>gap>5).length,1)
  assert.doesNotMatch(svg,/#0e3456|#127ca4|#b61f41|#142850/)
})

test('Gummi has a thin face and three pairs of glasses: on his nose, on his cap and in his pocket',()=>{
  const svg=driverPortrait('gummi'), rounds=(fill:string)=>[...svg.matchAll(new RegExp('<ellipse fill="'+fill+'"','g'))].length
  assert.equal([...svg.matchAll(/<circle [^>]*stroke="#17233b"/g)].length,2,'the thick pair')
  assert.equal(rounds(gummiInk.spare),2,'the yellow pair')
  assert.equal(rounds(gummiInk.pocket),1,'one lens of the red pair looks out of the pocket')
  const face=box(shapes(svg,'#f0b185').sort((a,b)=>extent(b).h-extent(a).h)[0])
  assert.ok((face.right-face.left)/(face.low-face.top)<.78)
})

test('unknown saved driver names cannot become markup or address prototype members',()=>{
  for (const invalid of ['','toString','__proto__','"><image href="x">']) {
    assert.equal(driverPortrait(invalid),driverPortrait(drivers[0].id))
  }
})
