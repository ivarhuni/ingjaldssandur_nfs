// One adventure of the shelf by its name, played by the child of pace-stage.ts: the same play every time.
import { readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import type { TestContext } from 'node:test'
import { keepPack, type Species } from '../src/creatures/pack'
import { setLanguage } from '../src/i18n'
import { adventures, setup } from './pace-list'
import { play, type PlayOptions } from './pace-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
// The animals are in the valley as they are in the game.
const beasts=new URL('../public/animals/',import.meta.url)
for(const file of readdirSync(beasts))if(file.endsWith('.beast')) {
  const b=readFileSync(new URL(file,beasts))
  keepPack(file.slice(0,-6) as Species,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer)
}
export const names=adventures.map(a=>a.name)
export async function pace(t:TestContext,name:string,pair=false,each?:PlayOptions['each']) {
  const adventure=adventures.find(a=>a.name===name)
  if(!adventure)throw Error('No adventure '+name+' among '+names.join(', '))
  setLanguage('is')
  setup.store.clear()
  const {random}=Math
  let seed=7
  Math.random=()=>{seed=seed*48271%2147483647;return seed/2147483647}
  t.after(()=>{Math.random=random})
  const {make,options}=await adventure.open()
  return play(t,name,make,{...options,pair,each})
}
