import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BufferAttribute, Group, Light, Mesh, MeshLambertMaterial, ShaderLib, Triangle, Vector3, type WebGLRenderer } from 'three'
import { elevation } from '../src/elevation'
import { HallLanterns } from '../src/hall-lanterns'
import { raceFestival } from '../src/race-festival'
import { road624 } from '../src/road-624'
import { Shadows } from '../src/shadows'
import { racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

function poses(group:Group) {
  group.updateMatrixWorld()
  const matrices:number[][]=[]
  group.traverse(mesh=>{
    if(mesh instanceof Mesh)matrices.push(mesh.matrixWorld.toArray())
  })
  return matrices
}

function approach(track:Track,group:Group) {
  const first=group.children[0].position
  let station=0,nearest=Infinity
  for(let d=0;d<track.length;d+=5){
    const distance=track.at(d).position.distanceToSquared(first)
    if(distance<nearest){nearest=distance;station=d}
  }
  return station-25
}

function finish(mesh:Mesh) {
  const paint=mesh.material
  assert(paint instanceof MeshLambertMaterial)
  const shader={...ShaderLib.lambert,uniforms:{}} as Parameters<MeshLambertMaterial['onBeforeCompile']>[0]
  paint.onBeforeCompile(shader,{} as WebGLRenderer)
  assert.match(shader.vertexShader,/vLantern=silk.rgb\*fairPulse/)
  assert.match(shader.fragmentShader,/totalEmissiveRadiance\*=vLantern/)
  assert.match(shader.fragmentShader,/#include <fog_fragment>/)
  return {paint,clock:shader.uniforms.fairClock,pulse:shader.uniforms.fairPulse}
}

test('only the eleven family race layouts get festival scenery, including single-lap copies',()=>{
  const names=new Set<string>()
  for(const t of [...tracks,road624])assert.equal(raceFestival(t,'day',()=>0),undefined)
  for(const t of racingTracks){
    const fair=raceFestival({...t,laps:1},'aurora',()=>0)!
    const {root}=fair
    Shadows.prepare(root)
    names.add(root.children[0].name)
    const still=poses(root)
    assert(still.length>0 && still.length<=9,t.id)
    let triangles=0
    root.traverse(mesh=>{
      assert(!(mesh instanceof Light),t.id)
      if(!(mesh instanceof Mesh))return
      const geometry=mesh.geometry
      assert(mesh.frustumCulled)
      assert.equal(mesh.castShadow,false)
      assert(geometry.attributes.position.array.every(Number.isFinite),t.id)
      if(!mesh.material.transparent){
        const silk=geometry.attributes.silk
        assert.equal(silk.count,geometry.attributes.position.count,t.id)
        assert.equal(silk.itemSize,4,t.id)
        assert(silk.array.every(Number.isFinite),t.id)
        assert.equal(geometry.groups.length,0,t.id)
      }
      triangles+=geometry.index.count/3
    })
    assert(triangles<18000,t.id)
    fair.update(1.5)
    const wind=poses(root)
    assert.notDeepEqual(wind,still,t.id)
    const distance=approach(t,root)
    for(let lap=0;lap<3;lap++){
      fair.update(1.5,lap*t.length+distance)
      assert.notDeepEqual(poses(root),wind,t.id)
    }
    fair.update(0)
    assert.deepEqual(poses(root),still,t.id)
  }
  assert.equal(names.size,11)
})

test('three Háls envelopes share a program and cast warm pools on the throat and basket rim',()=>{
  const track=racingTracks.find(t=>t.id==='hals')!
  const levels:number[]=[]
  for(const light of ['day','rain','sunset','aurora'] as const){
    const fair=raceFestival(track,light,()=>0)!
    const balloons=fair.root.getObjectsByProperty('isMesh',true) as Mesh[]
    assert.equal(balloons.length,3)
    const materials=balloons.map(finish)
    assert.equal(new Set(materials.map(m=>m.paint.customProgramCacheKey())).size,1)
    levels.push(materials[0].paint.emissiveIntensity)
    for(const mesh of balloons){
      const {position,silk}=mesh.geometry.attributes
      let crown=0,throat=0,flame=0,rim=0,base=0
      for(let i=0;i<position.count;i++){
        const y=position.getY(i),red=silk.getX(i)
        if(y>6)crown=Math.max(crown,red)
        if(y< -6&&y> -8)throat=Math.max(throat,red)
        if(silk.getW(i)<0)flame=Math.max(flame,red)
        if(y< -11.65&&y> -12)rim=Math.max(rim,red)
        if(y< -13.2)base=Math.max(base,red)
      }
      assert(throat>crown*4&&flame>throat)
      assert(rim>.2&&base<rim*.1)
    }
  }
  assert(levels[0]<levels[1]&&levels[1]<levels[3]&&levels[0]<levels[2]&&levels[2]<levels[3])
})

test('independent burners, star lights and lanterns rewind with the same wind clock and stable buffers',()=>{
  for(const [id,name,count] of [
    ['hals','Stitched envelope and wicker basket',3],
    ['alfadalur','Folded star',6],
    ['vonarland','Blossom lantern',4],
  ] as const){
    const track=racingTracks.find(t=>t.id===id)!
    const fair=raceFestival(track,'aurora',()=>0)!
    const meshes=fair.root.getObjectsByProperty('name',name) as Mesh[]
    assert.equal(meshes.length,count)
    const materials=meshes.map(finish)
    assert.equal(new Set(materials.map(m=>m.clock)).size,1)
    assert.equal(new Set(materials.map(m=>m.pulse)).size,count)
    const snapshot=()=>materials.map(m=>m.pulse.value)
    const start=snapshot()
    assert(Math.max(...start)>Math.min(...start))
    const silk=meshes.map(m=>{
      const attr=m.geometry.attributes.silk
      assert(attr instanceof BufferAttribute)
      return attr
    })
    const versions=silk.map(s=>s.version)
    fair.update(1.83)
    assert.equal(materials[0].clock.value,1.83)
    assert.notDeepEqual(snapshot(),start)
    fair.update(0)
    assert.equal(materials[0].clock.value,0)
    assert.deepEqual(snapshot(),start)
    assert.deepEqual(silk.map(s=>s.version),versions)
    for(const [i,m] of meshes.entries())assert.equal(m.geometry.attributes.silk,silk[i])
  }
})

test('the waterfall mobile has varied silhouettes and the hall lanterns shine through their waists',()=>{
  const display=(id:string)=>raceFestival(racingTracks.find(t=>t.id===id)!,'aurora',()=>0)!.root
  const stars=display('alfadalur'),row=display('vonarland')
  for(const group of [stars,row])group.traverse(node=>{
    if(node instanceof Mesh)assert.equal(node.material.transparent,false)
  })
  const pendants=stars.getObjectsByProperty('name','Folded star') as Mesh[]
  assert(new Set(pendants.map(m=>m.geometry.index!.count)).size>=4)
  assert(row.getObjectByName('Samkomuhúsið · paper hall'))
  for(const lantern of row.getObjectsByProperty('name','Blossom lantern') as Mesh[]){
    const {silk,position}=lantern.geometry.attributes
    let core=0,cap=0
    for(let i=0;i<silk.count;i++){
      const radius=Math.hypot(position.getX(i),position.getZ(i))
      if(radius>3.4)core=Math.max(core,silk.getX(i))
      if(radius>1.4&&radius<2.4)cap=Math.max(cap,silk.getX(i))
    }
    assert(core>1&&core>cap*8)
  }
})

test('the hall uses only the four earned wicks and restores ambient light on replay and retry',()=>{
  const track=racingTracks.find(t=>t.id==='vonarland')!
  const lanterns=new HallLanterns(track.length)
  lanterns.step(240,1,false)
  lanterns.step(270,0,true)
  lanterns.step(310,0,false)
  for(const sky of ['day','sunset','rain','aurora'] as const){
    const fair=raceFestival(track,sky,()=>0)!
    const lamps=fair.root.getObjectsByProperty('name','Blossom lantern') as Mesh[]
    lamps.push(fair.root.getObjectByName('Samkomuhúsið · paper hall') as Mesh)
    const pulses=lamps.map(mesh=>finish(mesh).pulse)
    const read=()=>pulses.map(p=>p.value)
    fair.update(2,310)
    const ambient=read(),pose=poses(fair.root)
    fair.update(2,310,lanterns)
    const lit=read()
    assert.equal(lit[0],ambient[0])
    for(let i=1;i<5;i++)assert.ok(lit[i]>1.5*ambient[i])
    assert.deepEqual(poses(fair.root),pose)
    fair.update(2,310,lanterns)
    assert.deepEqual(read(),lit)
    fair.update(2,310)
    assert.deepEqual(read(),ambient)
  }
  const world=makeWorld(track,'day')
  const hall=world.getObjectByName('Samkomuhúsið · paper hall') as Mesh
  const {pulse,clock}=finish(hall)
  const initial=pulse.value
  updateWorld(world,.1,false,310,{lanterns})
  assert.ok(pulse.value>initial)
  assert.equal(clock.value,0)
  rewindSun(world)
  assert.equal(pulse.value,initial)
})

test('the hanging hall exposes both glowing window walls, clear of the racing line throughout its swing',()=>{
  const track=racingTracks.find(t=>t.id==='vonarland')!
  const fair=raceFestival(track,'aurora',()=>0)!
  const row=fair.root.children[0]
  const hall=row.getObjectByName('Samkomuhúsið · paper hall') as Mesh
  const {position,normal,silk}=hall.geometry.attributes
  const point=new Vector3()
  let front=0,side=0
  for(let i=0;i<position.count;i++){
    if(silk.getX(i)<=3)continue
    if(normal.getZ(i)>.9&&position.getZ(i)>5)front++
    if(normal.getX(i)<-.9&&position.getX(i)<-3)side++
  }
  assert(front>0&&side>0)
  for(const t of [0,1.25,2.5,4,9]){
    fair.update(t,411)
    row.updateMatrixWorld()
    const relative=row.matrixWorld.clone().invert().multiply(hall.matrixWorld)
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(relative)
      assert(point.x>12,'The hall must stay over the meadow')
    }
    const ridge=point.set(0,0,1).transformDirection(relative)
    assert(ridge.x>.3&&ridge.z>.6)
  }
})

test('at Ástún sunset the pinwheels take their colour from the sky lights',()=>{
  const track=racingTracks.find(t=>t.id==='astun')!
  const fair=raceFestival(track,'sunset',()=>0)!
  const wheels=fair.root.getObjectsByProperty('name','Eight folded petals') as Mesh[]
  assert.equal(wheels.length,4)
  for(const mesh of wheels)assert(mesh.geometry.attributes.silk.array.every((n:number)=>n===0))
})

test('the Sæból scallop skips three times, opens clear of the item row and resets for each lens',()=>{
  const track=racingTracks.find(t=>t.id==='saebol')!
  const fair=raceFestival(track,'day',()=>0)!
  const kite=fair.root.getObjectByName('Sæbólsvík · hörpudiskur')!
  const mesh=kite.children[0] as Mesh
  assert.equal(kite.children.length,1)
  assert.ok(mesh.geometry.index!.count/3<1500)
  const point=new Vector3()
  const at=(distance:number)=>{
    fair.update(2,distance)
    kite.updateWorldMatrix(true,true)
    return {position:kite.position.toArray(),height:kite.position.y,fold:mesh.morphTargetInfluences![0]}
  }
  for(const start of [2532,2558,2584]) {
    const a=at(start), b=at(start+13), c=at(start+26)
    assert.ok(b.height>Math.max(a.height,c.height)+1)
  }
  const folded=at(2558)
  assert.ok(folded.fold>.95 && at(2545).fold<.2 && at(2571).fold<.2)
  assert.ok(new Vector3(...at(2532).position).distanceTo(new Vector3(...at(2610).position))<45)
  assert.equal(at(2609).fold,0)
  assert.deepEqual(at(2558),folded)
  assert.equal(at(0).fold,0)
  for(let d=2480;d<=2620;d+=2) {
    at(d)
    const {position,right}=track.at(2600+.5*Math.min(78,Math.max(0,d-2532)))
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld)
      assert.ok(point.sub(position).dot(right)>track.width/2+4,'Keep every pleat beyond the road and pickup signs')
    }
  }
})

