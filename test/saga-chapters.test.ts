import assert from 'node:assert/strict'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { allNeon, hallWave, neonColor, neonHex, neonKey, neonPlaces, neonSite, neonWave, NeonBook, stormBlackout,
  waveLength, waveStep } from '../src/neon-save'
import { bookPage, bridgeReady, chapterOf, isMission, missionPin, pageOpen, placeOf, sagaChapters, sagaEvents, sagaMissions, sagaPath, tenthPage } from '../src/saga-chapters'
import { atlasIds } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { readStoryJournal, storyKey } from '../src/story-play'

const visits=atlasIds.filter(id=>id!=='year'),pages=storyBook.map(c=>c.id)

test('ten chapters hold every mission once, in the order of the saga, and the tenth page stands beside them',()=>{
  assert.deepEqual(sagaChapters.map(c=>c.place),neonPlaces)
  assert.deepEqual([...sagaMissions.filter(isMission),tenthPage].sort(),[...visits,...pages].sort())
  assert.equal(sagaMissions.filter(isMission).length,23)
  let lamps=0
  assert.deepEqual(sagaChapters.map(c=>lamps+=c.missions.filter(isMission).length),[1,4,8,12,14,17,17,21,23,23])
  for(const id of sagaMissions) {
    assert.ok(sagaChapters[chapterOf(id)].missions.includes(id))
    if(!isMission(id)) {assert.ok(sagaEvents.includes(id));continue}
    assert.equal(missionPin(id),(pages as string[]).includes(id)?'year':id)
  }
  // The order of the story, so that the light runs forward through a day.
  assert.deepEqual(sagaChapters.map(c=>c.missions.filter(isMission).join(' ')),['sheep','roadworks quad six','mow rake bale wrap',
    'rubbish birds fishing plane','kubb bakery','haywing heli shepherd','','feed snowmobile christmas bonfire','plough sled',''])
  assert.equal(new Set(sagaEvents).size,15)
  assert.ok(sagaEvents.every(id=>!isMission(id)))
})

test('the trail walks mission by mission and lever by lever to the neon night',()=>{
  const completed:string[]=[],stamps:string[]=[],events:string[]=[]
  const book=new NeonBook(()=>{throw Error('denied')})
  let steps=0
  for(;;) {
    const path=sagaPath(completed,stamps,book.lit,events)
    if(path.current===undefined)break
    const here=sagaChapters[path.current]
    assert.equal(path.states.indexOf(path.states.find(s=>s!=='lit')!),path.current)
    assert.ok(path.states.slice(path.current+1).every(s=>s==='dark'))
    if(path.next) {
      assert.equal(path.lever,undefined)
      assert.ok(here.missions.includes(path.next))
      ;(!isMission(path.next)?events:(pages as string[]).includes(path.next)?completed:stamps).push(path.next)
    } else {
      assert.equal(path.lever,here.place)
      assert.equal(book.light(here.place),true)
    }
    assert.ok(++steps<=48)
  }
  assert.equal(steps,33+events.length)
  assert.deepEqual(book.lit,neonPlaces)
  const end=sagaPath(completed,stamps,book.lit,events)
  assert.equal(end.next,undefined)
  assert.equal(end.lever,undefined)
  assert.deepEqual(new Set(end.states),new Set(['lit']))
})

test('a mission played early is done when its chapter comes, and only levers wait',()=>{
  // A family that finished everything before the signs existed has ten
  // levers to pull, one after the other.
  const path=sagaPath(pages,visits,[])
  assert.equal(path.lever,'brekka')
  assert.deepEqual(path.states.slice(1),Array(9).fill('dark'))
  assert.equal(path.done.size,24)
  assert.equal(sagaPath(pages,visits,['brekka'],sagaEvents).lever,'astun')
  // The same word on the other list is not a finished mission.
  assert.equal(sagaPath(['kubb'],['sheep'],[]).done.size,0)
  assert.equal(bridgeReady(neonPlaces.slice(0,9)),true)
  assert.equal(bridgeReady(neonPlaces.slice(0,8)),false)
  assert.equal(bridgeReady(neonPlaces),false)
  assert.equal(placeOf('lever-hall'),'hall')
  for(const name of ['hall','lever-','lever-home','story-1'])assert.equal(placeOf(name),undefined)
})

test('the last page of the book opens when the bridge glows, and stays open for whoever has finished it',()=>{
  const nine=neonPlaces.slice(0,9)
  assert.equal(pageOpen(tenthPage,pages.filter(id=>id!==tenthPage),nine),false)
  assert.equal(pageOpen(tenthPage,[],neonPlaces),true)
  assert.equal(pageOpen(tenthPage,[tenthPage],[]),true)
  for(const {id} of storyBook)if(id!==tenthPage)assert.equal(pageOpen(id,[],[]),true,id)
  assert.equal(storyBook.find(c=>c.id===tenthPage)!.winter,true,'the Neon Night is in snow, on the page too')
})

