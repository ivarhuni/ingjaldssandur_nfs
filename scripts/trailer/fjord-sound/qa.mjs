import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {json,write,digest,film} from './offline.mjs'
import {hz,block,range} from './geometry.mjs'
const name=process.argv[2]||'fjord'
const edl=json(film+'/edl'),proof=json('effects'),mix=json('blend'),manifest=json('manifest'),listener=json('listener')
const info=json(name+'-format').streams[0]
const chapters=json('../fjord-titles/chapters')
const n=edl.seconds*hz
const assertEQ=assert.equal
assertEQ(info.duration_ts,n)
assertEQ(info.channels,2)
assertEQ(info.bits_per_sample,24)
assertEQ(+info.sample_rate,hz)
assertEQ(+info.duration,224)
assertEQ(n,10752000)
assertEQ(edl.frames,13440);assertEQ(edl.frames*block,n)
assertEQ(manifest.drive,digest(film+'/drive.ts'))
assertEQ(manifest.edl,digest(film+'/edl.json'))
assertEQ(proof.poseHash,digest(listener.file))
assertEQ(mix.scoreHash,digest(mix.score))
assertEQ(mix.effectsHash,proof.sha256)
assertEQ(mix.mixHash,digest('mix.f32'))
assertEQ(proof.matched,9240);assertEQ(proof.scenic,4200);assertEQ(proof.opponents,23400)
assert.ok(proof.maxError<1e-6&&proof.maxScalarError<1e-6)
assertEQ(proof.shots.length,54)
assertEQ(chapters.length,13)
const roster=[...new Set(proof.shots.filter(s=>!s.scenic).map(s=>s.car))]
const tracks=[...new Set(proof.shots.filter(s=>!s.scenic).map(s=>s.track))]
assertEQ(roster.length,12);assertEQ(tracks.length,12)
for(const [i,[start,end,track,title,car,sky]] of chapters.entries()){
 const shots=edl.shots.filter(s=>s.chapter===i)
 assertEQ(shots[0].firstFrame,start*60)
 assertEQ(shots.at(-1).firstFrame+shots.at(-1).count,end*60)
 for(const s of shots){
    assertEQ(s.track,s.camera==='fjord'?'saebol':track)
    assertEQ(s.car,car);assertEQ(s.sky,sky)
 }
}
const kicks=proof.events.filter(e=>e.kick),vents=proof.events.filter(e=>e.vent),shifts=proof.events.filter(e=>e.shift)
assert.deepEqual(proof.events.filter(e=>e.go).map(e=>e.frame),[659,10658])
assert.deepEqual(kicks.map(e=>e.frame),[10043,10755,11049])
assert.deepEqual(shifts.map(e=>e.frame),proof.events.filter(e=>e.gear).map(e=>e.frame))
assertEQ(shifts.length,44)
assert.ok(proof.joints.every(e=>e.peakMs<1000/60&&e.peakAbs>.24))
assert.deepEqual(proof.joints.map(e=>Math.round(e.station)),[6098,6098,6106,6106])
const decoded=execFileSync('ffmpeg',['-nostdin','-loglevel','error','-threads','1','-filter_threads','1','-i',name+'.wav','-f','f32le','-'],{maxBuffer:96e6})
assertEQ(decoded.byteLength,n*8)
const y=new Float32Array(decoded.buffer,decoded.byteOffset,decoded.byteLength/4)
const db=x=>+(10*Math.log10(Math.max(x,1e-20))).toFixed(3)
const meter=(start,end)=>{
 const a=Math.round(start*hz),b=Math.round(end*hz)
 let L=0,R=0,M=0,peak=0,delta=0,dc=0
 for(let i=a;i<b;i++){
  const x=y[2*i],z=y[2*i+1]
  L+=x*x;R+=z*z;M+=x*z;dc+=x+z
  peak=Math.max(peak,Math.abs(x),Math.abs(z))
  if(i>0)delta=Math.max(delta,Math.abs(x-y[2*i-2]),Math.abs(z-y[2*i-1]))
 }
 const rms=db((L+R)/(2*(b-a)))
 assert.ok(Number.isFinite(rms))
 return {start,end,rms,left:db(L/(b-a)),right:db(R/(b-a)),peak:db(peak**2),maxDelta:db(delta**2),
   correlation:+(M/Math.sqrt(L*R)).toFixed(4),monoLoss:db(.5*(L+R+2*M)/(L+R)),dc:+(dc/(2*(b-a))).toExponential(3)}
}
const windows=Array.from({length:edl.seconds*10},(_,i)=>meter(i/10,(i+1)/10))
const interior=windows.slice(1,-6)
interior.sort((a,b)=>a.rms-b.rms)
const cuts=edl.shots.slice(1).map(s=>{
 const t=s.firstFrame/60,k=Math.round(t*hz)*2
 const derivative=Math.max(Math.abs(y[k]-y[k-2]),Math.abs(y[k+1]-y[k-1]))
 return {shot:s.i,t,derivative:db(derivative**2),...meter(t-.1,t+.1)}
})
const takes=edl.shots.map(s=>({camera:s.camera,i:s.i,...meter(s.firstFrame/60,(s.firstFrame+s.count)/60)}))
const chaptersStats=chapters.map(([a,b,track,label,car])=>({label,track,car,...meter(a,b)}))
const report={sha256:digest(name+'.wav'),format:info,roster,tracks,stats:meter(0,edl.seconds),chapters:chaptersStats,
 shots:takes,cuts,loudest:interior.at(-1),quietest:interior[0],ending:[y[0],y[1],y.at(-2),y.at(-1)],
 matches:proof.matched,scenic:proof.scenic,opponents:proof.opponents,maxError:proof.maxError,maxScalarError:proof.maxScalarError,
 shifts:shifts.length,vents:vents.length,boost:kicks.map(e=>e.seconds),joints:proof.joints}
report.controls=range(mix.shots.filter(s=>!proof.shots[s.i].scenic).map(s=>+(s.game-s.score).toFixed(2)))
report.peakCut=cuts.slice().sort((a,b)=>b.derivative-a.derivative)[0]
write(name+'-proof',report)
console.log(report.sha256)
console.table(chaptersStats.map(({label,car,rms,peak,correlation,monoLoss})=>({label,car,rms,peak,correlation,monoLoss})))
console.log('edges',report.ending,'stats',report.stats)
console.log('quietest',report.quietest,'loudest',report.loudest,'fx-music dB range',report.controls,'cut',report.peakCut)
assert.ok(report.stats.peak<=-1.9)
assert.ok(report.stats.correlation>.5&&report.stats.monoLoss>-.8)
assert.ok(report.ending.every(v=>Math.abs(v)<.000002))
assert.ok(report.quietest.rms>-42)
assert.ok(report.peakCut.derivative<report.stats.maxDelta-1.5)
assert.ok(cuts.every(c=>c.rms>-40))
assert.ok(takes.every(t=>t.correlation>0&&t.monoLoss>-1.7))
assert.ok(report.controls[0]>-7&&report.controls[1]<7)
