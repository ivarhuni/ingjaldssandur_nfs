// Sandur · 42 bars at 100 BPM. Pass the path to the original stereo MP3.
// The vehicle and weather stems are rendered independently of the song.
import {execFileSync} from 'node:child_process'
import {mkdirSync, writeFileSync, renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

if (process.argv.length!==3) throw new Error('Expected a path to the local Fredwreck remix.')
const input=resolve(process.argv[2])
const destination=new URL('../../.studio/promo/music/',import.meta.url)
const final=new URL('music.wav',destination), next=new URL('music-next.wav',destination)
assert.ok(![final,next].some(f=>input===fileURLToPath(f)))
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries',
  'stream=sample_rate,channels,duration','-of','json',input])).streams[0]
assert.equal(probe.channels,2)
assert.ok(Math.abs(+probe.duration-383.408)<.15,'This timing map requires the 383.408 s stereo master.')

// One varispeed pass, just under 2% slower. At 100 BPM every beat
// spans exactly 36 frames, including the five relay clicks on the airstrip.
const rate=48000, beat=.6, frames=rate*168*beat
const headRate=Math.round(probe.sample_rate*100/102), speed=headRate/probe.sample_rate
const pcm=execFileSync('ffmpeg',['-nostdin','-v','error','-i',input,'-map','0:a:0','-vn',
  '-af','asetrate='+headRate+',aresample=48000:filter_size=64:cutoff=0.97','-f','f32le','-'],
  {maxBuffer:160*1024*1024})
const source=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4)
const file=Buffer.alloc(56+frames*8)
const music=new Float32Array(file.buffer,file.byteOffset+56,frames*2)
const ix=t=>2*Math.round(t*rate)
const mp3=n=>.074+n*60/102
const db=x=>10**(x/20)
function ease(t,a,b) {
  const x=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return x*x*(3-2*x)
}
function region(start,stop,sourceTime,level,attack,release) {
  const a=ix(start),b=ix(stop),offset=ix(sourceTime/speed)-a
  assert.ok(a>=0 && b<=music.length && a<b && a+offset>=0 && b+offset<=source.length)
  const gain=db(level)
  for(let i=a;i<b;i+=2) {
    const t=i/(2*rate)
    const amp=gain*Math.sin(Math.PI*.5*ease(t,start,start+attack))
      *Math.sin(Math.PI*.5*ease(t,stop,stop-release))
    music[i]+=source[i+offset]*amp
    music[i+1]+=source[i+1+offset]*amp
  }
}

// Leave the starter, revs and five lamp relays exposed. Bring up a
// filtered pulse as the camera lifts over the roofs at Brekka.
region(0,5.43,351.54,-2.8,.37,1.14)
region(3.82,7.05,362.03,-4.6,.94,1.18)
region(4.8,7.187,mp3(555),-6.5,1.16,.060)

// Two breaths. Hold the summit over wind, let the final snare ring
// out across the beach, then leave the last few frames to the waves.
region(28.62,32.21,362.03,-.49,.29,.84)
region(94.36,98.61,352.47,.24,.61,1.86)
region(96.88,100.62,365.49,-.71,1.28,1.84)

// Destination beat, source beat and trim in dB. Source offsets
// are always absolute to prevent drift in the camera transitions.
const cue = [
  [12,20,-.86],
  [20,540,-1.2],
  [27,282,-.4],
  [35,411,.24], // Enter at the Áin cut, one beat before the hook at 21.6 s.
  [48,null],
  [53,523,.1],
  [56.5,151.5,.23],
  [66.5,325.5,.07],
  [72,504,-.79], // Keys under eleven two-beat portraits.
  [94,316,.35],
  [106,468,.03],
  [114,556,.19],
  [120,412,.04],
  [135,523,-.1],
  [138,348,.31],
  [154.74,571.74,-.49],
  [158.15,null]
].map(([dest,...source])=>[dest*beat,...source])
for(let i=0;i<cue.length-1;i++){
  const [a,n,level]=cue[i], b=cue[i+1][0]
  if(n===null)continue
  const lead=i>0 && cue[i-1][1]===null ? .026 : .073
  const stop=cue[i+1][1]===null
  // Equal-power splices in the 60 milliseconds just before the drum.
  region(a-lead,stop?b:b-.013,mp3(n)-lead*speed,level,lead-.013,stop?.21:.060)
}

