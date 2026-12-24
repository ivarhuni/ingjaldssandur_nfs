import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, Group, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3, type InstancedBufferGeometry, type InstancedMesh, type Mesh, type ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { setLanguage } from '../src/i18n'
import { blastRadius, itemHint, itemName } from '../src/item-core'
import { itemBehaviours } from '../src/item-behaviours'
import { rocketBehaviours, rocketShots, rocketTime, homingRange, rocketSpeed } from '../src/item-rocket'
import { bazookaShow, homingShow, rocketHaze, rocketShowCaps, rocketShows, rocketThread, trailLife, trailSpacing, trailTint } from '../src/item-rocket-show'
import type { ShowLayer } from '../src/item-show'
import { readPowers, validPowers } from '../src/network-powers'
import { threadRoom } from '../src/smoke-thread'
import { Race } from '../src/race'
import { itemTime, practiceItemKinds, RaceItems, type ItemDriver, type ItemEvent, type ItemShot } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { withOpenSides } from '../src/open-track'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { onRoster, onTodaysDeck } from './item-roster'

const dt=1/120
const brekka=withOpenSides(racingTracks.find(t=>t.id==='brekka')!,false)
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
type Car=ItemDriver & {steer:number}
const driver=(distance=160,lateral=0,speed=36):Car=>({distance,lateral,speed,finished:null,steer:0})
const rockets=<T>(run:()=>T)=>onRoster(rocketBehaviours,rocketShows,run)
const shot=(kind:string,owner:number,distance:number,extra:Partial<ItemShot>={}):ItemShot=>
  ({kind,owner,target:-1,distance,lateral:0,speed:rocketSpeed(36),sideSpeed:0,life:rocketTime.life,...extra})
const internals=(items:RaceItems)=>items as unknown as {
  choices:{delay:number,baleRest:number}[], edgeAt(distance:number):number, launch(shot:ItemShot):void}
// Steps the race with its cars driving on at their own speed.
function drive(items:RaceItems, cars:Car[], ticks:number, input:Drive=go, until?:()=>boolean) {
  for(let i=0;i<ticks;i++){
    for(const car of cars)car.distance+=car.speed*dt
    items.step(dt,input)
    if(until?.())return i
  }
  return ticks
}
const events=(items:RaceItems, kind:ItemEvent['kind'])=>items.events.filter(e=>e.kind===kind)

test('the Basúka holds three rockets and fires them at least 0.25 s apart',()=>rockets(()=>{
  assert.equal(itemBehaviours.get('bazooka')?.charges,3)
  const cars=[driver(160),driver(1200)]
  const items=new RaceItems(brekka,cars)
  Object.assign(items.states[0],{held:'bazooka',charges:3})
  const fired:number[]=[]
  let seen=0
  for(let i=0;i<240;i++){
    items.step(dt,i%2 ? go : press)
    for(const e of items.events)if(e.id>seen){seen=e.id;if(e.kind==='use' && e.racer===0)fired.push(i*dt)}
  }
  assert.equal(fired.length,3)
  for(let i=1;i<fired.length;i++)assert.ok(fired[i]-fired[i-1]>=rocketTime.spacing-1e-9,String(fired))
  assert.equal(items.states[0].held,null)
  assert.deepEqual(items.shots.map(s=>s.kind),[rocketShots.bazooka,rocketShots.bazooka,rocketShots.bazooka])
  // Back fires behind at a fixed speed.
  Object.assign(items.states[0],{held:'bazooka',charges:0})
  items.step(dt,{...press,itemBack:true})
  const rear=items.shots.at(-1)!
  assert.ok(rear.speed<0 && rear.distance<cars[0].distance,JSON.stringify(rear))
}))

test('a straight rocket flips a car near its centre line and spins one off it, with one blast each',()=>rockets(()=>{
  for(const [lateral,expected] of [[.5,'flip'],[1.5,'spin']] as const){
    const cars=[driver(100),driver(130,lateral,0)]
    const items=new RaceItems(brekka,cars)
    internals(items).launch(shot(rocketShots.bazooka,0,102.4))
    drive(items,cars,120,go,()=>!items.shots.length)
    const [blast]=events(items,'blast'), [hit]=events(items,'hit')
    assert.equal(blast?.item,'bazooka')
    assert.equal(blast.radius,blastRadius('bazooka'))
    assert.ok(blast.id<hit.id)
    assert.equal(hit.racer,1)
    assert.equal(hit.reaction,expected,String(lateral))
  }
  // An assisted target is spun instead of flipped.
  const cars=[driver(100),driver(130,0,0)]
  const items=new RaceItems(brekka,cars,'club',true,[false,true])
  internals(items).launch(shot(rocketShots.bazooka,0,102.4))
  drive(items,cars,120,go,()=>!items.shots.length)
  assert.equal(events(items,'hit')[0]?.reaction,'spin')
}))

