import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { distanceLight, escarpment, mountainRelief } from '../src/alpine-relief'
import { elevation } from '../src/elevation'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'

test('High resolves measured valley normals, lips and ravines in a shared metre frame', t => {
  const print = mountainRelief()
  t.after(() => print.dispose())
  const {width,height,data} = print.image
  assert.ok(data.byteLength < 4 * 1024 * 1024)
  assert.equal(print.minFilter,T.LinearFilter)
  assert.equal(print.wrapS,T.ClampToEdgeWrapping)
  assert.equal(print.wrapT,T.ClampToEdgeWrapping)
  const terrain = (x:number,z:number) => elevation(66.04-z/111500,-23.69+x/45400)
  const limit = (value:number) => Math.max(-1,Math.min(1,value))
  let crest = 0, ravine = 0
  for (let i = 27; i < width; i += 39) {
    for (let j = 31; j < height; j += 35) {
      const offset = (j * width + i) * 4
      const x = (i+.5-width/2)*14, z = (j+.5-height/2)*14
      const rise = (radius:number) => terrain(x,z) - (terrain(x-radius,z) + terrain(x+radius,z)
          + terrain(x,z-radius) + terrain(x,z+radius)) / 4
      const expected = [(terrain(x-14,z)-terrain(x+14,z))/42,
        (terrain(x,z-14)-terrain(x,z+14))/42, rise(28)/4, rise(154)/28]
      for (const [channel,value] of expected.entries()) {
        const measured = data[offset+channel] / 127.5 - 1
        assert.ok(Math.abs(measured-limit(value)) < .0041,'channel '+channel+' at '+[x,z])
      }
      if (expected[3] > .4) crest++
      if (expected[3] < -.4) ravine++
    }
  }
  assert.ok(crest > 30 && ravine > 30)
})

