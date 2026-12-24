import * as THREE from 'three'
import { slowNoise } from './noise'
import { roadBed } from './road-glsl'
import { roadSpine, spineGLSL, type Spine } from './spine'
import type { Track } from '../types'

// Loose stones round each lens, 2 to 9 cm. Nothing is stored: a stone is its row along the lap
// and its number in the row, so it is always the same stone, in every lens and after a reset.
const rowsAhead = 150, rowsBehind = 24, perRow = 84, rowStep = .3

export function looseStones(track: Track, spine: Spine = roadSpine(track)) {
  const shape = new THREE.IcosahedronGeometry(1, 0)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', shape.getAttribute('position'))
  geometry.setAttribute('normal', shape.getAttribute('normal'))
  geometry.instanceCount = (rowsAhead + rowsBehind) * perRow
  const material = new THREE.MeshStandardMaterial({roughness: .82, metalness: 0, flatShading: true})
  const at = {value: 0}
  material.customProgramCacheKey = () => 'loose-stones'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {spine: {value: spine.map}, spineCount: {value: spine.count}, lap: {value: track.length},
      slowNoise: {value: slowNoise()}, firstRow: at})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D slowNoise;
        uniform float lap, firstRow;
        varying vec3 stoneTint;
        varying float stoneTop;
        vec2 tiling(float x, float y) { return vec2(x, floor(y * lap + .5) / lap); }
        #define TAP(uv) textureLod(slowNoise, uv, 0.)
        ${roadBed}
        ${spineGLSL}
        vec4 stoneHash(vec2 p) {
          vec4 q = fract(p.xyxy * vec4(.1031,.1030,.0973,.1099));
          q += dot(q, q.wzxy + 33.33);
          return fract((q.xxyz + q.yzzw) * q.zywx);
        }
      `)
      .replace('#include <begin_vertex>', /* glsl */ `
        float row = mod(firstRow + float(gl_InstanceID / ${perRow}), floor(lap / ${rowStep}));
        float number = float(gl_InstanceID % ${perRow});
        vec4 seed = stoneHash(vec2(row, number)), more = stoneHash(vec2(number + 31.7, row + 5.1));
        float along = (row + seed.x) * ${rowStep};
        Station here = stationAt(along);
                // Spread over the width, then keep a stone where the bed is loose.
        float lateral = (seed.y * 2. - 1.) * (here.width + 1.2);
        float rim = abs(lateral) - here.width, turn = roadBend(vec2(lateral, along), here.bend);
        Plan plan = roadPlan(vec2(lateral, along), turn, rim);
        float keep = smoothstep(.70,.10,plan.fines) * (1. - .5 * plan.weeds) * mix(.62,1.,plan.coarse);
        #ifdef WINTER
          keep *= .30;      // the rest lie under the snow
        #endif
        float size = mix(.010,.029, pow(more.x, 4.)) * (.8 + .4 * keep) * mix(1.,1.65,plan.coarse);
        vec3 centre = here.position;
        centre.xz += here.right * lateral;
        centre.y += plan.height - .28 * smoothstep(0.,2.,rim) - .06 * smoothstep(0.,.9,rim) + size * .18;
        float away = distance(cameraPosition, centre);
        size *= step(seed.z, keep) * smoothstep(1., .72, away / (620. * size + 5.));
        // A broken cube, no two alike.
        vec3 p = position;
        vec4 rough = stoneHash(vec2(dot(position, vec3(7.3,3.1,5.7)) * 9.7 + 40., number + row * .37));
        p *= vec3(1., .52 + .25 * more.y, .62 + .35 * more.z) * (.78 + .36 * rough.x);
        float a = more.w * 6.2832, ca = cos(a), sa = sin(a);
        p = vec3(ca * p.x + sa * p.z, p.y + p.x * (rough.y - .5) * .3, -sa * p.x + ca * p.z);
        vec3 transformed = centre + p * size;
        stoneTop = p.y;
        float pick = more.y * 5.;
        stoneTint = pick < 3. ? vec3(.205,.182,.162) : pick < 4.25 ? vec3(.300,.268,.232) : pick < 4.75 ? vec3(.105,.098,.092) : vec3(.210,.107,.073);
        stoneTint *= .95 + .5 * seed.w;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 stoneTint;\nvarying float stoneTop;')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        // Sunlit gravel throws light back at what lies on it, or a stone against the sun is a black dot.
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * vec3(.27,.225,.18) * (.62 - .45 * inverseTransformDirection(normal, viewMatrix).y);
        #endif
      `)
      .replace('#include <color_fragment>', /* glsl */ `
        // Road dust settles on top and splashes the foot.
        diffuseColor.rgb = mix(stoneTint, vec3(.285,.245,.198), .46 + .30 * smoothstep(.15,-.35,stoneTop));
        #ifdef WINTER
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.81,.85), smoothstep(-.05,.35,stoneTop));
        #endif
      `)
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Loose stones round the lens'
  mesh.frustumCulled = false
  const all = geometry.instanceCount
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // Paint, mirrors and other small pictures do without them.
    const target = renderer.getRenderTarget()
    geometry.instanceCount = target && target.width < 700 ? 0 : all
    if (!geometry.instanceCount) return
    const e = camera.matrixWorld.elements
    const {distance} = spine.nearest(e[12], e[14])
    // Rows run up the lap; look back means the longer reach goes the other way.
    const ahead = track.at(distance).right, forward = -e[8] * ahead.z + e[10] * ahead.x
    const rows = Math.floor(track.length / rowStep)
    at.value = ((Math.floor(distance / rowStep) - (forward > 0 ? rowsBehind : rowsAhead)) % rows + rows) % rows
  }
  return mesh
}
