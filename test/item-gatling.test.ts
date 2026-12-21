import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { impacts, type Impact } from '../src/impact-events'
import { itemBehaviours, type ItemHost } from '../src/item-behaviours'
import { BlastSurface, ItemBlasts } from '../src/item-blasts'
import { arenaGold, itemHint, itemName } from '../src/item-core'
import { botAssistedShare, coneTarget, gatling, gatlingTime, streamShot } from '../src/item-gatling'
import { GatlingShow, Surface, bumperClear, gatlingShow, muzzleStar, panelBox, snowColour, splatColours, stickerCap, stickerCell, stickerMap, stickerTime, stickerTop } from '../src/item-gatling-show'
import { build } from '../src/item-models'
import { itemShows, type BlastView, type CarView, type FrameView, type ShotView, type ShowLayer } from '../src/item-show'
import { cars, makeTune } from '../src/cars'
import { powerEffect } from '../src/hud-powers'
import { impactVoice } from '../src/impact-kit'
import { setLanguage } from '../src/i18n'
import { readPowers, roundForWire, validPowers } from '../src/network-powers'
import { RaceItems, recentGuard, type ItemEvent, type ItemShot, type ItemState } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { onRoster } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const brekka=racingTracks.find(t=>t.id==='brekka')!
type Car={distance:number,lateral:number,speed:number,finished:null,yaw?:number}
const car=(distance:number,lateral=0,yaw=0):Car=>({distance,lateral,speed:36,finished:null,yaw})
const armed=<T,>(run:()=>T)=>onRoster([gatling],[gatlingShow],run)
const hostOf=(items:RaceItems)=>(items as unknown as {host:ItemHost}).host
const choices=(items:RaceItems)=>(items as unknown as {choices:{delay:number}[]}).choices
// A stretch of Brekka with no cog row within reach, so no car draws a prize.
function quiet(items:RaceItems, span:number) {
  const rows=items.gates.filter(g=>g.kind==='crate').map(g=>g.distance)
  for(let d=400;d<brekka.length-span-400;d+=5)if(rows.every(r=>r<d-40 || r>d+span+40))return d
  throw new Error('no quiet stretch')
}

interface Burst {items:RaceItems; events:(ItemEvent & {at:number})[]; streams:number[]; most:number; frames:boolean[]; shield:number[];
  effects:(string|undefined)[]}
// Fires from the given seats at once and runs 1.5 s. Cars keep their gaps.
function burst(place:(start:number)=>Car[], shooters:number[], options:{difficulty?:'rookie'|'club'|'pro',
  assisted?:boolean|boolean[], back?:boolean, before?:(items:RaceItems)=>void}={}):Burst {
  const probe=new RaceItems(brekka,[car(0)])
  const racers=place(quiet(probe,80))
  const items=new RaceItems(brekka,racers,options.difficulty ?? 'club',true,options.assisted ?? false)
  options.before?.(items)
  const host=hostOf(items)
  for(const seat of shooters)gatling.use(host,seat,{dt,back:!!options.back})
  const out:Burst={items,events:[],streams:[],most:0,frames:[],shield:[],effects:[]}
  let seen=0
  for(let t=0;t<1.5;t+=dt){
    items.step(dt,go)
    out.streams.push(items.shots.filter(s=>s.kind===streamShot).length)
    out.most=Math.max(out.most,items.events.length)
    out.shield.push(items.states[1]?.shield ?? 0)
    out.effects.push(powerEffect(items.states[0],0,recentGuard(items.events,0)))
    out.frames.push(validPowers(readPowers(items),racers.length,items.gates,items.availableKinds))
    for(const e of items.events)if(e.id>seen){seen=e.id;out.events.push({...e,at:t})}
  }
  return out
}
const pelts=(b:Burst, racer:number)=>b.events.filter(e=>e.racer===racer && (e.kind==='hit' || e.kind==='block'))
const total=(events:ItemEvent[])=>events.reduce((n,e)=>n+(e.count ?? 1),0)

