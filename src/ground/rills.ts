import * as THREE from 'three'
import courses from '../data/rills.json'
import type { SkyLight } from '../sky'
import type { terrainFor } from '../terrain-height'
import { hayAt } from '../hayfields'
import type { Steps } from '../steps'
import { slowNoise } from './noise'

// The streams that run down the hills and leap over the ledges of lava. Where they run was worked out from the shape
// of the land (art/ground/rills.py): each line is a width and then points from the head down, metres from the valley's own origin.
const stride = 5

/** One mesh for every stream in sight of a course, or nothing when none is near. */
export function* rillSteps(land: ReturnType<typeof terrainFor>, light: SkyLight, winter: boolean): Steps<THREE.Mesh | undefined> {
  const east = (-23.69 - land.track.lon) * 45400, south = (land.track.lat - 66.04) * 111500
  const position: number[] = [], normal: number[] = [], across: number[] = [], flow: number[] = [], index: number[] = []
  for (const line of courses as number[][]) {
    yield
    const wide = .5 + line[0] / 62, points: THREE.Vector2[] = []
    for (let i = 1; i < line.length; i += 2) points.push(new THREE.Vector2(line[i] + east, line[i + 1] + south))
    const curve = new THREE.SplineCurve(points), length = curve.getLength(), n = Math.ceil(length / stride)
    if (points.every(p => Math.abs(p.x) > 3300 || Math.abs(p.y) > 3300)) continue
    const at = curve.getSpacedPoints(n), high = at.map(p => land.height(p.x, p.y))
    let last = -1
    for (let i = 0; i <= n; i++) {
      const { x, y: z } = at[i], a = at[Math.max(0, i - 1)], b = at[Math.min(n, i + 1)]
      // Roads, mown ground and the river carry on without it.
      if (Math.abs(x) > 3400 || Math.abs(z) > 3400 || land.nearbyRiver(x, z) < 5 || hayAt(x - east, z - south) > -4) { last = -1; continue }
      const dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1
      const steep = Math.max(0, high[Math.max(0, i - 1)] - high[Math.min(n, i + 1)]) / l, from = Math.max(0, i - 4), to = Math.min(n, i + 4)
      // On the gentle foot of the hill the water goes under the moss. A line drawn on there is a scratch across a meadow.
      const grade = (high[from] - high[to]) / Math.max(stride, (to - from) * stride), falls = Math.max(0, Math.min(1, (grade - .30) / .22))
      const half = wide * (.42 + .58 * Math.min(1, i / n * 1.6)) * (1 + .22 * Math.sin(i * 1.7 + line[0])) * 1.15
      // It comes out of the scree at the head and is lost in the bog at the foot.
      // Close by, it would want a bed of its own, and nobody has dug one.
      const there = Math.max(0, Math.min(1, i / 5, (n - i) / 9, (land.distance(x, z) - 48) / 45)) * falls * falls * (3 - 2 * falls), first = position.length / 3
      for (const side of [-1, 1]) {
        const ox = -dz / l * side, oz = dx / l * side
        position.push(x + ox * half, Math.max(land.height(x + ox * half, z + oz * half), high[i] - .3) + .10 + .12 * Math.min(2, steep), z + oz * half)
        normal.push(dx / l * steep, 1, dz / l * steep)
        across.push(ox, oz, side, half)
        flow.push(i * stride, steep, there)
      }
      if (last >= 0) index.push(last, last + 1, first, first, last + 1, first + 1)
      last = first
    }
  }
  if (!index.length) return
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('across', new THREE.Float32BufferAttribute(across, 4))
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3))
  geometry.setIndex(index)
  const material = new THREE.MeshStandardMaterial({ name: 'Hill streams', transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })
  material.customProgramCacheKey = () => 'hill-streams-4' + light + (winter ? '-ice' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { slowNoise: { value: slowNoise() }, time: land.time })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 across; attribute vec3 flow;
        varying vec4 vFlow; varying float vThin;`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        {
          // From far away a stream is thinner than a pixel. It is drawn a pixel wide and lets the hill through instead.
          float away = length((modelViewMatrix * vec4(position,1.)).xyz), least = away * ${(.00062).toFixed(5)};
          float shown = max(across.w, least);
          transformed.xz += across.xy * (shown - across.w);
          vThin = across.w / shown;
          vFlow = vec4(flow, across.z);
          // On level ground it goes from sight before anybody stands beside it: only the falls lie as if in a bed.
          vFlow.z *= max(smoothstep(30.,80.,away), smoothstep(.16,.4,flow.y));
        }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${winter ? '#define ICE' : ''}
        ${light === 'rain' ? '#define SPATE' : ''}
        uniform highp sampler2D slowNoise; uniform float time;
        varying vec4 vFlow; varying float vThin;`)
      .replace('#include <map_fragment>', /* glsl */`
        // Outside the edge of a sliver the values run past their ends.
        float steep = clamp(vFlow.y,0.,4.), thin = clamp(vThin,0.,1.), side = min(1.,abs(vFlow.w));
        // It foams where it leaps from a ledge and slips by darkly in between.
        float reach = texture(slowNoise, vec2(.37, vFlow.x / 210.)).b;
        float fall = smoothstep(.42,1.05,steep + 1.1 * (reach - .46));
        #ifdef ICE
          float run = 0.;
        #else
          float run = time * mix(.9,3.4,smoothstep(.2,.9,steep));
        #endif
        vec4 strand = texture(slowNoise, vec2(vFlow.w * .28, (vFlow.x - run) / 17.));
        vec4 curl = texture(slowNoise, vec2(vFlow.w * .58 + .4, (vFlow.x - 1.6 * run) / 6.3));
        float froth = clamp(fall * (.35 + 1.3 * strand.r) + .55 * smoothstep(.52,.74,curl.g) * (.15 + fall), 0., 1.);
        #ifdef SPATE
          froth = min(1., froth * 1.35 + .1);
        #endif
        float near = smoothstep(.35,.95,thin);
        // Seen across the valley single leaps are dots in a row: there the whole fall is one soft thread.
        froth = mix(.62 * smoothstep(.35,.95,steep), froth, near);
        float water = mix(.42, 1. - smoothstep(.30,.46,side + .16 * (strand.g - .5)), near);
        #ifdef ICE
          diffuseColor.rgb = mix(vec3(.42,.56,.62), vec3(.74,.81,.86), .3 + .7 * strand.r);
          float edge = 0.;
        #else
          // Moss as green as nothing else on the hill grows as far as the spray reaches.
          diffuseColor.rgb = mix(vec3(.085,.135,.030), mix(vec3(.050,.070,.076), vec3(.80,.85,.88), froth), water);
          float edge = .62 * mix(.5, 1. - smoothstep(.45,1.,side + .5 * (curl.r - .5)), near);
        #endif
        diffuseColor.a = mix(edge, mix(.80,.97,froth), water) * clamp(vFlow.z,0.,1.) * sqrt(thin);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, mix(.14, .85, froth), water * smoothstep(.35,.95,clamp(vThin,0.,1.)));')
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Hill streams'
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}
