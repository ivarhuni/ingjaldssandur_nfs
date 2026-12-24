import { road624 } from './road-624'
import { surveyRoads } from './tracks'

// IS 50V Samgöngur 85518 and 89581. Reuse the atlas lines in the stage's
// east/south frame. Width, wheel wear and ragged shoulders are estimates.
function drive(index: number, halfWidth: number) {
  const points = surveyRoads[index].map(([lon, lat]) =>
    [(lon-road624.lon)*45400, (road624.lat-lat)*111500])
  const bounds = [0,1].map(axis => {
    const values = points.map(p => p[axis])
    return [Math.min(...values)-5, Math.max(...values)+5]
  })
  return { points, bounds, halfWidth }
}

export const descentDrives = [drive(4,1.75),drive(6,1.90)]

// The farm lane "Brekka" (OSM way 279195942, highway=service, 16 nodes,
// 525 m, fetched 18 Dec 2026): from 624 north of the bridge, round the
// home field and up the bank to Hlaða's south doors. IS 50V carries the
// same lane only at 5 m (surveyRoads[2]). Its width is an estimate. It is
// painted, not routed: the Christmas and roam spurs keep the drives above.
const brekkaNodes: readonly [lat: number, lon: number][] = [
  [66.0322585,-23.6797269], [66.033655,-23.679035], [66.0337703,-23.6790587],
  [66.0347668,-23.6797593], [66.0348148,-23.6798558], [66.0348278,-23.6800168],
  [66.0348214,-23.6802786], [66.0347717,-23.6825707], [66.0347369,-23.6827209],
  [66.034643,-23.6829258], [66.034428,-23.6834357], [66.0343888,-23.6835678],
  [66.0343757,-23.6836796], [66.0343874,-23.6838438], [66.0344515,-23.683951],
  [66.0346561,-23.6840549],
]
export const brekkaLane = (() => {
  const points = brekkaNodes.map(([lat, lon]) =>
    [(lon-road624.lon)*45400, (road624.lat-lat)*111500])
  const bounds = [0,1].map(axis => {
    const values = points.map(p => p[axis])
    return [Math.min(...values)-5, Math.max(...values)+5]
  })
  return { points, bounds, halfWidth: 1.5 }
})()

// Keep grass and plants off the painted lane, margin metres past its edge.
export function onBrekkaLane(x: number, z: number, margin = 0) {
  const { points, bounds, halfWidth } = brekkaLane
  if (x < bounds[0][0] || x > bounds[0][1] || z < bounds[1][0] || z > bounds[1][1]) return false
  const reach = (halfWidth + margin) ** 2
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i-1], dx = points[i][0] - ax, dz = points[i][1] - az
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < reach) return true
  }
  return false
}

function driveBlock({ points, bounds, halfWidth }: ReturnType<typeof drive>) {
  const vec = (v: number[]) => `vec2(${v[0].toFixed(3)},${v[1].toFixed(3)})`
  // Emit constants so the compiler can fold segment directions and lengths.
  // The two drive boxes are disjoint. The Brekka lane's box overlaps the
  // first one only south of x 69, where the lane has no segment, so it is
  // tested last. Only fragments near a drive project onto it.
  return /* glsl */`if (all(greaterThan(p,${vec(bounds.map(b => b[0]))})) &&
          all(lessThan(p,${vec(bounds.map(b => b[1]))}))) {
        width = ${halfWidth.toFixed(2)};
        ${points.slice(1).map((b,i) =>
          `nearest = nearerDrive(nearest,p,${vec(points[i])},${vec(b)});`).join('\n        ')}
      }`
}

const nearerDrive = /* glsl */`
    vec2 nearerDrive(vec2 best, vec2 p, vec2 a, vec2 b) {
      vec2 delta = b-a;
      vec2 q = p-a;
      vec2 v = q - delta * clamp(dot(q,delta)/dot(delta,delta),0.,1.);
      return dot(v,v) < dot(best,best) ? v : best;
    }
`
const driveBlocks = [...descentDrives, brekkaLane].map(driveBlock).join(' else ')

/** The farm drives along 624 for a shader: metres from the middle, and half the width. */
export const driveAtGLSL = nearerDrive + /* glsl */`
    vec2 driveAt(vec2 p) {
      vec2 nearest = vec2(6.);
      float width = 0.;
      ${driveBlocks}
      return vec2(length(nearest),width);
    }
`

export const descentDrivesGLSL = /* glsl */`
  #ifdef DESCENT
    // Reuse this fragment's filtered tyre wear in the winter snow pass.
    float driveWear = 0.;
    ${nearerDrive}
    vec3 farmDrives(vec3 col, vec3 stone, vec4 mottle, vec4 turf, vec4 grit) {
      vec2 p = point.xz;
      vec2 dx = dFdx(p), dy = dFdy(p);
      vec2 nearest = vec2(6.);
      float width = 0.;
      ${driveBlocks} else return col;
      float d = length(nearest);
      if (d > 4.) return col;

      // Filter across the wheel tracks. Looking down the lane, a long
      // footprint along it should still leave both worn strips visible.
      vec2 n = nearest / max(.001,d);
      float px = abs(dot(dx,n)) + abs(dot(dy,n));
      float grain = .54*(turf.r-.5) + .36*(grit.b-.5) + .36*(mottle.g-.43);
      float spread = min(1.35,.48 + .4*px);
      float edge = (1.-smoothstep(width-spread,width+spread,d+.67*grain)) * (1.-smoothstep(3.,9.,px));
      float rut = (1.-smoothstep(.06,.42,abs(d-.79+.16*grain))) * (1.-smoothstep(.14,.77,px));
      float crown = (1.-smoothstep(.05,.52,d)) * (1.-smoothstep(.37,1.1,px));
      vec3 gravel = stone * (1.02 + .53*grain + .26*(grit.a-.5) - .16*rut);
      // Keep the road mesh and the inner lip of its existing shoulder.
      float join = smoothstep(.02,.82,coverage.y);
      driveWear = edge * join * (.37 + .45*rut - .23*crown);
      return mix(col,gravel,edge * join * (.96-.26*crown));
    }
  #endif
`
