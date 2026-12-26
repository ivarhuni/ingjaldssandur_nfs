import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext, FieldMode } from '../src/field'
import { GlassPlate } from '../src/glass'
import { groundUnder } from '../src/ground-map'
import { setLanguage } from '../src/i18n'
import { pauseErrand } from '../src/mission-house'
import type { MissionCard } from '../src/missions/mission'
import { road624 } from '../src/road-624'
import { entry, kitStage, type StageOptions } from './kit-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
const data=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>{data.set(key,text)},removeItem:(key:string)=>{data.delete(key)}}})

/** What whoever pauses reads in each part, from the first. One line: the whole mission is one work. */
const jobs:Readonly<Record<string,readonly string[]>>={
  jol:['Við keyrum heim með jólatréð.'],
  motokross:['Keyrið þrjá hringi og stökkvið'],
  fjallaskutl:['Við förum með afmæliskökuna yfir fjallið.'],
  grafa:['Grafið moldina og fyllið vörubílinn'],
  dilkar:['Hvítar kindur til vinstri, dökkar til hægri'],
  vindkarlinn:['Keyrið yfir rauðu plötuna'],
  'thvottur-brekka':['Þvoið húsvegginn','Þvoið langa vegginn af pallinum','Þvoið gluggana','Þvoið þakið','Skolið hlöðuvegginn'],
  'thvottur-fjos':['Þvoið rauða traktorinn','Þvoið kerruna','Þvoið kálfana og hrútinn','Þvoið afa'],
  lopapeysan:['Rýið kindina','Spinnið ullina','Veljið munstur','Farið í peysuna'],
  jolakafbatur:['Pakkið inn jólagjöfunum','Keyrið með pakkana yfir heiðina','Siglið undir ísinn','Farið með pakkana til Viðars og Ragnars Flóka'],
  kastalinn:['Sagið borðin','Hífið viðinn upp á turninn','Neglið kofann saman','Málið kofann','Dragið fánann að húni'],
  moka:['Mokið gólfið','Keyrið á túnið'],
  kassabill:['Smíðið kassabílinn','Rúllið að rásmarkinu','Keppið niður fjallið'],
}
const stages:Readonly<Record<string,StageOptions>>={jol:{winter:true,light:'aurora'},jolakafbatur:{winter:true,light:'aurora'},grafa:{ctx:{ground:groundUnder(road624)}}}
/** Where a part begins that is not simply the next number. */
const starts:Readonly<Record<string,readonly number[]>>={kassabill:[1,2,5]}

test('every mission of the second page is in the list',()=>{
  const folders=readdirSync(new URL('../src/missions/',import.meta.url),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name)
  assert.deepEqual(Object.keys(jobs).sort(),folders.sort())
})
for(const [name,lines] of Object.entries(jobs))test('whoever pauses reads the work of the part he is in, whatever was said last: '+name,{timeout:240_000},async t=>{
  setLanguage('is');data.clear()
  const {card}=await import('../src/missions/'+name+'/card') as {card:MissionCard}
  const {begin}=await import('../src/missions/'+name+'/'+(await entry(name))) as Awaited<ReturnType<MissionCard['load']>>, house={errand:card.errand?.()??card.line()}
  const stage=kitStage(t,ctx=>begin(ctx,true,()=>'Enter'),{...stages[name],house}), field=stage.field as FieldMode&{skipTo?(part:number):void}
  const remark='Vá, hvað þetta er fallegt!', plate=new GlassPlate(stage.body as unknown as HTMLElement)
  for(const [i,line] of lines.entries()) {
    const part=starts[name]?.[i]??i+1
    if(lines.length>1)field.skipTo!(part)
    assert.equal(pauseErrand(field,house),line,'part '+part)
    plate.tell('gummi',remark)
    stage.run(.5)
    assert.equal(pauseErrand(field,house),line,'part '+part+' after a remark')
  }
  field.dispose()
})
/** The words of a field as it stands in one moment. */
const at=(mode:{prototype:object},moment:object)=>Object.getOwnPropertyDescriptor(mode.prototype,'errand')!.get!.call(moment) as string

