import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, PerspectiveCamera, ShaderMaterial, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, tiers } from '../src/graphics'
import { pickupModels, prizeRadius } from '../src/prize-models'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'

const car=cars[0]
const grid=(track=racingTracks[0])=>new Race(track,car,makeTune(car),false,'rookie',0,true)
const batches=(fx:TrackPowers)=>({
  gears:fx.root.getObjectByName('Shields, cogs and stars') as InstancedMesh<BufferGeometry,MeshStandardMaterial>,
  glints:fx.root.getObjectByName('Glints and ground effects') as InstancedMesh<BufferGeometry,ShaderMaterial>,
})

// The stars that jump out of a boost lane: the star of the prizes, in cyan.
function padStars(gears:InstancedMesh) {
  const kind=gears.geometry.getAttribute('silhouette'),tint=new Color()
  return Array.from({length:gears.count},(_,i)=>i).filter(i=>{
    gears.getColorAt(i,tint)
    return kind.getX(i)===3 && tint.getHex()===0x5de8ee
  })
}

test('a shield and a cog are closed solids that share one draw and come apart into their own parts',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const quality of tiers){
    activateGraphics({quality})
    const {position:p,normal:n,piece,rim,paint,make}=pickupModels().attributes
    for(const a of [n,piece,rim,paint,make])assert.equal(a.count,p.count)
    assert(p.count/3<(quality==='low'?2800:5900),quality)
    const parts=new Map<string,{volume:number,kind:number}>()
    const [a,b,c,m]=Array.from({length:4},()=>new Vector3())
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
      const key=[piece.getX(i),piece.getY(i),piece.getZ(i),piece.getW(i)].join()
      const part=parts.get(key)??{volume:0,kind:rim.getX(i)}
      part.volume+=a.dot(m.crossVectors(b,c))/6
      parts.set(key,part)
      for(let j=i;j<i+3;j++){
        assert.equal(rim.getX(j),part.kind,'a triangle cannot bridge two prizes')
        assert.equal(piece.getW(j),piece.getW(i),'nor two parts')
        assert(Math.abs(m.fromBufferAttribute(n,j).length()-1)<1e-4)
      }
    }
    const count=(kind:number)=>[...parts.values()].filter(x=>x.kind===kind).length
    assert.deepEqual([1,2,3,4].map(count),[8,7,5,0])
    for(const {volume,kind} of parts.values())assert(volume>(kind===4?.01:.02),'every part is a solid with its faces outwards')
  }
})

test('what the car runs into flies on ahead in pieces, and only with motion on',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day'),{gears}=batches(fx)
  const g=race.items.gates[1],shape=gears.geometry.getAttribute('silhouette')
  Object.assign(race.player,{distance:g.distance+6,lateral:g.lateral,speed:48})
  race.time=20
  race.items.events.push({id:1,kind:'pickup',racer:0,age:.2,distance:g.distance,lateral:g.lateral,item:'turbo'})
  const broken=(motion:boolean)=>{
    fx.update(race,race,motion)
    return Array.from({length:gears.count},(_,i)=>i).filter(i=>shape.getZ(i)>0)
  }
  const [i,...more]=broken(true)
  assert.equal(more.length,0)
  assert.equal(shape.getX(i),2)
  assert(Math.abs(shape.getZ(i)-.2)<1e-6 && shape.getW(i)===48)
  assert.deepEqual(broken(false),[])
})

