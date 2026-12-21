import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sceneCues } from '../src/cutscene'
import { films } from '../src/cutscenes'
import type { SceneCueName } from '../src/scene-cues'
import { foleyRate, renderBed, renderCue } from '../src/scene-foley'
import { SceneSound } from '../src/scene-sound'
import { StoryVoice } from '../src/story-voice'

const names:readonly SceneCueName[]=['felt','call','title','clue','plan','button','solved','boots','jacket','door','switch','cloth','bell',
  'start','launch','cheer','hiss','ident','key','buzz','reed']
const level=(data:Float32Array)=>{
  let peak=0,sum=0
  for(const v of data) {peak=Math.max(peak,Math.abs(v));sum+=v*v}
  return {peak,rms:Math.sqrt(sum/data.length)}
}

test('every scene sound is made in code: heard, never clipped, closed at both ends and the same each time',()=>{
  for(const name of names) {
    const data=renderCue(name), {peak,rms}=level(data)
    assert.ok(data.length>foleyRate*.05,name)
    assert.ok(data.every(Number.isFinite),name)
    assert.ok(peak>.04 && peak<=1,name+' peaks at '+peak)
    assert.ok(rms>.004,name+' is as quiet as '+rms)
    assert.ok(Math.abs(data[data.length-1])<.02,name+' is cut off at '+data[data.length-1])
    assert.deepEqual(renderCue(name),data,name)
  }
  // An engine held for as long as the scene asks.
  assert.ok(Math.abs(renderCue('start',{pitch:.62,seconds:5}).length/foleyRate-5)<.01)
  assert.notDeepEqual(renderCue('start',{pitch:.62}),renderCue('start',{pitch:1.2}))
})

test('the music of a film is as long as the film and has no hole in it',()=>{
  for(const {scene,bed} of Object.values(films))if(bed) {
    const data=renderBed(bed.name,scene.total)
    assert.ok(Math.abs(data.length/foleyRate-scene.total)<.1)
    assert.ok(level(data).peak<=1)
    // The radio finds the station first; the band comes in after a second.
    for(let t=1;t<scene.total-1;t+=.5)
      assert.ok(level(data.subarray(t*foleyRate,(t+.5)*foleyRate)).rms>.008,bed.name+' is silent at '+t)
    assert.ok(bed.steps.every((s,i)=>!i||s.t>bed.steps[i-1].t))
  }
})

// A context that writes down what is started and stopped.
function studio() {
  const started:{at:number,offset:number,length:number,loop:boolean,stopped?:number}[]=[]
  const param=(value=0)=>({value,setTargetAtTime(v:number){this.value=v},setValueAtTime(v:number){this.value=v},
    linearRampToValueAtTime(v:number){this.value=v},cancelScheduledValues(){}})
  const node=()=>({connect(to:unknown){return to},disconnect(){}})
  const gains:ReturnType<typeof param>[]=[]
  const ctx={currentTime:0,sampleRate:48000,
    createGain:()=>{const gain=param(1);gains.push(gain);return {...node(),gain}},
    createBiquadFilter:()=>({...node(),type:'',frequency:param(),Q:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    createBuffer:(_:number,length:number,rate:number)=>({duration:length/rate,getChannelData:()=>new Float32Array(length)}),
    createBufferSource:()=>({...node(),buffer:undefined as undefined|{duration:number},loop:false,onended:null,row:undefined as undefined|typeof started[number],
      start(_at=0,offset=0){this.row={at:ctx.currentTime,offset,length:this.buffer!.duration,loop:this.loop};started.push(this.row)},
      stop(at=ctx.currentTime){if(this.row)this.row.stopped=at}})}
  return {ctx,started,gains}
}
const ear={eye:{x:-640,y:40,z:-760},rightX:1,rightZ:0}

test('cues sound once on the film’s clock, hold their breath in a pause and end with a skip',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {ctx,started}=studio()
  const {scene,bed}=films['i-fyrra'], cues=sceneCues(scene)
  const sound=new SceneSound(ctx as unknown as AudioContext,{} as AudioNode,{} as AudioNode,cues,bed,scene.total)
  const run=(from:number,to:number)=>{for(let s=from;s<to;s+=1/60) {ctx.currentTime+=1/60;t.mock.timers.tick(1000/60);sound.frame(s,ear)}}
  run(0,8)
  const songs=()=>started.filter(s=>Math.abs(s.length-scene.total)<.1)
  assert.equal(songs().length,1,'one song')
  assert.equal(started.length-1,cues.filter(c=>c.at<8-1/60).length)
  // Paused: frame() is not called. The song stops and comes back where it was.
  ctx.currentTime+=5
  t.mock.timers.tick(5000)
  assert.ok(songs()[0].stopped)
  run(8,9)
  assert.equal(songs().length,2)
  assert.ok(Math.abs(songs()[1].offset-8)<.05)
  const before=started.length
  sound.skip()
  assert.ok(started.every(s=>s.stopped!==undefined || s.at+s.length<ctx.currentTime || s.stopped===undefined && !s.loop && s.length<1.5))
  run(9,20)
  assert.equal(started.length,before,'nothing sounds after a skip')
})

test('a line plays by its id, tells where it is and when it was heard, and a silent radio line squelches',async()=>{
  const sources:{offset:number,stops:number,buffer?:AudioBuffer,onended:(()=>void)|null}[]=[], reads:string[]=[]
  const ctx={currentTime:4,sampleRate:24000,createBufferSource() {
    const s={offset:0,stops:0,onended:null,connect(){},disconnect(){},start(_:number,offset:number){this.offset=offset},stop(){this.stops++}}
    sources.push(s)
    return s
  }}
  const voice=new StoryVoice(ctx as unknown as AudioContext,{} as AudioNode,()=>{},async(_,id)=>{
    reads.push(id)
    return id==='missing'?undefined:{duration:2} as AudioBuffer
  })
  voice.enable(true)
  let heard=0
  voice.play('a-line',()=>heard++)
  assert.equal(voice.position,undefined,'not before it sounds')
  await new Promise<void>(r=>setImmediate(r))
  ctx.currentTime+=.75
  assert.equal(voice.position,.75)
  voice.enable(false)
  ctx.currentTime+=9
  voice.enable(true)
  assert.equal(sources[1].offset,.75,'a pause holds the line')
  assert.equal(voice.position,.75)
  sources[1].onended!()
  assert.equal(heard,1)
  assert.equal(voice.position,undefined)
  voice.play('missing',()=>heard++)
  await new Promise<void>(r=>setImmediate(r))
  assert.equal(heard,1,'a missing recording is not a heard one')
  assert.deepEqual(reads,['a-line','missing'])
  voice.clear()
})
