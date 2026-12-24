import assert from 'node:assert/strict'
import test from 'node:test'
import { keepShot, type ItemBehaviour, type ItemHost } from '../src/item-behaviours'
import { guard } from '../src/item-guard'
import { mine, mineShot } from '../src/item-mine'
import { blastShot, shockwave, windUp } from '../src/item-shockwave'
import { readPowers, showPowers, validPowers } from '../src/network-powers'
import { rackTime, RaceItems, recentGuard, type ItemShot } from '../src/race-items'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Drive, TrackFrame } from '../src/types'
import { Group, PerspectiveCamera, type InstancedMesh } from 'three'
import { defenceCover, defenceDrawn } from '../src/item-defence-fx'
import { cars, makeTune } from '../src/cars'
import { guardShow } from '../src/item-guard-show'
import { mineShow } from '../src/item-mine-show'
import { shockwaveShow } from '../src/item-shockwave-show'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { onRoster } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
const choices=(items:RaceItems)=>(items as unknown as {choices:{delay:number}[]}).choices
// A stand-in for another slice's weapon: a shot that flies at its speed,
// warns its target and strikes it with the given class.
function stub(kind:'bazooka'|'homing'|'gatling', strike:(host:ItemHost,shot:ItemShot,racer:number)=>void):ItemBehaviour {
  return {kind, replaces:[], shots:[kind+'.shot'], aimBack:false, guard:false,
    use:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true,
    step:(host,shot,step)=>{
      shot.distance+=shot.speed*step
      if(shot.target>=0 && host.warned(shot)===undefined)host.alert(shot,shot.target)
      return shot.target>=0 && host.contact(shot,1.83,shot.target)>=0 ? shot.target : keepShot
    },
    collide:(host,shot,racer)=>strike(host,shot,racer)}
}
const rocket=stub('bazooka',(host,shot,racer)=>host.strike(racer,shot,'flip'))
const gatling=stub('gatling',(host,shot,racer)=>host.strike(racer,shot,'wobble',{count:4,reward:false,soak:true}))
// Another slice's weapon whose bot hook always says now.
const eager:ItemBehaviour={...stub('homing',(host,shot,racer)=>host.strike(racer,shot,'spin')),bot:()=>true}
const shot=(kind:string,owner:number,target:number,distance:number,speed=0,lateral=0):ItemShot=>
  ({kind,owner,target,distance,lateral,speed,sideSpeed:0,life:5})
// Steps the race with every car driving at its own speed.
function drive(items:RaceItems, racers:{distance:number,speed:number}[], seconds:number, until=()=>false) {
  for(let i=0;i<Math.round(seconds/dt) && !until();i++){
    items.step(dt,go)
    for(const r of racers)r.distance+=r.speed*dt
  }
}

// The circuit scene with these slices' shows, as the item-show tests build it.
function scene<T>(run:(fx:TrackPowers,race:Race)=>T) {
  return onRoster([mine,shockwave,guard],[mineShow,shockwaveShow,guardShow],()=>{
    const fx=new TrackPowers(brekka,'day')
    const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    fx.update(race,race,true,true)
    return run(fx,race)
  })
}
const frames=(fx:TrackPowers,race:Race,count=2)=>{for(let i=0;i<count;i++){race.time+=1/60;fx.update(race,race,true)}}
const drawn=(fx:TrackPowers,name:string)=>{
  let count=0
  fx.root.traverse(node=>{if(node.name.startsWith(name) && (node as InstancedMesh).isInstancedMesh && node.visible)count+=(node as InstancedMesh).count})
  return count
}
const roster=<T>(run:()=>T)=>onRoster([mine,shockwave,guard,rocket,gatling],[],run)
const fire=(items:RaceItems)=>{items.states[0].held='shockwave';items.step(dt,press);items.step(dt,go)}

