import assert from 'node:assert/strict'
import test from 'node:test'
import type { StuntStudio } from '../src/audio'
import { jumpLip } from '../src/race-jumps'
import { loopStations } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { landingWeight, StuntMix, StuntSound, type StuntLayers } from '../src/stunt-sound'
import { racingTracks, tracks } from '../src/tracks'

const driver = (distance:number, speed=48, lateral=0) => ({distance,speed,lateral})
const brekka = racingTracks.find(track => track.id==='brekka')!
const {jumps:[jump],loops:[loop],fords:[ford]} = raceStunts(brekka)
const lip = jump.start + jumpLip*(jump.end-jump.start)

test('each ramp, ford and loop plays once across frame rates and laps', () => {
  for (const track of racingTracks) {
    const {jumps,fords,loops} = raceStunts(track)
    for (const fps of [12,60,144]) {
      const mix = new StuntMix(track), speed = 62
      const heard:string[] = []
      for (let i=0; i/fps*speed < 2*track.length; i++) {
        const t = i/fps, car = driver(t*speed,speed)
        const cue = mix.update(car,1/fps,t)
        if (cue) heard.push(typeof cue==='object' ? 'key' : cue)
        assert.equal(mix.update(car,1/fps,t),undefined)
        assert.ok(mix.wind>=0 && mix.wind<=1 && mix.water>=0 && mix.water<=1)
      }
      const lap = [...jumps,...fords,...loops].sort((a,b) => a.start-b.start)
        .flatMap(section => jumps.includes(section) ? ['launch','landing'] :
          fords.includes(section) ? ['splash'] : ['key','key','key'])
      assert.deepEqual(heard,[...lap,...lap],track.id+' at '+fps+' fps')
    }
  }
})

test('four loop phrases keep the high note at the crown and the same rhythm across lanes and signed laps',()=>{
  const songs = new Set<string>()
  for (const track of racingTracks) for (const ring of raceStunts(track).loops) {
    const stations = loopStations(ring)
    const mix = new StuntMix(track)
    const phrases = new Set<string>()
    for (const fps of [12,60,144]) for (const lap of [-1,0,1]) for (const lane of [-8,0,8]) {
      const notes:number[] = []
      mix.reset()
      for (let i=0; i/fps*62 < ring.end-ring.start; i++) {
        const t = i/fps
        const cue = mix.update(driver(lap*track.length+ring.start+62*t,62,lane),1/fps,t)
        if (!cue) continue
        assert.ok(typeof cue==='object')
        const crossing = (stations[notes.length]-ring.start)/62
        const expectedLead = fps===12 ? 1/12 : 1/30
        assert.ok(Math.abs(t+cue.delay-crossing-expectedLead)<1e-9)
        assert.ok(Math.sign(cue.brightness-.5)===Math.sign(lane))
        notes.push(cue.pitch)
      }
      assert.equal(notes.length,3)
      assert.ok(notes[0]<notes[1] && notes[1]>notes[2])
      phrases.add(notes.join())
    }
    assert.equal(phrases.size,1)
    songs.add([...phrases][0])
  }
  assert.equal(songs.size,4)
})

