import test from 'node:test'
import assert from 'node:assert/strict'
import { cars } from '../src/cars'
import { isIcelandic, setLanguage } from '../src/i18n'
import { readProfile } from '../src/profile'
import { DriverDraft, driverById, readDriver, drivers } from '../src/drivers'
import { applyDriverPlate, plateNames, plateOptions, plateStyle, plateStyles, setPlateSeed, validPlate, validPlateStyle, withPlate } from '../src/plates'

test('fifteen local drivers have distinct names and ids, available builds and valid plates',()=>{
  assert.equal(drivers.length,15)
  assert.equal(new Set(drivers.map(d=>d.id)).size,15)
  assert.equal(new Set(drivers.map(d=>d.name)).size,15)
  assert.deepEqual(drivers.slice(-2).map(d=>[d.id,d.name,d.car]),[
    ['eyrun','Eyrún Mamma','cx30'],['logi','Logi Bróðir','lancer']
  ])
  for(const d of drivers) {
    assert.ok(cars.some(c=>c.id===d.car),d.name)
    assert.equal(driverById(d.id),d)
    assert.ok(validPlate(d.plate))
    assert.equal(d.plate,d.name)
  }
  assert.equal(driverById('joi').car,'cx30')
  assert.equal(driverById('gummi').name,'Gummi í Ástúni')
  assert.equal(driverById('aron').name,'Aron Máni')
  assert.equal(driverById('aron').car,'cx30')
  assert.equal(driverById(readDriver(null).id).car,readProfile(null).car)
  assert.equal(readProfile('{"car":"massey-max"}').car,'massey-max')
  assert.equal(driverById('brodir').name,'Mummi')
  assert.equal(driverById('sigurvins').name,'Mummi Sigurvins')
  assert.ok(!drivers.some(d=>d.name==='Kölski'))
  assert.ok(!plateOptions.includes('Kölski'))
  assert.equal(driverById('kristjan').car,'motorbike')
})

test('the two new drivers retain their own plates and localised descriptions',t=>{
  const before=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(before))
  const draft=new DriverDraft(readDriver(null))
  for(const id of ['eyrun','logi'] as const) {
    const driver=driverById(id)
    draft.pick(driver)
    assert.deepEqual(readDriver(JSON.stringify(draft.card)),{id,plate:driver.name})
  }
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    assert.match(driverById('eyrun').tag,lang==='is'?/Íþróttakona.*38 ára/:/Athlete.*Age 38/)
    assert.match(driverById('logi').tag,lang==='is'?/Íþróttamaður.*15 ára.*184 cm/:/Athlete.*Age 15.*184 cm/)
  }
})

test('Mummi keeps his id and finish, including when his old preset was on another car',()=>{
  for(const id of ['brodir','sigurvins','eyrun']) {
    const card={id,plate:'Mummi Bróðir',style:'sunset'}
    assert.deepEqual(readDriver(JSON.stringify(card)),{...card,plate:'Mummi'})
    assert.deepEqual(readDriver(JSON.stringify({...card,custom:true})),{...card,custom:true})
    assert.equal(readDriver(JSON.stringify({...card,plate:'MUMMI BRÓÐIR'})).plate,'MUMMI BRÓÐIR')
  }
  const draft=new DriverDraft(readDriver('{"id":"brodir","plate":"Mummi Bróðir"}'))
  assert.ok(!draft.options.includes('Mummi Bróðir'))
  draft.pick(driverById('sigurvins'))
  assert.equal(draft.card.plate,'Mummi Sigurvins')
  assert.ok(draft.write('Mummi Bróðir'))
  draft.pick(driverById('brodir'))
  assert.deepEqual(readDriver(JSON.stringify(draft.card)),{id:'brodir',plate:'Mummi Bróðir',custom:true,style:'classic'})
})

test('bad saves fall back safely and plate lettering is data only',()=>{
  const fallback={id:'aron',plate:'Aron Máni'}
  for(const raw of [null,'{','false','[]','null','{"id":"__proto__","plate":"Private"}'])
    assert.deepEqual(readDriver(raw),fallback)
  assert.deepEqual(readDriver('{"id":"mundi","plate":"<b>"}'),{id:'mundi',plate:'Mundi'})
  for(const label of ['Örn Þór 12','A','0123','Þ-1','W'.repeat(18)]) assert.ok(validPlate(label))
  for(const label of ['',{},null,2,'Jói/624','Gummi\n','Bettý\u200B',' Þ','-A','AB  B','7 -8','W'.repeat(19),'O\u0308'])
    assert.ok(!validPlate(label),String(label))
  const custom={id:'kristjan',plate:'Örn Þór 12'}
  assert.deepEqual(readDriver(JSON.stringify(custom)),custom)
})

