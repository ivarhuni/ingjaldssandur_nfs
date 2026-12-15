import {json,write,digest,film} from './offline.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const listener=json('listener')
const camera=JSON.parse(fs.readFileSync(listener.file)),final=json(film+'/final/poses'),proof=json('effects'),track=json('blend')
assert.equal(camera.length,13440);assert.equal(camera.length,final.length)
assert.equal(proof.poseHash,digest(listener.file))
assert.equal(track.scoreHash,digest('../fjord-score/score.wav'))
const report={frames:0,opponents:0,exactVectors:0,maxSpatialError:0,maxScalarError:0,original:proof.poseHash,final:digest(film+'/final/poses.json'),score:track.scoreHash}
function telemetry(a,b){
 for(const [k,x] of Object.entries(a)){
   const y=b[k]
   if(Array.isArray(x)){
     if(k==='rivals'){
       assert.equal(x.length,y.length)
       for(let j=0;j<x.length;j++){telemetry(x[j],y[j]);report.opponents++}
     }else{
       assert.equal(x.length,y.length)
       const error=Math.hypot(...x.map((v,z)=>y[z]-v))
       report.maxSpatialError=Math.max(report.maxSpatialError,error)
       if(!error)report.exactVectors++
       assert.ok(error<=.000003,JSON.stringify({k,x,y}))
     }
   }else if(typeof x==='number'){
     const error=Math.abs(x-y)
     report.maxScalarError=Math.max(report.maxScalarError,error)
     assert.ok(error<.000002,JSON.stringify({k,x,y}))
   }else if(x&&typeof x==='object')telemetry(x,y)
   else assert.equal(x,y)
 }
}
for(let i=0;i<final.length;i++){
 telemetry(camera[i],final[i]);report.frames++
}
const used=json(film+'/final/source').modules
const sources=['race','cars','tracks','road','road-surface','descent','descent-props','terrain-height','world','road-624']
for(const k of sources)assert.equal(used[k+'.ts'],digest('../../src/'+k+'.ts'))
report.sources=sources
if(fs.existsSync(film+'/final/film.mp4')){
 report.video=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,start_time,duration,nb_frames,avg_frame_rate','-of','json',film+'/final/film.mp4'])).streams[0]
 assert.equal(+report.video.nb_frames,camera.length)
 assert.equal(+report.video.duration,224)
 assert.equal(report.video.avg_frame_rate,'60/1')
}
write('conform',report)
console.log(report)
