import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstripFrame } from '../src/airstrip'
import { escarpment } from '../src/alpine-relief'
import { activateGraphics, type Tier } from '../src/graphics'
import { bedColumn, bedLedge, bedStretch, rockShading, rockTexture } from '../src/rock-relief'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { terrainNoise } from '../src/surface-noise'

test('basalt facets are balanced across light directions and the coarse mip stays neutral', () => {
  const tile = rockTexture()
  const {width,height,data} = tile.image
  assert.equal(data.byteLength,1024*1024)
  assert.equal(tile.minFilter,T.LinearMipmapLinearFilter)
  assert.ok(tile.generateMipmaps)
  assert.equal(tile.wrapS,T.RepeatWrapping)
  assert.equal(tile.wrapT,T.RepeatWrapping)
  const count = width*height
  const sum = [0,0,0,0]
  let west = 0, east = 0, gap = 0, crest = 0
  for (let i=0; i<data.length; i+=4) {
    for (let c=0; c<4; c++) sum[c] += data[i+c]
    if (data[i]<64) west++
    if (data[i]>191) east++
    if (data[i+3]<64) gap++
    if (data[i+3]>191) crest++
  }
  const neutral = [.5,.5,.583,.5]
  sum.forEach((v,i) => assert.ok(Math.abs(v/(255*count) - neutral[i]) < .004))
  assert.ok(Math.min(west,east,gap,crest) > count*.03)
  tile.dispose()
})

