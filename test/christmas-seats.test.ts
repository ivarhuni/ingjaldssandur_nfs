import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ChristmasReleaseCue, ChristmasRhythm, christmasInput, christmasPages, christmasReleaseHold, christmasReleaseKeys } from '../src/christmas-games'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'

// The seats at an open Christmas stop, wired as the frame loop wires them:
// main.ts passes driving=false while a stop is open and plays the stop as a
// page when christmasPages says so; christmas.ts turns the frame into a press,
// held go and the release-the-pedal cue, which ChristmasGame shows through
// ChristmasReleaseCue and labels through christmasReleaseKeys.
const controller=(index:number)=>({
  id:'DualSense Wireless Controller',index,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({pressed:false,value:0})),
})
type Pad=ReturnType<typeof controller>
function seats(players:1|2,...pads:Pad[]) {
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads}, localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const key=(code:string,down=true)=>host.dispatchEvent(
    Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const tap=(code:string)=>{key(code);key(code,false)}
  const crew=new StoryControls(input,'aron',players===2)
  let rhythm=new ChristmasRhythm(0)
  let cue=new ChristmasReleaseCue()
  const stop=(n:number)=>{rhythm=new ChristmasRhythm(n);cue=new ChristmasReleaseCue()}
  // The key label main.ts gives the field (FieldContext.hint) for one seat.
  const pedal=(seat:'driver'|'helper')=>crew.label('throttle',seat)
  // One frame on the road (open=false) or at the stop. release: a carried
  // pedal asks to be let go; cue: the picture shows that ask.
  const frame=(open=true)=>{
    input.poll()
    const {drive}=crew.frame(input.drive(),!open,false,christmasPages(open,crew))
    if(!open)return {press:false,held:false,release:false,carried:christmasInput(rhythm.job,drive).release,cue:false}
    const seat=christmasInput(rhythm.job,drive)
    rhythm.update(1/60,seat.press,seat.held)
    const release=seat.release.length>0
    return {...seat,release,carried:seat.release,cue:cue.update(1/60,seat.press||seat.held,release)}
  }
  const frames=(n:number,open=true)=>{
    let release=false
    for(let i=0;i<n;i++)release=frame(open).release||release
    return release
  }
  return {key,tap,crew,frame,frames,stop,pedal,get rhythm(){return rhythm},dispose:()=>{crew.dispose();input.dispose()}}
}

test('two seats holding go fill the stop: a fresh press, then the held floor plays every round',()=>{
  const pair=seats(2)
  pair.frames(10)
  assert.equal(pair.rhythm.sung,0)
  pair.key('KeyW');pair.key('ArrowUp')
  assert.equal(pair.frames(400),false,'a fresh hold never asks for a release')
  assert.ok(pair.rhythm.sung>=4,'held go fills more slots than the two presses: '+pair.rhythm.sung)
  assert.ok(pair.rhythm.earned>=1)
  pair.frames(1200)
  assert.equal(pair.rhythm.earned,3,'hold only finishes the stop with two seats')
  pair.dispose()
})

test('two pads holding R2 fill the stop the same way',()=>{
  const a=controller(0),b=controller(1)
  const pair=seats(2,a,b)
  pair.frames(10)
  a.buttons[7].value=b.buttons[7].value=1
  pair.frames(400)
  assert.ok(pair.rhythm.sung>=4,'held go from two pads: '+pair.rhythm.sung)
  pair.dispose()
})

test('a pedal held in from the road asks to be let go, and plays once pressed again',()=>{
  for(const pedals of [['KeyW'],['ArrowUp'],['KeyW','ArrowUp']]) {
    const pair=seats(2)
    for(const code of pedals)pair.key(code)
    pair.frames(30,false)
    let asked=true
    for(let i=0;i<400;i++)asked=pair.frame().release && asked
    assert.equal(asked,true,pedals+': the cue shows on every frame of the carried hold')
    assert.equal(pair.rhythm.sung,0,pedals+': a carried pedal plays nothing for the parent')
    for(const code of pedals)pair.key(code,false)
    assert.equal(pair.frame().release,false,'letting go clears the cue')
    pair.key(pedals[0])
    const pressed=pair.frame()
    assert.equal(pressed.press,true,'the fresh pedal press is a press')
    assert.equal(pressed.release,false)
    pair.frames(400)
    assert.ok(pair.rhythm.sung>=4,pedals+': then held go plays: '+pair.rhythm.sung)
    pair.dispose()
  }
})

test('a carried pedal does not hide the other seat playing, and the cue never shows over held go',()=>{
  const pair=seats(2)
  pair.key('KeyW')
  pair.frames(30,false)
  pair.frames(5)
  pair.key('ArrowUp')
  const joined=pair.frame()
  assert.equal(joined.press,true)
  assert.equal(pair.frames(400),false,'held go reaches the stop, so no release cue')
  assert.ok(pair.rhythm.sung>=4)
  pair.dispose()
})

test('presses from either seat still fill a slot each, and the horn conducts the choir',()=>{
  const pair=seats(2)
  // Wait out each celebration, so every press starts a slot of its own.
  const settle=()=>{for(let i=0;i<600 && pair.rhythm.hit;i++)pair.frame()}
  for(const [i,code] of ['Enter','KeyV','KeyW','ArrowUp'].entries()) {
    pair.tap(code)
    assert.equal(pair.frame().press,true,code)
    assert.equal(pair.rhythm.sung,i+1,code)
    settle()
  }
  pair.stop(2)
  pair.frames(5)
  for(const code of ['KeyR','Backspace']) {
    const before=pair.rhythm.sung
    pair.tap(code)
    assert.equal(pair.frame().press,true,code+' is the horn')
    assert.equal(pair.rhythm.sung,before+1)
    settle()
  }
  pair.dispose()
})

