import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { readProfile } from '../src/profile'
import { road624 } from '../src/road-624'
import { Shadows } from '../src/shadows'
import { applySkyLighting, makeSky } from '../src/sky'
import { storyBook } from '../src/story-book'
import { feedHay } from '../src/story-feed-hay'
import { StoryPlay } from '../src/story-play'

test('coexisting winter feed scenes each compile a single sun hook with their own sky', t => {
  t.after(()=>activateGraphics({quality:'low'}))
  const chapter=storyBook.find(c=>c.id==='feed')!
  const {light,winter}=chapter
  const renderer={shadowMap:{}} as T.WebGLRenderer
  const profile=readProfile(null)
  for(const quality of ['high','high','low','high'] as const) {
    profile.quality=quality
    activateGraphics(profile)
    const scene=new T.Scene()
    applySkyLighting(scene,road624,light,winter)
    const sky=makeSky(road624,light,winter)
    const shadows=new Shadows(renderer,scene,profile,light,road624,sky.clouds)
    const root=new T.Group()
    feedHay({root,ground:()=>0,motion:true,light,winter},new StoryPlay(chapter,false))
    shadows.prepare(root)
    const hay=root.children[0] as T.InstancedMesh
    const material=hay.material
    assert.ok(material instanceof T.MeshLambertMaterial)
    const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,renderer)
    assert.equal(shader.fragmentShader.match(/float cloudSun\(/g)?.length,1)
    assert.equal(shader.fragmentShader.match(/directLight.color \*= valleySun/g)?.length,1)
    assert.equal(shader.defines?.CLOUD_LIGHT,quality==='high'?1:undefined)
    assert.equal(shader.uniforms.cloudTime,sky.clouds?.time)
    t.after(()=>{
      material.dispose()
      material.map?.dispose()
      hay.geometry.dispose()
      hay.dispose()
    })
  }
})
