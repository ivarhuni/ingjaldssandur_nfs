import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { blastCap, blastLayers, blastTime, flatCorner, flatQuad, ItemBlasts, type BlastSize } from '../src/item-blasts'
import { blastBudgets } from '../src/particle-detail'
import { QuietZones, quietFlock, quietPoints, quietPropReach } from '../src/item-quiet'
import { makeScenery } from '../src/scenery'
import { featureAnchor } from '../src/course-cards'
import { impactVoice } from '../src/impact-kit'
import { impacts, type Impact } from '../src/impact-events'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { raceFestival } from '../src/race-festival'
import { TrackPowers } from '../src/track-powers'
import { racingTracks, tracks } from '../src/tracks'

const tiers=['high','medium','low'] as const
const kit=(tier:typeof tiers[number]='high')=>new ItemBlasts(blastBudgets[tier])
const boom=(b:ItemBlasts,id:number,size:BlastSize='M',x=0,z=0,age=0,quiet=false)=>
  b.blast(id,size,'bale',x,0,z,size==='S'?1.5:4,'circuit',quiet,age)

test('one boom draws the counts of §2.7 on every tier, and an L boom half as many again',()=>{
  for(const tier of tiers) for(const size of ['M','L'] as const){
    const budget=blastBudgets[tier], scale=size==='L'?1.5:1, n=(v:number)=>Math.round(v*scale)
    const b=kit(tier)
    boom(b,1,size)
    b.update(10,undefined,true)
    b.update(10.02,undefined,true)
    assert.equal(b.drawn.flash,1)
    assert.equal(b.drawn.ring,1)
    assert.equal(b.drawn.light,1)
    assert.equal(b.drawn.dome,budget.dome)
    b.update(10.05,undefined,true)
    const at=b.drawn
    assert.deepEqual([at.fire,at.surface,at.sparks,at.stars,at.debris],
      [n(budget.fire),n(budget.surface),n(budget.sparks),n(budget.stars),n(budget.debris)],`${tier} ${size}`)
    b.update(10.6,undefined,true)
    assert.equal(b.drawn.smoke,n(budget.smoke),`${tier} ${size} smoke`)
    b.update(14,undefined,true)
    assert.equal(b.drawn.scorch,1)
    b.update(10+blastTime.scorch+.01,undefined,true)
    assert.equal(b.live,0)
  }
  // An S pop is six sprites and no debris.
  const pop=blastLayers('S',false,blastBudgets.high)
  assert.equal(pop.stars+pop.smoke+pop.sparks+pop.confetti,6)
  assert.equal(pop.debris+pop.fire+pop.scorch+pop.flash,0)
})

test('twelve L booms at once stay inside every pool, and smoke gives way before fire',()=>{
  for(const tier of tiers){
    const budget=blastBudgets[tier], b=kit(tier)
    for(let i=0;i<12;i++)boom(b,i+1,'L',i*3,-20)
    for(let clock=5;clock<5+blastTime.scorch;clock+=.05){
      b.update(clock,undefined,true)
      assert.ok(b.alpha.geometry.instanceCount<=budget.alpha)
      assert.ok(b.additive.geometry.instanceCount<=budget.additive)
      assert.ok(b.debris.count<=budget.debrisPool)
      assert.ok(b.domes.count<=blastCap.domes)
      assert.ok(b.words.geometry.instanceCount<=2)
      // Every fire puff that is alive is drawn.
      if(clock<5.3) assert.equal(b.drawn.fire,12*Math.round(budget.fire*1.5),`${tier} at ${clock}`)
      if(clock>5.4 && clock<5.5 && tier==='low') {
        assert.equal(b.alpha.geometry.instanceCount,budget.alpha)
        assert.ok(b.drawn.smoke<12*Math.round(budget.smoke*1.5))
      }
    }
  }
})

