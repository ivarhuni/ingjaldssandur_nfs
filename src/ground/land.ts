import * as THREE from 'three'
import { fieldTexture, type FieldFrame } from '../airfield-fields'
import { airstrip } from '../airstrip'
import { hayTexture } from '../hayfields'
import { groundGLSL, groundUniforms, hasMaterial } from '../material-library'
import type { SkyLight } from '../sky'
import { surfaceTexture } from '../surface-noise'
import { stormFog } from '../terrain-material'
import { surfGLSL } from '../water-material'
import { landAir, landHaze } from './land-air'
import { landColourGLSL } from './land-colours'
import { landBed, landLook } from './land-glsl'
import { landRoads } from './land-roads'
import { evenLightGLSL, groundMeans } from './means'
import { slowNoise, swellMap } from './noise'
import { carved, carvedGLSL, carvedMap, coverMap, openGLSL, openMap } from './valley-relief'

/** Whether the pictures the new ground needs are here. */
export const landReady = () => carved() && (['turf', 'heath', 'stubble', 'moss', 'scree', 'cliff', 'shingle', 'sand', 'snow', 'gravel-loose', 'gravel-hard'] as const).every(hasMaterial)

// The ground and the two maps the grass grows from (meadow-plan.ts) read the same two pictures, each in a
// program of its own, and so does every valley after this one. Their pixels never change: one of each, for good.
let meadows: THREE.DataTexture | undefined
const lanes: { pass?: THREE.DataTexture, valley?: THREE.DataTexture } = {}
const hayPicture = () => meadows ??= hayTexture()
const lanePicture = (runway: FieldFrame) => lanes[runway.continuation ? 'pass' : 'valley'] ??= fieldTexture(runway)

/** Fields, heath, scree and rock from the shared ground materials, lit by the same sun and sky as the road. */
export function landMaterial(sun: THREE.Vector3, origin: THREE.Vector2, time: THREE.IUniform<number>, runway: FieldFrame, light: SkyLight) {
  const material = new THREE.MeshStandardMaterial({roughness: 1, metalness: 0})
  material.name = 'Valley ground'
  const pass = !!runway.continuation, rain = light === 'rain'
  material.customProgramCacheKey = () => 'valley-ground-9-' + light + (pass ? '-pass' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, {
      slowNoise: {value: slowNoise()}, swell: {value: swellMap()}, hay: {value: hayPicture()},
      valleyRelief: {value: carvedMap()}, valleyCover: {value: coverMap()}, valleyOpen: {value: openMap()}, origin: {value: origin}, sunWay: {value: sun}, time,
      farms: {value: lanePicture(runway)}, strip: {value: new THREE.Vector4(runway.south.x, runway.south.z, runway.right.x, runway.right.z)},
      dimensions: {value: new THREE.Vector2(airstrip.length, airstrip.width)}, ...(rain && {noiseMap: {value: surfaceTexture()}}),
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 relief;
        varying vec3 vLand, vUp;
        varying vec4 vCover;
        uniform vec2 origin;
        ${openGLSL}`)
      // The last of the four is how much sky the hills leave a place.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLand = position; vUp = normal; vCover = vec4(relief.xyz, openAt(position.xz + origin));')
      .replace('#include <fog_vertex>', /* glsl */ `
        #include <fog_vertex>
        #ifdef USE_FOG
          // Cold, clear air over a denser low valley haze.
          float reach = length(mvPosition.xyz);
          float thinning = .36 + .32 * smoothstep(1800., 5300., reach);
          vFogDepth = reach * (1. - thinning * smoothstep(120., 480., position.y));
        #endif
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => `#include <common>
        // float snowBasin: winter is this shader's own business (season.ts)
        #define ${light.toUpperCase()}
        ${pass ? '#define DESCENT' : ''}
        varying vec3 vLand, vUp;
        varying vec4 vCover;
        uniform highp sampler2D slowNoise, swell;
        uniform sampler2D hay;
        uniform vec2 origin;
        uniform vec3 sunWay;
        ${groundGLSL}${carvedGLSL}${groundMeans}${evenLightGLSL}${landColourGLSL}${surfGLSL}${landRoads}${landBed}`)
      // The fog's own functions come after <common>, and the weather needs them.
      .replace('#include <fog_pars_fragment>', () => '#include <fog_pars_fragment>\n' + landAir)
      .replace('#include <fog_fragment>', () => landHaze(stormFog))
      .replace('#include <map_fragment>', () => landLook.surface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = landRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * bentUp);')
      .replace('#include <aomap_fragment>', () => landLook.light)
  }
  return material
}