test('a rocket bursts on the road edge and bounces only the cars within 2.5 m',()=>rockets(()=>{
  const items=new RaceItems(brekka,[driver(0),driver(0),driver(0),driver(0)])
  const at=500, edge=internals(items).edgeAt(at)
  const cars=[driver(100),driver(at+1,edge-1.5,0),driver(at+1,-edge+1,0),driver(at+4,edge,0)]
  const live=new RaceItems(brekka,cars)
  internals(live).launch(shot(rocketShots.bazooka,0,at,{lateral:edge-.01,sideSpeed:10,speed:100}))
  live.step(dt,go)
  assert.equal(live.shots.length,0)
  const [blast]=events(live,'blast')
  assert.ok(Math.abs(blast.lateral-edge)<.01,String(blast.lateral))
  const hits=events(live,'hit')
  assert.deepEqual(hits.map(e=>[e.racer,e.reaction]),[[1,'bounce']])
}))

test('two projectiles that meet burst together, harming no car',()=>rockets(()=>{
  const cars=[driver(100),driver(400),driver(1500,6),driver(1500,-6)]
  const items=new RaceItems(brekka,cars)
  internals(items).launch(shot(rocketShots.bazooka,0,900,{speed:100}))
  internals(items).launch(shot(rocketShots.bazooka,1,960,{speed:-45,lateral:.6}))
  for(let i=0;i<120 && items.shots.length;i++)items.step(dt,go)
  assert.equal(items.shots.length,0)
  assert.equal(events(items,'blast').length,1)
  assert.equal(events(items,'hit').length+events(items,'block').length,0)
  // A slick on the road is not a projectile.
  const slick=new RaceItems(brekka,cars)
  ;(slick.shots as ItemShot[]).push({kind:'oil',owner:1,target:-1,distance:950,lateral:0,speed:0,sideSpeed:0,life:9})
  internals(slick).launch(shot(rocketShots.bazooka,0,900,{speed:100}))
  for(let i=0;i<120;i++)slick.step(dt,go)
  assert.equal(events(slick,'blast').length,0)
}))

test('a rocket at the end of its life pops harmlessly',()=>rockets(()=>{
  const cars=[driver(100),driver(1000.5,0,0)]
  const items=new RaceItems(brekka,cars)
  // It would reach the car a tick after its life ends.
  internals(items).launch(shot(rocketShots.bazooka,0,1000.5-2.25-100*3*dt,{speed:100,life:2.5*dt}))
  for(let i=0;i<8;i++)items.step(dt,go)
  assert.equal(items.shots.length,0)
  assert.equal(events(items,'hit').length+events(items,'blast').length,0)
}))

// The same chase on today's bale and the homing rocket, both past their
// launch hop: speeds, lines, warnings and the car they reach match tick
// for tick, also when a third car cuts in ahead of the target.
function chase(kind:'bale'|'homing.rocket', cutIn:boolean) {
  const cars=[driver(100),driver(190,1.2,30),driver(175,-5,33)]
  const items=new RaceItems(brekka,cars,'club')
  const life=kind==='bale' ? 6.4-.55 : rocketTime.homingLife-rocketTime.homingLaunch
  ;(items.shots as ItemShot[]).push({kind,owner:0,target:1,distance:102.4,lateral:0,speed:56,sideSpeed:0,life,id:1})
  const path:string[]=[]
  let struck=-1
  for(let i=0;i<600 && items.shots.length;i++){
    if(cutIn && i>=60)cars[2].lateral=Math.min(cars[1].lateral,cars[2].lateral+8*dt)
    for(const car of cars)car.distance+=car.speed*dt
    items.step(dt,go)
    const s=items.shots[0]
    if(s)path.push([s.distance,s.lateral,s.speed,s.target].map(v=>v.toFixed(6)).join(' '))
    for(const e of items.events)if(e.kind==='hit')struck=e.racer
  }
  return {path,struck,warned:items.events.filter(e=>e.kind==='warning').map(e=>e.racer)}
}
test('the homing rocket keeps the bale\'s chase, commit and cut-in maths',()=>{
  for(const cutIn of [false,true]){
    const bale=onTodaysDeck(()=>chase('bale',cutIn)), rocket=rockets(()=>chase('homing.rocket',cutIn))
    assert.ok(bale.path.length>20)
    assert.deepEqual(rocket.path,bale.path)
    assert.equal(rocket.struck,bale.struck)
    assert.ok(rocket.struck>=0)
    if(cutIn)assert.equal(rocket.struck,2)
  }
})

test('a homing rocket warns only its target and flips it with one blast',()=>rockets(()=>{
  const cars=[driver(100),driver(180,0,30),driver(260,4,30)]
  const items=new RaceItems(brekka,cars,'club')
  items.states[0].held='homing'
  items.step(dt,press)
  assert.equal(items.shots[0]?.kind,rocketShots.homing)
  assert.equal(items.shots[0].target,1)
  const warned=new Set<number>(), seen=new Set<number>()
  let hit:ItemEvent|undefined
  drive(items,cars,900,go,()=>{
    for(const e of items.events){
      if(seen.has(e.id))continue
      seen.add(e.id)
      if(e.kind==='warning')warned.add(e.racer)
      if(e.kind==='hit')hit=e
    }
    return !!hit
  })
  assert.deepEqual([...warned],[1])
  assert.equal(hit?.racer,1)
  assert.equal(hit.reaction,'flip')
  assert.equal(items.events.filter(e=>e.kind==='blast' && e.item==='homing').length,1)
  // With no car ahead it flies on as a straight rocket.
  const alone=new RaceItems(brekka,[driver(100),driver(100-homingRange-50)])
  alone.states[0].held='homing'
  alone.step(dt,press)
  assert.equal(alone.shots[0].target,-1)
}))

