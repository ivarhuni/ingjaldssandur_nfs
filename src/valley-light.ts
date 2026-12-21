import * as T from 'three'
import { cloudLightGLSL, cloudProjection, type CloudDeck } from './cloud-deck'
import bounds from './data/elevation.json'
import { elevation } from './elevation'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'

// Same east/south origin as terrain-material, independent of the active route.
// The diagonal of the DEM crop fits inside this square at either sun angle.
const size = 512, spacing = 40
const centreLat = 66.04, centreLon = -23.69
type Sun = 'day' | 'sunset'
const cache: Partial<Record<Sun, Uint8Array<ArrayBuffer>>> = {}

// Walk away from the sun. The highest shadow reaching a new sample is
// either the preceding ceiling minus the fall, or a newly exposed ridge.
// Omit the first 80 m. The graded road, local normals and near shadow map
// handle the foreground where a DEM cell can cut through the racing line.
function survey(east: number, south: number, fall: number) {
  const pixels = new Uint8Array(size * size * 2)
  for (let j = 0; j < size; ++j) {
    const across = (j + .5 - size / 2) * spacing
    let ceiling = -Infinity
    // Sample twice per texel along the ray. A single 40 m step can miss
    // the narrow lip that shadows the descent around station 2300.
    for (let i = 2 * size - 1; i >= 0; --i) {
      const along = ((i - size) * .5 + .5 + 2) * spacing // texel centre plus two cells
      const lon = centreLon + (east * along - south * across) / 45400
      const lat = centreLat - (south * along + east * across) / 111500
      ceiling -= .5 * fall
      // elevation() clamps at the border. Outside the crop there is no
      // measured mountain to cast a shadow back into the valley.
      if (lon >= bounds.west && lon <= bounds.east && lat >= bounds.south && lat <= bounds.north) {
        ceiling = Math.max(ceiling, elevation(lat,lon) - 2 * fall)
      }
      if (i & 1) continue
      // Split fixed-point metres at a byte boundary. The decode is linear
      // so hardware bilinear filtering works across byte carries too.
      const code = Math.max(0, Math.round((ceiling + 128) * 64))
      const offset = j * size * 2 + i
      pixels[offset] = code >> 8
      pixels[offset + 1] = code & 255
    }
  }
  return pixels
}

export const valleyLightGLSL = /* glsl */`
  ${cloudLightGLSL}
  uniform sampler2D valleyCeiling;
  uniform vec4 valleyFrame;
  float valleyTransmission(vec3 position, float penumbra) {
    vec2 axis = valleyFrame.xy;
    vec2 uv = valleyFrame.zw + vec2(dot(position.xz, axis), dot(position.xz, vec2(-axis.y,axis.x)));
    vec2 height = textureLod(valleyCeiling, uv, 0.).rg;
    float ceiling = dot(height,vec2(256.,1.)) * (255. / 64.) - 128.;
    // Cloud only screens direct sun. A gully already behind a ridge
    // keeps its cool skylight, and the local shadow fades with the key.
    float sun = 1.;
    #ifdef CLOUD_LIGHT
      sun = cloudSun(position);
    #endif
    return mix(.14,sun,smoothstep(1. - penumbra,1. + penumbra,position.y - ceiling));
  }
  float valleySun(vec3 position) {
    return valleyTransmission(position,9.);
  }
`

const directional = 'getDirectionalLightInfo( directionalLight, directLight );'
// Three expands UNROLLED_LOOP_INDEX separately for the key and the rim.
// geometryPosition already includes wheel motion, suspension and instancing.
const applyKey = /* glsl */`
    ${directional}
    #if UNROLLED_LOOP_INDEX == 0
      directLight.color *= valleySun(cameraPosition + geometryPosition * mat3(viewMatrix));
    #endif
`

export function valleyLight(track: Track, light: SkyLight, clouds?: CloudDeck) {
  if (light !== 'day' && light !== 'sunset') return
  const sun = skyDirection(track,light)
  const span = Math.hypot(sun.x,sun.z)
  const east = sun.x / span, south = sun.z / span
  const data = cache[light] ??= survey(east,south,spacing * sun.y / span)
  // Reuse CPU pixels only. The terrain owns one disposable map per scene,
  // including when a valley tour keeps the compiled surface programs.
  const map = new T.DataTexture(data,size,size,T.RGFormat)
  map.name = 'Ingjaldssandur · mountain shadows'
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const x = (track.lon - centreLon) * 45400, z = (centreLat - track.lat) * 111500
  const u = east / (size * spacing), v = south / (size * spacing)
  const uniforms = {
    valleyCeiling: {value:map},
    valleyFrame: {value:new T.Vector4(u,v,.5 + x*u + z*v,.5 - x*v + z*u)},
    ...(clouds && {mistOrigin:{value:new T.Vector2(x,z)}, ...cloudProjection(clouds, sun, track.at(0).position)}),
  }
  const installed = new WeakSet<T.Material>()
  function fit(material: T.Material) {
    if (installed.has(material)) return
    if (material instanceof T.ShaderMaterial && material.uniforms.valleyCeiling) {
      Object.assign(material.uniforms, uniforms)
      material.defines.VALLEY_LIGHT = 1
      if (clouds) material.defines.CLOUD_LIGHT = 1
    } else if (material instanceof T.MeshStandardMaterial || material instanceof T.MeshLambertMaterial) {
      // The road hook has already expanded the light chunk to feather the
      // near shadow edge. All other finishes retain Three's ordinary include.
      const compile = material.onBeforeCompile, key = material.customProgramCacheKey()
      material.customProgramCacheKey = () => key + (clouds ? '-cloud-light-valley-sun' : '-valley-sun')
      material.onBeforeCompile = function(shader,renderer) {
        compile.call(this,shader,renderer)
        Object.assign(shader.uniforms,uniforms)
        if (clouds) shader.defines = {...shader.defines, CLOUD_LIGHT: 1}
        shader.fragmentShader = valleyLightGLSL + shader.fragmentShader
          .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin)
          .replace(directional,applyKey)
      }
    } else return
    installed.add(material)
    material.needsUpdate = true
  }
  // A car that comes back for another race has left its shader hooks behind.
  function forget(materials: Iterable<T.Material>) {
    for (const material of materials) installed.delete(material)
  }
  return { uniforms, fit, forget }
}