test('only High loads rock relief and each scene can release its own map', t => {
  t.after(() => activateGraphics({quality:'low'}))
  function ground(shader: Tier) {
    activateGraphics({quality:'low',graphics:{shader}})
    const terrain = terrainMaterial(surfaceTexture(),skyDirection(road624,'sunset'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'sunset')
    t.after(() => {
      for (const {value} of Object.values(terrain.uniforms)) if (value instanceof T.Texture) value.dispose()
      terrain.dispose()
    })
    return terrain
  }
  const low = ground('low'), medium = ground('medium'), high = ground('high')
  assert.equal(low.uniforms.brokenRock,undefined)
  assert.equal(medium.uniforms.brokenRock,undefined)
  assert.equal(low.fragmentShader,medium.fragmentShader)
  assert.doesNotMatch(low.fragmentShader,/brokenRock/)
  assert.equal(high.vertexShader,low.vertexShader)
  assert.match(high.fragmentShader,/textureGrad\(brokenRock/)
  const first = high.uniforms.brokenRock.value
  const next = ground('high').uniforms.brokenRock.value
  assert.ok(first instanceof T.DataTexture && next instanceof T.DataTexture)
  assert.notEqual(first.source,next.source)
  assert.equal(first.image.data,next.image.data)
  first.source = new T.Source(null)
  assert.ok(next.image.data.byteLength)
})

test('summer cliff projections turn the erosion gradient and keep a top view on gentler rock', () => {
  const guard = '#if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)'
  const dry = (shader:string) => shader.split(guard).slice(1).map(block => block.split('#')[0]).join('\n')
  const ridge = dry(escarpment), wall = dry(rockShading)
  // U runs up the rock. Its signed slope must move to the vertical channel.
  assert.match(ridge,/ribs = vec2\(level[^;]*base\.y/)
  assert.match(ridge,/eroded\.rg = eroded\.gr/)
  assert.equal(escarpment.match(/textureGrad\(erosion,/g)?.length,1)
  assert.ok(Number(ridge.match(/ribFilter = ([\d.]+)/)?.[1]) >= 1)
  const size = wall.match(/bedSize = vec3\(([\d.]+),([\d.]+),([\d.]+)\)/)
  assert.ok(size)
  const [,east,rise,south] = size.map(Number)
  assert.ok(rise > 0 && Math.min(east,south) > 2 * rise)
  // Even a top-only projection must remain safe to normalise at maximum steepness.
  const attenuation = Number(wall.match(/axis\.y \*= 1\. - ([\d.]+) \* steepWall/)?.[1])
  assert.ok(attenuation > 0 && attenuation < 1)
})

test('the dry cliff breaks the column before sampling and shares one rock print across talus and walls', () => {
  const [survey,wall] = escarpment.split('if (walls > 0.)')
  assert.match(survey,/scar\.x \+=[^;]*deflection[^;]*land\.a[^;]*;[\s\S]*dFdx\(scar\)/)
  assert.match(survey,/horizon \+= scarpMask \* terrace;[\s\S]*dFdx\(section\)/)
  assert.match(wall,/bedRun = [^;]*land\.a[^;]*broad[^;]*mottle/)
  assert.match(wall,/breach = [^;]*cleft\.b[^;]*eroded\.b[^;]*joint\.r/)
  assert.match(wall,/layerRock\.rgb \*= [^;]*bedRun[^;]*breach[\s\S]*bedProfile = layerRock\.rgb/)
  assert.equal(wall.match(/textureGrad\(basaltBeds,/g)?.length,1)
  assert.match(rockShading,/beds \+= [^;]*driftField[\s\S]*dFdx\(beds\)/)
  assert.match(rockShading,/screeCover = fanToe \* shardFoot/)
  assert.equal(rockShading.match(/rockLight\(/g)?.length,3)
})

test('the terrain ledges follow the irregular bed column, not a repeating ladder', () => {
  // Signal along the vertical axis of one face, sampled every half metre
  // over one pass through the column, with the old sine ladder for contrast.
  const step = .5, span = Math.floor(1024 / bedStretch / step)
  const beds = Array.from({length: span}, (_, i) => bedLedge(bedStretch * i * step))
  const ladder = Array.from({length: span}, (_, i) => {
    const layer = i * step
    const phase = .122 * layer + .92 * Math.sin(.048 * layer)
    return Math.sin(phase) + .39 * Math.sin(.345 * layer + .73 * Math.cos(.141 * layer))
  })
  // Highest local maximum of the normalised autocorrelation beyond lag zero.
  function echo(signal: number[]) {
    const mean = signal.reduce((a, b) => a + b) / signal.length
    const centred = signal.map(v => v - mean)
    const power = centred.reduce((a, v) => a + v * v, 0)
    const lags = Math.floor(400 / step)
    const r = Array.from({length: lags}, (_, k) => {
      let sum = 0
      for (let i = 0; i + k < centred.length; ++i) sum += centred[i] * centred[i + k]
      return sum / power
    })
    let peak = -1
    for (let k = 1; k < lags - 1; ++k) if (r[k] > r[k - 1] && r[k] >= r[k + 1]) peak = Math.max(peak, r[k])
    return peak
  }
  assert.ok(echo(ladder) > .5, 'the old ladder repeats: ' + echo(ladder))
  assert.ok(echo(beds) < .5, 'the bed column must not: ' + echo(beds))
  // Dark faces and weathered contacts both occur, like the ladder's two halves.
  const faces = beds.filter(v => v > .3).length / beds.length
  assert.ok(faces > .25 && faces < .6, 'face share ' + faces)
})

test('bed spacing in the column varies widely and never repeats more than twice in a row', () => {
  const data = bedColumn(), starts: number[] = []
  for (let i = 0; i < 1024; i++) if (data[4*i] && (!i || !data[4*i-4])) starts.push(i)
  const gaps = starts.slice(1).map((start, i) => start - starts[i])
  const mean = gaps.reduce((a, b) => a + b) / gaps.length
  const spread = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length) / mean
  assert.ok(spread > .5, 'spacing spread ' + spread)
  // A spacing within 15% of the one before repeats it.
  let run = 0
  for (let i = 1; i < gaps.length; i++) {
    run = Math.abs(gaps[i] - gaps[i-1]) <= .15 * gaps[i-1] ? run + 1 : 0
    assert.ok(run <= 2, 'spacing ' + gaps[i] + ' repeats ' + run + ' times at ' + starts[i])
  }
  // The cliff's bed lines stay crisp: no per-texel white noise (the .b
  // channel of the noise tile) may offset the column along strike.
  const horizon = escarpment.match(/float horizon = ([^;]*);/)?.[1]
  assert.ok(horizon, 'horizon expression')
  assert.doesNotMatch(horizon, /\.b\b/)
  assert.doesNotMatch(horizon, /\(level - 300\.\)/)
})

test('High terrain reads its ledges from the bed column with no new sampler', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const samplers = (shader: Tier) => {
    activateGraphics({quality:'low',graphics:{shader}})
    const terrain = terrainMaterial(surfaceTexture(),skyDirection(road624,'day'),new T.Vector2(),
      new T.Uniform(0),airstripFrame(road624),'day')
    const source = terrain.fragmentShader, names = Object.keys(terrain.uniforms).sort()
    terrain.dispose()
    return {names, source}
  }
  const high = samplers('high'), medium = samplers('medium')
  assert.match(high.source, /float ledge = bedLedge\(bed\)/)
  assert.doesNotMatch(high.source, /float ledge = sin\(phase\)/)
  assert.match(medium.source, /float ledge = sin\(phase\)/)
  // The column was already bound on High for the escarpment.
  assert.match(high.source, /uniform sampler2D basaltBeds/)
  assert.ok(high.names.includes('basaltBeds') && !medium.names.includes('basaltBeds'))
})

test('High terrain beds stay near level along a face: the lateral terms of bedRow are smooth and small', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'low',graphics:{shader:'high'}})
  const terrain = terrainMaterial(surfaceTexture(),skyDirection(road624,'day'),new T.Vector2(),
    new T.Uniform(0),airstripFrame(road624),'day')
  const source = terrain.fragmentShader
  terrain.dispose()
  const line = (name: string) => {
    const found = source.match(new RegExp('float ' + name + ' = ([^;]*);'))?.[1]
    assert.ok(found, name + ' expression')
    return found
  }
  const bedRow = line('bedRow'), layer = line('layer'), level = line('level')
  // Channel b of the noise tile is raw per-texel white noise (surface-noise.ts).
  for (const expr of [bedRow, layer, level]) assert.doesNotMatch(expr, /\b(broad|mottle|scarp|gully|turf|grit|rubble)\.b\b/)
  type Sample = {r: number, g: number, b: number, a: number}
  const evaluate = (expr: string, names: string[]) => new Function(...names, 'return ' + expr) as (...v: unknown[]) => number
  const levelOf = evaluate(level, ['altitude','p','broad','mottle'])
  const layerOf = evaluate(layer, ['level','scarp','joint','gully'])
  const rowOf = evaluate(bedRow, ['bedStretch','layer','broad','mottle','columnHeight'])
  // Bilinear, repeating, mip 0 (the sharpest the GPU can read the tile).
  const noise = terrainNoise()
  const tex = (u: number, v: number): Sample => {
    const x = ((u % 1) + 1) % 1 * 256 - .5, y = ((v % 1) + 1) % 1 * 256 - .5
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
    const at = (a: number, b: number, c: number) => noise[4 * ((a & 255) + (b & 255) * 256) + c] / 255
    const ch = (c: number) => (1 - fy) * ((1 - fx) * at(i, j, c) + fx * at(i + 1, j, c)) + fy * ((1 - fx) * at(i, j + 1, c) + fx * at(i + 1, j + 1, c))
    return {r: ch(0), g: ch(1), b: ch(2), a: ch(3)}
  }
  const flat: Sample = {r: .5, g: .5, b: .5, a: .5}
  // The noise-driven part of the row at one point, in metres of height.
  function offset(x: number, z: number, altitude: number) {
    const drift = tex(x / 1820, z / 1820)
    const bx = x + (drift.r - .5) * 112, bz = z + (drift.g - .5) * 112
    const broad = tex((.947 * bx - .322 * bz) / 726, (.322 * bx + .947 * bz) / 726)
    const mottle = tex((.77 * x + .638 * z) / 118 + broad.r * .41, (-.638 * x + .77 * z) / 118 + broad.g * .41)
    const row = (b: Sample, m: Sample) =>
      rowOf(bedStretch, layerOf(levelOf(altitude, {x, z}, b, m), flat, flat, flat), b, m, 1024)
    return (row(broad, mottle) - row(flat, flat)) * 1024 / bedStretch
  }
  // Faces striking along x and along z, rising at 45 degrees.
  function meanShift(lateral: number) {
    let sum = 0, n = 0
    for (let i = 0; i < 3000; i++) {
      const along = (i * 37.31) % 1500, altitude = 100 + (i * 7.77) % 200
      sum += Math.abs(offset(400 + along, -900 + altitude, altitude) - offset(400 + along + lateral, -900 + altitude, altitude))
      sum += Math.abs(offset(-700 + altitude, 300 + along, altitude) - offset(-700 + altitude, 300 + along + lateral, altitude))
      n += 2
    }
    return sum / n
  }
  const near = meanShift(20), far = meanShift(100)
  assert.ok(near <= 3, 'mean bed shift over 20 m: ' + near.toFixed(2) + ' m')
  assert.ok(far <= 6, 'mean bed shift over 100 m: ' + far.toFixed(2) + ' m')
})
