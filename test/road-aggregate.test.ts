import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { road624 } from '../src/road-624'
import { aggregateDetail } from '../src/road-aggregate'
import { placeStones, shale } from '../src/road-stones'
import { roadSurface } from '../src/road-surface'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const courses = [road624, ...tracks.filter(t => t.id === 'brekka' || t.id === 'airport')]
test.afterEach(() => activateGraphics({quality:'low'}))

test('the High moisture print wraps smoothly and preserves the grit and slopes used by the car', () => {
  function pixels(quality:'medium'|'high') {
    activateGraphics({quality})
    const {geometry,material} = roadSurface(road624,new T.Uniform(0),'day')
    const map = material.map!
    assert.ok(map instanceof T.DataTexture)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    assert.ok(map.generateMipmaps)
    const image = map.image
    geometry.dispose()
    map.dispose()
    material.dispose()
    return image
  }
  const base = pixels('medium'), {data,width,height} = pixels('high')
  assert.equal(data.length,base.data.length)
  let local = 0, seam = 0, broad = 0
  const alpha = (x:number,y:number) => data[4 * ((x % width) + (y % height) * width) + 3]
  for (let y=0; y<height; ++y) for (let x=0; x<width; ++x) {
    const i = 4 * (x + width * y)
    for (let c=0;c<3;++c) assert.equal(data[i+c],base.data[i+c])
    const value = alpha(x,y)
    const dx = Math.abs(value-alpha(x+1,y)), dy = Math.abs(value-alpha(x,y+1))
    if (x===width-1) seam += dx
    if (y===height-1) seam += dy
    local += dx + dy
    broad += Math.abs(value-alpha(x+32,y)) + Math.abs(value-alpha(x,y+32))
  }
  const ratio = (seam / (width+height)) / (local / (2*width*height))
  assert.ok(ratio > .6 && ratio < 1.4, 'tile edges should have the same contrast as adjacent samples')
  assert.ok(broad > 7 * local, 'runoff should vary much more across a rut than across one grain')
})

test('only High rainy gravel borrows the live car horizon, including in slush', () => {
  const sky = {sky:new T.CubeTexture(),ridge:new T.DataTexture(),station:{value:.3}}
  let released = 0
  for (const texture of [sky.sky,sky.ridge]) texture.addEventListener('dispose',()=>released++)
  for (const track of courses) for (const quality of tiers) {
    activateGraphics({quality})
    const wet = new T.Uniform(0)
    const surface = (rain?:T.Uniform<number>,probe?:typeof sky) =>
      roadSurface(track,new T.Uniform(0),rain?'rain':'day',undefined,rain,undefined,probe)
    const tour = surface(wet), dry = surface(undefined,sky), race = surface(wet,sky)
    const mirrors = quality==='high' && track.id!=='airport'
    assert.equal(tour.material.customProgramCacheKey()!==race.material.customProgramCacheKey(),mirrors)
    for (const road of [tour,dry,race]) {
      applySeason(road,'day',true)
      const {material,geometry} = road
      const shader = {...T.ShaderLib.standard, uniforms:{}} as T.WebGLProgramParametersWithUniforms
      material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      const probe = mirrors && road===race ? sky : undefined
      assert.equal(shader.uniforms.roadStation,probe?.station)
      assert.equal(shader.uniforms.paintedSky?.value,probe?.sky)
      assert.equal(shader.uniforms.ridgeAngles?.value,probe?.ridge)
      assert.equal(shader.fragmentShader.includes('#define GRAVEL_RELIEF'),mirrors)
      const strip = quality === 'high' && track.id === 'airport'
      assert.equal(shader.fragmentShader.includes('#define RUNWAY_FINISH'),strip)
      assert.equal(material.customProgramCacheKey().includes('-strip'),strip)
      assert.match(shader.fragmentShader,/snowCover = clamp[^]*float paint = 0.0;/)
      geometry.dispose()
      material.map!.dispose()
      material.dispose()
    }
  }
  assert.equal(released,0)
  sky.sky.dispose()
  sky.ridge.dispose()
})

