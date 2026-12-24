import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { turboSeconds } from '../src/circuit-drift'
import { CircuitHost, CircuitPlayback } from '../src/network-circuit-sim'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { SplitRace } from '../src/split-race'
import { baleTime, itemTime, oilFootprint, oilTime, parcelTime } from '../src/race-items'
import { road624 } from '../src/road-624'
import { TrackPowers } from '../src/track-powers'
import { racingTracks, tracks } from '../src/tracks'
import { onTodaysDeck } from './item-roster'

const car=cars[0]
const grid=(t=tracks[0],turn:0|1=0)=>new Race(t,car,makeTune(car),false,'rookie',turn)
const layers=(fx:TrackPowers,name:string)=>fx.root.getObjectByName(name) as InstancedMesh
const cogs=(fx:TrackPowers)=>layers(fx,'Shields, cogs and stars')
const sparks=(fx:TrackPowers)=>layers(fx,'Stubble and sparks')
const marks=(fx:TrackPowers)=>layers(fx,'Glints and ground effects')
const ruts=(fx:TrackPowers)=>fx.root.getObjectByName('Peat ruts') as Mesh<BufferGeometry,ShaderMaterial>
const center=(mesh:InstancedMesh,i=0)=>{
  const m=new Matrix4()
  mesh.getMatrixAt(i,m)
  return new Vector3().setFromMatrixPosition(m)
}
function pose(race:Race) {
  race.countdown=0
  race.player.lateral=0
  race.player.distance=race.items.gates[0].distance-20
}
function paint(mesh:InstancedMesh,i:number) {
  const c=new Color()
  mesh.getColorAt(i,c)
  return c.getHex()
}

test('every race draws cogs over the real pickup lanes and lays one steel lane for each boost and one batch of ruts',()=>{
  for(const track of tracks) {
    const race=grid(track),fx=new TrackPowers(track,'day')
    pose(race)
    fx.update(race,race,true)
    assert.equal(cogs(fx).count,3,track.id)
    assert.deepEqual([0,1,2].map(i=>paint(cogs(fx),i)),[0x1cbeff,0xffac18,0xff4438])
    const silhouettes=cogs(fx).geometry.getAttribute('silhouette')
    assert.deepEqual([0,1,2].map(i=>silhouettes.getX(i)),[1,2,3])
    for(let i=0;i<3;i++){
      const g=race.items.gates[i], f=track.at(g.distance)
      const offset=center(cogs(fx),i).sub(f.position)
      assert(Math.abs(offset.dot(f.right)-g.lateral)<.001,track.id)
      // Below the driver's eyes, clear of the road ahead.
      assert(offset.y>1&&offset.y<1.2)
    }
    const {geometry}=ruts(fx)
    const position=geometry.getAttribute('position'), mark=geometry.getAttribute('mark')
    assert.equal(position.count,mark.count)
    assert(position.array.every(Number.isFinite),track.id)
    let i=0
    for(const g of race.items.gates){
      if(g.kind!=='mud') continue
      assert.equal(mark.getY(i),0)
      let raised=false
      do {
        const a=new Vector3().fromBufferAttribute(position,i)
        assert(Math.abs(a.distanceTo(new Vector3().fromBufferAttribute(position,i+5))-g.width)<.01,track.id)
        if(position.getY(i+1)>a.y+.1)raised=true
        i+=6
      } while(mark.getY(i-6)<1)
      assert(raised)
    }
    assert.equal(i,mark.count)
    const pads=race.items.gates.filter(g=>g.kind==='pad').length, muds=race.items.gates.filter(g=>g.kind==='mud').length
    const built=fx.root.getObjectByName('Boost lanes')!.children.length
    assert.equal(built,pads+(racingTracks.includes(track)?muds:0),track.id)
    assert.equal(fx.root.children.filter(c=>c.visible).length,3)
  }
})

