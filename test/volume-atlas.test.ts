import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { applySkyLighting, skyDirection } from '../src/sky'
import { racingTracks } from '../src/tracks'
import { fireAge, fireFrame, fireTiles, lightVolumes, volumes, volumeSky } from '../src/volume-atlas'

const track = racingTracks[0]

test('the volumes stand in the light of the valley they are in, wherever its lamp has followed the car to', () => {
  const scene = new T.Scene()
  applySkyLighting(scene,track,'sunset')
  lightVolumes(scene)
  const {volumeSun,volumeKey,volumeDome,volumeGround} = volumeSky, sun = skyDirection(track,'sunset')
  assert.ok(volumeSun.value.distanceTo(sun) < 1e-6)
  assert.ok(volumeKey.value.r > volumeKey.value.b && volumeDome.value.b > 0 && volumeGround.value.r > 0)
  // The shadow box travels along the road. Its light still comes from the same place.
  const key = scene.children.find(o => o instanceof T.DirectionalLight) as T.DirectionalLight, gone = new T.Vector3(840,12,-2300)
  key.position.add(gone)
  key.target.position.add(gone)
  lightVolumes(scene)
  assert.ok(volumeSun.value.distanceTo(sun) < 1e-6)
  // On a dark valley what floats is dark as well, until something lights it.
  const lit = volumeKey.value.g, sky = volumeDome.value.g
  lightVolumes(scene, true)
  assert.ok(volumeKey.value.g < lit * .4 && volumeDome.value.g < sky * .5)
  lightVolumes(scene)
  // A scene without a sun leaves everything alone.
  lightVolumes(new T.Scene())
  assert.ok(volumeSun.value.distanceTo(sun) < 1e-6)
})

test('a fire finds the picture of its age, and the first moments have the most pictures', () => {
  const last = fireTiles.cols*fireTiles.rows - 1
  assert.equal(fireAge(0),0)
  assert.equal(fireAge(last),1)
  for (let i=0; i<=last; i++) assert.ok(Math.abs(fireFrame(fireAge(i))-i) < 1e-9)
  assert.ok(fireFrame(.1) > .15*last)
  assert.deepEqual([fireFrame(-1),fireFrame(2)],[0,last])
})

test('the pictures are baked once for a renderer and leave it as they found it', () => {
  const drawn:(T.WebGLRenderTarget|null)[] = [], before = new T.WebGLRenderTarget(4,4)
  let copies = 0
  let target:T.WebGLRenderTarget|null = before
  const r = {autoClear:true, getRenderTarget:() => target, setRenderTarget(t:T.WebGLRenderTarget|null) { target = t }, render() { drawn.push(target) },
    // The noise is a volume: its smaller copies are asked for by hand.
    getContext:() => ({TEXTURE_3D:1,generateMipmap() { copies++ }}), state:{bindTexture() {},unbindTexture() {}}, properties:{get:() => ({})}}
  const bake = () => volumes.bake(r as unknown as T.WebGLRenderer)
  bake()
  const {fire,puff,spray} = volumes, count = (t:T.WebGLRenderTarget) => drawn.filter(d => d===t).length
  assert.deepEqual([count(fire),count(puff),count(spray)],[48,16,8])
  assert.equal(target,before)
  assert.equal(r.autoClear,true)
  assert.equal(copies,1)
  for (const sheet of [fire,puff,spray]) {
    assert.equal(sheet.scissorTest,false)
    assert.deepEqual(sheet.viewport.toArray(),[0,0,sheet.width,sheet.height])
    // Smaller copies are made once, when the last tile is there.
    assert.ok(sheet.textures.every(t => t.generateMipmaps))
  }
  const all = drawn.length
  bake()
  assert.equal(drawn.length,all)
  volumes.bake({...r} as unknown as T.WebGLRenderer)
  assert.equal(drawn.length,2*all,'another canvas has its own copies')
})
