import assert from 'node:assert/strict'
import test from 'node:test'
import { ArenaRound } from '../src/arena-sim'
import { ArenaSeatInput, sofaSlots } from '../src/arena-seats'
import { Inputs } from '../src/input'
import { SeatsMany, mostSeats } from '../src/seats-many'

const pad=(index:number,id='Xbox Wireless Controller',shakes:number[]=[])=>({
  index,id,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false})),
  vibrationActuator:{playEffect:(_:string,p:{duration:number})=>{shakes.push(p.duration);return Promise.resolve('complete')}},
})
type Pad=ReturnType<typeof pad>
const hold=(p:Pad,button:number,value=1)=>{const b=p.buttons[button];b.value=value;b.pressed=b.touched=value>.5}
const gas=7, back=1

function sofa(...pads:(Pad|null)[]) {
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const key=(code:string,down=true)=>host.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const seats=new SeatsMany(input)
  const read=()=>{input.poll();input.actions(true);return seats.read()}
  return {input,pads,key,seats,read}
}
const who=(seats:SeatsMany)=>[...seats.devices]

test('nobody sits until a gas is pressed; then each hand gets the next free seat',()=>{
  const shakes:number[]=[], still:number[]=[]
  const a=pad(0,'Xbox Wireless Controller',shakes), b=pad(1,'DualSense Wireless Controller',still)
  const {key,seats,read}=sofa(a,b)
  read()
  assert.equal(seats.count,0)
  assert.deepEqual([...seats.drives],[undefined,undefined,undefined,undefined])
  assert.equal(seats.together,false)
  key('ArrowUp');read()
  assert.deepEqual([...seats.sat],[0])
  assert.deepEqual(who(seats),['←↑↓→'])
  read()
  assert.deepEqual([...seats.sat],[],'a held gas sits down once')
  hold(a,gas);read()
  assert.deepEqual([...seats.sat],[1])
  assert.deepEqual(shakes,[80],'that pad shakes for 80 ms')
  assert.deepEqual(still,[],'and no other')
  key('KeyW');read()
  hold(b,gas);read()
  assert.equal(seats.count,mostSeats)
  assert.ok(seats.together)
  assert.deepEqual(still,[80])
  assert.deepEqual([...seats.drives].map(d=>d!.throttle),[1,1,1,1])
  hold(a,gas,0);read()
  assert.equal(seats.together,false,'everybody holds, or nobody starts')
  seats.dispose()
})

test('Back gets up and the next hand takes the empty seat; the others keep theirs',()=>{
  const a=pad(0), {key,seats,read}=sofa(a)
  key('KeyW');read()
  hold(a,gas);read()
  assert.deepEqual(who(seats).length,2)
  key('KeyR');read()
  assert.deepEqual([...seats.rose],[0])
  assert.equal(seats.taken(0),false)
  assert.equal(seats.taken(1),true)
  read()
  assert.equal(seats.taken(0),false,'a gas that is still down does not sit down again')
  key('KeyR',false);key('ArrowUp');read()
  assert.deepEqual(who(seats)[0],'←↑↓→')
  hold(a,back);read()
  assert.equal(seats.taken(1),false)
  hold(a,back,0);hold(a,gas,0);read()
  hold(a,gas);read()
  assert.equal(seats.taken(1),true)
  seats.dispose()
})

test('who has not sat down looks along the cars with left and right, one car for one press',()=>{
  const a=pad(0), {key,seats,read}=sofa(a)
  read()
  key('KeyD');read()
  assert.deepEqual([...seats.looks],[{id:'wasd',step:1}])
  read()
  assert.deepEqual([...seats.looks],[],'one press, one step')
  a.axes[0]=-1;read()
  assert.deepEqual(seats.looks.map(l=>l.step),[-1])
  a.axes[0]=0;read()
  hold(a,15);read()
  assert.deepEqual(seats.looks.map(l=>l.step),[1],'the cross as well as the stick')
  key('KeyW');read()
  assert.equal(seats.device(0),'wasd')
  key('KeyD',false);read()
  key('KeyA');read()
  assert.deepEqual([...seats.looks],[],'a seat has its car')
  seats.dispose()
})

test('a trigger held from the menu waits for its release; a quick tap between two frames still sits',()=>{
  const a=pad(0)
  hold(a,gas)
  const {key,seats,read}=sofa(a)
  read()
  assert.equal(seats.count,0)
  key('KeyW');key('KeyW',false);read()
  assert.deepEqual(who(seats),['WASD'])
  hold(a,gas,0);read();hold(a,gas);read()
  assert.equal(seats.count,2)
  seats.dispose()
})

