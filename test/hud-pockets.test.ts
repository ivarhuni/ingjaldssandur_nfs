import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { cameFrom, heardSince, laneOfPocket, pickupOf, PocketRow, splitPockets, stampHold } from '../src/hud-pockets'
import { pickupReel } from '../src/hud-powers'
import { pocketFrame, powerIcon, prizeCard, revealStrip } from '../src/hud-item-art'
import { revealTime } from '../src/item-reveal'
import { Lanterns, lanternSpot, unknownGlow } from '../src/item-lanterns'
import { Worn } from '../src/item-worn'
import { mountFor } from '../src/item-mounts'
import { makePocket, type Pocket } from '../src/item-rack'
import { Race } from '../src/race'
import { RaceItems, type ItemEvent, type ItemKind } from '../src/race-items'
import { racingTracks } from '../src/tracks'

// Only the DOM the row writes to.
class Box {
  className='';innerHTML='';textContent='';hidden=false
  dataset:Record<string,string>={}
  children:Box[]=[]
  flags=new Set<string>()
  classList={toggle:(k:string,on:boolean)=>{if(on)this.flags.add(k);else this.flags.delete(k)}}
  styles=new Map<string,string>()
  style={setProperty:(k:string,v:string)=>{this.styles.set(k,v)},getPropertyValue:(k:string)=>this.styles.get(k) ?? ''}
  attrs=new Map<string,string>()
  moves:{frames:Keyframe[],ms:number}[]=[]
  setAttribute(k:string,v:string) {this.attrs.set(k,v)}
  append(...nodes:Box[]) {this.children.push(...nodes)}
  querySelector() {return this.innerHTML.includes('hud-reel') ? this.reel ??= new Box() : null}
  reel?:Box
  animate(frames:Keyframe[],{duration}:{duration:number}) {this.moves.push({frames,ms:duration})}
}
function row(t:{after(fn:()=>void):void}) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>new Box()}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const pockets=new PocketRow(true,(el,value)=>{el.dataset.binding=value;el.hidden=!value})
  const root=pockets.root as unknown as Box
  return {pockets,root,cells:root.children.slice(0,2),key:root.children[2],front:new Box(),rack:new Box()}
}
const brekka=racingTracks.find(track=>track.id==='brekka')!
const race=()=>{
  const r=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
  r.countdown=0
  return r
}
const hold=(kind:ItemKind,more:Partial<Pocket>={}):Pocket=>({...makePocket(kind),...more})
const events=(...list:Partial<ItemEvent>[])=>list.map((e,i)=>({id:i+1,kind:'pickup',racer:0,item:'mine',distance:0,lateral:0,age:0,...e}) as ItemEvent)

test('each pocket finds its own pickup, whatever was collected after it',()=>{
  const items={playerIndex:0,events:events({item:'mine'},{item:'bazooka'},{racer:1,item:'homing'},{kind:'use'})}
  assert.equal(pickupOf(items,{event:1})?.item,'mine')
  assert.equal(pickupOf(items,{event:2})?.item,'bazooka')
  assert.equal(pickupOf(items,{event:3}),undefined,'another seat')
  assert.equal(pickupOf(items,{event:9}),undefined)
  // A LAN frame names no pickup: the newest one is the front pocket's.
  assert.equal(pickupOf(items,{event:-1})?.item,'bazooka')
  assert.equal(heardSince(items,'use',3)?.id,4)
  assert.equal(heardSince(items,'use',4),undefined)
  assert.deepEqual([-1,0,1].map(lane=>laneOfPocket({lane:lane as -1})),['support','mixed','attack'])
})

test('the front reel keeps its own strip while a second prize arrives behind it',()=>{
  const {items}=race()
  items.events.push(...events({item:'bazooka',bucket:'chase',lateral:4},{item:'shield',bucket:'lead',lateral:-4}))
  items.player.rack.push(hold('bazooka',{event:1,rolling:.6}),hold('shield',{event:2,rolling:1.4}))
  const strip=pickupReel(items)
  assert.equal(strip.at(-1),'bazooka')
  assert.deepEqual(strip,revealStrip(items.events[0],items.availableKinds,'bazooka'))
})

test('a level is a hand of cards, never a number',()=>{
  const count=(html:string)=>html.split('<svg').length-1
  assert.equal(prizeCard('mine'),powerIcon('mine'))
  assert.equal(count(prizeCard('mine',2)),2)
  assert.equal(count(prizeCard('mine',3)),3)
  for(const art of [prizeCard('mine',3),pocketFrame])assert.ok(!/<text|>\s*[0-9×]+\s*</.test(art))
})

