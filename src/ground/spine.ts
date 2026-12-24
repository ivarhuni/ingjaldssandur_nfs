import * as THREE from 'three'
import { airstrip } from '../airstrip'
import { makeTrackFrame } from '../tracks'
import { runwayBlend } from '../airstrip'
import type { Track } from '../types'

const step = 2
/** The centreline as a texture, so anything on the road can place itself: row 0 position and heading, row 1 curvature, half width, distance. */
export function roadSpine(track: Track) {
  const count = Math.ceil(track.length / step), data = new Float32Array(count * 8), frame = makeTrackFrame()
  const points = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const d = track.length * i / count, { position, right, curvature } = track.at(d, frame)
    data.set([position.x, position.y, position.z, Math.atan2(-right.z, right.x)], i * 4)
    const runway = runwayBlend(track, d)
    data.set([curvature, THREE.MathUtils.lerp(track.width / 2, airstrip.width / 2, runway), d, runway], (count + i) * 4)
    points[2 * i] = position.x; points[2 * i + 1] = position.z
  }
  const map = new THREE.DataTexture(data, count, 2, THREE.RGBAFormat, THREE.FloatType)
  map.needsUpdate = true
  /** Distance along the lap nearest a point, to the station. */
  const nearest = (x: number, z: number) => {
    let best = Infinity, at = 0
    for (let i = 0; i < count; i++) {
      const dx = points[2 * i] - x, dz = points[2 * i + 1] - z, r = dx * dx + dz * dz
      if (r < best) { best = r; at = i }
    }
    return {distance: track.length * at / count, away: Math.sqrt(best)}
  }
  return {map, count, nearest}
}
export type Spine = ReturnType<typeof roadSpine>

export const spineGLSL = /* glsl */ `
  uniform highp sampler2D spine;
  uniform float spineCount;
  struct Station { vec3 position; vec2 right; float bend; float width; float runway; };
  Station stationAt(float d) {
    float at = mod(d / lap, 1.) * spineCount;
    int i = int(at), j = i + 1 == int(spineCount) ? 0 : i + 1;
    float f = at - float(i);
    vec4 a = texelFetch(spine, ivec2(i,0), 0), b = texelFetch(spine, ivec2(j,0), 0);
    vec4 c = texelFetch(spine, ivec2(i,1), 0), e = texelFetch(spine, ivec2(j,1), 0);
    vec2 r = normalize(mix(vec2(cos(a.w),-sin(a.w)), vec2(cos(b.w),-sin(b.w)), f));
    return Station(mix(a.xyz,b.xyz,f), r, mix(c.x,e.x,f), mix(c.y,e.y,f), mix(c.w,e.w,f));
  }
`
