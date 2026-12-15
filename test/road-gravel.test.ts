import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping,
  ShaderLib, Source, Uniform, type WebGLRenderer,
} from 'three'
import { road624 } from '../src/road-624'
import { gravelTexture, packedStone } from '../src/road-gravel'
import { lampStrength, onGravel, roadSurface } from '../src/road-surface'
import { tracks } from '../src/tracks'

test('the chip print has unbiased slopes, contact rims, exposed facets and clear soil', () => {
  const tile = gravelTexture()
  const { width, height, data } = tile.image
  const count = width * height
  assert.equal(width, height)
  assert.ok(data.byteLength <= 1024 * 1024)
  const sum = [0,0,0,0]
  let rim = 0, light = 0
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 4; c++) sum[c] += data[i + c]
    if (data[i+3] === 0 && data[i+2] < 85) rim++
    if (data[i+3] === 255 && data[i+2] > 185) light++
  }
  const [x, y, albedo, chips] = sum.map(v => v / (255 * count))
  assert.ok(Math.abs(x - .5) < .005 && Math.abs(y - .5) < .005)
  assert.ok(Math.abs(albedo - .477) < .005)
  assert.ok(Math.abs(chips - .34) < .02)
  assert.ok(rim > .07 * count && light > .05 * count)
  assert.equal(tile.wrapS, RepeatWrapping)
  assert.equal(tile.wrapT, RepeatWrapping)
  assert.ok(tile.generateMipmaps)
  assert.equal(tile.minFilter, LinearMipmapLinearFilter)
  assert.equal(tile.magFilter, LinearFilter)
  assert.equal(tile.anisotropy, 4)
  tile.dispose()
})

test('broad pale faces are rare and leave room for patches of bare fines', () => {
  const tile = gravelTexture()
  const { width, height, data } = tile.image
  // A run of five pale texels spans about 8 cm in the coarsest print.
  // Count both axes and include faces that cross the tile boundary.
  const pale = (x:number,y:number) => data[4 * (x % width + y % height * width) + 2] >= 168
  let bright = 0, runs = 0, clear = 0, dense = 0
  for (let y=0; y<height; y+=16) for (let x=0; x<width; x+=16) {
    let chips = 0
    for (let j=y; j<y+16; j++) for (let i=x; i<x+16; i++) {
      if (data[4 * (i+j*width) + 3]) chips++
      if (!pale(i,j)) continue
      bright++
      let across = true, along = true
      for (let k=1; k<5; k++) {
        across &&= pale(i+k,j)
        along &&= pale(i,j+k)
      }
      runs += Number(across) + Number(along)
    }
    if (chips < 40) clear++
    if (chips > 128) dense++
  }
  const patches = width * height / 256
  assert.ok(runs < .18 * bright, 'large unbroken highlights should be uncommon')
  assert.ok(clear > .09 * patches && dense > .12 * patches, 'retain both soil and stone pockets')
  tile.dispose()
})

test('each gravel surface releases its map on tour departure, even with a retained shader', () => {
  const reference = gravelTexture()
  for (const track of [...tracks,road624]) {
    const light = track === road624 ? 'rain' : 'sunset'
    const rain = light === 'rain' ? new Uniform(0) : undefined
    const { material, geometry } = roadSurface(track, new Uniform(0), light, undefined, rain)
    const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
    material.onBeforeCompile(shader, {} as WebGLRenderer)
    assert.equal(shader.uniforms.lampGlow.value, lampStrength[light])
    const map = shader.uniforms.gravelMap?.value
    let disposed = 0
    if (onGravel(track)) {
      assert.ok(map instanceof DataTexture)
      assert.notEqual(map.source, reference.source)
      assert.equal(map.image.data, reference.image.data)
      assert.equal(shader.uniforms.packedStone.value, packedStone[light])
      map.addEventListener('dispose', () => disposed++)
    } else {
      assert.equal(map, undefined)
      assert.equal(shader.uniforms.packedStone, undefined)
    }
    material.map!.dispose()
    material.map!.source = new Source(null)
    assert.equal(disposed, onGravel(track) ? 1 : 0)
    material.dispose()
    geometry.dispose()
  }
  assert.ok(reference.image.data.byteLength > 0)
  reference.dispose()
})