test('repacked item buffers replace a skipped draw with just the next visible rows',()=>{
  const race=grid(racingTracks[0]),fx=new TrackPowers(race.track,'day')
  pose(race)
  const crates=race.items.gates.filter(g=>g.kind==='crate')
  const gears=cogs(fx),glints=marks(fx)
  const spans=new Map<BufferAttribute,object>()
  function update(count:number,draw=true) {
    crates.forEach((g,i)=>g.cooldown=i<count?0:1)
    const version=gears.instanceMatrix.version
    fx.update(race,race,true)
    assert.equal(gears.count,count)
    if(!count)assert.equal(gears.instanceMatrix.version,version)
    for(const mesh of [gears,glints]){
      if(!mesh.visible)continue
      const data=mesh.geometry.getAttribute(mesh===gears?'silhouette':'detail') as BufferAttribute
      for(const a of [mesh.instanceMatrix,mesh.instanceColor!,data]){
        assert.deepEqual(a.updateRanges,[{start:0,count:mesh.count*a.itemSize}])
        if(spans.has(a))assert.equal(a.updateRanges[0],spans.get(a))
        spans.set(a,a.updateRanges[0])
        if(draw)a.onUploadCallback()
      }
    }
  }
  update(3)
  update(3,false)
  update(1)
  update(2,false)
  update(0)
  update(3)
})

test('race effects clear on event suppression, cooldown, camera overtake and restart',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'aurora')
  pose(race)
  const gate=race.items.gates[1]
  gate.cooldown=.4
  fx.update(race,race,true,true)
  // The prime draw also reveals the blast kit and the hot-shot kit.
  assert.equal(fx.root.children.filter(c=>c.visible).length,9)
  fx.update(race,race,true)
  assert.equal(cogs(fx).count,2)
  assert.equal(sparks(fx).count,0)
  gate.cooldown=0
  race.player.distance+=race.track.length
  fx.update(race,race,true)
  assert.equal(cogs(fx).count,3)
  race.player.distance=gate.distance+1.5
  fx.update(race,race,true)
  assert.equal(cogs(fx).count,2)
  fx.update(race,race,true,false,true)
  assert.equal(cogs(fx).count,0)
  race.items.setEnabled(false)
  fx.update(race,race,true)
  assert(!fx.root.visible)
  const turn=grid(race.track,1)
  pose(turn)
  fx.update(turn,turn,true)
  assert(fx.root.visible && ruts(fx).visible)
  // A lap alone has no prizes, and no flags stand at the next hop (23 December 2026).
  assert.equal(cogs(fx).count,0)
  const descent=grid(road624)
  fx.update(descent,descent,true)
  assert(!fx.root.visible)
})

test('each driver keeps the cue of the hop he can reach as the fork locks, and no flag stands on the road',()=>{
  const track=racingTracks.find(t=>t.id==='saebol')!
  const fork=raceStunts(track).forks[0]
  const fx=new TrackPowers(track,'day')
  const m=cogs(fx),data=m.geometry.getAttribute('silhouette')
  function flags(r:Race) {
    fx.update(r,r,true)
    return Array.from({length:m.count},(_,i)=>data.getX(i)).filter(x=>x===4).length
  }
  const gas={throttle:1,steer:0,brake:0,handbrake:false,clutch:0,reset:false,boost:false,shiftUp:false,shiftDown:false}
  for(const side of [-1,1]) {
    const first=new Race(track,car,makeTune(car),false,'rookie',0,true,cars.slice(1,12))
    const pair=new SplitRace(first,makeTune(cars[1]))
    const {second}=pair
    first.countdown=second.countdown=0
    for(const r of [first,second])
      Object.assign(r.player,{distance:fork.start,lateral:(r===first?side:-side)*4.8,speed:35})
    pair.step(1/120,gas,gas)
    for(const r of [first,second]) {
      assert.equal(r.padHop!.cue,'flags')
      assert.equal(flags(r),0)
    }
    for(let i=0;i<100 && (!first.player.branch || !second.player.branch);i++)pair.step(1/120,gas,gas)
    for(const r of [first,second]) {
      assert.ok(r.player.branch)
      const correct=r.player.branch===fork.fastSide
      assert.equal(r.padHop!.cue,correct?'flags':undefined)
      assert.equal(flags(r),0)
    }
  }
})

