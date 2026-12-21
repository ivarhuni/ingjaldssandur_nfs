import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { SceneBed, SceneCue } from '../src/scene-cues'
import { playCue, SceneSound, warmScene } from '../src/scene-sound'

// A context that writes down what is started, where it enters and when it ends.
function studio() {
  interface Row { at:number, offset:number, length:number, loop:boolean, stopped?:number, gains:{value:number}[], pan?:{value:number} }
  const started:Row[] = [], levels:{value:number}[] = []
  const param = (value = 0) => ({value, setTargetAtTime(v:number) { this.value = v }, setValueAtTime(v:number) { this.value = v },
    linearRampToValueAtTime(v:number) { this.value = v }, cancelScheduledValues() {}})
  type Node = {to?:Node, gain?:{value:number}, pan?:{value:number}, connect(to:Node):Node, disconnect():void}
  const node = ():Node => ({connect(to) { this.to = to; return to }, disconnect() {}})
  let made = 0
  const ctx = {currentTime:0, sampleRate:48000,
    createGain:() => { const gain = param(1); levels.push(gain); return {...node(), gain} },
    createBiquadFilter:() => ({...node(), type:'', frequency:param(), Q:param()}),
    createStereoPanner:() => ({...node(), pan:param()}),
    createBuffer:(_:number, length:number, rate:number) => { made++; return {duration:length / rate, getChannelData:() => new Float32Array(length)} },
    createBufferSource:() => {
      const row = {at:0, offset:0, length:0, loop:false, gains:[]} as Row
      return {...node(), buffer:undefined as undefined|{duration:number}, loop:false, onended:null,
        start(at = 0, offset = 0) {
          Object.assign(row, {at, offset, length:this.buffer!.duration, loop:this.loop})
          for (let n:Node|undefined = this as unknown as Node; n; n = n.to) { if (n.gain) row.gains.push(n.gain); if (n.pan) row.pan = n.pan }
          started.push(row)
        },
        stop(at = ctx.currentTime) { row.stopped = Math.min(row.stopped ?? Infinity, at) }}
    }}
  return {ctx, started, levels, made:() => made}
}
const middle = {eye:{x:0, y:0, z:0}, rightX:1, rightZ:0}
function theatre(t:TestContext, cues:readonly SceneCue[], bed?:SceneBed, seconds = 12) {
  t.mock.timers.enable({apis:['setTimeout']})
  const desk = studio(), sound = new SceneSound(desk.ctx as unknown as AudioContext, {} as AudioNode, {} as AudioNode, cues, bed, seconds)
  const run = (from:number, to:number, ear = middle) => {
    for (let i = 0; from + i / 60 < to - 1e-9; i++) { desk.ctx.currentTime += 1 / 60; t.mock.timers.tick(1000 / 60); sound.frame(from + i / 60, ear) }
  }
  return {...desk, sound, run}
}
const near = (a:number, b:number, within:number, text:string) => assert.ok(Math.abs(a - b) <= within, text + ': ' + a + ' is not ' + b)

test('a cue sounds once, on its own time and not on a frame\'s', t => {
  const {run, started} = theatre(t, [{at:1.037, cue:'door'}, {at:.2, cue:'boots'}, {at:0, cue:'felt'}])
  run(0, 3)
  assert.equal(started.length, 3)
  // The first frame is at 1/60 s of context time: scene time t is heard at t + 1/60.
  near(started[2].at, 1.037 + 1 / 60, 1e-6, 'the door')
  near(started[1].at, .2 + 1 / 60, 1e-6, 'the boots')
})

test('what sounds at t depends on t alone: a seek enters every sound part way in', t => {
  const cues:SceneCue[] = [{at:1, cue:'solved'}, {at:2, cue:'cheer', until:9}, {at:2.5, cue:'switch'}, {at:8, cue:'thunk'}]
  const {run, started, ctx} = theatre(t, cues, {name:'plan', steps:[{t:0, level:.5, wall:900, lag:.1}]})
  run(4, 4.1)
  // The switch is over, the thunk is to come; the song, the sting and the crowd are under way.
  assert.deepEqual(started.map(s => +s.offset.toFixed(2)).sort((a, b) => a - b), [2, 3, 4])
  const before = started.length, seekAt = ctx.currentTime
  run(1.5, 1.6)
  assert.ok(started.slice(0, before).every(s => s.stopped! <= seekAt + 1 / 60 + .05), 'everything from before lets go')
  assert.deepEqual(started.slice(before).map(s => +s.offset.toFixed(2)).sort((a, b) => a - b), [.5, 1.5])
})

test('a pause lets go of everything and resumes inside the same sounds', t => {
  const {run, started, ctx} = theatre(t, [{at:.5, cue:'cheer', until:8}, {at:1, cue:'solved'}], {name:'neon', steps:[{t:0, level:1, wall:16000, lag:.1}]})
  run(0, 2)
  ctx.currentTime += 5
  t.mock.timers.tick(5000)
  assert.equal(started.length, 3)
  assert.ok(started.every(s => s.stopped !== undefined), 'nobody calls, nothing sounds')
  run(2, 2.2)
  assert.equal(started.length, 6)
  assert.deepEqual(started.slice(3).map(s => +s.offset.toFixed(2)).sort((a, b) => a - b), [1, 1.5, 2])
})

test('a held sound ends where the scene says, and one without an end lasts a single turn', t => {
  const {run, started} = theatre(t, [{at:.5, cue:'cheer', until:2}, {at:3, cue:'steam'}, {at:3.5, cue:'buzz', until:4.2}])
  run(0, 5)
  // The buzz dies by itself, with a tick that nobody may fade.
  assert.equal(started[2].stopped, undefined)
  assert.ok(started.slice(0, 2).every(s => s.loop))
  near(started[0].stopped!, 2 + 1 / 60 + .35, .02, 'the crowd')
  near(started[1].stopped!, 3 + 3 + 1 / 60 + .35, .02, 'the steam')
})