test('an assisted Rookie keeps its one second: a rocket shown for less is saved',()=>rockets(()=>{
  for(const [behind,saved] of [[40,true],[110,false]] as const){
    const cars=[driver(300,0,36),driver(1500)]
    const items=new RaceItems(brekka,cars,'rookie',true,true)
    internals(items).launch(shot(rocketShots.bazooka,1,300-behind,{speed:100}))
    drive(items,cars,300,go,()=>!items.shots.length)
    assert.equal(events(items,'block').length,saved ? 1 : 0,String(behind))
    assert.equal(events(items,'hit').length,saved ? 0 : 1,String(behind))
    if(!saved)assert.equal(events(items,'hit')[0].reaction,'spin')
  }
}))

// One bot holding a rocket with a car in its sights: does it fire?
function botFires(kind:'bazooka'|'homing', seed:number, setup:(items:RaceItems)=>void=()=>{}, assisted=false) {
  const cars=[driver(200,0,30),driver(160,0,30)]
  const items=new RaceItems(brekka,cars,'club',true,[assisted,false])
  items.setSeed(seed)
  items.states[1].held=kind
  setup(items)
  items.step(dt,go)
  return items.events.some(e=>e.kind==='use' && e.racer===1)
}
test('bots take 35 % of their chances at an assisted driver and never fire at a guarded or immune car',()=>rockets(()=>{
  for(const kind of ['bazooka','homing'] as const){
    assert.ok(botFires(kind,1),kind)
    let fired=0
    const tries=400
    for(let seed=0;seed<tries;seed++)if(botFires(kind,seed,()=>{},true))fired++
    assert.ok(Math.abs(fired/tries-.35)<.07,kind+' '+fired)
    assert.ok(!botFires(kind,1,items=>{items.states[0].shield=3}),kind+' shield')
    assert.ok(!botFires(kind,1,items=>{items.states[0].immune=1}),kind+' immune')
    assert.ok(!botFires(kind,1,items=>{items.states[0].held='shield'}),kind+' held guard')
  }
  // One roll per chance: a bot that let a child go holds fire while the
  // child stays in its sights.
  const cars=[driver(200,0,30),driver(160,0,30)]
  for(let seed=0;seed<40;seed++){
    const items=new RaceItems(brekka,cars,'club',true,[true,false])
    items.setSeed(seed)
    items.states[1].held='homing'
    items.step(dt,go)
    const first=items.events.some(e=>e.kind==='use')
    for(let i=0;i<60;i++)items.step(dt,go)
    if(!first)assert.ok(!items.events.some(e=>e.kind==='use'),String(seed))
  }
}))

test('the wire takes rocket and homing shots and refuses unknown kinds',()=>rockets(()=>{
  const cars=[driver(100),driver(900)]
  const items=new RaceItems(brekka,cars)
  internals(items).launch(shot(rocketShots.bazooka,0,200))
  internals(items).launch(shot(rocketShots.homing,1,800,{target:0,life:rocketTime.homingLife}))
  const frame=readPowers(items)
  assert.ok(validPowers(frame,2,items.gates,items.availableKinds))
  for(const kind of ['rocket','homing','bazooka.unknown','homing.missile','tyre'])
    assert.ok(!validPowers({...frame,shots:[{...frame.shots[0],kind}]},2,items.gates,items.availableKinds),kind)
  assert.ok(!validPowers({...frame,shots:[{...frame.shots[0],life:9}]},2,items.gates,items.availableKinds))
  // A detonation's blast event travels with its radius.
  cars[1].distance=203
  for(let i=0;i<10;i++)items.step(dt,go)
  const after=readPowers(items)
  assert.ok(after.events.some(e=>e.kind==='blast' && e.radius===4))
  assert.ok(validPowers(after,2,items.gates,items.availableKinds))
}))

test('circuits deal the rockets in place of the tyre and the bale; Training keeps both',()=>rockets(()=>{
  for(const t of racingTracks){
    const kinds=new RaceItems(t,[driver()]).availableKinds as readonly string[]
    assert.ok(kinds.includes('bazooka') && kinds.includes('homing'),t.id)
    assert.ok(!kinds.includes('tyre') && !kinds.includes('bale'),t.id)
  }
  const training=new RaceItems(brekka,[driver()],'club',true,false,undefined,[{distance:500,prize:'tyre'}])
  assert.deepEqual(training.availableKinds,practiceItemKinds)
}))

