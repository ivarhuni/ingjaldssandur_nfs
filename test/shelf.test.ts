import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test, { type TestContext } from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import type { Nav } from '../src/input'
import { waiting, type MissionCard } from '../src/missions'
import { MissionBook } from '../src/missions/save'
import { men } from '../src/missions/vindkarlinn/play'
import { neonHex, neonPlaces } from '../src/neon-save'
import { sagaChapters, sagaMissions, sagaPath, storyIndexOf } from '../src/saga-chapters'
import { offered, shelfCards, tallyOf, type ShelfState } from '../src/shelf/cards'
import { chapterPicture } from '../src/shelf/chapter-pictures'
import { actOf, shelves } from '../src/shelf/list'
import { flipButton, goText } from '../src/shelf/mast'
import { seenRows, shelfMove, type ShelfMap, type ShelfMemory } from '../src/shelf/move'
import { shelfPage } from '../src/shelf/page'
import { christmasStop, halfway } from '../src/shelf/halfway'
import { ChristmasDrive } from '../src/christmas-drive'
import { Fishing } from '../src/fishing'
import { FlightPlay } from '../src/flight-play'
import { king, KubbMatch } from '../src/kubb-match'
import { PloughPlay } from '../src/plough-play'
import { saveRoadworks } from '../src/roadworks-play'
import { ShepherdPlay } from '../src/shepherd-play'
import { TrailDrive } from '../src/trailride-drive'
import { WildlifePlay } from '../src/wildlife-play'
import { sagaDrives } from '../src/saga-beats'
import { installSagaSteps } from '../src/saga-chapters'
import { atlasIds, atlasPicture, atlasPlace, mountStoryAtlas, storyAtlas } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { visibleText } from './visible-text'

const folder=new URL('../src/missions/',import.meta.url)
const folders=readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name)
const built=await Promise.all(folders.map(async f=>(await import('../src/missions/'+f+'/card')).card as MissionCard))
const missions=built.filter(c=>!waiting.includes(c.id))
/** Its place on the shelf is ready before its folder is here. */
const expected=['moka']
const listed=shelves.flatMap(s=>s.entries)
const ids=(kind:string)=>listed.filter(e=>e.kind===kind).map(e=>e.id)

const state=(more:Partial<ShelfState>={}):ShelfState=>({completed:[],stamps:[],lit:[],book:{done:()=>false,part:()=>0},path:sagaPath([],[],[]),missions,...more})
const both=(t:TestContext,run:(lang:'is'|'en')=>void)=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  for(const lang of ['is','en'] as const) {setLanguage(lang);run(lang)}
}

test('every adventure of the game stands on the shelves, exactly once',()=>{
  assert.deepEqual(ids('chapter'),storyBook.map(c=>c.id))
  assert.deepEqual(ids('place').sort(),atlasIds.filter(id=>id!=='year').sort())
  const there=missions.map(c=>c.id)
  assert.deepEqual(ids('mission').filter(id=>there.includes(id)).sort(),[...there].sort(),'a mission is missing from src/shelf/list.ts, or stands there twice')
  assert.deepEqual(ids('mission').filter(id=>!there.includes(id)),expected.filter(id=>!there.includes(id)),'a card in the list has no mission')
  assert.equal(new Set(listed.map(actOf)).size,listed.length)
  assert.equal(listed.length,36)
  assert.deepEqual(shelves.map(s=>s.entries.length),[10,9,9,8])
})

test('what waits or is missing is neither drawn nor counted',()=>{
  const cards=shelfCards(state()), here=missions.some(c=>c.id==='moka')
  assert.equal(cards.length,here?36:35)
  assert.deepEqual(tallyOf(cards),{done:0,total:cards.length})
  for(const id of waiting)assert.ok(!cards.some(c=>c.id===id),id)
  const moka={...missions[0],id:'moka',title:()=>'Moka',line:()=>'Shovel'} as MissionCard
  const all=shelfCards(state({missions:[...missions.filter(c=>c.id!=='moka'),moka]}))
  assert.equal(all.length,36)
  assert.equal(all.findIndex(c=>c.id==='moka'),11,'right after the sheep house')
  // One part of it is done: it goes on from there, and is not finished.
  const half=shelfCards(state({missions:[moka],book:{done:()=>false,part:id=>id==='moka'?1:0}})).find(c=>c.id==='moka')!
  assert.ok(half.resume&&!half.done)
})

