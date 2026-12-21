import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Inputs } from '../src/input'
import { KartFeedback, type FeedbackFrame } from '../src/kart-feedback'

function race(): FeedbackFrame {
  return {player:{finished:null,boost:false,speed:40},items:{events:[],playerIndex:0,player:{pad:0,turbo:0}},
    boostRequested:false,assistBraking:0,nitro:1,miniTurbo:0,
    countdown:1,throttle:.8,driftTier:0,miniTurboTier:0,impact:0}
}

function controller(id='DualSense', index=0) {
  const pulses:GamepadEffectParameters[]=[]
  let resets=0
  const vibrationActuator:GamepadHapticActuator={
    async pulse(){return false},
    async playEffect(kind,parameters) {
      assert.equal(kind,'dual-rumble')
      pulses.push(parameters!)
      return 'complete'
    },
    async reset(){ resets++; return 'complete' },
  }
  const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
  const pad:Gamepad={id,index,buttons,axes:[0,0],mapping:'standard',connected:true,
    vibrationActuator,hapticActuators:[],timestamp:0}
  return {pad,buttons,pulses,resets:()=>resets}
}

test('grid, item catch, item launch, impact and shield each pulse once for the local seat',()=>{
  const {pad,pulses}=controller()
  const fx=new KartFeedback()
  const f=race()
  f.items.playerIndex=2
  fx.update(f,pad,0)
  f.countdown=0
  fx.update(f,pad,10)
  fx.update(f,pad,240)
  assert.equal(pulses.length,1)
  f.items.events=[{id:1,kind:'hit',racer:0}]
  fx.update(f,pad,500)
  assert.equal(pulses.length,1)
  for(const [n,kind] of (['pickup','use','hit','block'] as const).entries()) {
    const at=800+n*500
    f.items.events=[...f.items.events,{id:n+2,kind,racer:2}]
    fx.update(f,pad,at)
    fx.update(f,pad,at+260)
    assert.equal(pulses.length,n+2)
  }
  assert.ok(pulses[3].strongMagnitude!>pulses[1].strongMagnitude!)
  for(const p of pulses) {
    assert.ok(p.duration!>0 && p.duration!<=120)
    assert.ok(p.weakMagnitude!<=.55 && p.strongMagnitude!<=.55)
  }
})

test('tier ticks increase, release can follow a tick, repeated contact and a busy pack stay quiet',()=>{
  const {pad,pulses,resets}=controller()
  const fx=new KartFeedback()
  const f=race()
  fx.update(f,pad,0)
  for(let i=1;i<=3;i++) {
    f.driftTier=i
    fx.update(f,pad,i*300)
    fx.update(f,pad,i*300+10)
  }
  assert.equal(pulses.length,3)
  assert.ok(pulses[2].weakMagnitude!>pulses[1].weakMagnitude! && pulses[1].weakMagnitude!>pulses[0].weakMagnitude!)
  f.driftTier=0
  f.miniTurboTier=3
  fx.update(f,pad,923)
  assert.equal(pulses.length,4)
  assert.ok(pulses[3].duration!>pulses[2].duration!)
  f.items.events=[{id:1,kind:'pickup',racer:0}]
  fx.update(f,pad,955)
  fx.update(f,pad,1600)
  assert.equal(pulses.length,4)
  f.impact=.8
  for(let i=0;i<10;i++) fx.update(f,pad,2000+i*120)
  assert.equal(pulses.length,5)
  fx.stop()
  fx.stop()
  assert.equal(resets(),1)
  fx.update(f,pad,4000)
  assert.equal(pulses.length,5)
})

test('withheld nitro gets one quiet tick per press across frame rates and assist interruptions',()=>{
  for(const hz of [30,60,120]) {
    const {pad,pulses}=controller()
    const fx=new KartFeedback(), f=race()
    f.countdown=f.throttle=0
    f.assistBraking=.35
    fx.update(f,pad,0)
    for(let n=1;n<=hz*4;n++) {
      f.boostRequested=n!==hz*2
      f.player.boost=n>=hz && n<hz*2 && n%3===0
      fx.update(f,pad,n*1000/hz)
      if(n*1000/hz<190) assert.equal(pulses.length,0)
      if(n===hz) assert.equal(pulses.length,1)
    }
    assert.equal(pulses.length,2)
    assert.ok(pulses[0].duration!<=30 && pulses[0].weakMagnitude!<.2 && !pulses[0].strongMagnitude)
  }
})

