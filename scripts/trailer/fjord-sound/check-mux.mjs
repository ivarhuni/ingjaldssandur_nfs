// Verify the decoded movie or an independent AAC preflight against the
// submitted stereo master. Search one frame either way per picture cut.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {json,digest,write,film} from './offline.mjs'
const file=process.argv[2]||'fjord-aac.m4a'
const video=file.toLowerCase().endsWith('.mp4')
const check=video?'mux-check':'aac-check'
const wav='fjord.wav',control='fjord-aac.m4a'
const run=(cmd,args)=>execFileSync(cmd,args,{maxBuffer:96e6})
const audio=(f,args)=>run('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1','-i',f,'-map','0:a:0',...args,'-'])
const hash=f=>audio(f,['-c:a','copy','-f','hash','-hash','sha256']).toString().trim()
const samples=f=>{const data=audio(f,['-f','f32le']);return new Float32Array(data.buffer,data.byteOffset,data.byteLength/4)}
const trial=hash(control),packets=hash(file)
const a=samples(wav),b=samples(file),edl=json(film+'/edl')
assert.equal(a.length,21504000);assert.ok(b.length>=a.length)
const streams=JSON.parse(run('ffprobe',['-v','error','-show_entries','stream=start_time,duration,codec_name,codec_type,nb_frames,channels,sample_rate,bit_rate','-of','json',file])).streams
const encoded=streams.find(v=>v.codec_type==='audio')
assert.equal(encoded.codec_name,'aac');assert.equal(+encoded.sample_rate,48000)
assert.equal(+encoded.duration,224);assert.equal(+encoded.start_time,0);assert.equal(encoded.channels,2)
if(video){
 const picture=streams.find(v=>v.codec_type==='video')
 assert.equal(+picture.nb_frames,edl.frames)
 assert.equal(+picture.start_time,0);assert.equal(+picture.duration,224)
}
const match=[]
let cross=0,aa=0,bb=0,pk=0
for(let i=0;i<a.length;i++){cross+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];pk=Math.max(pk,Math.abs(b[i]))}
const probes=[.3,...edl.shots.slice(1).map(s=>s.firstFrame/60),10.98333,167.38,177.633,179.25,184.15,212.7,223.4].sort((x,y)=>x-y)
for(const t of probes){
 const index=Math.round(t*48000)*2
 let best=-1,offset=9999
 for(let lag=-800;lag<=800;lag++){
   let dot=0,xx=0,yy=0
   for(let i=index-4800;i<index+4800;i+=8){
     const p=i+lag*2,x=a[i]+a[i+1],z=b[p]+b[p+1]
     dot+=x*z;xx+=x*x;yy+=z*z
   }
   const r=dot/Math.sqrt(xx*yy)
   if(r>best){best=r;offset=lag}
 }
 match.push({t,offset,correlation:best})
}
const report={streams,master:digest(wav),packets,trial,exactEncoding:trial===packets,
 maxLag:Math.max(...match.map(m=>Math.abs(m.offset))),worst:Math.min(...match.map(m=>m.correlation)),
 correlation:cross/Math.sqrt(aa*bb),peak:20*Math.log10(pk),windows:match.length,match}
write(check,report)
console.log({...report,match:undefined})
assert.equal(report.maxLag,0)
assert.ok(report.correlation>.97&&report.worst>.92&&report.peak<-.7)
