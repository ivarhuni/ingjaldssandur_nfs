import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseFlight, flightFrame, flightLift, flightOf, flightPoses, hitCost, mercy, touchdowns, type Blow, type FlightMark } from '../src/item-flight'
import { reactionSpec } from '../src/item-core'
import type { ReactionMark } from '../src/reaction-pose'
import * as T from 'three'
import { FlightFx } from '../src/item-flight-show'
import type { ShowLayer } from '../src/item-show'

const blow=(b:Partial<Blow>):Blow=>({kind:'flip',item:'homing',ahead:-2,right:0,sliding:0,close:Infinity,room:[8,8],exposed:false,soft:false,seed:7,...b})
const marks:FlightMark[]=flightPoses.flatMap(pose=>[false,true].flatMap(soft=>([-1,1] as const).flatMap(side=>[3,90,201].map(seed=>
  ({kind:pose==='toss' ? 'bounce' : pose==='blown' ? 'spin' : 'flip',pose,soft,side,power:1,seed} as FlightMark)))))

test('every flight leaves the road and comes back to it as it left',()=>{
  for(const mark of marks){
    const f=flightOf(mark)!, first=flightFrame(mark,0), last=flightFrame(mark,f.length-1e-6), name=JSON.stringify(mark)
    for(const at of [first,last]){
      assert.ok(Math.abs(at.lift)<.02,name+' lift '+at.lift)
      assert.ok(Math.abs(Math.sin(at.angle/2))<.02,name+' angle '+at.angle)
      assert.ok(Math.abs(at.yaw)<.02 && Math.abs(at.squash)<.03,name)
    }
    assert.ok(f.length>.8 && f.length<4.2,name+' '+f.length)
    assert.ok(f.lock<=f.length && (!mark.soft || !f.lock),name)
    // Nothing jumps: neither the height nor the turn.
    for(let t=0,was=flightFrame(mark,0),a=was.angle,h=was.lift;t<f.length;t+=1/120){
      const now=flightFrame(mark,t)
      assert.ok(Math.abs(now.lift-h)<.4,name+' jumps at '+t)
      assert.ok(Math.abs(now.angle-a)<.25,name+' snaps at '+t)
      a=now.angle;h=now.lift
    }
  }
})

test('no corner of a tumbling car goes through the road',()=>{
  for(const mark of marks)for(let t=0;t<flightOf(mark)!.length;t+=1/60){
    const f=flightFrame(mark,t), c=Math.cos(f.angle), s=Math.sin(f.angle)
    const low=.72+f.lift-Math.abs(f.y*f.x*(1-c)+f.z*s)*.93-Math.abs(c+f.y*f.y*(1-c))*.68-Math.abs(f.y*f.z*(1-c)-f.x*s)*2.18
    assert.ok(low>-.01,mark.pose+' '+t.toFixed(2)+' '+low.toFixed(3))
  }
})

test('a blow takes at most a second and a half of flight and two of the wheel',()=>{
  for(const mark of marks)for(const power of [.4,1,1.6])if(mark.pose!=='soar' && mark.pose!=='waffle'){
    const f=flightOf({...mark,power})!
    assert.ok(f.air<=1.6+1e-6,mark.pose+' flies '+f.air)
    assert.ok(f.lock<=2,mark.pose+' locks '+f.lock)
  }
  assert.ok(mercy>=3)
})

test('the simulation sees the arc: up once, two smaller hops, then the road',()=>{
  const mark:FlightMark={kind:'flip',pose:'sideRoll',soft:false,side:1,power:1,seed:9}, f=flightOf(mark)!, [a,b,c]=touchdowns(f)
  assert.ok(flightLift(mark,a/2)>2 && flightLift(mark,a)<.01 && flightLift(mark,b)<.01 && flightLift(mark,c)<.01)
  assert.ok(flightLift(mark,(a+b)/2)<flightLift(mark,a/2)*.4)
  assert.equal(flightLift(mark,f.length),0)
})

test('a car flies away from what hit it, and never at a wall beside it',()=>{
  assert.equal(chooseFlight(blow({right:1})).side,-1)
  assert.equal(chooseFlight(blow({right:-1})).side,1)
  assert.equal(chooseFlight(blow({right:1,room:[.5,12]})).side,1)
  assert.equal(chooseFlight(blow({sliding:1})).side,1)
})

test('the blow picks the flight',()=>{
  const pose=(b:Partial<Blow>)=>chooseFlight(blow(b)).pose
  assert.equal(pose({item:'mine',ahead:1}),'endOver')
  assert.equal(pose({close:9}),'vault')
  assert.equal(pose({right:1.2}),'sideRoll')
  assert.equal(pose({sliding:-1}),'corkscrew')
  assert.equal(pose({item:'shockwave',kind:'spin'}),'blown')
  assert.equal(pose({item:'firework'}),'sky')
  assert.equal(pose({exposed:true}),'whirl')
  assert.equal(pose({kind:'bounce'}),'toss')
  assert.equal(pose({confined:true}),'toss')
  for(const right of [0,1.2])for(const item of ['homing','mine']){
    const first=chooseFlight(blow({right,item}))
    assert.notEqual(chooseFlight(blow({right,item,last:first.pose})).pose,first.pose,'never the same flight twice in a row')
    assert.deepEqual(chooseFlight(blow({right,item})),first,'the same blow, the same flight')
  }
})

test('a hit costs more than it did, and mercy lasts until the car stands again',()=>{
  for(const kind of ['bounce','spin','flip'] as const){
    assert.ok(hitCost[kind].blow*hitCost[kind].landing<reactionSpec[kind].speed,kind)
    assert.ok(hitCost[kind].shelter>.5)
  }
  assert.equal(hitCost.wobble.blow,reactionSpec.wobble.speed)
})

test('a thrown car sheds sparks and draws nothing behind it along its way',()=>{
  let sparks=0, laid=0
  const layer={sparks:{seconds:{value:0},add(){sparks++}},threads:{to(){laid++}}} as unknown as ShowLayer
  const show=new FlightFx(layer,()=>0), car=new T.Object3D()
  const mark=marks.find(m=>flightOf(m)!.turn && !m.soft && m.kind==='flip') as ReactionMark, f=flightOf(mark)!
  for(let t=0;t<f.length;t+=1/60){
    show.begin()
    car.position.set(0,flightLift(mark,t),-40*t)
    show.car(car,mark,t,40,t,1/60)
  }
  assert.ok(sparks>40,'sparks: '+sparks)
  assert.equal(laid,0)
})