test('rocket names and hints fit the HUD in both languages',()=>{
  try {
    for(const kind of ['bazooka','homing'] as const){
      setLanguage('is')
      const is=[itemName(kind),itemHint(kind)]
      setLanguage('en')
      const en=[itemName(kind),itemHint(kind)]
      assert.notDeepEqual(is,en)
      for(const hint of [is[1],en[1]])assert.ok(hint.length>0 && hint.length<=25,hint)
    }
  } finally {setLanguage('en')}
})

// ---- The show ----------------------------------------------------------

function scene<T>(run:(fx:TrackPowers,race:Race)=>T) {
  return rockets(()=>{
    const fx=new TrackPowers(brekka,'day')
    const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    fx.update(race,race,true,true)
    return run(fx,race)
  })
}
const pools=(fx:TrackPowers)=>{
  const group=fx.root.getObjectByName('Rockets')!
  const [rocket,seeker,puffs]=group.children as InstancedMesh[]
  return {rocket,seeker,puffs}
}

// With High shading the trail and the flames have a volume (smoke-balls.ts,
// flames.ts). With High particles as well the trail is one thread of smoke
// instead of puffs (smoke-thread.ts): that is High itself.
const tiers={balls:{quality:'high',graphics:{particles:'medium'}},medium:{quality:'medium'},low:{quality:'low'},high:{quality:'high'}} as const
const listed=(fx:TrackPowers,name:string)=>{
  const mesh=fx.root.getObjectByName(name) as Mesh<InstancedBufferGeometry> | undefined
  return mesh && {count:mesh.visible ? mesh.geometry.instanceCount : 0,at:mesh.geometry.getAttribute('spot')}
}
// Every puff of the trail: where it is and how big.
function eachPuff(fx:TrackPowers, visit:(at:Vector3,radius:number)=>void) {
  const haze=listed(fx,'Item smoke and fire'), spot=new Vector3(), size=new Vector3(), turn=new Quaternion(), m=new Matrix4()
  if(haze)for(let i=0;i<haze.count;i++)visit(spot.fromBufferAttribute(haze.at,i),haze.at.getW(i))
  const {puffs}=pools(fx)
  for(let i=0;i<puffs.count;i++){
    m.fromArray(puffs.instanceMatrix.array,i*16).decompose(spot,turn,size)
    visit(spot,Math.max(size.x,size.y,size.z))
  }
}

// Every length of a thread that still hangs there: its ends, half its width and how much of its life is left.
function eachLength(fx:TrackPowers, visit:(older:Vector3,newer:Vector3,radius:number,left:number)=>void) {
  const mesh=fx.root.getObjectByName('Item smoke threads') as Mesh<InstancedBufferGeometry,ShaderMaterial>
  if(!mesh.visible)return
  const {older,newer,form}=mesh.geometry.attributes, now=mesh.material.uniforms.seconds.value as number, a=new Vector3(), b=new Vector3()
  for(let i=0;i<mesh.geometry.instanceCount;i++){
    const age=now-newer.getW(i), left=1-age/form.getZ(i)
    if(age>=0 && left>0)visit(a.fromBufferAttribute(older,i),b.fromBufferAttribute(newer,i),form.getX(i)+form.getY(i)*Math.sqrt(now-older.getW(i)),left)
  }
}
const lengths=(fx:TrackPowers)=>{let n=0;eachLength(fx,()=>n++);return n}

test('on High every rocket leaves one thread of smoke behind its flame, which hangs for 1.7 s and never takes more than its room',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  activateGraphics(tiers.high)
  scene((fx,race)=>{
    const at=race.player.distance, shots=race.items.shots as ItemShot[], fly=(frames:number)=>{
      for(let f=0;f<frames;f++){
        race.time+=1/60
        // Nobody sees further than 182 m, so the player follows them.
        race.player.distance+=36/60
        for(const s of shots)s.distance+=s.speed/60
        fx.update(race,race,true)
      }
    }
    shots.push(shot(rocketShots.bazooka,0,at+20,{id:900}))
    fly(120)
    // At this speed a step is longer than a length has to be.
    const step=Math.max(rocketThread.straight,shots[0].speed/60), expected=shots[0].speed*rocketThread.life/step
    assert.ok(Math.abs(lengths(fx)-expected)<=2,lengths(fx)+' vs '+expected)
    let end:Vector3|undefined
    eachLength(fx,(older,newer)=>{
      assert.ok(older.distanceTo(newer)<step*1.5)
      if(end)assert.ok(end.distanceTo(older)<1e-4,'each begins where the last one ended')
      end=newer.clone()
    })
    const {rocket,seeker,puffs}=pools(fx)
    assert.deepEqual([listed(fx,'Item flames')!.count,rocket.count,seeker.count,puffs.count,listed(fx,'Item smoke and fire')!.count],[1,1,0,0,0])
    shots.length=0
    fly(105)
    assert.equal(lengths(fx),0,'and then the air is clear')
    for(let i=0;i<24;i++)shots.push(shot(i%2 ? rocketShots.homing : rocketShots.bazooka,i%3,race.player.distance+20+i*4,
      {id:100+i,lateral:(i%5)-2,target:-1,life:i%2 ? rocketTime.homingLife-1 : rocketTime.life-.5}))
    fly(90)
    const mesh=fx.root.getObjectByName('Item smoke threads') as Mesh<InstancedBufferGeometry>
    assert.ok(lengths(fx)>1500 && lengths(fx)<=mesh.geometry.getAttribute('form').count,String(lengths(fx)))
  })
})