test('ordinary unassisted holds, delivered nitro, empty bottles and temporary boosts stay quiet',()=>{
  for(const reason of ['manual','fired','empty','pad','turbo','drift','slow','grid']) {
    const {pad,pulses}=controller()
    const fx=new KartFeedback(), f=race()
    f.countdown=reason==='grid'?1:0
    f.assistBraking=reason==='manual'?0:.35
    f.nitro=reason==='empty'?0:1
    f.items.player.pad=reason==='pad'?1:0
    f.items.player.turbo=reason==='turbo'?1:0
    f.miniTurbo=reason==='drift'?1:0
    f.player.speed=reason==='slow'?3:30
    fx.update(f,pad,0)
    f.boostRequested=true
    for(let ms=20;ms<1000;ms+=20) {
      f.player.boost=reason==='fired' && ms<120
      fx.update(f,pad,ms)
    }
    assert.equal(pulses.length,0,reason)
  }
})

test('no stale nitro pulses after stopping or changing pads and no interference with race cues',()=>{
  const {pad,pulses}=controller()
  const other=controller('Switch Pro',1)
  const fx=new KartFeedback(), f=race()
  f.countdown=0
  f.assistBraking=.42
  fx.update(f,pad,0)
  f.boostRequested=true
  fx.update(f,pad,100)
  fx.stop()
  for(let ms=120;ms<500;ms+=20) fx.update(f,pad,ms)
  for(let ms=500;ms<900;ms+=20) fx.update(f,other.pad,ms)
  assert.equal(pulses.length+other.pulses.length,0)
  f.boostRequested=false
  fx.update(f,pad,900)
  f.boostRequested=true
  for(let ms=920;ms<1200;ms+=20) fx.update(f,pad,ms)
  assert.equal(pulses.length,1)
  f.items.events=[{id:1,racer:0,kind:'hit'}]
  fx.update(f,pad,1200)
  assert.equal(pulses[1].duration,112)
})

test('a held nitro request cannot cross a reduced-motion or vibration setting change',t=>{
  let now=0
  t.mock.method(performance,'now',()=>now)
  const {pad,pulses,buttons}=controller()
  const reduced={matches:false}
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[pad]},matchMedia:()=>reduced,
  }) as unknown as Window
  const input=new Inputs(host), f=race()
  buttons[7].value=1
  f.countdown=0
  f.assistBraking=.35
  function drive(boost:boolean,frames:number,motion=true){
    buttons[0].value=Number(boost)
    for(let n=0;n<frames;n++) {
      now+=20
      input.poll()
      f.boostRequested=input.drive().boost
      input.feedback(f,motion)
    }
  }
  drive(false,1)
  drive(true,6)
  reduced.matches=true
  drive(true,16)
  reduced.matches=false
  drive(true,16)
  drive(false,1)
  drive(true,16,false)
  drive(true,16)
  input.toggleRumble()
  drive(false,1)
  drive(true,16)
  input.toggleRumble()
  drive(true,16)
  assert.equal(pulses.length,0)
  drive(false,1)
  drive(true,24)
  assert.equal(pulses.length,1)
  input.dispose()
})

test('unavailable, throwing and rejecting actuators never interrupt driving or retry a rejected motor',async()=>{
  const {pad}=controller()
  const fx=new KartFeedback(), f=race()
  const rejected=pad.vibrationActuator
  let attempts=0
  rejected.playEffect=async()=>{attempts++;throw Error('unsupported')}
  rejected.reset=async()=>{throw Error('gone')}
  fx.update(f,pad,0)
  const missing={...pad,vibrationActuator:undefined} as unknown as Gamepad
  f.driftTier=1
  fx.update(f,missing,200)
  f.driftTier=2
  fx.update(f,{...pad,get vibrationActuator():GamepadHapticActuator{throw Error('unplugged')}},400)
  f.driftTier=3
  fx.update(f,pad,600)
  await Promise.resolve()
  f.impact=1
  fx.update(f,pad,1000)
  assert.equal(attempts,1)
  fx.stop()
})

