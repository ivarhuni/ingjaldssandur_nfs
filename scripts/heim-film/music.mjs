// Decode the user's original recording once, from its first sample.
// Motion and foley are edited against that clock. It never follows the cuts.
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import { readFileSync,writeFileSync,renameSync,rmSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { EngineCore } from '../../src/engine-core-worklet.js'
import { rate,frames,duration,field,motors,clip,ease,db,lerp,white,mark,cues,strike,rush,note,wind } from './foley.mjs'
const {engineSpecs}=await import('../../src/engine-specs.ts')
const {gravelStrip}=await import('../../src/descent-audio.ts')
const cuts=JSON.parse(readFileSync(new URL('./cuts.json',import.meta.url)))
assert.equal(cuts.at(-1)[0],duration)
const cueTicks=JSON.parse(readFileSync(new URL('./cue-ticks.json',import.meta.url)))
const pilot=process.argv[3]==='--pilot'
assert.equal(process.argv.length,pilot?4:3,'Supply the local stereo MP3, optionally followed by --pilot')
const folder=resolve(import.meta.dirname,'../../.studio/heim/film')
const file=name=>join(folder,name)
const input=resolve(process.argv[2]),base=pilot?'pilot':'mix'
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-v','error',...args],{maxBuffer:48*1024*1024})
const probe=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_streams','-of','json',path])).streams[0]
const source=probe(input)
assert.equal(source.channels,2)
assert(Math.abs(+source.duration-383.408)<.15,'Expected the supplied recording')
const decoded=ff('-i',input,'-map','0:a:0','-vn','-af','aresample=48000:filter_size=64:cutoff=0.97,atrim=end_sample='+frames,'-f','f32le','-')
const music=new Float32Array(decoded.buffer,decoded.byteOffset,decoded.length/4)
assert.equal(music.length,frames*2)
const samples=800
const gravel=[0,1].map(side=>{
  const a=new Float32Array(rate*3+side*173)
  gravelStrip(a,Float32Array.from({length:a.length},white),rate,side*rate)
  return a
})
function sound(t,event,pan) {
  const {kind,item,traded}=event
  mark(t,kind,{item,traded})
  if(kind==='pickup'){
    strike(t,'cog',-16,pan)
    note(t+.045,755,980,.24,-21,pan)
    if(traded)note(t+.185,1175,1480,.26,-18,pan)
  }else if(kind==='pad'){
    for(let i=0;i<4;i++)strike(t+.035*i,'lever',-18,-.3+i*.2,.8+i*.21)
    rush(t,.57,1600,-19,-.32,.47)
  }else if(kind==='hit'||kind==='block'){
    strike(t,kind==='block'?'rail':item==='tyre'?'tyre':item==='bale'?'hay':'panel',-12,pan)
    note(t,154,57,.34,-16,pan)
    rush(t,.44,885,-19,pan)
  }else if(kind==='use'){
    const thrown=item==='bale'||item==='tyre'
    strike(t,thrown?'tyre':'lever',-16,pan)
    if(item==='bale')strike(t+.025,'hay',-16,pan,1.3)
    rush(t,thrown?.6:.36,thrown?755:2100,-18,pan,-pan)
  }else if(kind==='warning')note(t,879,854,.19,-24,pan)
}
const dateOf=id=>cuts.find(c=>c[1]===id)[0]
wind(0,5.2,-32,'hill',.75)
wind(dateOf('tyre')-.26,8.42,-32,'rain',.45)
wind(dateOf('crossing')-.46,3.74,-30,'rain',.48)
wind(dateOf('home')-.6,duration-dateOf('home')+.52,-31,'sea',.75)
const L=new Float32Array(samples),R=new Float32Array(samples)
let unit,lastId,gain=0,pan=0,grit=0,prev
for(const [i,[at,id]] of cuts.slice(0,-1).entries()){
  const start=Math.round(at*60),stop=Math.round(cuts[i+1][0]*60)
  const path=file('shots/'+String(i).padStart(2,'0')+'-'+id+'.json')
  const {name,count,mic}=JSON.parse(readFileSync(path))
  assert.equal(name,id)
  assert.equal(count,stop-start)
  if(['brekka','hlada','home'].includes(id)){
    assert.equal(mic.length,0)
    unit=lastId=prev=undefined
    pan=gain=0
    continue
  }
  assert(mic.length===count||pilot&&mic.length===3,id+' is missing a full camera track')
  const wet=['tyre','slick','guard','crossing'].includes(id)
  const next=cuts[i+1][1]
  for(let n=0;n<count;n++){
    const m=mic.length===count?mic[n]:mic[Math.min(2,Math.floor(n/count*3))]
    const t=(start+n)/60
    const fresh=m.id!==lastId
    if(fresh){unit=new EngineCore(rate,engineSpecs[m.id]);lastId=m.id;prev=undefined}
    const side=m.pan*.65
    if(prev&&n){
      if(m.gear!==prev.gear)strike(t,'lever',-23,side)
      if(m.drift>prev.drift)note(t,[0,659,880,1175][m.drift],m.drift===3?1320:910,.3,-22,side)
      if(m.release&&!prev.release){
        mark(t,'release',{tier:m.release})
        rush(t,.5,1780,-18,-.26,.45)
        note(t,145,47,.33,-19,side)
      }
      if(m.streak>prev.streak)note(t,888,1320,.34,-19,side)
      if(id==='grid'&&m.tick===cueTicks.green){
        strike(t,'lever',-15,.13)
        note(t,838,852,.4,-19)
      }
      if(id==='stripe'&&m.tick===cueTicks.finish){
        mark(t,'finish')
        rush(t,.5,1310,-17,-.48,.55)
      }
    }
    for(const event of m.events)sound(t,event,side)
    const cut=prev&&n&&prev.gear!==m.gear
    unit.render(L,R,m.rpm,m.throttle,cut?1:0,m.boost?1:0)
    const level=db((m.id.startsWith('massey')?-10:-12)+(at<16?-2:0))*Math.min(1,9/(m.d+2))
    const roll=clip(m.speed/33)
    for(let j=0;j<samples;j++){
      const idx=(start+n)*samples+j,sec=idx/rate
      const gate=ease(sec,at,at+.016)*(['hlada','home'].includes(next)?ease(sec,stop/60,stop/60-.25):ease(sec,stop/60,stop/60-.024))
      gain+=(level-gain)*.00068
      pan+=(side-pan)*.00063
      grit+=.31+roll
      for(let c=0;c<2;c++){
        const strip=gravel[c],p=grit%strip.length,b=Math.floor(p)
        const road=wet?white()*.037:lerp(strip[b],strip[(b+1)%strip.length],p-b)*.23
        const leftRight=c?R[j]:L[j]
        motors[idx*2+c]=gain*gate*(leftRight+Math.sqrt(roll)*road)*Math.sqrt(1+(c?pan:-pan))
      }
    }
    prev=m
  }
}
const stereo=new Float32Array(frames*2)
let sumMusic=0,sumFx=0
for(let i=0;i<frames;i++){
  const t=i/rate
  // The supplied MP3 peaks above digital full scale. Leave fixed headroom
  // for engine and item transients, with no ducking or cut-specific edits.
  const gain=db(-4.7)*ease(t,duration-.025,duration-1.51)
  for(let c=0;c<2;c++){
    const n=i*2+c,fx=(motors[n]+field[n])*lerp(db(-13),1,ease(t,8.1,11.83))
    sumFx+=fx*fx
    sumMusic+=music[n]*music[n]
    stereo[n]=gain*(music[n]+fx)
  }
}
const raw=file(base+'-next.f32'),out=file(base+'-next.wav')
writeFileSync(raw,new Uint8Array(stereo.buffer))
try{
  ff('-y','-f','f32le','-ar','48000','-ac','2','-i',raw,'-af','alimiter=limit=0.80:attack=5:release=75:level=false:latency=true,apad,atrim=end_sample='+frames,'-ar','48000','-c:a','pcm_s24le',out)
}finally{rmSync(raw,{force:true})}
const wav=probe(out)
assert.deepEqual([+wav.sample_rate,wav.channels,wav.duration_ts],[rate,2,frames])
const report=spawnSync('ffmpeg',['-nostdin','-hide_banner','-i',out,'-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8'})
assert.equal(report.status,0)
const summary=report.stderr.split('Summary:').at(-1)
const read=tag=>Number(summary.match(new RegExp(tag+': +(-?[0-9.]+)'))?.[1])
const levels={loudness:read('I'),range:read('LRA'),peak:read('Peak'),fxRelativeDb:10*Math.log10(sumFx/sumMusic)}
console.log({levels,frames,cues:cues.length,pilot})
assert(levels.loudness>=-16&&levels.loudness< -12&&levels.peak< -1)
const sha256=createHash('sha256').update(readFileSync(out)).digest('hex')
writeFileSync(file(base+'-check.json'),JSON.stringify({sha256,sourceSeconds:+source.duration,frames,levels,cues},null,2)+'\n')
renameSync(out,file(base+'.wav'))