test('two pockets stand under the front window and only where a seat has them',t=>{
  const {pockets,root,cells,key,front,rack}=row(t), {items}=race()
  const draw=(time:number,shown=true,label='F')=>pockets.update(items,time,shown,label,front as never,rack as never,()=>150)
  items.player.rack.push(hold('bazooka',{lane:1,event:1}))
  draw(1)
  assert.equal(root.hidden,false)
  assert.deepEqual(cells.map(cell=>cell.dataset.empty),['',''])
  assert.ok(key.hidden,'nothing to switch to')
  items.player.rack.push(hold('shield',{lane:-1,event:2}),hold('bazooka',{lane:1,event:3,charges:3}))
  draw(1.1)
  assert.deepEqual(cells.map(cell=>cell.dataset.empty),[undefined,undefined])
  assert.deepEqual(cells.map(cell=>cell.dataset.lane),['support','attack'])
  assert.ok(cells[0].children[0].innerHTML.includes(powerIcon('shield')))
  assert.equal(cells[1].children[1].innerHTML.split('<i>').length-1,3,'three shots, three dots')
  assert.equal(key.dataset.binding,'F')
  // Assisted Rookie passes no key: the game picks the item.
  draw(1.2,true,'')
  assert.ok(key.hidden)
  draw(1.3,false)
  assert.ok(root.hidden)
  items.hosted=true
  draw(1.4)
  assert.equal(root.hidden,false,'a hosted circuit carries the same three pockets')
  const practice=new RaceItems(brekka,race().racers,'club',true,false,undefined,[])
  pockets.update(practice,1.5,true,'F',front as never,rack as never,()=>150)
  assert.ok(root.hidden,'the Training Ground still has a single slot')
})

test('a reel behind the front pops out beside its keys, stamps and goes home',t=>{
  const {pockets,root,cells,front,rack}=row(t), {items}=race()
  const draw=(time:number)=>pockets.update(items,time,true,'F',front as never,rack as never,()=>150)
  items.events.push(...events({item:'mine'},{item:'turbo'},{item:'homing'}))
  items.player.rack.push(hold('mine',{event:1}))
  draw(1)
  const second=hold('turbo',{event:2,rolling:revealTime}), third=hold('homing',{event:3,rolling:revealTime+.35})
  items.player.rack.push(second,third)
  draw(2)
  assert.deepEqual(cells.map(cell=>cell.flags.has('is-drawing')),[true,true],'the double cog draws two at once')
  assert.deepEqual(cells.map(cell=>cell.styles.get('--nth')),['0','1'],'side by side')
  assert.equal(root.styles.get('--pop-x'),'150px')
  // The road never tells the prize before the reel does.
  assert.ok(!(root.attrs.get('aria-label') ?? '').length)
  assert.equal(cells[1].children[0].reel!.styles.get('--reel'),'0.000','the second waits for its turn')
  second.rolling=0
  third.rolling=.35
  draw(3.5)
  assert.ok(cells[0].dataset.stamp)
  assert.ok(cells[0].flags.has('is-drawing'),'the stamp lands at full size')
  draw(3.5+stampHold+.01)
  assert.ok(!cells[0].flags.has('is-drawing'))
  assert.equal(cells[0].dataset.stamp,undefined)
  assert.ok(cells[1].flags.has('is-drawing'),'the other still turns')
  second.level=2
  draw(4)
  assert.equal(cells[0].dataset.stamp,'rare','a matching prize stamps the original pocket gold')
  second.level=3
  draw(4.8)
  assert.equal(cells[0].dataset.stamp,'jackpot','a third copy stamps it pink')
})

test('switching and firing send every prize from its old place to its new one',t=>{
  const {pockets,cells,front,rack}=row(t), {items}=race()
  const draw=(time:number)=>pockets.update(items,time,true,'F',front as never,rack as never,()=>150)
  const [a,b,c]=[hold('mine',{event:1}),hold('turbo',{event:2}),hold('homing',{event:3})]
  items.player.rack.push(a,b,c)
  draw(1)
  assert.deepEqual([front,...cells].map(el=>el.moves.length),[0,0,0])
  assert.deepEqual(cameFrom([b,c,a],[a,b,c]),[1,2,0])
  items.player.rack.push(items.player.rack.shift()!)
  draw(1.1)
  assert.deepEqual([front,...cells].map(el=>el.moves.length),[1,1,1])
  assert.equal(front.moves[0].ms,180)
  items.player.rack.shift()
  draw(1.2)
  assert.deepEqual([front,...cells].map(el=>el.moves.length),[2,2,1],'the last pocket empties in place')
  assert.equal(Math.round(front.moves[1].ms),150)
  assert.equal(cells[1].dataset.empty,'')
})

test('a full rack shakes once for each cog left behind, and a retry starts over',t=>{
  const {pockets,front,rack}=row(t), {items}=race()
  const draw=(time:number)=>pockets.update(items,time,true,'F',front as never,rack as never,()=>150)
  items.player.rack.push(hold('mine'),hold('turbo'),hold('homing'))
  items.events.push(...events({kind:'full',item:null},{kind:'full',item:null,racer:1}))
  draw(40)
  draw(40.1)
  assert.equal(rack.moves.length,1)
  assert.equal(rack.moves[0].ms,200)
  assert.deepEqual(rack.moves[0].frames.map(f=>f.transform).filter(x=>x==='translateX(-6px)').length,2)
  draw(.6)
  assert.equal(rack.moves.length,2)
})

