import assert from 'node:assert/strict'
import test from 'node:test'
import { Uniform, Texture, type WebGLRenderTarget, type WebGLRenderer } from 'three'
import { diffusionSize, OpticalGlow } from '../src/optical-glow'
import { gradeUniforms } from '../src/grade'
import type { Mesh, ShaderMaterial } from 'three'

test('sun scatter uses one depth-free reduced buffer and preserves the outside pixels on odd screens',()=>{
  assert.deepEqual(diffusionSize(2241,1203),[561,301])
  assert.deepEqual(diffusionSize(3840,2160),[960,540])
  assert.deepEqual(diffusionSize(1,1),[1,1])
  const draws:(WebGLRenderTarget|null)[]=[]
  let bound:WebGLRenderTarget|null=null
  const r={setRenderTarget(t:WebGLRenderTarget|null){bound=t},render(){draws.push(bound)}} as unknown as WebGLRenderer
  const effect=new OpticalGlow(new Uniform(new Texture()))
  for(let i=0;i<2;i++)effect.draw(r,2241,1203)
  const first=draws[0]!
  assert.equal(first,draws[2])
  assert.equal(first.depthBuffer,false)
  assert.equal(first.texture.generateMipmaps,true)
  assert.equal(draws[1],null)
  assert.equal(draws[3],null)
  let released=false
  first.addEventListener('dispose',()=>{released=true})
  effect.dispose()
  assert.ok(released)
})

test('an interrupted diffusion draw gives the next frame the canvas back',()=>{
  let bound:WebGLRenderTarget|null=null
  const r={setRenderTarget(t:WebGLRenderTarget|null){bound=t},render(){throw Error('lost')}} as unknown as WebGLRenderer
  const effect=new OpticalGlow(new Uniform(new Texture()))
  assert.throws(()=>effect.draw(r,1920,1080),/lost/)
  assert.equal(bound,null)
  effect.dispose()
})

test('the presentation finishes with the shared grade, so a look change never relinks it',()=>{
  const drawn:Mesh[]=[]
  let bound:WebGLRenderTarget|null=null
  const r={setRenderTarget(t:WebGLRenderTarget|null){bound=t},render(mesh:Mesh){if(!bound)drawn.push(mesh)}} as unknown as WebGLRenderer
  const effect=new OpticalGlow(new Uniform(new Texture()))
  effect.draw(r,640,360)
  const material=drawn[0].material as ShaderMaterial
  assert.equal(material.uniforms.gradeMap,gradeUniforms.gradeMap)
  assert.equal(material.uniforms.gradeMix,gradeUniforms.gradeMix)
  assert.match(material.fragmentShader,/gl_FragColor=vec4\(gradePixel\([^;]*\),1\.\);\s*}\s*$/)
  effect.dispose()
})
