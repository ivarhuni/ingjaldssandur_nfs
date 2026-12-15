import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack } from '../src/audio'
import { PinwheelGarden } from '../src/pinwheel-garden'

function rig() {
  const audio=new Soundtrack()
  audio.mode('race')
  const garden=new PinwheelGarden(2880)
  const race={garden}
  const strikes:number[]=[]
  const bus={}
  Object.assign(audio,{
    road:{race,bus,update(){},mode(){}},
    studio:{ctx:{currentTime:0},note(out:unknown,_t:number,_voice:string,_hz:number,duration:number,
      _gain:number,_pan:number,_attack:number,pitch:number) {
      assert.equal(out,bus)
      if (duration===.39) strikes.push(pitch)
    }},
  })
  return {audio,garden,strikes,frame:(dt=1/60)=>audio.update(dt,race as Parameters<Soundtrack['update']>[1])}
}

test('each Ástún wheel sings on its own peak, once across laps and repeated frames',()=>{
  for(const fps of [12,60,144]) {
    const {garden,strikes,frame}=rig()
    let before=0
    for(const [lap,side] of [1,-1,1].entries()) {
      for(let i=1;i<=60*fps;i++) {
        const d=lap*2880+i*48/fps
        garden.step(before,d,side,side/fps,1/fps)
        before=d
        frame(1/fps)
        frame(1/fps)
      }
      assert.deepEqual(strikes,lap===0?[783.99,987.77]:[783.99,987.77,880,1174.66])
    }
  }
})

test('the garden consumes muted, stale and skipped openings without a catch-up chord',()=>{
  for(const change of [{sfx:0},{master:0},{scene:'photo'}]) {
    const {audio,garden,strikes,frame}=rig()
    Object.assign(audio,change)
    garden.opened=1
    frame()
    Object.assign(audio,{sfx:1,master:1,scene:'race'})
    frame()
    garden.opened=3
    garden.since=.4
    frame()
    garden.since=0
    garden.opened=15
    frame()
    assert.deepEqual(strikes,[])
  }
})