test('no flag stands at the first boost sill, and landing stars hold still with reduced motion',()=>{
  const r=grid(tracks[0],1),fx=new TrackPowers(r.track,'aurora')
  const hop=r.padHop!,g=hop.target!,sill=g.distance-g.length*.5
  Object.assign(r.player,{distance:sill-14,lateral:g.lateral,speed:35})
  fx.update(r,r,false)
  const kinds=cogs(fx).geometry.getAttribute('silhouette')
  const flags=()=>Array.from({length:cogs(fx).count},(_,i)=>i).filter(i=>kinds.getX(i)===4)
  assert.equal(flags().length,0)
  r.player.distance=sill+4
  hop.flash=1
  fx.update(r,r,false)
  assert.equal(flags().length,0)
  const stars=()=>Array.from({length:cogs(fx).count},(_,i)=>i).filter(i=>kinds.getX(i)===3 && paint(cogs(fx),i)===0xffc147).map(i=>center(cogs(fx),i))
  const first=stars()
  assert.equal(first.length,2)
  hop.flash=.6
  fx.update(r,r,false)
  assert.deepEqual(stars(),first)
  hop.flash=0
  fx.update(r,r,false)
  assert.equal(stars().length,0)
})

test('reduced motion keeps drift and release colours with no bob, spark or traveling lane sweep',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'rain')
  pose(race)
  race.driftCharge=.82
  race.driftTier=2
  fx.update(race,race,false)
  const positions=cogs(fx).instanceMatrix.array.slice()
  const rearColor=()=>paint(marks(fx),marks(fx).count-1)
  assert.equal(rearColor(),0xffc147)
  race.time+=2
  race.driftCharge=race.driftTier=0
  race.miniTurbo=.4
  race.miniTurboTier=3
  fx.update(race,race,false)
  assert.deepEqual(cogs(fx).instanceMatrix.array,positions)
  assert.equal(fx['lanes'].run.value,0)
  assert.equal(rearColor(),0xff83c8)
  assert.equal(sparks(fx).count,0)
  fx.update(race,race,true)
  assert.notDeepEqual(cogs(fx).instanceMatrix.array,positions)
  assert(sparks(fx).count>0)
})

test('each drift chime adds a spoke rooted at each sliding rear tread, including the single motorcycle wheel',()=>{
  const track=racingTracks[0],fx=new TrackPowers(track,'day')
  const m=marks(fx),data=m.geometry.getAttribute('detail'),matrix=new Matrix4()
  for(const [id,axle,half] of [['cx30',1.36,.82],['massey',1.18,.99],['motorbike',.735,0]] as const) {
    const car=cars.find(c=>c.id===id)!
    const race=new Race(track,car,makeTune(car),false,'rookie',1)
    const r=race.player
    Object.assign(r,{distance:319,lateral:1.7,yaw:-.41,speed:42,sideSpeed:-4})
    const road=track.at(r.distance)
    const normal=new Vector3().crossVectors(road.right,road.forward).normalize()
    const local=new Matrix4().makeBasis(road.right,normal,road.forward.negate())
      .setPosition(road.position.addScaledVector(road.right,r.lateral))
      .multiply(new Matrix4().makeRotationY(-r.yaw)).invert()
    for(const tier of [1,2,3]) {
      race.driftTier=tier
      race.driftCharge=tier/3
      fx.update(race,race,true)
      const roots:number[]=[]
      for(let i=0;i<m.count;i++)if(data.getX(i)===22){
        assert.equal(paint(m,i),[0,0x5de8ee,0xffc147,0xff83c8][tier])
        m.getMatrixAt(i,matrix)
        matrix.premultiply(local)
        const base=new Vector3(0,-1,0).applyMatrix4(matrix)
        const tip=new Vector3(0,1,0).applyMatrix4(matrix)
        if(tip.z-base.z<1)continue // short chips fly away from the roots
        assert.ok(Math.abs(base.z-axle)<.001 && base.y>0 && base.y<.1,id)
        assert.ok(Math.abs(Math.abs(base.x)-half)<.001,id)
        roots.push(Math.round(base.x))
      }
      assert.equal(roots.length,tier*(half?2:1),id)
      if(half)assert.equal(roots.filter(x=>x>0).length,tier,id)
    }
  }
})

