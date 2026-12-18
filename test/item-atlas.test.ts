import assert from 'node:assert/strict'
import test from 'node:test'
import { atlasCells, atlasSize, bakeItemAtlas, bakeRamp, cellSize, rampRows, rampWidth } from '../src/item-atlas'
import { ItemPalette } from '../src/item-core'

const same=(a:Uint8Array,b:Uint8Array)=>a.length===b.length && a.every((v,i)=>v===b[i])

test('the atlas bake is deterministic from its seed',()=>{
  const a=bakeItemAtlas(624), b=bakeItemAtlas(624), c=bakeItemAtlas(625)
  assert.equal(a.length,atlasSize*atlasSize*4)
  assert.ok(same(a,b))
  assert.ok(!same(a,c))
})

test('every cell has a shape inside a one-texel gutter, and the ramp rows are the palette',()=>{
  const a=bakeItemAtlas(624)
  for(let cell=0;cell<atlasCells;cell++){
    const ox=(cell%4)*cellSize, oy=Math.floor(cell/4)*cellSize
    let covered=0, gutter=0
    for(let y=0;y<cellSize;y++)for(let x=0;x<cellSize;x++){
      const r=a[((oy+y)*atlasSize+ox+x)*4]
      if(x===0||y===0||x===cellSize-1||y===cellSize-1)gutter+=r
      else if(r>0)covered++
    }
    assert.equal(gutter,0,`cell ${cell} gutter`)
    assert.ok(covered>cellSize*2,`cell ${cell} is empty`)
  }
  const ramp=bakeRamp()
  rampRows.forEach((row,r)=>ItemPalette[row].fire.forEach((hex,i)=>{
    const p=(r*rampWidth+i)*4
    assert.equal('#'+[ramp[p],ramp[p+1],ramp[p+2]].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(),hex)
  }))
})
