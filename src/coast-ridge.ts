import { Data3DTexture, LinearFilter, RGFormat } from 'three'
import { elevation } from './elevation'
import { coastline } from './terrain-hydrography'
import type { Track } from './types'

type Coast = { track: Pick<Track,'lat'|'lon'>, shoreline: (x: number) => number }

// A common grid on the Sæbólsvík strand, independent of the origin of the
// race. Each texel stores sin(apparent height) and the range in metres.
// The depth planes follow the curved waterline and crowd towards the wash.
const centre = -23.698
const bearings = 139, sections = 23, layers = 7
const spacing = 84, depthStep = 19
const halfWidth = spacing * (sections-1) / 2
const range = 5600
const fan = Math.PI * 1.5
const northLimit = Math.max(...coastline.map(point => point[1]))
let pixels: Uint8Array<ArrayBuffer> | undefined

function survey(land: Coast, origin: number) {
  const data = new Uint8Array(bearings * sections * layers * 2)
  const east = new Float64Array(bearings), north = new Float64Array(bearings)
  for (let i=0; i<bearings; i++) {
    const angle = (i/(bearings-1) - .5) * fan
    east[i] = -Math.sin(angle)/45400
    north[i] = -Math.cos(angle)/111500
  }
  for (let j=0; j<sections; j++) {
    const offset = j * spacing - halfWidth
    const waterline = land.shoreline(origin + offset)
    const lon = centre + offset/45400
    for (let k=0; k<layers; k++) {
      const lat = land.track.lat + (depthStep*k*(k+1) - waterline)/111500
      for (let i=0; i<bearings; i++) {
        const dx = east[i], dy = north[i]
        let slope = 0, distance = range
        // Skip the low foreshore. Increase the step with range, then
        // split the two intervals either side of the highest sample.
        const growth = .133, step = 27
        for (let r=140; r<=range; r=r*(1+growth)+step) {
          const la = lat + r*dy
          // Stop at the northernmost headland in the rendered coastline.
          // Terrain on the opposite shore of the fjord is outside the scene.
          if (la > northLimit && dy >= 0) break
          const h = elevation(la,lon+r*dx)
          if (h > 6 && h > r*slope) {
            slope = h/r
            distance = r
          }
        }
        if (slope > 0) {
          const near = Math.max(140,(distance-step*.5)/(1+growth*.5))
          const far = Math.min(range,distance*(1+growth*.5)+step*.5)
          const h0 = elevation(lat+near*dy,lon+near*dx)
          if (h0>6 && h0>near*slope) { slope=h0/near; distance=near }
          const h1 = elevation(lat+far*dy,lon+far*dx)
          if (h1>6 && h1>far*slope) { slope=h1/far; distance=far }
        }
        const p = 2 * (i + bearings*(j + sections*k))
        data[p] = Math.round(255*slope/Math.sqrt(1 + slope*slope))
        data[p+1] = Math.round(255*distance/range)
      }
    }
  }
  return data
}

export function coastRidge(land: Coast) {
  const origin = (centre - land.track.lon)*45400
  // Cache only the immutable CPU survey. Scene disposal can release the
  // sampler and its source independently of future races and tours.
  pixels ??= survey(land,origin)
  const map = new Data3DTexture(pixels.slice(),bearings,sections,layers)
  map.format = RGFormat
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return {coastMap:{value:map},coastOrigin:{value:origin}}
}

export const coastRidgeGLSL = /* glsl */`
  uniform highp sampler3D coastMap;
  uniform float coastOrigin;
  vec2 seaRidge(float x, float offshore, vec2 bearing) {
    // Centre the fan inland. The atan seam is out at sea, beyond both
    // ends. The first and last samples are addressed at texel centres.
    float u = (x - coastOrigin) / ${spacing}.;
    if (abs(u) >= ${halfWidth/spacing}. || offshore >= ${depthStep*layers*(layers-1)}.
        || dot(bearing,bearing) < 1.e-8) return vec2(0.,${range}.);
    float a = atan(-bearing.x,bearing.y) / ${fan};
    float depth = sqrt(.25 + max(0.,offshore) / ${depthStep}.) - .5;
    vec3 uvw = vec3(.5 + a * ${(bearings-1)/bearings},
                    .5 + u / ${sections}., (.5 + depth) / ${layers}.);
    vec2 ridge = textureLod(coastMap,uvw,0.).rg;
    float weight = (1. - smoothstep(.454,.5,abs(a)))
                 * (1. - smoothstep(${halfWidth/spacing - 2}.,${halfWidth/spacing}.,abs(u)))
                 * (1. - smoothstep(${layers - 1.5},${layers - 1}.,depth));
    return vec2(ridge.r * weight, ridge.g * ${range}.);
  }
`
