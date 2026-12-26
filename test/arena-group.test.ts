import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ArenaRound, arenaRadius, wrapHeading } from '../src/arena-sim'
import { ArenaGroup, deckLamps, GroupLens, SeatSpot, TownWays, air, along, carBody, castleRow, endRow, exchange, rolled, settled, townDeck, toyBody, toyWidth, ways, width,
  type Body, type Rolling } from '../src/arena-group'
import { lensFov, seatColours, seatMark, seatMarkScale, sofaSlots } from '../src/arena-seats'
import { deltaE, tapeYellow } from '../src/arena-signal'
import { Inputs } from '../src/input'
import { SeatsMany } from '../src/seats-many'
import type { FieldContext } from '../src/field'
import type { VehicleModel } from '../src/types'

const probe=new T.PerspectiveCamera(), at=new T.Vector3(), eye=new T.Vector3(), target=new T.Vector3()
function look(aspect:number) {
  probe.fov=lensFov(55,aspect)
  probe.aspect=aspect
  probe.near=.1;probe.far=2000
  probe.position.copy(eye)
  probe.lookAt(target)
  probe.updateProjectionMatrix()
  probe.updateMatrixWorld()
  probe.matrixWorldInverse.copy(probe.matrixWorld).invert()
}
/** The farthest any of a car's corners or its numeral's corners lies from the middle, 1 being the edge. */
function spread(x:number,z:number,yaw:number,top:number,aspect:number,body=true) {
  let most=0
  const fx=Math.sin(yaw), fz=-Math.cos(yaw)
  if(body) for(const u of [-2.2,2.2]) for(const v of [-.95,.95]) for(const y of [0,1.2]) {
    at.set(x+fx*u-fz*v,y,z+fz*u+fx*v).project(probe)
    most=Math.max(most,Math.abs(at.x),Math.abs(at.y))
  }
  at.set(x,top,z).project(probe)
  const high=2*seatMark.height, half=seatMark.height*seatMark.aspect/aspect
  most=Math.max(most,Math.abs(at.y),Math.abs(at.y+high),Math.abs(at.x-half),Math.abs(at.x+half))
  return most
}
let seed=77
const random=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296

test('ten thousand frames with four cars anywhere: every car and numeral inside 86 % of the picture, and the lens never turns',()=>{
  for(const aspect of [1.54,16/9,4/3,21/9]) {
    const lens=new GroupLens(), ahead=new T.Vector3(), first=new T.Vector3()
    let worst=0, farthest=0
    const cars=Array.from({length:4},()=>({x:0,z:0,yaw:0}))
    for(let frame=0;frame<10000;frame++) {
      const close=frame%3===0 ? 6 : arenaRadius, cx=close<10?(random()-.5)*80:0, cz=close<10?(random()-.5)*80:0
      for(const c of cars) {
        const a=random()*2*Math.PI, r=Math.sqrt(random())*close
        c.x=cx+Math.sin(a)*r;c.z=cz+Math.cos(a)*r;c.yaw=random()*2*Math.PI
      }
      lens.clear()
      for(const c of cars) lens.keep(c.x,0,c.z,2.9)
      lens.frame(1/60,aspect,eye,target)
      ahead.subVectors(target,eye).normalize()
      if(!frame) first.copy(ahead)
      assert.ok(ahead.angleTo(first)<1e-6,'one direction')
      farthest=Math.max(farthest,lens.back)
      look(aspect)
      for(const c of cars) worst=Math.max(worst,spread(c.x,c.z,c.yaw,2.9,aspect))
    }
    assert.ok(worst<=.8601,'aspect '+aspect.toFixed(2)+': '+worst)
    assert.ok(farthest<=lens.farthest+1e-6,'never past the whole ring: '+farthest+' of '+lens.farthest)
    assert.ok(Math.abs(Math.asin(-ahead.y)*180/Math.PI-40)<1e-4,'40 degrees down')
  }
})

