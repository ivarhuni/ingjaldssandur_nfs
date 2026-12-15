import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import * as T from 'three'
import grid from '../src/data/far-coast.json'
import { farCoast, farReflection, seesFjord } from '../src/far-coast'
import { activateGraphics } from '../src/graphics'
import { tracks } from '../src/tracks'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { makeWorld } from '../src/world'
import { viewpoints } from '../src/viewpoints'

const beach = tracks.find(t=>t.id==='saebol')!
const shore = () => farCoast(beach,'day',new T.Texture(),skyDirection(beach,'day'))

test('the High Sauðanes scarp preserves the survey geometry and shares the noise tile',t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'medium'})
  const medium = shore()
  activateGraphics({quality:'high'})
  const texture = new T.Texture()
  const high = farCoast(beach,'sunset',texture,skyDirection(beach,'sunset'))
  assert.equal(medium.material.defines.HIGH_CLIFF,false)
  assert.equal(high.material.defines.HIGH_CLIFF,true)
  assert.equal(high.material.uniforms.stone.value,texture)
  assert.equal(high.geometry.attributes.position,medium.geometry.attributes.position)
  assert.equal(high.geometry.index,medium.geometry.index)
})

test('the offline far shore uses the verified ÍslandsDEM bytes and four-metre height units',()=>{
  const heights = Buffer.from(grid.data,'base64')
  assert.equal(heights.length,grid.width*grid.height)
  assert.equal(createHash('sha256').update(heights).digest('hex'),grid.sha256)
  assert.equal(grid.metresPerUnit,4)
  assert.equal(heights.reduce((m,h)=>Math.max(m,h),0)*grid.metresPerUnit,748)
  assert.match(grid.license,/creativecommons.org\/licenses\/by\/4.0/)
})

test('Sauðanes rises out of open water only to the right of north from the beach',()=>{
  const mesh=shore(), geometry=mesh.geometry
  const {position}=geometry.attributes
  assert.equal(position.count,22785)
  assert.equal(geometry.index!.count/3,11486)
  assert.equal(mesh.material.depthWrite,false)
  const shot=viewpoints(beach).find(s=>s.name==='Sauðanes')!
  const look=shot.target.clone().sub(shot.position)
  assert.ok(Math.abs(Math.atan2(look.x,-look.z)*180/Math.PI-27)<.2)
  const eye=shot.position.clone().sub(mesh.position)
  // Intersect each edge with a vertical sight plane and take the highest
  // angle. Check against the independent 10 m profile in docs/far-coast.md.
  const indices=geometry.index!.array
  const angles=(degrees:number)=>{
    const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
    let max=0
    const a=new T.Vector3(),b=new T.Vector3()
    for(let i=0;i<indices.length;i++) {
      a.fromBufferAttribute(position,indices[i]).sub(eye)
      b.fromBufferAttribute(position,indices[i%3===2 ? i-2 : i+1]).sub(eye)
      const da=a.x*c+a.z*s, db=b.x*c+b.z*s
      if(da*db>0 || da===db) continue
      a.lerp(b,da/(da-db))
      const ahead=a.x*s-a.z*c
      if(ahead>0)max=Math.max(max,Math.atan2(a.y,ahead))
    }
    return max*180/Math.PI
  }
  const reflection=farReflection(beach).farProfile.value.image.data!
  for(const [direction,expected] of [[0,0],[15,0],[17,.4],[20,2.4],[24,4.4],[40,5],[55,4.9],[70,4.3],[80,4]]){
    const angle=angles(direction)
    const apparent=Math.asin(reflection[2*direction]/2040)*180/Math.PI
    assert.ok(Math.abs(angle-expected)<.25, direction+'° mesh '+angle)
    assert.ok(Math.abs(apparent-expected)<.25, direction+'° reflection '+apparent)
  }
})

test('the cape and the horizon lookup share one origin across races and independent lifetimes',()=>{
  const a=shore(), ref=farReflection(beach)
  const p=new T.Vector3().fromBufferAttribute(a.geometry.attributes.position,0).add(a.position)
  assert.ok(seesFjord(road624))
  for (const track of [...tracks,road624].filter(seesFjord)) {
    const mesh=farCoast(track,'aurora',new T.Texture(),skyDirection(track))
    assert.notEqual(mesh.geometry,a.geometry)
    const origin=new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,0).add(mesh.position)
    assert.ok(Math.abs(beach.lon+p.x/45400-track.lon-origin.x/45400)<1e-8)
    assert.ok(Math.abs(beach.lat-p.z/111500-track.lat+origin.z/111500)<1e-8)
    const {farProfile,farOffset}=farReflection(track)
    assert.ok(Math.abs(farOffset.value.x+mesh.position.x)<1e-8)
    assert.ok(Math.abs(farOffset.value.y+mesh.position.z)<1e-8)
    assert.notEqual(farProfile.value,ref.farProfile.value)
    assert.deepEqual(farProfile.value.image.data,ref.farProfile.value.image.data)
  }
})

test('sea reuses the vehicle sky and landlocked scenes skip the cape and its samplers',()=>{
  const sky=new T.CubeTexture()
  for(const id of ['brekka','saebol','airport','villingadalur','hals']){
    const track=tracks.find(t=>t.id===id)!
    const open=id!=='brekka'
    const world=makeWorld(track,'sunset',sky)
    const water=world.getObjectByName('Áin, tributaries and Önundarfjörður')
    assert.ok(water instanceof T.Mesh && water.material instanceof T.ShaderMaterial)
    const {uniforms,defines}=water.material
    assert.equal(defines.BAY,open)
    assert.equal(uniforms.coastSky?.value,open?sky:undefined)
    assert.equal(!!uniforms.coastMap,open)
    assert.equal(!!uniforms.farProfile,open)
    assert.equal(!!world.getObjectByName('Sauðanes | Önundarfjörður'),open)
  }
})