test('one press fires twelve ticks in 1.2 s as one stream shot that the wire accepts',()=>armed(()=>{
  // An assisted target spins only at twelve, so every tick strikes it.
  const b=burst(d=>[car(d),car(d+20)],[0],{assisted:[false,true]})
  assert.equal(Math.max(...b.streams),1)
  assert.equal(b.items.shots.length,0)
  const shot=b.events.filter(e=>e.racer===1)
  assert.equal(total(pelts(b,1)),12)
  // The first pelts strike within the first batch; the twelfth lands 1.1 s after the first.
  assert.ok(shot[0].at<=gatlingTime.batch+1e-9,String(shot[0].at))
  assert.ok(Math.abs(pelts(b,1).at(-1)!.at-1.1)<.02,String(pelts(b,1).at(-1)!.at))
  // A plain target spins at eight; the spin's immunity drops the last four.
  assert.equal(total(pelts(burst(d=>[car(d),car(d+20)],[0]),1)),8)
  assert.ok(b.frames.every(Boolean))
  // The whitelist takes only the stream, at its own length of life.
  const stream:ItemShot={id:9,kind:streamShot,owner:0,target:1,distance:500,lateral:0,speed:36,sideSpeed:0,life:1}
  assert.equal(gatling.validShot(stream),true)
  assert.equal(gatling.validShot({...stream,life:5}),false)
  assert.equal(gatling.validShot({...stream,kind:'gatling.ball'}),false)
  assert.equal(itemBehaviours.withWeapons([gatling],()=>itemBehaviours.validShot({...stream,kind:'gatling.ball'},['gatling'])),false)
}))

test('the cone follows the heading, widens for an assisted shooter and reaches 35 m ahead or 21 m behind',()=>{
  const host=(cars:Car[], assisted=false)=>({racers:cars,live:()=>true,helps:(i:number)=>assisted && i===0})
  const at=(lateral:number, gap:number, yaw=0, assisted=false, back=false)=>
    coneTarget(host([car(100,0,yaw),car(100+gap,lateral)],assisted),0,back)
  assert.equal(at(2.5,30),1)
  assert.equal(at(2.7,30),-1)
  assert.equal(at(0,36),-1)
  assert.equal(at(3.6,30,0,true),1)
  assert.equal(at(3.8,30,0,true),-1)
  // Steering aims it: 0.1 rad of heading moves the line 3 m at 30 m.
  assert.equal(at(3,30,.1),1)
  assert.equal(at(0,30,.1),-1)
  assert.equal(at(0,-20,0,false,true),1)
  assert.equal(at(0,-22,0,false,true),-1)
  // The nearest car in the cone, never one beside or behind.
  assert.equal(coneTarget(host([car(100),car(130),car(110,.5),car(95)]),0),2)
})

test('eight pelts spin a car; an assisted target spins only at twelve and is never locked',()=>armed(()=>{
  const plain=burst(d=>[car(d),car(d+15)],[0])
  const spin=plain.events.findIndex(e=>e.racer===1 && e.reaction==='spin')
  assert.ok(spin>=0)
  assert.equal(total(pelts(plain,1).filter(e=>e.id<=plain.events[spin].id)),8)
  assert.equal(plain.events.filter(e=>e.reaction==='spin').length,1)
  assert.ok(plain.events.filter(e=>e.racer===1 && e.kind==='hit').slice(0,-1).every(e=>e.reaction==='wobble' || e.id===plain.events[spin].id))
  // A wobble costs 1.5 % a pelt at most: seven pelts cost under 10 %.
  const soft=burst(d=>[car(d),car(d+15)],[0],{assisted:[false,true]})
  const hits=soft.events.filter(e=>e.racer===1 && e.kind==='hit')
  assert.equal(hits.at(-1)!.reaction,'spin')
  assert.equal(total(pelts(soft,1)),12)
  assert.ok(hits.slice(0,-1).every(e=>e.reaction==='wobble'))
  assert.equal(soft.items.states[1].reaction?.soft,true)
}))