test('nearby prizes grow gently in view without narrowing their lane rings',()=>{
  const race=grid(racingTracks.find(t=>t.id==='saebol')!),fx=new TrackPowers(race.track,'rain')
  const {gears,glints}=batches(fx),matrix=new Matrix4(),size=new Vector3()
  const width=(mesh:InstancedMesh,i:number)=>{
    mesh.getMatrixAt(i,matrix)
    return size.setFromMatrixScale(matrix).x
  }
  const stamps=glints.geometry.getAttribute('detail')
  let previous=0
  for(let gap=20;gap>=4;gap-=.5){
    race.player.distance=race.items.gates[0].distance-gap
    fx.update(race,race,true)
    assert.equal(gears.count,3)
    const radius=width(gears,1)
    for(const i of [0,2])assert(Math.abs(width(gears,i)-radius)<.001)
    // The wide chase camera sits furthest back. Even there the prize
    // must keep getting larger as we approach, without a visible step.
    const projected=radius/(gap+10.3)
    assert(projected>previous && (!previous||projected<previous*1.04))
    previous=projected
    // Life-size where the car meets it: a metre and a half across.
    if(gap===20)assert(Math.abs(radius-prizeRadius)<.001)
    if(gap===4)assert(radius>.8*prizeRadius && radius<.95*prizeRadius)
    let rings=0
    for(let i=0;i<glints.count;i++)if(stamps.getX(i)===1){
      assert(Math.abs(width(glints,i)-1.49)<.001)
      rings++
    }
    assert.equal(rings,3)
  }
})

test('the prize row retracts only the collected magnet pickup and restocks on retry',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day')
  const g=race.items.gates[1],{gears}=batches(fx)
  const row=(r:Race)=>{
    Object.assign(r.player,{distance:g.distance-17,lateral:g.lateral})
    fx.update(r,r,true)
    const origin=r.track.at(g.distance).position,matrix=new Matrix4()
    const ids=[]
    for(let i=0;i<gears.count;i++){
      gears.getMatrixAt(i,matrix)
      if(new Vector3().setFromMatrixPosition(matrix).distanceTo(origin)<10){
        ids.push(gears.geometry.getAttribute('silhouette').getX(i))
      }
    }
    return ids
  }
  assert.deepEqual(row(race),[1,2,3])
  const silhouettes=gears.geometry.getAttribute('silhouette')
  const lastSweep=silhouettes.getY(2)
  assert(Number.isFinite(lastSweep))
  race.items.player.magnet=3
  const commands=race.racers.map(()=>({}))
  for(let i=0;i<120;i++)race.items.stepAll(1/120,commands)
  assert.equal(g.cooldown,0)
  assert.deepEqual(row(race),[1,3])
  assert.equal(silhouettes.getY(1),lastSweep,'repacking cannot jump the glint')
  assert.deepEqual(row(grid()),[1,2,3])
})

test('same-colour prizes sweep at different phases on consecutive rows',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day')
  const {gears}=batches(fx)
  const phases=gears.geometry.getAttribute('silhouette')
  const centre=race.items.gates.filter(g=>g.kind==='crate' && !g.lateral)
  assert(centre.length>=2)
  const advances=centre.slice(0,2).map(g=>{
    race.player.distance=g.distance-24
    fx.update(race,race,true)
    for(let i=0;i<gears.count;i++)if(phases.getX(i)===2)return phases.getY(i)
    assert.fail('missing brass cog')
  })
  assert(Math.abs(Math.sin((advances[0]-advances[1])*.5))>.1)
})

test('motion off freezes the entire prize and lane sequence through a mixed choice',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'aurora',true)
  const pad=race.items.gates.find(g=>g.kind==='pad' &&
    race.items.gates.some(c=>c.kind==='crate'&&c.distance===g.distance))!
  race.player.distance=pad.distance-pad.length/2-12
  race.player.speed=72
  const {gears,glints}=batches(fx)
  const frame=(time:number,motion:boolean)=>{
    race.time=time
    fx.update(race,race,motion)
    const detail=glints.geometry.getAttribute('detail')
    const stamps=Array.from({length:glints.count},(_,i)=>detail.getX(i))
    assert(![6,7,8,20,21].some(k=>stamps.includes(k)),'no loose glint, arrow or warning hangs in the air')
    assert(glints.count<glints.instanceMatrix.count)
    assert(gears.count<gears.instanceMatrix.count)
    return {poses:glints.instanceMatrix.array.slice(),rims:gears.instanceMatrix.array.slice(),
      sweep:fx['lanes'].run.value}
  }
  const frozen=frame(1,false)
  assert.equal(frozen.sweep,0)
  assert.deepEqual(frame(7,false),frozen)
  const moving=frame(7,true)
  assert.notDeepEqual(moving.rims,frozen.rims)
  assert(moving.sweep>0)
})

