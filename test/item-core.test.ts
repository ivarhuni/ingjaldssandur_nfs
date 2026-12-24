import { strict as assert } from 'node:assert'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { cars } from '../src/cars'
import { blastRadius, bucketFor, deckFor, drawItem, drawTables, drawWeight, eligibleKinds, exposedSeat, gateOpen,
  heavyLock, invertingPoses, itemBuckets, itemHint, itemKinds, itemName, laneBias, lockFor, reactionClasses, reactionFor,
  sharedKinds, tierOf, type DrawSeat, type ItemLane } from '../src/item-core'

const lanes:ItemLane[]=['help','mix','attack']
const brekka=deckFor('brekka')

test('every draw table row deals, the jumper and the umbrella wait for new paint, and lane bias never removes a prize',()=>{
  for(const bucket of itemBuckets){
    assert.ok(drawTables[bucket].reduce((a,b)=>a+b,0)>60,bucket)
    assert.equal(drawTables[bucket].length,sharedKinds.length+1)
  }
  for(const lane of lanes)for(const value of Object.values(laneBias[lane]))assert.ok(value!>=1)
  for(const trackId of ['brekka','saebol','airport','plain'])for(const bucket of itemBuckets){
    const deck=deckFor(trackId)
    const plain=eligibleKinds(deck,bucket,'mix')
    for(const lane of lanes){
      assert.deepEqual(eligibleKinds(deck,bucket,lane),plain,trackId+' '+bucket+' '+lane)
      // Every weighted kind can actually come out of the draw.
      const seat:DrawSeat={deck,bucket,lane,rank:12,count:12,behindLeader:1000,separatedLast:true,fireworkInFlight:false}
      const seen=new Set(Array.from({length:4000},(_,i)=>drawItem(seat,(i+.5)/4000)))
      for(const kind of plain)assert.ok(seen.has(kind),trackId+' '+bucket+' '+lane+' '+kind)
    }
  }
})

test('each circuit deals the nineteen shared items plus its own special',()=>{
  assert.equal(sharedKinds.length,19)
  assert.deepEqual(deckFor('brekka').slice(19),['balebomb'])
  assert.deepEqual(deckFor('saebol').slice(19),['wave'])
  assert.deepEqual(deckFor('airport').slice(19),['jet'])
  assert.deepEqual(deckFor('training'),sharedKinds)
  // The special weighs nothing off its home circuit.
  assert.equal(drawWeight(deckFor('saebol'),'pack','mix','balebomb'),0)
  assert.equal(drawWeight(brekka,'pack','mix','balebomb'),drawTables.pack[sharedKinds.length])
})

test('the bucket selector matches the circuits',()=>{
  assert.equal(bucketFor(1,12,false,false),'lead')
  assert.equal(bucketFor(1,12,true,false),'frontRun')
  assert.equal(bucketFor(4,12,true,true),'lastRun')
  assert.equal(bucketFor(12,12,false,true),'recover')
  assert.equal(bucketFor(12,12,false,false),'chase')
  assert.equal(bucketFor(5,12,false,false),'pack')
})

test('the rocket ride and the New Year rocket are gated before the weights',()=>{
  const seat={rank:9,count:12,behindLeader:0,separatedLast:false,fireworkInFlight:false}
  assert.equal(gateOpen('ride',seat),false)
  assert.equal(gateOpen('ride',{...seat,behindLeader:250}),true)
  assert.equal(gateOpen('ride',{...seat,separatedLast:true}),true)
  assert.equal(gateOpen('firework',{...seat,behindLeader:299}),false)
  assert.equal(gateOpen('firework',{...seat,behindLeader:300}),true)
  assert.equal(gateOpen('firework',{...seat,behindLeader:400,fireworkInFlight:true}),false)
  // Never the top half, however far behind.
  for(const kind of ['ride','firework'] as const){
    assert.equal(gateOpen(kind,{...seat,rank:6,behindLeader:900,separatedLast:true}),false)
  }
  assert.equal(gateOpen('bazooka',{...seat,rank:1}),true)
  const draw:DrawSeat={...seat,deck:brekka,bucket:'recover',lane:'help'}
  for(let i=0;i<2000;i++)assert.ok(!['ride','firework'].includes(drawItem(draw,i/2000)))
  const open:DrawSeat={...draw,behindLeader:400}
  const seen=new Set(Array.from({length:2000},(_,i)=>drawItem(open,i/2000)))
  assert.ok(seen.has('ride') && seen.has('firework'))
})

test('the previous prize is skipped while anything else can be drawn',()=>{
  const seat:DrawSeat={deck:brekka,bucket:'frontRun',lane:'mix',rank:1,count:4,behindLeader:0,
    separatedLast:false,fireworkInFlight:false,previous:'shield'}
  for(let i=0;i<1000;i++)assert.notEqual(drawItem(seat,i/1000),'shield')
  const only:DrawSeat={...seat,deck:['shield']}
  assert.equal(drawItem(only,.5),'shield')
})

