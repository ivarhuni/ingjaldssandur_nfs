import assert from 'node:assert/strict'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { neonPicture, switchPicture } from '../src/neon-art'
import { neonPlaces, type NeonPlace } from '../src/neon-save'
import { missionPin, sagaChapters, sagaMissions, sagaPath, storyIndexOf, isMission } from '../src/saga-chapters'
import { onward, pullText, sagaStrip, stepTitle } from '../src/saga-trail'
import { atlasIds, atlasNeighbor, storyAtlas, type AtlasId } from '../src/story-atlas'
import { leverPoints, signPoints } from '../src/story-atlas-night'
import { storyBook } from '../src/story-book'

const visits=atlasIds.filter(id=>id!=='year'),pages=storyBook.map(c=>c.id)
const words=(html:string)=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
// The saga with the first n chapters lit, and this one's missions done or not.
function chapter(n:number,done:boolean) {
  const missions=sagaMissions.filter(id=>{const at=sagaChapters.findIndex(c=>c.missions.includes(id));return at<n||done&&at===n})
  return sagaPath(missions.filter(id=>storyIndexOf(id)>=0),missions.filter(id=>storyIndexOf(id)<0&&isMission(id)),neonPlaces.slice(0,n),missions.filter(id=>!isMission(id)))
}
function inBoth(t:{after(fn:()=>void):void},check:(language:'is'|'en')=>void) {
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  for(const language of ['is','en'] as const) {setLanguage(language);check(language)}
}

