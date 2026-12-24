import assert from 'node:assert/strict'
import test from 'node:test'
import { itemBehaviours } from '../src/item-behaviours'
import { chickShot, eggShot, eggSize, eggTime } from '../src/item-egg'
import { elfSize, elfSmall, elfTime } from '../src/item-elf'
import { magnet, magnetShot } from '../src/item-crane'
import { holeShot } from '../src/item-geyser'
import { hoverPhase } from '../src/item-pursuit'
import { ramButts, ramShot } from '../src/item-ram'
import { running } from '../src/item-seam'
import { inFan, fan, puddleShot } from '../src/item-slurry'
import { backShot } from '../src/item-umbrella'
import { iron, ironShot } from '../src/item-waffle'
import { flightOf, isFlight, mercy } from '../src/item-flight'
import { RaceItems, type ItemEvent, type ItemKind, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120, brekka=racingTracks.find(t=>t.id==='brekka')!
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
interface Car {distance:number; lateral:number; speed:number; finished:null; toss?:number; ghost?:boolean; small?:number}
const car=(distance:number,lateral=0,speed=36):Car=>({distance,lateral,speed,finished:null})
interface Inside {use(index:number,dt:number):void; botReady():boolean; choices:{aimBack:boolean}[]}

// A few cars on the long straight at Brekka that hold their speed and their lane, while the items do what they do.
function road(cars:Car[], assisted:boolean|readonly boolean[]=false) {
  const items=new RaceItems(brekka,cars,'club',true,assisted), inside=items as unknown as Inside, told:ItemEvent[]=[]
  const speeds=cars.map(c=>c.speed)
  let seen=0
  inside.botReady=()=>false
  return {items,cars,told,
    fire(index:number, kind:ItemKind, back=false) {
      const s=items.states[index]
      s.held=kind;s.rolling=0
      inside.choices[index].aimBack=back
      inside.use(index,dt)
    },
    run(seconds:number, each?:(t:number)=>void) {
      for(let i=0;i<Math.round(seconds/dt);i++){
        each?.(i*dt)
        cars.forEach((c,k)=>{c.speed=speeds[k];c.distance+=c.speed*dt})
        items.step(dt,go)
        for(const shot of items.shots)assert.ok(itemBehaviours.forShot(shot.kind)!.validShot(shot),shot.kind+' would not pass the wire '+JSON.stringify(shot))
        for(const e of items.events)if(e.id>seen){seen=e.id;told.push({...e})}
      }
    },
    hits:(racer:number)=>told.filter(e=>e.kind==='hit' && e.racer===racer),
    shot:(kind:string)=>items.shots.find(s=>s.kind===kind) as ItemShot|undefined}
}

test('an egg bowls over the car in its lane, and what hatches goes after the next one',()=>{
  const r=road([car(160),car(200),car(262,1.4)])
  r.fire(0,'egg')
  const small=eggSize(r.shot(eggShot)!)
  r.run(1.2)
  const rolled=r.shot(eggShot)
  if(rolled)assert.ok(eggSize(rolled)>small,'it grows as it rolls')
  r.run(9)
  assert.equal(r.hits(1)[0]?.reaction,'flip')
  assert.ok(r.hits(2).length,'the small tractor got the next one')
  assert.equal(r.hits(2)[0].reaction,'bounce')
  assert.equal(r.hits(0).length,0)
  assert.equal(r.items.shots.length,0)
})

test('laid behind, an egg stands until somebody comes, and hatches by itself when nobody does',()=>{
  const r=road([car(200),car(150)])
  r.fire(0,'egg',true)
  assert.equal(r.shot(eggShot)!.speed,0)
  r.run(4)
  assert.equal(r.hits(1)[0]?.reaction,'flip')
  const alone=road([car(200)])
  alone.fire(0,'egg',true)
  alone.run(eggTime.laid+.1)
  assert.ok(alone.told.some(e=>e.kind==='blast' && e.item==='egg'))
  assert.ok(alone.shot(chickShot))
})

test('the muck spreader reaches whoever is behind in the fan, once each, and leaves three puddles',()=>{
  const r=road([car(200),car(192),car(181,6),car(215)])
  assert.ok(inFan({racers:r.cars,length:brekka.length} as never,0,1,fan.length)>=0)
  assert.equal(inFan({racers:r.cars,length:brekka.length} as never,0,2,fan.length),-1,'beside the fan')
  assert.equal(inFan({racers:r.cars,length:brekka.length} as never,0,3,fan.length),-1,'ahead of it')
  r.fire(0,'slurry')
  r.run(2.8)
  assert.equal(r.items.shots.filter(s=>s.kind===puddleShot).length+r.hits(1).filter(e=>e.reaction==='wobble').length>=2,true)
  assert.equal(r.hits(1).filter(e=>e.reaction==='spin').length,1)
  assert.equal(r.hits(2).length+r.hits(3).length+r.hits(0).length,0)
})

test('one puddle slides him, and then nothing touches him for three seconds',()=>{
  const r=road([car(260),car(210)])
  r.fire(0,'slurry')
  let slid=0, was=0
  r.run(5,()=>{const {slip}=r.items.states[1];if(slip>was)slid++;was=slip})
  assert.equal(slid,1,'the other puddles of the same load leave him alone')
  assert.deepEqual(r.hits(1).map(e=>e.reaction),['wobble'])
  assert.ok(mercy>=3)
})

test('the waffle iron bakes the car that stays under it, and only the road when it swerves',()=>{
  const still=road([car(160),car(200)])
  still.fire(0,'waffle')
  let flat=0, solid=0
  still.run(7,()=>{const c=still.cars[1], pose=still.items.states[1].reaction?.pose;if(pose==='waffle' && !c.toss)c.ghost ? flat++ : solid++})
  assert.ok(flat*dt>1.4 && solid<flat/2,'whoever follows goes over him while he is flat: '+flat+' and '+solid)
  assert.equal(still.cars[1].ghost,false,'and touches him again afterwards')
  assert.equal(still.hits(1)[0]?.item,'waffle')
  assert.equal(still.told.filter(e=>e.kind==='warning' && e.racer===1).length,1,'he is warned')
  const swerves=road([car(160),car(200)])
  swerves.fire(0,'waffle')
  swerves.run(7,()=>{
    const shot=swerves.shot(ironShot)
    if(shot && hoverPhase(iron,shot.life)==='lock')swerves.cars[1].lateral+=9*dt
  })
  assert.equal(swerves.hits(1).length,0,'a car that dives out from under it goes free')
  assert.ok(swerves.told.some(e=>e.kind==='warning'))
})

test('the magnet holds its catch in the air, and the others drive through below',()=>{
  const r=road([car(160),car(196),car(150)])
  r.fire(0,'crane')
  let top=0
  r.run(8,()=>{top=Math.max(top,r.cars[1].toss ?? 0)})
  assert.equal(r.hits(1)[0]?.item,'crane')
  assert.ok(top>3,'lifted '+top)
  assert.ok(magnet.after>1 && !r.shot(magnetShot))
  assert.equal(r.items.states[1].reaction,null,'and it stands again')
})

test('a magnet that misses flies on alone, and a guard does not slide on muck',()=>{
  const r=road([car(160),car(196)])
  r.fire(0,'crane')
  r.run(8,()=>{
    const shot=r.shot(magnetShot)
    if(shot && hoverPhase(magnet,shot.life)==='lock')r.cars[1].lateral+=30*dt
    if(shot && hoverPhase(magnet,shot.life)==='after' && shot.life<magnet.after-.05)assert.equal(shot.target,-1,'it holds nobody')
  })
  assert.equal(r.hits(1).length,0)
  // Whoever comes after the spreader drives into the first puddle.
  const first=(guarded:boolean)=>{
    const wet=road([car(200),car(160)])
    if(guarded)wet.fire(1,'balloon')
    wet.fire(0,'slurry')
    let told:string|undefined, slip=0
    wet.run(6,()=>{
      const met=wet.told.find(e=>e.racer===1 && (e.kind==='hit' || e.kind==='block'))
      if(met && !told){told=met.kind;slip=wet.items.states[1].slip}
    })
    return {told,slip}
  }
  const bare=first(false), kept=first(true)
  assert.ok(bare.told==='hit' && bare.slip>.5,JSON.stringify(bare))
  assert.deepEqual(kept,{told:'block',slip:0})
})

test('the ram butts one after the other and then runs off',()=>{
  const r=road([car(160),car(200),car(250),car(300)])
  r.fire(0,'ram')
  assert.equal(r.shot(ramShot)!.rank,ramButts)
  r.run(9)
  assert.deepEqual([1,2,3].map(i=>r.hits(i).length),[1,1,0])
  assert.equal(r.items.shots.length,0)
})

test('nothing gets through the jumper, and who drives into it is thrown off',()=>{
  const r=road([car(200),car(160),car(203,1.8)])
  r.fire(0,'jumper')
  r.fire(1,'homing')
  r.run(3)
  assert.equal(r.hits(0).length,0)
  assert.equal(r.hits(2)[0]?.reaction,'bounce')
  assert.ok(r.items.states[0].turbo>0 || r.told.some(e=>e.item==='jumper' && e.kind==='blast'))
  r.run(4)
  assert.equal(running(r.items.states[0],'jumper'),undefined)
})

test('the umbrella sends home what comes from behind and is no use in front',()=>{
  const r=road([car(200),car(160)])
  r.fire(0,'umbrella')
  r.run(.2)
  r.fire(1,'homing')
  r.run(6)
  assert.equal(r.hits(0).length,0)
  assert.ok(r.told.some(e=>e.kind==='block' && e.racer===0 && e.item==='umbrella'))
  assert.equal(r.hits(1)[0]?.item,'umbrella',backShot+' came back to him')
  const front=road([car(200),car(240)])
  front.fire(0,'umbrella')
  front.fire(1,'mine',true)
  front.run(4)
  assert.ok(front.hits(0).length,'a mine in the road does not care about umbrellas')
})

test('the balloon takes one hit for the car, with a bang, and then it is gone',()=>{
  const r=road([car(200),car(160),car(203,3)])
  r.fire(0,'balloon')
  r.run(.2)
  r.fire(1,'homing')
  r.run(4)
  assert.equal(r.hits(0).length,0)
  assert.equal(running(r.items.states[0],'balloon'),undefined)
  assert.ok(r.told.some(e=>e.kind==='blast' && e.item==='balloon'))
  assert.equal(r.hits(2)[0]?.reaction,'bounce','and whoever drives beside him is blown aside')
  r.cars[2].distance=900
  r.run(1)
  r.fire(1,'homing')
  r.run(5)
  assert.equal(r.hits(0).length,1,'the next one is his own')
})

test('elf size slips under everybody and empties their pockets, but never a small driver\'s',()=>{
  for(const child of [false,true]){
    const r=road([car(150),car(160,0,30),car(175,1,30)],[false,child,false])
    r.items.states[1].held='turbo';r.items.states[2].held='mine'
    r.fire(0,'elf')
    r.run(.6)
    assert.equal(r.cars[0].ghost,true)
    assert.ok(Math.abs(r.cars[0].small!-elfSmall)<1e-9)
    r.run(5)
    assert.equal(r.cars[0].ghost,false)
    assert.equal(r.cars[0].small,1)
    assert.equal(r.items.states[1].held,child ? 'turbo' : null)
    assert.equal(r.hits(0).length+r.hits(1).length+r.hits(2).length,0)
  }
  assert.equal(elfSize(undefined),1)
  assert.equal(elfSize({left:elfTime.away,level:1}),1)
})

test('the hot spring shoots him up at once and boils on for whoever follows',()=>{
  const r=road([car(200),car(150)])
  r.fire(0,'geyser')
  assert.equal(r.items.states[0].reaction?.pose,'soar')
  let top=0
  r.run(3,()=>{top=Math.max(top,r.cars[0].toss ?? 0)})
  assert.ok(top>8,'as high as a house: '+top)
  assert.ok(r.told.every(e=>!(e.kind==='hit' && e.racer===0)))
  assert.ok(r.hits(1).length,holeShot+' got the one behind')
})

test('every hit of a farm weapon is a real flight or a wobble',()=>{
  for(const kind of ['egg','waffle','crane','ram'] as const){
    const r=road([car(160),car(200)])
    r.fire(0,kind)
    let mark
    r.run(8,()=>{mark ??= r.items.states[1].reaction ?? undefined})
    assert.ok(mark,kind+' reached him')
    assert.ok(isFlight((mark as {pose:string}).pose) && flightOf(mark as never),kind)
  }
})
