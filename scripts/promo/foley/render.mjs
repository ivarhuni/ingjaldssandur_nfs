// Run from the project root with node scripts/promo/foley/render.mjs.
import { mkdirSync,writeFileSync,readFileSync,renameSync,unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { render, cues, envelope } from './cues.mjs'
import { engines } from './engine.mjs'
import { surfaces } from './surface.mjs'
import { cuts as edits, output, duration, sampleRate, finish } from './studio.mjs'

const cwd=fileURLToPath(new URL('../../../.studio/promo/foley/',import.meta.url))
mkdirSync(cwd,{recursive:true})
const file=name=>cwd+name
const json=(name,value)=>writeFileSync(file(name),JSON.stringify(value,null,2)+'\n')
const run=(command,args)=>{
  const result=spawnSync(command,args,{cwd,maxBuffer:96*1024*1024})
  if(result.error)throw result.error
  if(result.status!==0)throw Error(command+' failed: '+result.stderr.toString().slice(-3000))
  return result
}
const ffmpeg=args=>run('ffmpeg',['-nostdin','-hide_banner','-nostats','-threads','1','-filter_threads','1','-y',...args])
const measure=(input)=>{
  const result=ffmpeg(['-i',input,'-af','ebur128=peak=true:framelog=verbose','-f','null','-'])
  const summary=result.stderr.toString().split('Summary:').at(-1)
  const value=key=>Number(summary.match(new RegExp(key+':\\s+(-?[\\d.]+)'))?.[1])
  return {integrated:value('I'),truePeak:value('Peak'),range:value('LRA')}
}
render()
finish(envelope)
assert(output.every(Number.isFinite))
writeFileSync(file('print.f32'),Buffer.from(output.buffer))
json('events.json',{cues,engines,surfaces})
// A stereo-linked lookahead at twice the delivery rate keeps the short
// rain transients below the true-peak limit. No upwards auto-levelling.
const target=-21
let gain=0, reading
for(let pass=0;pass<4;pass++){
  const chain=['highpass=f=31:p=2','equalizer=f=263:t=q:w=1.19:g=-1.55','equalizer=f=2450:t=q:w=1.05:g=-.43',
    'lowpass=f=15800:p=2','volume='+gain+'dB','aresample=96000',
    'alimiter=level=false:limit=0.576:attack=6:release=118:latency=1','aresample=48000',
    'apad=whole_len='+output.length/2,'atrim=end_sample='+output.length/2]
  ffmpeg(['-f','f32le','-ar','48000','-ac','2','-i','print.f32','-af',chain.join(','),'-c:a','pcm_s24le','print.wav'])
  reading=measure('print.wav')
  console.log('Gain',gain.toFixed(2),'dB',reading)
  const delta=target-reading.integrated
  if(Math.abs(delta)<=.14)break
  gain+=delta
}
const format=JSON.parse(run('ffprobe',['-v','error','-show_entries','stream=codec_name,channels,sample_rate,duration,duration_ts,bits_per_sample','-of','json','print.wav']).stdout).streams[0]
assert.equal(+format.duration_ts,duration*sampleRate)
assert.equal(+format.sample_rate,sampleRate)
assert.equal(format.channels,2)
assert.equal(format.bits_per_sample,24)
assert(Math.abs(reading.integrated-target)<.35)
assert(reading.truePeak<=-3)
const data=ffmpeg(['-i','print.wav','-f','f32le','-']).stdout
const decoded=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4)
function stats(start,end) {
  let l=0,r=0,lr=0,peak=0
  const a=Math.round(start*sampleRate),b=Math.round(end*sampleRate)
  for(let i=a;i<b;i++) {
    const x=decoded[2*i], y=decoded[2*i+1]
    l+=x*x;r+=y*y;lr+=x*y;peak=Math.max(peak,Math.abs(x),Math.abs(y))
  }
  const db=power=>+(10*Math.log10(Math.max(1e-14,power))).toFixed(2)
  return {rms:db((l+r)/(2*(b-a))),peak:db(peak*peak),L:db(l/(b-a)),R:db(r/(b-a)),correlation:+(lr/Math.sqrt(l*r||1)).toFixed(3)}
}
const sections=edits.slice(0,-1).map(([start,shot],i)=>({start,shot,...stats(start,edits[i+1][0])}))
const levels={opening:stats(0,8),tail:stats(duration-8,duration),whole:stats(0,duration)}
assert(levels.whole.correlation>.15)
assert(cues.filter(c=>c.name.startsWith('lamp ')).length===5)
assert(cues.filter(c=>c.name.startsWith('plate ')).length===11)
assert(cues.filter(c=>c.name.includes('at Áin')).length===4)
assert(surfaces.some(s=>s.surface==='snow'))
assert(sections.every(s=>s.rms>-70))
const sync=cues.map(c=>({...c,...stats(c.at,c.at+.1)}))
const sha256=createHash('sha256').update(readFileSync(file('print.wav'))).digest('hex')
json('verification.json',{format,reading,levels,sha256,sections,sync})
renameSync(file('print.wav'),file('effects.wav'))
unlinkSync(file('print.f32'))
console.log({format,levels,sha256})
