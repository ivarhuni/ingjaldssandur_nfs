import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { TrackPowers } from '../src/track-powers'
import { turboSeconds } from '../src/circuit-drift'
import { racingTracks } from '../src/tracks'

const farm = racingTracks[0]
const car = cars.find(c => c.id === 'cx30')!
const layer = (root: T.Group, kind: string) =>
  root.getObjectByName('Wheel effect ' + kind) as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
test.afterEach(() => activateGraphics({quality:'low'}))

test('High gravel has a softer shared flow field in the same footprint, independent of shader quality', () => {
  const texture = (particles:Tier, light:'day'|'rain') => {
    activateGraphics({quality:'low',graphics:{particles}})
    const {root} = makeSpray(farm,light)
    const material = layer(root,'CLOUD').material
    const map = material.uniforms.flow.value as T.DataTexture
    assert.equal(layer(root,'CHIP').material.uniforms.flow.value,map)
    assert.equal(map.image.data.byteLength,128 * 128)
    return map.image.data
  }
  const roughness = (a:ArrayLike<number>) => {
    let energy = 0
    for(let i=1;i<a.length;i++) if(i%128) energy += (a[i]-a[i-1])**2
    return energy
  }
  assert.ok(roughness(texture('high','day')) < .65 * roughness(texture('medium','day')))
  assert.deepEqual(texture('high','rain'),texture('low','rain'))
})

// High throws real stones into real air from the same place: torn-ground.test.ts.
test('the dust and chips of the wheel pools launch inside the yawed rear contact on both sides of a slide', () => {
  activateGraphics({quality:'low',graphics:{particles:'high'}})
  for (const yaw of [-.49,.49]) {
    const race = new Race(farm,car,makeTune(car),false,'rookie',1)
    race.countdown = 0
    const spray = makeSpray(farm,'day')
    Object.assign(race.player,{speed:46,distance:319,lateral:0,yaw})
    spray.update(1/60,race)
    race.player.distance += 46/60
    spray.update(1/60,race)
    // The CX-30's rear contacts at both frames: axle 1.36 m behind the
    // centre, half track .82 m, a .233 m tread drawn .57 wide either side.
    const contact = (distance:number, side:number) => {
      const {position,right,forward} = farm.at(distance)
      const cs = Math.cos(yaw), sn = Math.sin(yaw)
      const along = -1.36*cs-side*.82*sn, across = side*.82*cs-1.36*sn
      return {x:position.x+right.x*across+forward.x*along, z:position.z+right.z*across+forward.z*along,
        rx:(right.x*cs-forward.x*sn)*.233*.57, rz:(right.z*cs-forward.z*sn)*.233*.57}
    }
    const wheels = [-1,1].map(side => [contact(319,side),contact(319+46/60,side)])
    for (const kind of ['CLOUD','CHIP']) {
      const g = layer(spray.root,kind).geometry
      const p = g.attributes.birth
      assert.ok(g.instanceCount>0)
      for(let j=0;j<g.instanceCount;j++){
        const t=p.getW(j)*60-1
        assert.ok(wheels.some(([a,b])=>{
          const x=p.getX(j)-a.x*(1-t)-b.x*t
          const z=p.getZ(j)-a.z*(1-t)-b.z*t
          const rx=a.rx*(1-t)+b.rx*t
          const rz=a.rz*(1-t)+b.rz*t
          return Math.abs(x*rz-z*rx)<.0001 && Math.hypot(x,z)<=.117
        }),kind)
      }
    }
  }
})

