import test from 'node:test'
import assert from 'node:assert/strict'
import { atlasIds, atlasNeighbor, atlasPicture, atlasPlace, navigateStoryAtlas, selectedAtlasId, storyAtlas } from '../src/story-atlas'
import { isIcelandic, setLanguage } from '../src/i18n'

test('the valley has one direct launch per activity in journal order and a back button',()=>{
  const ids=['year','christmas','roadworks','shepherd','fishing','birds','kubb','bakery','quad','six','sled','heli','plane','haywing','plough']
  assert.deepEqual(atlasIds,ids)
  const html=storyAtlas('year',[],0)
  assert.match(html,/data-screen="story-atlas"/)
  assert.match(html,/data-act="back"/)
  assert.deepEqual([...html.matchAll(/data-act="atlas-(\w+)" data-marker=/g)].map(m=>m[1]),ids)
  assert.equal(new Set(atlasIds.map(atlasPicture)).size,ids.length)
  for(const id of atlasIds) {
    const art=atlasPicture(id)
    assert.ok(html.includes(art))
    assert.doesNotMatch(art,/href=|\bid=|<text/)
    const active=storyAtlas(id,[],0)
    assert.equal(active.match(/aria-current="true"/g)?.length,1)
    assert.equal(active.match(/data-marker="(\w+)"[^>]*aria-current="true"/)?.[1],id)
    assert.equal(active.match(/data-preview="(\w+)">/g)?.length,1)
    assert.ok(active.includes('data-preview="'+id+'">'))
  }
})

test('all destinations and back are reachable with just a D-pad from any marker',()=>{
  const ids=[...atlasIds,'back'] as const
  for(const start of ids) {
    const reached=new Set<typeof ids[number]>([start])
    for(const at of reached)for(const d of ['left','right','up','down'] as const)reached.add(atlasNeighbor(at,d))
    assert.deepEqual(reached,new Set(ids),start)
  }
  assert.equal(atlasNeighbor('year','right'),'shepherd')
  assert.equal(atlasNeighbor('shepherd','left'),'year')
  assert.equal(atlasNeighbor('kubb','up'),'fishing')
  assert.equal(atlasNeighbor('birds','up'),'back')
  assert.equal(atlasNeighbor('back','down'),'birds')
  for(const key of ['confirm','pause','back','restart'])assert.equal(navigateStoryAtlas({} as HTMLElement,key),false)
})

test('journal stamps restore changes at their own sites, once per activity',()=>{
  const empty=storyAtlas('year',[],0)
  assert.doesNotMatch(empty,/data-atlas-keepsake|sa-earned/)
  const partial=storyAtlas('bakery',['bakery','bakery','<bad>'],5,undefined,undefined,{done:6,total:36})
  assert.doesNotMatch(partial,/<bad>/)
  assert.match(partial,/5 \/ 10 /)
  // The same count as on the shelf: everything there is, and not only what has a pin.
  assert.match(partial,/<b>6<\/b> \/ 36/)
  assert.doesNotMatch(partial,/\/ 15/)
  assert.match(partial,/data-act="story-flip"/)
  assert.match(partial,/data-atlas-keepsake="bakery"/)
  assert.doesNotMatch(partial,/data-atlas-keepsake="year"/)
  assert.equal(partial.match(/sa-earned/g)?.length,1)
  const complete=storyAtlas('year',atlasIds.slice(1),10)
  assert.equal(complete.match(/sa-earned/g)?.length,15)
  for(const id of atlasIds)assert.ok(complete.includes('data-atlas-keepsake="'+id+'"'))
  assert.equal(storyAtlas('year',[],0),empty)
})

test('all three flight missions depart from the airstrip and each has its own artwork and stamp',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  const flights=['heli','plane','haywing'] as const
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    assert.deepEqual(flights.map(id=>atlasPlace(id).title),lang==='is'?
      ['Þyrlubjörgun','Flugpóstur','Heyflug']:['Helicopter rescue','Air mail','Hay wings'])
    for(const id of flights) {
      const html=storyAtlas(id,[id],0)
      const {title,site,description}=atlasPlace(id)
      assert.equal(site,lang==='is'?'Flugvöllur':'Airstrip')
      assert.ok(html.includes('aria-label="'+[title,site,description].join(' · ')))
      assert.ok(html.includes('data-atlas-keepsake="'+id+'"'))
      assert.ok(html.includes('class="sa-fly-'+id+'"'))
      assert.ok(html.includes('class="sa-seal">'+atlasPicture(id)))
    }
  }
})

test('Drive there is a separate action and does not take the current destination away',()=>{
  for(const id of atlasIds) {
    const html=storyAtlas(id,[],0)
    assert.equal(html.match(/data-act="atlas-drive"/g)?.length,1)
    assert.equal(html.match(/data-marker="[^"]+"[^>]*tabindex="0"/g)?.length,1)
    assert.match(html,new RegExp('data-marker="'+id+'"[^>]*tabindex="0"'))
    const root={querySelector:(selector:string)=>{
      assert.equal(selector,'.sa-pin[aria-current="true"]')
      return {dataset:{marker:id}}
    }} as unknown as HTMLElement
    assert.equal(selectedAtlasId(root),id)
    assert.ok(html.includes('data-atlas-shortcut'))
    assert.ok(html.includes('data-act="atlas-drive" aria-label="'+(isIcelandic()?'Keyra þangað':'Drive there')+' · '+atlasPlace(id).title+'"'))
  }
})

test('marker labels and instructions switch together while Icelandic place names stay put',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('is')
  const is=storyAtlas('kubb',['birds'],2)
  setLanguage('en')
  const en=storyAtlas('kubb',['birds'],2)
  for(const copy of [is,en])for(const name of ['Áin','Brekka','Hraun','Samkomuhúsið','Ástún','Sæbólsvík','Þorsteinshornið'])assert.ok(copy.includes(name))
  for(const text of ['Hringurinn okkar','Jólaljós','Kubbmótið','Veldu kafla','Spila','Til baka'])assert.ok(is.includes(text))
  for(const text of ['Our Lap','Christmas Lights','Kubb Cup','Choose a chapter','Play','Back'])assert.ok(en.includes(text))
  const names=(html:string)=>[...html.matchAll(/data-marker="(\w+)" aria-label="([^"]+)"/g)]
  const english=names(en)
  assert.equal(english.length,atlasIds.length)
  names(is).forEach((m,i)=>{
    assert.equal(m[1],english[i][1])
    assert.notEqual(m[2],english[i][2])
  })
})