test('solo keeps the road input: go held from the road plays the stop, with no release cue',()=>{
  const solo=seats(1)
  assert.equal(christmasPages(true,solo.crew),false)
  solo.key('KeyW')
  solo.frames(30,false)
  assert.equal(solo.frames(400),false)
  assert.ok(solo.rhythm.sung>=4,'held go from the road plays solo: '+solo.rhythm.sung)
  solo.frames(1200)
  assert.equal(solo.rhythm.earned,3)
  solo.dispose()
})

test('a LAN or seatless field and a closed stop keep the road input',()=>{
  assert.equal(christmasPages(true,undefined),false)
  assert.equal(christmasPages(false,{coop:true}),false)
  assert.equal(christmasPages(true,{coop:true}),true)
})


test('the release cue names the key of the seat that carries go, by seat, after a swap and on two pads',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('is')
  // Carry the pedals in from the road, then read the cue the stop shows.
  const carried=(pair:ReturnType<typeof seats>,...codes:string[])=>{
    for(const code of codes)pair.key(code)
    pair.frames(30,false)
    const {carried}=pair.frame()
    for(const code of codes)pair.key(code,false)
    pair.frames(2)
    return christmasReleaseKeys(carried,pair.pedal)
  }
  const keyboard=seats(2)
  // The common case: the child in the helper seat holds go while the
  // grown-up steers. The cue names the child's key, never the driver's.
  assert.deepEqual(carried(keyboard,'ArrowUp'),{keys:[{key:'↑'}],text:'Slepptu ↑ og ýttu aftur'})
  assert.deepEqual(carried(keyboard,'KeyW'),{keys:[{key:'W'}],text:'Slepptu W og ýttu aftur'})
  assert.deepEqual(carried(keyboard,'KeyW','ArrowUp'),{keys:[{key:'W'},{key:'↑'}],text:'Slepptu báðum og ýttu aftur'})
  // Both carried, the grown-up lets go of W: the cue names the ↑ still held.
  keyboard.key('KeyW');keyboard.key('ArrowUp')
  keyboard.frames(30,false)
  keyboard.key('KeyW',false)
  assert.deepEqual(christmasReleaseKeys(keyboard.frame().carried,keyboard.pedal).keys,[{key:'↑'}])
  keyboard.key('ArrowUp',false)
  keyboard.frames(2)
  // After a swap the arrows drive and WASD helps; each key still names its own seat.
  keyboard.crew.swap()
  assert.deepEqual(keyboard.frame().carried,[])
  assert.deepEqual(carried(keyboard,'ArrowUp'),{keys:[{key:'↑'}],text:'Slepptu ↑ og ýttu aftur'})
  assert.deepEqual(carried(keyboard,'KeyW'),{keys:[{key:'W'}],text:'Slepptu W og ýttu aftur'})
  keyboard.key('KeyW')
  keyboard.frames(30,false)
  assert.deepEqual(keyboard.frame().carried.map(c=>c.seat),['helper'],'after the swap W is the helper seat')
  keyboard.dispose()
  // Two pads both read R2, so the seat pips say whose hand holds it.
  const a=controller(0),b=controller(1)
  const pads=seats(2,a,b)
  pads.frames(10)
  const hold=(...pads:Pad[])=>{
    for(const pad of pads)pad.buttons[7].value=1
    pairs.frames(30,false)
    const cue=christmasReleaseKeys(pairs.frame().carried,pairs.pedal)
    for(const pad of pads)pad.buttons[7].value=0
    pairs.frames(2)
    return cue
  }
  const pairs=pads
  assert.equal(pads.pedal('driver'),pads.pedal('helper'),'both pads name the same trigger')
  const trigger=pads.pedal('driver')
  assert.deepEqual(hold(b),{keys:[{key:trigger,player:'P2'}],text:'Slepptu '+trigger+' og ýttu aftur'})
  assert.deepEqual(hold(a),{keys:[{key:trigger,player:'P1'}],text:'Slepptu '+trigger+' og ýttu aftur'})
  assert.deepEqual(hold(a,b).keys,[{key:trigger,player:'P1'},{key:trigger,player:'P2'}])
  pads.dispose()
})

test('a press from the other seat holds the job prompt for a moment before the release cue returns',()=>{
  const pair=seats(2)
  pair.key('KeyW')
  pair.frames(30,false)
  assert.equal(pair.frame().cue,true,'the carried pedal asks at once')
  let flips=0,shown=true,since=0
  const step=()=>{
    const {cue}=pair.frame()
    if(cue!==shown)flips++
    shown=cue
    since++
  }
  for(let i=0;i<8;i++) {
    pair.tap('ArrowUp')
    since=0
    step()
    assert.equal(shown,false,'a press plays the job prompt')
    while(since<20)step()
    assert.equal(shown,false,'the job prompt holds between presses')
  }
  assert.equal(flips,1,'the cue does not flash with every press of the other seat')
  assert.ok(pair.rhythm.sung>=4,'the presses played: '+pair.rhythm.sung)
  while(!shown && since<600)step()
  assert.equal(flips,2)
  const seconds=since/60
  assert.ok(seconds>=christmasReleaseHold && seconds<=christmasReleaseHold+.05,'the cue returns after the hold: '+seconds)
  pair.dispose()
})