test('only the active gamepad rumbles, obeying preference, motion, blur, disconnect and finish',()=>{
  const active=controller(),idle=controller('Switch Pro',1),raw=controller('USB wheel',2)
  const pads:Gamepad[]=[idle.pad,active.pad,{...raw.pad,mapping:''}]
  const reduced={matches:false}, memory=new Map<string,string>()
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads},matchMedia:()=>reduced,
    localStorage:{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v)},
  }) as unknown as Window
  const f=race()
  const i=new Inputs(host)
  i.begin('wheel','throttle')
  i.poll()
  raw.buttons[7].value=1
  i.poll()
  raw.buttons[7].value=0
  i.poll()
  raw.buttons[7].value=1
  i.poll()
  assert.equal(i.device,'USB wheel')
  i.feedback(f,true)
  f.driftTier=1
  i.feedback(f,true)
  assert.equal(raw.pulses.length,0)
  raw.buttons[7].value=0
  active.buttons[7].value=1
  const start=()=>{
    f.driftTier=0
    i.poll()
    i.feedback(f,true)
    f.driftTier=1
    i.feedback(f,true)
  }
  start()
  assert.equal(active.pulses.length,1)
  reduced.matches=true
  start()
  assert.equal(active.resets(),1)
  assert.equal(active.pulses.length,1)
  reduced.matches=false
  start()
  i.feedback(f,false)
  assert.equal(active.resets(),2)
  start()
  host.dispatchEvent(new Event('blur'))
  assert.equal(active.resets(),3)
  start()
  f.player.finished=123
  i.feedback(f,true)
  assert.equal(active.resets(),4)
  f.player.finished=null
  start()
  pads.splice(1,1)
  i.poll()
  i.feedback(f,true)
  assert.equal(active.resets(),5)
  pads.push(active.pad)
  start()
  i.toggleRumble()
  start()
  assert.equal(active.resets(),6)
  assert.equal(active.pulses.length,6)
  assert.equal(idle.pulses.length,0)
  i.dispose()
  const j=new Inputs(host)
  assert.equal(j.config.rumble,false)
  j.dispose()
})

test('directly mapped Joy-Cons can vibrate, separate halves and wheel adapters never receive a guessed output',()=>{
  for(const ids of [['Joy-Con (L)'],['Joy-Con (R)'],['Joy-Con Grip'],
    ['Joy-Con (L)','Joy-Con (R)'],['Steering wheel (standard profile)']]) {
    const pads=ids.map(controller)
    const host=Object.assign(new EventTarget(),{
      navigator:{getGamepads:()=>pads.map(p=>p.pad)},
    }) as unknown as Window
    const i=new Inputs(host)
    const f=race()
    const throttle=ids.length===2 ? 0 : ids[0].startsWith('Joy') ? 1 : 7
    pads.at(-1)!.buttons[throttle].value=1
    i.poll()
    assert.equal(i.live().throttle,1)
    i.feedback(f,true)
    f.driftTier=1
    i.feedback(f,true)
    const enabled=ids.length===1 && ids[0].startsWith('Joy')
    assert.equal(pads.flatMap(p=>p.pulses).length,enabled?1:0,ids.join(' + '))
    i.dispose()
  }
})

test('catching a missed pedal gets one light tap without masking an immediate launch',()=>{
  const {pad,pulses}=controller()
  const f=race(), feedback=new KartFeedback()
  feedback.update(f,pad,0)
  f.driftExit={stage:'catch',tier:1,fill:1}
  feedback.update(f,pad,210)
  feedback.update(f,pad,225)
  assert.equal(pulses.length,1)
  assert.ok(pulses[0].weakMagnitude!<.2)
  f.driftExit=undefined
  f.miniTurboTier=1
  f.miniTurbo=.55
  feedback.update(f,pad,242)
  assert.equal(pulses.length,2)
  assert.ok(pulses[1].duration!>pulses[0].duration!)
})

test('a slide charged on a boost lane rumbles once when the stored thrust reaches the car',()=>{
  const {pad,pulses}=controller()
  const f=race()
  f.countdown=0
  const feedback=new KartFeedback()
  feedback.update(f,pad,0)
  f.items.player.pad=.23
  f.miniTurboTier=2
  f.miniTurbo=1.15
  feedback.update(f,pad,220)
  assert.equal(pulses.length,0)
  f.items.player.pad=0
  feedback.update(f,pad,450)
  assert.equal(pulses.length,1)
  assert.equal(pulses[0].duration,78)
  f.items.player.turbo=.15
  feedback.update(f,pad,650)
  f.items.player.turbo=0
  feedback.update(f,pad,850)
  assert.equal(pulses.length,1)
})