test('turbo, strip and corner help defer the drift flare until the earned burst fires',()=>{
  const race=grid(racingTracks[0]),fx=new TrackPowers(race.track,'day')
  pose(race)
  race.player.speed=42
  race.miniTurboTier=3
  race.miniTurbo=turboSeconds[3]
  const m=marks(fx),data=m.geometry.getAttribute('detail')
  const stamps=()=>{
    fx.update(race,race,true)
    const pink:number[]=[]
    for(let i=0;i<m.count;i++)if(paint(m,i)===0xff83c8)pink.push(data.getX(i))
    return pink
  }
  for(const effect of ['pad','turbo'] as const) {
    race.items.player[effect]=1
    assert.deepEqual(stamps(),[])
    race.items.player[effect]=0
  }
  race.assistBraking=.1
  assert.deepEqual(stamps(),[])
  race.assistBraking=0
  const start=stamps()
  assert.ok(start.includes(2) && start.includes(4) && start.includes(22))
  race.miniTurbo-=.4
  const sustained=stamps()
  assert.ok(!sustained.includes(2) && sustained.includes(4))
  race.miniTurbo=0
  assert.deepEqual(stamps(),[])
})

test('a rival collecting the same prize leaves the hub clear for the next driver',()=>{
  const race=grid(racingTracks[0]),fx=new TrackPowers(race.track,'rain')
  pose(race)
  const gate=race.items.gates[1],frame=race.track.at(gate.distance)
  const event={kind:'pickup' as const,age:.04,id:19,racer:1,distance:gate.distance,lateral:gate.lateral,item:'turbo' as const}
  race.items.events.push(event)
  fx.update(race,race,true)
  const flecks=sparks(fx)
  assert.ok(flecks.count>0)
  const side=(i:number)=>Math.abs(center(flecks,i).sub(frame.position).dot(frame.right)-gate.lateral)
  for(let i=0;i<flecks.count;i++)assert.ok(side(i)>.8)
  event.racer=0
  fx.update(race,race,true)
  assert.ok(flecks.count>0 && side(0)<.2)
})

test('magnet arcs fade behind the camera car and remain visible when following a different seat',()=>{
  const race=grid(racingTracks[0]),fx=new TrackPowers(race.track,'day')
  pose(race)
  race.items.states[1].magnet=3
  const arc=(gap:number)=>{
    race.racers[1].distance=race.player.distance+gap
    fx.update(race,race,true)
    const layer=marks(fx),data=layer.geometry.getAttribute('detail')
    for(let i=0;i<layer.count;i++)if(data.getX(i)===5)return data.getY(i)
    return 0
  }
  assert.equal(arc(-4),0)
  assert.ok(arc(0)>.1 && arc(0)<arc(5))
  assert.ok(arc(5)>.9)
  race.items.playerIndex=1
  assert.ok(arc(0)>.9)
})

