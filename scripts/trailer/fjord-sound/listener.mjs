import {offline,saveBuffers,digest,sha,json,write,film} from './offline.mjs'
import fs from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const file=resolve(process.argv[2]||film+'/cameras/poses.json')
const poses=JSON.parse(fs.readFileSync(file)),edl=json(film+'/edl')
assert.equal(poses.length,edl.frames)
const beds=[]
for(const s of edl.shots){
 const last=beds.at(-1)
 if(last&&last.track===s.track){
   last.count+=s.count;last.shots.push(s.i)
 }else{
   const id=beds.length,key='cache/bed-'+id+'-'+s.track
   beds.push({id,key,track:s.track,first:s.firstFrame,count:s.count,shots:[s.i],rain:s.sky==='rain',pre:104,post:60})
 }
}
const manifest={file,poses:digest(file),edl:digest(film+'/edl.json'),beds}
await offline('atmosphere.ts',async(page,signature)=>{
 manifest.signature=signature
 for(const bed of beds){
  const {key,track,first,count}=bed
  const data=poses.slice(first,first+count).map(({eye,right,shot})=>({eye,right,shot}))
  const lock=sha(JSON.stringify({signature,bed,data}))
  if(fs.existsSync(key+'.ok')&&fs.readFileSync(key+'.ok','utf8')===lock&&fs.existsSync(key+'.f32')){
    console.log('reuse',key)
    continue
  }
  if(fs.existsSync(key+'.ok'))fs.unlinkSync(key+'.ok')
  const start=performance.now()
  const v=await page.evaluate(b=>window.atmosphere(b),{...bed,poses:data})
  await saveBuffers(page,key,v)
  fs.writeFileSync(key+'.json',JSON.stringify(v))
  fs.writeFileSync(key+'.ok',lock)
  console.log(key,Math.round(performance.now()-start)+'ms',v.channels,v.facts.length)
 }
})
write('listener',manifest)
