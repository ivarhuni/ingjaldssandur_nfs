// Plays what PACE names (or every adventure) and writes the seconds down as JSON into PACE_OUT.
//   PACE_OUT=/some/folder PACE=jol,page:sheep npx tsx --test test/pace-run.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import test from 'node:test'
import { names, pace } from './pace-play'

const out=process.env.PACE_OUT??'.studio/pace', only=process.env.PACE?.split(','), pair=!!process.env.PACE_PAIR
mkdirSync(out,{recursive:true})
for(const name of names.filter(n=>!only||only.includes(n)))test(name,{timeout:1_200_000},async t=>{
  const run=await pace(t,name,pair)
  writeFileSync(out+'/'+name.replace(':','-')+(pair?'-pair':'')+'.json',JSON.stringify({row:run.row,events:run.events,open:run.open.map(Number).join(''),asks:run.asks.map(Number).join(''),
    bends:run.bends.map(b=>+b.toFixed(4)),paces:run.paces.map(p=>+p.toFixed(1))}))
  const {row}=run
  t.diagnostic([name,'end '+row.end.toFixed(0)+(row.ended?'':' NOT ENDED'),'first '+row.first.toFixed(1),'held '+row.held.secs.toFixed(1)+'@'+row.held.from.toFixed(0),
    'quiet '+row.quiet.secs.toFixed(1)+'@'+row.quiet.from.toFixed(0),'straight '+row.straight.secs.toFixed(1)+'@'+row.straight.from.toFixed(0),
    'tail '+row.tail.toFixed(1),'won '+row.won.toFixed(1),'last press '+row.lastPress.toFixed(1),'same '+row.same.count+' '+row.same.key,'over '+row.over.length].join(' | '))
})