test('an assisted Rookie child is warned at the first pelt and spun no sooner than a second later',()=>armed(()=>{
  const b=burst(d=>[car(d+15),car(d)],[1],{difficulty:'rookie',assisted:true})
  const warning=b.events.find(e=>e.kind==='warning' && e.racer===0)
  assert.ok(warning)
  const landed=b.events.filter(e=>e.racer===0 && e.kind==='hit')
  assert.ok(landed.length>0)
  for(const hit of landed)assert.ok(hit.at-warning.at>=1-1e-6,String(hit.at-warning.at))
  assert.equal(landed.at(-1)!.reaction,'spin')
  assert.equal(b.items.states[0].reaction?.soft,true)
  assert.equal(total(pelts(b,0)),12)
}))

test('four bursts at once keep the 32-event cap and every pelt is counted',()=>armed(()=>{
  const lanes=[-5.4,-1.8,1.8,5.4]
  const b=burst(d=>[...lanes.map(l=>car(d,l)),...lanes.map(l=>car(d+14,l))],[0,1,2,3])
  assert.ok(b.most<32,String(b.most))
  for(let victim=4;victim<8;victim++){
    assert.equal(total(pelts(b,victim)),8,String(victim))
    // One event per target per 0.3 s batch, plus the spin.
    assert.ok(pelts(b,victim).length<=5)
    assert.ok(pelts(b,victim).every(e=>(e.count ?? 1)<=3))
  }
  assert.ok(b.frames.every(Boolean))
}))

for(const assisted of [false,true])test(`a guard soaks seven pelts and pops unharmed at the eighth (${assisted ? 'assisted' : 'plain'} target)`,()=>armed(()=>{
  const b=burst(d=>[car(d),car(d+15)],[0],{assisted:[false,assisted],before:items=>{items.states[1].shield=7}})
  const events=pelts(b,1)
  assert.ok(events.every(e=>e.kind==='block'))
  // The pop leaves the car immune for a moment: the last four pelts drop.
  assert.equal(total(events),8)
  // The bubble is still up after the seventh pelt and gone after the eighth.
  let soaked=0, popped=-1
  for(const e of events){
    soaked+=e.count ?? 1
    const step=Math.round(e.at/dt)
    if(soaked<8)assert.ok(b.shield[step]>0,String(soaked))
    else if(popped<0)popped=soaked
  }
  assert.equal(popped,8)
  assert.equal(b.items.states[1].shield,0)
  assert.equal(b.items.states[1].reaction,null)
}))

test('a pelted player\'s HUD never says Blocked unless a guard was up',()=>armed(()=>{
  for(const difficulty of ['club','pro'] as const){
    const b=burst(d=>[car(d+15),car(d)],[1],{difficulty})
    assert.ok(b.events.some(e=>e.racer===0 && e.reaction==='spin'))
    assert.ok(!b.effects.includes('block'),difficulty+': '+b.effects.join(','))
    // The immune car takes no block events after its spin either.
    assert.ok(!pelts(b,0).some(e=>e.kind==='block'))
  }
  // A real guard still reads Blocked.
  const guarded=burst(d=>[car(d+15),car(d)],[1],{before:items=>{items.states[0].shield=7}})
  assert.ok(guarded.effects.includes('block'))
}))

// A soaked block on an unpopped guard is a guard block: the world and the
// HUD must not draw it as an assisted save (RaceItems.strike).
test('a soaked pelt is a guard block, not an assisted save',()=>armed(()=>{
  const b=burst(d=>[car(d+15),car(d)],[1],{before:items=>{items.states[0].shield=7}})
  const soaked=pelts(b,0)
  assert.ok(soaked.length>0)
  assert.ok(soaked.every(e=>!e.deflected),soaked.map(e=>e.deflected).join(','))
}))

test('a stopped car firing Back still tells the wire it fires back',()=>armed(()=>{
  const items=new RaceItems(brekka,[{...car(400),speed:0},car(380)],'club',true,false)
  gatling.use(hostOf(items),0,{dt,back:true})
  const stream=items.shots.find(s=>s.kind===streamShot)!
  assert.ok(roundForWire(stream.speed)<0,String(stream.speed))
}))