test('a blast starts at the clock minus its event age, freezes on pause and clears on retry',()=>{
  const b=kit()
  boom(b,7,'M',0,0,.3)
  b.update(20,undefined,true)
  assert.deepEqual(b.ages().map(a=>+a.age.toFixed(9)),[.3])
  const before=[...b.alpha.spot.slice(0,b.alpha.geometry.instanceCount*4)]
  // Paused: the clock does not move and nothing changes.
  b.update(20,undefined,true)
  b.update(20,undefined,true)
  assert.deepEqual([...b.alpha.spot.slice(0,b.alpha.geometry.instanceCount*4)],before)
  // A known id is ignored.
  assert.equal(boom(b,7,'M',0,0,0),false)
  // Retry rewinds the clock: everything clears.
  b.update(0,undefined,true)
  assert.equal(b.live,0)
  assert.equal(b.alpha.geometry.instanceCount,0)
})

test('at most three flash cards start in any one second',()=>{
  const b=kit()
  for(let i=0;i<20;i++){
    boom(b,i+1,'M',i,0)
    b.update(1+i*.1,undefined,true)
  }
  // Twenty booms in two seconds: three in each one-second window.
  assert.ok(b.flashCount<=7,String(b.flashCount))
  const starts=b.ages().filter(a=>a.flash).map(a=>2.9-a.age).sort((x,y)=>x-y)
  for(const s of starts)assert.ok(starts.filter(t=>t>s-1+1e-9 && t<=s).length<=3)
  // The rest keep their fire and smoke.
  b.update(2.95,undefined,true)
  assert.ok(b.drawn.fire>0)
})

test('a quiet blast draws stars and confetti, no fire, soot, debris or scorch',()=>{
  const b=kit()
  boom(b,3,'M',0,0,0,true)
  let stars=0, confetti=0
  for(let clock=1;clock<10;clock+=.05){
    b.update(clock,undefined,true)
    const d=b.drawn
    assert.equal(d.fire+d.smoke+d.surface+d.debris+d.scorch+d.flash+d.dome,0)
    stars+=d.stars
    confetti+=d.confetti
  }
  assert.ok(stars>0 && confetti>0)
})

test('the kit adds no light and creates no material, texture or geometry after construction',()=>{
  const scene=new T.Scene(), b=kit()
  scene.add(b.root)
  const id=(o:object)=>(o as {id:number}).id
  const probe=()=>[id(new T.MeshBasicMaterial()),id(new T.Texture()),id(new T.BufferGeometry())]
  const before=probe()
  for(let i=0;i<6;i++)boom(b,i+1,i%2?'L':'M',i*4,-15)
  b.smash(99,0,1.3,-10,0xffac18,0)
  for(let clock=0;clock<3;clock+=1/60)b.update(clock,undefined,clock<1.5)
  b.prime()
  const after=probe()
  assert.deepEqual(after,before.map(id=>id+1))
  let lights=0
  scene.traverse(node=>{if(node instanceof T.Light)lights++})
  assert.equal(lights,0)
})

test('cover: one M boom 15 m ahead stays under 5 screens, six booms in half a second under 8',()=>{
  const camera=new T.PerspectiveCamera(62,1280/720,.1,2000)
  camera.position.set(0,2.9,0)
  camera.lookAt(0,1,-15)
  camera.updateMatrixWorld()
  const one=kit()
  boom(one,1,'M',0,-15)
  let peak=0
  for(let clock=0;clock<2.3;clock+=1/60){
    one.update(clock,camera,true)
    peak=Math.max(peak,one.cover(camera))
  }
  assert.ok(peak<=5 && peak>.02,String(peak))
  console.log('cover',{one:peak})
  const six=kit()
  let peakSix=0
  for(let clock=0;clock<2.8;clock+=1/60){
    const k=Math.floor(clock/.1)
    if(k<6)boom(six,k+1,'M',(k-2.5)*3,-15-2*k)
    six.update(clock,camera,true)
    peakSix=Math.max(peakSix,six.cover(camera))
  }
  assert.ok(peakSix<=8,String(peakSix))
  console.log('cover',{six:peakSix})
})

