import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, PerspectiveCamera, SpotLight, Vector3, type InstancedBufferGeometry, type Mesh } from 'three'
import { airstrip } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Chase } from '../src/chase'
import { openGround } from '../src/open-contact'
import { withOpenSides } from '../src/open-track'
import { extraRoom, vergeEdge } from '../src/open-verges'
import { Race } from '../src/race'
import { SplitRace } from '../src/split-race'
import { SplitViews } from '../src/split-views'
import { makeSpray } from '../src/spray'
import { Stage } from '../src/stage'
import { bladeTravel } from '../src/tyre-wake'
import { makeJumpPose } from '../src/stunt-pose'
import { landAt, terrainFor } from '../src/terrain-height'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const track=racingTracks.find(t=>t.id==='brekka')!
const circuit=withOpenSides(track,false)
const cx=cars.find(c=>c.id==='cx30')!

// Find an actual open hillside on each side, including on the long layout.
// A driver glued to the centreline should miss the field by over a metre.
function slope(side:-1|1) {
  const land=terrainFor(track)
  let best=0, distance=0, lateral=0
  for(let d=80;d<track.length-80;d+=4) {
    if(extraRoom(track,d,side)<18) continue
    const x=side*(vergeEdge(track,d,side)-4)
    const {position:p,right}=track.at(d)
    p.addScaledVector(right,x)
    const drop=Math.abs(land.height(p.x,p.z)-p.y)
    if(drop>best) {best=drop; distance=d; lateral=x}
  }
  assert.ok(best>1)
  return {distance,lateral,speed:25,yaw:.19*side}
}

// Exercise both live Stage passes and the shared camera. Only the GPU
// calls and unrelated scenery are absent.
function rig(open=true) {
  const first=new Race(open ? track : circuit,cx,makeTune(cx),false,'club')
  const other=first.racers[1].car
  const {second}=new SplitRace(first,makeTune(other))
  first.countdown=second.countdown=0
  const split=Object.assign(new SplitViews(second),{begin(){},end(){},mask(){},unlock(){},stencil:true})
  const vehicles=[cx,other].map(car=>makeVehicle(car,makeTune(car)))
  const idle={update(){},follow(){}}
  const p={camera:3,pairCamera:0,motion:false,quality:'performance'}
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    p,vehicles,view:new PerspectiveCamera(60,16/9,.11,6500),chase:new Chase(),split,
    beams:[new SpotLight(),new SpotLight()],driving:makeTrackFrame(),rival:makeTrackFrame(),
    cameraLane:makeTrackFrame(),ahead:makeTrackFrame(),here:new Vector3(),aim:new Vector3(),jump:makeJumpPose(),
    road:new Group(),world:new Group(),stunts:idle,vapour:idle,spray:idle,sky:idle,shadows:idle,obstructing:[],
    canvas:{domElement:{width:1280,height:720},getPixelRatio:()=>1,setViewport(){},setScissor(){},setScissorTest(){},render(){}},
    multisample:{open:()=>false,close(){}},adaptToLoad(){},
  })
  return {first,second,split,vehicles,p,stage,draw:()=>stage.drawSplit(first,second,1/60)}
}

test('both local chassis, chase and bumper lenses follow their own hillside and keep the hop above it',()=>{
  const {first,second,vehicles,p,stage,split,draw}=rig()
  const land=terrainFor(track)
  Object.assign(first.player,slope(-1))
  Object.assign(second.player,slope(1))
  for(const mode of [0,1,2]) {
    p.pairCamera=mode
    draw()
    for(const [i,cam] of [stage.view,split.camera].entries()) {
      const {position:v}=vehicles[i].root
      // Its four wheels carry it: over a mound the middle hangs a little.
      assert.ok(Math.abs(v.y-land.height(v.x,v.z))<.3)
      const {x,y,z}=cam.position
      const clearance=y-land.height(x,z)
      assert.ok(clearance>=.84 && clearance<(mode===2 ? 2.1 : 6),String(clearance))
    }
  }
  const {root,axles}=vehicles[0]
  for(const z of [axles.front,axles.rear]) for(const s of [-1,1]) {
    const v=root.localToWorld(new Vector3(s*axles.rearTyre!.x,0,z))
    const gap=v.y-land.height(v.x,v.z)
    assert.ok(Math.abs(gap)<.051,'tread gap '+gap)
  }
  const rest=root.position.y
  p.motion=true
  first.player.reaction={kind:'bounce',pose:'hop',soft:false}
  first.player.react=.225
  draw()
  assert.ok(root.position.y>rest+.5)
  first.player.reaction=null
  draw()
  assert.equal(root.position.y,rest)
})