test('pooled projectiles, magnetic pickup and shield align with their simulation states',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day')
  pose(race)
  const {items}=race
  const gate=items.gates[1]
  items.player.shield=4
  items.player.magnet=4
  for(const kind of ['bale','tyre','oil'] as const) {
    items.shots.push({kind,distance:gate.distance,lateral:0,owner:1,target:0,speed:35,sideSpeed:0,life:baleTime.life-baleTime.launch/2})
  }
  const hay=layers(fx,'Rolling hay'),guard=layers(fx,'Blue guard')
  fx.update(race,race,true)
  const apex=center(hay)
  assert.equal(hay.count,1)
  assert.equal(layers(fx,'Loose wheels').count,1)
  assert.equal(guard.count,1)
  const before=sparks(fx).count
  items.shots[0].life-=baleTime.launch/2
  items.events.push({kind:'pickup',age:.085,id:1,racer:0,distance:gate.distance,lateral:0,item:'bale'})
  fx.update(race,race,true,false,true)
  assert(apex.y-center(hay).y>1)
  assert.equal(guard.count,0)
  assert(sparks(fx).count>before)
  for(const mesh of fx.root.children)if(mesh instanceof InstancedMesh){
    assert(mesh.count<=mesh.instanceMatrix.count)
    assert(mesh.instanceMatrix.array.every(Number.isFinite))
  }
  fx.update(race,race,false)
  assert.equal(sparks(fx).count,0)
  const retry=grid()
  fx.update(retry,retry,true)
  assert.equal(hay.count+guard.count+sparks(fx).count,0)
})

test('seasonal cuttings follow the outer tyre and peat follows both, with a steady reduced-motion alternative',()=>{
  const race=grid()
  pose(race)
  race.player.lateral=race.player.limit
  race.grass=1
  race.player.speed=34
  race.time=3.76
  const fx=new TrackPowers(race.track,'day'),winter=new TrackPowers(race.track,'day',true)
  fx.update(race,race,true)
  winter.update(race,race,true)
  const road=race.track.at(race.player.distance)
  const side=(i:number)=>center(sparks(fx),i).sub(road.position).dot(road.right)-race.player.lateral
  const count=sparks(fx).count
  assert(count>0)
  assert.equal(sparks(winter).count,count)
  assert.notEqual(paint(sparks(fx),0),paint(sparks(winter),0))
  for(let i=0;i<count;i++)assert(side(i)>0)
  race.grass=0
  race.items.player.slow=1
  fx.update(race,race,true)
  assert(sparks(fx).count>count)
  assert(side(0)<0&&side(sparks(fx).count-1)>0)
  fx.update(race,race,false)
  const staticMarks=marks(fx).count
  assert.equal(sparks(fx).count,0)
  race.items.player.slow=0
  fx.update(race,race,false)
  assert.equal(marks(fx).count,staticMarks-2)
})

test('oil warns approaching rivals and reaches full size with the simulated grip hazard',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'aurora',true)
  const film=marks(fx),matrix=new Matrix4()
  race.player.distance=70
  race.items.shots.push({kind:'oil',owner:1,target:-1,speed:0,sideSpeed:0,
    distance:race.player.distance+75,lateral:0,life:oilTime.life})
  const shot=race.items.shots[0]
  const data=film.geometry.getAttribute('detail')
  const markIndex=(kind:number)=>{
    for(let i=0;i<film.count;i++)if(data.getX(i)===kind)return i
    return -1
  }
  const width=(kind=3)=>{
    const i=markIndex(kind)
    assert(i>=0)
    film.getMatrixAt(i,matrix)
    return new Vector3().setFromMatrixScale(matrix).x
  }
  fx.update(race,race,true)
  const starting=width()
  assert.equal(paint(film,markIndex(3)),0)
  assert(Math.abs(width(10)-oilFootprint.halfWidth)<.001)
  fx.update(race,race,false)
  const dormant=data.getY(markIndex(10))
  assert(dormant<.5)
  assert.equal(paint(film,markIndex(9)),0,'The harmless droplet must be hollow even without motion')
  shot.life-=oilTime.prime
  fx.update(race,race,true)
  const full=width(),warning=film.count
  assert(full>starting*2)
  assert.equal(paint(film,markIndex(3)),0xffffff)
  assert(Math.abs(width(10)-oilFootprint.halfWidth)<.001)
  fx.update(race,race,false)
  assert.equal(width(),full)
  assert.equal(film.count,warning)
  assert(data.getY(markIndex(10))>dormant*2)
  assert.equal(paint(film,markIndex(9)),0xb063ff)
  assert(width(16)>width(10))
  shot.distance=race.player.distance+16
  fx.update(race,race,false)
  assert.equal(markIndex(16),-1)
  assert(Math.abs(width(10)-oilFootprint.halfWidth)<.001)
  shot.distance=race.player.distance+75
  shot.owner=0
  fx.update(race,race,false)
  assert.equal(film.count,warning-3)
  race.items.playerIndex=1
  fx.update(race,race,false)
  assert.equal(film.count,warning)
  shot.owner=1
  fx.update(race,race,false)
  assert.equal(film.count,warning-3)
})

