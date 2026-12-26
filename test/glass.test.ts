import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import type { FieldContext } from '../src/field'
import { GlassKey, GlassPlate, GlassStrip, GoKey, GoSign, KeySign, keyMarkup, MateKey, mostPips, PairKey, patience, plateRow, stripTitle } from '../src/glass'
import { isIcelandic, setLanguage } from '../src/i18n'
import { MissionGuide, type GuideStep } from '../src/mission-guide'
import { kitHouse, type HouseOptions } from '../src/mission-house'
import { MissionKit } from '../src/mission-kit'
import type { MissionCard } from '../src/missions/mission'
import { atlasIds, stripName } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { storyVoiceClips } from '../src/story-voices'
import { miniDocument, shownText } from './mini-dom'

const step=.05
const run=(seconds:number,each:(dt:number)=>unknown)=>{for(let i=0;i<Math.round(seconds/step);i++)each(step)}

test('the key that makes it go leaves after two seconds of rolling, and is back after six of nothing',()=>{
  const sign=new GoSign()
  sign.frame(step,true,false,false)
  assert.ok(sign.shown,'from the first moment')
  run(3,dt=>sign.frame(dt,true,true,true))
  assert.ok(!sign.shown,'he knows it now')
  run(patience-.2,dt=>sign.frame(dt,true,false,false))
  assert.ok(!sign.shown,'he may stand still for a while')
  // It was learnt once, and that must not keep the clock at nothing for ever.
  run(.4,dt=>sign.frame(dt,true,false,false))
  assert.ok(sign.shown&&sign.late,'he has stood for six seconds, and a hand shows it')
  sign.frame(step,true,true,true)
  assert.ok(!sign.shown,'and it goes with the first press')
  run(20,dt=>sign.frame(dt,false,false,false))
  assert.ok(!sign.shown,'never where there is no road to drive')
})

test('what the game drives by itself teaches nobody: the key stays with the hand until he touches it',()=>{
  const sign=new GoSign()
  run(40,dt=>{sign.frame(dt,true,false,true);assert.ok(sign.shown)})
  assert.ok(sign.late)
  sign.frame(step,true,true,true)
  assert.ok(!sign.shown,'his own hand')
  run(patience-.2,dt=>{sign.frame(dt,true,false,true);assert.ok(!sign.shown)})
  run(.4,dt=>sign.frame(dt,true,false,true))
  assert.ok(sign.shown&&sign.late,'six seconds after he let go')
})

test('any other key stays until it has worked once, and what others do is not his waiting',()=>{
  const sign=new KeySign()
  run(9,dt=>sign.frame(dt,true,false,false))
  assert.ok(sign.shown&&sign.late)
  sign.frame(step,true,true,true)
  run(5,dt=>sign.frame(dt,true,false,false))
  assert.ok(!sign.shown)
  run(20,dt=>sign.frame(dt,false,false,false))
  run(.8,dt=>sign.frame(dt,true,false,false))
  assert.ok(!sign.shown,'the neighbours threw for twenty seconds')
  run(.4,dt=>sign.frame(dt,true,false,false))
  assert.ok(sign.shown)
})

test('a strip has a picture, three words at most and five pips at most, or one bar',t=>{
  const body=miniDocument(t),strip=new GlassStrip(body as unknown as HTMLElement,{picture:'<circle r="4"/>',title:'Baka lummur í Ástúni',steps:4})
  assert.deepEqual(shownText(body),[],'a longer name stays away')
  assert.equal(stripTitle('Taktu eftir lömbunum í brekkunni'),'')
  strip.title('Ljósin á Sæbóli')
  assert.deepEqual(shownText(body),['Ljósin á Sæbóli'])
  const pips=()=>body.querySelector('.glass-pips')!
  strip.steps(2,4,.5)
  assert.deepEqual([pips().children.length,body.querySelectorAll('[data-done]').length,pips().children[2].style['--part']],[4,2,'0.5'])
  for(const [done,total,part,filled] of [[3,mostPips+1,0,'0.5'],[0,1,.4,'0.4'],[9,9,0,'1']] as const) {
    strip.steps(done,total,part)
    assert.equal(pips().children.length,1,total+' things are one bar')
    assert.equal(body.querySelector('.glass-bar')!.style['--part'],filled)
  }
  assert.equal(pips().getAttribute('aria-label'),'9 / 9')
})