test('High relights the same rolling geometry without splitting the item batches',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  const race=grid(),reference:number[]=[]
  for(const quality of tiers){
    activateGraphics({quality})
    const fx=new TrackPowers(race.track,'aurora',true)
    fx.update(race,race,true,true)
    const {glints}=batches(fx)
    const tools=['Rolling hay','Loose wheels'].map(n=>fx.root.getObjectByName(n) as InstancedMesh)
    assert.equal(tools[0].material,tools[1].material)
    // The prime draw also reveals the blast kit and the hot-shot kit, and on High
    // the tyre sparks, the items' smoke, flames and threads, the light all fires
    // throw and the New Year stars; and of the bumps the fire of the nitro, the
    // scuffle and the five things a car can lose or lift: cap, mirror, strip, fist, hand.
    assert.equal(fx.root.children.filter(c=>c.visible).length,quality==='high'?22:9,fx.root.children.filter(c=>c.visible).map(c=>c.name).join())
    assert.equal(!!glints.material.defines.POLISHED,quality==='high')
    for(const light of ['markerSun','markerKey']){
      assert.equal(!!glints.material.uniforms[light],quality==='high')
    }
    for(const [i,m] of tools.entries()){
      const count=m.geometry.getAttribute('position').count
      if(quality==='low')reference.push(count)
      assert.equal(count,reference[i])
      assert.equal(m.material instanceof ShaderMaterial,quality==='high')
      const surface=m.geometry.getAttribute('surface')
      if(quality!=='high')assert(!surface)
      else {
        assert.equal(surface.count,count)
        assert.deepEqual(new Set(surface.array),new Set(i?[3,4,5]:[0,1,2]))
        for(let j=0;j<count;j+=3) {
          assert.equal(surface.getX(j),surface.getX(j+1))
          assert.equal(surface.getX(j),surface.getX(j+2))
        }
      }
    }
  }
})

test('pad stars rise above the racing line, stay still with motion off and yield to warnings',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const quality of tiers){
    activateGraphics({quality})
    const race=grid(),gate=race.items.gates.find(g=>g.kind==='pad')!
    const player=race.player
    Object.assign(player,{distance:gate.distance-gate.length/2,lateral:gate.lateral,speed:64})
    race.items.stepAll(1/120,race.racers.map(()=>({})))
    const event=race.items.events.find(e=>e.kind==='pad'&&e.racer===0)!
    assert(event && race.items.player.pad>0)
    const fx=new TrackPowers(race.track,'day'),{gears,glints}=batches(fx)
    const stars=(age:number,motion=true,bumper=false)=>{
      event.age=age
      fx.update(race,race,motion,false,bumper)
      const road=race.track.at(player.distance),pose=new Matrix4(),points:Vector3[]=[]
      assert(glints.count<glints.instanceMatrix.count)
      for(const i of padStars(gears)){
        gears.getMatrixAt(i,pose)
        const delta=new Vector3().setFromMatrixPosition(pose).sub(road.position)
        points.push(new Vector3(delta.dot(road.right)-player.lateral,delta.y,delta.dot(road.forward)))
      }
      return points
    }
    const start=stars(0)
    assert.equal(start.length,2)
    player.distance+=16
    const up=stars(.25)
    assert.equal(up.length,2)
    for(const [i,p] of up.entries()){
      assert(start[i].y<1 && p.y>start[i].y+3.5 && (i?1:-1)*p.x>2.5 && p.z>5)
    }
    const still=stars(.11,false)
    assert.equal(still.length,2)
    assert.deepEqual(stars(.28,false),still)
    const bonnet=stars(.2,true,true)
    assert.equal(bonnet.length,2)
    for(const p of bonnet)assert(p.z>5 && p.y>2 && Math.abs(p.x)>1)
    event.racer=1
    assert.deepEqual(stars(.2),[])
    event.racer=0
    race.items.player.warning=1
    assert.deepEqual(stars(.2),[])
    race.items.player.warning=0
    assert.deepEqual(stars(.62),[])
    assert.equal(stars(.2).length,2)
    race.items.events.length=0
    assert.deepEqual(stars(0),[])
  }
})