test('only the parcel thrown by the driver on camera gets a softer gold ring',()=>onTodaysDeck(()=>{
  const track=racingTracks[0],models=cars.slice(0,2)
  const host=new CircuitHost(track,models),view=new CircuitPlayback(track,models,1)
  const fx=new TrackPowers(track,'aurora'),m=marks(fx),detail=m.geometry.getAttribute('detail')
  for(const [i,race] of host.drivers.entries()){
    race.player.distance=50+i*12
    host.items.states[i].held='parcel'
  }
  host.items.stepAll(1/120,[{item:true},{item:true,itemBack:true}])
  for(let i=0;i<9;i++)host.items.stepAll(1/120,[{},{}])
  assert.ok(view.accept(host.snapshot()))
  view.sample(0)
  assert.deepEqual(view.items.shots.map(s=>[s.owner,s.speed>0]),[[1,true],[0,false]])
  for(const motion of [false,true])for(const focus of [0,1]){
    view.items.playerIndex=focus
    fx.update(view,{...view,player:view.racers[focus]},motion)
    const rings=Array.from({length:m.count},(_,i)=>i).filter(i=>detail.getX(i)===2)
    assert.equal(rings.length,2)
    for(const [index,actor] of [1,0].entries()){
      const local=actor===focus,i=rings[index]
      assert.equal(paint(m,i),local?0xffc147:0xff2744)
      assert.ok(Math.abs(detail.getY(i)-(1-.075/.69)*.84*(local?.62:1))<1e-6)
    }
  }
}))

test('a rear parcel keeps red fragments and an armed red footprint beside a new warning',()=>{
  const race=grid(racingTracks[0]),fx=new TrackPowers(race.track,'rain')
  pose(race)
  const {items}=race,m=marks(fx),data=m.geometry.getAttribute('detail'),chips=sparks(fx)
  items.player.held='parcel'
  items.step(1/120,{item:true,itemBack:true,steer:0,throttle:1,brake:0,boost:false,
    shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false})
  const shot=items.shots[0]
  assert.equal(shot.speed,0)
  fx.update(race,race,true)
  const colors=Array.from({length:chips.count},(_,i)=>paint(chips,i))
  assert.ok(colors.includes(0xff2744))
  assert.ok(!colors.includes(0xffc147))
  shot.life=parcelTime.life-parcelTime.prime-.05
  const event={racer:0,age:.45,distance:race.player.distance,lateral:0,item:'parcel' as const}
  items.events[0].age=event.age
  items.events.push({...event,id:2,kind:'block',age:.1,deflected:true},
    {...event,id:3,kind:'warning',age:0},{...event,id:4,kind:'use',item:'oil'})
  items.player.warning=1
  fx.update(race,race,false)
  const indices=Array.from({length:m.count},(_,i)=>i)
  assert.ok(!indices.some(i=>paint(m,i)===0x94ffaf))
  const rings=indices.filter(i=>data.getX(i)===2)
  assert.deepEqual(rings.map(i=>paint(m,i)),[0xff2744,0xffc147,0xb063ff])
  assert.ok(Math.abs(data.getY(rings[0])-.9)<1e-6)
  assert.ok(Math.abs(data.getY(rings[2])-(1-.45/.69)*.84)<1e-6)
})

