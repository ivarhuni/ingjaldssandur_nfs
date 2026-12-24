import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { RoadworksPlay, type PlayInput } from '../src/roadworks-play'
import { CueDirector, roadworksCueId, roadworksCues, roadworksRadio } from '../src/roadworks-voice'
import { storyVoiceClips } from '../src/story-voices'

const store=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}}
type Child=(i:number,play:RoadworksPlay)=>PlayInput
const children:Record<string,Child>={
  eager:(i,play)=>({throttle:1,steer:0,press:play.wants!=='none'&&i%12===0,held:play.wants==='hold'||play.charging&&play.charge<.95,kvitta:i%50===0}),
  idle:()=>({throttle:0,steer:0,press:false,held:false}),
  masher:i=>({throttle:i%90<60?1:0,steer:Math.sin(i/20),press:i%3===0,held:false,kvitta:i%7===0}),
}

test('T8: one line at a time, no repeated praise, few hints, no nagging, never 10 s of silence while waiting',()=>{
  for(const [name,child] of Object.entries(children)) {
    const play=new RoadworksPlay(false,store())
    const voice=new CueDirector(()=>true)
    voice.open()
    const dt=1/30
    let lastPress=-1e9,longest=0,quiet=0,lastPraise='',time=0
    const hintsAtSpot=new Map<string,number>()
    const playing=new Set<string>()
    let previous=0
    for(let i=0;i<30*700&&play.phase==='drive';i++) {
      const input=child(i,play)
      play.update(dt,input)
      time+=dt
      for(const e of play.events) {
        if(e.kind==='press')lastPress=time
        voice.hear(e,play)
      }
      const busy=play.work>0&&play.work<1
      const waiting=play.wants!=='none'
      voice.update(dt,busy,waiting)
      const cue=voice.cue
      if(voice.index!==previous&&cue) {
        playing.add(cue.id)
        assert.ok(playing.size>=1)
        if(cue.priority==='praise') {
          assert.notEqual(cue.id,lastPraise,name+': the same praise twice running')
          lastPraise=cue.id
        }
        if(cue.priority==='instruction') {
          assert.ok(time-lastPress>=2-1e-6,name+': '+cue.id+' within 2 s of a press')
          assert.ok(!busy,name+': '+cue.id+' during a stroke')
          const key=play.step+'-'+play.spot
          // The demo line rides with the demo stroke; it is not a hint.
          if(!['roadworks-go','roadworks-back','roadworks-demo'].includes(cue.id))hintsAtSpot.set(key,(hintsAtSpot.get(key)??0)+1)
        }
      }
      previous=voice.index
      quiet=cue?0:quiet+dt
      if(waiting&&!play.success)longest=Math.max(longest,quiet)
    }
    assert.equal(play.phase,'done',name)
    for(const [spot,n] of hintsAtSpot)assert.ok(n<=2,name+' '+spot+': '+n+' hints')
    assert.ok(longest<10,name+': '+longest.toFixed(1)+' s of silence')
    assert.ok(voice.heard.includes('roadworks-name-6')&&voice.heard.includes('roadworks-job-6'),name)
  }
})

test('T9: captions in both languages, speakers who are not the heroes, lengths, radio only for Adda Langamma',()=>{
  const ids=new Set<string>()
  roadworksCues.forEach((c,i)=>{
    assert.ok(!ids.has(c.id));ids.add(c.id)
    assert.ok(c.is.length>0&&c.en.length>0,c.id)
    assert.ok(!['aron','joi'].includes(c.speaker),c.id)
    assert.equal(c.radio,c.speaker==='arelia',c.id)
    assert.equal(roadworksCueId(i+1),c.id)
    assert.equal(roadworksRadio(i+1),c.radio)
    const clip=storyVoiceClips[c.id]
    if(clip) {
      assert.equal(clip.text,c.is,c.id)
      assert.equal(clip.speaker,c.speaker,c.id)
      assert.ok(clip.duration<=c.max+.05,c.id+' '+clip.duration+' > '+c.max)
    } else assert.equal(c.tier,2,c.id+' core cue without a clip')
    setLanguage('en');assert.equal(c.text,c.en)
    setLanguage('is');assert.equal(c.text,c.is)
  })
  assert.equal(roadworksCueId(0),undefined)
  assert.equal(roadworksRadio(0),false)
  assert.equal(roadworksCues.filter(c=>c.tier===1).length,34)
})

test('T16: no core cue is still a draft',()=>{
  assert.deepEqual(roadworksCues.filter(c=>c.draft).map(c=>c.id),[])
})