test('bots fire into a cone within 30 m, never at a guard, and at an assisted child on 35 % of chances',()=>{
  const rolls=[.1,.9,.3,.5,.2]
  let rolled=0
  const states:ItemState[]=[0,1].map(()=>({shield:0,immune:0} as ItemState))
  const memory=new Map<string,unknown>()
  const host=(gap:number, assisted=false):ItemHost=>({racers:[car(100),car(100+gap)],states,live:()=>true,
    helps:(i:number)=>assisted && i===1,localCount:2,roll:()=>rolls[rolled++ % rolls.length],
    memory:<M,>(kind:string,create:()=>M)=>(memory.has(kind) || memory.set(kind,create()),memory.get(kind) as M)} as unknown as ItemHost)
  assert.equal(gatling.bot(host(25),0),true)
  assert.equal(gatling.bot(host(32),0),false)
  states[1].shield=3
  assert.equal(gatling.bot(host(25),0),false)
  states[1].shield=0
  states[1].immune=1
  assert.equal(gatling.bot(host(25),0),false)
  states[1].immune=0
  // One roll per encounter: the verdict holds while the same child stays ahead.
  assert.equal(gatling.bot(host(25,true),0),rolls[0]<botAssistedShare)
  assert.equal(gatling.bot(host(25,true),0),rolls[0]<botAssistedShare)
  assert.equal(rolled,1)
  // The forecast names the car in the cone, split by whether it can block.
  assert.equal(gatling.forecast(host(25),0,false),1)
  states[1].shield=2
  assert.equal(gatling.forecast(host(25),0,false),-1)
  assert.equal(gatling.forecast(host(25),0,true),1)
})

test('the Boltabyssa is registered on circuits and its hints fit the slot in both languages',()=>{
  assert.equal(itemBehaviours.get('gatling'),gatling)
  assert.equal(itemShows.get('gatling'),gatlingShow)
  assert.deepEqual(gatling.replaces,[])
  assert.ok(armed(()=>new RaceItems(brekka,[car(160)]).availableKinds.includes('gatling')))
  try {
    setLanguage('is')
    assert.equal(itemName('gatling'),'Boltabyssa')
    assert.ok(itemHint('gatling').length<=25,itemHint('gatling'))
    setLanguage('en')
    assert.ok(itemHint('gatling').length<=25,itemHint('gatling'))
  } finally {setLanguage('en')}
})

// ---- The show ---------------------------------------------------------------

interface Stage {show:GatlingShow; layer:ShowLayer; scene:T.Scene; roots:T.Object3D[]; states:ItemState[]; clock:number}
const boxCar=()=>{
  const group=new T.Group()
  group.add(new T.Mesh(new T.BoxGeometry(1.8,1.5,4.4).translate(0,.75,0)))
  return group
}
function stage(count:number, body:(index:number)=>T.Object3D=boxCar, gap=-15):Stage {
  const scene=new T.Scene(), root=new T.Group(), blasts=new ItemBlasts()
  scene.add(root)
  const memories=new Map<string,unknown>()
  const layer:ShowLayer={root,blasts,memory:<M,>(kind:string,create:()=>M)=>(memories.has(kind) || memories.set(kind,create()),memories.get(kind) as M)}
  const show=new GatlingShow()
  show.attach(layer)
  const roots=Array.from({length:count},(_,i)=>{
    const group=body(i)
    group.position.set(0,0,gap*i)
    scene.add(group)
    return group
  })
  const states=roots.map(()=>({shield:0,immune:0} as ItemState))
  return {show,layer,scene,roots,states,clock:0}
}
const fit={height:1.5,z:0,halfSpan:.7,tail:[0,.8,2.3] as [number,number,number]}
// One frame of one view: the frame hook, the shots, then every car.
function frame(s:Stage, shots:ItemShot[], view:{seat?:number,own?:number,hidden?:number,motion?:boolean,winter?:boolean}={}) {
  const seat=view.seat ?? 0
  const base:FrameView={seat,prime:false,motion:view.motion ?? true,time:s.clock,layer:s.layer}
  s.show.frame(base)
  for(const shot of shots)s.show.projectile(shot,{...base,gap:10,own:false,origin:new T.Vector3(),basis:new T.Quaternion(),
    normal:new T.Vector3(0,1,0)} as ShotView)
  s.roots.forEach((root,index)=>s.show.car(s.states[index],{...base,index,own:index===(view.own ?? 0),
    hidden:index===view.hidden,root,fit} as CarView))
  s.clock+=1/60
  s.layer.blasts.update(s.clock,undefined,true)
}
// A burst from car 0 at car 1, then frames until it is over.
function fireAt(s:Stage, victim:number, view:Parameters<typeof frame>[2]={}, frames=150, id=1, back=false) {
  const shot:ItemShot={id,kind:streamShot,owner:0,target:victim,distance:0,lateral:0,speed:back ? -36 : 36,sideSpeed:0,life:gatlingTime.life}
  for(let f=0;f<frames;f++){
    frame(s,shot.life>.1 ? [shot] : [],view)
    shot.life-=1/60
  }
}

