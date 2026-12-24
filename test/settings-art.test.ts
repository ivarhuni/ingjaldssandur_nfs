import assert from 'node:assert/strict'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { readProfile, type Profile } from '../src/profile'
import { illustrateSettings, settingAnswer, settingIndicator, settingPicture, splitSeats, type SettingName } from '../src/settings-art'
import { splitChoices } from '../src/split-layout'
import { splitTurn } from '../src/split-layout-art'

const rows:SettingName[]=['controls','level','assist','gearbox','camera','split-layout','motion','quality','title-season',
  'master','music','sfx','language','playlist','credits']

test('each setting has a distinct picture, separate from the accessible button text',t=>{
  const p=readProfile(null)
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  setLanguage('is')
  const pictures=rows.map(name=>settingPicture(name,p))
  assert.equal(new Set(pictures).size,rows.length)
  setLanguage('en')
  for(const [i,name] of rows.entries()) {
    const art=settingPicture(name,p)
    assert.match(art,/^<svg .*aria-hidden="true" focusable="false"/)
    assert.doesNotMatch(art,/undefined|NaN|<text|<title|href=|url\(/)
    assert.equal(art===pictures[i],name!=='language',name)
  }
})

test('a listener can distinguish silence and see each five percent volume change',()=>{
  const p=readProfile(null)
  for(const name of ['master','music','sfx'] as const) {
    const silent=settingPicture(name,{...p,[name]:0})
    for(let i=0;i<=20;i++) {
      const state={...p,[name]:i/20}
      assert.equal(settingPicture(name,state)===silent,i===0,name)
      assert.ok(settingIndicator(name,state).includes('--volume:'+i*5+'%'),name)
    }
  }
})

test('camera, gearbox, steering help, effects and opponent changes give a visual response',()=>{
  const p=readProfile(null)
  for(const name of ['assist','motion'] as const) {
    for(const on of [true,false])
      assert.ok(settingIndicator(name,{...p,[name]:on}).includes('data-on="'+on+'"'))
  }
  for(const [i,level] of (['rookie','club','pro'] as const).entries())
    assert.ok(settingIndicator('level',{...p,level}).includes('data-count="'+(i+1)+'"'))
  assert.equal(new Set([0,1,2,3].map(camera=>settingPicture('camera',{...p,camera}))).size,4)
  assert.notEqual(settingPicture('gearbox',{...p,manual:false}),settingPicture('gearbox',{...p,manual:true}))
})

// Each picture ends on the still of its value, so every value needs its own still.
test('every value of a changing row has its own still picture',()=>{
  const p=readProfile(null)
  const values:[SettingName,Partial<Profile>[]][]=[
    ['level',[{level:'rookie'},{level:'club'},{level:'pro'}]],
    ['assist',[{assist:false},{assist:true}]],
    ['gearbox',[{manual:false},{manual:true}]],
    ['camera',[{camera:0},{camera:1},{camera:2},{camera:3}]],
    ['split-layout',[{split:'side'},{split:'stack'},{split:'dynamic'}]],
    ['motion',[{motion:false},{motion:true}]],
    ['quality',[{quality:'low'},{quality:'medium'},{quality:'high'}]],
    ['title-season',[{titleSeason:'auto'},{titleSeason:'spring'},{titleSeason:'summer'},{titleSeason:'autumn'},{titleSeason:'winter'}]],
  ]
  for(const [name,states] of values)
    assert.equal(new Set(states.map(s=>settingPicture(name,{...p,...s}))).size,states.length,name)
  // The rival cars line up one, two or three.
  for(const [n,level] of (['rookie','club','pro'] as const).entries())
    assert.equal((settingPicture('level',{...p,level}).match(/data-rival=/g)??[]).length,n+1)
  // The gloves hold the wheel only with corner assist on.
  assert.match(settingPicture('assist',{...p,assist:true}),/class="hand"/)
  assert.doesNotMatch(settingPicture('assist',{...p,assist:false}),/class="hand"/)
  // Graphics sparkles few, some, many.
  const sparkles=(quality:Profile['quality'])=>(settingPicture('quality',{...p,quality}).match(/class="sparkle"/g)??[]).length
  assert.ok(sparkles('low')<sparkles('medium') && sparkles('medium')<sparkles('high'))
  assert.equal(sparkles('performance'),sparkles('low'))
})

// The split row turns between the split lane's three pictures: the halves turn
// by splitTurn and each car drives from the seat the old picture drew.
test('the split row knows where each layout seats the two cars and how far the halves turn',()=>{
  const p=readProfile(null)
  const seats=splitChoices.map(split=>splitSeats(split))
  for(const [i,split] of splitChoices.entries()) {
    assert.equal(seats[i].length,2,split)
    for(const seat of seats[i]) assert.ok([seat.x,seat.y,seat.s].every(Number.isFinite) && seat.s>0,split)
    assert.match(settingPicture('split-layout',{...p,split}),new RegExp('class="split-turn" style="rotate:'+splitTurn[split]+'deg"'))
  }
  assert.equal(new Set(seats.map(s=>JSON.stringify(s))).size,3)
  assert.equal(new Set(Object.values(splitTurn)).size,3)
})

test('the season picture is Brekka performing its season',()=>{
  const p=readProfile(null)
  const marks={spring:'bloom',summer:'sun',autumn:'leaf',winter:'flake'} as const
  for(const [season,mark] of Object.entries(marks)) {
    const art=settingPicture('title-season',{...p,titleSeason:season as Profile['titleSeason']})
    assert.match(art,new RegExp('class="'+mark+'"'),season)
    for(const other of Object.values(marks)) if(other!==mark) assert.doesNotMatch(art,new RegExp('class="'+other+'"'),season)
    // White walls and the green hipped roof.
    assert.ok(art.includes('#3c9a4c') && art.includes('M21 36h38v21H21Z'),season)
    assert.doesNotMatch(art,/auto-badge/)
  }
  assert.match(settingPicture('title-season',p),/auto-badge/)
})

test('illustrateSettings names the cue and how strongly the car answers, for every row',()=>{
  const p=readProfile(null)
  const ui={querySelectorAll:()=>[]} as unknown as HTMLElement
  const cases:[string,Partial<Profile>,{cue:'tick'|'toggle',value:number,answer:number}|undefined][]=[
    ['master',{master:.35},{cue:'tick',value:.35,answer:.3}],
    ['music',{music:0},{cue:'tick',value:0,answer:.3}],
    ['sfx',{sfx:1},{cue:'tick',value:1,answer:.3}],
    ['assist',{assist:true},{cue:'toggle',value:1,answer:.6}],
    ['assist',{assist:false},{cue:'toggle',value:0,answer:.6}],
    ['motion',{motion:false},{cue:'toggle',value:0,answer:.6}],
    ['gearbox',{manual:true},{cue:'toggle',value:1,answer:.6}],
    ['gearbox',{manual:false},{cue:'toggle',value:0,answer:.6}],
    ['level',{level:'rookie'},{cue:'tick',value:0,answer:.45}],
    ['level',{level:'club'},{cue:'tick',value:.5,answer:.45}],
    ['level',{level:'pro'},{cue:'tick',value:1,answer:.45}],
    ['camera',{camera:0},{cue:'tick',value:0,answer:.45}],
    ['camera',{camera:3},{cue:'tick',value:1,answer:.45}],
    ['split-layout',{split:'side'},{cue:'tick',value:0,answer:.45}],
    ['split-layout',{split:'stack'},{cue:'tick',value:.5,answer:.45}],
    ['split-layout',{split:'dynamic'},{cue:'tick',value:1,answer:.45}],
    ['title-season',{titleSeason:'auto'},{cue:'tick',value:0,answer:.6}],
    ['title-season',{titleSeason:'autumn'},{cue:'tick',value:.75,answer:.6}],
    ['title-season',{titleSeason:'winter'},{cue:'tick',value:1,answer:.6}],
    ['controls',{},undefined],['quality',{},undefined],['playlist',{},undefined],['credits',{},undefined],['language',{},undefined],
  ]
  for(const [name,state,expected] of cases) {
    assert.deepEqual(settingAnswer(name,{...p,...state}),expected,name)
    assert.deepEqual(illustrateSettings(ui,{...p,...state},name,1),expected,name)
  }
  assert.equal(illustrateSettings(ui,p),undefined)
})
