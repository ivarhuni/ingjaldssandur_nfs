import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Guardrails } from '../src/guardrail'
import { galvanized } from '../src/galvanized'
import { RoadLights } from '../src/road-reflections'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import type { Frame } from '../src/road'

const brekka = tracks.find(t=>t.id==='brekka')!
function at(metres:number): Frame {
  const {position,right,curvature}=brekka.at(metres)
  return {
    yaw:Math.atan2(-right.z,right.x),curvature,
    point:(x,y,z=0)=>new T.Vector3(position.x+right.x*x-right.z*z,
                                  position.y+y,position.z+right.z*x+right.x*z),
  }
}

test('folds meet across a turn and both open ends turn down into the shoulder',()=>{
  const land=terrainFor(brekka)
  for(const side of [-1,1]) {
    const builder=new Guardrails(land)
    const x=side*(brekka.width/2+1.73)
    const rows=[208,212,216,220,224].map(at)
    for(let i=0;i<4;i++) builder.add(rows[i],rows[i+1],x,side,i,i>0,i<3,false)
    const root=new T.Group()
    builder.finish(root,'day')
    const boundaries=new Map<string,number>()
    let tags=0,panels=0,buried=0
    for(const mesh of root.children) {
      assert.ok(mesh instanceof T.Mesh)
      const g:T.BufferGeometry=mesh.geometry
      const {position,normal,uv,reflector}=g.attributes
      assert.equal(position.count,normal.count)
      assert.ok(g.index && g.index.count<=4*56*3)
      const p=new T.Vector3()
      for(let i=0;i<position.count;i++) {
        assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<.0001)
        p.fromBufferAttribute(position,i)
        assert.ok(land.nearbyRoad(p.x,p.z)>brekka.width/2+1.25)
        if(reflector.getX(i)) tags++
        // Panel faces occupy a different part of the atlas than posts and tabs.
        if(uv.getY(i)>.8) continue
        panels++
        if(p.y<land.height(p.x,p.z)) buried++
        else {
          const key=p.toArray().join(',')
          boundaries.set(key,1+(boundaries.get(key)??0))
        }
      }
    }
    assert.ok(panels>0 && tags>0)
    assert.equal(buried,panels/4)
    for(const count of boundaries.values()) assert.ok(count===2 || count===4)
  }
})

test('the zinc print survives a scene change without sharing disposable texture handles',()=>{
  const first=galvanized('day'), next=galvanized('rain')
  for(const name of ['map','normalMap'] as const) {
    const a=first[name], b=next[name]
    assert.ok(a instanceof T.DataTexture && b instanceof T.DataTexture)
    assert.notEqual(a,b)
    assert.equal(a.image.data,b.image.data)
    assert.equal(b.image.data.byteLength,512*1024)
    assert.equal(b.wrapS,T.RepeatWrapping)
    assert.ok(b.generateMipmaps)
    a.dispose()
    a.source=new T.Source(null)
    assert.ok(b.image.data.byteLength)
  }
  assert.ok(next.roughness<first.roughness)
})

test('the race barrier reuses the car horizon and moving lights, and a tour needs neither probe',()=>{
  const lights=new RoadLights()
  const sky={sky:new T.CubeTexture(),ridge:new T.DataTexture(),station:{value:.23}}
  const road=galvanized('rain',lights,sky), tour=galvanized('day')
  assert.notEqual(road.customProgramCacheKey(),tour.customProgramCacheKey())
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
  road.onBeforeCompile(shader,{} as T.WebGLRenderer)
  for(const [key,value] of Object.entries({fronts:lights.front,rears:lights.rear,paintedSky:sky.sky,ridgeAngles:sky.ridge})) {
    assert.equal(shader.uniforms[key].value,value)
  }
  assert.equal(shader.uniforms.roadStation,sky.station)
  assert.ok(shader.fragmentShader.includes('textureCube(paintedSky'))
  assert.ok(shader.fragmentShader.includes('fronts[i]'))
})