test('all twenty-two kinds each have a name and a hint in both languages',()=>{
  assert.equal(itemKinds.length,22)
  for(const language of ['en','is'] as const){
    setLanguage(language)
    const names=new Set<string>()
    for(const kind of itemKinds){
      assert.ok(itemName(kind).length>1 && itemHint(kind).length>3,kind)
      names.add(itemName(kind))
    }
    assert.equal(names.size,22)
  }
  setLanguage('is')
  assert.equal(itemName('bazooka'),'Basúka')
  assert.equal(itemName('gatling'),'Boltabyssa')
  setLanguage('en')
  assert.equal(itemName('firework'),'New Year rocket')
})

test('tiers: the rare ones and home specials, jackpot catch-up items',()=>{
  assert.deepEqual(itemKinds.filter(k=>tierOf(k)==='jackpot'),['ride','firework'])
  assert.deepEqual(itemKinds.filter(k=>tierOf(k)==='rare'),['homing','waffle','crane','ram','elf','geyser','balebomb','wave','jet'])
})

test('assisted reactions never carry a control lock',()=>{
  for(const reaction of reactionClasses)assert.equal(lockFor(reaction,true),0)
  // A tractor takes a shorter lock; an assisted one still none. The unassisted
  // durations themselves are owned by reaction-pose.test.ts (lock durations).
  assert.ok(heavyLock>0 && heavyLock<1)
  for(const reaction of reactionClasses)assert.equal(lockFor(reaction,false,true),lockFor(reaction,false)*heavyLock,reaction)
  assert.equal(lockFor('flip',true,true),0)
})

test('reaction classes follow the item and the offset',()=>{
  assert.equal(reactionFor('bazooka',.5,false,false).reaction,'flip')
  assert.equal(reactionFor('bazooka',1.2,false,false).reaction,'spin')
  assert.equal(reactionFor('bazooka',2,false,false,{edge:true}).reaction,'bounce')
  assert.equal(reactionFor('homing',0,false,false).reaction,'flip')
  // Opus cards 1 and 2: an assisted target is spun, never flipped.
  assert.equal(reactionFor('bazooka',.5,true,false).reaction,'spin')
  assert.equal(reactionFor('bazooka',2,true,false,{edge:true}).reaction,'bounce')
  assert.equal(reactionFor('homing',0,true,false).reaction,'spin')
  assert.equal(reactionFor('homing',5,true,false).reaction,null)
  assert.equal(reactionFor('gatling',0,false,false,{pelts:7}).reaction,'wobble')
  assert.equal(reactionFor('gatling',0,false,false,{pelts:8}).reaction,'spin')
  assert.equal(reactionFor('gatling',0,true,false,{pelts:11}).reaction,'wobble')
  assert.equal(reactionFor('gatling',0,true,false,{pelts:12}).reaction,'spin')
  assert.equal(reactionFor('mine',2,false,false).reaction,'flip')
  assert.equal(reactionFor('mine',4,false,false).reaction,'bounce')
  assert.equal(reactionFor('mine',6,false,false).reaction,null)
  assert.equal(reactionFor('shockwave',4,false,false).reaction,'spin')
  assert.equal(reactionFor('shockwave',8,false,false).reaction,'bounce')
  assert.equal(reactionFor('shockwave',11,false,false).reaction,'wobble')
  assert.equal(reactionFor('firework',0,false,false,{target:true}).reaction,'flip')
  assert.equal(reactionFor('firework',0,true,false,{target:true}).reaction,'bounce')
  assert.equal(reactionFor('firework',5,false,false).reaction,'bounce')
  assert.equal(reactionFor('jet',0,false,false).reaction,'spin')
  assert.equal(reactionFor('jet',0,true,false).reaction,'bounce')
  assert.equal(reactionFor('wave',0,false,false).reaction,'bounce')
  assert.equal(reactionFor('shield',0,false,false).reaction,null)
  assert.equal(reactionFor('mine',1,false,false).pose,'frontFlip')
  assert.equal(reactionFor('bazooka',0,false,false).pose,'barrelRoll')
  assert.equal(blastRadius('mine'),5)
  assert.equal(blastRadius('mine',.5),2.5)
  assert.equal(blastRadius('turbo'),0)
})

test('the Surtur 900 and every Massey are exposed seats and never invert',()=>{
  const exposed=cars.filter(car=>exposedSeat(car.id)).map(car=>car.id)
  const masseys=cars.filter(car=>car.make==='Massey Ferguson').map(car=>car.id)
  assert.ok(masseys.length>=5)
  assert.deepEqual(exposed.sort(),[...masseys,'motorbike'].sort())
  assert.equal(cars.find(car=>car.id==='motorbike')!.model,'Surtur 900')
  for(const car of cars)for(const kind of itemKinds)for(const offset of [0,.5,1,2,4,8,11])for(const assisted of [false,true]){
    const {pose}=reactionFor(kind,offset,assisted,exposedSeat(car.id),{target:true,pelts:12})
    if(exposedSeat(car.id))assert.ok(!pose || !invertingPoses.includes(pose),car.id+' '+kind)
    if(pose && reactionFor(kind,offset,assisted,exposedSeat(car.id),{target:true,pelts:12}).reaction==='flip')
      assert.equal(pose==='hopSpin',exposedSeat(car.id),car.id+' '+kind)
  }
})
