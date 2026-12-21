import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Vector3 } from 'three'
import { Inputs } from '../src/input'
import { SplitControls } from '../src/split-controls'
import { ArenaRound, arenaRadius } from '../src/arena-sim'
import { ArenaItems } from '../src/arena-items'
import { townPlan } from '../src/arena-town-plan'
import { deltaE, tapeYellow } from '../src/arena-signal'
import { ArenaSeatInput, SharedLens, arenaHumans, arenaPartner, lensFov, seatColours, seatMark, seatMarkBase, seatMarkScale, seatRanking, pairCentres, pairSplit } from '../src/arena-seats'
import { setLanguage } from '../src/i18n'
import { playerCount, choosesPlayers } from '../src/player-count'
import type { Drive } from '../src/types'

const pad=(index:number,id='DualSense Wireless Controller')=>({
  index,id,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false})),
})
type Pad=ReturnType<typeof pad>

// The same physical seats the circuits use: a shared keyboard, or pads.
function seats(...pads:Pad[]) {
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const key=(code:string,down=true)=>host.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const controls=new SplitControls(input)
  const read=()=>{ input.poll(); input.actions(true); return controls.read() }
  return {input,key,controls,read}
}
const hold=(p:Pad,button:number,value=1)=>{ const b=p.buttons[button]; b.value=value; b.pressed=b.touched=value>.5 }

// Frames of 1/30 s through the seat router, as Arena.update runs them.
function run(round:ArenaRound, input:ArenaSeatInput, read:()=>readonly Drive[], seconds:number, items?:ArenaItems) {
  for(let t=0;t<seconds && !round.done;t+=1/30) {
    const controls=input.route(read(),round.time>=0 && !round.done,items)
    round.advance(1/30,controls)
    items?.step(1/30)
  }
}
const moved=(round:ArenaRound,start:readonly {x:number,z:number}[])=>round.field.map((d,i)=>Math.hypot(d.x-start[i].x,d.z-start[i].z))

test('two seats are the first two cars of the round; one player stays a single human',()=>{
  assert.deepEqual(arenaHumans(1),[0])
  assert.deepEqual(arenaHumans(2),[0,1])
  const second=arenaPartner('cx30')
  assert.notEqual(second,'cx30')
  const round=new ArenaRound(['cx30',second],'town')
  assert.deepEqual(round.field.slice(0,2).map(d=>d.car.id),['cx30',second])
  assert.equal(round.field.length,new ArenaRound(['cx30'],'town').field.length,'the second seat takes a bot\'s place')
  // Seat colours read on the deck and never borrow the tape's yellow (A5).
  for(const colour of seatColours) assert.ok(deltaE(colour,tapeYellow)>20,colour)
  assert.ok(deltaE(seatColours[0],seatColours[1])>40)
})

test('the shared camera keeps both cars in frame anywhere on the deck (projection test)',()=>{
  const probe=new T.PerspectiveCamera(), at=new T.Vector3()
  const eye=new T.Vector3(), target=new T.Vector3()
  const reach=[townPlan.apothem-2,arenaRadius-3]
  let seed=7
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647
  for(const aspect of [16/9,4/3,1280/720,640/360,900/540]) for(const edge of reach) for(let n=0;n<400;n++) {
    const place=()=>{
      const a=random()*Math.PI*2, r=Math.sqrt(random())*edge
      return {x:Math.sin(a)*r,z:Math.cos(a)*r,y:random()<.2?random()*6:0,yaw:random()*Math.PI*2-Math.PI}
    }
    const a=place(), b=n%9===0 ? {...a,x:a.x+.5} : place()
    const lens=new SharedLens(random()*6-3)
    // Any history: a lens that was zoomed in close must still frame both
    // the first frame the pair splits apart.
    lens.frame({...a,x:0,z:0},{...a,x:1,z:0},1/60,true,aspect,55,eye,target)
    lens.frame(a,b,1/60,n%2===0,aspect,55,eye,target)
    probe.aspect=aspect
    probe.fov=lensFov(55,aspect)
    probe.near=.11
    probe.far=6500
    probe.position.copy(eye)
    probe.lookAt(target)
    probe.updateProjectionMatrix()
    probe.updateMatrixWorld()
    for(const car of [a,b]) for(const top of [0,2.4]) {
      at.set(car.x,car.y+top,car.z).project(probe)
      assert.ok(at.z>-1 && at.z<1,'in front of the lens')
      assert.ok(Math.abs(at.x)<=.92 && Math.abs(at.y)<=.92,
        `car at ${car.x.toFixed(1)},${car.z.toFixed(1)} projects to ${at.x.toFixed(2)},${at.y.toFixed(2)} (aspect ${aspect.toFixed(2)})`)
    }
    assert.ok(eye.y>target.y+3,'the lens looks down on the pair')
  }
})