test('the older visits say what there is to do in each of their parts too',async()=>{
  setLanguage('is')
  const {Fishing}=await import('../src/fishing'),{Roadworks}=await import('../src/roadworks'),{Bakery}=await import('../src/bakery'),{Trailride}=await import('../src/trailride')
  const {Christmas}=await import('../src/christmas'),{Shepherd}=await import('../src/shepherd'),{ValleyDrive}=await import('../src/valley-drive'),{NeonScene}=await import('../src/neon-scene')
  const fishing=(scene:string)=>at(Fishing,{scene})
  assert.deepEqual(['ready','wait','fight','net','free','fire'].map(fishing),['Kastið út línunni','Bíðið eftir að fiskur bíti á','Dragið fiskinn inn','Lyftið fiskinum upp með háfnum','Sleppið laxinum','Steikið silunginn'])
  assert.deepEqual([0,1,2,3,4].map(step=>at(Roadworks,{over:-1,play:{step}})),['Mokið skriðunni af veginum','Sturtið af vörubílnum','Leggið rörið undir veginn','Dreifið möl á veginn','Valtið veginn'])
  assert.equal(at(Roadworks,{over:0,play:{step:5}}),'Keyrið yfir nýja veginn')
  assert.deepEqual(['mix','fry','top','feast'].map(id=>at(Bakery,{station:{id}})),['Hrærið deigið','Steikið lummurnar','Setjið eitthvað gott á lummurnar','Gefið Öddu Langömmu lummu'])
  const trail=(kind:string,target:number)=>at(Trailride,{play:{kind,target}})
  assert.deepEqual([0,1,2,3].map(n=>trail('six',n)),['Sækið tjakkinn','Sækið reipið','Sækið verkfærakassann','Keyrið heim til Gumma'])
  assert.equal(trail('quad',4),'Finnið týndu bjöllurnar')
  assert.equal(trail('sled',9),'Fylgið stjörnuslóðinni')
  assert.deepEqual([0,1,2,3].map(leg=>at(Christmas,{drive:{phase:'drive',leg}})),['Keyrið í Hraun','Keyrið að Samkomuhúsinu','Keyrið í Ástún','Keyrið á Sæból'])
  assert.equal(at(Christmas,{drive:{phase:'game',leg:0}}),'Kveikið á jólaljósunum')
  assert.deepEqual([1,2,3,4,5].map(part=>at(Shepherd,{play:{part}})),['Finndu kindurnar','Rektu þær heim','Stöðvaðu rútuna','Yfir Ána','Heim í réttina'])
  assert.equal(at(ValleyDrive,{route:{target:'kubb'}}),'Keyrið eftir veginum: Kubbmótið')
  assert.equal(at(NeonScene,{place:'hraun'}),'Taktu í rofann')
})
test('a borrowed ride says its own errand and a film none, and pause asks nobody else',async()=>{
  const {sagaDrives,prologue,follow}=await import('../src/saga-beats'), {kitHouse}=await import('../src/mission-house')
  const house=(what:object)=>kitHouse({stage:{},audio:{},...what} as unknown as Parameters<typeof kitHouse>[0])
  let rides=0
  for(const drive of [prologue,follow,...Object.values(sagaDrives)])if(drive&&drive!=='duel') {
    rides++
    assert.equal(pauseErrand({} as FieldMode,house({id:'heli',ride:true,errand:drive.errand()})),drive.errand())
    assert.match(drive.errand(),/^\S+ [a-záðéíóúýþæö]/)
  }
  assert.ok(rides>6)
  assert.equal(pauseErrand({errand:''} as FieldMode,{errand:'Sæktu hjólið'}),'')
  assert.match(readFileSync(new URL('../src/main.ts',import.meta.url),'utf8'),/\?pauseErrand\(familyField,kit\?\.house\):''/)
})