test('it comes in to about twelve metres on cars that stand together, and shows the whole ring at the sofa',()=>{
  const lens=new GroupLens(), aspect=16/9
  lens.sit(aspect,eye,target)
  look(aspect)
  for(let i=0;i<72;i++) {
    at.set(Math.sin(i*Math.PI/36)*arenaRadius,0,Math.cos(i*Math.PI/36)*arenaRadius).project(probe)
    assert.ok(Math.abs(at.x)<=.96 && at.y<=.96 && at.y>=-.67,'the ring stands clear of the key: '+at.y)
  }
  for(let i=0;i<900;i++) {lens.clear();lens.keep(20,0,5,2.9);lens.frame(1/60,aspect,eye,target)}
  assert.ok(lens.range>=11 && lens.range<16,'one car: '+lens.range)
})

test('a whole played round, with cars going out and coming back: nobody leaves the picture and nothing jumps',()=>{
  const aspect=1.54
  let worst=0, step=0, outs=0, count=0
  for(let game=0;game<6;game++) {
    const round=new ArenaRound([(['cx30','lancer','volvo','rover','massey','corolla'] as const)[game]])
    settled(round)
    const lens=new GroupLens(), spots=sofaSlots.map(()=>new SeatSpot()), was=new T.Vector3()
    const controls=round.field.map(()=>undefined as Parameters<ArenaRound['advance']>[1][number])
    for(let frame=0;!round.done;frame++) {
      // Seats drive with the game's own hands, one with nothing but the gas.
      controls[0]={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
      round.advance(1/60,controls)
      lens.clear()
      sofaSlots.forEach((slot,i)=>{
        const d=round.field[slot]
        spots[i].step(d,round,1/60)
        spots[i].show(lens,d,round,0,2.9)
        if(d.outUntil) outs++
      })
      lens.frame(1/60,aspect,eye,target)
      if(frame>1) step=Math.max(step,eye.distanceTo(was)/Math.max(20,lens.range))
      was.copy(eye)
      look(aspect)
      // A car that is out is not in the picture; it is in it from the frame it is back.
      for(const slot of sofaSlots) {
        const d=round.field[slot]
        count++
        if(!d.outUntil) worst=Math.max(worst,spread(d.x,d.z,d.yaw,2.9,aspect))
      }
    }
  }
  console.log('rounds: worst '+worst.toFixed(3)+', step '+step.toFixed(3)+' of the range, out frames '+outs+' of '+count)
  assert.ok(outs>0)
  assert.ok(worst<=.8601,'inside the picture: '+worst)
  assert.ok(step<.05,'no jump: '+step)
})

test('the ways are the ways of a car: they start and end where they should',()=>{
  const end={x:0,z:0,yaw:0,steer:0}
  for(let i=0;i<400;i++) {
    const x=random()*120-60, z=random()*120-60, yaw=random()*6.28-3.14, tx=random()*20-10, tz=random()*10-5
    const all=ways(x,z,yaw,tx,tz,Math.PI,8)
    assert.ok(all.length>=2)
    for(const way of all) {
      along(way,0,end)
      assert.ok(Math.hypot(end.x-x,end.z-z)<1e-6 && Math.abs(wrapHeading(end.yaw-yaw))<1e-6)
      along(way,way.length,end)
      assert.ok(Math.hypot(end.x-tx,end.z-tz)<1e-4,'arrives: '+Math.hypot(end.x-tx,end.z-tz))
      assert.ok(Math.abs(wrapHeading(end.yaw-Math.PI))<1e-4)
    }
  }
})

/** The first moment at which two bodies are nearer than `want`. Two that began nearer may leave each other, but come no closer. */
function met(rolling:readonly Rolling[],body:Body,want:number,seconds:number) {
  const now=rolling.map(()=>({x:0,z:0,yaw:0,steer:0})), least:number[][]=rolling.map(()=>[])
  for(let s=0;s<=seconds;s+=1/60) {
    rolling.forEach((r,i)=>rolled(r,s,now[i]))
    for(let i=0;i<now.length;i++) for(let k=i+1;k<now.length;k++) {
      const gap=air(now[i],now[k],body)
      if(!s || gap>=want) least[i][k]=Math.min(want,gap)
      else if(gap<least[i][k]-.08) return {s,gap,slots:[rolling[i].slot,rolling[k].slot]}
    }
  }
  return undefined
}

test('the end: three or four cars in a row that faces the lens, the best in the middle, and no two bodies nearer than a car is wide',()=>{
  const one={x:0,z:0,yaw:0,steer:0}, spent:number[]=[], close:string[]=[]
  for(let i=0;i<300;i++) {
    const field=Array.from({length:6},(_,slot)=>({slot,x:0,z:0,yaw:random()*6.28-3.14,speed:random()*24}))
    // A quarter of the ends find everybody in one heap.
    const heap=i%4===0 ? 16 : 70
    for(const p of field) do {
      const a=random()*6.28, r=Math.sqrt(random())*heap
      p.x=Math.sin(a)*r;p.z=Math.cos(a)*r;p.yaw=random()*6.28-3.14
    } while(field.some(o=>o.slot<p.slot && air(o,p,carBody)<.1))
    const best=[2,0,5,1].slice(0,i%2 ? 4 : 3), began=performance.now()
    const rolling=endRow(field,best)
    spent.push(performance.now()-began)
    assert.equal(rolling.length,6)
    const places=best.map(slot=>{
      rolled(rolling.find(r=>r.slot===slot)!,99,one)
      assert.ok(Math.abs(wrapHeading(one.yaw-Math.PI))<1e-3,'faces the lens')
      return {slot,x:one.x,z:one.z}
    }).sort((a,b)=>a.x-b.x)
    const middle=places.findIndex(p=>p.slot===2)
    assert.ok(best.length===3 ? middle===1 : middle===1||middle===2)
    for(let n=1;n<places.length;n++) assert.ok(places[n].x-places[n-1].x>4)
    const hit=met(rolling,carBody,width,5.5)
    if(hit) close.push(i+(heap<20 ? ' (heap)' : '')+': '+hit.gap.toFixed(2)+' m at '+hit.s.toFixed(2)+' s')
  }
  spent.sort((a,b)=>a-b)
  console.log('the end: two bodies nearer than '+width+' m in '+close.length+' of 300 '+close.slice(0,12).join(', ')+'; found in '+
    [.5,.95,.99].map(q=>spent[Math.floor(300*q)].toFixed(1)).join(' / ')+' ms (half, 95 %, 99 %)')
  assert.equal(close.length,0)
})

test('the end in the crate town: a row before the castle, through no wall, in at most five seconds',()=>{
  const round=new ArenaRound(['cx30'],'town'), town=round.town!, about=new TownWays(town), one={x:0,z:0,yaw:0,steer:0}
  const spent:number[]=[]
  const close:string[]=[]
  let walls=0, tight=0, least=toyWidth, roads=0, longest=0
  for(let i=0;i<250;i++) {
    const field=Array.from({length:6},(_,slot)=>({slot,x:0,z:0,yaw:random()*6.28-3.14,speed:random()*15}))
    for(const p of field) do {
      p.x=random()*76-38;p.z=random()*76-38
    } while(!town.world.open(p.x,p.z,1.3) || field.some(o=>o.slot<p.slot && air(o,p,toyBody)<.1))
    const best=[2,0,5,1].slice(0,i%2 ? 4 : 3), began=performance.now(), found=castleRow(about,field,best)
    spent.push(performance.now()-began)
    for(const r of found) {
      longest=Math.max(longest,r.time+r.wait)
      if(!best.includes(r.slot)) continue
      roads++
      let through=false
      for(let s=0;s<=r.time+r.wait;s+=1/60) {rolled(r,s,one);if(!town.world.free(one.x,one.z,.7)) through=true}
      if(through) walls++
      rolled(r,99,one)
      assert.ok(Math.abs(wrapHeading(one.yaw-Math.PI))<1e-3 && one.z>19 && one.z<23,'stands before the castle')
    }
    const hit=met(found,toyBody,toyWidth,5.4)
    if(hit) {tight++;least=Math.min(least,hit.gap);if(close.length<12) close.push(i+': '+hit.gap.toFixed(2)+' m at '+hit.s.toFixed(1)+' s, '+hit.slots.map(slot=>{const r=found.find(r=>r.slot===slot)!;return slot+' '+[r.length,r.speed,r.time,r.wait,r.back].map(v=>v.toFixed(1)).join('/')}).join(' and '))}
  }
  spent.sort((a,b)=>a-b)
  console.log('the town: '+walls+' of '+roads+' ways touch a wall, two bodies nearer than '+toyWidth+' m in '+tight+' of 250 '+close.join(', ')+', '+
    longest.toFixed(1)+' s at most; found in '+
    [.5,.95,.99].map(q=>spent[Math.floor(spent.length*q)].toFixed(1)).join(' / ')+' ms (half, 95 %, 99 % of them)')
  assert.ok(walls<=roads*.02,walls+' of '+roads)
  // Between crates there is not always a way out: one end in a hundred may be tighter by a hand.
  assert.ok(tight<=2 && least>.9,tight+' tight, '+least)
})

test('the lens of the town holds cars at the tyres, on the castle and up in the loop',()=>{
  const town=new ArenaRound(['cx30'],'town').town!, deck=townDeck(town), aspect=1.54, lens=new GroupLens(0,deck)
  let worst=0
  for(let frame=0;frame<4000;frame++) {
    lens.clear()
    const cars=Array.from({length:4},(_,i)=>{
      const p=!i && frame%2 ? deck.high[frame%3] : {x:0,y:0,z:0}
      if(p.y) return p
      do {p.x=random()*84-42;p.z=random()*84-42} while(!town.world.free(p.x,p.z,1))
      return {...p,y:town.world.ground(p.x,p.z).height}
    })
    for(const c of cars) lens.keep(c.x,c.y,c.z,2.95)
    lens.frame(1/60,aspect,eye,target)
    look(aspect)
    for(const c of cars) for(const y of [c.y,c.y+2.95]) {
      at.set(c.x,y,c.z).project(probe)
      worst=Math.max(worst,Math.abs(at.x),Math.abs(at.y+(y>c.y ? 2*seatMark.height : 0)))
    }
  }
  assert.ok(worst<=.8601,'worst '+worst)
})

test('two drivers change cars and places, and keep their number and their power',()=>{
  const {field}=new ArenaRound(['cx30','lancer']), [a,,,b]=field, was=[a.car,b.car,a.x,b.x,a.trick,b.trick]
  exchange(a,b)
  assert.deepEqual([b.car,a.car,b.x,a.x,a.trick,b.trick],was)
  assert.deepEqual([a.slot,b.slot],[0,3])
})

/** An element that takes everything and shows nothing. */
function element():HTMLElement {
  const known=new Map<string,unknown>([['style',{setProperty() {}}],['dataset',{}],['hidden',false]])
  return new Proxy({},{
    get:(_,key)=>known.has(String(key)) ? known.get(String(key)) :
      key==='classList' ? {toggle() {},add() {},remove() {}} :
      key==='querySelector' ? ()=>element() :
      key==='querySelectorAll' ? ()=>Array.from({length:4},element) :
      key==='lastElementChild' ? element() : ()=>undefined,
    set:(_,key,value)=>{known.set(String(key),value);return true},
  }) as unknown as HTMLElement
}
function way(layout:'ring'|'town',pads=0) {
  const hands=Array.from({length:pads},(_,index)=>({index,id:'Pad '+index,connected:true,mapping:'standard',axes:[0,0,0,0],timestamp:0,
    buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))}))
  const pad=(i:number,gas:number)=>{Object.assign(hands[i].buttons[7],{value:gas,pressed:gas>.5})}
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>hands},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host), sofa=new SeatsMany(input), game=new ArenaRound(['cx30','lancer'],layout)
  const cars=game.field.map(d=>({car:{root:new T.Group()},name:d.car.id,height:2.3,lift:0,seat:-1}))
  ;(globalThis as {document?:unknown}).document??={createElement:element}
  const notes:number[]=[], root=new T.Group()
  const ctx={hud:element(),chime:(hz:number)=>notes.push(hz)} as unknown as FieldContext
  const group=new ArenaGroup(ctx,game,root,cars,sofa,{marker:seat=>{const tag=new T.Sprite();tag.name='seat '+seat;tag.center.set(.5,0);return tag},
    ring:()=>new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial()),points:String})
  const key=(code:string,down=true)=>host.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const step=(dt=1/60)=>{
    input.poll();input.actions(true);sofa.read()
    const begun=group.before(dt)
    if(!group.waiting && !game.done) game.advance(dt,group.drives(game.time>=0))
    group.dim()
    if(group.wide) group.frame(dt,16/9,eye,target)
    return begun
  }
  return {game,cars,group,key,step,sofa,notes,root,pad}
}