test('every roadside sheep and every gull perch sits in a quiet zone built from the placed scene',()=>{
  const station=(track:typeof racingTracks[number],p:T.Vector3)=>{
    let best=Infinity, at=0
    for(let s=0;s<track.length;s+=1){
      const f=track.at(s).position, d=Math.hypot(f.x-p.x,f.z-p.z)
      if(d<best){best=d;at=s}
    }
    return {at,gap:best-track.width/2}
  }
  let sheep=0
  for(const track of racingTracks){
    const scene=new T.Group()
    const fair=raceFestival(track,'day',()=>0)
    if(fair)scene.add(fair.root)
    scene.add(makeScenery(track,'day'))
    const zones=new QuietZones(track,quietPoints(scene))
    scene.updateMatrixWorld(true)
    const matrix=new T.Matrix4()
    scene.traverse(o=>{
      if(o.name!==quietFlock)return
      const flock=o as T.InstancedMesh
      for(let i=0;i<flock.count;i++){
        flock.getMatrixAt(i,matrix)
        const p=new T.Vector3().setFromMatrixPosition(matrix.premultiply(flock.matrixWorld))
        const {at,gap}=station(track,p)
        if(gap>quietPropReach)continue
        sheep++
        assert.ok(zones.at(at),`${track.id}: sheep beside station ${at} is not quiet`)
      }
    })
    if(track.id==='saebol-1'){
      const line=featureAnchor('saebol-1.gulls','gulls.line')
      for(const perch of [26,36,49,68])assert.ok(zones.at(line+perch),'gull perch at '+(line+perch))
      assert.ok(zones.at(1028))
    }
    if(track.id==='hraun')assert.ok(zones.at(446),'straw greeter')
    if(track.id==='saebol-3')assert.ok(zones.at(426),'farm parade')
  }
  assert.ok(sheep>20,'sheep found: '+sheep)
})

test('a hit beside a placed sheep booms quietly, 6 dB down',()=>{
  const track=racingTracks.find(t=>t.id==='brekka')!, car=cars[0]
  const scene=new T.Group()
  scene.add(makeScenery(track,'day'))
  const fx=new TrackPowers(track,'day')
  scene.add(fx.root)
  const zones=new QuietZones(track,quietPoints(scene))
  const quietStation=zones.stations[0], loud=quietStation+200
  assert.ok(!zones.at(loud))
  const race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {
    race.items.events.push(
      {id:31,kind:'hit',racer:3,owner:4,item:'bale',reaction:'spin',distance:quietStation,lateral:0,age:0},
      {id:32,kind:'hit',racer:4,owner:3,item:'bale',reaction:'spin',distance:loud,lateral:0,age:0})
    fx.update(race,race,true)
    const [quiet,full]=heard.filter(e=>e.kind==='boom')
    assert.ok(Math.abs(impactVoice('boom',quiet.intensity).gain/impactVoice('boom',full.intensity).gain-.5)<.01)
  } finally {stop()}
})

test('a hit sends one boom, the hit seat feels its reaction and a cog smash shakes only its collector',()=>{
  const car=cars[0], track=racingTracks[0]
  const race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  const fx=new TrackPowers(track,'day')
  const heard:Impact[]=[]
  const stop=impacts.subscribe(e=>heard.push({...e}))
  try {
    const at=race.player.distance+30
    race.items.events.push(
      {id:901,kind:'hit',racer:0,owner:3,item:'bale',reaction:'flip',distance:race.player.distance,lateral:0,age:0},
      {id:902,kind:'hit',racer:4,owner:0,item:'tyre',reaction:'spin',distance:at,lateral:1,age:0},
      {id:903,kind:'pickup',racer:0,item:'tyre',distance:race.player.distance,lateral:0,age:0},
      {id:904,kind:'pickup',racer:5,item:'tyre',distance:at,lateral:0,age:0},
      {id:905,kind:'hit',racer:5,item:'oil',distance:at,lateral:0,age:0})
    for(let i=0;i<3;i++)fx.update(race,race,true)
    const booms=heard.filter(e=>e.kind==='boom')
    assert.equal(booms.length,2)
    assert.ok(booms.every(e=>e.seat===-1 && e.audio && e.cause==='blast' && Math.abs(e.intensity-.85)<1e-9))
    const own=heard.filter(e=>e.seat===0)
    assert.deepEqual(own.map(e=>[e.kind,e.shake,e.punch,e.audio]),[['crash',.55,3,false],['crash',.08,2,false]])
    assert.equal(fx.blasts.live,4)
  } finally {stop()}
})