test('every chapter of the map has one thing to do next, and the lever when the jobs are done',()=>{
  for(let n=0;n<10;n++) {
    const path=chapter(n,false),html=storyAtlas('year',[],0,path),place=sagaChapters[n].place
    assert.equal(path.current,n)
    assert.equal(html.match(/data-lit/g)?.length??0,n?lit(html):0)
    assert.equal(html.match(/<button[^>]* data-next/g)?.length??0,path.next?1:0,place)
    if(path.next&&!isMission(path.next))assert.match(html,/data-act="saga-next" data-next/)
    else if(path.next)assert.ok(new RegExp('data-marker="'+missionPin(path.next as never)+'"[^>]* data-next').test(html),place)
    assert.equal(html.includes('class="sa-lever"'),!path.next||!isMission(path.next),place)
    const ready=storyAtlas('lever',[],0,chapter(n,true))
    assert.ok(ready.includes('data-act="lever-'+place+'"'))
    assert.equal(ready.match(/aria-current="true"/g)?.length,1)
    assert.match(ready,/class="sa-lever"[^>]*aria-current="true"/)
    assert.equal(ready.match(/data-preview="[^"]+">/g)?.length,1)
    assert.ok(ready.includes('data-trail="'+place+'"'))
  }
  function lit(html:string) { return html.match(/data-lit/g)!.length }
  const night=storyAtlas('year',[],0,chapter(10,false))
  assert.doesNotMatch(night,/data-next|sa-lever|data-trail/)
  for(const id of neonPlaces)assert.match(night,new RegExp('data-neon="'+id+'" data-lit'))
})

test('the map shows exactly the signs that are lit, and the new one by name',()=>{
  const dark=storyAtlas('year',[],0)
  const onMap=(html:string)=>html.slice(html.indexOf('class="sa-map"'),html.indexOf('class="sa-labels"'))
  const lit=(html:string)=>[...onMap(html).matchAll(/data-atlas-sign="(\w+)" data-lit/g)].map(m=>m[1])
  assert.deepEqual(lit(dark),[])
  assert.equal([...onMap(dark).matchAll(/data-atlas-sign="(\w+)"/g)].length,10)
  const some:NeonPlace[]=['brekka','astun','bales']
  const three=storyAtlas('year',[],0,sagaPath([],[],some),'bales')
  assert.deepEqual(lit(three),some)
  assert.equal(three.match(/sa-fresh/g)?.length,1)
  assert.equal(new Set(neonPlaces.map(id=>signPoints[id].join())).size,10)
})

test('the waiting lever is one press away and can be reached by D-pad from every pin',()=>{
  for(const place of neonPlaces) {
    const at=leverPoints[place]
    assert.ok(at[0]>60&&at[0]<1540&&at[1]>90&&at[1]<700,place)
    for(const start of [...atlasIds,'back','lever'] as const) {
      const reached=new Set<AtlasId|'back'|'lever'>([start])
      for(const from of reached)for(const d of ['left','right','up','down'] as const)reached.add(atlasNeighbor(from,d,at))
      assert.equal(reached.size,atlasIds.length+2,place+' from '+start)
    }
  }
})

test('a finish card goes on to the next job or to the lever, with a picture and a name',t=>{
  inBoth(t,language=>{
    for(let n=0;n<10;n++) {
      const job=onward(chapter(n,false))!,pull=onward(chapter(n,true))!,place=sagaChapters[n].place
      assert.equal(pull.act,'lever-'+place)
      assert.ok(words(pull.html).includes(pullText(place)))
      assert.equal(job.act,sagaChapters[n].missions.length?'saga-next':'lever-'+place)
      for(const {act,html} of [job,pull]) {
        assert.match(html,new RegExp('data-act="'+act+'"'))
        assert.equal(html.match(/<svg/g)?.length,2)
        if(chapter(n,false).next&&!isMission(chapter(n,false).next!))assert.doesNotMatch(words(html),/undefined/)
        else assert.doesNotMatch(words(html),/\d|undefined/)
      }
    }
    assert.equal(onward(chapter(10,false)),undefined)
    assert.equal(pullText('gudnabud'),language==='is'?'Taktu í stóra rofann':'Pull the big switch')
    assert.equal(pullText('alfadalur'),language==='is'?'Togaðu í snúruna':'Pull the cord')
  })
})

test('the strip tells the chapter in pictures and reads it out in both languages',t=>{
  const seen=new Set<string>()
  inBoth(t,()=>{
    const path=sagaPath(['sheep'],['roadworks'],['brekka']),html=sagaStrip(path)
    seen.add(html)
    assert.equal(html.match(/data-state="lit"/g)?.length,1)
    assert.equal(html.match(/data-state="open"/g)?.length,1)
    assert.equal(html.match(/data-state="dark"/g)?.length,8)
    assert.equal(html.match(/<i data-done/g)?.length,1)
    assert.equal(html.match(/data-next/g)?.length,1)
    assert.equal(words(html),sagaChapters[1].title)
    const spoken=html.match(/aria-label="([^"]+)"/)![1]
    for(const word of ['Brekka',sagaChapters[1].title,...sagaChapters[1].missions.map(stepTitle)])assert.ok(spoken.includes(word),word)
    assert.match(sagaStrip(chapter(0,true)),/saga-switch" data-next/)
    assert.doesNotMatch(sagaStrip(chapter(10,false)),/data-next|saga-steps/)
    for(const id of sagaMissions)assert.ok(stepTitle(id).length>2&&stepTitle(id)!==id,id)
  })
  assert.equal(seen.size,2)
})

test('ten drawn signs and four switches, dark glass without colour, no shared ids on one page',()=>{
  assert.equal(new Set(neonPlaces.map(id=>neonPicture(id,true))).size,10)
  assert.equal(new Set((['lever','cord','great','bridge'] as const).map(switchPicture)).size,4)
  for(const id of neonPlaces)assert.doesNotMatch(neonPicture(id,false),/data-lit|gradient/i)
  assert.equal(visits.length+pages.length,24)
  const html=storyAtlas('year',visits,10,chapter(10,false))
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
  assert.equal(new Set(ids).size,ids.length,'an id is used twice')
  for(const [,id] of html.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.includes(id),'missing '+id)
})