test('left and right go from car to car, and the gas takes the one that is looked at',()=>{
  for(const layout of ['ring','town'] as const) {
    const {game,cars,group,key,step,root}=way(layout), first=game.field.map(d=>d.car), at=game.field.map(d=>({x:d.x,z:d.z}))
    const rings=()=>root.children.filter(o=>o instanceof T.Mesh && o.visible)
    step()
    assert.equal(rings().length,0)
    assert.ok(at.every((p,i)=>!i || p.z<=at[0].z+.01),'the first car is the nearest to the lens')
    key('KeyD');step()
    assert.equal(rings().length,1,'a ring under the car that is looked at')
    assert.ok(Math.abs(rings()[0].position.x-at[1].x)<.1 || layout==='town')
    const looked=rings()[0].position.x
    key('KeyW');step()
    assert.equal(game.field[0].slot,0)
    assert.ok(Math.abs(game.field[0].x-looked)<.2,'the first seat drives the car it looked at')
    assert.notEqual(game.field[0].car,first[0])
    assert.equal(cars[0].name,game.field[0].car.id,'and it is the same car that is drawn')
    assert.deepEqual(game.field.map(d=>d.slot),[0,1,2,3,4,5])
    key('ArrowUp');step()
    assert.equal(game.field[1].car,first[0],'the next takes the nearest dark one')
    for(let i=0;i<80;i++) step()
    assert.ok(Math.hypot(game.field[1].x-at[0].x,game.field[1].z-at[0].z)>2.8,'three metres onto its mark')
    let begun=false
    for(let i=0;i<20;i++) begun=step()||begun
    assert.ok(begun,'a second and a half together')
    assert.equal(group.kind,'two')
    assert.equal(cars[0].seat,0)
    assert.equal(cars[1].seat,1)
    // The count waits until the round's own lens stands.
    assert.ok(group.waiting)
    for(let i=0;i<60;i++) step()
    assert.ok(group.waiting && game.time===-3)
    for(let i=0;i<60;i++) step()
    assert.ok(!group.waiting && game.time>-3)
  }
})