test('Hvellur winds up for 0.25 s, then spins within 5 m, bounces to 9 m and wobbles to 12 m',()=>roster(()=>{
  const racers=[driver(300),driver(302),driver(300,7),driver(311),driver(320)]
  const items=new RaceItems(brekka,racers)
  fire(items)
  assert.equal(items.states[0].active,'shockwave')
  for(let i=0;i<Math.round(.2/dt);i++)items.step(dt,go)
  assert.ok(!items.events.some(e=>e.kind==='blast' || e.kind==='hit'),'nothing during the wind-up')
  for(let i=0;i<Math.round(.1/dt);i++)items.step(dt,go)
  const blast=items.events.filter(e=>e.kind==='blast')
  assert.equal(blast.length,1)
  assert.deepEqual([blast[0].item,blast[0].radius,blast[0].owner,blast[0].racer],['shockwave',9,0,0])
  const by=(racer:number)=>items.events.find(e=>e.kind==='hit' && e.racer===racer)?.reaction
  assert.deepEqual([0,1,2,3,4].map(by),[undefined,'spin','bounce','wobble',undefined])
  assert.equal(items.states[1].reaction?.pose,'blown')
  assert.equal(items.states[0].active,null)
}))

test('Hvellur pops every projectile within 12 m and leaves the rest',()=>roster(()=>{
  const items=new RaceItems(brekka,[driver(300),driver(500),driver(900)])
  const near=shot(mineShot,1,-1,308), aside=shot('bazooka.shot',2,-1,295,0,6), far=shot(mineShot,1,-1,330),
    burst=shot('gatling.shot',2,-1,305)
  ;(items.shots as ItemShot[]).push(near,aside,far,burst)
  fire(items)
  for(let i=0;i<Math.round((windUp+.05)/dt);i++)items.step(dt,go)
  assert.deepEqual(items.shots,[far,burst])
  const pops=items.events.filter(e=>e.kind==='block' && e.item==='shockwave')
  assert.deepEqual(pops.map(e=>[e.racer,e.owner]),[[0,1],[0,2]])
}))

test('Hvellur clears the driver\'s mud and slick at once',()=>roster(()=>{
  const items=new RaceItems(brekka,[driver(300),driver(900)])
  Object.assign(items.states[0],{slow:1,slip:.6})
  fire(items)
  assert.equal(items.states[0].slow,0)
  assert.equal(items.states[0].slip,0)
}))

test('a bot fires Hvellur when the rocket aimed at it will be inside 12 m as the wind-up ends, or at two close rivals beside no assisted child',()=>roster(()=>{
  const racers=[driver(2000),driver(300)]
  const items=new RaceItems(brekka,racers)
  choices(items)[1].delay=0
  items.states[1].held='shockwave'
  // 60 m out, closing at 60 m/s: still 45 m away when the wind-up ends.
  const incoming=shot('bazooka.shot',0,1,240,96)
  ;(items.shots as ItemShot[]).push(incoming)
  items.step(dt,go)
  assert.equal(items.states[1].held,'shockwave')
  incoming.distance=282
  items.step(dt,go)
  assert.equal(items.states[1].held,null)
  const pack=new RaceItems(brekka,[driver(2000),driver(300),driver(304),driver(298,3)])
  choices(pack)[1].delay=0
  pack.states[1].held='shockwave'
  pack.step(dt,go)
  assert.equal(pack.states[1].held,null)
  // Not in a pack beside an assisted child.
  const child=new RaceItems(brekka,[driver(302),driver(300),driver(304),driver(298,3)],'rookie',true,true)
  choices(child)[1].delay=0
  child.states[1].held='shockwave'
  child.step(dt,go)
  assert.equal(child.states[1].held,'shockwave')
  const alone=new RaceItems(brekka,[driver(2000),driver(300),driver(330)])
  choices(alone)[1].delay=0
  alone.states[1].held='shockwave'
  alone.step(dt,go)
  assert.equal(alone.states[1].held,'shockwave')
}))

