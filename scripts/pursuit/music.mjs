// Run from the same checkout as the filmed race after rendering the shots.
// node scripts/pursuit/music.mjs "/absolute/path/to/the/private/remix.mp3"
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,renameSync,writeFileSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {score} from './foley/score.mjs'
import {rehearse} from './foley/take.mjs'
import {db,rate,frames,field,motors,ease,cues,wind,strike,note,rush,mark} from './foley/studio.mjs'

// An explicit pilot can use estimated camera placement. It writes a
// separate scratch file and can never replace the verified film mix.
const pilot=process.argv[3]==='--pilot'
assert.equal(process.argv.length,pilot?4:3,'Pass the local stereo Fredwreck remix, optionally followed by --pilot')
const base=pilot?'pilot':'mix'
const input=resolve(process.argv[2]), folder=resolve(import.meta.dirname,'../../.studio/pursuit')
mkdirSync(folder,{recursive:true})
const file=name=>join(folder,name)
assert.notEqual(input,file(base+'.wav'))
const shots=rehearse(folder,pilot)
const music=score(input)

// The switch from farmyard to wet runway, then back to Brekka, should
// be audible with eyes closed. Let each sound bridge the cut.
wind(0,5.49,-29,'hill',.73)
wind(3.08,4.92,-31,'sea',.63)
wind(11.28,4.62,-31,'sea',.31)
wind(15.14,6.71,-29,'rain',.33)
wind(21.28,5.49,-29,'hill',.62)
wind(63.95,4.78,-30,'hill',.84)
wind(66.26,5.74,-31,'sea',1.04)
strike(6.92,'lever',-13,.22,.87)
strike(7.176,'exhaust',-11,-.22,.79)
strike(11.43,'panel',-15,-.25,.81)
strike(11.59,'lever',-14,.21,.74)
strike(15.64,'lever',-11,.29,1.14)
rush(17.93,.62,2340,-19,-.52,.66)
rush(21.42,.78,522,-15,.64,-.32)
// The three relay edges follow ceil(race.countdown), independent of tempo.
for(const t of [24.4,25.4,26.4]) {
  mark(t,'relay')
  strike(t,'lever',-13,-.42+(t-24)*.35,.97+(t-24)*.14)
}
note(26.4,812,830,.51,-18)
note(26.404,147,48,.65,-14)
rush(26.42,.68,851,-15,-.69,.58)
rush(59.86,.42,980,-19,.5,-.34)
// Three distinct crossings. The last chord and its filtered echo resolve
// over the held finish. Let the falling engine note recede into the field.
for(const [at,car] of [[60.75,'motorbike'],[61.875,'massey'],[64.2,'cx30']])mark(at,'finish',{car})
rush(60.646,.34,1390,-19,-.33,.61,.073)
rush(61.761,.41,478,-15,.51,-.57,.087)
strike(64.206,'cog',-16,.34,1.16)
rush(64.091,.76,471,-15,-.69,.83,.101)
note(64.214,148,49,.61,-17)
rush(67.18,.62,694,-26,-.36,.51,.119)