test('the lamps on the deck are those of the car that was chosen, while the others are still dark',()=>{
  const {cars,group,key,step}=way('ring'), models=cars.map(c=>({root:c.car.root}) as unknown as VehicleModel)
  cars.forEach((c,i)=>Object.assign(c,{model:models[i]}))
  const own=[...models], lamps:{car:VehicleModel,lit:number}[]=[]
  step()
  deckLamps(lamps,cars as {model?:VehicleModel}[],group)
  assert.ok(lamps.length===6 && lamps.every(l=>l.lit===0))
  key('KeyD');step();key('KeyW')
  for(let i=0;i<30;i++) step()
  deckLamps(lamps,cars as {model?:VehicleModel}[],group)
  const lit=lamps.filter(l=>l.lit>0)
  assert.equal(lit.length,1)
  assert.ok(lit[0].car!==own[0] && lit[0].car===(cars[0] as {model?:VehicleModel}).model,'the light goes with the car')
  assert.equal(new Set(lamps.map(l=>l.car)).size,6)
})

test('the menu said two: nobody begins alone, however long he holds the gas',()=>{
  const {group,key,step,game}=way('ring')
  key('KeyW')
  for(let i=0;i<60*60;i++) assert.equal(step(),false)
  assert.ok(group.waiting && game.time===-3)
  key('ArrowUp')
  let frames=0
  while(!step() && frames++<600);
  assert.ok(frames>=88 && frames<100,'a second and a half after the second: '+frames)
  assert.equal(group.kind,'two')
})