test('a hush takes the music and the air down 18 dB and leaves what speaks in it alone', t => {
  const bed:SceneBed = {name:'night', steps:[{t:0, level:.8, wall:8000, lag:.1}]}
  const {run, started, levels} = theatre(t, [{at:0, cue:'wind', until:10}, {at:2, cue:'hush', until:3.2}, {at:2.5, cue:'door'}], bed)
  // levels[1] is the music's own level.
  run(0, 1.9)
  near(levels[1].value, .8, 1e-9, 'before')
  run(1.9, 2.6)
  near(levels[1].value, .8 * 10 ** (-18 / 20), 1e-6, 'during')
  const [wind] = started.filter(s => s.loop), door = started.at(-1)!
  near(wind.gains[1].value, 10 ** (-18 / 20), 1e-6, 'the wind')
  assert.equal(door.gains[1].value, 1)
  run(2.6, 3.5)
  near(levels[1].value, .8, 1e-9, 'after')
  near(wind.gains[1].value, 1, 1e-6, 'the wind again')
})

test('a place in the world has a side and a distance, and the lens turns them', t => {
  const {run, started} = theatre(t, [{at:0, cue:'cheer', pos:[10, 0, 0], until:9}, {at:0, cue:'ghost', pos:[-100, 0, 0], gain:3}])
  run(0, .1)
  const [crowd, ghost] = started
  near(crowd.pan!.value, .8, 1e-6, 'right')
  near(ghost.pan!.value, -.8, 1e-6, 'left')
  assert.ok(crowd.gains[1].value < 1)
  assert.ok(ghost.gains[1].value <= 1, 'a ghost is never raised')
  run(.1, .3, {eye:{x:0, y:0, z:0}, rightX:-1, rightZ:0})
  near(crowd.pan!.value, -.8, 1e-6, 'turned round')
  const was = crowd.gains[1].value
  run(.3, .5, {eye:{x:9, y:0, z:0}, rightX:-1, rightZ:0})
  assert.ok(crowd.gains[1].value > was)
})

test('a skip leaves nothing ringing and nothing starts after it', t => {
  const {run, started, sound, ctx} = theatre(t, [{at:0, cue:'solved'}, {at:0, cue:'cheer', until:9}, {at:1.2, cue:'title'}], {name:'spring', steps:[{t:0, level:1, wall:9000, lag:.1}]})
  run(0, 1)
  sound.skip()
  assert.ok(started.every(s => s.stopped! <= ctx.currentTime + .1))
  run(1, 4)
  assert.equal(started.length, 3)
})

test('a slow tracking shot moves the crowd even when each frame is below the automation threshold', t => {
  const {started, ctx, sound} = theatre(t, [{at:0, cue:'cheer', pos:[0, 0, 20], until:9}])
  for (let i = 0; i <= 240; i++) {
    ctx.currentTime = i / 120
    sound.frame(ctx.currentTime, {...middle, eye:{x:-i * .02, y:0, z:-i * .03}})
  }
  const [crowd] = started, distance = Math.hypot(4.8, 27.2)
  near(crowd.pan!.value, .8 * 4.8 / distance, .002, 'the camera moves left')
  near(crowd.gains[1].value, 12 / (10 + distance), .002, 'and away')
})

test('seeking past a single turn leaves it silent and rewinding before the music restores the quiet opening', t => {
  const {started, run, levels} = theatre(t, [{at:0, cue:'steam'}, {at:0, cue:'cheer', until:11}],
    {name:'night', steps:[{t:2, level:.7, wall:1200, lag:.15}]})
  run(8, 8.1)
  assert.equal(started.filter(s => s.loop).length, 1, 'only the crowd is still there')
  assert.equal(levels[1].value, .7)
  run(.1, .2)
  assert.equal(levels[1].value, 0)
})

test('the song is put back on the clock when a slow machine falls behind', t => {
  const {run, started, ctx, sound} = theatre(t, [], {name:'neon', steps:[{t:0, level:1, wall:16000, lag:.1}]})
  run(0, 1)
  // Six frames that each took twice their time.
  for (let i = 0; i < 12; i++) { ctx.currentTime += 1 / 30; sound.frame(1 + i / 60, middle) }
  assert.equal(started.length, 2)
  near(started[1].offset, 1.15, .06, 'where the picture is')
})

test('a replay reuses its sounds, and warming makes them one at a time', async () => {
  const {ctx, made} = studio(), audio = ctx as unknown as AudioContext, cues:SceneCue[] = [{at:0, cue:'door'}, {at:1, cue:'boots'}, {at:2, cue:'boots'}]
  await warmScene(audio, cues, undefined, 4)
  assert.equal(made(), 3, 'two steps are two takes')
  for (let i = 0; i < 2; i++) new SceneSound(audio, {} as AudioNode, {} as AudioNode, cues, undefined, 4).skip()
  assert.equal(made(), 3)
})

test('one cue while driving: placed, moved, stopped, and a ghost is never raised', async () => {
  const {ctx, started} = studio(), held = playCue(ctx as unknown as AudioContext, {} as AudioNode, 'ghost', {pan:-2, gain:5, distance:400})
  const [row] = started
  near(row.pan!.value, -.85, 1e-9, 'left')
  assert.ok(row.gains[0].value < 1)
  held.move({pan:.2, distance:2})
  assert.equal(row.gains[0].value, 1)
  held.stop(.2)
  near(row.stopped!, .2, 1e-9, 'stopped')
})
