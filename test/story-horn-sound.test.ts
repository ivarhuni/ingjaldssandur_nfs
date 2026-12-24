import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack } from '../src/audio'
import { kWeighting } from '../src/loudness'
import type { HornVoice } from '../src/story-horn'
import { drawStrip, stripRate } from '../src/strip-bank'
import { valleyStrips, type ValleyClip } from '../src/valley-strips'

// Renders the chime on the cue bus and horns on the dry effects path: tones with
// the same envelopes Studio.note (a pluck) and Studio.hold (a held tone) apply,
// horns from the strips themselves, then meters them: momentary loudness (BS.1770, 400 ms) and how long the
// sound stays within 6 dB of its loudest 10 ms. The naive waves here carry
// more upper harmonics than Web Audio's band-limited oscillators, so square
// and sawtooth horns read up to about 2 LU louder than they render; the
// horns rendered through the real mixer sit within 0.2 LU of the chime.
const rate=48000
type Part={strip?:Float32Array,held:boolean,at:number,voice:string,pitch:number,length:number,gain:number,attack:number,
  release:number,endPitch?:number,glide?:number}
function record(play:(audio:Soundtrack)=>void) {
  const parts:Part[]=[],sfx={},cues={},names=Object.keys(valleyStrips)
  const audio=new Soundtrack()
  audio.mode('race')
  Object.assign(audio,{master:1,sfx:1,studio:{ctx:{currentTime:0},sfx,cues,
    note(out:unknown,at:number,voice:string,pitch:number,length:number,gain:number,_pan=0,attack=.004,
      endPitch?:number,glide?:number) {
      assert.equal(out,cues)
      parts.push({held:false,at,voice,pitch,length,gain,attack,release:.008,endPitch,
        glide:glide ?? Math.min(.09,length*.65)})
    },
    hold(out:unknown,at:number,voice:string,pitch:number,length:number,gain:number,attack=.015,
      release=.06,endPitch?:number) {
      assert.equal(out,sfx)
      parts.push({held:true,at,voice,pitch,length,gain,attack,release,endPitch,glide:length})
    },
    valley:{play(out:unknown,at:number,name:ValleyClip,gain=1) {
      assert.equal(out,sfx)
      const {left,right}=drawStrip(valleyStrips[name],1+names.indexOf(name)*6007)
      parts.push({strip:left.map((v,i)=>(v+right[i])/2),held:true,at,voice:name,pitch:0,length:left.length/stripRate,gain,attack:0,release:0})
    }}}})
  play(audio)
  assert.ok(parts.length)
  return parts
}
function wave(voice:string,phase:number) {
  const p=phase-Math.floor(phase)
  if(voice==='sine')return Math.sin(2*Math.PI*p)
  if(voice==='square')return p<.5?1:-1
  if(voice==='sawtooth')return 2*p-1
  return p<.5?4*p-1:3-4*p
}
function render(parts:Part[]) {
  const x=new Float32Array(rate*1.5)
  for(const q of parts) {
    if(q.strip) {
      for(let i=Math.round(q.at*rate);i<Math.min(x.length,(q.at+q.length)*rate);i++) x[i]+=q.gain*q.strip[Math.floor((i/rate-q.at)*stripRate)]
      continue
    }
    let phase=0
    for(let i=Math.round(q.at*rate);i<Math.min(x.length,(q.at+q.length+q.release)*rate);i++) {
      const t=i/rate-q.at
      const hz=q.endPitch?q.pitch*(q.endPitch/q.pitch)**Math.min(1,t/q.glide!):q.pitch
      phase+=hz/rate
      const body=q.held?q.gain:q.gain*.004**((t-q.attack)/(q.length-q.attack))
      const level=t<q.attack?q.gain*t/q.attack:t<q.length?body:
        (q.held?q.gain:q.gain*.004)*Math.max(0,1-(t-q.length)/q.release)
      x[i]+=level*wave(q.voice,phase)
    }
  }
  return x
}
function meter(x:Float32Array) {
  const [s,h]=kWeighting(rate)
  const sum=new Float64Array(x.length+1)
  let x1=0,x2=0,y1=0,y2=0,z1=0,z2=0
  for(let i=0;i<x.length;i++) {
    const y=s[0]*x[i]+s[1]*x1+s[2]*x2-s[3]*y1-s[4]*y2
    x2=x1;x1=x[i]
    const z=h[0]*y+h[1]*y1+h[2]*y2-h[3]*z1-h[4]*z2
    y2=y1;y1=y;z2=z1;z1=z
    sum[i+1]=sum[i]+z*z
  }
  const window=rate*.4,step=rate/100
  let loudest=0
  for(let i=0;i+window<=x.length;i+=step)loudest=Math.max(loudest,(sum[i+window]-sum[i])/window)
  const frames:number[]=[]
  for(let i=0;i+step<=x.length;i+=step) {
    let e=0
    for(let j=i;j<i+step;j++)e+=x[j]*x[j]
    frames.push(e/step)
  }
  const peak=Math.max(...frames)
  // Both speakers carry the same signal.
  return {lufs:-.691+10*Math.log10(2*loudest),held:frames.filter(e=>e>=peak/4).length/100}
}

// The chime of a success was made 6 LU softer on 23 December 2026 (the owner heard a siren). A horn is his own
// press and keeps the loudness the two shared before.
const honk=-19
test('every Kvitta voice is about as loud as the others, louder than the chime, and a horn is held, not plucked',()=>{
  const chime=meter(render(record(audio=>audio.chime(784))))
  const voices:HornVoice[]=['car','tractor','rover','bike','aircraft','radio','bleat']
  for(const voice of voices) {
    const {lufs,held}=meter(render(record(audio=>audio.horn(voice))))
    assert.ok(Math.abs(lufs-honk)<=2.5,voice+' '+lufs.toFixed(1)+' LUFS')
    assert.ok(lufs>chime.lufs+2,voice+' '+lufs.toFixed(1)+' LUFS against the chime '+chime.lufs.toFixed(1))
    // A honk sounds for a quarter second or more, beeps included.
    if(voice!=='radio' && voice!=='bleat')assert.ok(held>=.25,voice+' held '+held+' s')
  }
})