test('High adds one cached survey sampler per scene, leaving both lighter shaders untouched', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const ground = (shader: 'low'|'medium'|'high') => {
    activateGraphics({quality:'low',graphics:{shader}})
    const material = terrainMaterial(surfaceTexture(),skyDirection(road624,'day'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'day')
    t.after(() => {
      for (const {value} of Object.values(material.uniforms)) if (value instanceof T.Texture) value.dispose()
      material.dispose()
    })
    return material
  }
  const low=ground('low'),medium=ground('medium'),high=ground('high'),next=ground('high')
  for (const m of [low,medium]) {
    assert.equal(m.uniforms.mountainRelief,undefined)
    assert.doesNotMatch(m.fragmentShader,/landforms|mountainRelief|surveyNormal|cloudShadow|resolvedBeds|ledgeFace|mossCover|reliefLight/)
    assert.equal(m.vertexShader,high.vertexShader)
  }
  assert.equal(low.fragmentShader,medium.fragmentShader)
  assert.equal(high.fragmentShader.match(/texture2D\(mountainRelief,/g)?.length,1)
  // Compute the projected span before divergence, then use the same
  // sheltered and exposed areas for the rock and the winter blanket.
  assert.match(high.fragmentShader,/float bedSpan = [^;]*sectionX[^;]*sectionY[\s\S]*if \(walls > 0\.\)/)
  assert.match(high.fragmentShader,/buttress \* intact \* resolvedBeds/)
  assert.match(high.fragmentShader,/exposedLedge = max\(exposedLedge,[^;]*ledgeFace[\s\S]*blanket \*= 1\. - .87 \* exposedLedge/)
  assert.match(high.fragmentShader,/landforms\(base\)/)
  assert.match(high.fragmentShader,/p\.xz \+= origin;[\s\S]*vec2 base = p\.xz;/)
  assert.doesNotMatch(medium.fragmentShader,/sampleAir|fogMass/)
  assert.match(high.fragmentShader,/defined\(CLOUD_LIGHT\) && defined\(VALLEY_LIGHT\).*defined\(DAY\).*defined\(SUNSET\)/)
  assert.match(high.fragmentShader,/windward = vec2\(6.4,2.7\) \* cloudTime/)
  assert.match(high.fragmentShader,/valleyTransmission\(sampleAir,/)
  assert.match(high.fragmentShader,/return valleyTransmission\(position,9\.\);/)
  const first=high.uniforms.mountainRelief.value,second=next.uniforms.mountainRelief.value
  assert.ok(first instanceof T.DataTexture && second instanceof T.DataTexture)
  assert.notEqual(first.source,second.source)
  assert.equal(first.image.data,second.image.data)
  first.source = new T.Source(null)
  assert.ok(second.image.data.byteLength)
})

test('varying the thickness of the basalt flows keeps the column in order', () => {
  const profile = escarpment.match(/float section = ([^;]+)/)?.[1]
  assert.ok(profile)
  const zones = [...profile.matchAll(/([+-]) ([\d.]+) \* smoothstep\(([\d.]+),([\d.]+),horizon\)/g)]
  assert.ok(zones.length >= 2)
  let end = 0, stretch = false, compress = false
  for (const [,sign,amount,lo,hi] of zones) {
    // The greatest change in a cubic smoothstep is 1.5 over its span.
    // These zones must not overlap, even at the steepest transition.
    assert.ok(+lo >= end && +hi > +lo)
    const slope = 1 + 1.5 * Number(sign + amount) / (+hi - +lo)
    assert.ok(slope > .45 && slope < 1.5)
    stretch ||= slope < .8
    compress ||= slope > 1.2
    end = +hi
  }
  assert.ok(stretch && compress)
})

test('summer moss stays on daytime slopes and leaves the roadside and pasture clear', () => {
  const summer = [...escarpment.matchAll(/#if defined\(DAY\) && !defined\(WINTER\)([^#]+)/g)]
    .map(match => match[1]).find(block => block.includes('float mossCover'))
  assert.ok(summer)
  assert.match(summer,/reliefWeight \* \(1\. - pasture\)[^;]*smoothstep\(168\.,486\.,range\)/)
  assert.match(summer,/max\(max\(bluff,strata\),exposedLedge\)/)
  assert.doesNotMatch(summer,/texture|discard/)
})

test('distant summer rock keeps sky fill when its narrow shelves no longer resolve', () => {
  // Track enclosing branches so a nested conditional cannot end the wall early.
  const guards: string[] = []
  const wall = escarpment.split('\n').filter(line => {
    const branch = line.trim()
    if (branch.startsWith('#if')) guards.push(branch)
    else if (branch.startsWith('#endif')) guards.pop()
    else if (branch.startsWith('#el')) guards[guards.length - 1] = branch
    return guards.includes('#if defined(DAY) && !defined(WINTER)') && guards.includes('#ifndef DESCENT')
  }).join('\n')
  assert.match(wall,/upperWall = walls \* smoothstep\([\d.]+,[\d.]+,range\) \* smoothstep\([^;]*altitude\)[^;]*faceNormal\.y/)
  // Keep the lower slopes behind the kite quiet. The surveyed crest should
  // read across Álfadalur, then return to the usual fill on distant ridges.
  const mask = wall.match(/nearFace = smoothstep\(([\d.]+),([\d.]+),altitude\) \* \(1\. - smoothstep\(([\d.]+),([\d.]+),range\)\)/)
  assert.ok(mask)
  const [,base,crest,near,far] = mask.map(Number)
  assert.ok(265 <= base && base < crest && crest <= 350)
  assert.ok(1656 <= near && near < far && far <= 2710)
  // At full strength a short break still catches light, but the surveyed
  // fold dominates and a moderate hollow keeps some reflected light.
  const relief = wall.match(/reliefLight\s*=\s*smoothstep\(([^;]+)\);/)?.[1]
  assert.ok(relief)
  const [low,high,signal] = relief.split(',')
  assert.match(signal,/^\s*land\.a\b/)
  const shoulder = Number(signal.match(/\+\s*([\d.]+)\s*\*\s*shoulder\b/)?.[1])
  const cut = Number(signal.match(/\+\s*([\d.]+)\s*\*\s*cutLight\b/)?.[1])
  const fill = (fold:number,breakLight:number) => T.MathUtils.smoothstep(fold + cut * breakLight,+low,+high)
  assert.ok(shoulder > 0 && cut > 0 && shoulder + cut < .5)
  assert.ok(fill(-.38,0) > 0 && fill(.3,-.2) > fill(-.3,.2) + .6)
  assert.ok(fill(0,.2) > fill(0,0))
  assert.match(wall,/skyExposure = mix\(skyExposure,reliefLight,nearFace\)/)
  const gain = Number(wall.match(/mix\(dampRock,skyFill,\(\.34 \+ ([\d.]+) \* nearFace\) \* upperWall\)/)?.[1])
  assert.ok(gain > 0 && .34 + gain < .5)
  assert.match(wall,/resolvedBeds \* jointShade/)
  assert.match(wall,/resolvedBeds \* bedProfile\.g/)
  assert.doesNotMatch(wall,/texture|discard|dFdx|dFdy|fwidth/)
})

test('cross-cutting fractures use one mip-filtered rock sample only on the walls', () => {
  const [surface,walls] = escarpment.split('if (walls > 0.)')
  assert.match(surface,/dFdx\(veinUV\)[^;]*dFdy\(veinUV\)/)
  assert.doesNotMatch(surface,/brokenRock/)
  assert.equal(walls.match(/textureGrad\(brokenRock,/g)?.length,1)
  // Preserve an isotropic filter margin while crossing a slope at speed.
  const mip = walls.match(/textureGrad\(brokenRock,[^;]*,([\d.]+)\*veinX,([\d.]+)\*veinY\)/)
  assert.ok(mip && +mip[1] >= 1 && +mip[1] === +mip[2])
  assert.match(walls,/exposedFace = walls \* reliefWeight \* \(1\. - pasture\)/)
  assert.match(walls,/fissure \* exposedFace/)
})

test('summer outcrops share the filtered column and leave the flat valley floor clear', () => {
  const wall = escarpment.split('if (walls > 0.)')[1]
  assert.deepEqual([...wall.matchAll(/texture\w*\((\w+),/g)].map(m => m[1]),
    ['noiseMap','erosion','brokenRock','basaltBeds'])
  const summer = [...wall.matchAll(/#if \(defined\(DAY\) \|\| defined\(SUNSET\)\) && !defined\(WINTER\)([^#]+)/g)]
    .map(m => m[1]).join('\n')
  assert.match(summer,/exposedBed = resolvedBeds \* [^;]*layerRock\.r[^;]*layerRock\.b/)
  assert.match(summer,/toe = [^;]*apronSlope[^;]*smoothstep\(0\.,[^,]+,walls\)/)
  assert.match(summer,/toe \* max\(exposedBed,splitStone\)/)
  const sunset = distanceLight.split('#elif defined(SUNSET)')[1].split('#elif defined(RAIN)')[0]
  assert.match(sunset,/#ifndef WINTER[^#]*nearWall = reliefWeight \* \(1\. - smoothstep\([^;]*range\)\)/)
  assert.doesNotMatch(sunset,/texture|discard/)
})

test('summer scarps reuse the filtered column above the pasture and leave snow and aurora alone', () => {
  const [survey,wall] = escarpment.split('if (walls > 0.)')
  const seasons = /#if !defined\(WINTER\) && !defined\(AURORA\)/
  const slope = survey.split(seasons)[1]?.split('#endif')[0]
  assert.match(slope,/scarpMask = reliefWeight \* \(1\. - pasture\)[^;]*altitude[^;]*faceNormal\.y/)
  assert.match(survey,/horizon \+= scarpMask [^;]*land\.a[^;]*gill[^;]*shoulder[\s\S]*dFdx\(section\)/)
  assert.equal(wall.match(/textureGrad\(basaltBeds,/g)?.length,1)
  assert.match(wall,/bedProfile = layerRock\.rgb;[\s\S]*layerRock\.rgb \*=/)
  const ledge = wall.split(seasons)[1]
  assert.match(ledge,/ledges = scarpMask [^;]*resolvedBeds;/)
  assert.match(ledge,/keyOnLip \*= mountainLight;/)
  assert.match(ledge,/lipTone \* ledges \* bedProfile\.g;/)
  assert.doesNotMatch(ledge,/texture|discard|dFd[xy]/)
})