test('an exact key crossing rings once, pauses and seeks cut its bus, and a retry starts clean', t=>{
  const notes:Parameters<StuntStudio['note']>[] = []
  const cuts:[AudioNode,number,number][] = []
  const cancelled:number[] = []
  const targets:number[] = []
  class Node {
    frequency = {setTargetAtTime(){}}
    gain = {
      setTargetAtTime(_value:number,t:number){targets.push(t)},
      cancelScheduledValues(t:number){cancelled.push(t)},
      setValueAtTime:(value:number,t:number)=>cuts.push([this as unknown as AudioNode,value,t]),
    }
    connect(n:Node) {return n}
    start() {}
    stop() {}
  }
  for (const name of ['BiquadFilterNode','AudioBufferSourceNode','StereoPannerNode']) {
    const saved = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:Node,configurable:true})
    t.after(()=>saved ? Object.defineProperty(globalThis,name,saved) : Reflect.deleteProperty(globalThis,name))
  }
  const studio = {
    ctx:{currentTime:0},hits:{prepare(){}},bus:()=>new Node(),
    note:(...voice:Parameters<StuntStudio['note']>)=>notes.push(voice),
  } as unknown as StuntStudio
  const sound = StuntSound.for(studio,{} as AudioNode,brekka)!
  const crown = loopStations(loop)[1]
  const at = (t:number,offset:number,side=-8)=>sound.update(driver(crown+offset,48,side),1/60,t)
  at(0,-.5)
  at(.01,0)
  at(.02,0)
  assert.equal(notes.length,3)
  assert.ok(notes.every(n=>n[0]===notes[0][0] && n[6]===0))
  assert.equal(notes[2][3],notes[1][3]*2.76)
  assert.ok(targets.includes(notes[0][1]),'wind ducks with the strike')
  const mute = notes[0][1]-.00033 // pause or effects off just before attack
  sound.reset(mute)
  assert.deepEqual(cuts,[[notes[0][0],0,mute]])
  assert.deepEqual(cancelled,[notes[0][1]])
  at(.15,.4)
  at(.16,-10)
  at(.17,.4)
  at(.18,-.5)
  at(1,.5)
  assert.equal(notes.length,3)
  sound.reset(1)
  at(1.1,-.5,8)
  at(1.11,0,8)
  assert.equal(notes.length,6)
  assert.notEqual(notes[0][0],notes[3][0])
  assert.equal(notes[1][3],notes[4][3])
  assert.ok(notes[5][5]>notes[2][5])
  at(1.12,-30)
  assert.deepEqual(cuts,[[notes[0][0],0,mute],[notes[3][0],0,1.12]])
  sound.stop(1.15)
})

test('a seek, a recovery, a long clock gap and a resume in midair restore only the current sound', () => {
  const mix = new StuntMix(brekka)
  const at = (t:number,d:number,dt=1/60) => mix.update(driver(d),dt,t)
  assert.equal(at(0,0),undefined)
  assert.equal(at(.02,lip+1),undefined)
  assert.ok(mix.airborne && mix.wind>0)
  assert.equal(at(.04,jump.end),undefined)
  assert.ok(!mix.airborne && !mix.wind)
  assert.equal(at(.06,lip+1),undefined)
  assert.equal(at(.08,lip-.4),undefined)
  assert.equal(at(.6,lip+.4),undefined)
  assert.equal(at(.62,lip-.4),undefined)
  assert.equal(at(.64,lip+.4,.28),undefined)
  mix.reset()
  assert.ok(!mix.airborne && !mix.wind)
  assert.equal(at(.66,lip+1),undefined)
  assert.ok(mix.airborne && mix.wind>0)
  mix.reset()
  assert.equal(at(.68,ford.start+6),undefined)
  assert.equal(mix.water,1)
  assert.equal(at(.70,ford.start+7),undefined)
})

test('air follows the arc, loop wind peaks at inversion and the bow wave follows wheel depth', () => {
  const mix = new StuntMix(brekka)
  const sample = (distance:number,speed=44,lateral=0) => mix.update(driver(distance,speed,lateral),1/60,0)
  sample(lip-.1)
  assert.equal(mix.wind,0)
  assert.equal(sample(lip+.3),'launch')
  const rise = mix.sweep
  sample(jump.start+.73*(jump.end-jump.start))
  assert.ok(mix.sweep>rise && mix.airborne)
  for (const u of [0,.25,.5,.75,1]) {
    sample(loop.start+(loop.end-loop.start)*u)
    assert.ok(!mix.airborne && Math.abs(mix.wind-Math.sin(u*Math.PI)**2)<1e-8)
    if (mix.wind) assert.ok(Math.abs(mix.sweep-u)<1e-8)
  }
  sample(ford.start+1)
  const shallow = mix.water
  sample(ford.start+8)
  assert.ok(shallow>0 && shallow<mix.water && !mix.wind)
  sample(ford.start+8,0)
  assert.equal(mix.pace,0)
  sample(ford.start+8,44,brekka.width)
  assert.equal(mix.water,0)
})