test('the merged camera follows both drivers into the pasture and sees them together',()=>{
  const {first,second,vehicles,split,draw}=rig()
  Object.assign(first.player,slope(-1))
  Object.assign(second.player,slope(-1))
  split.setChoice('dynamic')
  for(const separation of [2.5,13]) {
    second.player.lateral=first.player.lateral+separation
    split.reset()
    draw()
    assert.ok(split.merged)
    split.camera.updateMatrixWorld()
    for(const car of vehicles) {
      const p=car.root.position.clone().add(new Vector3(0,.75,0)).project(split.camera)
      assert.ok(Math.abs(p.x)<.9 && Math.abs(p.y)<.85 && p.z>0 && p.z<1,JSON.stringify(p))
    }
  }
})

test('each bevel joins the real field continuously, including the narrow runway shoulder on later laps',()=>{
  for(const [route,station,edge,width] of [
    [track,slope(1).distance,track.width/2,2],
    [withOpenSides(racingTracks.find(t=>t.id==='airport')!,true),224,airstrip.width/2,.75],
  ] as const) {
    const {position:p,right:r}=route.at(station)
    const at=(x:number)=>openGround(route,station+route.length,x,p.x+r.x*x,p.z+r.z*x,p.y)
    assert.equal(at(edge-.1),p.y)
    assert.ok(Math.abs(at(edge+width*.45)-p.y+.06)<1e-8)
    for(let x=edge;x<edge+width+.1;x+=.01) assert.ok(Math.abs(at(x+.01)-at(x))<.015)
    const x=edge+width+.1
    assert.equal(at(x),terrainFor(route).height(p.x+r.x*x,p.z+r.z*x))
  }
})

test('opening the sides leaves the centre lane and the launch and landing poses unchanged',()=>{
  const open=rig(), standard=rig(false)
  for(const distance of [300,440,496]) {
    for(const seat of [open,standard]) {
      Object.assign(seat.first.player,{distance,lateral:0,speed:32})
      seat.draw()
    }
    assert.deepEqual(open.vehicles[0].root.position,standard.vehicles[0].root.position)
    assert.ok(open.vehicles[0].root.quaternion.equals(standard.vehicles[0].root.quaternion))
    assert.deepEqual(open.stage.view.position,standard.stage.view.position)
    assert.ok(open.stage.view.quaternion.equals(standard.stage.view.quaternion))
  }
})

test('both drivers leave prints and gravel on the field, without fence sparks in mid-slide',()=>{
  const land=terrainFor(track)
  const first=new Race(track,cx,makeTune(cx),false,'club')
  const {second}=new SplitRace(first,makeTune(first.racers[1].car))
  first.countdown=second.countdown=0
  Object.assign(first.player,slope(-1))
  Object.assign(second.player,slope(1))
  const spray=makeSpray(track,'day')
  for(let i=0;i<16;i++) {
    first.player.distance+=.35
    second.player.distance+=.35
    second.player.sideSpeed=i<8 ? 4 : -4
    spray.update(1/60,first,true,undefined,undefined,undefined,undefined,true)
  }
  const pool=(kind:string)=>(spray.root.getObjectByName('Wheel effect '+kind) as Mesh<InstancedBufferGeometry>).geometry
  assert.equal(pool('SPARK').instanceCount,0)
  for(const kind of ['PRINT','CHIP','CLOUD']) {
    const layer=pool(kind), birth=layer.getAttribute('birth')
    const poses=[first.player,second.player].map(({distance,lateral})=>{
      const {position,right}=track.at(distance)
      return position.addScaledVector(right,lateral)
    })
    const seats=new Set<number>()
    for(let i=0;i<layer.instanceCount;i++) {
      const v=new Vector3().fromBufferAttribute(birth,i)
      seats.add(poses[1].distanceToSquared(v)<poses[0].distanceToSquared(v) ? 1 : 0)
      const h=v.y-land.height(v.x,v.z)
      assert.ok(Math.abs(h)<.17,kind+' above terrain '+h)
    }
    assert.equal(seats.size,2,kind)
  }
})