test('the shared camera turns slowly with the pair and holds when they face apart',()=>{
  const eye=new T.Vector3(), target=new T.Vector3()
  const lens=new SharedLens(0)
  const north={x:-4,z:0,y:0,yaw:0}, south={x:4,z:0,y:0,yaw:Math.PI}
  for(let i=0;i<120;i++) lens.frame(north,south,1/60,true,16/9,55,eye,target)
  assert.equal(lens.azimuth,0,'opposite headings leave the lens where it was')
  const east={x:-4,z:0,y:0,yaw:Math.PI/2}
  lens.frame(east,{...east,x:4},1/60,true,16/9,55,eye,target)
  assert.ok(lens.azimuth>0 && lens.azimuth<.2,'one frame turns only a little')
  for(let i=0;i<600;i++) lens.frame(east,{...east,x:4},1/60,true,16/9,55,eye,target)
  assert.ok(Math.abs(lens.azimuth-Math.PI/2)<.01)
  // Reduced motion snaps to the goal instead of easing.
  const still=new SharedLens(0)
  still.frame(east,{...east,x:4},1/60,false,16/9,55,eye,target)
  assert.ok(Math.abs(still.azimuth-Math.PI/2)<1e-9)
})

test('no cross-seat input: each keyboard half and each pad drives only its own car',()=>{
  const cases:[string,(s:ReturnType<typeof seats>,pads:Pad[])=>void,number][]=[
    ['WASD',(s)=>s.key('KeyW'),0],
    ['arrows',(s)=>s.key('ArrowUp'),1],
  ]
  for(const [name,press,seat] of cases) {
    const s=seats()
    const round=new ArenaRound(['cx30',arenaPartner('cx30')],'town'), route=new ArenaSeatInput(2)
    run(round,route,s.read,3.05)
    const start=round.field.map(d=>({x:d.x,z:d.z}))
    press(s,[])
    // Bots play on, so read only the two human seats.
    run(round,route,s.read,1.5)
    const gone=moved(round,start)
    assert.ok(gone[seat]>3,name+' moves its own car')
    assert.ok(gone[1-seat]<.05,name+' never moves the other seat')
    s.controls.dispose()
  }
  for(const seat of [0,1]) {
    const pads=[pad(0),pad(1,'Switch Pro Controller')]
    const s=seats(...pads)
    const round=new ArenaRound(['cx30',arenaPartner('cx30')],'town'), route=new ArenaSeatInput(2)
    run(round,route,s.read,3.05)
    const start=round.field.map(d=>({x:d.x,z:d.z}))
    // A DualSense pedal is R2; a Switch Pro pad drives on its kart button.
    hold(pads[seat],seat ? 1 : 7)
    run(round,route,s.read,1.5)
    const gone=moved(round,start)
    assert.ok(gone[seat]>3,'pad '+seat+' moves its own car')
    assert.ok(gone[1-seat]<.05,'pad '+seat+' never moves the other seat')
    s.controls.dispose()
  }
})

test('two virtual pads finish a round, both scoring, each seat with its own item',()=>{
  const pads=[pad(0),pad(1,'Switch Pro Controller')]
  const s=seats(...pads)
  const round=new ArenaRound(['cx30',arenaPartner('cx30')],'town',3)
  const items=new ArenaItems(round,{humans:arenaHumans(2),pickups:true})
  const route=new ArenaSeatInput(2)
  // Each throttle held from the countdown: G3's child on the gas alone.
  hold(pads[0],7); hold(pads[1],1)
  run(round,route,s.read,95,items)
  assert.equal(round.done,true)
  for(const seat of [0,1]) assert.ok(round.field[seat].units>0,'seat '+seat+' broke crates')
  // Bots treat both seats as people: assisted, and spared after a hit.
  const cars=Reflect.get(items,'cars') as {bot:boolean,assisted:boolean}[]
  assert.deepEqual(cars.slice(0,3).map(c=>[c.bot,c.assisted]),[[false,true],[false,true],[true,false]])
  s.controls.dispose()
})

