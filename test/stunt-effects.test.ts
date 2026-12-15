import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3, type InstancedBufferGeometry, type Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { forkAt } from '../src/race-forks'
import { baleTime } from '../src/race-items'
import { raceStunts } from '../src/race-stunts'
import { makeSpray } from '../src/spray'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'

const farm = racingTracks.find(t=>t.id==='brekka')!
const runway = racingTracks.find(t=>t.id==='airport')!
const car = cars.find(c=>c.id==='cx30')!
const middle = ({start,end}:{start:number,end:number})=>(start+end)/2
const course = raceStunts(farm)
const mesh = (fx:TrackPowers,name:string)=>fx.root.getObjectByName(name) as InstancedMesh
function center(layer:InstancedMesh,index=0) {
  const matrix = new Matrix4()
  layer.getMatrixAt(index,matrix)
  return new Vector3().setFromMatrixPosition(matrix)
}

test('the ramp, flight, loop and ford stop road dust, tyre smoke, rain spray and skid marks across laps',()=>{
  for(const track of [farm,runway]) for(const light of ['day','rain'] as const) {
    const race = new Race(track,car,makeTune(car),false,'club',1)
    race.countdown=0
    race.drifting=true
    Object.assign(race.player,{speed:40,yaw:.27,lateral:1.4})
    const spray=makeSpray(track,light)
    const {jumps,loops,fords}=raceStunts(track)
    function drive(start:number) {
      spray.reset()
      for(let n=0;n<6;n++) {
        race.player.distance=track.length+start+n
        spray.update(1/40,race)
      }
      return spray.root.children.filter(c=>c.visible).map(c=>c.name)
    }
    const dry=drive(110)
    assert.ok(dry.includes('Wheel effect PRINT') && dry.includes('Wheel effect CLOUD'))
    for (const d of [jumps[0].start+4,middle(jumps[0]),middle(loops[0]),middle(fords[0])]) {
      assert.deepEqual(drive(d),[],track.id+' '+light+' '+d)
    }
  }
})

test('approach marks survive takeoff without a long connecting strip at touchdown or a ford exit',()=>{
  const race = new Race(farm,car,makeTune(car),false,'club',1)
  race.countdown=0
  Object.assign(race.player,{speed:40,lateral:0})
  const spray=makeSpray(farm,'day')
  const marks=(spray.root.getObjectByName('Wheel effect PRINT') as Mesh<InstancedBufferGeometry>).geometry
  for(const section of [course.jumps[0],course.fords[0]]) {
    spray.reset()
    let approach=0
    for(let d=section.start-5;d<section.end+5;d++) {
      race.player.distance=d
      spray.update(1/40,race)
      if(d===section.start)approach=marks.instanceCount
      if(d===Math.floor(middle(section)))assert.equal(marks.instanceCount,approach)
    }
    assert.ok(approach>0 && marks.instanceCount>approach)
    const {birth,motion}=marks.attributes
    for(let i=0;i<marks.instanceCount;i++){
      const length=Math.hypot(birth.getX(i)-motion.getX(i),birth.getZ(i)-motion.getZ(i))
      assert.ok(length<1.2)
    }
  }
})

test('a dry rival still throws grit when the player leaves the road',()=>{
  const race=new Race(farm,car,makeTune(car),false,'club')
  race.countdown=0
  const spray=makeSpray(farm,'day')
  const dry=course.jumps[0].start-12
  for(let n=0;n<6;n++){
    Object.assign(race.player,{speed:40,distance:middle(course.jumps[0])+n})
    Object.assign(race.racers[1],{speed:40,distance:dry+n,lateral:0})
    spray.update(1/40,race)
  }
  const grit=(spray.root.getObjectByName('Wheel effect CHIP') as Mesh<InstancedBufferGeometry>).geometry
  const birth=grit.getAttribute('birth'),road=farm.at(dry).position
  assert.ok(grit.instanceCount>0)
  for(let i=0;i<grit.instanceCount;i++)assert.ok(new Vector3().fromBufferAttribute(birth,i).distanceTo(road)<7)
})

test('the guard, magnet, flying tools and impact badge follow a yawed car up the ramp and around the loop',()=>{
  const race=new Race(farm,car,makeTune(car),false,'club')
  const powers=new TrackPowers(farm,'day')
  const layer=mesh(powers,'Glints and ground effects'),detail=layer.geometry.getAttribute('detail')
  const lateral=2.5, speed=42, yaw=.23
  Object.assign(race.player,{lateral,speed,yaw})
  Object.assign(race.items.player,{shield:2,magnet:2,turbo:2})
  for(const distance of [course.jumps[0].start+19,middle(course.jumps[0]),middle(course.loops[0])]) {
    race.player.distance=distance
    race.items.shots.length=race.items.events.length=0
    for(const kind of ['bale','tyre'] as const)race.items.shots.push({
      kind,owner:1,target:0,distance,lateral,speed,sideSpeed:0,life:baleTime.life-baleTime.launch,
    })
    race.items.events.push({kind:'block',age:.1,id:1,racer:0,distance,lateral,item:'tyre'})
    const path=farm.at(distance)
    assert.ok(stuntFrame(farm,distance,lateral,speed,path,makeJumpPose()))
    const origin=path.position.addScaledVector(path.right,lateral)
    const normal=new Vector3().crossVectors(path.right,path.forward).normalize()
    const local=new Matrix4().makeBasis(path.right,normal,path.forward.negate()).setPosition(origin)
      .multiply(new Matrix4().makeRotationY(-yaw)).invert()
    for(const motion of [true,false]) {
      powers.update(race,race,motion)
      for(const [name,height] of [['Blue guard',.58],['Rolling hay',.73],['Loose wheels',.73]] as const) {
        const target=mesh(powers,name)
        assert.equal(target.count,1)
        assert.ok(center(target).applyMatrix4(local).distanceTo(new Vector3(0,height,0))<.001,name)
      }
      for(const [stamp,offset] of [[5,new Vector3(0,.11,0)],[12,new Vector3(1.62,.8,1.13)]] as const) {
        const index=Array.from({length:layer.count},(_,i)=>i).find(i=>detail.getX(i)===stamp)
        assert.ok(index!==undefined)
        assert.ok(center(layer,index).applyMatrix4(local).distanceTo(offset)<.001)
      }
    }
  }
})

test('the large boost arrow waits until the split is visible only at forks',()=>{
  const race=new Race(farm,car,makeTune(car),false,'rookie',0,true)
  const powers=new TrackPowers(farm,'day')
  const marks=mesh(powers,'Glints and ground effects'),detail=marks.geometry.getAttribute('detail')
  const pads=race.items.gates.filter(g=>g.kind==='pad')
  const fork=pads.find(g=>forkAt(course.forks,g.distance))!
  const ordinary=pads.find(g=>!forkAt(course.forks,g.distance))!
  race.player.speed=65
  function arrow(distance:number,gap:number) {
    race.player.distance=distance-gap
    powers.update(race,race,false)
    for(let i=0;i<marks.count;i++)if(detail.getX(i)===6)return detail.getY(i)
    return 0
  }
  for(const gap of [137,105,64])assert.equal(arrow(fork.distance,gap),0)
  assert.equal(arrow(fork.distance,57),.5)
  assert.equal(arrow(fork.distance,48),1)
  assert.equal(arrow(ordinary.distance,137),1)
})