test('a Hvellur fired under a running Vörn hands the guard its slot back',()=>roster(()=>{
  const items=new RaceItems(brekka,[driver(300),driver(900)])
  items.states[0].held='shield'
  items.step(dt,press)
  items.step(dt,go)
  assert.equal(items.states[0].active,'shield')
  // Two pockets never fire within half a second.
  for(let i=0;i<Math.round(rackTime.gap/dt);i++)items.step(dt,go)
  fire(items)
  assert.equal(items.states[0].active,'shockwave')
  for(let i=0;i<Math.round((windUp+.05)/dt);i++)items.step(dt,go)
  assert.equal(items.states[0].active,'shield')
  assert.ok(Math.abs(items.states[0].activeLeft-items.states[0].shield)<1e-9)
}))

test('the blast, its pops and hits reach a LAN guest; the wave itself never travels',()=>roster(()=>{
  const racers=[driver(300),driver(303),driver(308)]
  const items=new RaceItems(brekka,racers)
  ;(items.shots as ItemShot[]).push(shot(mineShot,1,-1,310))
  fire(items)
  for(let i=0;i<Math.round((windUp+.02)/dt);i++)items.step(dt,go)
  const frame=readPowers(items)
  assert.ok(frame.events.some(e=>e.kind==='blast') && frame.events.some(e=>e.kind==='block'))
  assert.ok(validPowers(frame,3,items.gates,items.availableKinds),JSON.stringify(frame.events))
  const guest=new RaceItems(brekka,racers)
  showPowers(guest,frame,[0,1,2])
  assert.equal(guest.events.length,items.events.length)
  assert.ok(!validPowers({...frame,shots:[shot(blastShot,0,-1,300)]},3,items.gates,items.availableKinds))
}))

test('the wind-up dome swells round a car that fires Hvellur and the blast is one L boom',()=>scene((fx,race)=>{
  const roots=race.racers.map(r=>{const root=new Group();root.position.set(0,0,r.distance);return root})
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  Object.assign(race.items.states[1],{active:'shockwave',activeLeft:.1})
  frames(fx,race,1)
  assert.equal(defenceDrawn(fx.root)?.windUp,1)
  race.items.states[1].active=null
  const at=race.player.distance+20
  race.items.events.push({id:40,kind:'blast',racer:1,owner:1,item:'shockwave',radius:9,distance:at,lateral:0,age:0},
    {id:41,kind:'block',racer:1,owner:2,item:'shockwave',distance:at+5,lateral:0,age:0})
  frames(fx,race,1)
  assert.equal(defenceDrawn(fx.root)?.windUp,0)
  assert.equal(fx.blasts.live,2)
}))

// Another slice's New Year rocket: it climbs over the pack towards the
// leader and puts the gold ring on its target only in its last 1.25 s
// (I8's warning window), then bursts with fuse of its life left.
const fuse=.25, ring=1.25
const firework:ItemBehaviour={kind:'firework', replaces:[], shots:['firework.rocket'], aimBack:false, guard:false,
  use:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true,
  step:(host,shot,step)=>{
    shot.distance+=shot.speed*step
    if(shot.target>=0 && host.warned(shot)===undefined && shot.life-fuse<=ring+1e-9)host.alert(shot,shot.target)
    return keepShot
  },
  collide:()=>{}}

// The rocket's life says how long until its burst.
const rocketBursting=(owner:number,target:number,distance:number,inSeconds:number)=>
  ({...shot('firework.rocket',owner,target,distance),life:fuse+inSeconds})
// Fires the player's Hvellur and steps to just past its blast.
function blastAt(items:RaceItems) {
  fire(items)
  for(let i=0;i<Math.round((windUp+.05)/dt);i++)items.step(dt,go)
  assert.ok(items.events.some(e=>e.kind==='blast' && e.item==='shockwave'))
}