// Stereo throws on selected syllables and keyboard notes. Read dry samples
// in reverse order, so earlier notes cannot feed their own future copies.
function send(start,end,stop,beats,level) {
  for(let c=0;c<2;c++) {
    const lag=ix(beat*beats+c*.022)
    let lp=0,hp=0
    for(let i=ix(end)-2+c;i>=ix(start);i-=2) {
      const t=i/(rate*2)
      lp+=(music[i]-lp)*.36
      hp+=(lp-hp)*.049
      const tap=(lp-hp)*ease(t,start,start+.034)*ease(t,end,end-.07)
      let g=level
      for(let j=i+lag;j<ix(stop);j+=lag,g*=.47)
        music[j]+=tap*g*ease(j/(rate*2),stop,stop-.41)
    }
  }
}
send(1.19,3.16,6.63,.75,.28)
send(5.23,6.61,7.86,1.5,.19)
send(18.76,19.92,20.97,1.5,.17)
send(27.73,28.77,31.63,.75,.43)
send(29.37,30.71,31.59,1,.29)
send(62.71,63.32,65.12,.75,.15)
send(95.68,98.14,100.57,1.5,.41)

// Thin the texture on the upbeat before each scene change.
const folds=[
  [16.15,16.55,16.74,16.797,.50],
  [20.18,20.78,20.93,20.999,.31],
  [28.21,28.73,28.88,29.53,.45],
  [33.23,33.52,33.67,33.897,.58],
  [42.87,43.05,43.14,43.198,.46],
  [55.66,56.14,56.31,56.398,.87],
  [71.43,71.87,71.93,71.998,.44],
  [82.14,82.58,82.71,82.798,.92],
]
const filters=[{lo:0,top:0},{lo:0,top:0}]
for(let i=0;i<frames;i++) {
  const t=i/rate
  let gain=1,filter=0
  if(t<7.2) {
    filter=.31*(1-ease(t,4.1,7.15))+.56*ease(t,4.2,5.16)*(1-ease(t,5.63,7.17))
    gain=.73+.27*ease(t,3.75,7.1)
  }
  for(const [a,b,c,d,depth] of folds) {
    if(t<a || t>d)continue
    const phase=ease(t,a,b)*ease(t,d,c)
    gain*=1-phase*depth
    filter=phase
  }
  // Give each of the five diesel voices a little room. Hand the
  // downbeat back to the full recording as the fleet forms up.
  gain*=db(-1.55*ease(t,59.7,60.22)*ease(t,70.15,69.36))
  gain*=1-.23*ease(t,94.99,95.75)
  const pole=.014+.62*(1-filter)**3
  for(let c=0;c<2;c++) {
    const state=filters[c], j=i*2+c
    state.lo+=(music[j]-state.lo)*pole
    state.top+=(state.lo-state.top)*pole
    music[j]=gain*(music[j]*(1-filter)+filter*state.top)
  }
}

// The source master already has very little peak headroom. Leave real
// headroom here for the film instead of clipping or adding compression.
let peak=0
const trim=db(-5.63)
for(let i=0;i<music.length;i++){
  music[i]*=trim
  peak=Math.max(peak,Math.abs(music[i]))
}
function rms(a,b) {
  let p=0
  for(let i=ix(a);i<ix(b);i++) p+=music[i]**2
  return 10*Math.log10(p/(ix(b)-ix(a)))
}
assert.ok(peak>.25 && peak<.96,'Nonfinite samples, silence or excessive peak')
assert.equal(rms(100.65,100.8),-Infinity)
assert.ok(rms(0,4.8)<-24 && rms(95.3,100.8)<-24)
for(const t of [7.2,21,21.6,31.8,43.2,56.4,72,82.8])assert.ok(rms(t,t+.14)>-25,'Missing downbeat at '+t)
file.write('RIFF')
file.writeUInt32LE(file.length-8,4)
file.write('WAVEfmt ',8)
file.writeUInt32LE(16,16)
file.writeUInt16LE(3,20)
file.writeUInt16LE(2,22)
file.writeUInt32LE(rate,24)
file.writeUInt32LE(rate*8,28)
file.writeUInt16LE(8,32)
file.writeUInt16LE(32,34)
file.write('fact',36)
file.writeUInt32LE(4,40)
file.writeUInt32LE(frames,44)
file.write('data',48)
file.writeUInt32LE(frames*8,52)
mkdirSync(destination,{recursive:true})
writeFileSync(next,file)
renameSync(next,final)
console.log({frames,rate,channels:2,samplePeakDb:20*Math.log10(peak),
  opening:rms(0,4.8),main:rms(7.2,94.8),mountain:rms(28.8,31.8),closing:rms(95.3,100.8),
  sha256:createHash('sha256').update(file).digest('hex')})