test('splat stickers: six a car and 72 in all, below the glass line, gone after 3 s and in a ford',()=>{
  const s=stage(2)
  fireAt(s,1)
  const stickers=s.show.stickersOn(s.layer,1)
  assert.equal(stickers.length,stickerCap.car)
  const box=panelBox(s.roots[1])
  for(const sticker of stickers){
    assert.ok(sticker.y+sticker.size<=box.max.y*.6+1e-9)
    assert.ok(sticker.y+sticker.size<=box.max.y*stickerTop+1e-9)
    // On the rear panel, facing the shooter behind.
    assert.ok(Math.abs(sticker.z-box.max.z)<.05)
  }
  assert.ok(s.show.splats!.count>0 && s.show.splats!.count<=stickerCap.all)
  for(let f=0;f<(stickerTime+.1)*60;f++)frame(s,[])
  assert.equal(s.show.stickersOn(s.layer,1).length,0)
  // The pool holds 72 at most, six per car.
  const many=stage(1)
  frame(many,[])
  const memory=many.layer.memory('gatling',()=>({})) as Parameters<GatlingShow['addSticker']>[0]
  for(let i=0;i<100;i++)many.show.addSticker(memory,{car:i%15,start:0,x:0,y:.5,z:2,front:false,roll:0,size:.2,colour:0})
  assert.equal(memory.stickers.length,stickerCap.all)
  for(let c=0;c<15;c++)assert.ok(memory.stickers.filter(k=>k.car===c).length<=stickerCap.car)
  // A ford washes them off at once.
  const wet=stage(2)
  const water=new T.Mesh(new T.PlaneGeometry(20,10).rotateX(-Math.PI/2))
  water.name='Ford | cross current'
  water.position.set(0,0,-60)
  wet.scene.add(water)
  fireAt(wet,1,{},100)
  assert.ok(wet.show.stickersOn(wet.layer,1).length>0)
  wet.roots[1].position.z=-60
  frame(wet,[])
  assert.equal(wet.show.stickersOn(wet.layer,1).length,0)
})

