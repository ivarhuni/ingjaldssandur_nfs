import * as T from 'three'
import type { SkyLight } from '../sky'
import type { terrainFor } from '../terrain-height'
import { surfGLSL } from './sea'
import type { WaterMaps } from './river'

type Land = ReturnType<typeof terrainFor>
const fraction = (n: number) => n - Math.floor(n)
const hash = (a: number, b: number) => fraction(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)

/** Where water comes down the mountains: the steepest hollows, far enough from one another. */
export function fallsOf(land: Land, most: number) {
  const cell = 44, west = -2900, east = 2900, north = land.shoreline(0) - 200, south = 5900
  const cols = Math.floor((east - west) / cell), rows = Math.floor((south - north) / cell), h = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) h[i + j * cols] = land.height(west + i * cell, north + j * cell)
  const found: { x: number, z: number, score: number }[] = []
  for (let j = 2; j < rows - 2; j++) for (let i = 2; i < cols - 2; i++) {
    const n = i + j * cols, y = h[n]
    if (y < 110 || y > 520) continue
    const gx = (h[n + 1] - h[n - 1]) / (2 * cell), gz = (h[n + cols] - h[n - cols]) / (2 * cell), steep = Math.hypot(gx, gz)
    if (steep < .62) continue
    // Higher ground on both sides, along the hill.
    const ax = Math.round(-gz / steep * 2), az = Math.round(gx / steep * 2), hollow = h[n + ax + az * cols] + h[n - ax - az * cols] - 2 * y
    if (hollow > 3) found.push({ x: west + i * cell, z: north + j * cell, score: steep * (6 + Math.min(40, hollow)) * (.7 + .6 * hash(i, j)) })
  }
  found.sort((a, b) => b.score - a.score)
  const kept: typeof found = [], { track } = land, road = Array.from({ length: Math.ceil(track.length / 90) }, (_, i) => track.at(i * 90).position.clone())
  for (const f of found) {
    if (kept.length >= most) break
    // Near enough to be seen from the road, and not over it.
    const away = Math.min(...road.map(p => Math.hypot(p.x - f.x, p.z - f.z)))
    if (away > 300 && away < 2100 && kept.every(k => Math.hypot(k.x - f.x, k.z - f.z) > 260)) kept.push(f)
  }
  const down = (x: number, z: number) => {
    const e = 9, gx = (land.height(x + e, z) - land.height(x - e, z)) / (2 * e), gz = (land.height(x, z + e) - land.height(x, z - e)) / (2 * e)
    return { gx, gz, steep: Math.hypot(gx, gz) }
  }
  return kept.map((f, seed) => {
    let { x, z } = f
    for (let k = 0; k < 14; k++) { const g = down(x, z); if (g.steep < .5) break; x += g.gx / g.steep * 8; z += g.gz / g.steep * 8 }
    const path: { x: number, y: number, z: number, nx: number, nz: number, steep: number }[] = []
    let hx = 0, hz = 0
    for (let k = 0; k < 42; k++) {
      const g = down(x, z)
      if (k > 6 && g.steep < .42) break
      const s = Math.max(.05, g.steep)
      hx = .5 * hx - g.gx / s; hz = .5 * hz - g.gz / s
      const l = Math.hypot(hx, hz) || 1
      hx /= l; hz /= l
      // It wanders from ledge to ledge and never runs straight.
      const aside = 4.5 * Math.sin(k * .9 + seed) * Math.sin(k * .37 + 2 * seed) + 3 * (hash(k, seed) - .5), px = x - hz * aside, pz = z + hx * aside
      path.push({ x: px, y: land.height(px, pz), z: pz, nx: hx, nz: hz, steep: g.steep })
      x += hx * 6.5; z += hz * 6.5
    }
    return { path, seed }
  }).filter(f => f.path.length > 5 && f.path[0].y - f.path.at(-1)!.y > 24)
}

