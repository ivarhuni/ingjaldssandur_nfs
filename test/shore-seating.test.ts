import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Inputs, type Nav } from '../src/input'
import { Seating, type Moment } from '../src/shore/seating'
import type { Turn } from '../src/shore/seats'
import { SeatsMany } from '../src/seats-many'
import { SplitControls } from '../src/split-controls'
import { StoryControls } from '../src/story-controls'

const pad=(index:number,id='DualSense')=>({
  index,id,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({value:0,pressed:false})),
})
type Fake=ReturnType<typeof pad>
const menu:Moment={capacity:2,racing:false,shown:true,paused:false}
const road:Moment={capacity:2,racing:true,shown:false,paused:false}
const halt:Moment={...road,paused:true}

/** The new main menu, unless front is false. */
function evening(pads:Fake[]=[],front=true) {
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host), told:string[]=[]
  const table=new Seating(input,front,(turn:Turn)=>{told.push(turn.type+' '+turn.seat)})
  let now=menu
  const look=(at=now)=>{now=at;input.poll();table.frame(at);input.drive();input.actions(false)}
  const key=(code:string,down=true)=>host.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const button=(p:Fake,i:number,at=now)=>{p.buttons[i].value=1;look(at)}
  const up=(p:Fake,at=now)=>{p.buttons.forEach(b=>{b.value=0});look(at)}
  const hand=(id:'wasd'|'arrows'|'keys'|Fake,nav:Nav,goes={})=>{
    const own=typeof id==='object'?input.devices.find(d=>d.index===id.index):undefined
    return table.press({id:own?'pad':id as string,held:[],pressed:[nav],pad:own} as never,nav,goes)
  }
  look()
  return {input,told,table,look,key,button,up,hand,pads}
}

test('a second pad sits down with one press, and that press chooses nothing',()=>{
  const a=pad(0),b=pad(1),e=evening([a,b])
  e.button(b,0)
  assert.deepEqual(e.told,['join 1'])
  assert.equal(e.hand(b,'confirm'),false,'the press is used up')
  e.look();assert.equal(e.hand(b,'down'),false,'also while it is held')
  e.up(b)
  assert.equal(e.hand(b,'confirm'),1)
  assert.equal(e.hand('wasd','down'),0)
  assert.equal(e.hand('arrows','down'),0,'the whole keyboard is player one\'s')
})

test('a button held when the menu opens takes no seat before it was let go',()=>{
  const a=pad(0),b=pad(1)
  b.buttons[7].value=1
  const e=evening([a,b])
  e.look();assert.deepEqual(e.told,[])
  e.up(b);e.button(b,7);assert.deepEqual(e.told,['join 1'])
  const f=evening([pad(0),b]);f.up(b);f.table.away();f.button(b,0)
  assert.deepEqual(f.told,[],'another window was in front')
})

test('the only pad steers for player one, and its middle button gives it the second seat',()=>{
  const a=pad(0),e=evening([a])
  e.button(a,0)
  assert.deepEqual(e.told,[]);assert.equal(e.hand(a,'confirm'),undefined)
  assert.equal(e.table.count,1)
  e.up(a);e.button(a,9)
  const by=e.hand(a,'pause')
  assert.equal(by,false);assert.deepEqual(e.told,['join 1'])
  assert.equal(e.table.device(0).kind,'kb');assert.equal(e.table.device(1).kind,'pad')
})

test('two at one keyboard: each half is its own, Enter is the second one\'s and Esc the first one\'s',()=>{
  const e=evening()
  e.table.key('two')
  assert.deepEqual(e.told,['join 1']);assert.ok(e.table.shared)
  assert.equal(e.hand('wasd','down'),0);assert.equal(e.hand('arrows','down'),1)
  assert.equal(e.hand('wasd','confirm'),0);assert.equal(e.hand('keys','confirm'),1)
  assert.equal(e.hand('keys','back'),1);assert.equal(e.hand('keys','pause'),0)
  e.table.key('one');assert.deepEqual(e.told,['join 1','leave 1'])
})

test('nobody changes place between the menu and the road',()=>{
  const a=pad(0),b=pad(1),e=evening([a,b])
  // The pad that is plugged in last sits first, and chooses the race.
  e.button(b,9);e.up(b);e.button(a,0);e.up(a)
  assert.equal(e.table.device(1).kind,'pad')
  const mine=e.table.stations(2)
  for(const make of [()=>new SplitControls(e.input,e.table),()=>new StoryControls(e.input,'aron',true,e.table)]) {
    const controls=make()
    e.look(road)
    if(controls instanceof SplitControls)assert.deepEqual(controls.devices,['DualSense','DualSense#2'])
    assert.deepEqual(e.table.stations(2),mine)
    controls.resume();controls.resume()
    assert.deepEqual(e.table.stations(2),mine)
    controls.dispose()
  }
})

