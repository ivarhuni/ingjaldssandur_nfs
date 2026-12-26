import test from 'node:test'
import assert from 'node:assert/strict'
import { Album, albumRoom, print, spare, write } from '../src/party/album'
import { card as first } from '../src/missions/kastalinn/card'
import { card as second } from '../src/missions/grafa/card'
import { MissionBook } from '../src/missions/save'
import { kitHouse } from '../src/mission-house'
import { sagaPath } from '../src/saga-chapters'
import { shelfCards } from '../src/shelf/cards'
import { shelves } from '../src/shelf/list'
import { shelfPage } from '../src/shelf/page'
import { readdirSync, readFileSync } from 'node:fs'
import { cars } from '../src/cars'
import { ChristmasDrive, readChristmas } from '../src/christmas-drive'
import { Cup, defaultCup } from '../src/cup'
import { journal as cupDay } from '../src/cup-day'
import { readCupSave, writeCupSave } from '../src/cup-saves'
import { forgetSeen, markSeen, readSeen } from '../src/cutscene-seen'
import { saveDrift } from '../src/drift-run'
import { driverKey, keepDriver, readDriver } from '../src/drivers'
import { Fishing, fishingAt } from '../src/fishing'
import { FlightPlay, readFlight } from '../src/flight-play'
import { ClueBook } from '../src/ghost-clues'
import { chalkBook } from '../src/kappalisti'
import { king, KubbMatch, readKubb } from '../src/kubb-match'
import { PloughPlay, readAt, readPlough } from '../src/plough-play'
import { keepProfile, key as profileKey, readProfile, record } from '../src/profile'
import { readRoadworks, saveRoadworks } from '../src/roadworks-play'
import { roamFinds, RoamDiscoveries } from '../src/roam-discoveries'
import { ShepherdPlay, shepherdAt } from '../src/shepherd-play'
import { racingTracks } from '../src/tracks'
import { readTrail, TrailDrive } from '../src/trailride-drive'
import { birdsAt, WildlifePlay } from '../src/wildlife-play'
import { SagaBook, sagaDrives } from '../src/saga-beats'
import type { SagaEvent } from '../src/saga-chapters'
import { ValleyJournal } from '../src/story-journal'
import { keepBakery, readBakery } from '../src/bakery-save'
import { readKept, writeKept } from '../src/missions/grafa/kept'
import { keepTrip, readTrip } from '../src/missions/jolakafbatur/trip'
import { keepShed, readShed } from '../src/missions/kassabill/parts'
import { keepHut, readHut } from '../src/missions/kastalinn/save'
import { keepSweater, readSweater } from '../src/missions/lopapeysan/save'
import { visits as mokaVisits } from '../src/missions/moka/play'