test('SDL drives the motors of a native pad Chromium cannot vibrate, and the setting says when nothing can',()=>{
  const requests:unknown[][]=[]
  const native:{id:string,index:number,axes:number[],buttons:number[],standard:boolean,rumble?:boolean}[]=[]
  const browser:Gamepad[]=[]
  const host=Object.assign(new EventTarget(),{
    sandur:{getJoysticks:()=>native,rumble:(...args:unknown[])=>{requests.push(args)}},
    navigator:{getGamepads:()=>browser},
  }) as unknown as Window
  const i=new Inputs(host)
  assert.equal(i.rumbleSupport,'none')
  const sense={id:'DualSense',index:100,axes:[0,0,0,0],buttons:Array(18).fill(0),standard:true,rumble:true}
  native.push(sense)
  sense.buttons[7]=1
  i.poll()
  assert.equal(i.device,'DualSense')
  assert.equal(i.rumbleSupport,'yes')
  const f=race()
  i.feedback(f,true)
  f.driftTier=1
  i.feedback(f,true)
  // The strong low-frequency motor takes strongMagnitude.
  assert.deepEqual(requests,[[100,{low:.04,high:.24,ms:28}]])
  i.feedback(f,false)
  assert.deepEqual(requests.at(-1),[100,{low:0,high:0,ms:0}])

  // No SDL motor: the browser copy's actuator is the fallback.
  sense.rumble=false
  const mirror=controller('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')
  browser.push(mirror.pad)
  requests.length=0
  f.driftTier=0
  i.poll()
  i.feedback(f,true)
  f.driftTier=1
  i.feedback(f,true)
  assert.equal(requests.length,0)
  assert.equal(mirror.pulses.length,1)
  assert.equal(i.rumbleSupport,'yes')

  // Neither SDL nor Chromium can vibrate it.
  browser.length=0
  i.poll()
  assert.equal(i.rumbleSupport,'no')
  i.feedback(f,true)
  assert.equal(requests.length,0)
  i.dispose()
})

test('each reveal stamps one light tick on the weak motor for the local seat only',()=>{
  const {pad,pulses}=controller()
  const fx=new KartFeedback()
  const f=race()
  f.countdown=0
  fx.update(f,pad,0)
  f.items.events=[{id:1,kind:'pickup',racer:0}]
  fx.update(f,pad,100)
  assert.equal(pulses.length,1)
  // The reveal survives several frames and a rival's reveal shares them.
  f.items.events=[{id:1,kind:'pickup',racer:0},{id:2,kind:'reveal',racer:1},{id:3,kind:'reveal',racer:0}]
  for(const at of [1600,1616,1633,1800])fx.update(f,pad,at)
  assert.equal(pulses.length,2)
  assert.deepEqual(pulses[1],{duration:40,weakMagnitude:.3,strongMagnitude:0})
})

test('a hot shot kicks harder than a plain one, and harder still with each flame',()=>{
  const {pad,pulses}=controller()
  const fx=new KartFeedback()
  const f=race()
  f.countdown=0
  fx.update(f,pad,0)
  for(const [n,heat] of ([undefined,1,2,3] as const).entries()){
    f.items.events=[{id:n+1,kind:'use',racer:0,...heat ? {heat} : {}}]
    for(const at of [0,16,200])fx.update(f,pad,1000+n*600+at)
  }
  assert.equal(pulses.length,4)
  for(let i=1;i<4;i++)assert.ok(pulses[i].duration!>pulses[i-1].duration! && pulses[i].strongMagnitude!>pulses[i-1].strongMagnitude!)
  for(const p of pulses)assert.ok(p.duration!<=120 && p.strongMagnitude!<=.55 && p.weakMagnitude!<=.55)
})

test('the last clink of a triple is heavy, catch and hitch each have a single pulse',()=>{
  const {pad,pulses}=controller(), fx=new KartFeedback(), frame=race()
  fx.update(frame,pad,0)
  frame.items.events=[{id:1,racer:0,kind:'style',tags:128,level:3}]
  for(const t of [10,100,190,280,370])fx.update(frame,pad,t)
  assert.deepEqual(pulses.map(p=>p.duration),[40,40,120])
  frame.items.events=[{id:2,racer:0,kind:'style',tags:64}]
  fx.update(frame,pad,450)
  frame.items.events=[{id:3,racer:0,kind:'block',tags:32}]
  fx.update(frame,pad,600)
  assert.deepEqual(pulses.slice(-2).map(p=>p.duration),[50,80])
})
