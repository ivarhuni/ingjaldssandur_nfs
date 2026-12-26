import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { slowNoise } from './noise'
import { groundMeans } from './means'
import { lightsWithSunHere } from './sun-here'
import { groundGLSL, groundUniforms } from '../material-library'
import { roadBed } from './road-glsl'
import { roadSpine, spineGLSL, type Spine } from './spine'
import type { Track } from '../types'

// Loose stones round each lens, 2 to 9 cm. Nothing is stored: a stone is its row along the lap
// and its number in the row, so it is always the same stone, in every lens and after a reset.
const rowsAhead = 150, rowsBehind = 24, perRow = 84, rowStep = .3
/** The largest stone has faded away this many metres from the lens (size and away below). */
export const lastStone = 41
/** Rows that are looked at together, how far one of their stones can lie from the middle of the road beside its half width, and above or below it. */
const handful = 5, verge = 2.1, deep = .5
const clip = new THREE.Matrix4(), lensView = new THREE.Frustum(), corners = [0, 1, 2, 3].map(() => new THREE.Vector3())

export function looseStones(track: Track, wet = false, spine: Spine = roadSpine(track)) {
  // Twelve corners, each worked out once. Its faces look flat because the light asks for their own slope.
  const shape = mergeVertices(new THREE.IcosahedronGeometry(1, 0).deleteAttribute('normal').deleteAttribute('uv'))
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', shape.getAttribute('position'))
  geometry.setAttribute('normal', shape.getAttribute('position'))   // a ball of one metre: each corner points outwards
  geometry.setIndex(shape.index)
  geometry.instanceCount = (rowsAhead + rowsBehind) * perRow
  const material = new THREE.MeshStandardMaterial({roughness: .82, metalness: 0, flatShading: true})
  const at = {value: 0}
  material.customProgramCacheKey = () => 'loose-stones-7' + (wet ? '-rain' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, {spine: {value: spine.map}, spineCount: {value: spine.count}, lap: {value: track.length},
      slowNoise: {value: slowNoise()}, firstRow: at})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D slowNoise;
        uniform float lap, firstRow;
        varying vec3 stoneTint;
        varying float stoneTop;
        varying vec3 stoneAt;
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
        float rim = max(0., abs(lateral) - here.width), shoulder = mix(2., .75, here.runway);
        if (rim > 0.) {
          // Off the lane they lie in fans about four metres long: what rolled far, and gaps where nothing did.
          float rows = floor(lap / ${rowStep}), fans = floor(rows / 13.), at = (row + seed.x) / rows * fans, side = lateral < 0. ? 3. : 11.;
          float fan = mix(cellHash(vec2(mod(floor(at), fans), side)).x, cellHash(vec2(mod(floor(at) + 1., fans), side)).x, smoothstep(0., 1., fract(at)));
          rim *= min(mix(.45, 1.85, smoothstep(.15,.80,fan)), shoulder - .08) / 1.2;
          lateral = sign(lateral) * (here.width + rim);
        }
        float turn = roadBend(vec2(lateral, along), here.bend);
        Plan plan = roadPlan(vec2(lateral, along), turn, rim);
        float keep = smoothstep(.70,.10,plan.fines) * (1. - .5 * plan.weeds) * mix(.62,1.,plan.coarse);
        #ifdef WINTER
          keep *= .30;      // the rest lie under the snow
        #endif
        float size = mix(.010,.029, pow(more.x, 4.)) * (.8 + .4 * keep) * mix(1.,1.65,plan.coarse);
        vec3 centre = here.position;
        centre.xz += here.right * lateral;
        // The shoulder falls in two flat faces (road-surface.ts) and dives under the land, which lies 23 cm below the lane. A stone sits a little deeper than either:
        // its seat stays where it is while the stone shrinks with distance, so it goes down into the ground instead of coming up out of it.
        float bevel = .45 * shoulder, seated = smoothstep(0., .4, rim);
        float fall = min(.23, rim < bevel ? .06 * rim / bevel : mix(.06, .28, (rim - bevel) / (shoulder - bevel)));
        centre.y += plan.height * (1. - seated) - fall + size * mix(.18, -.12, seated);
        float away = distance(cameraPosition, centre), solid = size;
        size *= step(seed.z, keep) * smoothstep(1., .72, away / (620. * size + 5.));
        vec3 transformed = centre;
        stoneTop = 0.;
        stoneAt = stoneTint = vec3(0.);
        // Two of three lie under the fines or too far off. They end here, in a point.
        if (size > 0.) {
        // A chip of basalt, no two alike: a rough lump with three flat breaks.
        vec4 rough = stoneHash(vec2(dot(position, vec3(7.3,3.1,5.7)) * 9.7 + 40., number + row * .37));
        vec3 p = position * (.80 + .45 * rough.x);
        for (int i = 0; i < 3; i++) {
          vec4 cut = stoneHash(vec2(number + 7.3 * float(i) + 60., row * .61 + 3.9));
          vec3 way = normalize(cut.xyz - .5 + vec3(0.,.1,0.));
          p -= way * max(0., dot(p, way) - mix(.28,.66,cut.w));
        }
        p *= vec3(1.08, .60 + .25 * more.y, .66 + .35 * more.z);
        float a = more.w * 6.2832, ca = cos(a), sa = sin(a);
        p = vec3(ca * p.x + sa * p.z, p.y + p.x * (rough.y - .5) * .3, -sa * p.x + ca * p.z);
        transformed = centre + p * size;
        stoneTop = p.y;
        stoneAt = p * solid * 11. + vec3(more.xz, seed.w).xzy * 7.;   // where in the cliff it broke loose, enlarged so that the grain shows
        float pick = more.y * 5.;
        stoneTint = pick < 3. ? vec3(.205,.182,.162) : pick < 4.25 ? vec3(.300,.268,.232) : pick < 4.75 ? vec3(.105,.098,.092) : vec3(.210,.107,.073);
        stoneTint *= .78 + .44 * seed.w;
        }
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => '#include <common>\nvarying vec3 stoneTint, stoneAt;\nvarying float stoneTop;\n' + (wet ? '#define RAIN\n' : '') + groundGLSL + groundMeans)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(groundNormal(worldSide, along, across, rock.slope * .7), 0.)).xyz);
      `)
      .replace('#include <roughnessmap_fragment>', wet ? 'float roughnessFactor = mix(.24, .52, smoothstep(.2, .8, rock.rough));' : '#include <roughnessmap_fragment>')
      .replace('#include <lights_fragment_begin>', lightsWithSunHere)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= mix(.55, 1., smoothstep(-.35,.25,stoneTop)); // the bed stands round its foot
        #if NUM_SPOT_LIGHTS == 2
          // Half of the gravel it lies on is hidden from the lamps, and so is a good part of the stone: it is no white dot in the beam.
          // On snow it lies free, and the snow lights it from below.
          #ifdef WINTER
            reflectedLight.directDiffuse -= lampDiffuse * mix(.40, .10, smoothstep(-.30,.55,stoneTop));
          #else
            reflectedLight.directDiffuse -= lampDiffuse * mix(.82, .68, smoothstep(-.30,.55,stoneTop));
          #endif
        #endif
        // Sunlit gravel throws light back at what lies on it, or a stone against the sun is a black dot.
        reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * sunHere * vec3(.27,.225,.18) * (.62 - .45 * inverseTransformDirection(normal, viewMatrix).y);
      `)
      .replace('#include <color_fragment>', /* glsl */ `
        // The grain of the cliff it came from, laid on the side that sees it best.
        vec3 atX = dFdx(stoneAt), atY = dFdy(stoneAt), worldSide = normalize(cross(atX, atY)), facing = abs(worldSide);
        bool ofX = facing.x > facing.y && facing.x > facing.z, ofY = !ofX && facing.y > facing.z;
        vec3 along = ofX ? vec3(0.,0.,1.) : vec3(1.,0.,0.), across = ofY ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
        Ground rock = groundPlain(GROUND_CLIFF, vec2(dot(stoneAt,along), dot(stoneAt,across)), vec2(dot(atX,along), dot(atX,across)), vec2(dot(atY,along), dot(atY,across)));
        vec3 grain = rock.colour / groundMean[GROUND_CLIFF];
        grain = clamp(mix(vec3(dot(grain,vec3(.3,.6,.1))), grain, .35), .35, 1.9);
        // Road dust settles on top, in what is hollow, and splashes the foot.
        diffuseColor.rgb = mix(stoneTint * grain, vec3(.260,.224,.180), .14 + .26 * smoothstep(.2,.9,worldSide.y) * (1. - smoothstep(.3,.7,rock.height / groundDepth[GROUND_CLIFF])) + .34 * smoothstep(.05,-.40,stoneTop));
        #ifdef WINTER
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.81,.85), smoothstep(-.05,.35,stoneTop));
        #endif
        #ifdef RAIN
          // The rain has washed the dust off, and wet basalt is dark.
          diffuseColor.rgb = mix(stoneTint * grain, diffuseColor.rgb, .25) * vec3(.50,.51,.53);
        #endif
      `)
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Loose stones round the lens'
  mesh.frustumCulled = false
  // The shadow map's own draw knows nothing of where a stone lies: all of them fell on the middle of the valley, 292,000 triangles a map.
  material.userData.castShadow = false
  const all = geometry.instanceCount / perRow, spots = spine.map.image.data as Float32Array
  // The piece of road under a handful of rows, from bank to bank: is any of it within reach and in the picture?
  const reaches = (from: number, to: number, e: ArrayLike<number>) => {
    const { count } = spine, lap = from * rowStep / track.length, first = Math.floor((lap - Math.floor(lap)) * count), over = Math.ceil((to - from) * rowStep / track.length * count) + 1
    let least = Infinity
    for (let k = 0; k < 2; k++) {
      const i = (first + k * over) % count, at = 4 * i, wide = spots[4 * (count + i) + 1] + verge, x = Math.cos(spots[at + 3]) * wide, z = -Math.sin(spots[at + 3]) * wide
      corners[2 * k].set(spots[at] - x, spots[at + 1], spots[at + 2] - z)
      corners[2 * k + 1].set(spots[at] + x, spots[at + 1], spots[at + 2] + z)
      const along = Math.max(-1, Math.min(1, ((e[12] - spots[at]) * x + (e[14] - spots[at + 2]) * z) / (wide * wide)))
      least = Math.min(least, Math.hypot(spots[at] + along * x - e[12], spots[at + 1] - e[13], spots[at + 2] + along * z - e[14]))
    }
    if (least > lastStone + deep) return false
    return lensView.planes.every(plane => corners.some(corner => plane.distanceToPoint(corner) > -deep))
  }
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // Paint, mirrors and other small pictures do without them.
    const target = renderer.getRenderTarget()
    geometry.instanceCount = 0
    if (target && target.width < 700) return
    const e = camera.matrixWorld.elements
    const {distance} = spine.nearest(e[12], e[14])
    // Rows run up the lap; look back means the longer reach goes the other way.
    const ahead = track.at(distance).right, forward = -e[8] * ahead.z + e[10] * ahead.x
    const rows = Math.floor(track.length / rowStep)
    const start = Math.floor(distance / rowStep) - (forward > 0 ? rowsBehind : rowsAhead)
    // Only from the first row this lens can see to the last. The others are behind it, beside it or too far off.
    lensView.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
    let first = all, last = 0
    for (let row = 0; row < all; row += handful) {
      if (!reaches(start + row, start + row + handful, e)) continue
      first = Math.min(first, row)
      last = Math.min(all, row + handful)
    }
    if (last <= first) return
    geometry.instanceCount = (last - first) * perRow
    at.value = ((start + first) % rows + rows) % rows
  }
  return mesh
}