test('a save that names a part the mission does not have promises nothing on the card',()=>{
  const book=new MissionBook(()=>({getItem:()=>JSON.stringify({rows:Object.fromEntries(['thvottur-brekka','thvottur-fjos'].map(id=>[id,{part:8,best:123}]))}),setItem(){}}))
  for(const id of ['thvottur-brekka','thvottur-fjos']) {
    const card=shelfCards(state({book})).find(c=>c.id===id)!
    assert.ok(card.done&&!card.resume,id)
    const {parts}=built.find(c=>c.id===id)!
    book.reach(id,parts!)
    assert.ok(shelfCards(state({book})).find(c=>c.id===id)!.resume,'the last part of '+id)
    book.reach(id,parts!+1)
    assert.ok(!shelfCards(state({book})).find(c=>c.id===id)!.resume)
  }
  // The start asks with the same number. Every mission that says how far they came has it on its card, as it has it itself.
  assert.match(readFileSync(new URL('../src/main.ts',import.meta.url),'utf8'),/missionBook\.part\(card\.id,card\.parts\)/)
  const named:Record<string,number>={'men.length':men.length,'starts.length':4,laps:3}
  let asked=0
  for(const card of built)for(const name of ['mission.ts','play.ts']) {
    const at=new URL(card.id+'/'+name,folder), text=existsSync(at)?readFileSync(at,'utf8'):''
    if(!/get reached\(/.test(text))continue
    const says=text.match(/readonly parts ?= ?([\w.]+)/)![1]
    assert.equal(card.parts,named[says]??Number(says),card.id)
    asked++
  }
  assert.equal(asked,9)
})

test('the counter counts each kind of adventure by its own save, the same on every shelf and at the top',()=>{
  const cards=shelfCards(state({completed:['sheep','mow'],stamps:['bakery','christmas'],book:{done:id=>id==='jol',part:()=>0}}))
  assert.deepEqual(cards.filter(c=>c.done).map(c=>c.act),['story-0','story-1','atlas-bakery','atlas-christmas','mission-jol'])
  const html=shelfPage({cards,current:cards[0].act})
  assert.match(html,new RegExp('<b>5</b> / '+cards.length))
  assert.deepEqual([...html.matchAll(/<\/span>(\d+ \/ \d+)<\/small>/g)].map(m=>m[1]),['2 / 10','1 / '+cards.filter(c=>c.shelf==='farm').length,'0 / 9','2 / 8'])
  const full=shelfCards(state({completed:storyBook.map(c=>c.id),stamps:atlasIds,book:{done:()=>true,part:()=>0}}))
  assert.equal(tallyOf(full).done,full.length)
})

test('a card is a picture: no word on it, and everything about it for whoever hears it',t=>both(t,lang=>{
  const cards=shelfCards(state({completed:['sheep'],checkpoints:{mow:{step:1}},stamps:['kubb'],book:{done:id=>id==='jol',part:()=>0}}))
  const html=shelfPage({cards,current:'story-0'}), is=lang==='is'
  const at=(act:string)=>cards.find(c=>c.act===act)!
  assert.equal(at('story-0').label,[(is?'Kafli 1':'Chapter 1'),storyBook[0].title,is?'Spila aftur':'Play again',storyBook[0].steps[0].label,storyBook[0].reward].join(' · '))
  assert.equal(at('story-1').label,[(is?'Kafli 2':'Chapter 2'),storyBook[1].title,is?'Halda áfram':'Continue',storyBook[1].steps[1].label].join(' · '))
  const kubb=atlasPlace('kubb')
  assert.equal(at('atlas-kubb').label,[kubb.title,kubb.site,kubb.description,is?'Lokið':'Complete'].join(' · '))
  assert.equal(at('mission-jol').label,at('mission-jol').title+' · '+(is?'Lokið':'Complete'))
  for(const c of cards) {
    assert.ok(html.includes('data-act="'+c.act+'"'));assert.ok(html.includes('aria-label="'+c.label+'"'))
    assert.doesNotMatch(c.label+c.title+c.line,/undefined|NaN|"/)
  }
  assert.doesNotMatch(html,/undefined|NaN/)
  assert.equal(html.match(/role="group" aria-labelledby/g)?.length,4)
  for(const s of shelves)assert.ok(visibleText(html).includes(s.name()))
  assert.equal(html.match(/class="sh-card[^>]*tabindex="0"/g)?.length,1,'one stop for the Tab key')
  assert.equal(html.match(/aria-current="true"/g)?.length,1)
  assert.equal(html.match(/<div data-preview="[^"]+"[^>]*(?<! hidden)>/g)?.length,1)
  // Upright the name stands under the card, and in the panel it says what a press does.
  assert.ok(html.includes('data-go="'+(is?'Halda áfram':'Continue')+'"'))
  for(const text of is?['Ævintýrin','Kortið','Heima á bænum','Út að leika','Himinn, sjór og snjór','Spila']:['The adventures','The map','Out to play','Play'])assert.ok(html.includes(text),text)
  assert.ok(flipButton('shelf').includes(is?'Hillan':'The shelf'))
}))

test('each of the ten chapters has its own drawing, in the hand of the other cards',()=>{
  const drawn=storyBook.map(c=>chapterPicture(c.id)), others=[...atlasIds.map(atlasPicture)]
  assert.equal(new Set([...drawn,...others]).size,drawn.length+others.length)
  for(const art of drawn) {
    assert.match(art,/^<svg [^>]*viewBox="0 0 72 72"/)
    assert.match(art,/aria-hidden="true"/)
    assert.doesNotMatch(art,/href=|\bid=|<text|undefined|NaN/)
  }
})

test('the dark bridge takes the focus, says why, and shows neither its title nor its picture',t=>both(t,lang=>{
  const nine=storyBook.slice(0,9).map(c=>c.id), last=storyBook[9], signs=neonPlaces.slice(0,9), photo={of:()=>'data:image/jpeg;base64,AAAA'}
  const cards=shelfCards(state({completed:nine,lit:signs,album:photo})), card=cards[9], html=shelfPage({cards,current:'story-9'})
  assert.ok(card.shut&&!card.done)
  assert.ok(!html.includes(last.title),'its title is the answer to the story')
  assert.ok(!html.includes(chapterPicture(last.id)))
  assert.match(html,/<button class="sh-card sh-shut" data-act="story-9"[^>]*aria-disabled="true"/)
  assert.ok(html.includes(lang==='is'?'Opnast þegar brúin lýsist upp':'Opens when the bridge lights up'))
  assert.match(html,/class="sa-go"[^>]* hidden/)
  assert.match(html,/class="sa-drive"[^>]* hidden/)
  for(const open of [state({completed:nine,lit:neonPlaces}),state({completed:[last.id]})]) {
    const c=shelfCards(open)[9]
    assert.ok(!c.shut);assert.equal(c.title,last.title)
  }
}))

test('the photograph lies on what is done, and one that has none looks finished too',()=>{
  const jpeg='data:image/jpeg;base64,AAAA', cards=shelfCards(state({completed:['sheep','mow'],stamps:['heli'],album:{of:id=>['sheep','heli','quad'].includes(id)?jpeg:undefined}}))
  const html=shelfPage({cards,current:'story-2',landed:'story-0'})
  const own=(act:string)=>html.match(new RegExp('<button class="[^"]*" data-act="'+act+'"[^]*?</button>'))![0]
  for(const act of ['story-0','atlas-heli']) {assert.match(own(act),/sh-pictured/);assert.match(own(act),/album-print/);assert.match(own(act),/sh-tick/)}
  assert.match(own('story-1'),/sh-done/);assert.match(own('story-1'),/sh-tick/);assert.doesNotMatch(own('story-1'),/album-print/)
  // Not done: no photograph, whatever the album holds.
  assert.doesNotMatch(own('atlas-quad'),/album-print|sh-tick/)
  assert.match(own('story-0'),/sh-landing/)
  assert.equal(html.match(/sh-landing/g)?.length,1)
  assert.equal(html.match(/album-print/g)?.length,2)
})

test('one thing is offered: the next of the trail, the lever that waits, or the first that nobody has done',()=>{
  // The duels, the cups and the drives of the finished game, as the menu has them.
  installSagaSteps(sagaDrives)
  const events=new Set<string>()
  const at=(chapter:number,done:number)=>{
    const lit=neonPlaces.slice(0,chapter), steps=sagaChapters.slice(0,chapter+1).flatMap((c,i)=>i<chapter?c.missions:c.missions.slice(0,done))
    const completed=steps.filter(id=>storyIndexOf(id)>=0), stamps=steps.filter(id=>storyIndexOf(id)<0)
    const path=sagaPath(completed,stamps,lit,steps), cards=shelfCards(state({completed,stamps,lit,path}))
    return {path,cards,...offered(cards,path)}
  }
  for(const [n,chapter] of sagaChapters.entries())for(let k=0;k<=chapter.missions.length;k++) {
    const {path,cards,card,step,sign}=at(n,k), name=chapter.place+' '+k
    assert.equal(sign,neonHex[chapter.place],name)
    assert.ok(!card!==!step,name+': one of the two')
    if(k===chapter.missions.length) {assert.equal(step!.act,'lever-'+chapter.place,name);assert.equal(path.lever,chapter.place)}
    else if((sagaMissions as readonly string[]).includes(chapter.missions[k])&&listed.some(e=>e.id===chapter.missions[k]))assert.equal(cards.find(c=>c.act===card)?.id,chapter.missions[k],name)
    else {assert.equal(step!.act,'saga-next',name);assert.ok(step!.label&&step!.picture,name);events.add(chapter.missions[k])}
    const html=shelfPage({cards,current:card??cards[0].act,stepping:!!step,next:card,step,sign})
    assert.equal(html.match(/ data-next/g)?.length??0,card?1:0,name)
    assert.equal(html.match(/class="sh-step"/g)?.length??0,step?1:0,name)
    assert.equal(html.match(/data-glow/g)?.length??0,step?1:0,name)
    assert.equal(html.match(/aria-current="true"/g)?.length,1,name)
  }
  for(const kind of [/^rung-/,/^cup-/])assert.ok([...events].some(id=>kind.test(id)),kind+' never came up')
  const end=sagaPath(storyBook.map(c=>c.id),atlasIds,neonPlaces,['all'])
  const after=(book:(id:string)=>boolean)=>offered(shelfCards(state({completed:storyBook.map(c=>c.id),stamps:atlasIds,lit:neonPlaces,path:end,book:{done:book,part:()=>0}})),end)
  assert.equal(after(id=>id==='moka').card,'mission-lopapeysan')
  assert.deepEqual(after(()=>true),{})
})

// The buttons as the page draws them, not as somebody remembers them.
const complete=shelfCards(state({missions:missions.some(c=>c.id==='moka')?missions:[...missions,{...missions[0],id:'moka'} as MissionCard]}))
const page=shelfPage({cards:complete,current:'story-0',doors:'<button data-act="ladder"></button><button data-act="films"></button>'})
const rows=page.split('class="sh-row"').slice(1).map(r=>[...r.split('class="sa-launch"')[0].matchAll(/<button class="sh-card[^>]*data-act="([^"]+)"/g)].map(m=>m[1]))
const mast=[...page.split('class="sh-rows"')[0].matchAll(/data-act="([^"]+)"/g)].map(m=>m[1])
const map:ShelfMap={rows,mast,flip:'story-flip',step:'lever-brekka'}
function walk(from:string,keys:Nav[],on=map) {
  const memory:ShelfMemory={card:from}
  let at=from,edge:number|undefined
  for(const a of keys) {
    const m=shelfMove(on,memory,at,a)
    at=m.to;edge=m.edge;memory.column=m.column
    if(on.rows.flat().includes(at))memory.card=at
  }
  return {at,edge}
}

test('to the right goes through every card, one by one, and stands at the ends',()=>{
  const line=rows.flat(), seen=[line[0]]
  for(let i=1;i<line.length;i++)seen.push(walk(seen.at(-1)!,['right']).at)
  assert.deepEqual(seen,line)
  assert.deepEqual(walk(line.at(-1)!,['right']),{at:line.at(-1),edge:1})
  assert.deepEqual(walk(line[0],['left']),{at:line[0],edge:-1})
  assert.equal(walk(line[10],['left']).at,line[9],'from the start of a shelf to the end of the one above')
})
test('up and down keep the column he set out from',()=>{
  assert.equal(walk(rows[0][9],['down']).at,rows[1][8])
  assert.equal(walk(rows[0][9],['down','down','down']).at,rows[3][7])
  assert.equal(walk(rows[0][9],['down','down','down','up','up','up']).at,rows[0][9])
  assert.equal(walk(rows[0][9],['down','left','up']).at,rows[0][7],'sideways is a new column')
  assert.equal(walk(rows[0][4],['up']).at,'story-flip')
  assert.equal(walk(rows[0][4],['up','right','right','right','right','down']).at,rows[0][4])
  assert.deepEqual(['left','right'].map(a=>walk(rows[0][4],['up',a as Nav]).at),['back','garage'])
  assert.equal(walk(rows[3][2],['down']).at,'lever-brekka')
  assert.equal(walk(rows[3][2],['down','up']).at,rows[3][2])
  assert.equal(walk(rows[3][2],['down'],{...map,step:undefined}).at,rows[3][2])
})
test('whatever card he stands on, everything is four arrows away, with the column he set out from',()=>{
  let starts=0
  for(const across of [undefined,3])for(const moka of [true,false])for(const films of [true,false])for(const step of [undefined,'lever-brekka']) {
    const on:ShelfMap={flip:'story-flip',step,mast:mast.filter(a=>films||a!=='films'),rows:seenRows(rows.map(r=>r.filter(a=>moka||a!=='mission-moka')),across)}
    const cards=on.rows.flat(), all=[...cards,...on.mast,...step?[step]:[]].sort()
    for(const from of cards) {
      starts++
      const seen=new Set<string>(), open:[string,ShelfMemory][]=[[from,{card:from}]], reached=new Set<string>()
      for(const [at,memory] of open) {
        const name=[at,memory.card,memory.column].join()
        if(seen.has(name))continue
        seen.add(name);reached.add(at)
        for(const a of ['left','right','up','down'] as const) {
          const {to,column}=shelfMove(on,memory,at,a)
          open.push([to,{card:cards.includes(to)?to:memory.card,column}])
        }
      }
      assert.deepEqual([...reached].sort(),all,[from,across,moka,films,step].join())
    }
  }
  assert.equal(starts,8*(36+35))
})
test('from every card everything on the screen can be reached with four arrows',()=>{
  for(const across of [undefined,3]) {
    const on={...map,rows:seenRows(rows,across)}, all=[...rows.flat(),...mast,'lever-brekka']
    const reached=new Set(['story-0'])
    for(const from of reached)for(const a of ['left','right','up','down'] as const)reached.add(shelfMove(on,{card:rows.flat().includes(from)?from:'story-0'},from,a).to)
    assert.deepEqual([...reached].sort(),[...all].sort())
  }
  const upright=seenRows(rows,3)
  assert.deepEqual(upright.map(r=>r.length),[3,3,3,1,3,3,3,3,3,3,3,3,2])
  assert.equal(walk(rows[0][8],['down','down'],{...map,rows:upright}).at,rows[1][2])
})

test('four shelves of ten stand between the bar and the panel on every screen, and nothing scrolls',()=>{
  const css=readFileSync(new URL('../src/shelf/shelf.css',import.meta.url),'utf8')
  assert.match(css,/--w:min\(8\.6vw,14\.3vh\);--h:min\(calc\(var\(--w\) \* 1\.1\),13vh\);--gap:\.9vw/)
  const size=(w:number,h:number)=>{const c=Math.min(.086*w,.143*h);return [c,Math.min(1.1*c,.13*h)]}
  assert.deepEqual([[1512,982],[1920,1080],[1024,800]].map(([w,h])=>size(w,h).map(Math.round)),[[130,128],[154,140],[88,97]])
  for(const [w,h] of [[1512,982],[1920,1080],[1024,800],[1024,768],[1280,720],[3024,1964],[2560,1080]]) {
    const [cw,ch]=size(w,h), row=10*cw+9*.009*w
    assert.ok(row<=w*.985,w+' × '+h+': '+row)
    assert.ok(.03*h+ch+.006*h<=.178*h,'a shelf holds its cards')
    // The outermost ones grow when they are in focus, and stay on the screen.
    assert.ok((w-row)/2-.14*cw>=-.01*w,w+' × '+h+' at the edge')
  }
  assert.ok(12.5+4*17.8<=84.5)
})

test('no adventure climbs a scale of chimes, and no word is thrown over the hero',()=>{
  const src=new URL('../src/',import.meta.url), found:string[]=[]
  // The others join this list as their lanes come in.
  const files=[...['kassabill','motokross','fjallaskutl','thvottur-brekka','thvottur-fjos','dilkar','kastalinn'].flatMap(m=>readdirSync(new URL('missions/'+m+'/',src)).map(f=>'missions/'+m+'/'+f)),...readdirSync(src).filter(f=>/^mission-.*\.ts$/.test(f))].filter(f=>f.endsWith('.ts'))
  for(const f of files)for(const [i,line] of readFileSync(new URL(f,src),'utf8').split('\n').entries()) {
    for(const m of line.matchAll(/chime\??\.?\(([^;]*)/g))if(/\*|\+this\.|Math\.random/.test(m[1]))found.push(f+':'+(i+1))
    if(/\bshout\(|hud\.pop\(/.test(line))found.push(f+':'+(i+1))
  }
  assert.deepEqual(found,[])
})

test('the cards that are walked are the ones that are drawn, with the doors in the top bar',()=>{
  assert.deepEqual(rows.flat(),complete.map(c=>c.act))
  assert.deepEqual(mast,['back','story-flip','garage','ladder','films'])
})
test('the map says the same place and the same word as the card',t=>both(t,lang=>{
  const cards=shelfCards(state({halfway:['christmas','quad'],stop:'Ástún',stamps:['quad']})), on=lang==='is'?'Halda áfram':'Continue', anew=lang==='is'?'Spila':'Play'
  const html=storyAtlas('christmas',['quad'],0,undefined,undefined,tallyOf(cards),cards)
  for(const id of atlasIds.filter(id=>id!=='year')) {
    const card=cards.find(c=>c.act==='atlas-'+id)!, note=html.split('data-preview="'+id+'"')[1].split('</div>')[0]
    assert.ok(html.includes('data-marker="'+id+'" aria-label="'+card.label+'"'),id)
    assert.ok(html.includes('data-go="'+goText(card)+'" data-preview="'+id+'"'),id)
    assert.match(note,new RegExp('class="sa-site">'+card.site),id)
  }
  assert.match(html.split('data-preview="christmas"')[1].split('</div>')[0],/sa-site">Ástún</)
  assert.match(html,new RegExp('class="sa-go"[^]*<span>'+on+'</span></button>'))
  assert.match(storyAtlas('kubb',[],0,undefined,undefined,undefined,cards),new RegExp('class="sa-go"[^]*<span>'+anew+'</span></button>'))
  // And the word goes along when another pin is chosen.
  const word={textContent:''}, notes=['christmas','kubb'].map(id=>({hidden:true,dataset:{preview:id,go:goText(cards.find(c=>c.act==='atlas-'+id))}}))
  const pins=['christmas','kubb'].map(id=>({dataset:{marker:id},tabIndex:0,setAttribute(){}})), heard=new Map<string,(e:unknown)=>void>()
  const sheet={classList:{toggle(){}},addEventListener:(name:string,f:(e:unknown)=>void)=>heard.set(name,f),removeEventListener(){},
    querySelectorAll:(s:string)=>s==='.sa-pin'?pins:notes,
    querySelector:(s:string)=>s==='.sa-lever'?null:s==='.sa-go'?{querySelector:()=>word,addEventListener(){}}:s==='.sa-drive'?{setAttribute(){}}:pins[0]}
  const page=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{configurable:true,value:globalThis})
  try {
    mountStoryAtlas({querySelector:()=>sheet} as unknown as HTMLElement)
    for(const [i,said] of [[0,on],[1,anew],[0,on]] as const) {
      heard.get('focusin')!({target:{closest:()=>pins[i]}})
      assert.equal(word.textContent,said);assert.deepEqual(notes.map(n=>n.hidden),[i!==0,i!==1])
    }
  } finally {if(page)Object.defineProperty(globalThis,'window',page);else Reflect.deleteProperty(globalThis,'window')}
}))
test('what is played from Home is where the shelf opens the next time, without a new start',()=>{
  const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8')
  assert.match(main,/const stood=film\?undefined:playedCard\(\)\n[^\n]*\n\s*if\(stood\)\{journey\.played\(stood\);shelfAt=stood\}/)
  assert.match(main,/const current=known\?\?card\?\?there\(shelfAt\)\?\?there\(journey\.card\)/)
  // The two halves of the map come from the same cards.
  assert.match(main,/storyAtlas\([^\n]*tallyOf\(cards\),cards\)/)
})
test('what was left in the middle goes on from there: the digger, the hut and the submarine keep their own place',t=>{
  const store=new Map<string,string>(), original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const page=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{configurable:true,value:globalThis})
  t.after(()=>{if(page)Object.defineProperty(globalThis,'window',page);else delete (globalThis as {window?:unknown}).window})
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v)},removeItem:(k:string)=>{store.delete(k)}}})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete (globalThis as {localStorage?:unknown}).localStorage})
  assert.deepEqual(halfway(),[])
  store.set('sandur.bakery.v4',JSON.stringify({v:4,part:'fry',tops:[],far:0}))
  store.set('sandur.grafa.v1',JSON.stringify({loads:2,done:true}))
  store.set('sandur.kastalinn.v1',JSON.stringify({part:3,colour:1,done:false}))
  store.set('sandur.jolakafbatur.v1',JSON.stringify({part:2,given:false}))
  assert.deepEqual(halfway(),['bakery','grafa','kastalinn','jolakafbatur'])
  setLanguage('is')
  // As the game itself writes them, one after the other: nothing of it is made up here.
  const keep=(proto:object,name:string,self:object,...args:unknown[])=>(proto as Record<string,(...a:unknown[])=>void>)[name].call({store:globalThis.localStorage,...self},...args)
  const at={target:1,score:0,best:0}
  for(const [id,write] of [
    ['christmas',()=>keep(ChristmasDrive.prototype,'save',{leg:2,target:0,phase:'drive',earned:0})],
    ['roadworks',()=>saveRoadworks({completed:false,active:true,step:1})],
    ['shepherd',()=>keep(ShepherdPlay.prototype,'save',{phase:'drive',part:2,journal:{completed:false}})],
    ['fishing',()=>keep(Fishing.prototype,'save',{},1)],
    ['birds',()=>(new WildlifePlay(false) as unknown as {save(n:number):void}).save(1)],
    ['kubb',()=>keep(KubbMatch.prototype,'save',{score:100*king+300,best:0},1)],
    ['plough',()=>keep(PloughPlay.prototype,'keep',{},300)],
    ...(['quad','six','sled'] as const).map(kind=>[kind,()=>keep(TrailDrive.prototype,'save',{...at,kind})] as const),
    ...(['heli','plane','haywing'] as const).map(id=>[id,()=>keep(FlightPlay.prototype,'save',{...at,id,phase:'drive',progress:0,queued:false,journal:{active:null,best:0,completed:0}})] as const),
  ] as const) {
    assert.ok(!halfway().includes(id),id+' has not begun')
    write()
    assert.ok(halfway().includes(id),id+' goes on from where they were')
  }
  assert.equal(christmasStop(),'Ástún')
  const cards=shelfCards(state({halfway:halfway(),stop:christmasStop(),stamps:['quad'],book:{done:id=>id==='grafa',part:()=>0}}))
  for(const id of halfway()) {
    const c=cards.find(c=>c.id===id)!
    assert.ok(c.resume,id);assert.match(c.label,/Halda áfram$/,id)
    assert.equal(/ · Lokið · Halda áfram$/.test(c.label),c.done,id+' says both when both are so')
  }
  assert.deepEqual(cards.filter(c=>c.done).map(c=>c.id).sort(),['grafa','quad'])
  assert.equal(cards.filter(c=>c.resume).length,17)
  assert.match(cards.find(c=>c.id==='christmas')!.label,/ · Ástún · /)
  assert.match(shelfCards(state()).find(c=>c.id==='christmas')!.label,/ · Hraun · /)
  // The beginning of the trip is no place to go on from.
  store.set('sandur.jolakafbatur.v1',JSON.stringify({part:1,given:true}))
  assert.ok(!halfway().includes('jolakafbatur'))
})
