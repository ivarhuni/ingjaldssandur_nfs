import * as THREE from 'three'
import { airstrip, airstripFrame } from './airstrip'
import { descentDrivesGLSL } from './descent-drives'
import { drain, type Steps } from './steps'
import { surveyRoads } from './tracks'

// One metre per texel for the road and spur. The valley-wide pasture
// treatment in hayfields.ts uses its own fixed geographic origin.
const width = 512, height = 1536
const left = -256, south = -256
let pixels: Uint8Array<ArrayBuffer> | undefined
let descentPixels: Uint8Array<ArrayBuffer> | undefined

type Point = { along: number, lateral: number }
export type FieldFrame = ReturnType<typeof airstripFrame> & { continuation?: Point }

const frame = airstripFrame(airstrip)
const [road624, farmLane] = surveyRoads.slice(0,2).map(path =>
  path.map(([lon,lat]) => frame.project((lon-airstrip.lon)*45400,(airstrip.lat-lat)*111500)))

// The same profile that tints the ground keeps roadside clutter off the lane.
/** The painted lanes ahead of the ground that reads them. */
export function* fieldSteps({ continuation }: FieldFrame): Steps<void> {
  if (continuation) descentPixels ??= yield* paint(continuation)
  else pixels ??= yield* paint()
}

export function onAirfieldRoad(runway: FieldFrame, x: number, z: number) {
  const {lateral,along} = runway.project(x,z)
  const u = Math.floor(lateral) - left, v = Math.floor(along) - south
  if (u < 0 || u >= width || v < 0 || v >= height) return false
  return fieldPixels(runway)[v * width + u] > 38
}

function fieldPixels({ continuation }: FieldFrame) {
  if (continuation) return descentPixels ??= drain(paint(continuation))
  return pixels ??= drain(paint())
}

function* paint(continuation?: Point): Steps<Uint8Array<ArrayBuffer>> {
  const data = new Uint8Array(width * height)
  const offset = (x: number, y: number) => (y - south) * width + x - left
  // Sample short overlapping discs rather than scanning a segment's whole
  // bounding rectangle. Store a distance ramp so the shader can roughen it.
  function stroke(a: Point, b: Point, radius: number) {
    const dx = b.lateral - a.lateral, dy = b.along - a.along
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 2))
    for (let i = 0; i <= steps; i++) {
      const u = a.lateral + dx * (i / steps) - .5
      const v = a.along + dy * (i / steps) - .5
      const top = Math.min(south + height - 1, v + radius)
      const right = Math.min(left + width - 1, u + radius)
      for (let y = Math.max(south, Math.ceil(v - radius)); y <= top; y++) {
        for (let x = Math.max(left, Math.ceil(u - radius)); x <= right; x++) {
          const distance = Math.sqrt((x-u)**2 + (y-v)**2) / radius
          if (distance > 1) continue
          const j = offset(x,y)
          data[j] = Math.max(data[j], 255 * (1-distance))
        }
      }
    }
  }

  // IS 50V vectors already used by the course atlas. Blend the ends of
  // the Ástún spur into the apron and the yard at the two red roofs.
  const joinedLane = [{lateral:-16,along:farmLane[0].along}, ...farmLane]
  // The stage already has a full road mesh. Keep only the continuation
  // beyond the runout and the farm access in the painted scenery layer.
  const main = continuation ? [continuation, ...road624.filter(p => p.along > continuation.along)] : road624
  for (const [index, line] of [main, joinedLane].entries()) {
    for (let i = 1; i < line.length; i++) {
      if (i % 4 === 0) yield
      const a = line[i-1], b = line[i]
      if (Math.max(a.along,b.along) < south || Math.min(a.along,b.along) > south + height) continue
      stroke(a,b,index===0?5.7:3.9)
    }
  }
  stroke(farmLane[farmLane.length-1], {lateral:-178,along:18},4.3)
  stroke({lateral:-178,along:18}, {lateral:-184,along:11},12)
  return data
}

export function fieldTexture(runway: FieldFrame = frame) {
  const map = new THREE.DataTexture(fieldPixels(runway), width, height, THREE.RedFormat)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export const airfieldGLSL = /* glsl */`
  uniform sampler2D farms;
  ${descentDrivesGLSL}
  vec3 farmland(vec3 col, vec3 gravel, float along, float lateral,
                vec4 broad, vec4 mottle, vec4 turf, vec4 grit) {
    vec2 pos = vec2(lateral,along);
    vec2 st = (pos - vec2(${left}.,${south}.)) / vec2(${width}.,${height}.);
    vec2 dx = dFdx(st), dy = dFdy(st);
    if (abs(lateral) < 256. && along > -256. && along < 1280.) {
      float edge = 1. - smoothstep(180.,256.,abs(lateral));
      float crop = edge * smoothstep(-148.,6.,along) * (1. - smoothstep(724.,825.,along));
      float ramp = edge * smoothstep(-256.,-139.,along) * (1. - smoothstep(1032.,1280.,along));
      float noise = mottle.g - .43 + .46 * (turf.r - .5);
      float profile = textureGrad(farms, st + vec2(.00089,.00043) * noise, dx, dy).r;
      // Gravel and dry straw intermittently show through east of the strip.
      float scrub = smoothstep(8.,38.,lateral) * (1. - smoothstep(54.,142.,lateral))
                  * smoothstep(65.,205.,along) * (1. - smoothstep(480.,594.,along));
      float bare = smoothstep(.21,.77,broad.r + noise);
      float intact = smoothstep(.6,2.7,coverage.y) * smoothstep(.95,4.2,coverage.z);
      #if defined(HIGH_PASTURE) && !defined(WINTER)
        // Fescue encroaches on the bare gravel in small pockets beyond
        // the runway. Keep both the graded apron and the lane untouched.
        float rough = smoothstep(20.,33.,abs(lateral)) * crop * intact * (1.-smoothstep(.05,.26,profile));
        rough *= 1.-smoothstep(90000.,360000.,dot(point-cameraPosition,point-cameraPosition));
        float tufts = smoothstep(.19,.76,mottle.a + .55*(mottle.r-.5) + .49*(turf.r-.5));
        float sod = rough * (.14+.74*tufts);
        bare *= 1.-.54*sod;
        col *= 1.+rough*vec3(.29,.26,.16)*(tufts-.53);
      #endif
      col = mix(col,gravel * vec3(1.13,1.01,.78),scrub * bare * crop * intact * .88);
      float road = profile + noise * .083 + .053 * (grit.a - .5);
      vec3 stone = gravel * (1.08 + .33 * noise + .44 * (grit.b - .5));
      stone *= 1. - .16 * (1. - smoothstep(.05,.2,abs(road - .78)));
      float crossing = smoothstep(.6,2.7,coverage.y);
      col *= 1. - .22 * ramp * smoothstep(.08,.31,road) * crossing;
      col = mix(col,stone, smoothstep(.39,.575,road) * ramp * crossing);
    }
    #ifdef DESCENT
      col = farmDrives(col, gravel, mottle, turf, grit);
    #endif
    return col;
  }
`