test('the driving line and its raised pickup guidance stay clear of every sculpture',()=>{
  const triangle=new Triangle()
  for(const track of racingTracks){
    const ground=(x:number,z:number)=>elevation(track.lat-z/111500,track.lon+x/45400)
    const fair=raceFestival(track,'sunset',ground)!
    // Overlap small boxes along the track, including the wider runway.
    const width=track.id==='airport'?13:track.width/2+1
    const corridor:Array<Box3>=[]
    for(let d=0;d<track.length;d+=3){
      const center=track.at(d).position
      center.y+=4
      corridor.push(new Box3().setFromCenterAndSize(center,new Vector3(width*2,12,width*2)))
    }
    const distance=approach(track,fair.root)
    for(const t of [0,3,9,14]){
      fair.update(t,t%2?distance:0)
      fair.root.updateMatrixWorld()
      fair.root.traverse(mesh=>{
        if(!(mesh instanceof Mesh)||mesh.material.transparent)return
        const bounds=new Box3().setFromObject(mesh)
        const nearby=corridor.filter(box=>bounds.intersectsBox(box))
        if(!nearby.length)return
        const {attributes,index}=mesh.geometry
        for(let i=0;i<index.count;i+=3){
          triangle.a.fromBufferAttribute(attributes.position,index.getX(i)).applyMatrix4(mesh.matrixWorld)
          triangle.b.fromBufferAttribute(attributes.position,index.getX(i+1)).applyMatrix4(mesh.matrixWorld)
          triangle.c.fromBufferAttribute(attributes.position,index.getX(i+2)).applyMatrix4(mesh.matrixWorld)
          for(const box of nearby)if(box.intersectsTriangle(triangle))
            assert.fail(track.id+' at '+t+' s, '+mesh.name+' intersects '+box.min.toArray())
        }
      })
    }
  }
})

test('the world clock freezes, respects motion off and restarts the flypast on Retry',()=>{
  const runway=racingTracks.find(t=>t.id==='airport')!
  for(const light of ['sunset','aurora'] as const){
    const world=makeWorld(runway,light)
    const fair=world.getObjectByName('Harvest festival') as Group
    const ribbons=fair.getObjectByName('Double wings and streaming ribbons') as Mesh
    const {clock}=finish(ribbons)
    const {silk}=ribbons.geometry.attributes
    assert(Array.from({length:silk.count},(_,i)=>silk.getW(i)).some(f=>f>0))
    const start=poses(fair)
    updateWorld(world,.04)
    const flying=poses(fair)
    assert.notDeepEqual(flying,start)
    updateWorld(world,0)
    updateWorld(world,NaN)
    assert.equal(clock.value,.04)
    assert.deepEqual(poses(fair),flying)
    updateWorld(world,.1,false,340)
    assert.equal(clock.value,0)
    assert.deepEqual(poses(fair),start)
    updateWorld(world,.1)
    assert.notDeepEqual(poses(fair),start)
    rewindSun(world)
    assert.equal(clock.value,0)
    assert.deepEqual(poses(fair),start)
  }
})