test('any two of four seats, and the end stands everybody in a row and then lets the board come',()=>{
  for(const layout of ['ring','town'] as const) {
    const {game,group,key,step,notes,sofa}=way(layout)
    key('KeyW');step()
    key('ArrowUp');step()
    // The first gets up and sits down again: the seats are the same two.
    key('KeyR');step();key('KeyR',false);key('KeyW',false);step()
    assert.equal(sofa.count,1)
    for(let i=0;i<500;i++) step()
    assert.ok(group.waiting,'one is not enough')
    key('KeyW')
    for(let i=0;i<120;i++) step()
    assert.equal(group.kind,'two')
    assert.equal(notes.length,0)
  }
  for(const layout of ['ring','town'] as const) {
    const {game,group,key,step,notes,pad}=way(layout,2)
    for(const code of ['KeyW','ArrowUp']) {key(code);step()}
    pad(0,1);step()
    // The first seat empties: three hands, then two, and still the shared picture.
    key('KeyR');step();key('KeyR',false);key('KeyW',false);step()
    for(let i=0;i<120;i++) step()
    assert.equal(group.kind,'many','two that are not the first two share the picture')
    assert.deepEqual(group.slots,[1,5])
    let frames=0
    while(!game.done && frames++<9000) step()
    const score=game.field.map(d=>d.score)
    while(!group.over && frames++<9000) step()
    if(layout==='ring') assert.equal(notes.length,2,'two soft notes')
    assert.deepEqual(game.field.map(d=>d.score),score,'nothing scores on the way')
    const [d,o]=[game.field[1],game.field[5]]
    for(const c of [d,o]) {
      assert.ok(Math.abs(wrapHeading(c.yaw-Math.PI))<.01 && Math.abs(c.x)<4,'in the row, facing the lens')
      assert.ok(Math.abs(c.y)<.05 && Math.hypot(c.vx,c.vz)<.05)
    }
    assert.ok(Math.abs(d.x-o.x)>3)
  }
})

