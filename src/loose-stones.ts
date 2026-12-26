import { fastNormals } from './fast-normals'
import * as THREE from 'three'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'

// The chipped corners are shared geometrically. Keeping the vertices
// separate lets a fracture catch light without rounding the next plane.
export function cobbleGeometry() {
  const shape = new THREE.IcosahedronGeometry(1)
  const points = shape.getAttribute('position')
  const shades = new Float32Array(points.count * 3)
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
    const facet = Math.sin(x * 7 + y * 14 + z * 17)
    points.setXYZ(i, x * (1 + facet * .2), y * .87 + facet * .14, z + facet * .16)
    const light = .95 + .14 * facet + .1 * Math.sin(Math.floor(i / 3) * 11)
    shades.set([light + .06 * facet, light, light - .04 * facet], i * 3)
  }
  fastNormals(shape)
  shape.setAttribute('color', new THREE.BufferAttribute(shades,3))
  return shape
}

const lighting = {
  day:    [[.69,.82,.96], [1.23,1.06,.82]],
  sunset: [[.53,.49,.59], [1.48,.66,.31]],
  rain:   [[.38,.49,.60], [.51,.43,.38]],
  aurora: [[.21,.30,.46], [.29,.51,.73]],
}

export function cobbleMaterial(track: Track, light: SkyLight, grain?: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({ map: grain ?? null, vertexColors: true, toneMapped: false })
  material.onBeforeCompile = shader => {
    const [sky,key] = lighting[light]
    shader.uniforms.sun = { value: skyDirection(track, light) }
    shader.uniforms.skyTint = { value: new THREE.Color().fromArray(sky) }
    shader.uniforms.keyTint = { value: new THREE.Color().fromArray(key) }
    shader.vertexShader = 'uniform vec3 sun; varying float relief; varying vec2 stoneLight;\n' +
      shader.vertexShader.replace('#include <color_vertex>', /* glsl */`
        #include <color_vertex>
        // Inverse transpose for a rotated stone with unequal axis lengths.
        mat3 axes = mat3(instanceMatrix);
        vec3 scale2 = vec3(dot(axes[0],axes[0]), dot(axes[1],axes[1]), dot(axes[2],axes[2]));
        vec3 n = normalize(axes * (normal / scale2));
        stoneLight = vec2(.60 + .40 * n.y, max(dot(n,sun),0.));
        relief = position.y;
        #ifdef USE_MAP
          // Project the shared ground tile onto the broad side of each
          // fracture, so the same mineral grain survives on vertical faces.
          vec3 bed = (instanceMatrix * vec4(position,1.)).xyz;
          vec3 face = abs(n);
          vec2 wall = face.x > face.z ? bed.zy : bed.xy;
          vMapUv = (face.y > max(face.x,face.z) ? bed.xz : wall) * .84;
        #endif
      `)
    shader.fragmentShader = 'uniform vec3 skyTint, keyTint; varying float relief; varying vec2 stoneLight;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        #ifdef USE_MAP
          vec4 chip = texture2D(map,vMapUv);
          float grit = dot(chip - .5, vec4(.52,-.56,.54,.71));
          diffuseColor.rgb *= max(.4, 1.03 + grit);
        #endif
      `).replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        // The heel sees less sky, never none, and the sun stops where the ground begins.
        diffuseColor.rgb *= skyTint * stoneLight.x * (.38 + .62 * smoothstep(-.02,.43,relief))
          + keyTint * stoneLight.y * smoothstep(.10,.43,relief);
      `)
  }
  return material
}