test('only High gravel shades tyre cuts, sharing the existing texture reads and contact heights', () => {
  assert.doesNotMatch(aggregateDetail,/\b(?:texture\w*|texelFetch\w*)\s*\(/)
  for (const track of courses) {
    const roads = tiers.map(shader => {
      activateGraphics({quality:'low', graphics:{shader}})
      return roadSurface(track,new T.Uniform(0),'rain',undefined,new T.Uniform(0))
    })
    for (const [i,road] of roads.entries()) {
      const shader = {...T.ShaderLib.standard, uniforms:{}} as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0]
      road.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.fragmentShader.includes(aggregateDetail),tiers[i] === 'high' && track.id !== 'airport')
      assert.deepEqual(road.stationHeights,roads[0].stationHeights)
      road.geometry.dispose()
      road.material.map!.dispose()
      road.material.dispose()
    }
  }
})

test('the High gravel samplers gain oblique detail together within the chosen filter budget', () => {
  for (const [settings,expected] of [
    [{quality:'low'},4], [{quality:'medium'},4], [{quality:'high'},8],
    [{quality:'high',graphics:{filter:2}},2],
  ] as const) {
    activateGraphics(settings)
    const {geometry,material} = roadSurface(road624,new T.Uniform(0),'day')
    const shader = {...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(material.map!.anisotropy,expected)
    assert.equal(shader.uniforms.gravelMap.value.anisotropy,expected)
    geometry.dispose()
    material.map!.dispose()
    material.dispose()
  }
})

test('the summer cut softens across pixels and its chips share one contrast limit', () => {
  // Repeating tread lines flicker at road speed even on a sharply resolved
  // surface. Only the inboard, slowly varying shoulder should form a ridge.
  assert.doesNotMatch(aggregateDetail,/\b(?:lug|rib|trackPrint|fract)\b/)
  assert.match(aggregateDetail,/float trough = 1\. - smoothstep\([^;]+\+ [^;]*px,cut\)/)
  assert.match(aggregateDetail,/float tint = [^;]+bedWear \* trough;\s*diffuseColor.rgb \*= max\(\.65,tint\)/)
  assert.match(aggregateDetail,/clamp\(chipTone,-\.35,\.35\)/)
  const crest = aggregateDetail.match(/float crest = abs\(edge \+ ([.\d]+) \+ ([.\d]+) \* shoulderDrift\)/)
  assert.ok(crest)
  const midpoint = Number(crest[1]), sweep = Number(crest[2])
  assert.ok(midpoint - sweep / 2 >= .30 && midpoint + sweep / 2 <= .60)
  assert.match(aggregateDetail,/float clearOfGrid = smoothstep\(\.65,1\.25,abs\(s\)\)/)
  assert.match(aggregateDetail,/float shoulderMask = gravelMask [^;]*clearOfGrid[^;]*paint\)/)
  assert.match(aggregateDetail,/windrow \*= shoulderMask;/)
})

