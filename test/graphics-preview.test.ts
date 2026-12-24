import assert from 'node:assert/strict'
import test from 'node:test'
import { graphics, tiers, type Graphics } from '../src/graphics'
import { isIcelandic, setLanguage } from '../src/i18n'
import { lensArt, lensCaption, lensOf, presetLens, wipe, type Lens } from '../src/graphics-preview'

// Which preset setting each thing the lens shows comes from (decision 6.5).
const source:Record<keyof Lens,keyof Graphics> = {
  rimSides:'model', plateBlur:'model', glints:'shader', spray:'particles', farBlur:'filter', smoothEdges:'msaa',
}
const presets = Object.fromEntries(tiers.map(t=>[t,graphics({quality:t})])) as Record<typeof tiers[number],Graphics>
const rank = {low:0,medium:1,high:2}

test('the lens changes only what the presets change',()=>{
  for(const a of tiers) for(const b of tiers) {
    if(a===b) continue
    const la=presetLens(a), lb=presetLens(b)
    for(const [feature,key] of Object.entries(source) as [keyof Lens,keyof Graphics][]) {
      // Edges draw smooth from MSAA 4x, which every preset has.
      const differs = key==='msaa' ? (presets[a].msaa>=4)!==(presets[b].msaa>=4) : presets[a][key]!==presets[b][key]
      assert.equal(la[feature]!==lb[feature],differs,a+' '+b+' '+feature)
    }
  }
  // Better detail always reads better in the lens.
  for(const g of [presets.low,presets.medium,presets.high]) assert.deepEqual(lensOf(g),presetLens(tiers.find(t=>presets[t]===g)!))
  const mono=(f:(l:Lens)=>number,up:boolean)=>{
    const [l,m,h]=tiers.map(t=>f(presetLens(t)))
    return up ? l<=m && m<=h : l>=m && m>=h
  }
  assert.ok(mono(l=>l.rimSides,true) && mono(l=>l.glints,true) && mono(l=>l.spray,true))
  assert.ok(mono(l=>l.plateBlur,false) && mono(l=>l.farBlur,false))
})

test('the captions claim only what the presets do',()=>{
  const {low,medium,high}=presets
  // Lág: less glint and spray.
  assert.ok(rank[low.shader]<rank[medium.shader] && rank[low.particles]<rank[medium.particles])
  // Miðlungs: more glint and spray than Lág.
  assert.ok(rank[medium.shader]>rank[low.shader] && rank[medium.particles]>rank[low.particles])
  // Há: contact shadows and an open shutter, which only the high shader tier
  // runs (src/multisample.ts, src/picture.ts), and the most glint and spray.
  assert.equal(high.shader,'high')
  assert.ok(rank[high.shader]>rank[medium.shader] && rank[high.particles]>rank[medium.particles])
  // No caption speaks of coarse edges or missing spray, which no preset does.
  assert.ok(low.msaa>0 && medium.msaa>0 && low.particles)
})

test('the captions are the decision\'s words in both languages',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  setLanguage('is')
  assert.deepEqual(tiers.map(lensCaption),['Hraðast · minni glampi og úði','Jafnvægi · meiri glampi og úði','Fallegast · djúpir skuggar, hraðaþoka, mestur glampi og úði'])
  setLanguage('en')
  assert.deepEqual(tiers.map(lensCaption),['Fastest · less glint and spray','Balanced · more glint and spray','Best looking · deep shadows, speed blur, most glint and spray'])
})

test('the wipe runs the way the arrow points',()=>{
  // Right reveals the new preset from the left edge, so its edge travels right.
  assert.deepEqual(wipe(1),['inset(0 100% 0 0)','inset(0 0 0 0)'])
  assert.deepEqual(wipe(-1),['inset(0 0 0 100%)','inset(0 0 0 0)'])
})

test('each preset draws what its lens says',()=>{
  for(const t of tiers) {
    const lens=presetLens(t), art=lensArt(t)
    assert.equal((art.match(/<path style="animation-delay/g)??[]).length,lens.glints,t)
    assert.equal((art.match(/<circle style="animation-delay/g)??[]).length,lens.spray,t)
    assert.ok(art.includes('shape-rendering="'+(lens.smoothEdges?'geometricPrecision':'crispEdges')+'"'),t)
    assert.ok(art.includes('blur('+lens.farBlur+'px)') && art.includes('blur('+lens.plateBlur+'px)'),t)
    assert.doesNotMatch(art,/undefined|NaN|url\(|href=/)
  }
  assert.equal(new Set(tiers.map(t=>lensArt(t))).size,3)
})
