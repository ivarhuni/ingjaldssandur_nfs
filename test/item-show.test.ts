import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { impactEmits } from '../src/item-core'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import { ItemShows, type BlastView, type CarView, type FrameView, type ItemShow, type ShotView } from '../src/item-show'
import type { ItemModel } from '../src/item-models'
import { impacts, type Impact } from '../src/impact-events'
import { Race } from '../src/race'
import type { ItemKind, ItemShot } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'
import { onRoster } from './item-roster'

const track=racingTracks[0]
function weapon(kind:ItemKind, entry:Partial<ItemBehaviour>={}):ItemBehaviour {
  return {kind, replaces:[], shots:[], aimBack:false, guard:false,
    use:()=>{}, step:()=>keepShot, collide:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true, ...entry}
}
// Registers behaviours and shows, then builds the scene that captures them.
// Exactly these, whatever slices the rosters hold.
function scene<T>(behaviours:ItemBehaviour[], shows:ItemShow[], run:(fx:TrackPowers,race:Race)=>T) {
  return onRoster(behaviours,shows,()=>{
    const fx=new TrackPowers(track,'day')
    const race=new Race(track,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    fx.update(race,race,true,true)
    return run(fx,race)
  })
}
function listen(run:()=>void) {
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {run()} finally {stop()}
  return heard
}
const frames=(fx:TrackPowers,race:Race,count=3)=>{for(let i=0;i<count;i++){race.time+=1/60;fx.update(race,race,true)}}

test('the show registry refuses a bad mount, launch flag or hook',()=>{
  const shows=new ItemShows()
  const base={kind:'bazooka' as ItemKind,icon:'<circle r="9"/>',color:0xff0000}
  assert.throws(()=>shows.add({...base,mount:3 as never}),/mount/)
  assert.throws(()=>shows.add({...base,launch:'yes' as never}),/launch/)
  assert.throws(()=>shows.add({...base,car:{} as never}),/car is not a hook/)
  shows.add(base)
  assert.throws(()=>shows.add(base),/already has a show/)
})

test('one weapon detonation booms once however many cars it strikes',()=>{
  scene([weapon('mine',{shots:['mine.mine']})],[],(fx,race)=>{
    const at=race.player.distance+25
    race.items.events.push(
      {id:10,kind:'blast',racer:4,owner:3,item:'mine',radius:6,distance:at,lateral:0,age:0},
      {id:11,kind:'hit',racer:4,owner:3,item:'mine',reaction:'flip',distance:at,lateral:.5,age:0},
      {id:12,kind:'hit',racer:5,owner:3,item:'mine',reaction:'bounce',distance:at+3,lateral:2,age:0},
      {id:13,kind:'hit',racer:0,owner:3,item:'mine',reaction:'flip',distance:at,lateral:0,age:0})
    const heard=listen(()=>frames(fx,race))
    assert.equal(heard.filter(e=>e.cause==='blast').length,1)
    assert.equal(fx.blasts.live,1)
    // The struck seat still feels its own reaction.
    const flip=impactEmits.flip
    assert.equal(heard.filter(e=>e.seat===0 && e.kind===flip.kind && e.shake===flip.shake).length,1)
  })
})

test('a show draws its shots, uses and blasts on reused views, and its own launch booms on the seat',()=>{
  const calls:string[]=[]
  let shotView:ShotView|undefined, frameView:FrameView|undefined
  const show:ItemShow={kind:'bazooka',icon:'<circle r="9"/>',color:0xff0000,launch:true,
    frame:view=>{frameView=view;calls.push('frame '+view.seat+' '+view.prime)},
    projectile:(s,view)=>{
      assert.ok(!shotView || shotView===view)
      shotView=view
      calls.push('shot '+s.id+' '+view.own)
    },
    use:(e,view:BlastView)=>{calls.push('use '+e.id+' '+view.own)},
    blast:e=>{calls.push('blast '+e.id);return true},
  }
  scene([weapon('bazooka',{shots:['bazooka.rocket']})],[show],(fx,race)=>{
    const at=race.player.distance
    ;(race.items.shots as ItemShot[]).push({id:7,kind:'bazooka.rocket',owner:0,target:-1,distance:at+20,lateral:0,speed:80,sideSpeed:0,life:2})
    race.items.events.push(
      {id:20,kind:'use',racer:0,item:'bazooka',distance:at,lateral:0,age:0},
      {id:21,kind:'blast',racer:2,owner:0,item:'bazooka',radius:4,distance:at+40,lateral:0,age:0})
    calls.length=0
    const heard=listen(()=>frames(fx,race,2))
    assert.deepEqual(calls,['frame 0 false','shot 7 true','use 20 true','blast 21','frame 0 false','shot 7 true','use 20 true','blast 21'])
    assert.equal(frameView?.layer.memory('bazooka',()=>({n:1})),frameView?.layer.memory('bazooka',()=>({n:2})))
    // The show drew the blast: the kit adds none, but the boom still sounds once.
    assert.equal(fx.blasts.live,0)
    const launch=impactEmits.launch
    assert.equal(heard.filter(e=>e.seat===0 && e.intensity===launch.intensity && e.shake===launch.shake).length,1)
    assert.equal(heard.filter(e=>e.cause==='blast' && e.seat===-1).length,1)
  })
})

test('the mount layer carries a held weapon on its car and hides it otherwise',()=>{
  let animated:number|undefined
  const model=():ItemModel=>({root:new Group(),anchors:{},parts:[],dispose(){},
    animate:(_time,_fire,charges)=>{animated=charges}})
  const seen:string[]=[]
  const show:ItemShow={kind:'bazooka',icon:'<circle r="9"/>',color:0xff0000,mount:model,
    car:(state,view:CarView)=>{if(state.held==='bazooka')seen.push(view.index+' '+view.own+' '+!!view.model)}}
  scene([weapon('bazooka',{shots:['bazooka.rocket']})],[show],(fx,race)=>{
    const roots=race.racers.map(r=>{
      const root=makeVehicle(r.car,makeTune(r.car)).root
      root.position.set(r.distance,0,r.lateral)
      return root
    })
    fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
    const holders=fx.root.children.filter(node=>node.name.startsWith('Weapon mounts'))
    assert.equal(holders.length,race.racers.length)
    Object.assign(race.items.states[1],{held:'bazooka',charges:3,rolling:0})
    frames(fx,race,1)
    assert.ok(holders[1].visible && holders[1].children[0].visible)
    assert.ok(!holders[0].visible)
    assert.ok(holders[1].position.equals(roots[1].position))
    assert.equal(animated,3)
    assert.deepEqual(seen,['1 false true'])
    roots[1].visible=false
    frames(fx,race,1)
    assert.ok(!holders[1].visible)
    roots[1].visible=true
    race.items.states[1].held=null
    frames(fx,race,1)
    assert.ok(!holders[1].visible)
    assert.ok(new Vector3().copy(holders[1].position).equals(roots[1].position))
  })
})