test('the open stage and older valley layouts have no stunt sounds even with matching farm IDs', () => {
  for (const track of [...tracks,road624]) {
    const mix = new StuntMix(track)
    for (const d of [lip+3,(loop.start+loop.end)/2,ford.start+8]) {
      assert.equal(mix.update(driver(d),1/60,0),undefined)
      assert.ok(!mix.airborne && !mix.water && !mix.wind)
    }
  }
})

test('a landing reports its airtime and each loop entry its length, once per lap', () => {
  for (const fps of [12,60,144]) {
    const mix = new StuntMix(brekka), speed = 48
    const air:number[] = [], loops:number[] = []
    for (let i=0; i/fps*speed < 2*brekka.length; i++) {
      const t = i/fps
      const cue = mix.update(driver(t*speed,speed),1/fps,t)
      if (cue==='landing') air.push(mix.airtime)
      else assert.ok(cue==='launch' || mix.airtime===0 || air.length>0)
      if (mix.entered) loops.push(mix.entered)
    }
    assert.equal(air.length,4)
    for (const a of air) assert.ok(a>1 && a<2.5,String(a))
    assert.deepEqual(loops,[loop.end-loop.start,loop.end-loop.start],fps+' fps')
  }
  // A seek into the middle of the loop or a resume in midair plays no entry or landing weight.
  const mix = new StuntMix(brekka)
  mix.update(driver(loop.start+40),1/60,0)
  mix.update(driver(loop.start+41),1/60,1/60)
  assert.equal(mix.entered,0)
  mix.reset()
  assert.equal(mix.airtime,0)
})

test('landing weight grows with airtime and speed and stays in range', () => {
  assert.ok(landingWeight(1.2,1)===1)
  assert.ok(landingWeight(.2,1)<landingWeight(1,1))
  assert.ok(landingWeight(1,.3)<landingWeight(1,.9))
  for (const [a,p] of [[0,0],[-1,2],[NaN,1],[9,9]]) {
    const w = landingWeight(a,p)
    assert.ok(w>=0 && w<=1,String([a,p]))
  }
})

test('the jump, the landing and the loop each reach the impact bus once', t => {
  class Node {
    frequency = {setTargetAtTime(){}}
    gain = {setTargetAtTime(){},cancelScheduledValues(){},setValueAtTime(){}}
    connect(n:Node) {return n}
    start() {}
    stop() {}
  }
  for (const name of ['BiquadFilterNode','AudioBufferSourceNode','StereoPannerNode']) {
    const saved = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:Node,configurable:true})
    t.after(()=>saved ? Object.defineProperty(globalThis,name,saved) : Reflect.deleteProperty(globalThis,name))
  }
  const heard:string[] = []
  const studio = {
    ctx:{currentTime:0},hits:{prepare(){},play(){}},bus:()=>new Node(),note(){},burst(){},duckMusic(){},
  } as unknown as StuntStudio
  const layers:StuntLayers = {
    impact:(_t,kind,intensity)=>{ assert.ok(intensity>.5 && intensity<=1); heard.push(kind) },
    setPiece:(_t,kind,seconds,strength)=>{ assert.ok(strength>0 && seconds>=0); heard.push(kind) },
    splash:(_t,intensity,pan)=>{ assert.ok(intensity>.25 && intensity<=1 && Math.abs(pan)<=1); heard.push('splash') },
  }
  const sound = StuntSound.for(studio,{} as AudioNode,brekka,layers)!
  const speed = 48
  for (let i=0; i/60*speed < brekka.length; i++) sound.update(driver(i/60*speed,speed),1/60,i/60)
  assert.deepEqual(heard,['jump','landing','loop','splash','jump','landing'])
  sound.stop(100)
})
