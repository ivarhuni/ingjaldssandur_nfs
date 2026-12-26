import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { DriverDraft, driverById, readDriver } from '../src/drivers'
import { setLanguage } from '../src/i18n'
import { familyFigure } from '../src/family-figures'
import { StorySeatHud, StorySeatMemory, changeStorySeats, initialStorySeats, storySeatSave, storySetup } from '../src/story-seats'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn, visibleText } from './visible-text'

test('what starts from Home without asking is for one, though two were chosen before',()=>{
  const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8')
  assert.match(main.slice(main.indexOf('function home('),main.indexOf('const menu=homeMenu(')),/\n  seats=seatMemory\.read\(driver\)\n  swapped=false\n/)
  let kept:string|null=null
  const memory=new StorySeatMemory(()=>({getItem:()=>kept,setItem:(_,s)=>{kept=s}})), driver=driverById('aron')
  const seats=memory.read(driver)
  seats.players=2;memory.confirm(seats)
  assert.equal(memory.read(driver).players,1)
})
test('only Jói and Aron take seats, with P1 driving and the other helping in co-op',()=>{
  const seats=initialStorySeats(driverById('joi'))
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    seats.players=1
    changeStorySeats(seats,'story-joi')
    const solo=storySetup(seats,false)
    // The player count is its own step before this screen.
    assert.deepEqual(Array.from(solo.matchAll(/data-act="([^"]+)"/g),match=>match[1]),
      ['story-joi','story-aron','story-plate','story-continue'])
    // Both stand there from top to toe, and the wheel is in the hands of the one who drives.
    assert.ok(solo.includes(familyFigure('joi',true)))
    assert.ok(solo.includes(familyFigure('aron',false)))
    assert.ok(solo.includes(lang==='is'?'Ævintýrin':'The adventures'))
    assert.doesNotMatch(solo,/P2|seats-motion|story-voice|data-words/)
    assert.match(solo,/Jói Afi · P1/)
    assert.equal(changeStorySeats(seats,'story-pair'),false)
    seats.players=2
    assert.equal(changeStorySeats(seats,'story-aron'),true)
    const pair=storySetup(seats,true)
    assert.ok(pair.includes(familyFigure('aron',true)))
    assert.ok(pair.includes(familyFigure('joi',false)))
    assert.match(pair,/seats-motion/)
    assert.ok(pair.includes(lang==='is'?'Aron Máni · P1 · Keyrir':'Aron Máni · P1 · Drives'))
    assert.ok(pair.includes(lang==='is'?'Jói Afi · P2 · Hjálpar':'Jói Afi · P2 · Helps'))
    assert.match(pair,/data-act="story-aron" aria-pressed="true"/)
    assert.equal(seats.plate,'Aron Máni')
    assert.equal(changeStorySeats(seats,'story-continue'),false)
  }
})

test('story seats reject bad storage and keep keyboard lettering through a seat change',()=>{
  for(const saved of [undefined,null,[],5,{first:'mundi',players:3,plate:'<img src=x>'}]) {
    const seats=initialStorySeats({id:'aron',plate:'<svg>'},saved)
    assert.equal(seats.first,'aron')
    assert.equal(seats.plate,'Aron Máni')
    assert.equal(seats.players,1)
    assert.doesNotMatch(storySetup(seats,false),/<img src=x>/)
  }
  const seats=initialStorySeats({id:'siggi',plate:'Sæból 624'},{first:'aron',players:2,plate:'Áin 5'})
  assert.equal(seats.first,'aron')
  // A count stored by an earlier version never preselects two players.
  assert.equal(seats.players,1)
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-joi')
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-plate')
  changeStorySeats(seats,'story-plate',-1)
  assert.equal(seats.plate,'Áin 5')
  changeStorySeats(seats,'story-plate',-1)
  assert.equal(seats.plate,'Sæból 624')
})

test('plate arrows visit every family inscription and return to the exact personal spelling',()=>{
  for(const plate of ['Aron Máni','Ívar 624','ÞAUM']) {
    const seats=initialStorySeats({id:'aron',plate})
    const options=new DriverDraft({id:seats.first,plate}).options
    const seen=new Set<string>()
    for(let i=0;i<options.length;i++) {
      seen.add(seats.plate)
      changeStorySeats(seats,'story-plate')
    }
    assert.deepEqual(seen,new Set(options))
    assert.equal(seats.plate,plate)
    changeStorySeats(seats,'story-plate',-1)
    assert.notEqual(seats.plate,plate)
    changeStorySeats(seats,'story-plate',1)
    assert.equal(seats.plate,plate)
  }
})

