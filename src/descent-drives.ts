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

function driveBlock({ points, bounds, halfWidth }: ReturnType<typeof drive>) {
  const vec = (v: number[]) => `vec2(${v[0].toFixed(3)},${v[1].toFixed(3)})`
  // Emit constants so the compiler can fold segment directions and lengths.
  // The two boxes are disjoint. Only fragments near a drive project onto it.
  return /* glsl */`if (all(greaterThan(p,${vec(bounds.map(b => b[0]))})) &&
          all(lessThan(p,${vec(bounds.map(b => b[1]))}))) {
        width = ${halfWidth.toFixed(2)};
        ${points.slice(1).map((b,i) =>
          `nearest = nearerDrive(nearest,p,${vec(points[i])},${vec(b)});`).join('\n        ')}
      }`
}

export const descentDrivesGLSL = /* glsl */`
  #ifdef DESCENT
    // Reuse this fragment's filtered tyre wear in the winter snow pass.
    float driveWear = 0.;
    vec2 nearerDrive(vec2 best, vec2 p, vec2 a, vec2 b) {
      vec2 delta = b-a;
      vec2 q = p-a;
      vec2 v = q - delta * clamp(dot(q,delta)/dot(delta,delta),0.,1.);
      return dot(v,v) < dot(best,best) ? v : best;
    }
    vec3 farmDrives(vec3 col, vec3 stone, vec4 mottle, vec4 turf, vec4 grit) {
      vec2 p = point.xz;
      vec2 dx = dFdx(p), dy = dFdy(p);
      vec2 nearest = vec2(6.);
      float width = 0.;
      ${descentDrives.map(driveBlock).join(' else ')} else return col;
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
