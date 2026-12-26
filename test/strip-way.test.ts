import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext, FieldMode } from '../src/field'
import { groundUnder } from '../src/ground-map'
import { setLanguage } from '../src/i18n'
import type { MissionCard } from '../src/missions/mission'
import { road624 } from '../src/road-624'
import { entry, hands, kitStage, visible, type StageOptions } from './kit-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
const data=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>{data.set(key,text)},removeItem:(key:string)=>{data.delete(key)}}})

// From the mission through its kit to the glass: the strip that stands there when
// a part has begun, its name, and how much of the way is done. Read from the glass
// itself, so whoever takes a call away anywhere on that road hears of it here.
type Way=readonly [title:string|undefined,...parts:string[]]
const own=undefined
const ways:Readonly<Record<string,Way>>={
  jol:[own,'0 / 3','1 / 3','2 / 3'],
  motokross:['Mótorkross','0 / 3'],
  fjallaskutl:[own,'0 / 1'],
  grafa:[own,'0 / 3'],
  dilkar:[own,'0 / 12'],
  vindkarlinn:[own,'0 / 3','1 / 3','2 / 3'],
  'thvottur-brekka':[own,'0 / 5','1 / 5','2 / 5','3 / 5','4 / 5'],
  'thvottur-fjos':[own,'0 / 4','1 / 4','2 / 4','3 / 4'],
  lopapeysan:[own,'0 / 4','1 / 4','2 / 4','3 / 4'],
  jolakafbatur:['Jólakafbáturinn','0 / 4','1 / 4','2 / 4','3 / 4'],
  kastalinn:['Kofinn á turninum','0 / 5','1 / 5','2 / 5','3 / 5','4 / 5'],
  kassabill:['Baðkar','0 / 6'],
  fishing:[own,'0 / 3'],
  roadworks:[own,'0 / 5','1 / 5','2 / 5','3 / 5','4 / 5'],
}
/** Nothing stands on the glass: the clean floor and the green field say how far they are (lanes/moka/contract.md). */
const bare=new Set(['moka'])
const stages:Readonly<Record<string,StageOptions>>={jol:{winter:true,light:'aurora'},jolakafbatur:{winter:true,light:'aurora'},grafa:{ctx:{ground:groundUnder(road624)}}}
type Begin=(ctx:FieldContext,resume:boolean,confirm:()=>string)=>FieldMode
async function maker(name:string):Promise<{title:string,make:Begin}> {
  if(name==='fishing') {const {Fishing}=await import('../src/fishing');return {title:'Veiðiferð',make:(ctx,resume)=>new Fishing(ctx,resume)}}
  if(name==='roadworks') {const {Roadworks}=await import('../src/roadworks');return {title:'Vegavinna',make:(ctx,resume,confirm)=>new Roadworks(ctx,resume,confirm)}}
  const {card}=await import('../src/missions/'+name+'/card') as {card:MissionCard}
  return {title:card.title(),make:(await import('../src/missions/'+name+'/'+(await entry(name))) as {begin:Begin}).begin}
}
test('every mission of the second page is in the list',()=>{
  for(const folder of readdirSync(new URL('../src/missions/',import.meta.url),{withFileTypes:true}))if(folder.isDirectory())assert.ok(ways[folder.name]||bare.has(folder.name),folder.name)
})
for(const [name,[title,...parts]] of Object.entries(ways))test('the strip on the glass says how far they are: '+name,{timeout:240_000},async t=>{
  setLanguage('is');data.clear()
  const {title:named,make}=await maker(name), stage=kitStage(t,ctx=>make(ctx,true,()=>'Enter'),{...stages[name],house:{title:named}}), {kit,body}=stage
  const field=stage.field as FieldMode&{skipTo?(part:number):void}
  const strips=()=>body.querySelectorAll('.glass-strip').filter(visible)
  for(const [i,way] of parts.entries()) {
    if(parts.length>1)field.skipTo!(i+1)
    let settled=0
    for(let n=0;n<30*40&&settled<4;n++) {stage.frame(hands({throttle:n%60<30?1:0}));settled=kit.playing&&strips().length?settled+1:0}
    const [strip,...more]=strips()
    assert.ok(strip&&!more.length,'one strip in part '+(i+1))
    assert.equal(strip.querySelector('b')!.textContent,title??named)
    assert.equal(strip.querySelector('.glass-pips')!.getAttribute('aria-label'),way,'part '+(i+1))
    assert.match(strip.innerHTML,/<svg/)
  }
  field.dispose()
})

test('at the river the strip has one more for every fish that is in the pail or has swum off',{timeout:240_000},async t=>{
  setLanguage('is');data.clear()
  const {title,make}=await maker('fishing'),stage=kitStage(t,ctx=>make(ctx,false,()=>'Enter'),{house:{title}}),seen:string[]=[]
  stage.run(230,hands({throttle:1}),()=>{
    const strip=stage.body.querySelectorAll('.glass-strip').filter(visible)[0]
    const way=strip?.querySelector('.glass-pips')!.getAttribute('aria-label')
    if(way&&seen.at(-1)!==way)seen.push(way)
  })
  assert.ok(stage.kit.winning,'the trip has an end')
  assert.deepEqual(seen,['0 / 3','1 / 3','2 / 3','3 / 3'])
})