// What a ray from the shooter's side meets first on a vehicle: a figure,
// glass or the body. Hidden meshes and see-through effects do not count.
function firstSurface(root:T.Object3D, x:number, y:number, z:number, front:boolean) {
  root.updateWorldMatrix(true,true)
  const meshes:T.Mesh[]=[]
  root.traverse(n=>{if((n as T.Mesh).isMesh)meshes.push(n as T.Mesh)})
  const ray=new T.Raycaster(new T.Vector3(x,y,z+(front ? -.1 : .1)).applyMatrix4(root.matrixWorld),
    new T.Vector3(0,0,front ? 1 : -1).transformDirection(root.matrixWorld),0,.6)
  for(const hit of ray.intersectObjects(meshes,false)){
    let shown=true, figure=false
    for(let n:T.Object3D|null=hit.object;n && n!==root.parent;n=n.parent){
      shown&&=n.visible
      figure||=/driver|rider/i.test(n.name)
    }
    if(!shown)continue
    const mesh=hit.object as T.Mesh
    const material=(Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material) as T.Material
    if(/glass/i.test(material.name))return {kind:'glass',gap:hit.distance-.1,name:material.name}
    if(figure || /^(Graphite leathers|Rider armour|Vermilion panels|Reflective piping)$/.test(material.name))
      return {kind:'figure',gap:hit.distance-.1,name:mesh.name+' | '+material.name}
    if(material.transparent)continue
    return {kind:'body',gap:hit.distance-.1,name:material.name}
  }
}

test('splat stickers sit on the body of every vehicle, never on glass or a rider, never in the air',()=>{
  const report:string[]=[]
  for(const vehicle of cars){
    for(const back of [false,true]){
      const s=stage(2,i=>i ? makeVehicle(vehicle,makeTune(vehicle)).root : boxCar(),back ? 15 : -15)
      const added:Parameters<GatlingShow['addSticker']>[1][]=[]
      const add=s.show.addSticker.bind(s.show)
      s.show.addSticker=(scene,sticker)=>{added.push(sticker);add(scene,sticker)}
      for(let id=1;id<=(back ? 2 : 3);id++)fireAt(s,1,{},110,id*7+vehicle.id.length,back)
      // A closed body takes a sticker from nearly every ball. A tractor's
      // wheels and driver, and a motorbike's rider, leave less room.
      const open=/^(massey|motorbike)/.test(vehicle.id)
      assert.ok(added.length>=(back ? 2 : 3)*12*(open ? 0 : .8),vehicle.id+(back ? ' front ' : ' rear ')+added.length)
      for(const sticker of added){
        assert.equal(sticker.front,back)
        const hit=firstSurface(s.roots[1],sticker.x,sticker.y,sticker.z,sticker.front)
        const where=vehicle.id+(back ? ' front ' : ' rear ')+JSON.stringify(hit)
        assert.ok(hit,where+' floats')
        if(hit.kind!=='body')report.push(where)
        // The centre is measured on the panel, not across a crease.
        assert.ok(Math.abs(hit.gap-.02)<.001,where)
        assert.ok(sticker.y+sticker.size<=panelBox(s.roots[1]).max.y*.6+1e-9,where)
      }
    }
  }
  assert.deepEqual(report,[])
})

test('the sticker map marks a rider, a driver and glass as no place for a splat',()=>{
  for(const id of ['motorbike','massey-rally','massey','cx30']){
    const vehicle=cars.find(c=>c.id===id)!
    const root=makeVehicle(vehicle,makeTune(vehicle)).root
    const map=stickerMap(root), cell=stickerCell
    let body=0
    for(const front of [false,true]){
      const face=front ? map.front : map.rear
      for(let k=0;k<face.kind.length;k+=5){
        if(face.kind[k]!==Surface.Body)continue
        body++
        const x=map.x0+(k%map.cols+.5)*cell, y=map.y0+(Math.floor(k/map.cols)+.5)*cell
        const hit=firstSurface(root,x,y,face.depth[k],front)
        assert.equal(hit?.kind,'body',id+' '+JSON.stringify(hit))
      }
    }
    assert.ok(body>0,id)
  }
})

test('in winter the hit tint reads as snow',()=>{
  const s=stage(2)
  const at=(surface:BlastSurface)=>{
    s.show.use({id:3,kind:'use',racer:0,item:'gatling',distance:0,lateral:0,age:0} as ItemEvent,{seat:0,prime:false,motion:false,
      time:0,layer:s.layer,own:true,origin:new T.Vector3(),basis:new T.Quaternion(),normal:new T.Vector3(0,1,0),quiet:false,surface,
      water:false} as BlastView)
    return s.show.color
  }
  assert.equal(at(BlastSurface.Snow),snowColour)
  assert.equal(at(BlastSurface.Dust),splatColours[0])
})