test('each plate is offered once, including Icelandic names and older alternate spellings',()=>{
  for(const driver of drivers) {
    const draft=new DriverDraft(driver)
    const lower=draft.options.map(s=>s.toLowerCase())
    assert.equal(lower.length,new Set(lower).size)
    assert.equal(draft.options[0],driver.plate)
    assert.ok(draft.options.includes('Siggi á Sæbóli'))
    for(const name of plateOptions)assert.ok(lower.includes(name.toLowerCase()))
    assert.ok(draft.write('SIGGI Á SÆBÓLI'))
    assert.ok(draft.options.includes('SIGGI Á SÆBÓLI'))
    assert.equal(draft.options.length,lower.length)
  }
})

test('a custom plate survives driver changes, cycling, reload and cancelled edits',()=>{
  const saved=readDriver(null)
  const draft=new DriverDraft(saved)
  draft.pick(driverById('betty'))
  assert.equal(draft.card.plate,'Bettý')
  assert.ok(draft.write('Hestur 624'))
  assert.ok(!draft.write('###'))
  draft.pick(driverById('gudni'))
  assert.equal(draft.card.plate,'Hestur 624')
  const again=new DriverDraft(readDriver(JSON.stringify(draft.card)))
  again.pick(driverById('mundi'))
  assert.equal(again.card.plate,'Hestur 624')
  const options=again.options
  again.card.plate=options[0]
  assert.deepEqual(again.options,options)
  assert.equal(again.options.at(-1),'Hestur 624')
  assert.deepEqual(saved,readDriver(null))
})

test('personal plates follow one vehicle and transient previews always restore the grid',()=>{
  for(const seed of [0,23,624,9102]) {
    setPlateSeed(seed)
    const initial={...plateNames}
    for(const label of ['raKur','Siggi á Sæbóli','Bræðurnir','AB 624']) {
      applyDriverPlate('motorbike',label)
      assert.equal(plateNames.motorbike,label)
      assert.equal(Object.values(plateNames).filter(p=>p.toLowerCase()===label.toLowerCase()).length,1)
    }
    applyDriverPlate('cx3','Baddi')
    assert.equal(plateNames.motorbike,initial.motorbike)
    assert.throws(()=>withPlate('cx3','Hestur',()=>{
      assert.equal(plateNames.cx3,'Hestur')
      throw new Error('bad preview')
    }),/bad preview/)
    assert.equal(plateNames.cx3,'Baddi')
    assert.throws(()=>applyDriverPlate('cx3','/'))
    assert.equal(plateNames.cx3,'Baddi')
  }
  setPlateSeed(0)
})

test('explicit carousel choices follow the driver and do not change the garage fallback',()=>{
  const draft=new DriverDraft(readDriver(null))
  assert.ok(!draft.choose('Other'))
  assert.ok(draft.choose('RAKUR'))
  draft.pick(driverById('mundi'))
  assert.equal(draft.card.plate,'RAKUR')
  const next=new DriverDraft(readDriver(JSON.stringify(draft.card)))
  next.pick(driverById('halla'))
  assert.equal(next.card.plate,'RAKUR')
  assert.equal(driverById('halla').plate,'Halla Signý')
})

test('cycling back to the current driver restores automatic naming',()=>{
  const draft=new DriverDraft(driverById('betty'))
  assert.ok(draft.choose('RAKUR'))
  assert.ok(draft.choose('Bettý'))
  draft.pick(driverById('gudni'))
  assert.equal(draft.card.plate,'Guðni')
})

test('a plate matching a new portrait behaves the same way before and after reload',()=>{
  const draft=new DriverDraft(driverById('betty'))
  assert.ok(draft.choose('Guðni'))
  draft.pick(driverById('gudni'))
  const saved=new DriverDraft(readDriver(JSON.stringify(draft.card)))
  draft.pick(driverById('mundi'))
  saved.pick(driverById('mundi'))
  assert.equal(draft.card.plate,'Mundi')
  assert.deepEqual(saved.card,draft.card)
  assert.ok(draft.write('Mundi'))
  draft.pick(driverById('siggi'))
  assert.equal(draft.card.plate,'Siggi á Sæbóli')
})