test('without the new menu two are seated as before, and stay there from then on',()=>{
  const a=pad(0),e=evening([a],false)
  e.up(a);assert.equal(e.hand(a,'confirm'),undefined)
  const controls=new SplitControls(e.input,e.table), before=controls.devices
  assert.deepEqual(before,new SplitControls(e.input).devices)
  assert.equal(e.table.count,2)
  e.look(road);controls.resume();assert.deepEqual(controls.devices,before)
  e.table.home(false);assert.equal(e.table.count,1)
})

for(const who of [0,1])test('on the road the seat of player '+(who+1)+' waits for its pad, and any free one takes it',()=>{
  const a=pad(0),b=pad(1),spare=pad(2),e=evening([a,b])
  e.button(b,0);e.up(b);e.button(a,0);e.up(a)
  const controls=new SplitControls(e.input,e.table)
  e.look(road)
  const lost=[a,b][who], own=e.input.devices.find(d=>d.index===lost.index)!
  const seat=e.table.stations(2)!.findIndex(s=>typeof s==='object'&&s.key===own.key&&s.slot===own.slot)
  assert.ok(seat>=0)
  e.pads.splice(e.pads.indexOf(lost),1);e.look(road)
  assert.ok(controls.disconnected);assert.deepEqual(e.table.waiting,[seat])
  e.look(halt)
  const other=e.pads[0]
  if(e.table.device(1-seat).kind==='pad') {
    assert.equal(e.hand(other,'confirm',{row:true}),false,'nobody drives on for whoever has nothing')
    assert.equal(e.told.at(-1),'nudge '+seat)
  }
  e.pads.push(spare);e.look(halt)
  e.button(spare,3,halt)
  assert.equal(e.told.at(-1),'took '+seat);assert.deepEqual(e.table.waiting,[])
  assert.deepEqual(e.table.waiting,[]);controls.resume();e.look(road)
  assert.ok(!controls.disconnected)
  controls.dispose()
})

test('a button that was held before the controller was lost takes no seat, and neither does one while its stick leans',()=>{
  const a=pad(0),b=pad(1),spare=pad(2),e=evening([a,b,spare])
  e.button(b,0);e.up(b)
  const controls=new SplitControls(e.input,e.table)
  e.look(road)
  // Held on the road, before anybody waits, and still held in the pause.
  e.button(spare,2,road);e.look(road)
  e.pads[1]={...b,connected:false};e.look(road);assert.deepEqual(e.table.waiting,[1])
  for(let i=0;i<5;i++)e.look(halt)
  assert.deepEqual(e.table.waiting,[1],'nobody has pressed anything since')
  e.up(spare,halt);e.button(spare,2,halt);assert.deepEqual(e.table.waiting,[],'pressed anew it takes the seat')
  controls.dispose()

  const c=pad(0),d=pad(1),f=evening([c,d])
  f.button(d,0);f.up(d);f.look(road)
  f.pads[1]={...d,connected:false};f.look(road);f.look(halt)
  // It is back with its stick to the right.
  d.axes[0]=1;f.pads[1]=d;f.look(halt);f.look(halt);f.button(d,2,halt)
  assert.deepEqual(f.table.waiting,[1],'it would drive off the road at once')
  d.axes[0]=0;f.up(d,halt);f.button(d,2,halt);assert.deepEqual(f.table.waiting,[])
})

test('a button held in the pause since before the loss takes no seat either',()=>{
  const a=pad(0),b=pad(1),spare=pad(2),e=evening([a,b,spare])
  e.button(b,0);e.up(b);e.button(a,0);e.up(a);e.look(road);e.look(halt);e.button(spare,2,halt);e.look(halt)
  e.pads[1]={...b,connected:false}
  for(let i=0;i<5;i++)e.look(halt)
  assert.deepEqual(e.table.waiting,[1])
  e.up(spare,halt);e.button(spare,2,halt);assert.deepEqual(e.table.waiting,[])
})

test('Enter goes on with the keyboard, and the menu below can still be chosen',()=>{
  const a=pad(0),b=pad(1),e=evening([a,b])
  e.button(b,0);e.up(b)
  const controls=new SplitControls(e.input,e.table)
  e.look(road);e.pads.length=1;e.look(road);e.look(halt)
  assert.deepEqual(e.table.waiting,[1])
  assert.notEqual(e.hand('keys','confirm'),false,'on the way out the press is a press')
  assert.deepEqual(e.table.waiting,[1])
  assert.equal(e.hand('keys','confirm',{row:true}),false)
  assert.equal(e.told.at(-1),'took 1')
  controls.resume();assert.ok(!controls.disconnected)
  controls.dispose()
})

