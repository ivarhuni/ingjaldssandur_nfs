import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ContactShade, depthShade } from '../src/depth-shade'

test('the contact mask uses the existing half-size target without interpolating packed depths',()=>{
  const surface=new ContactShade(new T.DepthTexture(2241,1203),new T.Uniform(new T.Vector3()))
  try {
    const {width,height,texture}=surface.output
    assert.deepEqual([width,height],[1121,602])
    assert.equal(texture.format,T.RGBAFormat)
    assert.equal(texture.minFilter,T.LinearFilter)
    assert.equal(texture.magFilter,T.LinearFilter)
    assert.equal(texture.wrapS,T.ClampToEdgeWrapping)
    assert.equal(texture.wrapT,T.ClampToEdgeWrapping)
    assert.equal(texture.generateMipmaps,false)
    assert.match(depthShade,/textureLod\(shelter,uv,0\.\)\.a/)
    assert.match(depthShade,/texelFetch\(shelter,[^;]+\.rgb/)
  } finally {surface.dispose()}
})

test('the linear mask covers every reconstructed tap on even, odd and one-pixel screens',()=>{
  // Per-axis weights of 3/4 and 1/4 give 9:3:3:1 in two dimensions.
  // A set alpha therefore contributes at least 1/16 even in a far corner.
  for(const length of [1,2,3,4,5,900,1203,1644,2241,2880,8191,16384]) {
    const half=Math.ceil(length/2)
    const clamp=(p:number)=>Math.max(0,Math.min(half-1,p))
    for(let p=0;p<length;p++){
      const q=p>>1,dir=(p&1)*2-1
      const uv=Math.fround((p+.5)/(2*half))
      const pos=Math.fround(uv*half)-.5,base=Math.floor(pos)
      const primary=dir<0 ? base+1 : base
      assert.equal(clamp(primary),q)
      assert.equal(clamp(primary+dir),clamp(q+dir))
      assert.ok(Math.abs(Math.abs(pos-primary)-.25)<.001)
    }
  }
})
