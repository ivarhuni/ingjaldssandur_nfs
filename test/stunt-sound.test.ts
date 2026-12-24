import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { StuntStudio } from '../src/audio'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { fordDepth, fordShore } from '../src/race-ford-depth'
import { jumpLip } from '../src/race-jumps'
import { loopStations } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { Studio } from '../src/sound-studio'
import { landingWeight, StuntMix, StuntSound, type StuntLayers } from '../src/stunt-sound'
import { racingTracks, tracks } from '../src/tracks'
import { asNode, fakeAudio } from './fake-audio'

// One loop, one ford and two ramps, none over the other.
const circuit = racingTracks.find(track => track.id==='airport')!
const {jumps:[jump],loops:[loop],fords:[ford]} = raceStunts(circuit)
const lip = jump.start + jumpLip*(jump.end-jump.start)

function wheels(id:string) {
  const car = cars.find(c=>c.id===id)!
  const {halfWidth,halfLength} = new Race(circuit,car,makeTune(car),false,'rookie').player
  return {car,halfWidth,halfLength}
}
const cx = wheels('cx30')
const driver = (distance:number, speed=48, lateral=0) => ({distance,speed,lateral,yaw:0,...cx})

test('each ramp, ford and loop plays once across frame rates and laps', () => {
  for (const track of racingTracks) {
    const {jumps,loops} = raceStunts(track)
    // Whoever leaps over a ford stays dry.
    const fords = raceStunts(track).fords.filter(f=>!jumps.some(j=>j.start<f.start && j.end>f.end))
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

test('the bars of every loop pass in the same rhythm across lanes and signed laps',()=>{
  for (const track of racingTracks) for (const ring of raceStunts(track).loops) {
    const stations = loopStations(ring)
    const mix = new StuntMix(track)
    for (const fps of [12,60,144]) for (const lap of [-1,0,1]) for (const lane of [-8,0,8]) {
      let bars = 0
      mix.reset()
      for (let i=0; i/fps*62 < ring.end-ring.start; i++) {
        const t = i/fps
        const cue = mix.update(driver(lap*track.length+ring.start+62*t,62,lane),1/fps,t)
        if (!cue) continue
        assert.ok(typeof cue==='object')
        const crossing = (stations[bars]-ring.start)/62
        const expectedLead = fps===12 ? 1/12 : 1/30
        assert.ok(Math.abs(t+cue.delay-crossing-expectedLead)<1e-9)
        assert.ok(Math.sign(cue.side)===Math.sign(lane))
        bars++
      }
      assert.equal(bars,3)
    }
  }
})

test('an exact bar crossing knocks once, pauses and seeks cut its bus, and a retry starts clean', t=>{
  const notes:Parameters<StuntStudio['note']>[] = []
  const puffs:Parameters<StuntStudio['burst']>[] = []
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
    burst:(...puff:Parameters<StuntStudio['burst']>)=>puffs.push(puff),
  } as unknown as StuntStudio
  const sound = StuntSound.for(studio,{} as AudioNode,circuit)!
  const crown = loopStations(loop)[1]
  const at = (t:number,offset:number,side=-8)=>sound.update(driver(crown+offset,48,side),1/60,t)
  at(0,-.5)
  at(.01,0)
  at(.02,0)
  assert.equal(notes.length,1)
  assert.deepEqual(puffs.map(p=>p.slice(0,2)),[notes[0].slice(0,2)])
  assert.ok(notes[0][3]<200 && notes[0][4]<.12,'a dull knock and nothing that rings')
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
  assert.equal(notes.length,1)
  sound.reset(1)
  at(1.1,-.5,8)
  at(1.11,0,8)
  assert.equal(notes.length,2)
  assert.notEqual(notes[0][0],notes[1][0])
  assert.equal(notes[0][3],notes[1][3],'every bar has the same pitch')
  assert.ok(puffs[0][6]!>0 && puffs[1][6]!<0,'the puff comes from the open side')
  at(1.12,-30)
  assert.deepEqual(cuts,[[notes[0][0],0,mute],[notes[1][0],0,1.12]])
  sound.stop(1.15)
})

test('a seek, a recovery, a long clock gap and a resume in midair restore only the current sound', () => {
  const mix = new StuntMix(circuit)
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
  const mix = new StuntMix(circuit)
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
  sample(ford.start+8,44,circuit.width)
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

test('whoever drives round a ramp or a loop over the grass hears neither bars nor wind nor a landing', () => {
  assert.ok(circuit.openSides)
  for (const [from,to] of [[loop.start-20,loop.end+20],[jump.start-20,jump.end+20]]) {
    const mix = new StuntMix(circuit), wide = 25
    for (let i=0, d=from; d<to; i++, d=from+i*.7) {
      assert.equal(mix.update(driver(d,42,wide),1/60,i/60),undefined,'at '+d)
      assert.ok(!mix.airborne && !mix.wind && !mix.entered && !mix.quiet,'at '+d)
    }
  }
  // Out of the air sideways and over the grass: no landing is made up.
  const mix = new StuntMix(circuit)
  mix.update(driver(lip-.4),1/60,0)
  assert.equal(mix.update(driver(lip+.4),1/60,1/60),'launch')
  assert.equal(mix.update(driver(lip+1.2,48,25),1/60,2/60),undefined)
  assert.equal(mix.airtime,0)
})

test('a landing reports its airtime and each loop entry its length, once per lap', () => {
  for (const fps of [12,60,144]) {
    const mix = new StuntMix(circuit), speed = 48
    const air:number[] = [], loops:number[] = []
    for (let i=0; i/fps*speed < 2*circuit.length; i++) {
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
  const mix = new StuntMix(circuit)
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
    pan = {setTargetAtTime(){}}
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
  const sound = StuntSound.for(studio,{} as AudioNode,circuit,layers)!
  const speed = 48
  for (let i=0; i/60*speed < circuit.length; i++) sound.update(driver(i/60*speed,speed),1/60,i/60)
  assert.deepEqual(heard,['loop','splash','jump','landing','jump','landing'])
  sound.stop(100)
})

test('the ford bed follows all four contact patches even when the centre is on dry shingle', () => {
  const mix = new StuntMix(circuit)
  for (const yaw of [0,.34,-.29]) for (const lane of [0,circuit.width/2+2,-circuit.width/2-2]) {
    for (const distance of [ford.start-1,ford.start+9,ford.end+.4]) {
      const car = {...driver(distance,40,lane),yaw}
      mix.update(car,1/60,0)
      let sum = 0
      for (const axle of [-.58,.58]) for (const wheel of [-.81,.81]) {
        const a = car.halfLength*axle, x = car.halfWidth*wheel
        sum += fordDepth(circuit,distance+a*Math.cos(yaw)-x*Math.sin(yaw),lane+x*Math.cos(yaw)+a*Math.sin(yaw))
      }
      assert.ok(Math.abs(mix.water-sum/4)<1e-10,JSON.stringify({yaw,lane,distance}))
    }
  }
})

function fordStudio(t:TestContext) {
  const {ctx,audio,node} = fakeAudio(t)
  const bursts:Parameters<StuntStudio['burst']>[] = [], impacts:number[] = []
  // Keep the actual burst envelope and source stops, with no speakers.
  const studio:Studio = Object.assign(Object.create(Studio.prototype),{
    ctx:audio,noise:audio.createBuffer(1,24000,8000),hits:{prepare(){}},
  })
  studio.burst = (...args)=>{
    bursts.push(args)
    Studio.prototype.burst.call(studio,...args)
  }
  const sound = StuntSound.for(studio,asNode(node()),circuit,{
    impact(){},setPiece(){},splash:(_t,_strength,pan)=>impacts.push(pan),
  })!
  const sources = ctx.nodes.filter(n=>n.loop)
  const ears = sources.map(n=>[...n.to][0].pan)
  return {ctx,sound,bursts,impacts,sources,ears}
}

test('the wet tyre leads the bow wave, even when both strikes fall in one 12 Hz frame', t=>{
  const {sound,bursts,impacts,ears} = fordStudio(t)
  for (const fps of [12,120]) for (const [lane,yaw,first] of [[0,0,-1],[2,-.32,1]]) {
    sound.reset(0)
    impacts.length = bursts.length = 0
    const speed = 60
    const tick = (i:number)=>sound.update({...driver(ford.start-3+i*speed/fps,speed,lane),yaw},1/fps,i/fps)
    let i = 0
    for (; i*speed/fps<=12; i++) tick(i)
    assert.equal(impacts.length,1)
    assert.equal(Math.sign(impacts[0]),first)
    const fans = bursts.filter(b=>b[2]>1000).sort((a,b)=>a[1]-b[1])
    assert.equal(fans.length,2)
    assert.ok(fans[0][1]<fans[1][1])
    assert.equal(Math.sign(fans[0][6]!),first)
    assert.equal(Math.sign(fans[1][6]!),-first)
    assert.deepEqual(ears.map(p=>p.value),[-.67,.67])
    if (!yaw) {
      // At 12 Hz these front tyres enter together in one frame, but the
      // rears clear in adjacent frames. Both axles cross the same diagonal.
      const n = bursts.length, gap = 2*fordShore(cx.halfWidth*.81)/speed
      for (; ford.start-3+i*speed/fps<ford.end+8; i++) tick(i)
      const tail = bursts.slice(n).sort((a,b)=>a[1]-b[1])
      for (const axle of [fans,tail]) assert.ok(Math.abs(axle[1][1]-axle[0][1]-gap)<.001)
    }
  }
})

test('skimming one bank keeps the other side quiet, drains after the rear tyre and cuts on a seek', t=>{
  const {ctx,sound,bursts,impacts,sources,ears} = fordStudio(t)
  const lane = circuit.width/2+2, speed = 36
  const tick = (d:number)=>sound.update(driver(d,speed,lane),1/120,(d-ford.start+5)/speed)
  for (let d=ford.start-5; d<ford.start+8; d+=speed/120) tick(d)
  assert.equal(impacts.length,1)
  assert.ok(ears.every(p=>p.value<0))
  assert.ok(bursts.length>0 && bursts.every(b=>b[6]!<0))
  const count = bursts.length
  for (let d=ford.start+8; d<ford.end; d+=speed/120) tick(d)
  assert.equal(bursts.length,count)
  for (let d=ford.end; d<ford.end+6; d+=speed/120) tick(d)
  const tail = bursts.slice(count)
  assert.ok(tail.length>=2 && tail.every(b=>b[6]!<0 && b[4]<.3 && b[5]<.25))
  assert.deepEqual(ears.map(p=>p.value),[-.67,.67])
  const bus = tail[0][0] as GainNode
  assert.ok(bus.gain.value>0)
  const n = bursts.length
  tick(ford.start+6)
  assert.equal(bus.gain.value,0)
  tick(ford.end+8)
  assert.equal(bursts.length,n)
  ctx.currentTime = 10
  assert.equal(sources.length,2)
  assert.deepEqual(ctx.nodes.filter(n=>n.running),sources)
  sound.stop(10)
  ctx.currentTime = 11
  assert.ok(!ctx.nodes.some(n=>n.running))
})

test('single-track tyres throw one centred fan, with less spray and runoff at lower speed', t=>{
  const {sound,bursts,impacts} = fordStudio(t)
  const bike = wheels('motorbike')
  function cross(speed:number) {
    sound.reset(0)
    impacts.length = bursts.length = 0
    for (let i=0; ford.start-4+i*speed/60<ford.end+5; i++) {
      sound.update({...driver(ford.start-4+i*speed/60,speed),...bike},1/60,i/60)
    }
    assert.deepEqual(impacts,[0])
    assert.ok(bursts.every(b=>!b[6]))
    return bursts.map(b=>b[5])
  }
  const slow = cross(12), fast = cross(60)
  assert.ok(slow.length>=3 && slow.length===fast.length)
  assert.ok(slow.every((gain,i)=>gain>0 && gain<fast[i]))
})

test('the rear tyres can drain in the opposite order to the front, then a replay cut silences both', t=>{
  const {sound,bursts,impacts,ears,ctx} = fordStudio(t)
  const drive = (distance:number,time:number)=>sound.update({...driver(distance,60,1),yaw:-.3},1/12,time)
  drive(ford.start-3,0)
  drive(ford.start+2,1/12)
  assert.ok(impacts[0]<0)
  drive(ford.end-3,2/12) // seek into deep water, without another impact
  const n = bursts.length
  drive(ford.end+2,3/12)
  const tail = bursts.slice(n).sort((a,b)=>a[1]-b[1])
  assert.equal(tail.length,4)
  assert.ok(tail[0][1]<tail[1][1] && tail[0][6]!>0 && tail[1][6]!<0)
  const bus = tail[0][0] as GainNode
  assert.ok(tail.every(b=>b[0]===bus))
  const air = drive(lip+2,.26)
  assert.ok(air.airborne && air.water===0)
  assert.equal(bus.gain.value,0)
  assert.deepEqual(ears.map(p=>p.value),[-.67,.67])
  sound.reset(.27)
  drive(ford.start+8,.28)
  drive(ford.start+8,.29)
  assert.equal(bursts.length,n+4)
  assert.equal(impacts.length,1)
  ctx.currentTime = 1
  assert.ok(ctx.nodes.every(n=>n.loop || !n.running))
})

test('a glancing entry and the water carried out both soften with less tyre immersion', t=>{
  const {sound,bursts} = fordStudio(t)
  function drive(lane:number) {
    sound.reset(0)
    bursts.length = 0
    for (let i=0; ford.start-4+i<ford.end+6; i++) sound.update(driver(ford.start-4+i,60,lane),1/60,i/60)
    return [bursts[0][5],bursts.at(-1)![5]]
  }
  const full = drive(0), skim = drive(circuit.width/2+2.3)
  assert.ok(skim.every((gain,i)=>gain>0 && gain<full[i]))
})