test('Túrbó holds each seat\'s own boost without borrowing the other seat\'s drive',()=>{
  const round=new ArenaRound(['cx30',arenaPartner('cx30')],'town')
  const items=new ArenaItems(round,{humans:[0,1],pickups:true})
  items.deck.states[0].turbo=items.deck.states[1].turbo=2
  const left:Drive={steer:-1,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  const right:Drive={...left,steer:1}
  const a=items.drive(0,left), b=items.drive(1,right)
  assert.deepEqual([a.steer,a.boost,b.steer,b.boost],[-1,true,1,true])
})

test('held input is ignored at the countdown, after pause and after the results',()=>{
  const idle=():Drive=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false,item:false})
  const route=new ArenaSeatInput(2)
  const held={...idle(),throttle:1,steer:.5,boost:true,handbrake:true,item:true,reset:true}
  // Countdown: nothing reaches the cars, not even the pedal.
  let [a,b]=route.route([held,idle()],false)
  assert.deepEqual([a!.throttle,a!.steer,a!.boost,a!.item,a!.reset],[0,0,false,false,false])
  // GO: the pedal and the wheel count at once (G3), the buttons held
  // through the countdown wait for a release.
  ;[a,b]=route.route([held,idle()],true)
  assert.deepEqual([a!.throttle,a!.steer,a!.boost,a!.handbrake,a!.item,a!.reset],[1,.5,false,false,false,false])
  ;[a]=route.route([{...held,boost:false}],true)
  ;[a]=route.route([held],true)
  assert.equal(a!.boost,true,'a new press after the release counts')
  assert.equal(a!.handbrake,false,'a button still held stays ignored')
  // Pause: a button pressed on the menu is held into play and ignored.
  route.hold()
  ;[a,b]=route.route([idle(),{...idle(),item:true,boost:true}],true)
  assert.deepEqual([b!.item,b!.boost],[false,false])
  ;[a,b]=route.route([idle(),idle()],true)
  ;[a,b]=route.route([idle(),{...idle(),boost:true}],true)
  assert.equal(b!.boost,true)
  // Results: the round is over, so the router hands the cars nothing.
  ;[a,b]=route.route([held,held],false)
  assert.ok([a,b].every(d=>d!.throttle===0 && !d!.item && !d!.boost))
})