/** Eight points by six of a blue sky, as a camera writes it. */
const tiny=atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKAWM//Z')
/** The same picture with a remark in it, about n characters long as it is kept. */
const jpeg=(n:number,c='A')=>{
  const long=Math.max(2,Math.floor((n-23)*.75)-tiny.length-2)
  return 'data:image/jpeg;base64,'+btoa(tiny.slice(0,2)+'\xff\xfe'+String.fromCharCode(long>>8,long&255)+c.repeat(long-2)+tiny.slice(2))
}
/** A storage with so many characters in it. */
function box(room:number) {
  const all=new Map<string,string>()
  const used=()=>[...all].reduce((n,[k,v])=>n+k.length+v.length,0)
  return {all,used,getItem:(k:string)=>all.get(k)??null,removeItem:(k:string)=>{all.delete(k)},setItem(k:string,v:string) {
    const before=all.get(k);all.delete(k)
    if(used()+k.length+v.length>room) {if(before!==undefined)all.set(k,before);throw new DOMException('full','QuotaExceededError')}
    all.set(k,v)
  }}
}
test('the last photograph of every adventure is kept and found again',()=>{
  const store=box(5_000_000), album=new Album(()=>store)
  album.keep('bakery',jpeg(6000,'A'));album.keep('quad',jpeg(6000,'B'));album.keep('bakery',jpeg(6000,'C'))
  const later=new Album(()=>store)
  assert.equal(later.of('bakery'),jpeg(6000,'C'))
  assert.equal(later.of('quad'),jpeg(6000,'B'))
  assert.equal(later.of('heli'),undefined)
})
test('a storage that is full keeps every save: the photographs go, oldest first, and leave room',()=>{
  const store=box(200_000), album=new Album(()=>store)
  store.setItem('sandur.missions.v1','x'.repeat(60_000))
  for(let i=0;i<40;i++)album.keep('m'+i,jpeg(8000))
  assert.equal(store.getItem('sandur.missions.v1')?.length,60_000)
  store.setItem('sandur.story','y'.repeat(spare-2000))
  const later=new Album(()=>store)
  assert.ok(later.of('m39'),'the newest one is still there')
  assert.equal(later.of('m0'),undefined)
  // Nothing fits at all, and nothing breaks.
  const none=box(10);new Album(()=>none).keep('a',jpeg(500))
  assert.equal(none.all.size,0)
  assert.doesNotThrow(()=>new Album(()=>{throw new Error('shut')}).keep('a',jpeg(500)))
})
test('every card of the shelf has room for its own photograph, in a storage as large as a browser gives',()=>{
  const cards=shelves.flatMap(s=>s.entries), store=box(5_242_880), album=new Album(()=>store)
  store.setItem('need-for-sandur.v1','x'.repeat(400_000))
  for(const c of cards)album.keep(c.id,jpeg(13_400))
  const later=new Album(()=>store)
  assert.equal(cards.length,36)
  assert.deepEqual(cards.filter(c=>!later.of(c.id)),[])
  assert.ok(store.used()<5_242_880/4,'and most of the storage is free')
})
test('a win is written also when the photographs have filled the storage to the last character',()=>{
  for(const [name,win,won] of [
    ['mission',(s:Storage)=>new MissionBook(()=>s).finish('motokross',7),(s:Storage)=>new MissionBook(()=>s).done('motokross')],
    ['visit',(s:Storage)=>new ValleyJournal(['fishing'],()=>s).finish('fishing',3),(s:Storage)=>new ValleyJournal(['fishing'],()=>s).stamps(0).includes('fishing')],
    ['event',(s:Storage)=>new SagaBook(()=>s).finish(Object.keys(sagaDrives)[0] as SagaEvent),(s:Storage)=>new SagaBook(()=>s).completed.length===1],
  ] as const) {
    const room=box(110_000), store=room as unknown as Storage
    new Album(()=>store).keep('grafa',jpeg(8000))
    store.setItem('other','x'.repeat(110_000-room.used()-7))
    assert.ok(110_000-room.used()<=2)
    win(store)
    assert.ok(won(store),name+': there again after the game is opened anew')
  }
})
test('what a mission keeps for itself is written too when the photographs have filled the storage',()=>{
  const shed={...readShed({getItem:()=>null}),runs:12}, before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  try {
    for(const [name,first,then,there] of [
      ['the tenth rosette',s=>keepShed({...shed,wins:9},s),s=>keepShed({...shed,wins:10},s),s=>readShed(s).wins===10],
      ['the sweater',s=>keepSweater({chosen:1},s),s=>keepSweater({yoke:2,chosen:2},s),s=>readSweater(s).yoke===2],
      ['the digger',s=>writeKept({loads:2,done:false},s),s=>writeKept({loads:0,done:true},s),s=>readKept(s).done],
      ['the hut',s=>keepHut({part:1,colour:1,done:false},s),s=>keepHut({part:0,colour:1,done:true},s),s=>readHut(s).done],
      ['the presents',()=>keepTrip({part:2}),()=>keepTrip({part:1,given:true}),()=>readTrip().given],
      ['the lummur',s=>keepBakery({v:4,part:'mix',tops:[],far:0},s),s=>keepBakery({v:4,part:'mix',tops:[],far:12.345},s),s=>readBakery(s).far===12.345],
    ] as const satisfies readonly (readonly [string,(s:Storage)=>void,(s:Storage)=>void,(s:Storage)=>boolean])[]) {
      const room=box(110_000), store=room as unknown as Storage
      Object.defineProperty(globalThis,'localStorage',{configurable:true,value:store})
      new Album(()=>store).keep('grafa',jpeg(8000))
      first(store)
      store.setItem('other','x'.repeat(110_000-room.used()-6))
      assert.ok(110_000-room.used()<=1)
      // One more character than there is room for, however short the new one is.
      const own=[...room.all].find(([k])=>k!=='other'&&k!=='sandur.photos.v1')!, full=room.setItem
      let refused=0
      room.setItem=(k,v)=>{if(k===own[0]&&room.all.has('sandur.photos.v1')) {refused++;throw new DOMException('full','QuotaExceededError')} full(k,v)}
      then(store)
      assert.equal(refused,1)
      assert.ok(there(store),name)
    }
  } finally {if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')}
})
/** Everything in src that writes to the storage what a child has won or how far he came. */
const writers:readonly (readonly [name:string,win:(s:Storage)=>void,won:(s:Storage)=>unknown])[]=[
  ['a duel',s=>chalkBook(s).finish(8,true),s=>chalkBook(s).read()[8]==='gold'],
  ['the light on the first farm',s=>own(ChristmasDrive.prototype,'save',{store:s,leg:1,target:0,phase:'drive',earned:0}),s=>readChristmas(s).active?.leg===1],
  ['all the lights of the valley',s=>own(ChristmasDrive.prototype,'save',{store:s,leg:3,phase:'finale',score:400}),s=>readChristmas(s).completed===1],
  ['a race of the cup day',()=>cupDay.setItem('need-for-sandur.story-cup.v1','two'),s=>s.getItem('need-for-sandur.story-cup.v1')==='two'],
  ['the road crew',s=>saveRoadworks({completed:true,active:true,step:2},s),s=>{const r=readRoadworks(s);return r.completed&&r.step===2}],
  ...(['quad','six','sled'] as const).map(kind=>['the '+kind,(s:Storage)=>own(TrailDrive.prototype,'save',{store:s,kind,target:2,score:1,best:0}),(s:Storage)=>readTrail(kind,s).target===2] as const),
  ['the fish',s=>own(Fishing.prototype,'save',{store:s},3),s=>fishingAt(s)===3],
  ['the birds',s=>own(new WildlifePlay(false,s),'save',undefined,2),s=>birdsAt(s)===2],
  ...(['heli','plane','haywing'] as const).map(id=>['the '+id,(s:Storage)=>own(FlightPlay.prototype,'save',{store:s,id,phase:'drive',target:2,score:100,progress:0,queued:false,journal:{active:null,best:0,completed:0}}),(s:Storage)=>readFlight(id,s).active?.target===2] as const),
  ['the sheep',s=>own(ShepherdPlay.prototype,'save',{store:s,phase:'drive',part:4,journal:{completed:false}}),s=>shepherdAt(s)===4],
  ['the lamps on the ploughed road',s=>own(PloughPlay.prototype,'keep',{store:s},450),s=>readAt(s)===450],
  ['the ploughed road',s=>own(PloughPlay.prototype,'record',{store:s,gold:3,keep(){}}),s=>readPlough(s).ploughed],
  ['a round of kubb',s=>own(KubbMatch.prototype,'save',{store:s,score:100*king+300,best:0},1),s=>readKubb(s).round===1],
  ['a clue',s=>new ClueBook(()=>s).take(3),s=>new ClueBook(()=>s).has(3)],
  ['a treasure of the valley',s=>new RoamDiscoveries(()=>s).update(.1,{x:roamFinds[0].x,z:roamFinds[0].z} as never),s=>new RoamDiscoveries(()=>s).count===1],
  ['the best drift',()=>saveDrift(racingTracks[0],4321),s=>s.getItem('need-for-sandur.drift.v1.'+racingTracks[0].id)==='4321'],
  ['a cup in the middle',s=>{
    const cup=new Cup(cars[0],defaultCup(),'club',false), track=cup.raceTrack
    const racers=[cup.player,...cup.rivals].map((car,seat)=>({car,distance:track.length*track.laps,finished:180+seat}))
    cup.record({track,player:racers[0],racers})
    writeCupSave(s,cup,cup.checkpoint()!)
  },s=>!!readCupSave(s,false,'club')],
  ['a film for the cinema',s=>{markSeen('s09-end',s);forgetSeen()},s=>readSeen(s).includes('s09-end')],
  ['a place in the record book',s=>{
    const p=readProfile(null)
    record(p,racingTracks[0],cars[0],1,99);keepProfile(p,s)
  },s=>Object.keys({...readProfile(s.getItem(profileKey)).results,...readProfile(s.getItem(profileKey)).assistedResults}).length===1],
  ['the driver',s=>keepDriver({id:'joi',plate:'JÓI'},s),s=>readDriver(s.getItem(driverKey)).id==='joi'],
  ['the visits to the sheep house',s=>{mokaVisits(s)},s=>s.getItem('sandur.moka.visits')==='1'],
  ['the card played last',s=>new ValleyJournal(['fishing'],()=>s).played('atlas-fishing'),s=>new ValleyJournal(['fishing'],()=>s).card==='atlas-fishing'],
]
/** A save that belongs to the game's own class, without the world around it. */
function own(on:object,name:string,self?:object,...args:unknown[]) {(on as Record<string,(...a:unknown[])=>void>)[name].call(self??on,...args)}
test('nothing a child has won is lost for the photographs: every one of the writers makes room for itself',()=>{
  const before=['localStorage','window'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const)
  try {
    for(const [name,win,won] of writers) {
     for(const gives of [true,false]) {
      const room=box(110_000), store=room as unknown as Storage, remove=room.removeItem
      // A storage where the photographs cannot be taken out shows that a row can tell the difference.
      if(!gives)room.removeItem=k=>{if(k!=='sandur.photos.v1')remove(k)}
      for(const [k,value] of [['localStorage',store],['window',{localStorage:store}]] as const)Object.defineProperty(globalThis,k,{configurable:true,value})
      new Album(()=>store).keep('grafa',jpeg(8000))
      store.setItem('other','x'.repeat(110_000-room.used()-5))
      assert.ok(room.all.has('sandur.photos.v1')&&room.used()===110_000,name)
      // Whoever calls these catches what they throw.
      try {win(store)} catch(e) {assert.equal(gives,false,name+': '+e)}
      // The game is opened anew: another storage object with the same words in it, so nothing that waits in memory can help.
      const fresh=box(9e9)
      for(const [k,v] of room.all)fresh.all.set(k,v)
      Object.defineProperty(globalThis,'localStorage',{configurable:true,value:fresh})
      assert.equal(!!won(fresh as unknown as Storage),gives,name+(gives?' is there after the game is opened anew':' had no room and is there all the same'))
     }
    }
  } finally {for(const [k,own] of before)if(own)Object.defineProperty(globalThis,k,own);else Reflect.deleteProperty(globalThis,k)}
})
test('the oldest photograph makes room, and the newest that fit stay',()=>{
  const store=box(5_242_880) as unknown as Storage&ReturnType<typeof box>, album=new Album(()=>store)
  for(const [id,c] of [['bakery','A'],['quad','B'],['grafa','C']])album.keep(id,jpeg(8000,c))
  store.setItem('other','x'.repeat(5_242_880-store.used()-5))
  chalkBook(store).finish(8,true)
  saveRoadworks({completed:false,active:true,step:1},store)
  const later=new Album(()=>store)
  assert.ok(chalkBook(store).read()[8]==='gold'&&readRoadworks(store).step===1)
  assert.deepEqual(['bakery','quad','grafa'].map(id=>later.of(id)),[undefined,jpeg(8000,'B'),jpeg(8000,'C')])
})
test('what is not about room, or is not helped by it, touches no photograph',()=>{
  for(const [name,refuses] of [
    ['a storage that is shut to this one name',(k:string)=>{if(k==='win')throw new DOMException('no','SecurityError')}],
    ['a value that is too long whatever is taken out',(k:string)=>{if(k==='win')throw new DOMException('full','QuotaExceededError')}],
  ] as const) {
    const store=box(5e6), put=store.setItem
    for(const id of ['a','b','c'])new Album(()=>store as unknown as Storage).keep(id,jpeg(8000,id))
    const before=store.getItem('sandur.photos.v1')
    store.setItem=(k,v)=>{refuses(k);put(k,v)}
    assert.throws(()=>write(store,'win','1'),name)
    assert.equal(store.getItem('sandur.photos.v1'),before,name)
  }
})
test('a storage that refuses only long values, or is as good as full, still keeps the newest photograph',()=>{
  const short=box(5e6), put=short.setItem, store=short as unknown as Storage
  short.setItem=(k,v)=>{if(v.length>10_000)throw new DOMException('full','QuotaExceededError');put(k,v)}
  const album=new Album(()=>store)
  for(const [id,c] of [['a','A'],['b','B'],['c','C']])album.keep(id,jpeg(3000,c))
  assert.deepEqual(['a','b','c'].map(id=>new Album(()=>store).of(id)),[jpeg(3000,'A'),jpeg(3000,'B'),jpeg(3000,'C')])
  for(const id of ['d','e'])album.keep(id,jpeg(3000,id))
  assert.deepEqual(['a','b','e'].map(id=>!!new Album(()=>store).of(id)),[false,false,true])
  // Another failure than one of room: what is there stays there.
  const kept=short.all.get('sandur.photos.v1')
  short.setItem=()=>{throw new DOMException('no','SecurityError')}
  album.keep('f',jpeg(3000,'F'))
  assert.equal(short.all.get('sandur.photos.v1'),kept)
  const brim=box(100_000), tight=brim as unknown as Storage
  brim.setItem('other','x'.repeat(60_000))
  new Album(()=>tight).keep('a',jpeg(8000))
  assert.ok(new Album(()=>tight).of('a'))
})
test('whoever writes to the storage past the album is on the list of what may be lost',()=>{
  // Settings, moods, pictures and what lasts one sitting. Progress goes through write() in src/party/album.ts, and has a row above.
  const may:Record<string,number>={
    'party/album.ts':6,'party/party.ts':1,'game-music.ts':1,'speedo.ts':1,'i18n.ts':1,'input.ts':1,'story-seats.ts':1,'handicap.ts':1,'radio-schedule.ts':1,
    'flight-crash-plan.ts':1,'wildlife-play.ts':1,'cup-day.ts':1,'plates.ts':1,'race-resume.ts':1,'lan.ts':1,'main.ts':3,
  }
  const src=new URL('../src/',import.meta.url), found:Record<string,number>={}
  for(const f of readdirSync(src,{recursive:true}) as string[])if(f.endsWith('.ts')) {
    const n=[...readFileSync(new URL(f,src),'utf8').matchAll(/\bsetItem\??\.?\(/g)].filter(m=>m.input[m.index-1]==='.').length
    if(n)found[f.replaceAll('\\','/')]=n
  }
  assert.deepEqual(found,may)
  assert.equal([...readFileSync(new URL('main.ts',src),'utf8').matchAll(/sessionStorage\.setItem\(/g)].length,3,'main.ts itself keeps only what lasts one sitting')
})
test('all of them together stay small, and nothing but a photograph gets in',()=>{
  const store=box(9e9), album=new Album(()=>store)
  for(let i=0;i<200;i++)album.keep('m'+i,jpeg(9000))
  assert.ok(store.used()<albumRoom*1.02)
  album.keep('x','"><script>');album.keep('y','data:image/svg+xml,<svg/>')
  assert.equal(album.of('x'),undefined)
  assert.equal(album.of('y'),undefined)
  store.setItem('sandur.photos.v1','[["z","javascript:1"],3,null,["a"]]')
  assert.equal(new Album(()=>store).of('z'),undefined)
  // What is torn, cut short or never was one shows nothing on the shelf.
  const good=jpeg(900)
  for(const bad of ['data:image/jpeg;base64,AAAA',good.slice(0,-40),'data:image/jpeg;base64,'+'A'.repeat(900),good.replace('/9j/','/9j9'),'data:image/jpeg;base64,'+btoa(tiny.replace('\xc0\x00\x11\x08\x00\x06','\xc0\x00\x11\x08\x00\x00'))]) {
    store.setItem('sandur.photos.v1',JSON.stringify([['z',bad],['ok',good]]))
    const old=new Album(()=>store)
    assert.equal(old.of('z'),undefined,bad.slice(0,60))
    assert.equal(old.of('ok'),good)
    album.keep('bad',bad)
    assert.equal(album.of('bad'),undefined)
  }
  // A large old album is cut down as it is read, and in this sitting too.
  store.setItem('sandur.photos.v1',JSON.stringify(Array.from({length:90},(_,i)=>['n'+i,jpeg(9000)])))
  const large=new Album(()=>store), size=()=>Array.from({length:91},(_,i)=>large.of('n'+i)?.length??0).reduce((a,b)=>a+b)
  assert.ok(size()<=albumRoom&&large.of('n89')&&!large.of('n0'))
  large.keep('n90',jpeg(9000))
  assert.ok(size()<=albumRoom&&large.of('n90'))
  store.setItem('sandur.photos.v1','{')
  assert.doesNotThrow(()=>new Album(()=>store))
  assert.equal(print(undefined),'')
})
test('a mission of the shelf is celebrated the same whatever page the book is open at',()=>{
  const house=(page?:string)=>kitHouse({card:first,id:'year',page,travelling:false,ride:false,winter:false,title:'',pair:false,filmed:false,won() {},finished() {}} as never)
  for(const page of ['bonfire','rally','sheep','mow'])assert.deepEqual(house(page).flavour,house().flavour)
  assert.ok(!house('bonfire').flavour?.cocoa&&!house('bonfire').flavour?.suit,'no cocoa, no other clothes')
})
test('the photograph of every adventure lies on its card, from a mission, a chapter and a place on the map, and the drawing stays',()=>{
  const store=box(5e6), album=new Album(()=>store), missions=[first,second]
  const house=(more:object)=>kitHouse({id:'year',travelling:false,ride:false,winter:false,title:'',pair:false,filmed:false,album,won() {},finished() {},...more} as never)
  const shelf=()=>shelfPage({current:'story-0',cards:shelfCards({completed:['mow'],stamps:['heli'],lit:[],book:{done:id=>id===first.id,part:()=>0},path:sagaPath([],[],[]),album,missions})})
  assert.doesNotMatch(shelf(),/album-print/)
  house({card:first}).photo?.(jpeg(900,'S'))
  house({page:'mow'}).photo?.(jpeg(900,'M'))
  house({id:'heli'}).photo?.(jpeg(900,'H'))
  // Whoever only drives there has no photograph of the adventure.
  house({id:'quad',travelling:true}).photo?.(jpeg(900,'Q'))
  house({id:'quad',ride:true}).photo?.(jpeg(900,'Q'))
  assert.equal(album.of('quad'),undefined)
  assert.equal(album.of('year'),undefined)
  const html=shelf()
  assert.equal(html.split('album-print').length,4)
  for(const c of ['S','M','H'])assert.ok(html.includes(jpeg(900,c)))
  assert.equal(html.split('class="sh-face"').length-1,html.split('viewBox="0 0 72 72"').length-1)
})