test('rocket trails stay within their pool, one puff per 1.5 m of smoke with a volume and 5 m without, living 1.25 and 0.8 s',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const quality of ['balls','medium','low'] as const){
    activateGraphics(tiers[quality])
    const cap=quality==='balls' ? rocketHaze.trail : rocketShowCaps.trail
    scene((fx,race)=>{
      const at=race.player.distance
      const shots=race.items.shots as ItemShot[]
      for(let i=0;i<24;i++)shots.push(shot(i%2 ? rocketShots.homing : rocketShots.bazooka,i%3,at+20+i*5,
        {id:100+i,lateral:(i%5)-2,target:-1,life:i%2 ? rocketTime.homingLife-1 : rocketTime.life-.5}))
      let most=0
      for(let f=0;f<90;f++){
        race.time+=1/60
        for(const s of shots)s.distance+=s.speed/60
        fx.update(race,race,true)
        const {rocket,seeker,puffs}=pools(fx)
        assert.ok(rocket.count<=rocketShowCaps.rockets && seeker.count<=rocketShowCaps.seekers)
        // One flame of its own on High, two flame puffs below; the rest is trail.
        const haze=listed(fx,'Item smoke and fire')
        if(haze)assert.deepEqual([listed(fx,'Item flames')!.count,puffs.count],[rocket.count+seeker.count,0])
        const trail=haze ? haze.count : puffs.count-2*(rocket.count+seeker.count)
        assert.ok(trail<=cap,String(trail))
        most=Math.max(most,trail)
      }
      assert.ok(most>=(quality==='balls' ? 280 : 75),quality+' '+most)
      // One rocket alone: one puff per spacing over the last of its flight.
      shots.length=0
      for(let f=0;f<60;f++){race.time+=1/60;fx.update(race,race,true)}
      shots.push(shot(rocketShots.bazooka,0,at+20,{id:900}))
      for(let f=0;f<78;f++){
        race.time+=1/60
        shots[0].distance+=shots[0].speed/60
        fx.update(race,race,true)
      }
      const trail=listed(fx,'Item smoke and fire')?.count ?? pools(fx).puffs.count-2
      const expected=quality==='balls' ? shots[0].speed*rocketHaze.life/rocketHaze.spacing : shots[0].speed*trailLife/trailSpacing.lower
      assert.ok(Math.abs(trail-expected)<=2,quality+' '+trail+' vs '+expected)
    })
  }
})

test('the rocket show pops a harmless end of life, flashes the muzzle and racks the Basúka',()=>scene((fx,race)=>{
  const at=race.player.distance
  ;(race.items.shots as ItemShot[]).push(shot(rocketShots.bazooka,1,at+30,{id:77,life:.04}))
  race.items.events.push({id:40,kind:'use',racer:0,item:'bazooka',distance:at,lateral:0,age:0})
  race.time+=1/60
  fx.update(race,race,true)
  // The muzzle star and the end-of-life pop, both small pops from the kit.
  assert.equal(fx.blasts.live,2)
  const roots=race.racers.map(r=>{
    const root=makeVehicle(r.car,makeTune(r.car)).root
    root.position.set(0,0,-r.distance)
    return root
  })
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  Object.assign(race.items.states[1],{held:'bazooka',charges:2,rolling:0})
  race.time+=1/60
  fx.update(race,race,true)
  const holder=fx.root.children.find(n=>n.name==='Weapon mounts '+race.racers[1].car.id) as Group
  const mount=holder.children.find(n=>n.name==='bazooka mount')!
  assert.ok(holder.visible && mount.visible)
  const rounds=(mount as Group).getObjectsByProperty('name','Straight rocket') as Mesh[]
  assert.equal(rounds.filter(r=>r.visible).length,2)
  // The homing mount shows its rocket while held, once the one before it has folded away.
  Object.assign(race.items.states[1],{held:'homing',charges:0})
  const seeker=holder.children.find(n=>n.name==='homing mount')!
  let frames=0
  for(;frames<60 && !seeker.visible;frames++){
    race.time+=1/60
    fx.update(race,race,true)
  }
  assert.ok(seeker.visible && frames<45,'the next machine is up after '+frames+' frames')
  assert.ok((seeker.getObjectByName('Glass-eye rocket') as Mesh).visible)
}))

// ---- Fix round: bot chances, the verge, split-screen tints, the chase eye

