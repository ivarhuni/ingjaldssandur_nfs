import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, InstancedMesh, Matrix4, Mesh, Texture } from 'three'
import { airstrip } from '../src/airstrip'
import { activateGraphics } from '../src/graphics'
import { fixtureOffset, openScenery, openShoulder } from '../src/open-scenery'
import { withOpenSides } from '../src/open-track'
import { extraRoom, vergeEdge } from '../src/open-verges'
import { snowBanks } from '../src/pass-drifts'
import { makeRoad } from '../src/road'
import { makeScenery } from '../src/scenery'
import { raceBeacons } from '../src/terrain-airfield'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { racingTracks } from '../src/tracks'

test('every opening is kept clear of furniture, and a closed road keeps its own',()=>{
  for(const track of racingTracks) {
    const standard=withOpenSides(track,false)
    assert.equal(openScenery(standard),undefined)
    const plan=openScenery(track)!
    assert.equal(openScenery(track),plan)
    for(const side of [-1,1] as const) {
      for(let d=.725;d<track.length;d+=3.75) {
        const base=track.width/2+1.73
        assert.equal(fixtureOffset(standard,d,side,base,2.25),base)
        assert.equal(openShoulder(standard,d,side),false)
        const room=extraRoom(track,d,side)
        if(room<.2)continue
        const edge=vergeEdge(track,d,side)
        const {position,right}=track.at(d)
        assert.ok(openShoulder(track,d-6,side)&&openShoulder(track,d+6,side))
        for(const f of [0,.5,1]) {
          const offset=(edge-f*room)*side
          assert.ok(plan.occupied(position.x+right.x*offset,position.z+right.z*offset,0),
            track.id+' '+side+' gap at '+d)
        }
      }
    }
  }
})

test('runway housings and pylons move as complete assemblies, outside both drivable margins',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const track=withOpenSides(racingTracks.find(t=>t.id==='airport')!,true)
  const land=terrainFor(track)
  const [housing,lights,glow,pylons]=raceBeacons(land,'aurora')
  const pose=new Matrix4()
  let moved=0
  for(const mesh of [housing,lights,glow]) {
    assert.ok(mesh instanceof InstancedMesh)
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose)
      const {along,lateral}=land.runway.project(pose.elements[12],pose.elements[14])
      const edge=vergeEdge(track,along-airstrip.start,lateral<0?-1:1)
      assert.ok(Math.abs(lateral)>=edge+1.3,'beacon at '+along)
      if(mesh===lights && Math.abs(lateral)>24)moved++
    }
  }
  assert.ok(moved>0)
  const pos=pylons.geometry.getAttribute('position')
  let flare=0
  for(let i=0;i<pos.count;i++) {
    const {along,lateral}=land.runway.project(pos.getX(i),pos.getZ(i))
    const edge=vergeEdge(track,along-airstrip.start,lateral<0?-1:1)
    assert.ok(Math.abs(lateral)>edge+1.95,'pylon at '+along)
    flare=Math.max(flare,Math.abs(lateral))
  }
  assert.ok(flare>24)
})

test('an open road has no sign, rail or pasture fence through the gaps',t=>{
  const context=new Proxy({createRadialGradient:()=>({addColorStop(){}})},
    {get:(target,key)=>Reflect.get(target,key)??(()=>{})})
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context})},Path2D:class{}})
  t.after(()=>{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  })
  const track=withOpenSides(racingTracks[0],true),field=openScenery(track)!
  const road=makeRoad(track,'day'),farm=makeScenery(track,'day')
  const pose=new Matrix4()
  let fence=0,rail=0
  road.traverse(mesh=>{
    if(mesh.name!=='Corrugated barrier'||!(mesh instanceof Mesh))return
    const p=mesh.geometry.getAttribute('position')
    for(let i=0;i<p.count;i+=4) {
      assert.ok(!field.occupied(p.getX(i),p.getZ(i),0),'corrugated barrier')
      rail++
    }
  })
  farm.traverse(mesh=>{
    if(!(mesh instanceof InstancedMesh)||mesh.name!=='Farms · post')return
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose)
      assert.ok(!field.occupied(pose.elements[12],pose.elements[14],1.5),'fence')
      fence++
    }
  })
  assert.ok(rail>0&&fence>0)
})

test('the grass is cropped across the opening, including the winter line between the snowbanks',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const track=withOpenSides(racingTracks[0],true),field=openScenery(track)!
  const land=terrainFor(track),pose=new Matrix4()
  let stones=0,cropped=0,meadow=0,snow=0
  for(const patch of verge(land,land.time,'day'))patch.traverse(mesh=>{
    if(!(mesh instanceof InstancedMesh))return
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose)
      const m=pose.elements
      if(mesh.name==='Shingle and talus') {
        assert.ok(!field.occupied(m[12],m[14],2))
        stones++
      }
      if(mesh.name!=='Sedge and meadow grasses')continue
      if(field.occupied(m[12],m[14],0)) {
        assert.ok(m[5]<.21)
        cropped++
      } else if(m[5]>.42)meadow++
    }
  })
  for(const bank of snowBanks(land,new Texture(),true))bank.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return
    const p=mesh.geometry.getAttribute('position')
    for(const i of new Set<number>(mesh.geometry.index!.array)) {
      assert.ok(!field.occupied(p.getX(i),p.getZ(i),0))
      snow++
    }
  })
  assert.ok(stones>0 && cropped>0 && meadow>0 && snow>0)
})