test('pad stars launch from the runners, clear the central sightline and rise above the horizon',()=>{
  const track=racingTracks[0],fx=new TrackPowers(track,'day')
  const {gears}=batches(fx)
  const pose=new Matrix4(),point=new Vector3()
  for(const id of ['cx30','massey','motorbike']) {
    const car=cars.find(c=>c.id===id)!,tractor=id==='massey'
    const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
    const pad=race.items.gates.find(g=>g.kind==='pad')!
    const distance=pad.distance-pad.length/2
    const frame=track.at(distance),centre=frame.position.clone().addScaledVector(frame.right,pad.lateral)
    Object.assign(race.player,{distance,lateral:pad.lateral,speed:42})
    race.items.events.push({id:1,kind:'pad',racer:0,age:0,distance,lateral:pad.lateral,item:null})
    for(const view of ['chase','wide','bonnet']) {
      const bumper=view==='bonnet',wide=view==='wide'
      const camera=new PerspectiveCamera(bumper?68:59,900/540,.1,500)
      camera.position.copy(centre).addScaledVector(frame.forward,bumper?1.73:wide?-10.3:tractor?-8.65:-6.55)
      camera.position.y+=bumper?1.2:wide?(tractor?4.95:4.16):tractor?4:2.68
      const target=centre.clone().addScaledVector(frame.forward,bumper?29:12)
      target.y+=bumper?.27:wide?-.85:tractor?.45:-.06
      camera.lookAt(target)
      camera.updateMatrixWorld()
      for(const age of [0,.08,.27,.44]){
        race.items.events[0].age=age
        fx.update(race,race,true,false,bumper)
        let seen=0
        const anchor=track.at(distance+(bumper?10.5:7.5))
        for(const i of padStars(gears)){
          gears.getMatrixAt(i,pose)
          if(!age){
            const foot=point.setFromMatrixPosition(pose).sub(anchor.position)
            assert(Math.abs(Math.abs(foot.dot(anchor.right)-pad.lateral)-.406*pad.width)<.001)
            assert(Math.abs(foot.dot(anchor.forward))<.001 && Math.abs(foot.y-.44)<.01)
          }
          for(const x of [-1,1])for(const y of [-1,1]){
            point.set(x,y,0).applyMatrix4(pose).project(camera)
            assert(point.y>(age>.2?.32:-.27) && point.y<.88 && Math.abs(point.x)>.1 && Math.abs(point.x)<.8,
              [id,view,age,point.x,point.y].join(' '))
          }
          seen++
        }
        assert.equal(seen,2)
      }
    }
  }
})

test('a late crossing on lap two puts its stars away before the physical strip ends',()=>{
  const race=grid(),fx=new TrackPowers(race.track,'day'),{gears}=batches(fx)
  const gate=race.items.gates.find(g=>g.kind==='pad')!
  const end=gate.distance+gate.length*.5+race.track.length
  race.player.speed=72
  race.player.lateral=gate.lateral
  race.items.events.push({id:1,kind:'pad',racer:0,age:.05,distance:end-10,lateral:gate.lateral,item:null})
  const trails=(remaining:number,bumper:boolean)=>{
    race.player.distance=end-remaining
    fx.update(race,race,true,false,bumper)
    return padStars(gears).length
  }
  assert.equal(trails(8,true),2)
  assert.equal(trails(6,true),0)
  assert.equal(trails(6,false),2)
  assert.equal(trails(3,false),0)
  assert.equal(trails(-1,false),0)
})