test('a split panel shows the same two pockets, small and still',()=>{
  const {items}=race(), nodes=[new Box(),new Box()]
  const show=splitPockets(nodes as never,true)
  items.events.push(...events({item:'mine'},{item:'turbo'}))
  show(items)
  assert.deepEqual(nodes.map(n=>n.innerHTML),['',''])
  const second=hold('turbo',{event:2,lane:-1,rolling:1.2})
  items.player.rack.push(hold('mine',{event:1}),second)
  show(items)
  assert.equal(nodes[0].dataset.rolling,'')
  assert.ok(nodes[0].innerHTML.includes('hud-reel'))
  second.rolling=0
  show(items)
  assert.equal(nodes[0].dataset.rolling,undefined)
  assert.equal(nodes[0].innerHTML,powerIcon('turbo'))
  assert.equal(nodes[0].dataset.lane,'support')
  items.player.rack.length=1
  show(items)
  assert.equal(nodes[0].innerHTML,'')
})

test('every car wears a lantern for each waiting pocket, dark about a reel',()=>{
  const lanterns=new Lanterns(4), root=new T.Object3D()
  root.position.set(10,2,-30)
  const [balls,rings,cages]=lanterns.root.children as T.InstancedMesh[]
  const colour=(kind:ItemKind)=>kind==='turbo' ? 0xff00aa : 0x00aaff
  const paint=(i:number)=>{const c=new T.Color();balls.getColorAt(i,c);return c.getHex()}
  for(const car of cars) {
    const fit=mountFor(car.id)
    lanterns.begin()
    lanterns.carry({root,fit},[hold('mine')],colour,0)
    lanterns.end(false)
    assert.equal(balls.count,0,car.id)
    assert.equal(lanterns.root.visible,false)
    lanterns.begin()
    lanterns.carry({root,fit},[hold('mine'),hold('turbo',{level:2}),hold('homing',{rolling:1})],colour,0)
    lanterns.end(false)
    assert.equal(balls.count,2)
    assert.equal(cages.count,2,'each glass sits in its cage')
    assert.equal(rings.count,2,'a level II prize wears two rings')
    assert.deepEqual([paint(0),paint(1)],[0xff00aa,unknownGlow],'a turning reel keeps its secret')
    const at=new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(balls.instanceMatrix.array,0))
    const spot=lanternSpot(fit,-1).add(root.position)
    assert.ok(at.distanceTo(spot)<1e-4)
    // One each side, hung from the end of the rack just under the roof line, or at a rider's hips.
    const right=lanternSpot(fit,1), left=lanternSpot(fit,-1)
    assert.ok(right.x===-left.x && right.x>(fit.rider ? .4 : fit.halfSpan+.14),car.id)
    assert.ok(right.y>(fit.rider ? .6 : fit.height-.2) && right.y<fit.height+.4,car.id)
  }
  lanterns.begin()
  root.visible=false
  lanterns.carry({root,fit:mountFor(cars[0].id)},[hold('mine'),hold('turbo')],colour,0)
  lanterns.end(false)
  assert.equal(balls.count,0,'a hidden car hides its lanterns')
  lanterns.end(true)
  assert.ok(lanterns.root.visible,'the warm-up compiles them once')
})

test('a car that stands in the way of a lens takes its lanterns with it, and nobody else\'s',()=>{
  const lanterns=new Lanterns(4), worn=new Worn(lanterns.meshes), near=new T.Object3D(), far=new T.Object3D(), fit=mountFor('cx30')
  near.position.set(4,1,2); far.position.set(-3,1,-40)
  const height=(i:number)=>lanterns.meshes[0].instanceMatrix.array[i*16+13]
  const view=()=>{
    lanterns.begin(); worn.begin()
    for(const root of [near,far]){worn.open();lanterns.carry({root,fit},[hold('mine'),hold('turbo'),hold('homing')],()=>0xffffff,0);worn.close(root)}
    lanterns.end(false)
  }
  view()
  assert.equal(lanterns.meshes[0].count,4)
  worn.leaveOut(near)
  assert.deepEqual([0,1,2,3].map(i=>height(i)>0),[false,false,true,true])
  for(const mesh of lanterns.meshes)if(mesh.count)assert.ok(mesh.instanceMatrix.array[13]<-9000,mesh.name)
  // The other seat sees that car again.
  view()
  assert.ok([0,1,2,3].every(i=>height(i)>0))
})

test('the pockets stay half the window, in a row, and outline when empty',()=>{
  const css=readFileSync(new URL('../src/hud-pockets.css',import.meta.url),'utf8')
  assert.match(css,/width:calc\(var\(--window\) \* \.5\)/)
  assert.match(css,/--pocket-gap:6px/)
  assert.match(css,/\.hud-pocket\[data-empty\] \{[^}]*opacity:\.3/)
  // They are no cue of their own: the assisted count of two looks for the slot.
  assert.ok(!css.includes('class="hud-power-slot"'))
})