// What of the water is in the air or hangs on a wall: threads of falls in the
// hollows of the mountains, the mist below them, and spray where the swell runs
// against rock. All of it is one mesh.
export function flyingWater(land: Land, light: SkyLight, winter: boolean, time: T.IUniform<number>, maps: WaterMaps) {
  const places: number[] = [], normals: number[] = [], ways: number[] = [], kinds: number[] = [], indices: number[] = []
  const put = (x: number, y: number, z: number, n: readonly number[], way: readonly number[], kind: readonly number[]) => { places.push(x, y, z); normals.push(...n); ways.push(...way); kinds.push(...kind) }
  const wet = light === 'rain'
  for (const { path, seed } of fallsOf(land, wet ? 30 : 20)) {
    const wide = (wet ? 2.4 : 1.6) + 2 * hash(seed, 5), base = places.length / 3
    let run = 0
    for (const [i, p] of path.entries()) {
      if (i) run += Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y, p.z - path[i - 1].z)
      const tall = Math.hypot(1, p.steep), out = [p.nx * p.steep / tall, 1 / tall, p.nz * p.steep / tall]
      const w = wide * (.7 + .8 * hash(i, seed)) * (.8 + i / path.length)
      for (const side of [-1, 1]) {
        const x = p.x - p.nz * side * w, z = p.z + p.nx * side * w
        put(x + out[0] * 1.6, Math.max(p.y, land.height(x, z)) + out[1] * 1.6, z + out[2] * 1.6, [out[0] * .6, .8, out[2] * .6], [side, run, w, Math.min(1, i / 1.5, (path.length - 1 - i) / 2)], [0, seed, (path[Math.max(0, i - 1)].steep + 2 * p.steep + path[Math.min(path.length - 1, i + 1)].steep) / 4])
      }
      if (i) { const n = base + 2 * i; indices.push(n - 2, n - 1, n, n, n - 1, n + 1) }
      const foot = i === path.length - 1 || (i > 3 && path[i - 1].steep > 1.05 && p.steep < .7)
      if (foot && !winter) for (let k = 0; k < 2; k++) {
        const n = places.length / 3, size = (wet ? 11 : 8) * (.8 + .6 * hash(i + k, seed))
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(p.x + p.nx * 4, p.y + size * .45, p.z + p.nz * 4, [0, 1, 0], [u, v, size, .5 * k], [1, seed + k * .37, 0])
        indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
      }
    }
  }
  if (land.shoreline(0) > -1000) for (let x = -1380; x < 1380; x += 9) {
    const z = land.shoreline(x)
    if (land.sand(x, z + 14) > .12 || hash(x, 3) > .62) continue
    const n = places.length / 3, d = 1 + 5 * hash(x, 7), size = 1.3 + 2.4 * hash(x, 11) ** 2
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x, .2, z - d, [0, 1, 0], [u, v, size, d], [2, hash(x, 13), 0])
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  if (!places.length) return
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(places, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('way', new T.Float32BufferAttribute(ways, 4))
  geometry.setAttribute('kind', new T.Float32BufferAttribute(kinds, 3))
  geometry.setIndex(indices)
  // Mixed like glass, yet not marked as such: shadows.ts then gives it the sun and the shade of the valley.
  const material = new T.MeshLambertMaterial({ blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
  material.name = 'Falls, mist and spray'
  material.userData.castShadow = false
  material.customProgramCacheKey = () => 'flying-water-' + winter
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { laceTile: { value: maps.lace }, seconds: time })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', () => /* glsl */ `#include <common>
        attribute vec4 way;
        attribute vec3 kind;
        varying vec4 vWay;
        varying vec3 vKind;
        varying float vMuch;
        uniform float seconds;
        ${surfGLSL}`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        vWay = way; vKind = kind; vMuch = 1.;
        if (kind.x > .5) {
          vec3 across = normalize(vec3(cameraPosition.z - position.z, 0., position.x - cameraPosition.x));
          float size = way.z;
          if (kind.x < 1.5) {
            // Mist breathes out of the pool and goes with the wind.
            float life = fract(seconds * .11 + kind.y + way.w);
            transformed += vec3(-7.,3.,-3.) * life;
            size *= .55 + .75 * life;
            vMuch = .34 * smoothstep(0.,.18,life) * smoothstep(1.,.45,life);
          } else {
            // A burst for each wave: thrown up at once, falling as rags.
            float since = fract(swellPhase(position.x, way.w, seconds) * .15915494 + .06 * kind.y) * 8.6, force = swellGroup(position.x, seconds) * (.6 + .8 * kind.y);
            transformed.y += max(-1., 6.2 * force * since - 4.6 * since * since);
            transformed.z += 1.1 * since;
            size *= (.45 + .75 * since) * force;
            vMuch = .8 * smoothstep(1.75,.25,since) * smoothstep(0.,.05,since) * smoothstep(.45,.8,force);
          }
          transformed += across * way.x * size + vec3(0.,way.y * size,0.);
        }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vWay;\nvarying vec3 vKind;\nvarying float vMuch;\nuniform sampler2D laceTile;\nuniform float seconds;')
      .replace('#include <map_fragment>', /* glsl */ `
        float cover;
        if (vKind.x < .5) {
          ${winter ? 'float flows = 0.;' : 'float flows = seconds * (4. + 5. * clamp(vKind.z,0.,1.4));'}
          vec2 q = vec2(vWay.x * vWay.z, vWay.y - flows), q2 = vec2(vWay.x * vWay.z * .8 + 3.1, vWay.y - flows * .72);
          vec2 span = vec2(3.2,17.), still = vec2(vWay.x * .23 + vKind.y * .37, vWay.y / 61.);
          float pixel = length(vec2(dFdx(vWay.x),dFdy(vWay.x))) * vWay.z;
          float threads = .6 * texture2D(laceTile, q / span + vKind.y * .31).r + .4 * texture2D(laceTile, q2 / span / .37).r;
          float parts = texture2D(laceTile, still).a;
          float edge = 1. - smoothstep(.25,1.,abs(vWay.x) + .9 * (parts - .5));
          float body = smoothstep(.62 - .30 * edge, .80 - .22 * edge, threads);
          cover = mix(body, .62, smoothstep(.15,1.2,pixel)) * edge * smoothstep(0.,1.,vWay.w) * smoothstep(.58,.92,vKind.z) * .92;   // lost among the stones where the hill lies back
          diffuseColor.rgb = ${winter ? 'mix(vec3(.50,.64,.70), vec3(.80,.86,.90), threads)' : 'vec3(.84,.88,.90)'};
        } else {
          float r = length(vWay.xy), torn = texture2D(laceTile, vWay.xy * (vKind.x > 1.5 ? .21 : .10) + vKind.y * 3.7 + vec2(.02,-.05) * seconds).a;
          float grain = texture2D(laceTile, vWay.xy * .43 + vKind.y).r;
          cover = smoothstep(1.,.15,r + 1.1 * (torn - .5)) * vMuch * (vKind.x > 1.5 ? smoothstep(.25,.85,grain + .35 * (1. - r)) : 1.);
          diffuseColor.rgb = vec3(.86,.89,.91);
        }
        diffuseColor.a = cover;
        if (cover < .004) discard;`)
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Fossar, úði og brim'
  mesh.frustumCulled = false
  mesh.renderOrder = 10_001   // after the sky, which is drawn last of the solid things
  return mesh
}

/** Skerries: rocks in the water where the shore is not sand. */
export function skerries(land: Land) {
  const rocks = []
  if (land.shoreline(0) < -1000) return []
  for (let k = 0, x = -1390; x < 1390; k++, x += 4 + 9 * hash(k, 1)) {
    const z = land.shoreline(x)
    if (land.sand(x, z + 14) > .12) continue
    const out = -4 + 26 * hash(k, 2) ** 1.7, radius = .5 + 2.9 * hash(k, 3) ** 2.2
    rocks.push({ stream: 0, across: out, along: x + 2000, radius, rise: radius * (.35 + .5 * hash(k, 4)), x, y: Math.max(0, land.height(x, z - out) + .1), z: z - out, turn: 6.28 * hash(k, 5) })
  }
  return rocks
}