test('retired selections migrate to Aron without erasing personal lettering',()=>{
  assert.deepEqual(readDriver('{"id":"kolski","plate":"Kölski"}'),{id:'aron',plate:'Aron Máni'})
  assert.deepEqual(readDriver('{"id":"kolski","plate":"Áin 42"}'),{id:'aron',plate:'Áin 42'})
  assert.deepEqual(readDriver('{"id":"siggi","plate":"KÖLSKI"}'),{id:'siggi',plate:'Siggi á Sæbóli'})
  const custom=new DriverDraft(readDriver(null))
  assert.ok(custom.write('KÖLSKI'))
  assert.deepEqual(readDriver(JSON.stringify(custom.card)),custom.card)
})

test('a design follows both automatic and custom lettering and invalid or locked designs fall back',()=>{
  assert.equal(new Set(plateStyles).size,7)
  for(const invalid of [undefined,{},'toString','unknown']) assert.equal(validPlateStyle(invalid),false)
  for(const style of plateStyles) {
    assert.ok(validPlateStyle(style))
    const old={id:'joi',plate:'Jói Afi',style}
    const draft=new DriverDraft(readDriver(JSON.stringify(old)))
    const expected=['classic','rally','sunset'].includes(style)?style:undefined
    assert.equal(draft.card.style,expected)
    draft.pick(driverById('aron'))
    assert.equal(draft.card.plate,'Aron Máni')
    assert.equal(draft.card.style,expected)
    assert.ok(draft.write('ÁR-624'))
    draft.pick(driverById('kristjan'))
    assert.equal(draft.card.plate,'ÁR-624')
    assert.deepEqual(readDriver(JSON.stringify(draft.card)),draft.card)
  }
  assert.deepEqual(readDriver('{"id":"aron","plate":"A","style":"__proto__"}'),{id:'aron',plate:'A'})
})

test('shared models restore the active player design after a failed rival preview or vehicle change',()=>{
  setPlateSeed(0)
  applyDriverPlate('cx30','AB 624','rally')
  assert.equal(plateStyle('cx30'),'rally')
  withPlate('cx30','AB 624',()=>assert.equal(plateStyle('cx30'),'rally'))
  withPlate('cx30','Bettý',()=>assert.equal(plateStyle('cx30'),'classic'))
  assert.throws(()=>withPlate('cx30','Aron Máni',()=>{
    assert.equal(plateStyle('cx30'),'champion')
    throw new Error('preview failed')
  },'champion'),/preview failed/)
  assert.equal(plateStyle('cx30'),'rally')
  assert.equal(plateNames.cx30,'AB 624')
  applyDriverPlate('massey-max','AB 624','sunset')
  assert.equal(plateStyle('cx30'),'classic')
  assert.equal(plateStyle('massey-max'),'sunset')
  setPlateSeed(0)
  assert.equal(plateStyle('massey-max'),'classic')
})

test('a restored family collection supplies the plate unlocks before the driver is read',()=>{
  const saved={id:'aron',plate:'Aron Máni',style:'aurora'}
  assert.deepEqual(readDriver(JSON.stringify(saved),style=>style==='aurora'),saved)
  assert.equal(readDriver(JSON.stringify(saved),()=>false).style,undefined)
})

test('Jói Afi retains his vehicle ID and saved finish when the original plate is restored',()=>{
  const old=JSON.stringify({id:'joi',plate:'Jói á Brekku',style:'rally'})
  assert.deepEqual(readDriver(old),{id:'joi',plate:'Jói Afi',style:'rally'})
  assert.equal(readDriver('{"id":"joi","plate":"Jói 42"}').plate,'Jói 42')
})

test('typing a new personal inscription never silently changes the preview or the racing card',()=>{
  for(const label of ['Jói á Brekku','JÓI Á BREKKU','Jói Afi','Brekka 03']) {
    const draft=new DriverDraft(readDriver(null))
    assert.equal(draft.write(label),true)
    assert.equal(draft.card.plate,label)
    const saved=readDriver(JSON.stringify(draft.card))
    assert.equal(saved.plate,label)
    withPlate('cx30',saved.plate,()=>assert.equal(plateNames.cx30,label))
  }
})