// One bot behind an assisted child, holding a rocket, optionally with a
// plain car in its back window: does it fire forward within 6 s?
function firesAtChild(kind:'bazooka'|'homing', seed:number, pursuer:boolean) {
  const racers=[driver(200,0,30),driver(160,0,30)]
  if(pursuer)racers.push(driver(145,0,30))
  const items=new RaceItems(brekka,racers,'club',true,racers.map((_,i)=>i===0))
  items.setSeed(seed)
  Object.assign(items.states[1],{held:kind,charges:kind==='bazooka' ? 3 : 0,rolling:0})
  const seen=new Set<number>()
  for(let i=0;i<120*6;i++){
    for(const car of racers)car.distance+=car.speed*dt
    items.step(dt,go)
    for(const e of items.events){
      if(seen.has(e.id))continue
      seen.add(e.id)
      if(e.kind==='use' && e.racer===1 && (items.shots.filter(s=>s.owner===1).at(-1)?.speed ?? 0)>0)return true
    }
  }
  return false
}
test('a plain car in the back window leaves a bot\'s 35 % chance at an assisted child alone',()=>rockets(()=>{
  for(const kind of ['bazooka','homing'] as const)for(const pursuer of [false,true]){
    let fired=0
    const tries=400
    for(let seed=0;seed<tries;seed++)if(firesAtChild(kind,seed,pursuer))fired++
    assert.ok(Math.abs(fired/tries-.35)<.07,kind+' pursuer '+pursuer+' '+fired/tries)
  }
}))

test('a rocket fired from the verge flies at least 20 m, and a burst at the shooter\'s nose is the shooter\'s',()=>rockets(()=>{
  for(const id of ['brekka','saebol','airport']){
    const track=withOpenSides(racingTracks.find(t=>t.id===id)!,false)
    const at=600
    const chassis=new Race(track,cars[0],makeTune(cars[0]),false,'rookie').player
    chassis.distance=at
    const limit=chassis.limit
    for(const kind of ['bazooka','homing'] as const)for(const back of [false,true])for(const side of [1,-1]){
      const racers=[driver(at,side*limit,36),driver(at+40,side*(limit-2.5),30)]
      const items=new RaceItems(track,racers)
      Object.assign(items.states[0],{held:kind,charges:kind==='bazooka' ? 3 : 0,rolling:0})
      items.step(dt,{...press,itemBack:back})
      // The shooter's place at the press; a rocket may burst in that tick.
      const from=events(items,'use')[0].distance
      let burst:ItemEvent|undefined=events(items,'blast')[0]
      for(let i=0;i<120 && !burst;i++){
        for(const car of racers)car.distance+=car.speed*dt
        items.step(dt,go)
        burst=events(items,'blast')[0]
      }
      if(burst)assert.ok(Math.abs(burst.distance-from)>=20,[id,kind,back ? 'back' : 'ahead',side,(burst.distance-from).toFixed(1)].join(' '))
    }
    // Steering out from just inside the edge: the burst by the shooter's
    // nose belongs to the shooter, so its word stays out of their view.
    const edge=internals(new RaceItems(track,[driver(at),driver(at+40)])).edgeAt(at)
    const racers=[{...driver(at,edge-.5,36),steer:1},driver(at+40,0,30)]
    const items=new RaceItems(track,racers)
    Object.assign(items.states[0],{held:'bazooka',charges:3,rolling:0})
    items.step(dt,{...press,steer:1})
    let burst:ItemEvent|undefined
    for(let i=0;i<120 && !burst;i++){
      for(const car of racers)car.distance+=car.speed*dt
      items.step(dt,go)
      burst=events(items,'blast')[0]
    }
    assert.ok(burst && burst.distance-racers[0].distance<15,id+' '+burst?.distance)
    assert.equal(burst.racer,0,id)
  }
}))