test('alone: the pad that drives is known, its loss waits, and the pad comes back to it',()=>{
  const a=pad(0),e=evening([a],false), solo={...road,capacity:1} as Moment
  e.button(a,0,solo);e.look(solo);e.up(a,solo)
  assert.equal(e.table.device(0).kind,'pad')
  e.pads.length=0;e.look(solo);assert.deepEqual(e.table.waiting,[0]);assert.equal(e.table.many,false)
  e.pads.push(a);e.look({...solo,paused:true});e.button(a,1,{...solo,paused:true})
  assert.equal(e.told.at(-1),'took 0');assert.equal(e.hand(a,'back'),false)
})

test('a race for one hears every hand, also of whoever has sat down for later',()=>{
  const a=pad(0),b=pad(1),e=evening([a,b])
  e.button(b,0);e.up(b)
  e.look({...halt,capacity:1})
  assert.equal(e.hand(b,'confirm',{row:true}),undefined)
  assert.equal(e.hand('keys','confirm',{row:true}),undefined)
  e.pads.length=1;e.look({...road,capacity:1})
  assert.deepEqual(e.table.waiting,[],'only who plays is waited for')
})

test('Karmageddon seats whoever came from the menu, and keeps them after its own seats are shut',()=>{
  const a=pad(0),b=pad(1),c=pad(2),e=evening([a,b])
  e.button(b,0);e.up(b)
  const sofa=new SeatsMany(e.input,e.table)
  assert.equal(sofa.count,2);sofa.read();assert.deepEqual([...sofa.sat],[0,1]);sofa.read();assert.deepEqual([...sofa.sat],[])
  e.pads.push(c);e.input.poll();sofa.read()
  c.buttons[7].value=1;e.input.poll();sofa.read();c.buttons[7].value=0
  assert.equal(sofa.count,3)
  sofa.close()
  e.look({...road,capacity:4})
  assert.equal(e.table.count,3)
  e.pads.splice(1,1);e.look({...road,capacity:4});assert.deepEqual(e.table.waiting,[1])
  sofa.dispose()
})

test('whoever has the whole keyboard gets up from Karmageddon with either half',()=>{
  for(const code of ['KeyR','Backspace']) {
    const b=pad(0),c=pad(1),e=evening([b,c])
    e.button(c,0);e.up(c)
    const sofa=new SeatsMany(e.input,e.table);sofa.read();e.input.poll();sofa.read()
    e.key(code);e.input.poll();sofa.read()
    assert.ok(!sofa.taken(0),code);assert.ok(sofa.taken(1))
    sofa.dispose()
  }
})

/** Karmageddon on one screen, without the front: whoever presses the gas first sits first. */
function sofaOf(pads:Fake[],...gas:(string|Fake)[]) {
  const e=evening(pads,false), sofa=new SeatsMany(e.input,e.table), at:Moment={...road,capacity:4}
  const read=()=>{e.input.poll();e.input.actions(true);return sofa.read()}
  read()
  for(const one of gas) {
    if(typeof one==='string')e.key(one);else one.buttons[7].value=1
    read()
  }
  for(const one of gas) if(typeof one==='string')e.key(one,false);else one.buttons[7].value=0
  read();sofa.close();e.look(at)
  /** What each of them does while these keys are down. */
  const with_=(...codes:string[])=>{
    codes.forEach(c=>e.key(c));const seen=read().map(d=>d&&[d.steer,d.throttle,d.brake]).filter(Boolean)
    codes.forEach(c=>e.key(c,false));read();return seen
  }
  const pause=()=>{e.look({...at,paused:true});sofa.resume();e.look(at);read()}
  return {...e,sofa,at,read,with:with_,pause}
}

