// 30 bars, cut directly from the local recording. No track is bundled.
// All offsets count beats in the 102 BPM source, including the rain pre-roll.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {rate, frames, ease, db} from './studio.mjs'

export function score(input) {
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0',
    '-show_entries','stream=sample_rate,channels,duration','-of','json',input])).streams[0]
  assert.equal(probe.channels,2)
  assert.ok(Math.abs(+probe.duration-383.408)<.15,'Expected the supplied 383.408 s recording')
  const headRate=Math.round(probe.sample_rate*100/102), speed=headRate/probe.sample_rate
  const pcm=execFileSync('ffmpeg',['-nostdin','-v','error','-i',input,'-map','0:a:0','-vn',
    '-af','asetrate='+headRate+',aresample=48000:filter_size=64:cutoff=0.97','-f','f32le','-'],
    {maxBuffer:160*1024*1024})
  const source=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4)
  const music=new Float32Array(frames*2)
  function region(start,end,original,trim,fadeIn,fadeOut) {
    const offset=Math.round((original/speed-start)*rate)
    const a=Math.round(start*rate), b=Math.round(end*rate), gain=db(trim)
    assert.ok(a>=0 && b<=frames && a+offset>=0 && b+offset<=source.length/2)
    for(let i=a;i<b;i++) {
      const t=i/rate
      const level=gain*Math.sin(Math.PI/2*ease(t,start,start+fadeIn)*ease(t,end,end-fadeOut))
      music[i*2]+=source[(i+offset)*2]*level
      music[i*2+1]+=source[(i+offset)*2+1]*level
    }
  }
  function bars(first,last,from,trim=0,fade=.052) {
    const lead=.065
    region(first*.6-lead,last*.6-.013,.074+from*(60/102)-lead*speed,trim,lead-.013,fade)
  }

  // Rain and electric piano. Leave the first ignition exposed between
  // the wind at Sæból and the quiet opening drum break.
  region(0,6.81,351.63,.8,.33,1.08)
  region(3.31,7.2,8.126,-3.8,.75,.19)
  bars(12,19,20,-3.4)
  bars(19,28,539,-3.1)
  bars(28,36,498,-2.7,.19)
  // All the drums fall away. The riders take their places. Bring in the
  // whispered pickup and leave its first refrain unbroken through green.
  region(21.22,25.89,364.11,-3,.31,1.14)
  bars(41.75,60,49.75,-.84)
  bars(60,83,524,-.45)
  bars(83,107,403,-.52,.12)
  // Strike the same opening bass chord on Jói's photographed crossing.
  // Drop the following snare. The last key rings into the held orbit.
  bars(107,107.94,20,-1.28,.18)
  region(64.24,71.95,361.25,2.08,.67,1.48)

  // Echoes are staggered across the valley. Each tap reads only its dry
  // original, so the last guitar note can hang over the change to piano.
  function throwNote(a,b,end,delay,gain) {
    for(let c=0;c<2;c++) {
      let low=0,dc=0
      const step=Math.round((delay+.028*c)*rate)
      for(let i=Math.round(b*rate);i>=Math.round(a*rate);i--) {
        const t=i/rate
        low+=(music[i*2+c]-low)*.39
        dc+=(low-dc)*.024
        const tone=(low-dc)*ease(t,a,a+.045)*ease(t,b,b-.05)
        for(let j=i+step,k=gain;j<end*rate;j+=step,k*=.43)
          music[j*2+1-c]+=tone*k*ease(j/rate,end,end-.26)
      }
    }
  }
  throwNote(3.33,4.47,7.09,.6,.22)
  throwNote(20.95,21.55,23.91,.45,.36)
  throwNote(25.34,25.985,27.27,.3,.15)
  throwNote(64.19,64.66,66.63,.6,.31)

  // A narrowing perspective pushes the listener inside the cab. Lift
  // again before each exterior cut. Protect the count and impact attacks.
  const pulls=[
    [6.12,6.82,7.05,7.2,.56,.73],
    [10.82,11.27,11.46,12.16,.4,.63],
    [15.05,15.48,15.56,15.62,.64,.81],
    [20.96,21.54,21.68,22.41,.43,.62],
    [24.55,25.01,25.56,26.13,.22,.61],
    [35.33,35.85,35.94,36,.59,.88],
    [41.99,42.75,43.12,43.2,.72,.89],
    [46.61,47.09,47.89,48.35,.23,.64],
    [54.67,55.13,55.16,55.2,.48,.83],
    [59.47,59.88,59.96,60,.46,.55],
    [63.73,64.05,64.112,64.184,.62,.73],
  ]
  const lp=[0,0]
  for(let i=0;i<frames;i++) {
    const t=i/rate
    let gain=.52, depth=0
    for(const [a,b,c,d,dip,soften] of pulls) {
      if(t<a || t>d) continue
      const amount=ease(t,a,b)*ease(t,d,c)
      gain*=1-dip*amount
      depth=soften*amount
    }
    const pole=.014+.76*(1-depth)**3
    for(let c=0;c<2;c++) {
      const j=i*2+c
      lp[c]+=(music[j]-lp[c])*pole
      music[j]=gain*(music[j]+depth*(lp[c]-music[j]))
    }
  }
  return music
}