/** Whether a numeral covers any of a car's roof, bonnet, boot or sides; both as the picture shows them. */
function covers(tag:T.Sprite,car:{x:number,z:number,yaw:number},aspect:number) {
  at.copy(tag.position).project(probe)
  const tan=Math.tan(probe.fov*Math.PI/360), high=tag.scale.y/tan, half=tag.scale.x/tan/aspect/2, x=at.x, y=at.y, fx=Math.sin(car.yaw), fz=-Math.cos(car.yaw)
  let inside=0
  for(let u=-2.2;u<=2.21;u+=.2) for(let v=-.95;v<=.951;v+=.19) for(const h of [0,Math.abs(u)<1.1 ? 1.45 : .85]) {
    at.set(car.x+fx*u-fz*v,h,car.z+fz*u+fx*v).project(probe)
    // The pointed foot of a numeral and a sliver of its edge do not count.
    if(Math.abs(at.x-x)<half*.96 && at.y>y+high*.24 && at.y<y+high) inside++
  }
  return inside
}

test('cars bumper to bumper: every numeral is whole, inside the picture and on nobody\'s car',()=>{
  const {game,group,key,step,pad,root}=way('ring',2), aspect=16/9, tags=()=>root.children.filter((o):o is T.Sprite=>o instanceof T.Sprite && /^seat/.test(o.name))
  for(const code of ['KeyW','ArrowUp']) {key(code);step()}
  for(const i of [0,1]) {pad(i,1);step()}
  for(let i=0;i<120;i++) step()
  assert.equal(group.kind,'many')
  const seats=sofaSlots.map(slot=>game.field[slot]), found:string[]=[]
  let edge=0, highest=0
  for(let n=0;n<400;n++) {
    // Two to four in one heap, the others anywhere.
    const heap=2+n%3, cx=(random()-.5)*110, cz=(random()-.5)*110
    seats.forEach((d,i)=>{
      do {
        const a=random()*6.28, r=i<heap ? 1.5+random()*(1.6+heap) : random()*60
        d.x=(i<heap ? cx : 0)+Math.sin(a)*r;d.z=(i<heap ? cz : 0)+Math.cos(a)*r;d.yaw=random()*6.28
      } while(Math.hypot(d.x,d.z)>72 || seats.some((o,k)=>k<i && air(o,d,carBody)<.05))
      d.outUntil=0
    })
    for(let i=0;i<240;i++) group.frame(1/60,aspect,eye,target)
    look(aspect)
    const list=tags(), box=list.map(t=>{at.copy(t.position).project(probe);const tan=Math.tan(probe.fov*Math.PI/360)
      return {x:at.x*aspect,y:at.y,w:t.scale.x/tan,h:t.scale.y/tan}})
    assert.equal(list.length,4)
    for(let i=0;i<4;i++) {
      edge=Math.max(edge,(Math.abs(box[i].x)+box[i].w/2)/aspect,box[i].y+box[i].h,-box[i].y)
      highest=Math.max(highest,box[i].y)
      for(let k=0;k<4;k++) {
        if(k>i && Math.abs(box[i].x-box[k].x)<(box[i].w+box[k].w)/2-.002 && Math.abs(box[i].y-box[k].y)<Math.min(box[i].h,box[k].h)-.002)
          found.push(n+': '+(i+1)+' covers '+(k+1)+JSON.stringify([box[i],box[k],seats.map(d=>[d.x,d.z,d.yaw].map(v=>+v.toFixed(1)))]))
        const on=covers(list[i],seats[k],aspect)
        if(on && k!==i) found.push(n+': '+(i+1)+' on car '+(k+1)+' ('+on+') '+JSON.stringify([box[i],seats.map(d=>[d.x,d.z,d.yaw].map(v=>+v.toFixed(1)))]))
      }
    }
  }
  console.log('numerals in 400 heaps: '+found.length+' faults '+found.slice(0,14).join(', ')+'; edge '+edge.toFixed(3))
  assert.ok(edge<=.8601,'inside: '+edge)
  assert.equal(found.length,0)
})

