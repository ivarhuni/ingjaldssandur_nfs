import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { bridge, deckHalfLength } from '../src/descent'
import { activateGraphics, type Tier } from '../src/graphics'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { waterMaterial } from '../src/water-material'

const land=terrainFor(road624)
const sky=new T.CubeTexture(), noise=new T.Texture(), key=new T.Vector3(-.79,.51,.34).normalize()
function build(shader:Tier,site=land) {
  activateGraphics({quality:'high',graphics:{shader}})
  return waterMaterial(noise,key,site.time,'day',site,sky)
}
test.afterEach(()=>activateGraphics({quality:'low'}))

test('only High allocates the river survey, shingle and deck lighting',()=>{
  const high=build('high')
  assert.ok(high.uniforms.tidalFloor.value instanceof T.DataTexture)
  assert.ok(high.uniforms.tidalWaves.value instanceof T.DataTexture)
  assert.ok(high.uniforms.riverProfile.value instanceof T.Data3DTexture)
  assert.equal(high.uniforms.tidalFloor.value.generateMipmaps,true)
  assert.equal(high.uniforms.coastSky.value,sky)
  assert.equal(high.uniforms.time,land.time)
  assert.equal(high.uniforms.valleyCeiling.value,null)
  assert.match(high.fragmentShader,/if \(!sea\) lowCloud\(col,ray,length\(sightline\),point.y,1.\);/)
  assert.match(high.fragmentShader,/valleyTransmission\(sampleAir,/)
  for(const tier of ['low','medium'] as const) {
    const m=build(tier)
    assert.equal(m.vertexShader,high.vertexShader)
    assert.equal(m.uniforms.valleyCeiling,undefined)
    assert.doesNotMatch(m.fragmentShader,/lowCloud/)
    assert.doesNotMatch(m.fragmentShader,/riverProfile|tidalFloor|tidalWaves|refractedBed|deckCentre|currentSlope/)
    for(const name of ['tidalFloor','tidalWaves','riverProfile','deckCentre','deckAcross'])assert.equal(m.uniforms[name].value,null)
    assert.equal(m.onBeforeRender,T.Material.prototype.onBeforeRender)
  }
})

test('the wind wave tile wraps with matching slopes and whitecap curvature',()=>{
  const field=build('high').uniforms.tidalWaves.value as T.DataTexture
  const next=build('high').uniforms.tidalWaves.value as T.DataTexture
  assert.notEqual(field,next)
  assert.notEqual(field.source,next.source)
  assert.equal(field.image.data,next.image.data)
  assert.equal(field.minFilter,T.LinearMipmapLinearFilter)
  assert.equal(field.generateMipmaps,true)
  assert.equal(field.wrapS,T.RepeatWrapping)
  assert.equal(field.wrapT,T.RepeatWrapping)
  const {width:n,height,data}=field.image
  assert.equal(n,256)
  assert.equal(height,n)
  const at=(x:number,y:number,channel=2)=>data![4*((x+n)%n+n*((y+n)%n))+channel]-128
  // Compare analytic slopes with centred differences in the height field.
  // Check both seams on their own so a broken wrap can't hide in the mean.
  for(const seam of [true,false]) {
    for(const channel of [0,1,3]) {
      let energy=0, measured=0, agreement=0
      for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
        if(seam!==(x===0||y===0||x===n-1||y===n-1))continue
        const left=at(x-1,y), right=at(x+1,y), top=at(x,y-1), bottom=at(x,y+1)
        const expected=channel===0?left-right:channel===1?top-bottom:4*at(x,y)-left-right-top-bottom
        const actual=at(x,y,channel)
        energy+=actual*actual
        measured+=expected*expected
        agreement+=actual*expected
      }
      assert.ok(agreement/Math.sqrt(energy*measured)>.93)
    }
  }
})

test('the reflected skyline leaves the fjord open to the north and places both ridges over Áin',()=>{
  const {riverProfile,riverOrigin}=build('high').uniforms
  const map=riverProfile.value as T.Data3DTexture
  assert.equal(map.wrapS,T.RepeatWrapping)
  const {data,width,height}=map.image
  const ridge=(fraction:number)=>data![2*(width*(height+Math.floor(height/2))+fraction*width)]/255
  assert.ok(ridge(0)<.05 && ridge(.25)>.18 && ridge(.75)>.28)
  assert.ok(riverOrigin.value.length()<1e-7)
  const airport=tracks.find(t=>t.id==='airport')!
  const other=build('high',terrainFor(airport)).uniforms
  assert.notEqual(other.riverProfile.value,map)
  assert.deepEqual(other.riverProfile.value.image.data,data)
  const delta=new T.Vector2((road624.lon-airport.lon)*45400,(airport.lat-road624.lat)*111500)
  assert.ok(delta.add(other.riverOrigin.value).length()<1e-6)
})

test('the reflected span tracks the real 624 deck and drops out away from the crossing',()=>{
  const m=build('high')
  const camera=new T.PerspectiveCamera()
  const view=(offset:number)=>{
    camera.position.copy(road624.at(bridge+offset).position)
    m.onBeforeRender({} as T.WebGLRenderer,new T.Scene(),camera,new T.BufferGeometry(),new T.Mesh(),new T.Group())
  }
  const centre=m.uniforms.deckCentre.value as T.Vector4
  const {position}=road624.at(bridge)
  view(20)
  assert.equal(centre.w,deckHalfLength)
  assert.equal(centre.x,position.x)
  assert.equal(centre.z,position.z)
  assert.ok(centre.y<position.y)
  view(400)
  assert.equal(centre.w,0)
})