test('the original family plate migrates in either seat while custom lettering and the passenger survive',()=>{
  const seats=initialStorySeats({id:'joi',plate:'Jói á Brekku'},{players:2,first:'aron',plate:'Jói á Brekku'})
  assert.equal(seats.players,1)
  assert.equal(seats.first,'aron')
  assert.equal(seats.plate,'Jói Afi')
  assert.equal(seats.savedPlate,'Jói Afi')
  assert.equal(initialStorySeats({id:'joi',plate:'JÓI Á BREKKU'}).plate,'JÓI Á BREKKU')
  assert.equal(initialStorySeats(driverById('joi'),{plate:'Brekka 03'}).plate,'Brekka 03')
})

test('a new story pairs Aron with Jói and restores explicit seats independent of the plate',()=>{
  const seats=initialStorySeats(readDriver(null))
  assert.equal(seats.first,'aron')
  assert.equal(seats.plate,'Aron Máni')
  seats.players=2
  const pair=storySetup(seats,false)
  assert.match(pair,/Aron Máni · P1/)
  assert.match(pair,/Jói Afi · P2/)
  assert.equal(initialStorySeats({id:'joi',plate:'Aron Máni'}).first,'joi')
  assert.equal(initialStorySeats({id:'aron',plate:'Jói Afi'}).first,'aron')
  for(const id of ['eyrun','logi'] as const) {
    const driver=driverById(id)
    const first=initialStorySeats(driver)
    assert.equal(first.first,'aron')
    assert.equal(first.plate,driver.plate)
  }
  changeStorySeats(seats,'story-joi')
  const saved=JSON.parse(JSON.stringify(storySeatSave(seats)))
  // The count is chosen on every visit, so it is never stored.
  assert.deepEqual(saved,{first:'joi',plate:'Jói Afi'})
  assert.equal(initialStorySeats(readDriver(null),saved).first,'joi')
})

test('story plates migrate retired presets without losing explicitly typed matching text on reload',()=>{
  for(const [plate,replacement] of [['Mummi Bróðir','Mummi'],['Jói á Brekku','Jói Afi']]) {
    const driver=new DriverDraft(readDriver(null))
    assert.ok(driver.write(plate))
    const entered=initialStorySeats(driver.card)
    assert.equal(entered.plate,plate)
    const saved=JSON.parse(JSON.stringify(storySeatSave(entered)))
    assert.equal(saved.custom,true)
    assert.equal(initialStorySeats(readDriver(null),saved).plate,plate)
    assert.equal(initialStorySeats(driver.card,{plate}).plate,replacement)
    assert.equal(initialStorySeats(driver.card,{plate,custom:'true'}).plate,replacement)
  }
})

test('failed seat saves remember only confirmed choices until the next successful write',()=>{
  let blocked=true
  let saved=JSON.stringify({first:'aron',players:1})
  const memory=new StorySeatMemory(()=>({
    getItem:()=>saved,
    setItem:(_key:string,text:string)=>{if(blocked)throw Error('quota');saved=text},
  }))
  const driver=driverById('aron')
  const seats=memory.read(driver)
  seats.players=2
  changeStorySeats(seats,'story-joi')
  seats.plate='Jói á Brekku'
  memory.confirm(seats)
  changeStorySeats(seats,'story-aron')
  const restored=memory.read(driver)
  assert.equal(restored.players,1)
  assert.equal(restored.first,'joi')
  assert.equal(restored.plate,'Jói á Brekku')
  blocked=false
  memory.confirm(restored)
  assert.equal(JSON.parse(saved).players,undefined)
  assert.equal(JSON.parse(saved).first,'joi')
  saved=JSON.stringify({first:'aron',players:2})
  assert.equal(memory.read(driver).first,'aron')
  assert.equal(memory.read(driver).players,1)
})

const pad=(id:string,index:number)=>({id,index,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({pressed:false,value:0}))})
const inputs=(pads:ReturnType<typeof pad>[]=[])=>{
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  return input
}