test('pops in a quiet zone are quiet: confetti blasts and 6 dB down',()=>{
  const run=(quiet:boolean)=>{
    const s=stage(2), heard:Impact[]=[], blasts:boolean[]=[]
    const blast=s.layer.blasts.blast.bind(s.layer.blasts)
    s.layer.blasts.blast=(...args:Parameters<ItemBlasts['blast']>)=>{blasts.push(args[8]);return blast(...args)}
    s.show.use({id:3,kind:'use',racer:0,item:'gatling',distance:0,lateral:0,age:0} as ItemEvent,{seat:0,prime:false,motion:true,
      time:0,layer:s.layer,own:true,origin:new T.Vector3(),basis:new T.Quaternion(),normal:new T.Vector3(0,1,0),quiet,
      surface:BlastSurface.Dust,water:false} as BlastView)
    const stop=impacts.subscribe(e=>{if(e.kind==='boom')heard.push({...e})})
    try {fireAt(s,1)} finally {stop()}
    return {heard,blasts}
  }
  const loud=run(false), quiet=run(true)
  assert.ok(loud.blasts.length>0 && loud.blasts.every(q=>!q))
  assert.ok(quiet.blasts.length===loud.blasts.length && quiet.blasts.every(Boolean))
  assert.equal(quiet.heard.length,loud.heard.length)
  // Half the gain, as far as the quietest impact allows (TrackPowers' rule).
  const floor=impactVoice('boom',.01).gain
  quiet.heard.forEach((e,i)=>{
    const gain=impactVoice('boom',e.intensity).gain, full=impactVoice('boom',loud.heard[i].intensity).gain
    assert.ok(e.intensity<loud.heard[i].intensity)
    assert.ok(Math.abs(gain-Math.max(full/2,floor))<.01,gain+' '+full)
  })
})

test('the muzzle star stays under 1.5 % of the viewport and hides in bumper view',()=>{
  // Two crossed ellipsoids seen end on, at the nearest lens distance of 3 m in
  // the narrowest split view (8:9) under the 60° race camera.
  const area=2*Math.PI/4*muzzleStar.length*muzzleStar.thickness
  const height=2*3*Math.tan(30*Math.PI/180), width=height*8/9
  assert.ok(area/(height*width)<=.015,String(area/(height*width)))
  const counts=(hidden?:number)=>{
    const s=stage(2)
    // 0.38 s in: four balls in flight, the nearest 7 m out, past the bumper clearance.
    const shot:ItemShot={id:1,kind:streamShot,owner:0,target:-1,distance:0,lateral:0,speed:36,sideSpeed:0,life:gatlingTime.life-.38}
    frame(s,[shot],{hidden})
    return s.show.balls!.count
  }
  assert.equal(counts(undefined)-counts(0),2)
})

test('in bumper view the own balls first show past the lens',()=>{
  // Car 0 sits at the origin facing -z; without a model the muzzle is on its roof.
  const muzzle=new T.Vector3(0,fit.height+.45,fit.z-1)
  const nearest=(hidden?:number)=>{
    const s=stage(2), at=new T.Vector3(), m=new T.Matrix4()
    const shot:ItemShot={id:1,kind:streamShot,owner:0,target:1,distance:0,lateral:0,speed:36,sideSpeed:0,life:gatlingTime.life}
    let least=Infinity
    for(let f=0;f<90;f++){
      frame(s,shot.life>.1 ? [shot] : [],{hidden})
      shot.life-=1/60
      for(let i=0;i<s.show.balls!.count;i++){
        s.show.balls!.getMatrixAt(i,m)
        least=Math.min(least,at.setFromMatrixPosition(m).distanceTo(muzzle))
      }
    }
    return least
  }
  assert.ok(nearest()<bumperClear)
  assert.ok(nearest(0)>=bumperClear,String(nearest(0)))
})