test('Hvellur pops a New Year rocket once its gold ring is on the target, not before, and a leader bot does not fire at it',()=>onRoster([shockwave,guard,firework],[],()=>{
  // The blast comes about windUp + 2 ticks after the rocket is pushed:
  // this rocket is still 2 s from its burst then, before its ring, and is spared.
  const items=new RaceItems(brekka,[driver(300),driver(2000)])
  const rocketInSky=rocketBursting(1,0,306,windUp+2)
  ;(items.shots as ItemShot[]).push(rocketInSky)
  blastAt(items)
  assert.ok(items.shots.includes(rocketInSky),'the rocket is still in the air')
  assert.ok(!items.events.some(e=>e.kind==='block' && e.item==='shockwave'))
  // Any press under the ring pops it: early in the ring, a second out...
  for(const left of [1,.6,.2]){
    const under=new RaceItems(brekka,[driver(300),driver(2000)])
    const warned=rocketBursting(1,0,306,windUp+left)
    ;(under.shots as ItemShot[]).push(warned)
    blastAt(under)
    assert.ok(!under.shots.includes(warned),`a Hvellur ${left} s before the burst pops the rocket`)
    assert.ok(under.events.some(e=>e.kind==='block' && e.item==='shockwave'))
  }
  // The leader bot holds its Hvellur while the rocket closes on it.
  const racers=[driver(300),driver(2000)]
  const lead=new RaceItems(brekka,racers)
  choices(lead)[0].delay=0
  lead.states[0].held='shockwave'
  ;(lead.shots as ItemShot[]).push(shot('firework.rocket',1,0,290,46))
  drive(lead,racers,.4)
  assert.equal(lead.states[0].held,'shockwave')
  // Nor under the ring: bots answer it with Vörn only.
  lead.shots.length=0
  ;(lead.shots as ItemShot[]).push(rocketBursting(1,0,racers[0].distance,windUp+.8))
  drive(lead,racers,.6)
  assert.equal(lead.states[0].held,'shockwave')
}))

test('an assisted child holding Hvellur pops a warned rocket before its auto-use clock runs out',()=>roster(()=>{
  const racers=[driver(300),driver(200)]
  const items=new RaceItems(brekka,racers,'rookie',true,true)
  choices(items).forEach(c=>c.delay=0)
  items.states[0].held='shockwave'
  // Held for half a second, then a rocket warns, about 1.6 s out.
  drive(items,racers,.5)
  assert.equal(items.states[0].held,'shockwave')
  const incoming=shot('bazooka.shot',1,0,racers[0].distance-58,racers[0].speed+36)
  ;(items.shots as ItemShot[]).push(incoming)
  drive(items,racers,2.2,()=>!items.shots.includes(incoming))
  assert.equal(items.states[0].held,null,'Hvellur went off')
  assert.ok(items.events.some(e=>e.kind==='block' && e.item==='shockwave'),'its burst popped the rocket')
  assert.ok(!items.events.some(e=>e.kind==='block' && e.item==='bazooka'),'not the hidden assisted save')
  assert.equal(items.states[0].reaction,null)
}))

test('an assisted child keeps the auto-use clock for any other weapon under a warning',()=>onRoster([shockwave,guard,rocket,eager],[],()=>{
  const racers=[driver(300),driver(200)]
  const items=new RaceItems(brekka,racers,'rookie',true,true)
  choices(items).forEach(c=>c.delay=0)
  items.states[0].held='homing'
  drive(items,racers,.5)
  assert.equal(items.states[0].held,'homing')
  // A rocket far behind warns the child; his own weapon's bot hook says yes,
  // but the 4 s count is there for his own press.
  const incoming=shot('bazooka.shot',1,0,racers[0].distance-150,racers[0].speed+36)
  ;(items.shots as ItemShot[]).push(incoming)
  let warned=false
  drive(items,racers,1.5,()=>{warned||=items.states[0].warning>0;return items.states[0].held!=='homing'})
  assert.ok(warned,'the warning showed')
  assert.equal(items.states[0].held,'homing','not fired before the auto-use clock')
}))

test('a Hvellur pop never reads as a guard block: no Varið in the HUD and no guard stamp',()=>scene((fx,race)=>{
  const at=race.player.distance
  const pop={id:51,kind:'block' as const,racer:race.items.playerIndex,owner:1,item:'shockwave' as const,distance:at+3,lateral:0,age:.1}
  assert.equal(recentGuard([pop],race.items.playerIndex),false)
  assert.equal(recentGuard([{...pop,item:'shield' as const}],race.items.playerIndex),true)
  frames(fx,race,1)
  const before=drawn(fx,'Glints and ground effects')
  race.items.events.push(pop)
  frames(fx,race,1)
  assert.equal(drawn(fx,'Glints and ground effects'),before,'no stamp beside the car')
}))

