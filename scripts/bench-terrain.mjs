// node_modules/.bin/tsx scripts/bench-terrain.mjs .studio/reference/src [measured-pairs]
// Use a full earlier src tree, e.g. git archive 6bac35d src | tar -x -C .studio/reference
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { tracks } from '../src/tracks.ts'
import { road624 } from '../src/road-624.ts'
import { TerrainDraft } from '../src/terrain-height.ts'

const [reference, count='12'] = process.argv.slice(2)
if(!reference) throw Error('Pass the earlier src folder')
const rounds=Number(count)
assert(Number.isInteger(rounds) && rounds>0)
const {TerrainDraft:Earlier}=await import(pathToFileURL(resolve(reference,'terrain-height.ts')).href)
assert.notEqual(Earlier,TerrainDraft)
const routes=[...tracks,road624]
const bytes=buffer=>Buffer.from(buffer.buffer,buffer.byteOffset,buffer.byteLength)
const properties=['height','wet','nearbyRoad','nearbyRiver','inYard','stripOffset']
let checked=0, probes=0
for (const track of routes) {
  const a=new Earlier(track).activate()
  const draft=new TerrainDraft(track)
  for(let s=0;s<8;s++)draft.prepare(0)
  const b=draft.activate()
  for (const key of ['positions','terrain','indices']) {
    assert(bytes(a[key]).equals(bytes(b[key])),track.id+' '+key)
    checked+=a[key].byteLength
  }
  function sample(x,z,extended=false) {
    probes++
    for (const key of properties)assert.equal(a[key](x,z),b[key](x,z),track.id+' '+key)
    assert.equal(a.shoreline(x),b.shoreline(x))
    if(extended){
      assert.equal(a.distance(x,z),b.distance(x,z))
      assert.equal(a.riverDistance(x,z),b.riverDistance(x,z))
    }
  }
  const start=track===road624?-100:0
  const end=track.length+(track===road624?160:0)
  for(let d=start;d<end+1;d++){
    const {position:p,right:r}=track.at(Math.min(d,end))
    for(const dx of [0,-track.width*.5-2,track.width*.5+2,(d%271)-135]){
      sample(p.x+r.x*dx,p.z+r.z*dx,d%111===0)
    }
  }
  for(let j=0;j<2000;j++)sample((j*2111%12987)-6000+.42,(j*833%14839)-5678+.61)
}
console.log({routes:routes.length,checked,probes})
const median=values=>{
  const a=[...values].sort((x,y)=>x-y)
  return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
}
const tests=['brekka','hals','villingadalur','saebol','road-624'].map(id=>({
  track:routes.find(t=>t.id===id),times:[[],[]],
}))
const versions=[Earlier,TerrainDraft]
for(let n=0;n<=rounds;n++){
  for(const which of n%2?[0,1]:[1,0]){
    const Draft=versions[which]
    for(const {track,times} of tests){
      const t=performance.now()
      const land=new Draft(track).activate()
      const elapsed=performance.now()-t
      assert(land.positions.length)
      if(n)times[which].push(elapsed)
    }
  }
}
for(const {track,times} of tests) {
  const [before,after]=times.map(median)
  const wins=times[1].filter((v,i)=>v<times[0][i]).length
  console.log(track.id,before.toFixed(2),after.toFixed(2),'ms',wins+'/'+rounds,JSON.stringify(times))
}