test('cars that cross each other at speed: a numeral lies on another for a blink at most, and none of them jumps',()=>{
  const {game,group,key,step,pad,root}=way('ring',2), aspect=16/9, tags=()=>root.children.filter((o):o is T.Sprite=>o instanceof T.Sprite && /^seat/.test(o.name))
  for(const code of ['KeyW','ArrowUp']) {key(code);step()}
  for(const i of [0,1]) {pad(i,1);step()}
  for(let i=0;i<120;i++) step()
  const seats=sofaSlots.map(slot=>game.field[slot]), since=new Map<string,number>(), was=seats.map(()=>({x:NaN,y:NaN}))
  let lying=0, longest=0, jump=0, frames=0
  for(let n=0;n<60*90;n++) {
    // Four loops through one another, twelve to twenty metres a second.
    const s=n/60
    seats.forEach((d,i)=>{
      const a=s*(.83+.21*i)+i*1.7, b=s*(1.31-.17*i)+i, x=Math.sin(a)*15, z=Math.sin(b)*12
      d.vx=(x-d.x)*60;d.vz=(z-d.z)*60;d.x=x;d.z=z
      if(d.vx||d.vz) d.yaw=Math.atan2(d.vx,-d.vz)
      if(!n) d.vx=d.vz=0
      d.outUntil=0
    })
    group.frame(1/60,aspect,eye,target)
    if(n<60) continue
    frames++
    look(aspect)
    const tan=Math.tan(probe.fov*Math.PI/360), box=tags().map(t=>{at.copy(t.position).project(probe);return {x:at.x*aspect,y:at.y,w:t.scale.x/tan,h:t.scale.y/tan}})
    let any=false
    for(let i=0;i<4;i++) {
      // Against its own car: what the car and the lens do is no jump of the numeral.
      at.set(seats[i].x,0,seats[i].z).project(probe)
      const x=box[i].x-at.x*aspect, y=box[i].y-at.y
      if(n>60) jump=Math.max(jump,Math.hypot(x-was[i].x,y-was[i].y))
      was[i]={x,y}
      for(let k=i+1;k<4;k++) {
        const deep=Math.min((box[i].w+box[k].w)/2-Math.abs(box[i].x-box[k].x),Math.min(box[i].h,box[k].h)-Math.abs(box[i].y-box[k].y)), name=i+' '+k
        since.set(name,deep>.012 ? (since.get(name)??0)+1 : 0)
        if(deep>.012) any=true
        longest=Math.max(longest,since.get(name)!)
      }
    }
    if(any) lying++
  }
  console.log('numerals on the move: one lies on another in '+(100*lying/frames).toFixed(1)+' % of the frames, '+longest+' frames at the longest; '+jump.toFixed(3)+' in one frame at the most')
  assert.ok(longest<=4,longest+' frames')
  assert.ok(jump<.06,'jump '+jump)
})

test('four colours that are far from each other and from the tape',()=>{
  assert.equal(seatColours.length,4)
  assert.equal(new Set(sofaSlots).size,4)
  for(const [i,a] of seatColours.entries()) {
    assert.ok(deltaE(a,tapeYellow)>20,a)
    for(const b of seatColours.slice(i+1)) assert.ok(deltaE(a,b)>25,a+' '+b+': '+deltaE(a,b).toFixed(1))
  }
  assert.ok(seatMarkScale(55,1.5)>0)
})
