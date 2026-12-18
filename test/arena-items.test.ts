import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { ArenaRound, arenaRate, arenaReady } from '../src/arena-sim'
import { ArenaItems, arenaItemDeck, arenaItemEffects, arenaItemTuning, type ArenaItemsOptions } from '../src/arena-items'
import { ArenaItemSounds, type ItemSoundSink } from '../src/arena-item-sounds'
import { applyArenaPose, arenaIcon, arenaItemDeclarations, ballAlong, iconClearance } from '../src/arena-items-view'
import { itemTime } from '../src/race-items'
import { loopLane, townPlan, wallNormal } from '../src/arena-town-plan'
import { loopPoint, penetration, type ArenaWorld } from '../src/arena-world'
import { deltaE, tapeYellow } from '../src/arena-signal'
import { arenaDeck } from '../src/deck-items'
import { itemKinds, poseFor, reactionSpec, type ItemKind } from '../src/item-core'
import { lintProps, nearTape } from '../src/arena-signal'
import { makeSoapbox } from '../src/soapbox'
import { cars } from '../src/cars'
import type { UnitPlan } from '../src/arena-town-plan'
import type { Car, Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const frame=1/60

// A town round whose countdown is over. Cars stay where a test parks them:
// only the item clock runs, unless the test advances the round itself.
function town(roster:Car['id'][]=['cx30']) {
  const round=new ArenaRound(roster,'town')
  round.tick=arenaReady*arenaRate+1
  return round
}
function park(round:ArenaRound, slot:number, x:number, z:number, yaw:number) {
  const d=round.field[slot]
  d.x=x; d.z=z; d.yaw=yaw; d.vx=d.vz=d.spin=0
}
// Every other car leaves play, so only the seats a test uses aim or are hit.
function only(round:ArenaRound, ...slots:number[]) {
  for(const d of round.field) if(!slots.includes(d.slot)) d.outUntil=999
}
function run(round:ArenaRound, items:ArenaItems, seconds:number, press:(t:number)=>Drive=()=>idle, until?:()=>boolean) {
  const frames=Math.round(seconds/frame)
  for(let i=0;i<frames;i++) {
    items.drive(0,press(i*frame))
    round.tick+=arenaRate*frame
    items.step(frame)
    if(until?.()) return true
  }
  return false
}
const overlaps=(u:UnitPlan, x:number, z:number, r:number)=>{
  const cx=Math.max(u.x-u.w/2,Math.min(x,u.x+u.w/2)), cz=Math.max(u.z-u.d/2,Math.min(z,u.z+u.d/2))
  return (x-cx)**2+(z-cz)**2<r*r
}
const toSegment=(px:number, pz:number, ax:number, az:number, bx:number, bz:number)=>{
  const sx=bx-ax, sz=bz-az, l=sx*sx+sz*sz, u=l>0 ? Math.max(0,Math.min(1,((px-ax)*sx+(pz-az)*sz)/l)) : 0
  return Math.hypot(px-ax-sx*u,pz-az-sz*u)
}
const yawTo=(dx:number, dz:number)=>Math.atan2(dx,-dz)
// A car pose length metres from a ground-floor unit, facing it, with no
// solid and no other site's unit near the line between.
function laneTo(round:ArenaRound, length=15) {
  const town=round.town!, units=town.breakables.units
  for(let i=0;i<units.length;i++) {
    const u=units[i]
    if(u.level!==0) continue
    for(let k=0;k<36;k++) {
      const a=k*Math.PI/18, dx=Math.sin(a), dz=-Math.cos(a), x=u.x-dx*length, z=u.z-dz*length
      if(!town.world.free(x,z,2.5) || town.world.ray(x,z,dx,dz,length)) continue
      if(units.some(v=>v.site!==u.site && toSegment(v.x,v.z,x,z,u.x,u.z)<Math.max(v.w,v.d)/2+2.5)) continue
      return {unit:i,x,z,yaw:yawTo(dx,dz)}
    }
  }
  throw Error('no clear lane to a crate')
}
// A pose facing a solid within reach, with no unit near the line.
function laneToSolid(round:ArenaRound) {
  const town=round.town!, units=town.breakables.units
  for(let x=-34;x<=34;x+=2) for(let z=-34;z<=34;z+=2) for(let k=0;k<16;k++) {
    const a=k*Math.PI/8, dx=Math.sin(a), dz=-Math.cos(a)
    if(!town.world.free(x,z,2.5)) continue
    const hit=town.world.ray(x,z,dx,dz,40)
    if(!hit || hit.distance<8) continue
    const end={x:x+dx*hit.distance,z:z+dz*hit.distance}
    if(units.some(v=>toSegment(v.x,v.z,x,z,end.x,end.z)<Math.max(v.w,v.d)/2+5)) continue
    return {x,z,yaw:yawTo(dx,dz),hit:end}
  }
  throw Error('no clear lane to a solid')
}
// Two free points length metres apart with nothing between or near them.
function openLane(round:ArenaRound, length=15) {
  const town=round.town!, units=town.breakables.units
  for(let x=-30;x<=30;x+=2) for(let z=-30;z<=30;z+=2) for(let k=0;k<16;k++) {
    const a=k*Math.PI/8, dx=Math.sin(a), dz=-Math.cos(a), bx=x+dx*length, bz=z+dz*length
    if(!town.world.free(x,z,3) || !town.world.free(bx,bz,3) || town.world.ray(x,z,dx,dz,length)) continue
    if(units.some(v=>toSegment(v.x,v.z,x,z,bx,bz)<Math.max(v.w,v.d)/2+4)) continue
    return {from:{x,z},to:{x:bx,z:bz},yaw:yawTo(dx,dz)}
  }
  throw Error('no open lane')
}
// A hit does not throw a car straight: its reaction curves the flight up to
// about 0.42 m sideways per metre along (the A8 flights reach 30.5 m along
// and 11.3 m aside). Half width of the fan a long lane keeps clear, by metres along.
const laneFan=(along:number)=>2.5+.4*Math.max(0,along)
// Could a thrown car of this radius at x/z meet anything but the open deck:
// a solid or the wall, a raised surface (a ramp's flank, the mound, the loft,
// the turntable, a quarter-pipe), a boost or spring pad, or the loop?
function setPiece(world:ArenaWorld, x:number, z:number, r:number) {
  if(!world.free(x,z,r) || world.surfaces.some(s=>penetration(s.shape,x,z,r))) return true
  if(world.pads.some(p=>penetration({kind:'box',x:p.x,z:p.z,hx:p.hx,hz:p.hz,yaw:p.yaw,height:0},x,z,r))) return true
  for(let k=0;k<=24;k++) {
    const p=loopPoint(world.loop,k*Math.PI/12)
    if(Math.hypot(p.x-x,p.z-z)<loopLane+r) return true
  }
  return false
}
// A lane two cars wide either side with no solid and no unit near it for length
// metres, and the whole fan of a hit's flight along it on the open deck, clear
// of every set-piece: room for the longest flight a hit throws.
function longLane(round:ArenaRound, length:number) {
  const town=round.town!, units=town.breakables.units
  for(let x=-36;x<=36;x+=2) for(let z=-36;z<=36;z+=2) for(let k=0;k<32;k++) {
    const a=k*Math.PI/16, dx=Math.sin(a), dz=-Math.cos(a)
    if(!town.world.free(x,z,3)) continue
    if([-5,-2.5,0,2.5,5].some(side=>town.world.ray(x-dz*side,z+dx*side,dx,dz,length))) continue
    if(units.some(v=>toSegment(v.x,v.z,x,z,x+dx*length,z+dz*length)<Math.max(v.w,v.d)/2+5)) continue
    let open=true
    for(let s=0;s<=length && open;s++) for(let o=-laneFan(s);o<=laneFan(s)+1e-9 && open;o++) {
      if(setPiece(town.world,x+dx*s-dz*o,z+dz*s+dx*o,1.3)) open=false
    }
    if(open) return {from:{x,z},dx,dz,yaw:yawTo(dx,dz),length}
  }
  throw Error('no long open lane')
}
function holding(round:ArenaRound, items:ArenaItems, seat=0) {
  const state=items.deck.states[seat]
  assert.ok(run(round,items,4,undefined,()=>!!state.held && state.rolling<=0),'the seat draws and reveals a prize')
  return state
}
// Inside the octagon's inner wall faces, by margin metres.
const inside=(x:number, z:number, margin=0)=>{
  for(let n=0;n<8;n++) {
    const w=wallNormal(n)
    if(x*w.x+z*w.z>townPlan.apothem-margin+1e-6) return false
  }
  return true
}
const press=(at:number)=>(t:number)=>({...idle,item:t>=at && t<at+frame*1.5})
const options=(o:Partial<ArenaItemsOptions>):ArenaItemsOptions=>({humans:[0],pickups:true,...o})

test('every shared item kind has an arena effect or a named exclusion',()=>{
  for(const kind of itemKinds) {
    const row=arenaItemEffects[kind]
    assert.ok(row,kind+' has a row')
    if(row.deal) {
      assert.ok(row.does.length>10,kind+' says what it does')
      for(const entry of row.entries) assert.equal(typeof ArenaRound.prototype[entry],'function',kind+' uses '+entry)
    } else assert.ok(row.exclusion.length>10,kind+' names why it is not dealt')
  }
  assert.deepEqual(Object.keys(arenaItemEffects).sort(),[...itemKinds].sort())
  assert.deepEqual([...arenaItemDeck].sort(),[...arenaDeck].sort(),'the deck deals exactly what DeckItems supports')
  assert.doesNotThrow(()=>new ArenaItems(town(),options({})))
})

test('a blast breaks every standing breakable in its radius and no solid',()=>{
  const round=town(), townField=round.town!, lane=laneTo(round)
  park(round,0,lane.x,lane.z,lane.yaw)
  only(round,0)
  const items=new ArenaItems(round,options({deck:['bazooka'],sites:[{x:lane.x,z:lane.z,drop:'ground',respawn:999}]}))
  const solids=JSON.stringify(townField.world)
  holding(round,items)
  const standing=townField.breakables.units.map((_,i)=>townField.breakables.standing(i))
  const from=townField.breakables.events.head
  run(round,items,1.5,press(0))
  const blast=items.events.find(e=>e.type==='blast')
  assert.ok(blast && blast.type==='blast')
  assert.ok(blast.broken>0,'the rocket burst on the crates it was aimed at')
  townField.breakables.units.forEach((u,i)=>{
    if(standing[i] && overlaps(u,blast.x,blast.z,blast.radius)) assert.ok(!townField.breakables.standing(i),'unit '+i+' in the radius breaks')
  })
  for(const e of townField.breakables.events.since(from)) if(e.kind==='break' && e.cause==='blast') {
    assert.ok(overlaps(townField.breakables.units[e.unit],blast.x,blast.z,blast.radius),'a blast break lies in the radius')
  }
  assert.equal(JSON.stringify(townField.world),solids,'no solid changed')
  assert.equal(townField.hits.length,0)
  assert.ok(round.field[0].units>0,'the shooter is credited')
})

test('a rocket bursts on the first solid in its path, never through it',()=>{
  const round=town(), lane=laneToSolid(round)
  park(round,0,lane.x,lane.z,lane.yaw)
  only(round,0)
  const items=new ArenaItems(round,options({deck:['bazooka'],sites:[{x:lane.x,z:lane.z,drop:'ground',respawn:999}]}))
  const solids=JSON.stringify(round.town!.world)
  holding(round,items)
  run(round,items,1.5,press(0))
  const blast=items.events.find(e=>e.type==='blast')
  assert.ok(blast && blast.type==='blast')
  assert.ok(Math.hypot(blast.x-lane.hit.x,blast.z-lane.hit.z)<.05,'it bursts where the line meets the solid')
  assert.equal(blast.broken,0)
  assert.equal(JSON.stringify(round.town!.world),solids)
})

test('A8: after 100 hits cars move, stay whole and upright, and control is back within 1.5 s',()=>{
  const round=town(['massey-max'])
  only(round,0,3)
  const items=new ArenaItems(round,options({pickups:false}))
  // A long open lane, so each hit's flight meets no solid or set-piece that
  // would spin or relaunch the car; the hitter stands behind, so the hit
  // throws along it.
  const lane=longLane(round,31), ux=lane.dx, uz=lane.dz
  const still=round.field.map(()=>idle)
  const kinds:ItemKind[]=['bazooka','homing','mine','shockwave','gatling']
  const strengths=[1,.7,.4,.15]
  const car=cars.find(c=>c.id==='cx30')!
  const toy=makeSoapbox(car,{portrait:null})
  const shape=(root:T.Object3D)=>{
    const out:string[]=[]
    root.traverse(o=>{
      const mesh=o as T.Mesh
      out.push([o.name,o.type,o.children.length,mesh.geometry?.uuid ?? '',
        Array.isArray(mesh.material) ? mesh.material.map(m=>m.uuid).join() : mesh.material?.uuid ?? ''].join('|'))
    })
    return out.join('\n')
  }
  const before=shape(toy.root)
  for(let i=0;i<100;i++) {
    for(const slot of [0,3]) {
      const d=round.field[slot], owner=slot===0 ? 1 : 2
      round.field[slot===0 ? 3 : 0].outUntil=999
      d.outUntil=0
      park(round,slot,lane.from.x,lane.from.z,lane.yaw)
      park(round,owner,lane.from.x-ux*6,lane.from.z-uz*6,lane.yaw)
      const kind=kinds[i%kinds.length], strength=strengths[i%strengths.length]
      items.take({type:'carHit',victim:slot,owner,kind,strength})
      assert.ok(Math.hypot(d.vx,d.vz)>.5,'the hit moves the car')
      const mark=items.reactions[slot]!
      assert.ok(mark)
      assert.ok(reactionSpec[mark.kind].pose<=1.5)
      assert.equal(mark.pose,poseFor(kind,mark.kind,slot===0),'a Massey keeps its driver upright (exposed seat)')
      for(let t=0;t<=1.5;t+=.05) {
        toy.root.position.set(0,0,0)
        toy.root.rotation.set(0,.3,0)
        applyArenaPose(toy.root,mark,t,i,true,round.field[slot].car.id)
        if(slot===0) {
          const up=new T.Vector3(0,1,0).applyQuaternion(toy.root.quaternion)
          assert.ok(up.y>=Math.cos(12*Math.PI/180)-1e-9,'an exposed driver is never rolled past 12 degrees')
        }
      }
      toy.root.position.set(0,0,0)
      toy.root.rotation.set(0,.3,0)
      assert.equal(applyArenaPose(toy.root,mark,1.5,i,true,car.id),false,'upright and at rest by 1.5 s')
      toy.hit(1,i%2 ? 1 : -1)
      toy.update(frame,5,true)
      // Play the round on for 1.5 s and read the car itself.
      const mine=()=>round.town!.hits.filter(h=>h.slot===slot).length
      const start=round.time, solids=mine(), seen=round.town!.hits.at(-1)?.id ?? 0
      // Every seat on idle controls, so no bot's own trick spins the car.
      for(let t=0;t<1.5-1e-9;t+=frame) {
        round.advance(frame,still)
        items.step(frame)
        // The fixture's own premise: the flight stays inside the fan longLane cleared.
        const along=(d.x-lane.from.x)*ux+(d.z-lane.from.z)*uz, aside=(d.z-lane.from.z)*ux-(d.x-lane.from.x)*uz
        assert.ok(along>=-2.5 && along<=lane.length && Math.abs(aside)<=laneFan(along),
          'hit '+i+' ('+kind+' '+strength+') throws the car out of the cleared lane: '+along.toFixed(1)+' m along, '+aside.toFixed(1)+' m aside')
      }
      assert.ok(round.time-start>=1.5-1e-6)
      assert.equal(mine(),solids,'the lane is open: no solid or set-piece hit spins the car again: '
        +round.town!.hits.filter(h=>h.id>seen && h.slot===slot).map(h=>h.solid).join())
      assert.ok(d.shoveUntil<=round.time,'grip and steering are back within 1.5 s')
      assert.ok(Math.abs(d.spin)<.05,'the spin has settled within 1.5 s: '+d.spin)
      round.tick=arenaReady*arenaRate+1
    }
  }
  assert.equal(shape(toy.root),before,'no part detaches, deforms or is added')
  run(round,items,3)
  assert.equal(items.reactions[0],null,'nothing is drawn over the car after 3 s')
})

test('bots spare a just-hit human for 3 s, in the shipped assisted seat',()=>{
  // A person's seat is assisted: a bot fires at it on its seeded share of
  // opportunities, and a projectile hits it only after a full second's
  // warning. A gatling pelts without a warning, so a bot behind the person
  // with a gatling and a fresh prize every second hits on some seeds.
  let checked=0
  for(let seed=0;seed<40 && checked<3;seed++) {
    const round=town(), lane=openLane(round,10)
    const place=()=>{
      park(round,0,lane.to.x,lane.to.z,lane.yaw)
      park(round,1,lane.from.x,lane.from.z,lane.yaw)
    }
    place()
    only(round,0,1)
    const items=new ArenaItems(round,options({seed,deck:['gatling'],sites:[{...lane.from,drop:'ground',respawn:1}]}))
    const log:{type:string, at:number, owner:number, victim?:number}[]=[]
    let seen=0
    run(round,items,20,undefined,()=>{
      for(const e of items.events) if(e.id>seen) {
        seen=e.id
        log.push({type:e.type,at:e.at,owner:e.owner,victim:e.type==='carHit' ? e.victim : undefined})
      }
      place()
      return false
    })
    const hit=log.find(e=>e.type==='carHit' && e.victim===0 && e.owner===1)
    if(!hit) continue
    checked++
    const again=log.find(e=>e.owner===1 && e.at>hit.at+1e-9 && (e.type==='shot' || (e.type==='carHit' && e.victim===0)))
    assert.ok(again,'seed '+seed+': the bot fires again once the spare is over')
    assert.ok(again.at>=hit.at+3-1e-9,'seed '+seed+': nothing from the bot inside 3 s of the hit ('+(again.at-hit.at).toFixed(2)+' s)')
  }
  assert.ok(checked>0,'some seed has the bot hit the person')
})

test('use is the circuit Use item binding and the reveal never takes control away',()=>{
  const round=town(), d=round.field[0]
  park(round,0,0,-12,0)
  only(round,0)
  const items=new ArenaItems(round,options({deck:['turbo'],sites:[{x:0,z:-12,drop:'ground',respawn:999}]}))
  const state=items.deck.states[0]
  run(round,items,1,undefined,()=>!!state.held)
  assert.ok(state.rolling>0,'the reveal is rolling')
  const steering:Drive={...idle,steer:-.7,throttle:1,brake:0,handbrake:true}
  const shove=d.shoveUntil
  while(state.rolling>0) {
    assert.equal(items.drive(0,steering),steering,'the reveal leaves every control as the player set it')
    run(round,items,frame)
  }
  assert.equal(d.shoveUntil,shove)
  run(round,items,.5,()=>({...idle,shiftUp:true,shiftDown:true}))
  assert.equal(state.held,'turbo','the ring taps never use an item')
  run(round,items,.2,press(0))
  assert.equal(state.held,null)
  assert.ok(state.turbo>0,'Use item fires the held prize')
  const drive=items.drive(0,{...idle,steer:.4,throttle:1})
  assert.equal(drive.boost,true)
  assert.equal(drive.steer,.4)
  assert.equal(drive.throttle,1)
})

test('Bumps only removes pickups; with items on, a played round deals prizes',()=>{
  for(const pickups of [false,true]) {
    const round=new ArenaRound(['cx30'],'town')
    const items=new ArenaItems(round,options({pickups}))
    if(!pickups) assert.equal(items.deck.pickups.length,0)
    else assert.equal(items.deck.pickups.length,round.town!.plan.prizes.length)
    let draws=0
    const pad:Drive={...idle,throttle:1}
    for(let i=0;i<arenaReady/frame+60/frame;i++) {
      round.advance(frame,[items.drive(0,pad)])
      items.step(frame)
      draws=Math.max(draws,...items.deck.states.map(s=>s.draw))
    }
    if(pickups) assert.ok(draws>0,'bots and the player take prizes')
    else {
      assert.equal(draws,0)
      assert.equal(items.events.length,0)
      assert.equal(items.deck.pickups.length,0)
    }
  }
})

test('a ring round carries no items',()=>{
  const round=new ArenaRound(['cx30'])
  const items=new ArenaItems(round,options({}))
  const before=JSON.stringify(round.snapshot())
  round.tick=arenaReady*arenaRate+1
  run(round,items,3,press(0))
  assert.equal(items.events.length,0)
  assert.equal(items.deck.pickups.length,0)
  round.tick=JSON.parse(before).tick
  assert.equal(JSON.stringify(round.snapshot()),before)
})

test('A5 lint passes with the item art loaded',()=>{
  const declarations=arenaItemDeclarations()
  assert.ok(declarations.find(d=>d.id==='item projectiles and mounts')!.colours.length>4,'the item models were read')
  assert.deepEqual(lintProps(declarations),[])
  const recoloured=arenaIcon('<path fill="#ffc044"/><path fill="#ffcb16"/><path fill="#50dfff"/>')
  for(const c of recoloured.match(/#[0-9a-f]{6}/gi)!) assert.ok(!nearTape(c),c+' is clear of the tape')
})

test('a rocket fired with its nose at the wall or a thin solid bursts on it, inside the octagon',()=>{
  // Car centre this far from the east wall (x = apothem), facing it: under
  // the 2.4 m spawn offset the rocket starts beyond the wall.
  for(const gap of [1.2,1.6,2,2.3,2.6,3.5]) {
    const round=town(), x=townPlan.apothem-gap
    park(round,0,x,0,yawTo(1,0))
    only(round,0)
    const items=new ArenaItems(round,options({deck:['bazooka'],sites:[{x,z:0,drop:'ground',respawn:999}]}))
    holding(round,items)
    run(round,items,.6,press(0))
    const blast=items.events.find(e=>e.type==='blast')
    assert.ok(blast && blast.type==='blast','gap '+gap+': the rocket bursts')
    assert.ok(inside(blast.x,blast.z,-.01),'gap '+gap+': the blast at x='+blast.x.toFixed(2)+' is inside the wall')
    assert.ok(Math.abs(blast.x-townPlan.apothem)<.05,'gap '+gap+': it bursts on the wall')
  }
  // A thin solid closer than the spawn offset: a bollard 1.5 m ahead.
  const round=town(), bollard={x:-29.5,z:10}, car={x:-31,z:9}
  park(round,0,car.x,car.z,yawTo(bollard.x-car.x,bollard.z-car.z))
  only(round,0)
  const items=new ArenaItems(round,options({deck:['bazooka'],sites:[{...car,drop:'ground',respawn:999}]}))
  holding(round,items)
  run(round,items,.6,press(0))
  const blast=items.events.find(e=>e.type==='blast')
  assert.ok(blast && blast.type==='blast')
  assert.ok(Math.hypot(blast.x-bollard.x,blast.z-bollard.z)<.6,'it bursts on the bollard, not '+
    Math.hypot(blast.x-car.x,blast.z-car.z).toFixed(1)+' m away')
})

test('a mine lands inside the octagon, lobbed at the wall or dropped with the tail at it, and so does its reticle',()=>{
  const lob=town()
  park(lob,0,30,0,yawTo(1,0))
  only(lob,0)
  const thrower=new ArenaItems(lob,options({deck:['mine'],sites:[{x:30,z:0,drop:'ground',respawn:999}]}))
  holding(lob,thrower)
  const aim=thrower.reticle(0)
  assert.ok(aim && inside(aim.x,aim.z,.5),'the reticle stays on the deck: '+JSON.stringify(aim))
  run(lob,thrower,1.6,press(0))
  const lobbed=thrower.deck.shots.find(s=>s.kind==='mine')
  assert.ok(lobbed && lobbed.phase==='armed','the lob lands and arms')
  assert.ok(inside(lobbed.x,lobbed.z,.5),'the lobbed mine lies on the deck at x='+lobbed.x.toFixed(1))
  const drop=town(), x=townPlan.apothem-1.6
  park(drop,0,x,0,yawTo(-1,0))
  only(drop,0)
  const dropper=new ArenaItems(drop,options({deck:['mine'],sites:[{x,z:0,drop:'ground',respawn:999}]}))
  holding(drop,dropper)
  run(drop,dropper,frame*3,t=>({...idle,item:t<frame*1.5,itemBack:true}))
  const dropped=dropper.deck.shots.find(s=>s.kind==='mine')
  assert.ok(dropped,'the mine is dropped')
  assert.ok(inside(dropped.x,dropped.z,.5),'the dropped mine lies on the deck at x='+dropped.x.toFixed(1))
})

test("an assisted seat that never presses Use still fires its prize after the circuits' 4 s",()=>{
  assert.equal(arenaItemTuning.autoUse,itemTime.autoUse)
  const round=town()
  park(round,0,0,-12,0)
  only(round,0)
  const items=new ArenaItems(round,options({deck:['turbo'],sites:[{x:0,z:-12,drop:'ground',respawn:999}]}))
  const state=holding(round,items)
  run(round,items,itemTime.autoUse-.3)
  assert.equal(state.held,'turbo','the child has 4 s to choose')
  run(round,items,.5)
  assert.equal(state.held,null,'then the prize fires on its own')
  assert.ok(state.turbo>0)
  // An aimed prize waits for a car in the cone, then fires at it.
  const aimed=town(), lane=openLane(aimed)
  park(aimed,0,lane.from.x,lane.from.z,lane.yaw)
  park(aimed,1,lane.from.x*2-lane.to.x,lane.from.z*2-lane.to.z,lane.yaw)
  only(aimed,0,1)
  const rack=new ArenaItems(aimed,options({deck:['bazooka'],sites:[{...lane.from,drop:'ground',respawn:999}]}))
  const held=holding(aimed,rack)
  const hold=(seconds:number, ahead:boolean)=>run(aimed,rack,seconds,undefined,()=>{
    park(aimed,0,lane.from.x,lane.from.z,lane.yaw)
    if(ahead) park(aimed,1,lane.to.x,lane.to.z,lane.yaw)
    else park(aimed,1,lane.from.x*2-lane.to.x,lane.from.z*2-lane.to.z,lane.yaw)
    return false
  })
  hold(itemTime.autoUse+.5,false)
  assert.equal(held.held,'bazooka','no car in the cone: it waits')
  assert.equal(held.charges,3)
  hold(.4,true)
  assert.ok(rack.events.some(e=>e.type==='shot' && e.owner===0),'a car in the cone: it fires')
  // With no car ever in the cone, it fires anyway, so pickups keep coming.
  const lone=town()
  park(lone,0,0,-12,0)
  only(lone,0)
  const alone=new ArenaItems(lone,options({deck:['mine'],sites:[{x:0,z:-12,drop:'ground',respawn:999}]}))
  const mine=holding(lone,alone)
  run(lone,alone,arenaItemTuning.autoAnyway+.3)
  assert.equal(mine.held,null,'a prize never waits longer than '+arenaItemTuning.autoAnyway+' s')
})

test('a prize is heard from pickup to stamp, and its use, the turbo, the shield, a warning and an air drop sound',()=>{
  const listen=(round:ArenaRound, items:ArenaItems)=>{
    const heard:{at:number, kind:string, hz:number}[]=[]
    const sink:ItemSoundSink={chime:hz=>heard.push({at:round.time,kind:'chime',hz}),
      impact:(kind,intensity)=>{ assert.ok(intensity>0 && intensity<=1); heard.push({at:round.time,kind,hz:0}) }}
    const sounds=new ArenaItemSounds(items,round,0,sink)
    return {heard,tick:()=>{ sounds.update(true); return false }}
  }
  const between=<H extends {at:number, kind:string}>(heard:H[], from:number, to:number, kind?:string)=>
    heard.filter(h=>h.at>=from-1e-9 && h.at<to-1e-9 && (!kind || h.kind===kind))
  for(const kind of ['turbo','shield'] as const) {
    const round=town()
    park(round,0,0,-12,0)
    only(round,0)
    const items=new ArenaItems(round,options({deck:[kind],sites:[{x:0,z:-12,drop:'ground',respawn:999}]}))
    const {heard,tick}=listen(round,items), state=items.deck.states[0]
    let picked=NaN, stamped=NaN
    run(round,items,2.5,undefined,()=>{
      if(state.held && Number.isNaN(picked)) picked=round.time
      if(state.held && state.rolling<=0 && Number.isNaN(stamped)) stamped=round.time
      return tick()
    })
    assert.ok(between(heard,picked,picked+.1).length>=2,kind+': the pickup is heard')
    assert.ok(between(heard,picked+.1,stamped-.02,'chime').length>=5,kind+': the reel ticks')
    assert.ok(between(heard,stamped,stamped+.2).length>=3,kind+': the stamp is heard')
    const used=round.time
    run(round,items,.6,press(0),tick)
    assert.equal(state.held,null)
    assert.ok(between(heard,used,used+.6,'chime').length>=3,kind+': its use is heard')
    if(kind==='turbo') assert.ok(between(heard,used,used+.6,'boom').length>=1,'the turbo booms')
  }
  // A homing rocket at the player rings the warning bell, held prize or not.
  const round=town(), lane=openLane(round,25)
  park(round,0,lane.to.x,lane.to.z,lane.yaw)
  park(round,1,lane.from.x,lane.from.z,lane.yaw)
  only(round,0,1)
  // Unassisted, so the bot fires on its first chance.
  const items=new ArenaItems(round,options({assisted:false,deck:['homing'],sites:[{...lane.from,drop:'ground',respawn:999}]}))
  const {heard,tick}=listen(round,items)
  run(round,items,6,undefined,()=>{
    park(round,0,lane.to.x,lane.to.z,lane.yaw)
    park(round,1,lane.from.x,lane.from.z,lane.yaw)
    tick()
    return items.deck.states[0].warning>0
  })
  const warned=round.time
  run(round,items,.3,undefined,tick)
  assert.ok(between(heard,warned,warned+.3,'chime').length>=2,'the warning bell rings')
  // An air drop whistles for its 2 s fall, falling in pitch, and lands with a thump.
  const sky=town()
  park(sky,0,0,-12,0)
  only(sky,0)
  const drops=new ArenaItems(sky,options({deck:['turbo'],sites:[{x:10,z:-12,drop:'air',respawn:999}]}))
  const air=listen(sky,drops)
  run(sky,drops,2.4,undefined,air.tick)
  const whistle=between(air.heard,0,2,'chime')
  assert.ok(whistle.length>=4,'the drop whistles: '+whistle.length)
  for(let i=1;i<whistle.length;i++) assert.ok(whistle[i].hz<whistle[i-1].hz,'the whistle falls')
  assert.ok(between(air.heard,1.9,2.4,'landing').length>=1,'the drop lands with a thump')
})

test('gatling balls stop at the first solid, and the arena icons stay well clear of the tape',()=>{
  const round=town(), lane=laneToSolid(round)
  const items=new ArenaItems(round,options({}))
  const stop=items.reach(lane.x,lane.z,Math.sin(lane.yaw),-Math.cos(lane.yaw),35)
  assert.ok(Math.abs(stop-Math.hypot(lane.hit.x-lane.x,lane.hit.z-lane.z))<.05,'the stream stops on the solid')
  for(let time=0;time<3;time+=.013) for(let k=0;k<4;k++) assert.ok(ballAlong(time,k,stop)<=stop+1e-9)
  for(const c of iconClearance()) assert.ok(deltaE(c,tapeYellow)>=30,c+' is '+deltaE(c,tapeYellow).toFixed(1)+' from the tape')
})