test('balls are the shooter\'s paint in summer and snowballs in winter',()=>{
  const colour=(surface:BlastSurface)=>{
    const s=stage(2)
    const event={id:3,kind:'use',racer:0,item:'gatling',distance:0,lateral:0,age:0} as ItemEvent
    s.show.use(event,{seat:0,prime:false,motion:false,time:0,layer:s.layer,own:true,origin:new T.Vector3(),basis:new T.Quaternion(),
      normal:new T.Vector3(0,1,0),quiet:false,surface,water:false} as BlastView)
    const shot:ItemShot={id:1,kind:streamShot,owner:0,target:-1,distance:0,lateral:0,speed:36,sideSpeed:0,life:gatlingTime.life-.35}
    frame(s,[shot],{motion:false})
    const c=new T.Color()
    s.show.balls!.getColorAt(s.show.balls!.count-1,c)
    return c.getHex()
  }
  assert.equal(colour(BlastSurface.Dust),splatColours[0])
  assert.equal(colour(BlastSurface.Snow),0xf4fbff)
})

test('splat colours keep clear of the arena gold',()=>{
  const lab=(hex:number)=>{
    const lin=(v:number)=>v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4
    const [r,g,b]=[hex>>16&255,hex>>8&255,hex&255].map(v=>lin(v/255))
    const f=(t:number)=>t>.008856 ? Math.cbrt(t) : 7.787*t+16/116
    const x=f((r*.4124+g*.3576+b*.1805)/.95047), y=f(r*.2126+g*.7152+b*.0722), z=f((r*.0193+g*.1192+b*.9505)/1.08883)
    return [116*y-16,500*(x-y),200*(y-z)]
  }
  const gold=lab(parseInt(arenaGold.slice(1),16))
  for(const colour of splatColours){
    const c=lab(colour)
    assert.ok(Math.hypot(c[0]-gold[0],c[1]-gold[1],c[2]-gold[2])>=20,colour.toString(16))
  }
})

test('landing balls pop at most ten times a second and shake the struck driver up to 0.2',()=>{
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {
    const s=stage(2)
    fireAt(s,1,{own:1})
    const booms=heard.filter(e=>e.kind==='boom')
    assert.ok(booms.length>0 && booms.length<=Math.ceil(1.6*10))
    assert.ok(booms.every(e=>e.intensity>=.15-1e-9 && e.intensity<=.3+1e-9))
    const shakes=heard.filter(e=>e.kind==='crash' && e.seat===0)
    assert.ok(shakes.length>0)
    assert.ok(shakes.every(e=>!e.audio && e.shake<=.03+1e-9))
    assert.ok(shakes.reduce((sum,e)=>sum+e.shake,0)<=.2+1e-9)
  } finally {stop()}
})

test('the mount drum is the shared gatling model and the ball pool fits the budget',()=>{
  assert.equal(gatlingShow.mount,'gatling')
  const s=stage(2)
  assert.ok(s.show.balls!.instanceMatrix.count<=96)
  assert.equal(s.show.splats!.instanceMatrix.count,72)
  // Both pools share the enamel program.
  assert.equal(s.show.balls!.material,s.show.splats!.material)
  assert.equal(s.show.balls!.material,build('snowball').parts[0].material)
})

test('the longest hot stream cannot take extra speed from a driver with assist',()=>armed(()=>{
  const finish=(level:1|3)=>{
    const probe=new RaceItems(brekka,[car(0)]), d=quiet(probe,80)
    const drivers=[car(d),car(d+20)]
    const items=new RaceItems(brekka,drivers,'club',true,[false,true])
    gatling.use(hostOf(items),0,{dt,back:false,level,heat:level===3?3:0})
    let count=0,seen=0
    for(let n=0;n<5/dt;n++){
      items.step(dt,go)
      for(const event of items.events)if(event.id>seen){
        seen=event.id
        if(event.racer===1 && event.kind==='hit')count+=event.count ?? 1
      }
    }
    return {count,speed:drivers[1].speed}
  }
  const plain=finish(1)
  assert.equal(plain.count,12)
  assert.deepEqual(finish(3),plain)
}))