test('a pad that goes on the way in empties its seat; in the round it stops play, and Resume finds hands for the car',()=>{
  const a=pad(0), b=pad(1), {key,seats,read,pads}=sofa(a,b)
  key('KeyW');read();hold(a,gas);read();hold(b,gas);read()
  assert.equal(seats.count,3)
  pads[1]=null;read()
  assert.equal(seats.count,2)
  assert.equal(seats.disconnected,false)
  pads[1]=b;read();hold(b,gas,0);read();hold(b,gas);read()
  assert.equal(seats.count,3)
  seats.close()
  assert.equal(seats.disconnected,false)
  pads[0]=null;read()
  assert.ok(seats.disconnected)
  assert.ok([...seats.drives].every(d=>!d || d.throttle===0),'everything stands still')
  seats.resume();read()
  assert.equal(seats.disconnected,false)
  assert.deepEqual(who(seats)[1],'←↑↓→','the free half of the keyboard takes it')
  key('ArrowUp');read()
  assert.equal(seats.drives[1]!.throttle,1)
  key('ArrowUp',false);read()
  // Nobody new sits down once the round is on, but the pad that went takes its car back when its gas is pressed, also under a new number.
  const back=pad(3)
  pads[0]=null;pads[3]=back;read()
  assert.deepEqual(who(seats)[1],'←↑↓→','a pad that only lies there takes nothing')
  hold(back,gas);read()
  assert.equal(seats.count,3)
  assert.notDeepEqual(who(seats)[1],'←↑↓→')
  hold(back,gas,0);read();hold(back,gas);read()
  assert.equal(seats.drives[1]!.throttle,1)
  key('ArrowUp');read()
  assert.equal(seats.count,3,'the free half stays free')
  seats.dispose()
})

test('with no hands left the game drives until the same pad is back',()=>{
  const list=[pad(0),pad(1)], {key,seats,read,pads}=sofa(...list)
  key('KeyW');read();key('ArrowUp');read()
  for(const p of list) {hold(p,gas);read()}
  assert.equal(seats.count,4)
  seats.close()
  pads[1]=null;read()
  assert.ok(seats.disconnected)
  seats.resume();read()
  assert.equal(seats.disconnected,false)
  assert.equal(seats.drives[3],undefined)
  pads[1]=null;pads[2]=pad(2);read()
  assert.ok(seats.drives[3],'under a new number too')
  seats.dispose()
})

test('each device has its own drive and its own buttons, and a boost held on the way in waits',()=>{
  const a=pad(0), {key,seats,read}=sofa(a)
  key('KeyW');read()
  hold(a,0);hold(a,gas);read()
  assert.equal(seats.drives[1]!.boost,false)
  hold(a,0,0);read();hold(a,0);read()
  assert.equal(seats.drives[1]!.boost,true)
  assert.equal(seats.drives[0]!.boost,false)
  key('KeyB');key('KeyV');key('KeyV',false);key('KeyB',false)
  a.axes[0]=-1
  read()
  assert.ok(seats.drives[0]!.item && seats.drives[0]!.itemBack)
  assert.ok(!seats.drives[1]!.item && seats.drives[1]!.steer<-.9)
  read()
  assert.ok(!seats.drives[0]!.item,'a press counts once')
  assert.match(seats.hint(0),/W\/S/)
  assert.equal(seats.binding(3,'item'),'—')
  seats.dispose()
})

for(const child of [0,1,2,3]) test('a round for one half of the keyboard and three pads: seat '+(child+1)+' only holds the gas and has points at the end',()=>{
  const list=[pad(0),pad(1),pad(2)], {key,seats,read}=sofa(...list)
  key('KeyW');read()
  for(const p of list) {hold(p,gas);read()}
  assert.equal(seats.count,4)
  seats.close()
  const round=new ArenaRound(['cx30']), input=new ArenaSeatInput(mostSeats,true), controls:(ReturnType<typeof read>[number])[]=round.field.map(()=>undefined)
  // One child only ever holds the gas. The others steer about.
  for(let t=0;!round.done;t+=1/60) {
    list.forEach((p,i)=>{if(i+1!==child) {p.axes[0]=Math.sin(t*(.7+i*.23)+i)*.8;hold(p,gas,Math.sin(t*.5+i)>-.7?1:0)}})
    if(child) {key('KeyA',Math.sin(t*.9)>.6);key('KeyD',Math.sin(t*.9)<-.5)}
    const routed=input.route(read(),round.time>=0)
    for(let i=0;i<mostSeats;i++) controls[sofaSlots[i]]=routed[i] as typeof controls[number]
    round.advance(1/60,controls)
  }
  const scores=sofaSlots.map(slot=>round.field[slot].score)
  assert.ok(scores[child]>0,'the child who only holds the gas: '+scores.join(', '))
  seats.dispose()
})
