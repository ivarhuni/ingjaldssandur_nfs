import { plots } from './hay-plots'

// Cut hay in rows. A mower lays the grass flat, a rake turns it into long low
// ridges two passes apart, and the baler follows them. In the fields that were
// cut last the hay still lies there: the meadow (meadow.ts) piles its blades
// into ridges on these lines, and dry bales stand on them where the baler let
// them go. The lines follow the painted passes of the mower (hayfields.ts).

/** Metres from ridge to ridge, half the breadth of one, and how closely a field was cut to have them. */
export const rowSpacing = 7.4, rowHalf = .85, freshlyCut = .795

/** How high the hay lies, 0 to 1. p is a place in the plots' own metres, tile what their texture says there, edge the metres to the edge of the field. */
export const rowsGLSL = /* glsl */`
  // x how high it lies, y metres from the middle of the ridge. way is the mower's heading, cut how closely the field was cut, rough some noise round .5.
  vec2 hayRidge(vec2 p, float way, float cut, float edge, float rough) {
    vec2 across = vec2(-sin(way),cos(way)), along = vec2(cos(way),sin(way));
    if (cut < ${freshlyCut.toFixed(3)}) return vec2(0.);
    float pass = dot(p,across) / ${rowSpacing.toFixed(2)}, run = dot(p,along);
    float side = (fract(pass) - .5) * ${rowSpacing.toFixed(2)}, off = abs(side) - .30*sin(run*.61 + 9.*floor(pass)) * sin(run*.23);
    // The rake lifts now and then, and nothing lies on the headland.
    float gap = smoothstep(.93,.97,sin(run*.071 + 2.4*floor(pass)));
    return vec2((1. - smoothstep(${(rowHalf * .35).toFixed(3)},${rowHalf.toFixed(3)},abs(off) + .5*(rough-.5))) * smoothstep(6.,8.5,edge) * (1. - gap),side);
  }
  float hayRow(vec2 p, vec2 heading, float edge, vec4 broad, vec4 mottle) { return hayRidge(p,(floor(heading.x*255.+.5)/127.-.5)*3.14159265,heading.y,edge,mottle.r).x; }
`

const rings = plots.filter(([, , , cut]) => Math.round(cut * 255) / 255 >= freshlyCut).map(([name, [dx, dz], , , ring]) => {
  // The texture keeps the heading in half degrees, and so does this.
  const way = (Math.round((Math.atan2(dz, dx) / Math.PI + .5) * 127) / 127 - .5) * Math.PI
  return { name, way, ring, x0: Math.min(...ring.map(p => p[0])), x1: Math.max(...ring.map(p => p[0])), z0: Math.min(...ring.map(p => p[1])), z1: Math.max(...ring.map(p => p[1])) }
})
export type Row = { /** The field it lies in. */ field: number, /** Which row. */ row: number, /** Metres along it. */ along: number, /** Direction of the row, as an angle from +x towards +z. */ way: number, /** The nearest place on its middle, in the plots' metres. */ x: number, z: number }

/** The row of hay nearest to a place in the plots' own metres, when it lies in a field that has them and is a few metres from its edge. */
export function rowNear(x: number, z: number, margin = 8.5): Row | undefined {
  for (const [field, { way, ring, x0, x1, z0, z1 }] of rings.entries()) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue
    const ax = -Math.sin(way), az = Math.cos(way), row = Math.floor((x * ax + z * az) / rowSpacing), off = (row + .5) * rowSpacing - x * ax - z * az
    const px = x + ax * off, pz = z + az * off
    let inside = false, gap = Infinity
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ux, uz] = ring[i], [vx, vz] = ring[j], ex = vx - ux, ez = vz - uz
      if (uz > pz !== vz > pz && px < ex * (pz - uz) / ez + ux) inside = !inside
      const t = Math.min(1, Math.max(0, ((px - ux) * ex + (pz - uz) * ez) / (ex * ex + ez * ez)))
      gap = Math.min(gap, Math.hypot(px - ux - t * ex, pz - uz - t * ez))
    }
    if (inside && gap > margin) return { field, row, along: px * Math.cos(way) + pz * Math.sin(way), way, x: px, z: pz }
  }
}
