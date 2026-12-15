import assert from 'node:assert/strict'
import test from 'node:test'
import { christmasAdvance, christmasEntry, christmasResult } from '../src/christmas-hud'
import { setLanguage } from '../src/i18n'
import { storyPicker } from '../src/story-hud'
import { storyBook } from '../src/story-book'

test('the winter episode stays one step above chapter one at every level of progress',()=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const done of [[],storyBook.map(c=>c.id)]) {
      const html=storyPicker(0,done,null,false)
      const buttons=Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1])
      assert.deepEqual(buttons,['christmas',...storyBook.map((_,i)=>'story-'+i),'garage'])
      assert.ok(html.includes(lang==='is'?'Jólaljós':'Christmas Lights'))
      assert.ok(html.includes(done.length+' / '+storyBook.length))
      assert.doesNotMatch(html,/christmas-motion/)
    }
  }
  assert.match(christmasEntry(true),/christmas-motion/)
})

test('dialogue gives separate next, set-off and celebration labels for either language',()=>{
  setLanguage('is')
  assert.equal(christmasAdvance('intro',0,3),'Áfram')
  assert.equal(christmasAdvance('intro',2,3),'Af stað!')
  assert.equal(christmasAdvance('finale',1,2),'Sjá ljósin')
  setLanguage('en')
  assert.equal(christmasAdvance('intro',0,2),'Next')
  assert.equal(christmasAdvance('intro',1,2),'Let’s go!')
  assert.equal(christmasAdvance('finale',2,3),'See the lights')
})

test('the snow globe is awarded without optional stars and a replay always stays available',()=>{
  setLanguage('is')
  for(const [bonus,label] of [[0,''],[1,'aukastjarna'],[11,'aukastjörnur'],[21,'aukastjarna']] as const) {
    const score=400+bonus*10
    const html=christmasResult(score,bonus,false)
    assert.ok(html.includes('christmas-globe'))
    assert.ok(html.includes('<b>'+score+'</b> stig'))
    if(bonus)assert.ok(html.includes('<b>'+bonus+'</b> '+label))
    else assert.doesNotMatch(html,/aukastj/)
    assert.doesNotMatch(html,/christmas-motion|undefined|NaN/)
    assert.deepEqual(Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1]),['christmas-again','story-menu','home'])
  }
  setLanguage('en')
  assert.match(christmasResult(410,1,true),/<b>1<\/b> bonus star\s/)
  assert.match(christmasResult(420,2,true),/<b>2<\/b> bonus stars/)
})