test('Karmageddon asks for the player count, and two players share one screen by default',()=>{
  assert.equal(choosesPlayers('arena'),false,'the arena is reached from More modes, not the home list')
  for(const [lang,shared,split] of [['is','Sami skjár','Skiptur skjár'],['en','One screen','Split screen']] as const) {
    setLanguage(lang)
    const html=playerCount('arena')
    assert.deepEqual(Array.from(html.matchAll(/data-act="([^"]+)"/g),m=>m[1]),['players-1','players-2'])
    const two=html.split('data-act="players-2"')[1]
    assert.ok(two.includes(shared),two)
    assert.ok(!two.includes(split))
  }
  setLanguage('is')
})

test('each person\'s seat marker keeps a readable size and stays in the shared frame at every gap (projection test)',()=>{
  const probe=new T.PerspectiveCamera(), at=new T.Vector3()
  const eye=new T.Vector3(), target=new T.Vector3()
  const width=1280, height=720, aspect=width/height
  // Fixed on screen (a sprite without size attenuation): its height in
  // pixels is its scale times the projection's y focal length, whatever the gap.
  probe.aspect=aspect
  probe.fov=lensFov(55,aspect)
  probe.updateProjectionMatrix()
  const pixels=seatMarkScale(55,aspect)*probe.projectionMatrix.elements[5]/2*height
  assert.ok(Math.abs(pixels-seatMark.height*height)<.01,'the sprite scale gives the marker its share of the view')
  assert.ok(pixels*seatMark.digit>=28,`seat number ${(pixels*seatMark.digit).toFixed(1)} px tall at 720 p`)
  let seed=11
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647
  const edge=townPlan.apothem-1
  for(const gap of [0,1.5,5,12,20,35,50,65,78]) for(let n=0;n<60;n++) {
    const heading=random()*Math.PI*2
    const mid={x:(random()*2-1)*(edge-gap/2)*.2,z:(random()*2-1)*(edge-gap/2)*.2}
    const dx=Math.sin(heading)*gap/2, dz=Math.cos(heading)*gap/2
    const yaw=()=>random()*Math.PI*2-Math.PI
    // A car behind the other on the same heading, or anywhere around it.
    const a={x:mid.x-dx,z:mid.z-dz,y:0,yaw:n%2 ? heading : yaw()}
    const b={x:mid.x+dx,z:mid.z+dz,y:n%5===0 ? 3 : 0,yaw:n%2 ? heading : yaw()}
    const lens=new SharedLens(random()*6-3)
    lens.frame({...a,x:0,z:0},{...a,x:1,z:0},1/60,true,aspect,55,eye,target)
    lens.frame(a,b,1/60,n%3===0,aspect,55,eye,target)
    probe.position.copy(eye)
    probe.lookAt(target)
    probe.updateMatrixWorld()
    for(const car of [a,b]) {
      at.set(car.x,car.y+seatMarkBase,car.z).project(probe)
      assert.ok(at.z>-1 && at.z<1,'the marker sits in front of the lens')
      const top=at.y+2*seatMark.height
      assert.ok(top<=.92 && Math.abs(at.x)<=.92,
        `marker over a car at gap ${gap} m reaches ${at.x.toFixed(2)},${top.toFixed(2)}`)
    }
  }
})

test('a pair round\'s result puts the better-placed seat first with the trophy',()=>{
  assert.deepEqual(seatRanking([{seat:0,place:4},{seat:1,place:2}]),[{seat:1,place:2,trophy:true},{seat:0,place:4,trophy:false}])
  assert.deepEqual(seatRanking([{seat:0,place:1},{seat:1,place:3}]),[{seat:0,place:1,trophy:true},{seat:1,place:3,trophy:false}])
  // A tie in place keeps seat order and marks both.
  assert.deepEqual(seatRanking([{seat:0,place:2},{seat:1,place:2}]).map(r=>[r.seat,r.trophy]),[[0,true],[1,true]])
})

test('the arena\'s Players step draws seat two in its round colour, lime, never the tape yellow',()=>{
  setLanguage('is')
  const arena=playerCount('arena')
  assert.ok(arena.includes(seatColours[1]),'seat two\'s pad and car are lime')
  assert.ok(!arena.includes('#ffca47'),'no yellow second pad in the arena')
  assert.ok(playerCount('cup').includes('#ffca47'),'the circuits keep their own second colour')
})

// Test 20 (t3/split-layout, design section 5.8): Karmageddon's dynamic view.
// One lens frames both cars until its range would pass the cap; beyond that
// each car gets a lens of its own, centred so the two meet at the split.
test('20: the two centres are one point up to the reach and mirror each other about the midpoint beyond it',()=>{
  const a={x:3,z:-4}, b={x:27,z:14}
  const mid={x:15,z:5}
  for(const reach of [30,40,Infinity]) {
    const [p,q]=pairCentres(a,b,reach)
    assert.ok(Math.abs(p.x-mid.x)<1e-9 && Math.abs(q.z-mid.z)<1e-9 && p.x===q.x && p.z===q.z)
  }
  for(const reach of [0,10,29.9]) {
    const [p,q]=pairCentres(a,b,reach)
    assert.ok(Math.abs((p.x+q.x)/2-mid.x)<1e-9 && Math.abs((p.z+q.z)/2-mid.z)<1e-9)
    // centre_A = a + u·reach/2: each car keeps the place it had at the split.
    assert.ok(Math.abs(Math.hypot(p.x-a.x,p.z-a.z)-reach/2)<1e-9)
    assert.ok(Math.abs(Math.hypot(q.x-b.x,q.z-b.z)-reach/2)<1e-9)
    assert.ok(Math.hypot(p.x-a.x,p.z-a.z)<Math.hypot(q.x-a.x,q.z-a.z))
  }
})

test('20: a capped shared lens never pulls back past the cap and reports where one lens stops fitting',()=>{
  const eye=new Vector3(), target=new Vector3()
  const seat=(x:number,z:number)=>({x,y:0,z,yaw:0})
  const lens=new SharedLens(0)
  lens.cap=40
  let reach=Infinity
  for(const gap of [4,20,40,80,160,320]) {
    for(let i=0;i<120;i++)lens.frame(seat(-gap/2,0),seat(gap/2,0),1/60,true,16/9,55,eye,target)
    assert.ok(lens.range<=40+1e-9,gap+' '+lens.range)
    assert.ok(lens.reach<Infinity)
    if(reach<Infinity)assert.ok(Math.abs(lens.reach-reach)<.5,'the reach depends on the pair direction, not its length')
    reach=lens.reach
    if(gap>reach+1)assert.ok(Math.abs(lens.range-40)<.01,'apart, the lens sits at the cap')
    else assert.ok(lens.range<40,'together, one lens frames both inside the cap')
  }
  assert.ok(reach>10 && reach<160)
  // Uncapped (One screen) it still frames both from as far as it needs.
  const free=new SharedLens(0)
  free.frame(seat(-160,0),seat(160,0),0,false,16/9,55,eye,target)
  assert.ok(free.range>40 && free.reach===Infinity)
})

test('20: apart, each car stays in its own picture on its own side of the divider (projection test)',()=>{
  const probe=new T.PerspectiveCamera(), at=new T.Vector3()
  const eye=new Vector3(), target=new Vector3()
  const aspect=16/9, width=1600, height=900
  for(const heading of [0,.7,1.9,-2.6]) for(const gap of [60,90,140,240]) for(const azimuth of [0,1,-2]) {
    const ux=Math.cos(heading), uz=Math.sin(heading)
    const a={x:-ux*gap/2+5,y:0,z:-uz*gap/2-3,yaw:azimuth}, b={x:ux*gap/2+5,y:0,z:uz*gap/2-3,yaw:azimuth}
    const lens=new SharedLens(azimuth)
    lens.cap=40
    lens.frame(a,b,0,false,aspect,55,eye,target)
    const cut=pairSplit(a,b,lens.azimuth,lens.reach)
    assert.equal(cut.w,1)
    const n=[Math.cos(cut.angle*Math.PI/180),Math.sin(cut.angle*Math.PI/180)]
    const mx=(a.x+b.x)/2, mz=(a.z+b.z)/2
    for(const [car,centre,side] of [[a,cut.centres[0],-1],[b,cut.centres[1],1]] as const) {
      probe.aspect=aspect
      probe.fov=lensFov(55,aspect)
      probe.position.set(eye.x+centre.x-mx,eye.y,eye.z+centre.z-mz)
      probe.lookAt(target.x+centre.x-mx,target.y,target.z+centre.z-mz)
      probe.updateProjectionMatrix()
      probe.updateMatrixWorld()
      at.set(car.x,car.y,car.z).project(probe)
      assert.ok(Math.abs(at.x)<=.92 && Math.abs(at.y)<=.92,'car in its own lens at gap '+gap)
      const along=n[0]*at.x*width/2+n[1]*at.y*height/2
      assert.ok(side*along>0,'seat '+(side<0 ? 1 : 2)+' on its own side at heading '+heading+' gap '+gap)
    }
  }
})

test('20: the divider stands across the pair on screen and opens over a few metres past the reach',()=>{
  const at=(x:number,z:number)=>({x,z})
  // Looking north (−z): east is screen right, north is screen up.
  assert.ok(Math.abs(pairSplit(at(0,0),at(10,0),0,5).angle)<1e-9)
  assert.ok(Math.abs(pairSplit(at(0,0),at(0,-10),0,5).angle-90)<1e-9)
  assert.ok(Math.abs(Math.abs(pairSplit(at(0,0),at(-10,0),0,5).angle)-180)<1e-9)
  // Looking east, a pair across the screen lies north to south.
  assert.ok(Math.abs(pairSplit(at(0,-10),at(0,10),Math.PI/2,5).angle)<1e-9)
  assert.equal(pairSplit(at(0,0),at(30,0),0,40).w,0)
  assert.equal(pairSplit(at(0,0),at(40,0),0,40).w,0)
  const half=pairSplit(at(0,0),at(44,0),0,40).w
  assert.ok(half>0 && half<1)
  assert.equal(pairSplit(at(0,0),at(80,0),0,40).w,1)
  assert.equal(pairSplit(at(0,0),at(500,0),0,Infinity).w,0)
})