test('two at one keyboard in Karmageddon keep the half they sat down with, through the pause and into the next race',()=>{
  const k=sofaOf([],'ArrowUp','KeyW'), before=[...k.sofa.devices]
  assert.deepEqual(before,['←↑↓→','WASD'])
  assert.deepEqual(k.with('ArrowLeft'),[[-1,0,0],[0,0,0]])
  k.pause()
  assert.deepEqual([...k.sofa.devices],before)
  assert.deepEqual(k.with('ArrowLeft'),[[-1,0,0],[0,0,0]],'the arrows still steer the first car')
  assert.deepEqual(k.with('KeyW','KeyD'),[[0,0,0],[1,1,0]])
  // The marker in the pause has the colour of the same person.
  assert.equal(k.hand('arrows','down'),0);assert.equal(k.hand('wasd','down'),1)
  assert.equal(k.hand('keys','confirm'),0);assert.equal(k.hand('keys','pause'),1)
  assert.deepEqual([k.table.device(0).kind,k.table.device(1).kind],['arrows','wasd'])
  assert.deepEqual(k.table.stations(4)!.slice(0,2),['arrows','wasd'])
  k.sofa.dispose()
  // In the main menu they are two at one keyboard as anybody else: W A S D is the first one's.
  k.table.home(true);k.look(menu)
  if(k.table.count===1)k.table.key('two')
  assert.equal(k.hand('wasd','down'),0)
})

test('whoever has the keyboard beside a pad drives with either half after a pause, and with both at once',()=>{
  const a=pad(0)
  for(const first of ['KeyW','ArrowUp']) {
    const k=sofaOf([a],first,a), before=[...k.sofa.devices]
    k.pause();k.pause()
    assert.deepEqual([...k.sofa.devices],before,'nobody is told of a change that is none')
    for(const [gas,brake] of [['KeyW','KeyS'],['ArrowUp','ArrowDown'],['KeyW','ArrowDown']]) {
      assert.deepEqual(k.with(gas)[0],[0,1,0],first+', then '+gas);assert.deepEqual(k.with(brake)[0],[0,0,1],first+', then '+brake)
    }
    assert.deepEqual(k.with('KeyW','ArrowUp')[0],[0,1,0]);assert.deepEqual(k.with('KeyA')[0],[-1,0,0])
    k.sofa.dispose()
  }
})

test('a pad that is lost in Karmageddon gives its car to the half of the keyboard that nobody has',()=>{
  const a=pad(0),k=sofaOf([a],'ArrowUp',a), halt4={...k.at,paused:true}
  k.pads.length=0;k.look(k.at);k.look(halt4)
  assert.deepEqual(k.table.waiting,[1])
  assert.equal(k.hand('arrows','confirm',{row:true}),false)
  assert.equal(k.told.at(-1),'took 1')
  k.sofa.resume();k.look(k.at);k.read()
  assert.deepEqual([...k.sofa.devices],['←↑↓→','WASD'])
  assert.deepEqual(k.with('ArrowLeft','KeyD'),[[-1,0,0],[1,0,0]])
  k.sofa.dispose()
})

test('the main menu again: nobody waits, the friend stays for the evening, guests do not',()=>{
  const a=pad(0),b=pad(1),e=evening([a,b])
  e.button(b,0);e.up(b);e.look(road);e.look(menu)
  e.table.home(true);assert.equal(e.table.count,2)
  e.look(road);e.pads.length=1;e.look(road);assert.deepEqual(e.table.waiting,[1])
  e.table.home(true);assert.deepEqual(e.table.waiting,[]);assert.equal(e.table.count,1)
})

test('another half of the same Joy-Cons keeps the seat, and one that is really gone waits',()=>{
  const joy=()=>Object.assign(pad(1,'Joy-Con L+R'),{buttons:Array.from({length:22},()=>({value:0,pressed:false}))})
  for(const cars of [0,1]) {
    const a=pad(0),b=joy(),e=evening(cars?[a,b]:[b,a])
    const [first,second]=cars?[a,b]:[b,a]
    e.button(first,0);e.up(first);e.button(second,0);e.up(second)
    assert.equal(e.table.many,true)
    const seat=(e.table.stations(2) as unknown as {key:string}[]).findIndex(s=>s.key?.startsWith('joy:'))
    assert.ok(seat>=0)
    const mine=()=>(e.table.stations(2)![seat] as {key:string}).key
    e.look(road);e.look(halt);e.told.length=0
    const other=e.table.stations(2)![1-seat]
    for(const [d,name] of [[1,'Joy-Con L'],[1,'Joy-Con R'],[1,'Joy-Con Grip'],[-1,'Joy-Con R']] as const) {
      e.input.cycleJoyCon(d);e.look(halt)
      assert.deepEqual([e.table.waiting,e.told,mine(),e.table.stations(2)![1-seat]],[[],[],'joy:'+name,other])
    }
    const controls=new StoryControls(e.input,'aron',true,e.table);controls.resume()
    assert.equal(controls.disconnected,false)
    e.look(road);e.pads.splice(e.pads.indexOf(b),1);e.look(road)
    assert.deepEqual(e.table.waiting,[seat])
  }
})