test('the plate has a face and one line',t=>{
  const body=miniDocument(t),plate=new GlassPlate(body as unknown as HTMLElement)
  assert.ok(!plate.showing)
  plate.tell('betty','Er allt í lagi?')
  assert.ok(plate.showing)
  assert.deepEqual(shownText(body),['Er allt í lagi?'])
  plate.tell('betty','x'.repeat(49),{radio:true,named:true})
  assert.ok(body.querySelector('.handset'))
  // One row while it is short, then two that are alike and never three on a plate of 30 % of the width.
  assert.deepEqual([12,32,33,48,60].map(n=>plateRow('x'.repeat(n))),[14,34,24,29,35])
  plate.hide()
  assert.ok(!plate.showing)
})

test('one has a key in the middle, two have one each on either side of it',t=>{
  const body=miniDocument(t)
  let pair=false
  const other={steer:0,throttle:0,brake:0}
  let sticks:Record<string,string>={driver:'LS',helper:'LS'}
  const ctx={hint:(key:string,seat?:string)=>key==='steer'&&seat?sticks[seat]:key[0]+(seat?.[0]??''),pedals:()=>pair?[false,false]:undefined,second:()=>pair?other:undefined} as unknown as FieldContext
  const parent=body as unknown as HTMLElement
  const seen=()=>body.querySelectorAll('.glass-key').filter(key=>!key.hidden).map(key=>key.querySelector('kbd')!.textContent+':'+(key.dataset.seat??''))
  // What a mission asks for is for both, unless it says whose it is.
  const guide=new MissionGuide(body as unknown as HTMLElement,{...ctx,root:{add(){}}} as unknown as FieldContext)
  const asks=(id:string,wish:GuideStep)=>{guide.step(id,wish);guide.frame(step,true);return seen()}
  assert.deepEqual(asks('a',{key:'left',press:'tap'}),['◀:'])
  pair=true
  assert.deepEqual(asks('b',{key:'right',press:'tap'}),['▶:driver','▶:helper'])
  // At one keyboard each has his own letters or arrows.
  sticks={driver:'A / D',helper:'← / →'}
  assert.deepEqual(asks('b2',{key:'left',press:'tap'}),['A:driver','←:helper'])
  assert.deepEqual(asks('b3',{key:'right',press:'tap'}),['D:driver','→:helper'])
  assert.deepEqual(asks('b4',{key:'steer',press:'tap'}),['A D:driver','← →:helper'])
  assert.deepEqual(asks('c',{key:'throttle'}),['td:driver','th:helper'])
  assert.deepEqual(asks('d',{key:'throttle',seat:'driver'}),['td:driver'])
  assert.deepEqual(asks('e',{key:'item',seat:'helper'}),['ih:helper'])
  guide.clear()
  assert.deepEqual(seen(),[])
  pair=false
  const both=new PairKey(parent,ctx)
  both.frame(step,true,false,false)
  assert.deepEqual(seen(),['t:'])
  pair=true
  both.frame(step,true,false,false)
  assert.deepEqual(seen(),['td:driver','th:helper'])
  both.dispose()
  const go=new GoKey(parent,ctx),mate=new MateKey(parent,ctx,'<svg></svg>')
  go.frame(step,true,false,false);mate.frame(step,true,false)
  assert.deepEqual(seen(),['t:driver','ih:helper'])
  pair=false
  go.frame(step,true,false,false);mate.frame(step,true,false)
  assert.deepEqual(seen(),['t:'])
})

// What a mission's strip says, read from the glass: test/strip-way.test.ts.
test('a kit without a picture has no glass',t=>{
  const body=miniDocument(t),house={id:'x',title:'Þvottur á Brekku',picture:'<path d="M0 0"/>',feast:false}
  const ctx={hud:body,root:{add(){},children:[]},draw(){}} as unknown as FieldContext
  const bare=new MissionKit(ctx,house)
  bare.steps(1,3)
  assert.equal(body.querySelector('.glass-strip'),null,'no picture, no glass')
})