// Equal direct path in both channels. Delayed energy returns on opposite
// slopes, darkening with each reflection. Keep the vocal dry and centred.
const stereo=new Float32Array(frames*2)
const delays=[.092,.161,.245,.308].map(t=>new Float32Array(Math.round(t*rate)))
const reflections=new Float64Array(4)
const gridLevel=db(4),openingLevel=db(2.5)
for(let i=0;i<frames;i++) {
  const j=2*i,t=i/rate
  const grid=1+(gridLevel-1)*ease(t,21.46,21.74)*ease(t,24.23,23.96)
  // Bring the distant keys closer without also amplifying the ignition.
  const opening=1+(openingLevel-1)*ease(t,6.94,6.47)
  const gate=ease(t,0,.48)*ease(t,71.99,71.17)*grid*opening
  const left=motors[j]+field[j],right=motors[j+1]+field[j+1]
  for(let k=0;k<4;k++) {
    const line=delays[k],p=i%line.length
    reflections[k]+=.154*(line[p]-reflections[k])
    line[p]=(k%2?left:right)+.32*reflections[k]
  }
  stereo[j]=gate*(music[j]+left+.108*reflections[0]+.064*reflections[3])
  stereo[j+1]=gate*(music[j+1]+right+.11*reflections[1]+.062*reflections[2])
}
function stats(data,start=0,end=72) {
  let l=0,r=0,lr=0,peak=0
  const a=Math.round(start*rate), b=Math.round(end*rate)
  for(let i=a;i<b;i++) {
    const x=data[i*2],y=data[i*2+1]
    l+=x*x;r+=y*y;lr+=x*y
    peak=Math.max(peak,Math.abs(x),Math.abs(y))
  }
  assert(Number.isFinite(peak))
  return {rms:+(10*Math.log10((l+r)/(2*(b-a))||1e-12)).toFixed(2),
    peak:+(20*Math.log10(peak||1e-6)).toFixed(2),correlation:+(lr/Math.sqrt(l*r||1)).toFixed(3)}
}
const stems=[0,7.2,11.4,15.6,21.6,24,26.4,30,36,43.2,49.2,55.2,60,61.2,62.4,64.2,64.8,67.2,72]
  .slice(0,-1).map((a,i,list)=>{
    const b=list[i+1]??72
    return {at:a,music:stats(music,a,b).rms,motors:stats(motors,a,b).rms,field:stats(field,a,b).rms}
  })
const raw=file(base+'-draft.f32'),out=file(base+'-next.wav')
writeFileSync(raw,new Uint8Array(stereo.buffer))
const ff=(args,opts={})=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-v','error',...args],opts)
let trim=1.24,measurement
try {
  for(let pass=0;pass<3;pass++) {
    // Matching gain for both channels and fixed headroom for AAC overs.
    ff(['-y','-f','f32le','-ar','48000','-ac','2','-i',raw,'-af',
      'highpass=f=28,volume='+db(trim)+',alimiter=limit=0.73:attack=5:release=82:level=false:latency=true,apad,atrim=end_sample='+frames,
      '-ar','48000','-c:a','pcm_s24le',out])
    const report=spawnSync('ffmpeg',['-nostdin','-hide_banner','-i',out,'-af',
      'ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8'})
    assert.equal(report.status,0)
    const summary=report.stderr.split('Summary:').at(-1)
    const read=tag=>Number(summary.match(new RegExp(tag+': +(-?[0-9.]+)'))?.[1])
    measurement={loudness:read('I'),range:read('LRA'),peak:read('Peak')}
    const delta=-15.4-measurement.loudness
    if(Math.abs(delta)<=.18)break
    trim+=delta
  }
} finally {rmSync(raw,{force:true})}
const format=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries',
  'stream=sample_rate,channels,duration_ts,bits_per_sample','-of','json',out])).streams[0]
assert.deepEqual([+format.sample_rate,format.channels,format.duration_ts,format.bits_per_sample],[48000,2,3456000,24])
const decoded=ff(['-i',out,'-f','f32le','-'],{maxBuffer:32*1024*1024})
const sound=new Float32Array(decoded.buffer,decoded.byteOffset,decoded.byteLength/4)
assert.equal(sound.length,frames*2)
const levels=stats(sound)
assert(levels.correlation>.2&&levels.peak<=-2.2)
assert(measurement.peak<=-1.5&&Math.abs(measurement.loudness+15.4)<.5)
for(let i=2;i<718;i++)assert(stats(sound,i*.1,i*.1+.1).rms>-62,'Dead output at '+i/10)
const sha256=createHash('sha256').update(readFileSync(out)).digest('hex')
writeFileSync(file(pilot?'pilot-check.json':'audio-check.json'),JSON.stringify({sha256,format,measurement,levels,stems,shots,
  cues:cues.sort((a,b)=>a.t-b.t)},null,2)+'\n')
renameSync(out,file(base+'.wav'))
console.log({sha256,format,measurement,levels,complete:shots.filter(s=>s.frames===s.count).length,shots:shots.length})
console.table(stems)
