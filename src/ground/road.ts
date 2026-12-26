import * as THREE from 'three'
import { airstrip } from '../airstrip'
import { gridHeader, gridUniforms } from '../grid-reflections'
import { groundGLSL, groundUniforms } from '../material-library'
import { localGridSize } from '../race'
import { packedStone } from '../road-gravel'
import type { ValleySky } from '../galvanized'
import { gravelLightSpill, roadLightReflections, roadLightUniforms, type RoadLights } from '../road-reflections'
import { skyDirection, type SkyLight } from '../sky'
import type { Track } from '../types'
import { RoadMemory, memoryGLSL } from './memory'
import { groundMeans } from './means'
import { slowNoise } from './noise'
import { roadBed, roadLook } from './road-glsl'

export interface RoadParts {
  gridSlots: Float32Array, countdown: THREE.Uniform<number>, lampGlow: number, gateSpan: number,
  aggregate: THREE.Texture, chalk: string,
  lights?: RoadLights, rain?: THREE.Uniform<number>, lampAge?: THREE.Uniform<number>, sky?: ValleySky,
}

/**
 * The gravel road as one bed of stones with three levels that fill it: fines, water and snow.
 * The relief is marched about the driven plane, so the wheels stay where the simulation puts them.
 */
export function gravelRoad(track: Track, light: SkyLight, parts: RoadParts) {
  const material = new THREE.MeshStandardMaterial({map: parts.aggregate, roughness: 1, metalness: 0})
  const memory = new RoadMemory(track), {lights, rain} = parts, mirror = rain ? parts.sky : undefined
  material.name = 'Gravel bed'
  material.userData.memory = memory
  material.addEventListener('dispose', () => memory.dispose())
  material.customProgramCacheKey = () => 'gravel-bed-8-' + light + (rain ? '-rain' : '') + (lights ? '-lights' : '') + (mirror ? '-sky' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, gridUniforms(track, parts.lampAge), {
      slowNoise: {value: slowNoise()}, roadMemory: {value: memory.target.texture},
      sunWay: {value: skyDirection(track, light)}, packedStone: {value: packedStone[light]},
      halfWidth: {value: track.width / 2}, runwayHalf: {value: airstrip.width / 2}, lap: {value: track.length},
      gridSlots: {value: parts.gridSlots}, signalCount: parts.countdown, lampGlow: {value: parts.lampGlow},
      gateSpan: {value: parts.gateSpan}, rainTime: rain ?? {value: 0},
    })
    if (mirror) Object.assign(shader.uniforms, {paintedSky: {value: mirror.sky}, ridgeAngles: {value: mirror.ridge}, roadStation: mirror.station, lapRow: {value: mirror.lapRow ?? new THREE.Vector2()}})
    if (lights) Object.assign(shader.uniforms, {carFront: {value: lights.front}, carRear: {value: lights.rear}, carJet: {value: lights.jet}, carBody: {value: lights.body}, carEmission: {value: lights.emission}, carGlare: lights.glare})
    shader.vertexShader = `attribute vec4 road;
      varying vec4 vRoad;
      varying vec3 vGround;
      ` + shader.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vRoad = road; vGround = (modelMatrix * vec4(position,1.)).xyz;')
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          #include <beginnormal_vertex>
          float shoulder = smoothstep(.0,.34, normal.y) * (1. - smoothstep(.55,.96,normal.y));
          objectNormal.y += 1.63 * shoulder;
        `)
    shader.fragmentShader = /* glsl */ `
      #define UNSEALED
      #define STONE_BED
      #define ${light.toUpperCase()}
      ${rain ? '#define RAIN' : ''}
      ${mirror ? '#define MIRROR_SKY\nuniform samplerCube paintedSky; uniform sampler2D ridgeAngles; uniform float roadStation; uniform vec2 lapRow;' : ''}
      ${lights ? roadLightUniforms : ''}
      varying vec4 vRoad;
      varying vec3 vGround;
      uniform highp sampler2D slowNoise;
      uniform vec3 sunWay, packedStone;
      uniform float halfWidth, runwayHalf, gateSpan, signalCount, lampGlow, lap, rainTime;
      uniform vec2 gridSlots[${localGridSize}];
      ${gridHeader}
      vec2 tiling(float x, float y) { return vec2(x, floor(y * lap + .5) / lap); }
      float stripe(float coord, float radius, float aa) {
        return (1. - smoothstep(radius - aa, radius + aa, abs(coord))) * min(1., radius / aa);
      }
    ` + shader.fragmentShader
      .replace('#include <common>', () => '#include <common>\n' + groundGLSL + groundMeans + memoryGLSL + roadBed)
      .replace('#include <map_fragment>', () => roadLook.surface + parts.chalk + roadLook.water)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
      .replace('#include <normal_fragment_maps>', () => 'normal = normalize(mat3(viewMatrix) * bentUp);' + roadLook.mirror)
      .replace('#include <aomap_fragment>', () => roadLook.light + (lights ? '{\n#define verge verge01\n' + (rain ? roadLightReflections : light === 'day' ? gravelLightSpill : '') + '\n#undef verge\n}\n' : ''))
  }
  return material
}
