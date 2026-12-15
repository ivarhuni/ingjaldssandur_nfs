import {offline,saveBuffers,digest,sha,json,write,film} from './offline.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const test=process.argv.includes('test')
const edl=test?{shots:[{track:'brekka',sky:'sunset',startTick:0,car:'cx30',step:2,count:480,i:0},
 {track:'road-624',sky:'sunset',startTick:19300,car:'cx30',step:2,count:300,i:1}]}:json(film+'/edl')
const batches=[]
for(const shot of edl.shots){
 if(shot.scenic)continue
 const {track,sky,car,startTick:t,count,i,step}=shot
 assert.equal(step,2)
 const id=track+'-'+car+'-'+sky
 const end=t+count*step
 const prev=batches.at(-1)
 if(prev&&prev.id===id&&t>=prev.first&&t-prev.end<208&&(t-prev.first)%2===0&&end-prev.first<=3360){
   prev.shots.push(i)
   prev.end=Math.max(prev.end,end)
 }else{
   const first=Math.max(t%2,t-180),key='cache/'+(test?'test-':'')+id+'-'+t
   batches.push({id,key,track,car,sky,shots:[i],first,end})
 }
}
const manifest={edl:test?'test':digest(film+'/edl.json'),drive:digest(film+'/drive.ts'),batches}
await offline('ride.ts',async(page,signature)=>{
 manifest.signature=signature
 for(const batch of batches){
   const start=performance.now()
   const {key,track,sky,car,first,end}=batch
   const lock=sha(JSON.stringify({signature,track,sky,car,first,end}))
   if(fs.existsSync(key+'.ok')&&fs.readFileSync(key+'.ok','utf8')===lock&&fs.existsSync(key+'.f32')){
     console.log('reuse',key)
     continue
   }
   if(fs.existsSync(key+'.ok'))fs.unlinkSync(key+'.ok')
   const v=await page.evaluate(b=>window.ride(b),batch)
   assert.equal(v.frames[0].cars[0].id,car)
   assert.equal(v.channels,16);assert.equal(v.sampleRate,48000)
   assert.equal(v.frames.length*800,v.n)
   await saveBuffers(page,key,v)
   fs.writeFileSync(key+'.json',JSON.stringify(v))
   fs.writeFileSync(key+'.ok',lock)
   console.log(key,(v.n/48000).toFixed(2)+'s',Math.round(performance.now()-start)+'ms CPU wall',v.events.length,'events',v.contacts.length,'bridge',v.db.map(d=>d===null?'–':Math.round(d)).join(' '))
 }
})
write(test?'test':'manifest',manifest)
