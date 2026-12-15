// Long-form fader pass. Keep the score's own swells, the quiet farms,
// and the wide camera pulls. Separate engine and music in the low mids.
// A damped fader rides actual shifts and boost impulses.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {hz,block,clamp,smooth,range} from './geometry.mjs'
import {json,write,digest,film} from './offline.mjs'
const edl=json(film+'/edl'),proof=json('effects')
const score=process.argv[2]||'../fjord-score/score.wav',n=hz*edl.seconds,fps=60
const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=sample_rate,channels,duration_ts,codec_name','-of','json',score])).streams[0]
assert.equal(info.duration_ts,n);assert.equal(info.channels,2);assert.equal(Number(info.sample_rate),hz)
assert.equal(proof.edlHash,digest(film+'/edl.json'))
assert.equal(proof.sha256,digest('effects.f32'))
const raw=execFileSync('ffmpeg',['-nostdin','-loglevel','error','-threads','1','-filter_threads','1','-i',score,'-f','f32le','-'],{maxBuffer:96e6})
const y=fs.readFileSync('effects.f32')
const music=new Float32Array(raw.buffer,raw.byteOffset,n*2),effects=new Float32Array(y.buffer,y.byteOffset,n*2)
const out=new Float32Array(n*2)
const meter={score,scoreHash:digest(score),effectsHash:proof.sha256,frames:edl.frames,shots:[],cues:[],peak:0}
const db=x=>x?+(10*Math.log10(x)).toFixed(2):null
const size=edl.frames+1
const duck=new Float64Array(size),scoreDb=new Float64Array(size),effectsDb=new Float64Array(size),width=new Float64Array(size),carve=new Float64Array(size)
const rms=(x,a,b)=>{let v=0;for(let i=a;i<b;i++)v+=x[i]**2;return db(v/(b-a))}
function dip(t,depth,attack,hold,release,why){
 meter.cues.push({t,depth,why})
 for(let i=Math.max(0,Math.floor((t-attack)*fps));i<=Math.min(size-1,Math.ceil((t+hold+release)*fps));i++){
   const dt=i/fps-t
   const env=dt<0?smooth((dt+attack)/attack):smooth((hold+release-dt)/release)
   duck[i]=Math.max(duck[i],depth*env)
 }
}
for(const shot of proof.shots){
 const start=shot.time*fps,end=start+shot.frames
 const m=rms(music,start*1600,end*1600)
 const calm=shot.scenic,external=shot.actors[0]?.range[1]>17
 const bias=calm?0:Math.max(-1.13,Math.min(1.22,(m-shot.rms+1.9)*.34))*(external?.31:1)
 const flight=shot.camera==='river'
 const solo=shot.car==='massey-rod'&&!calm
 // Strings alone sit well below full-band level here. Let the exhaust
 // take point with enough headroom for the quiet melodic line.
 const air=shot.time>=167&&shot.time<192
 const mild=shot.time<24||shot.time>=100&&shot.time<130
 const drive=calm?shot.rms<-29?1.69:shot.camera==='fjord'?-.65:.55:
   (solo?-1.79:mild?-.46:air?-.5:-.23)+.8*bias
 const keys=calm?.76:1.06-.72*bias+(solo?1.44:mild?.71:0)
 for(let k=start;k<end;k++){
   scoreDb[k]=keys
   effectsDb[k]=drive+(flight?.75:0)
   width[k]=calm?1.19:air?1.41:1.33
   carve[k]=calm?0:solo?.046:external?.074:.135
 }
 meter.shots.push({i:shot.shot,camera:shot.camera,t:shot.time,fxRaw:shot.rms,scoreRaw:m,drive,keys})
}
for(const e of proof.events){
 if(e.go)dip(e.seconds,1.4,.14,.21,.42,'launch')
 if(e.shift)dip(e.seconds,e.shift<0?.81:1.10,.104,.073,.235,'shift')
 if(e.kick)dip(e.seconds,1.92,.13,.185,.37,'boost')
 if(e.vent)dip(e.seconds,1.04,.09,.136,.232,'vent')
}
dip(212.49,4.4,.30,.54,.51,'deck')
// Eased automation across the full shot range, preserving waveform
// continuity even if the editing camera moves between two adjacent frames.
function blur(control,frames){
 const cap=v=>Math.min(size-2,Math.max(0,v))
 const a=control.slice()
 for(let i=0;i<size;i++){
   let sum=0,norm=0
   for(let j=-frames;j<=frames;j++){
     const w=1+Math.cos(j*Math.PI/frames)
     sum+=a[cap(i+j)]*w;norm+=w
   }
   control[i]=sum/norm
 }
}
for(const c of [scoreDb,effectsDb,width,carve])blur(c,16)
for(let i=0;i<size;i++){
 scoreDb[i]=10**((scoreDb[i]-duck[i])/20)
 effectsDb[i]=10**((effectsDb[i]+Math.min(.75,.41*duck[i]))/20)
}
const at=(c,k,z)=>c[k]+(c[k+1]-c[k])*z
let musicLow=0,musicHigh=0,fxSide=0,musicSide=0
for(const s of edl.shots){
 let enMusic=0,enGame=0,peak=0,enMixed=0,nL=0,nR=0,corr=0
 for(let k=s.firstFrame;k<s.firstFrame+s.count;k++){
   for(let q=0;q<block;q++){
     const t=k*block+q,i=2*t,z=q/block
     const key=at(scoreDb,k,z),drive=at(effectsDb,k,z)
     const centre=.5*(music[i]+music[i+1]),side=.5*(music[i+1]-music[i])
     musicLow+=.0151*(centre-musicLow)
     musicHigh+=.075*(centre-musicHigh)
     musicSide+=.026*(side-musicSide)
     const theme=centre-(musicHigh-musicLow)*at(carve,k,z)
     const spatial=side+.14*(side-musicSide)
     const mid=.5*(effects[i]+effects[i+1]),opposite=.5*(effects[i+1]-effects[i])
     fxSide+=.026*(opposite-fxSide)
     const open=opposite+(at(width,k,z)-1)*(opposite-fxSide)
     const mL=key*(theme-spatial),mR=key*(theme+spatial)
     const eL=drive*(mid-open),eR=drive*(mid+open)
     const env=smooth(t/3400)*smooth((n-t-1)/32400)
     const l=out[i]=env*(mL+eL),r=out[i+1]=env*(mR+eR)
     peak=Math.max(peak,Math.abs(l),Math.abs(r))
     enMusic+=mL*mL+mR*mR;enGame+=eL*eL+eR*eR
     nL+=l*l;nR+=r*r;corr+=l*r
   }
 }
 const nn=s.count*block*2
 const row=meter.shots[s.i]
 Object.assign(row,{score:db(enMusic/nn),game:db(enGame/nn),rms:db((nL+nR)/nn),peak:db(peak*peak),correlation:+(corr/Math.sqrt(nL*nR)).toFixed(3)})
 meter.peak=Math.max(meter.peak,peak)
 console.log(row.i,row.camera,row.score,row.game,row.rms,row.peak,row.correlation)
}
assert.ok(out.every(Number.isFinite))
fs.writeFileSync('mix.f32',Buffer.from(out.buffer))
meter.mixHash=digest('mix.f32')
write('blend',meter)