// Below High shading the wheel pools carry blades, chips and dust. High throws
// real ones (grains.ts, test/torn-ground.test.ts).
const pools={quality:'low',graphics:{particles:'high'}} as const
test('a blade loses speed through the air and catches at the sampled hillside', t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  activateGraphics(pools)
  const race=new Race(track,cx,makeTune(cx),false,'club')
  race.countdown=0
  Object.assign(race.player,slope(1),{speed:27})
  const fx=makeSpray(track,'day',true)
  for(let i=0;i<30;i++){
    race.player.distance+=27/60
    fx.update(1/60,race)
  }
  const {geometry:g}=fx.root.getObjectByName('Wheel effect CHIP') as Mesh<InstancedBufferGeometry>
  const shape=g.getAttribute('shape'), shade=g.getAttribute('shade')
  const birth=g.getAttribute('birth'), motion=g.getAttribute('motion'), land=landAt(track)
  let checked=0
  for(let i=0;i<g.instanceCount;i++) {
    if(shade.getX(i)>=0)continue
    const up=shape.getY(i), drag=shape.getZ(i), first=up/4.905
    const at=(age:number)=>bladeTravel(age,up,drag)
    assert.ok(motion.getW(i)>first)
    assert.ok(at(first/2)>at(first)/2 && at(first)<first)
    assert.equal(at(first),at(motion.getW(i)))
    const x=birth.getX(i)+motion.getX(i)*at(first), z=birth.getZ(i)+motion.getZ(i)*at(first)
    const y=birth.getY(i)+motion.getY(i)*at(first)
    assert.ok(Math.abs(y-land.height(x,z))<.003)
    checked++
  }
  assert.ok(checked>10)
  fx.reset()
})

test('both tyres cut narrow grass fragments and keep dust low only beyond dry gravel',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  activateGraphics(pools)
  const pos=slope(1)
  function wheel(lateral:number,winter=false){
    const race=new Race(track,cx,makeTune(cx),false,'club')
    race.countdown=0
    Object.assign(race.player,pos,{lateral,speed:27})
    const fx=makeSpray(track,'day',true,undefined,winter)
    for(let i=0;i<30;i++){
      race.player.distance+=27/60
      fx.update(1/60,race)
    }
    function values(kind:string,key:string,axis:number){
      const {geometry:g}=fx.root.getObjectByName('Wheel effect '+kind) as Mesh<InstancedBufferGeometry>
      const a=g.getAttribute(key)
      return Array.from({length:g.instanceCount},(_,i)=>a.getComponent(i,axis))
    }
    return {chips:values('CHIP','shade',0),lift:values('CLOUD','shape',2),alpha:values('CLOUD','shade',3)}
  }
  const field=wheel(pos.lateral), road=wheel(0), snow=wheel(pos.lateral,true)
  assert.ok(field.chips.length>8&&road.chips.length>8&&snow.chips.length>8)
  assert.ok(field.chips.some(a=>a<0) && field.chips.some(a=>a>0))
  for(const sample of [road,snow])assert.ok(sample.chips.every(a=>a>0))
  const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length
  assert.ok(mean(field.lift)<.75*mean(road.lift))
  assert.ok(mean(field.alpha)<.55*mean(road.alpha))
})

test('pressed grass uses the existing print strip on both fields and stops at the road and snow', t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  // Where the meadow stands its own blades lie down in the track (test/meadow.test.ts).
  activateGraphics(pools)
  for(const id of ['brekka','airport']){
    const route=withOpenSides(racingTracks.find(t=>t.id===id)!,true)
    for(const side of [-1,1] as const) {
      let d=50
      while(d<route.length && !(extraRoom(route,d,side)>10 && extraRoom(route,d+10,side)>10)) ++d
      assert.ok(d<route.length)
      function path(lateral:number,winter=false){
        const race=new Race(route,cx,makeTune(cx),false,'club')
        race.countdown=0
        Object.assign(race.player,{lateral,distance:d,speed:18})
        const fx=makeSpray(route,'day',true,undefined,winter)
        const print=fx.root.getObjectByName('Wheel effect PRINT') as Mesh<InstancedBufferGeometry>
        for(let i=0;i<24;i++) {
          race.player.distance+=.3
          fx.update(1/60,race)
        }
        const geo=print.geometry, shade=geo.getAttribute('shade')
        const samples=Array.from({length:geo.instanceCount},(_,i)=>[shade.getX(i),shade.getY(i)])
        const camber=geo.getAttribute('camber')
        if(winter) assert.equal(camber,undefined)
        else {
          const shape=geo.getAttribute('shape'), land=landAt(route)
          for(const [i,[a,b]] of samples.entries()) {
            for(const end of [false,true]) {
              const point=geo.getAttribute(end?'motion':'birth')
              const x=point.getX(i), z=point.getZ(i)
              const dx=end?shape.getZ(i):shape.getX(i), dz=end?shape.getW(i):shape.getY(i)
              const rise=(end?b:a)<0 ? (land.height(x+dx,z+dz)-land.height(x-dx,z-dz))/2 : 0
              assert.ok(Math.abs((end?camber.getY(i):camber.getX(i))-rise)<.001)
            }
          }
        }
        fx.reset()
        assert.equal(geo.instanceCount,0)
        return samples
      }
      const field=path(side*16)
      assert.ok(field.length>=8)
      assert.ok(field.every(([a,b])=>a<=0 && b<0))
      assert.ok(path(0).every(([a,b])=>a>=0 && b>=0))
      assert.ok(path(side*16,true).every(([a,b])=>a>=0 && b>=0))
    }
  }
})