// A show layer of its own, as the circuit item layer hands it to a show.
function showLayer() {
  const memories=new Map<string,unknown>()
  const root=new Group()
  const layer={root,blasts:{budget:{alpha:480},blast(){}},
    memory<M>(kind:string,create:()=>M):M {
      if(!memories.has(kind))memories.set(kind,create())
      return memories.get(kind) as M
    }} as unknown as ShowLayer
  bazookaShow.attach!(layer)
  homingShow.attach!(layer)
  const puffs=(root.getObjectByName('Rockets')!.children as InstancedMesh[])[2]
  return {layer,puffs}
}
test('a hunted car wears its warning on the road: one ring round it that closes with the rocket',()=>{
  const {layer}=showLayer(), locks=layer.root.getObjectByName('Lock rings on the road') as InstancedMesh
  const basis=new Quaternion(), normal=new Vector3(0,1,0), size=new Vector3(), spot=new Vector3(), turn=new Quaternion(), m=new Matrix4()
  const car=new Group()
  car.position.set(3,2,-100)
  const look=(gaps:number[], extra={})=>{
    const view={seat:0,own:false,time:1,prime:false,motion:true,layer,gap:20,basis,normal}
    bazookaShow.frame!({...view,origin:car.position} as never)
    for(const gap of gaps)homingShow.projectile!({...shot(rocketShots.homing,0,100-gap),id:gap,target:2,life:4},{...view,origin:new Vector3(3,1,-100+gap)} as never)
    const seen={seat:0,index:2,own:false,prime:false,motion:true,hidden:false,time:1,speed:30,root:car,fit:{height:1.4,z:.2,halfSpan:.64,tail:[0,.3,2.8]},layer,...extra}
    homingShow.car!({} as never,seen as never)
    if(!locks.count)return 0
    m.fromArray(locks.instanceMatrix.array).decompose(spot,turn,size)
    assert.ok(Math.abs(spot.x-3)<1e-6 && spot.y>2 && spot.y<2.12,'it lies on the road under the car')
    return size.z
  }
  look([80])
  const far=look([80]), near=look([80,12]), shut=look([1])
  assert.equal(locks.count,1)
  assert.ok(far>near && near>shut && shut>2.5 && shut<3.4,[far,near,shut].join(' '))
  assert.equal(look([]),0)
  assert.equal(look([40],{index:1}),0)
  assert.equal(look([40],{hidden:true}),0)
})
test('in split screen each seat\'s rocket trail keeps that seat\'s colour in both views',()=>{
  const {layer,puffs}=showLayer()
  const at=new Vector3(), basis=new Quaternion(), normal=new Vector3(0,1,0)
  const view=(seat:number,own:boolean,time:number)=>({seat,own,time,prime:false,motion:true,layer,gap:20,origin:at,basis,normal})
  // P1 fires one rocket and P2 another; P1's view always draws first.
  const p1:ItemShot={...shot(rocketShots.bazooka,0,100),id:7,lateral:-2}
  const p2:ItemShot={...shot(rocketShots.bazooka,1,100),id:8,lateral:2}
  const linear=(hex:number)=>new Color(hex)
  const smoke=linear(0xf4efe6)
  // A trail colour fades from its tint towards warm white.
  const fadesFrom=(c:Color, tint:Color)=>{
    const k=(c.g-tint.g)/(smoke.g-tint.g)
    return k>-.02 && k<1.02 && Math.abs(c.r-(tint.r+(smoke.r-tint.r)*k))<.02 && Math.abs(c.b-(tint.b+(smoke.b-tint.b)*k))<.02
  }
  const colour=new Color()
  const check=(seat:number,time:number)=>{
    bazookaShow.frame!(view(seat,false,time))
    let ice=0, gold=0
    for(let i=0;i<puffs.count;i++){
      puffs.getColorAt(i,colour)
      const left=new Vector3().setFromMatrixPosition(new Matrix4().fromArray(puffs.instanceMatrix.array,i*16)).x<0
      if(left){assert.ok(fadesFrom(colour,linear(trailTint.own[0])),'P1 trail in view '+seat);ice++}
      else {assert.ok(fadesFrom(colour,linear(trailTint.own[1])),'P2 trail in view '+seat);gold++}
    }
    return [ice,gold]
  }
  for(let f=0;f<30;f++){
    const time=f/60
    for(const seat of [0,1]){
      check(seat,time)
      for(const s of [p1,p2]){
        at.set(s.lateral,1,-s.distance)
        bazookaShow.projectile!(s,view(seat,s.owner===seat,time))
      }
    }
    for(const s of [p1,p2])s.distance+=s.speed/60
  }
  for(const seat of [0,1]){
    const [ice,gold]=check(seat,30/60)
    assert.ok(ice>10 && gold>10,seat+' '+ice+' '+gold)
  }
})

// The lens the stage places behind a car (src/stage.ts): the normal and wide
// chase cameras at speed, and the bumper view at the nose.
const lenses={chase:{back:6.55-.77,height:2.68-.59,fov:61,bumper:false},
  wide:{back:10.3-.38*.77,height:4.16-.38*.59,fov:61,bumper:false},bumper:{back:-1.73,height:1.2,fov:70,bumper:true}} as const