test('a prize waits for the bumper, and hops over the roof only when every pocket is full',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day')
  pose(race)
  fx.update(race,race,false)
  const gears=cogs(fx),side=center(gears),middle=center(gears,1)
  const g=race.items.gates[1]
  race.player.distance=g.distance-g.length/2-.61
  fx.update(race,race,false)
  assert(Math.abs(center(gears,1).y-middle.y)<.01)
  const {rack}=race.items.player
  while(rack.length<race.items.pockets)rack.push({...rack[0],kind:'turbo'} as typeof rack[number])
  fx.update(race,race,false)
  const raised=center(gears,1)
  assert(raised.y>middle.y+.8)
  assert(raised.clone().setY(middle.y).distanceTo(middle)<.04)
  assert.deepEqual(center(gears),side)
  assert.equal(g.cooldown,0)
})

test('pickup, block and each impact retain distinct silhouettes at the rear quarter in reduced motion',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day')
  pose(race)
  race.player.speed=72
  const icons=new Set<number>()
  const m=marks(fx),data=m.geometry.getAttribute('detail')
  for(const [kind,item,deflected] of [['pickup','tyre'],['block','bale'],['block','oil',true],
    ['hit','tyre'],['hit','oil'],['hit','bale'],['hit','parcel']] as const){
    race.items.events.length=0
    race.items.events.push({id:7,kind,item,deflected,racer:0,age:.25,distance:race.player.distance-18,lateral:0})
    fx.update(race,race,false)
    icons.add(data.getX(m.count-1))
    if(item==='parcel')assert.equal(paint(m,m.count-1),0xff2744)
    if(kind==='hit'&&item==='tyre'){
      const rim=new Color(paint(m,m.count-1))
      assert(rim.b>rim.r&&rim.g>rim.r&&rim.b>.8,'The alloy wheel cannot read as a gold pickup')
    }
    assert(center(m,m.count-1).distanceTo(race.track.at(race.player.distance).position)<3)
    assert.equal(sparks(fx).count,0)
  }
  assert.equal(icons.size,7)
})

test('a fresh warning clears the previous save marker in both camera views',()=>{
  const race=new Race(tracks[0],car,makeTune(car),false,'rookie',0,true)
  const fx=new TrackPowers(race.track,'day'),m=marks(fx)
  pose(race)
  const save={id:7,kind:'block' as const,item:'bale' as const,deflected:true,racer:0,age:.2,
    distance:race.player.distance-7,lateral:0}
  race.items.events.push(save)
  for(const bumper of [false,true]){
    const visible=(age:number,warning:number)=>{
      save.age=age
      race.items.player.warning=warning
      fx.update(race,race,false,false,bumper)
      for(let i=0;i<m.count;i++)if(paint(m,i)===0x94ffaf)return true
      return false
    }
    assert.ok(visible(.2,0))
    assert.ok(!visible(.2,1))
    assert.ok(!visible(.45,0))
    race.items.events.push({id:8,kind:'warning',racer:0,item:'tyre',age:.1,distance:0,lateral:0})
    assert.ok(!visible(.3,0))
    race.items.events.pop()
  }
})

test('a bumper view impact stays ahead of the camera and clear of the central lane without particles',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'rain')
  pose(race)
  const r=race.player,m=marks(fx)
  race.items.events.push({id:13,kind:'hit',item:'tyre',racer:0,age:itemTime.hit,distance:r.distance-11,lateral:0})
  for(const yaw of [-.39,0,.39]){
    r.yaw=yaw
    fx.update(race,race,false,false,true)
    assert.equal(m.geometry.getAttribute('detail').getX(m.count-1),14)
    assert.equal(m.geometry.getAttribute('detail').getY(m.count-1),1)
    const matrix=new Matrix4()
    m.getMatrixAt(m.count-1,matrix)
    assert(new Vector3().setFromMatrixScale(matrix).x>.3)
    const f=race.track.at(r.distance),offset=center(m,m.count-1).sub(f.position)
    assert(offset.dot(f.forward)>3.3)
    assert(offset.dot(f.right)>1)
    assert.equal(sparks(fx).count,0)
  }
})