test('no mission has a strip without a name, in either language',async t=>{
  const language=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(language))
  // A name of its own for the strip, for a mission whose own name is longer.
  const own=(text:string)=>[...text.matchAll(/steps(?:\?\.)?\(.*title:\s*tr\('([^']+)',\s*'([^']+)'\)/g)].flatMap(m=>[m[1],m[2]])
  for(const name of files.filter(name=>/^missions\/[\w-]+\/card\.ts$/.test(name))) {
    const {card}=await import('../src/'+name) as {card:{title():string}}
    const short=files.filter(f=>f.startsWith(name.slice(0,-7))&&f.endsWith('.ts')).flatMap(f=>own(read(f)))
    for(const text of short)assert.equal(stripTitle(text),text)
    if(!short.length)for(const lang of ['is','en'] as const) {setLanguage(lang);assert.ok(stripTitle(card.title()),name+' '+card.title())}
  }
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const chapter of storyBook)assert.ok(stripTitle(chapter.strip??chapter.title),chapter.title)
    for(const id of atlasIds)assert.ok(stripTitle(stripName(id)),lang+' '+id)
  }
  const lummur=own(read('bakery.ts'))
  assert.equal(lummur.length,2)
  for(const text of lummur)assert.equal(stripTitle(text),text)
})

test('whoever pauses before anybody has spoken reads what is to be done',async()=>{
  const words=(what:object)=>kitHouse({stage:{},audio:{},...what} as unknown as HouseOptions).errand
  for(const id of atlasIds)if(id!=='year')assert.ok(words({id}),id)
  for(const name of files.filter(name=>/^missions\/[\w-]+\/card\.ts$/.test(name))) {
    const {card}=await import('../src/'+name) as {card:MissionCard}
    // A sentence, not only the names of two places.
    assert.match(words({id:'year',card})!,/^\S+ [a-záðéíóúýþæö]/,name)
  }
})

const source=new URL('../src/',import.meta.url)
const files=(readdirSync(source,{recursive:true}) as string[]).filter(name=>/\.(ts|css)$/.test(name))
const read=(name:string)=>readFileSync(new URL(name,source),'utf8')
test('nobody draws a strip, a plate or a key of his own beside the one of glass.ts',()=>{
  // The race, the arena and the three flights: the first two have their own glass, and the flights are handed over.
  const old=/\.kit-sign\b|\b(kit-strip|kit-host|key-sign|visit-(?:strip|plate|key)|trail-(?:key|hand|pips|bar)|story-(?:task|compass|assist|speed)|kb-(?:hint|map|tag)|mx-laps|fs-way|flock-(?:board|second|way)|valley-target|fish-(?:strip|key))\b/
  for(const name of files)assert.equal(read(name).match(old)?.[0],undefined,name)
  for(const name of files)if(name!=='glass.ts')assert.doesNotMatch(read(name),/class="?'?glass-(strip|plate|key)/,name)
  assert.match(keyMarkup(),/^<div class="glass-key"/)
  assert.equal(new Set(files.filter(name=>/^\.glass-key\s*\{/m.test(read(name)))).size,1)
})

test('what is on the glass keeps to its size: strip 320 by 72, key 72, low above the edge',()=>{
  const css=read('glass.css')
  assert.match(css,/--gp:min\(\.0926vh,\.0521vw\)/)
  assert.match(css,/height:max\(44px,calc\(72\*var\(--gp\)\)\);max-width:max\(196px,calc\(320\*var\(--gp\)\)\)/)
  assert.match(css,/\.glass-key \{left:50%;bottom:5\.5vh;/,'under the bumper, the baler and the wheels, not on them')
  assert.doesNotMatch(css,/\.race-hud \.glass-key/,'the race has no place of its own')
  // What only the driver does has the middle, where nothing of his stands.
  assert.match(css,/\.glass-key\[data-seat=driver\]:has\(~\.glass-key\[data-seat=helper\]\)/)
  assert.match(css,/min-width:max\(44px,calc\(72\*var\(--gp\)\)\);height:max\(44px,calc\(72\*var\(--gp\)\)\)/)
  // It leaves half a second after the voice, and nothing on the glass stands over it.
  assert.ok(Object.keys(storyVoiceClips).length>100)
})