test('a last drive left half way waits with the bridge, and the book opens on the job that is next',()=>{
  // An older save: the sheep are home, two signs glow, the hay is next, and the rally was once begun.
  const rally={id:'rally',step:0,target:3}, text=JSON.stringify({completed:['sheep'],active:rally,checkpoints:{rally}})
  const store={getItem:(k:string)=>k===storyKey?text:null,setItem:()=>{throw Error('the journal is only read')}}
  const {completed,active,checkpoints}=readStoryJournal(store), stamps=['roadworks','quad','six'], lit=['brekka','astun'] as const
  const {next}=sagaPath(completed,stamps,lit,sagaEvents), page=(id?:string)=>storyBook[bookPage(completed,active?.id,id as typeof next,lit)].id
  assert.equal(active?.id,tenthPage)
  assert.equal(next,'mow')
  assert.equal(page(next),'mow','not back to the sheep')
  // Between two pages the trail stands at a visit on the map, or at a lever: then the first page that is not done.
  for(const other of ['birds',undefined])assert.equal(page(other),storyBook.find(c=>!completed.includes(c.id))!.id)
  assert.deepEqual(checkpoints.rally,rally,'the drive keeps its place')
  // And as soon as the bridge glows, it goes on from there.
  assert.equal(storyBook[bookPage(completed,active?.id,next,neonPlaces)].id,tenthPage)
  // Any open page left in the middle comes before the trail.
  assert.equal(storyBook[bookPage(completed,'wrap',next,lit)].id,'wrap')
})

test('with nothing next the book opens on the last open page, not at its beginning',()=>{
  const nine=pages.filter(id=>id!==tenthPage), dark=neonPlaces.filter(id=>id!=='bridge')
  // Nine pages done and the bridge dark: the ninth, also while the trail stands at a visit or at the shut page.
  for(const next of [undefined,'sled',tenthPage] as const)assert.equal(bookPage(nine,undefined,next,dark),storyBook.length-2,String(next))
  // The bridge glows: the drive over it, before and after it is finished.
  assert.equal(bookPage(nine,undefined,undefined,neonPlaces),storyBook.length-1)
  assert.equal(bookPage(pages,undefined,undefined,neonPlaces),storyBook.length-1)
})

test('the lit signs are saved, and a bad or denied store still lights the valley',()=>{
  const data=new Map<string,string>()
  const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
  const book=new NeonBook(()=>store)
  assert.equal(book.light('hall'),true)
  assert.equal(book.light('hall'),false)
  assert.equal(book.light('brekka'),true)
  book.light('astun')
  assert.deepEqual(new NeonBook(()=>store).lit,['brekka','astun','hall'])
  for(const bad of ['{','null','[]','{"lit":"hall"}','{"lit":[7,"hall","hall","moon"]}']) {
    data.set(neonKey,bad)
    assert.deepEqual(new NeonBook(()=>store).lit,bad.includes('moon')?['hall']:[])
  }
  const denied=new NeonBook(()=>{throw Error('denied')})
  assert.deepEqual(denied.lit,[])
  denied.light('hraun')
  assert.equal(denied.isLit('hraun'),true)
})

test('a scene can show another valley without touching the saved one',()=>{
  const book=new NeonBook(()=>{throw Error('denied')})
  book.light('brekka')
  book.show(allNeon('on'))
  assert.ok(neonPlaces.every(id=>book.state(id)==='on'))
  book.show({brekka:'stutter',hall:'stutter'})
  assert.deepEqual(['brekka','hall','astun'].map(id=>book.state(id as 'hall')),['stutter','stutter','off'])
  assert.deepEqual(book.lit,['brekka'])
  book.show()
  assert.equal(book.state('brekka'),'on')
  assert.equal(book.showing,false)
})

test('the waves take one sign every 0.35 s in the order the story tells',()=>{
  for(const order of [stormBlackout,hallWave])assert.deepEqual([...order].sort(),[...neonPlaces].sort())
  assert.equal(stormBlackout[0],'gudnabud')
  assert.equal(stormBlackout.at(-1),'saebol')
  assert.equal(hallWave[0],'hall')
  const lit=(t:number,to:'on'|'off')=>neonPlaces.filter(id=>neonWave(stormBlackout,t,to)[id]==='on').length
  assert.equal(lit(0,'off'),9)
  assert.equal(lit(0,'on'),1)
  assert.equal(lit(waveLength(10)-.01,'off'),1)
  assert.equal(lit(waveLength(10),'off'),0)
  assert.equal(lit(waveLength(10),'on'),10)
  assert.ok(Math.abs(waveLength(10)-9*waveStep)<1e-9)
  const nine=neonPlaces.slice(0,9)
  assert.equal(neonWave(hallWave,9,'on',nine).bridge,'off')
})

test('titles and places read in both languages and every sign has its own colour',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  assert.equal(new Set(Object.values(neonHex)).size,10)
  assert.equal(neonColor('brekka'),0x29ff94)
  const read=(lang:'is'|'en')=>{setLanguage(lang);return sagaChapters.map(c=>c.title)}
  const is=read('is'),en=read('en')
  assert.deepEqual(is.slice(0,3),['Myrkrið','Vegurinn opnast','Heyskapur'])
  assert.equal(is[9],'Neonnóttin')
  is.forEach((title,i)=>assert.notEqual(title,en[i]))
  for(const id of neonPlaces)assert.ok(neonSite(id))
})

test('the N stays mended before the bridge and a replay never rewrites the repair',()=>{
  let value='{"lit":["hall"]}'
  const store={getItem:()=>value,setItem:(_key:string,text:string)=>{value=text}}
  const book=new NeonBook(()=>store)
  assert.equal(book.mended,false)
  book.mendHall()
  assert.equal(book.mended,true)
  const replay=new NeonBook(()=>store)
  assert.equal(replay.mended,true)
  assert.equal(replay.isLit('bridge'),false)
  replay.show(allNeon('on'),false)
  assert.equal(replay.mended,false)
  replay.show()
  assert.equal(replay.mended,true)
  value='{"lit":["hall","bridge"]}'
  assert.equal(new NeonBook(()=>store).mended,true)
})