for(const quality of ['low','balls','high'] as const)test('no trail puff or flame comes near the chase eye or fills the view on '+quality,t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  activateGraphics(tiers[quality])
  // Smoke with a volume is soft and thin at its rim and may come a little closer.
  // A thread stays where it was laid, and opens before the lens gets there.
  const [clear,tall]=quality==='high' ? [0,.35] : quality==='balls' ? [5.6,.45] : [6.5,.35]
  for(const [name,lens] of Object.entries(lenses))scene((fx,race)=>{
    const roots=race.racers.map(r=>{
      const root=makeVehicle(r.car,makeTune(r.car)).root
      root.position.set(0,0,-r.distance)
      return root
    })
    fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
    const me=race.items.playerIndex, rival=me ? 0 : 1
    const player=race.player, frame=brekka.at(0)
    const eye=new Vector3(), look=new Vector3(), m=new Matrix4()
    const shots=race.items.shots as ItemShot[]
    player.speed=34
    let id=500, nearest=Infinity, tallest=0, drawn=0
    for(let f=0;f<240;f++){
      const d=player.distance
      // After a few frames of driving: the volley, a homing shot, a back
      // shot, and a rival's back shot at us.
      if(f===10 || f===25 || f===40)shots.push(shot(rocketShots.bazooka,me,d+2.4,{id:id++,speed:rocketSpeed(34)}))
      if(f===80)shots.push(shot(rocketShots.homing,me,d+2.4,{id:id++,speed:64,life:rocketTime.homingLife}))
      if(f===120)shots.push(shot(rocketShots.bazooka,me,d-3,{id:id++,speed:-45}))
      if(f===160)shots.push(shot(rocketShots.bazooka,rival,d+70,{id:id++,speed:-45,lateral:.4}))
      race.time+=1/60
      brekka.at(d,frame)
      const root=roots[me]
      const up=new Vector3().crossVectors(frame.right,frame.forward).normalize()
      root.position.copy(frame.position)
      root.quaternion.setFromRotationMatrix(m.makeBasis(frame.right,up,frame.forward.clone().negate()))
      root.visible=!lens.bumper
      eye.copy(frame.position).addScaledVector(frame.forward,-lens.back)
      eye.y+=lens.height
      look.copy(frame.position).addScaledVector(frame.forward,lens.bumper ? 29 : 12).sub(eye).normalize()
      fx.update(race,race,true,false,lens.bumper)
      if(quality==='high')eachLength(fx,(older,newer,radius,left)=>{
        for(const spot of [older,newer]){
          const depth=spot.sub(eye).dot(look)
          if(depth>.05)tallest=Math.max(tallest,radius/(depth*Math.tan(lens.fov*Math.PI/360))*left*MathUtils.smoothstep(depth,...threadRoom))
          drawn++
        }
      })
      eachPuff(fx,(spot,radius)=>{
        nearest=Math.min(nearest,spot.distanceTo(eye)-radius)
        const depth=spot.sub(eye).dot(look)
        if(depth>.05)tallest=Math.max(tallest,radius/(depth*Math.tan(lens.fov*Math.PI/360)))
        drawn++
      })
      player.distance+=player.speed/60
      for(let i=shots.length-1;i>=0;i--){
        const s=shots[i]
        s.distance+=s.speed/60
        s.life-=1/60
        if(s.life<=0 || (s.owner===rival && s.distance<=player.distance+2.25))shots.splice(i,1)
      }
    }
    console.log('lens',name,{nearest:+nearest.toFixed(2),tallest:+tallest.toFixed(3),drawn})
    assert.ok(drawn>500,name+' '+drawn)
    assert.ok(nearest>=clear,name+' nearest '+nearest.toFixed(2))
    assert.ok(tallest<=tall,name+' tallest '+tallest.toFixed(3))
  })
})

test('cover: a Basúka volley with its M boom 15 m ahead of the chase eye stays under 5 screens, trail puffs counted',()=>scene((fx,race)=>{
  const roots=race.racers.map(r=>{
    const root=makeVehicle(r.car,makeTune(r.car)).root
    root.position.set(0,0,-r.distance)
    return root
  })
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  const me=race.items.playerIndex, rival=me ? 0 : 1
  const player=race.player, frame=brekka.at(0), lens=lenses.chase
  const camera=new PerspectiveCamera(lens.fov,1280/720,.1,2000)
  const spot=new Vector3(), size=new Vector3(), turn=new Quaternion(), m=new Matrix4()
  const shots=race.items.shots as ItemShot[]
  player.speed=34
  let id=700, peak=0, peakTrail=0
  for(let f=0;f<200;f++){
    const d=player.distance
    if(f===10 || f===25 || f===40)shots.push(shot(rocketShots.bazooka,me,d+2.4,{id:id++,speed:rocketSpeed(34)}))
    if(f===40)race.items.events.push({id:900,kind:'blast',racer:rival,item:'bazooka',distance:d+15-lens.back,lateral:0,age:0,radius:4,owner:me})
    race.time+=1/60
    brekka.at(d,frame)
    const root=roots[me]
    const up=new Vector3().crossVectors(frame.right,frame.forward).normalize()
    root.position.copy(frame.position)
    root.quaternion.setFromRotationMatrix(m.makeBasis(frame.right,up,frame.forward.clone().negate()))
    camera.position.copy(frame.position).addScaledVector(frame.forward,-lens.back)
    camera.position.y+=lens.height
    camera.lookAt(spot.copy(frame.position).addScaledVector(frame.forward,12))
    camera.updateMatrixWorld()
    fx.update(race,race,true)
    // The rocket show's opaque puffs as the kit counts a sprite: a quad
    // as wide as the puff at its depth, as a share of the screen.
    const p=camera.projectionMatrix.elements, {puffs}=pools(fx)
    let trail=0
    for(let i=0;i<puffs.count;i++){
      m.fromArray(puffs.instanceMatrix.array,i*16).decompose(spot,turn,size)
      const depth=-spot.applyMatrix4(camera.matrixWorldInverse).z
      if(depth<=.05)continue
      const w=2*Math.max(size.x,size.y,size.z)
      trail+=Math.min(1,w*w*p[0]*p[5]/(4*depth*depth))
    }
    peakTrail=Math.max(peakTrail,trail)
    peak=Math.max(peak,fx.blasts.cover(camera)+trail)
    player.distance+=player.speed/60
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i]
      s.distance+=s.speed/60
      s.life-=1/60
      if(s.life<=0)shots.splice(i,1)
    }
    for(const e of race.items.events)e.age+=1/60
  }
  console.log('cover',{volleyAndBoom:+peak.toFixed(3),rocketPuffs:+peakTrail.toFixed(3)})
  assert.ok(peak<=5 && peak>.02,String(peak))
}))
