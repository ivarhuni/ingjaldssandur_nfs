import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { flatCorner, flatQuad, ItemBlasts } from '../src/item-blasts'
import { blastBudgets } from '../src/particle-detail'
import { impacts, type Impact } from '../src/impact-events'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'

const listen=()=>{
  const heard:Impact[]=[]
  return {heard,stop:impacts.subscribe(e=>heard.push({...e}))}
}
const fresh=()=>{
  const car=cars[0], track=racingTracks[0]
  const race=new Race(track,car,makeTune(car),false,'club')
  race.countdown=0
  return race
}

test('Retry: each new race on the same kit booms and shakes seat 0 exactly as the first', ()=>{
  const fx=new TrackPowers(racingTracks[0],'day')
  const runs:string[][]=[]
  for(let attempt=0;attempt<3;attempt++){
    // main.ts Retry: a new Race, then Stage.restart primes one frame.
    const race=fresh()
    fx.update(race,race,true,true)
    const {heard,stop}=listen()
    try {
      race.items.events.push(
        {id:5,kind:'hit',racer:0,owner:3,item:'bale',reaction:'flip',distance:race.player.distance,lateral:0,age:0},
        {id:6,kind:'pickup',racer:0,item:'tyre',distance:race.player.distance,lateral:0,age:0})
      for(let i=0;i<3;i++){race.time+=1/60;fx.update(race,race,true)}
    } finally {stop()}
    runs.push(heard.map(e=>e.kind+' seat '+e.seat+' shake '+e.shake))
    assert.equal(fx.blasts.live,2)
  }
  assert.deepEqual(runs[0],['boom seat -1 shake 0','crash seat 0 shake 0.55','crash seat 0 shake 0.08'])
  assert.deepEqual(runs[1],runs[0])
  assert.deepEqual(runs[2],runs[0])
})

test('split-screen: after one driver finishes, a blast keeps its life and the flash guard holds', ()=>{
  const host=fresh()
  const second=host.addLocalDriver(makeTune(cars[0]))
  second.countdown=0
  const fx=new TrackPowers(racingTracks[0],'day')
  fx.update(host,host,true,true)
  // Seat 0 has finished: its clock stays at 2 s while seat 1 races on.
  host.time=2
  second.time=2
  const at=host.player.distance+20
  host.items.events.push({id:40,kind:'hit',racer:5,owner:6,item:'bale',reaction:'spin',distance:at,lateral:0,age:0})
  const lives:number[]=[]
  for(let frame=0;frame<6*60;frame++){
    second.time+=1/60
    fx.update(host,host,true)
    fx.update(second,second,true)
    if(frame%60===59)lives.push(fx.blasts.live)
    if(frame===2)host.items.events.length=0
  }
  // The M boom lives through its smoke and debris and keeps its scorch to 8 s.
  assert.deepEqual(lives,[1,1,1,1,1,1])
  assert.equal(fx.blasts.flashCount,1)
})

test('ground ring, light and scorch face the lens from a chase camera, on the level and on a grade', ()=>{
  const b=new ItemBlasts(blastBudgets.high)
  const material=b.additive.mesh.material as T.ShaderMaterial
  assert.ok(material.vertexShader.includes(flatQuad))
  assert.equal(material.side,T.FrontSide)
  assert.equal((b.alpha.mesh.material as T.ShaderMaterial).side,T.FrontSide)
  const camera=new T.PerspectiveCamera(62,16/9,.1,2000)
  camera.position.set(0,2.9,6)
  camera.lookAt(0,1,-10)
  camera.updateMatrixWorld()
  const plane=new T.PlaneGeometry(1,1), index=plane.index!, position=plane.getAttribute('position')
  for(const normal of [new T.Vector3(0,1,0),new T.Vector3(0,1,-.088).normalize(),new T.Vector3(.05,1,.088).normalize()]){
    const spot=new T.Vector3(0,0,-15)
    for(let tri=0;tri<index.count;tri+=3){
      const p=[0,1,2].map(k=>flatCorner(spot,normal,4,position.getX(index.getX(tri+k)),position.getY(index.getX(tri+k))).project(camera))
      // Three culls a triangle that winds clockwise on screen: this one is counter-clockwise.
      const area=(p[1].x-p[0].x)*(p[2].y-p[0].y)-(p[2].x-p[0].x)*(p[1].y-p[0].y)
      assert.ok(area>0,'signed area '+area)
    }
  }
})

test('split-screen words: each view hides the word over its own car and measures reach from its own lens', ()=>{
  const b=new ItemBlasts(blastBudgets.high)
  b.blast(1,'M','bale',0,0,-20,4,'circuit',false,0)
  b.hideWord(1,1)
  const near=new T.PerspectiveCamera(62,16/9,.1,2000), far=near.clone()
  near.position.set(0,3,0); far.position.set(0,3,300)
  near.updateMatrixWorld(); far.updateMatrixWorld()
  b.update(1,near,true,0)
  b.update(1.1,near,true,0)
  assert.equal(b.drawn.word,1)
  // Seat 1's own car: no word in its view, even from the same place.
  b.update(1.1,near,true,1)
  assert.equal(b.drawn.word,0)
  // Seat 0 from 320 m away: past the 60 m word reach.
  b.update(1.1,far,true,0)
  assert.equal(b.drawn.word,0)
  b.update(1.12,near,true,0)
  assert.equal(b.drawn.word,1)
})