test('the summer gravel bank breaks up before the horizon and shares the existing chip samples', () => {
  const bank = aggregateDetail.match(/#if defined\(UNSEALED\) && !defined\(DESCENT\) && !defined\(DIM_GRAVEL\)([^]*?)#endif/)?.[1]
  assert.ok(bank)
  assert.doesNotMatch(bank,/texture|sampler|dFd[xy]|fwidth/)
  assert.match(bank,/furrow \+= clearOfGrid \* bankWeight/)
  assert.match(bank,/float hem = earth \* bankWeight \* shoulderMask/)
  const fades = [...bank.matchAll(/smoothstep\(([.\d]+),([.\d]+),footprint\)/g)]
  assert.equal(fades.length,2)
  const [earth,chips] = fades
  assert.ok(Number(chips[1]) < Number(earth[1]) && Number(chips[2]) < Number(earth[2]))
  // The lateral fast path must contain the full antialiased windrow.
  const range = bank.match(/edge > -([.\d]+) && edge < ([.\d]+)/)
  assert.ok(range)
  assert.ok(Number(range[1]) >= .60 + .41 + .32)
  assert.ok(Number(range[2]) >= .15 + .09 + .11 + .47)
})

test('fractured stone fans keep their anchors, instance counts and clearance at High model detail', () => {
  const stone = shale(), shape = stone.attributes.position
  const size = new T.Vector3(), vertex = new T.Vector3()
  for (const track of courses) {
    const ground = terrainFor(track)
    const anchors: number[] = []
    activateGraphics({quality:'medium'})
    placeStones(track,{place(p,q,scale,color) {
      anchors.push(p.x,p.y,p.z,scale[1],color)
    }})
    let cursor = 0, slivers = 0
    activateGraphics({quality:'low', graphics:{model:'high'}})
    placeStones(track,{place(p,q,scale,color) {
      for (const n of [p.x,p.y,p.z,scale[1],color]) assert.equal(n,anchors[cursor++])
      size.fromArray(scale)
      if (size.x > 2.2 * size.z) slivers++
      for (let i = 0; i < shape.count; i++) {
        vertex.fromBufferAttribute(shape,i).multiply(size).applyQuaternion(q).add(p)
        assert.ok(ground.distance(vertex.x,vertex.z) > track.width / 2 + .45)
      }
    }})
    assert.equal(cursor,anchors.length)
    assert.equal(slivers > 0,track.id !== 'airport')
  }
  stone.dispose()
})

test('the High sunset grades the exposed pass by slope with or without snow',()=>{
  activateGraphics({quality:'high'})
  for(const winter of [false,true]){
    const road=roadSurface(road624,new T.Uniform(0),'sunset')
    applySeason(road,'sunset',winter)
    const {geometry,material}=road
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.ok(shader.fragmentShader.includes('#define DESCENT'))
    assert.equal(!!shader.defines?.WINTER,winter)
    // The crust factor 'buried' is declared only in winter. Both variants
    // must retain separate light and shadow, with no extra texture tap.
    const grade=shader.fragmentShader.slice(shader.fragmentShader.indexOf('vec3 frostLuma'))
    assert.match(grade,/dot\(nonPerturbedNormal,[^]*#ifdef WINTER[^]*buried;\s*#else\s*float passTintWeight = [^;]*gravelMask;/)
    assert.match(grade,/dot\(reflectedLight.directDiffuse,frostLuma\)[^]*dot\(reflectedLight.indirectDiffuse,frostLuma\)/)
    geometry.dispose()
    material.map!.dispose()
    material.dispose()
  }
})

test('day and rain resolve stone slopes before lighting without repainting ice, bridge or markings', () => {
  activateGraphics({quality:'high'})
  const brekka = tracks.find(t => t.id === 'brekka')!
  const saebol = tracks.find(t => t.id === 'saebol')!
  for (const [track,light] of [[brekka,'day'],[saebol,'rain']] as const) {
    const clock = new T.Uniform(0)
    const road = roadSurface(track,clock,light,undefined,light==='rain' ? clock : undefined)
    const shader = {...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    road.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    const source = shader.fragmentShader
    assert.ok(source.includes(light==='rain' ? '#define RAIN' : '#define DAY_GRAVEL'))
    assert.match(aggregateDetail,/#if !defined\(WINTER\) && \(defined\(DAY_GRAVEL\) \|\| defined\(RAIN\)\)/)
    assert.match(aggregateDetail,/float stoneSpan = 1\. - smoothstep\([^;]*max\(px,[^;]*py\)/)
    assert.match(aggregateDetail,/float reliefMask = [^;]*max\(verge,paint\)[^]*reliefMask \*= [^;]*deck/)
    assert.match(source,/vec2 stoneSlope = [^;]*bedrock\.rg[^;]*shards\.rg[^]*chipNormal \+= [^;]*stoneSlope;[^]*vec3 worldRipple/)
    if (light==='rain') assert.match(source,/shine \*= 1\. - min\([^;]*exposed\);[^]*vec3 worldRipple/)
    road.geometry.dispose()
    road.material.map!.dispose()
    road.material.dispose()
  }
})