// The chase lens of src/stage.ts: 6.55 m back, 2.68 m up, looking 12 m
// ahead, 59 degrees tall on a 16:9 view.
function chase(camera:PerspectiveCamera, at:TrackFrame) {
  camera.position.copy(at.position).addScaledVector(at.forward,-6.55)
  camera.position.y+=2.68
  const target=at.position.clone().addScaledVector(at.forward,12)
  target.y-=.06
  camera.lookAt(target)
  camera.updateMatrixWorld()
}
// CIE76 colour distance between two sRGB hex colours.
function deltaE(x:number, y:number) {
  const lab=(hex:number)=>{
    const c=[hex>>16&255,hex>>8&255,hex&255].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
    const X=(c[0]*.4124+c[1]*.3576+c[2]*.1805)/.95047, Y=c[0]*.2126+c[1]*.7152+c[2]*.0722, Z=(c[0]*.0193+c[1]*.1192+c[2]*.9505)/1.08883
    const f=(t:number)=>t>.008856?Math.cbrt(t):7.787*t+16/116
    return [116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z))]
  }
  const [a,b]=[lab(x),lab(y)]
  return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
}

test('the firing seat sees its own Hvellur: a violet wind-up unlike Vörn, then a shock ring and dust wall that ride with the car',()=>scene((fx,race)=>{
  assert.ok(deltaE(shockwaveShow.color,guardShow.color)>=20,'the wind-up is far from the guard aqua')
  assert.ok(deltaE(shockwaveShow.color,0xffd84a)>=20,'and from the arena gold')
  const index=race.items.playerIndex, speed=49
  const roots=race.racers.map(()=>new Group())
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  const frame=makeTrackFrame(), camera=new PerspectiveCamera(59,16/9,.1,2000)
  let distance=race.player.distance+40
  const pose=()=>{
    for(let i=0;i<roots.length;i++){
      brekka.at(i===index ? distance : distance+400+i*30,frame)
      roots[i].position.copy(frame.position)
    }
    brekka.at(distance,frame)
    chase(camera,frame)
  }
  const step=()=>{race.time+=1/60;distance+=speed/60;race.player.distance=distance;pose();fx.update(race,race,true)}
  // The wind-up: no taller than 35 % of the view.
  Object.assign(race.items.states[index],{active:'shockwave',activeLeft:.01})
  pose()
  step()
  assert.equal(defenceDrawn(fx.root)?.windUp,1)
  assert.ok(defenceCover(fx.root,camera).tallest<=.35,'wind-up height '+defenceCover(fx.root,camera).tallest)
  race.items.states[index].active=null
  const blast={id:70,kind:'blast' as const,racer:index,owner:index,item:'shockwave' as const,radius:9,distance,lateral:0,age:0}
  race.items.events.push(blast)
  const seen:number[]=[]
  for(let t=0;t<.7;t+=1/60){
    step()
    blast.age+=1/60
    const own=defenceCover(fx.root,camera)
    assert.ok(own.tallest<=.35,'wall height '+own.tallest.toFixed(2)+' at '+t.toFixed(2))
    seen.push(own.cover+fx.blasts.cover(camera))
  }
  // Cover is sprite area times opacity in screens (§2.7). A ring-led blast
  // under the tall guard holds a tenth of the screen; the kit's fireball,
  // left behind on the road, fell under that within 0.2 s.
  const held=seen.filter(c=>c>=.1).length/60
  assert.ok(held>=.4,'cover above 0.1 for '+held.toFixed(2)+' s: '+seen.map(c=>c.toFixed(2)).join(' '))
  assert.equal(fx.blasts.live,1,'the kit adds its ring-led boom')
}))
