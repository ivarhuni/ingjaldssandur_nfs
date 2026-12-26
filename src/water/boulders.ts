import * as T from 'three'
import { groundMeans } from '../ground/means'
import { slowNoise } from '../ground/noise'
import { lightsWithSunHere } from '../ground/sun-here'
import { groundGLSL, groundUniforms } from '../material-library'
import type { terrainFor } from '../terrain-height'
import type { Boulder } from './streams'

/** Worn basalt: one shape, never twice the same, dark and shining where water reaches it. On land it is dry and grey, split along sharper faces, and stands in the soil. */
function wornBasalt(winter: boolean, land = false) {
  const material = new T.MeshStandardMaterial({ roughness: .8, metalness: 0 })
  material.name = 'Stones in the water'
  material.userData.castShadow = false
  material.customProgramCacheKey = () => (land ? 'stones-on-land-' : 'stones-in-water-') + winter
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, { slowNoise: { value: slowNoise() } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec3 wear; // seed, height of the water in the stone's own measure, half its width in metres
        varying vec3 vStone;
        varying vec2 vWear;
        varying float vHeel;
        float lump(vec3 p, float s) { return sin(p.x * 2.3 + s * 17.) * sin(p.y * 2.9 + s * 29.) + .6 * sin(p.z * 3.7 + s * 41. + p.x * 1.9) + .35 * sin(p.y * 6.1 + p.z * 5.3 + s * 7.); }
        vec3 worn(vec3 n, float s) {
          // A few flat faces where it split, rounded since.
          float r = 1. + ${land ? '.12' : '.16'} * lump(n, s);
          for (int i = 0; i < 4; i++) {
            float f = float(i);
            vec3 way = normalize(vec3(sin(s * 91. + f * 2.4), .35 * cos(s * 57. + f * 3.1), cos(s * 73. + f * 2.4)));
            float cut = .74 + .16 * sin(s * 133. + f * 5.);
            float d = dot(n * r, way);
            r *= mix(1., cut / max(d, cut), ${land ? '.95' : '.82'});
          }
          return n * r;
        }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 axis = abs(position.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.), t1 = normalize(cross(position,axis)), t2 = cross(position,t1);
        vec3 here = worn(position,wear.x), objectNormal = normalize(cross(worn(normalize(position + .13 * t1),wear.x) - here, worn(normalize(position + .13 * t2),wear.x) - here));
        if (dot(objectNormal,position) < 0.) objectNormal = -objectNormal;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = here;
        vStone = (instanceMatrix * vec4(here,1.)).xyz;
        vWear = vec2((here.y - wear.y) * wear.z, wear.x);
        vHeel = here.y;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => `#include <common>
        varying vec3 vStone;
        varying vec2 vWear;
        varying float vHeel;
        uniform highp sampler2D slowNoise;
        ${groundGLSL}${groundMeans}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 out_ = inverseTransformDirection(normalize(vNormal), viewMatrix), side = abs(out_);
        vec2 q = side.y > .6 ? vStone.xz : side.x > side.z ? vStone.zy : vStone.xy;
        Ground g = groundPlain(GROUND_CLIFF, q * 2.6 + vWear.y * 9., dFdx(q) * 2.6, dFdy(q) * 2.6);
        vec4 patches = texture(slowNoise, vStone.xz / 5.3 + vStone.y * .21);
        vec3 tone = clamp(g.colour / groundMean[GROUND_CLIFF], .3, 2.2);
        vec3 stone = mix(${land ? 'vec3(.160,.152,.142), vec3(.262,.242,.216)' : 'vec3(.098,.090,.083), vec3(.170,.152,.134)'}, smoothstep(.35,.65,patches.r + .3 * (vWear.y - .5))) * mix(vec3(dot(tone,vec3(.333))), tone, .5);
        float ledge = smoothstep(.45,.85,out_.y);
        stone = mix(stone, vec3(.215,.215,.180), .55 * ledge * smoothstep(.52,.68,patches.g));          // lichen
        float above = vWear.x + .10 * (patches.b - .5), soaked = smoothstep(.13,.03,above);
        stone = mix(stone, stone * vec3(.36,.37,.33), soaked);
        stone = mix(stone, vec3(.030,.040,.016), .6 * smoothstep(.04,-.02,above));                      // slime at the waterline
        ${land ? `float rise = vHeel - .10 + .22 * (patches.a - .5);
        stone = mix(vec3(.150,.126,.092) * mix(vec3(1.),tone,.4), stone, .45 + .55 * smoothstep(.0,.34,rise));          // soil splashed against the heel` : ''}
        ${winter ? 'float capped = ledge * smoothstep(.10,.20,above); stone = mix(stone, vec3(.80,.84,.88), capped); soaked *= 1. - capped;' : ''}
        diffuseColor.rgb = stone;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.86,.22,soaked);')
      .replace('#include <aomap_fragment>', () => '#include <aomap_fragment>' + (land ? /* glsl */ `
        // The heel sees less of the sky, never none of it, and the sun stops where the ground begins. Round about lies sunlit grass, and it throws light back into the shaded side.
        reflectedLight.indirectDiffuse *= .38 + .62 * smoothstep(-.02,.43,rise);
        reflectedLight.directDiffuse *= .35 + .65 * smoothstep(-.02,.24,rise);
        reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * sunHere * ${winter ? 'vec3(.34,.37,.42)' : 'vec3(.20,.20,.115)'} * (.60 - .45 * out_.y);` : ''))
      .replace('#include <lights_fragment_begin>', land ? lightsWithSunHere : '#include <lights_fragment_begin>')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 a = side.y > .6 ? vec3(1.,0.,0.) : side.x > side.z ? vec3(0.,0.,1.) : vec3(1.,0.,0.), b = side.y > .6 ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
          normal = normalize(mat3(viewMatrix) * groundNormal(out_, a, b, g.slope * ${land ? '.75' : '.42'}));
        }`)
  }
  return material
}

/** The scattered rock of the land in the same stone, where it lay before. */
export function wornRocks(rocks: readonly T.InstancedMesh[], winter: boolean) {
  const material = wornBasalt(winter, true), ball = new T.IcosahedronGeometry(1, 1)
  material.name = 'Worn rock'
  for (const mesh of rocks) {
    const shape = new T.BufferGeometry(), wear = new Float32Array(mesh.count * 3), pose = mesh.instanceMatrix.array
    for (const key of ['position', 'normal']) shape.setAttribute(key, ball.getAttribute(key))
    for (let i = 0; i < mesh.count; i++) {
      const at = 16 * i
      wear[3 * i] = Math.abs(pose[at + 12] * .371 + pose[at + 14] * .173) % 1
      wear[3 * i + 1] = -9 // the water is far below
      wear[3 * i + 2] = Math.hypot(pose[at + 4], pose[at + 5], pose[at + 6])
    }
    shape.setAttribute('wear', new T.InstancedBufferAttribute(wear, 3))
    mesh.geometry = shape
    mesh.material = material
    mesh.instanceColor = null
    mesh.name = 'Worn rock'
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
  }
}

/** Stones that stand in the stream or in the surf. */
export function stonesInWater(boulders: readonly Boulder[], name: string, winter: boolean, fine = 1) {
  const shape = new T.IcosahedronGeometry(1, fine), material = wornBasalt(winter)
  shape.deleteAttribute('uv')
  const mesh = new T.InstancedMesh(shape, material, boulders.length), pose = new T.Object3D(), wear = new Float32Array(boulders.length * 3)
  boulders.forEach(({ x, y, z, radius, rise, turn, across, along }, i) => {
    const flat = .62 + .3 * Math.abs(Math.sin(along * 3.7)), wide = radius * (.86 + .3 * Math.abs(Math.cos(along * 5.1)))
    pose.position.set(x, y + rise - radius * flat * .92, z)
    pose.rotation.set(.16 * Math.sin(along), turn, .16 * Math.cos(across * 9))
    pose.scale.set(radius * 1.08, radius * flat, wide)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
    wear[3 * i] = (along * .371 + across * .13) % 1
    wear[3 * i + 1] = (radius * flat * .92 - rise) / (radius * flat)
    wear[3 * i + 2] = radius * flat
  })
  shape.setAttribute('wear', new T.InstancedBufferAttribute(wear, 3))
  mesh.name = name
  mesh.computeBoundingSphere()
  return mesh
}