test('each seat shows its own Kvitta key by its badge through a swap and a rebind, keyboard or pads',t=>{
  setLanguage('is')
  for(const pads of [[],[pad('DualSense Wireless Controller',0),pad('Nintendo Switch Pro Controller',1)]]) {
    const body=miniDocument(t)
    const input=inputs(pads)
    const pair=new StoryControls(input,'aron',true)
    // The seat HUD reads the live bindings: a rebind replaces a reset key.
    let rebound:string|undefined
    const crew={get coop(){return pair.coop},get hero(){return pair.hero},get driver(){return pair.driver},
      get helper(){return pair.helper},label:(action:Parameters<StoryControls['label']>[0],seat?:'driver'|'helper')=>
        action==='reset' && seat==='helper' && rebound || pair.label(action,seat)}
    const seats=new StorySeatHud(body as unknown as HTMLElement,crew,false)
    const keys=()=>['driver','helper'].map(seat=>body.querySelector('[data-seat-kvitta='+seat+'] kbd')!.textContent)
    // The Kvitta key sits right after its own seat's badge.
    const beside=()=>body.querySelectorAll('.seat-badge').map(b=>{
      const next=b.parent!.children[b.parent!.children.indexOf(b)+1]
      return [b.getAttribute('aria-label')!.split(' · ')[1],next.dataset.seatKvitta]
    })
    seats.update()
    const first=[pair.label('reset','driver'),pair.label('reset','helper')]
    assert.deepEqual(keys(),first)
    assert.notEqual(first[0],first[1],'the two seats have different keys')
    assert.deepEqual(beside(),[['Aron Máni','driver'],['Jói Afi','helper']])
    pair.swap()
    seats.update()
    assert.deepEqual(keys(),[first[1],first[0]],'a seat swap')
    assert.deepEqual(beside(),[['Jói Afi','driver'],['Aron Máni','helper']])
    rebound='Y'
    for(let i=0;i<30;i++)seats.update()
    assert.equal(keys()[1],'Y','a rebind')
    assert.equal(body.querySelector('[data-seat-kvitta=helper]')!.getAttribute('aria-label'),'Y · Flauta')
    seats.dispose()
    pair.dispose()
  }
})

test('the seat HUD pictures the handset exactly while a press answers the radio',t=>{
  setLanguage('is')
  const body=miniDocument(t)
  const pair=new StoryControls(inputs(),'aron',true)
  const seats=new StorySeatHud(body as unknown as HTMLElement,pair,false)
  const cues=()=>body.querySelectorAll('[data-seat-kvitta]').map(node=>node.hasAttribute('data-radio'))
  seats.update()
  assert.deepEqual(cues(),[false,false])
  for(const flag of ['data-transmitting','data-kvitta-radio']) {
    body.toggleAttribute(flag,true)
    seats.update()
    assert.deepEqual(cues(),[true,true],flag)
    assert.match(body.querySelector('[data-seat-kvitta]')!.getAttribute('aria-label')!,/Svara í talstöðina$/)
    body.toggleAttribute(flag,false)
    seats.update()
    assert.deepEqual(cues(),[false,false],flag)
  }
  seats.dispose()
  pair.dispose()
})

test('the seat badges and the seat screen show the seat as pips, never a digit',t=>{
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    for(const coop of [false,true]) {
      const body=miniDocument(t)
      const crew=new StoryControls(inputs(),'joi',coop)
      const seats=new StorySeatHud(body as unknown as HTMLElement,crew,false)
      seats.update()
      crew.swap()
      seats.update()
      assert.deepEqual(digitsIn(shownText(body)),[],lang+(coop?' pair':' alone'))
      assert.equal(body.querySelectorAll('.seat-badge .seat-pips i').length,coop?3:1)
      assert.match(body.querySelector('.seat-badge')!.getAttribute('aria-label')!,/^P[12] · /)
      seats.dispose()
      crew.dispose()
    }
    const seats=initialStorySeats(driverById('joi'))
    seats.players=2
    const html=storySetup(seats,false)
    assert.deepEqual(digitsIn(visibleText(html)),[],lang+' seat screen')
    assert.equal(html.match(/class="seat-pips"/g)?.length,2)
  }
})