test('High drift throws a shower of real sparks off both treads, wider with every level, and none with reduced motion',()=>{
  activateGraphics({quality:'high'})
  const shower = (tier:number, launch:boolean, motion=true) => {
    const race = new Race(farm,car,makeTune(car),false,'rookie',1)
    const powers = new TrackPowers(farm,'day')
    const sparks = powers.root.getObjectByName('Tyre sparks') as T.Mesh<T.InstancedBufferGeometry>
    race.countdown=0
    Object.assign(race.player,{speed:44,distance:319,lateral:0,yaw:.37})
    race.driftTier=launch?0:tier
    race.driftCharge=launch?0:tier/3
    race.miniTurbo=launch?turboSeconds[tier]:0
    race.miniTurboTier=launch?tier:0
    for(let i=0;i<=12;i++){
      race.time=i/60
      powers.update(race,race,motion)
      // The burst belongs to the moment of letting go.
      if(launch)race.miniTurbo-=1/60
    }
    const {instanceCount,attributes:{birth,motion:way,shape,shade}}=sparks.geometry
    const {position,forward,right}=farm.at(319)
    let left=0, fastest=0, cool=0
    for(let i=0;i<instanceCount;i++){
      // Each starts at a rear tread of this car and flies along with it.
      const x=birth.getX(i)-position.x, z=birth.getZ(i)-position.z
      assert.ok(Math.hypot(x,z)<4)
      const across=x*right.x+z*right.z
      if(across<0)left++
      assert.ok(way.getX(i)*forward.x+way.getZ(i)*forward.z>0,'a spark keeps some of the speed')
      assert.ok(shape.getX(i)>.003 && shape.getX(i)<.009,'a spark is a few millimetres wide')
      // Hot steel, whatever was earned: that only shows as a hint in it. The flames
      // and the light on the road carry the colour of the level (tyre-fire.ts).
      assert.ok(shade.getX(i)>shade.getY(i) && shade.getY(i)>shade.getZ(i),'hot steel')
      cool=Math.max(cool,shade.getZ(i))
      fastest=Math.max(fastest,Math.hypot(way.getX(i),way.getY(i),way.getZ(i)))
    }
    return {count:instanceCount,left,cool,drawn:sparks.visible}
  }
  let last=0
  const hints=new Set<number>()
  for(const tier of [1,2,3]){
    const {count,left,drawn,cool}=shower(tier,false)
    hints.add(Math.round(cool*1000))
    assert.ok(drawn && count>last*1.2,'level '+tier+' throws '+count)
    // The first level comes off the tyre that carries the car, the higher ones off both.
    const other=Math.min(left,count-left)/count
    assert.ok(tier===1 ? other>.05 && other<.3 : other>.25,'level '+tier+': '+other)
    assert.ok(shower(tier,true).count>60)
    assert.deepEqual(shower(tier,false,false),{count:0,left:0,cool:0,drawn:false})
    last=count
  }
  assert.equal(hints.size,3,'each level has its own hint')
})

test('Medium drift keeps its drawn rays in the colour of the level, and none with reduced motion',()=>{
  activateGraphics({quality:'medium'})
  const race = new Race(farm,car,makeTune(car),false,'rookie',1)
  const powers = new TrackPowers(farm,'day')
  assert.equal(powers.root.getObjectByName('Tyre sparks'),undefined)
  const marks = powers.root.getObjectByName('Glints and ground effects') as T.InstancedMesh
  const detail = marks.geometry.getAttribute('detail')
  const ray = new T.Matrix4(), size = new T.Vector3(), colour = new T.Color()
  race.countdown=0
  Object.assign(race.player,{speed:44,distance:319,lateral:0,yaw:.37})
  for (const tier of [1,2,3]) for(const launch of [false,true]) {
    race.driftTier=launch?0:tier
    race.driftCharge=launch?0:tier/3
    race.miniTurbo=launch?.41:0
    race.miniTurboTier=launch?tier:0
    for(const motion of [true,false]) {
      powers.update(race,race,motion)
      let spokes=0
      for(let i=0;i<marks.count;i++) if(detail.getX(i)===22){
        assert.ok(motion)
        marks.getColorAt(i,colour)
        assert.equal(colour.getHex(),[0,0x5de8ee,0xffc147,0xff83c8][tier])
        marks.getMatrixAt(i,ray)
        size.setFromMatrixScale(ray)
        if(2*size.y<=1)continue
        spokes++
      }
      assert.ok(motion ? spokes>=2*tier : !spokes)
    }
  }
})
