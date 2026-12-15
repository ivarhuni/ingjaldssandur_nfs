import { brekkaSurface } from './brekka-glass'
import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'

// Keep the hipped roof the same spring green across the close skin and
// the simpler farm silhouette. Cool reflected sky lifts the blue channel.
export const brekkaGreen = 0x6dad68

interface Opening {
  x: number
  y: number
  width: number
  height: number
  doorPaint?: number
}

export function brekkaDetail(p: Frame, width: number, depth: number, h: number, rise: number) {
  const surface = brekkaSurface(p.kit)
  const { quad, glass, step, finish } = farmFinish(p, surface)
  const a = (width + .46) / 2, b = (depth + .46) / 2, ridge = b * .43
  for (const yaw of [0, Math.PI, -Math.PI / 2, Math.PI / 2]) {
    const side = Math.abs(yaw) === Math.PI / 2
    const f = p.at(0,0,0,yaw)
    const x = (side ? depth : width) / 2 + .085, z = (side ? width : depth) / 2 + .085
    const u = x + .008, v = z + .008
    quad(f, 0x8d999a, [3, 0, 0, 0],
      [-u,-.45,v,-u,-.45], [u,-.45,v,u,-.45], [u,.30,v,u,.30], [-u,.30,v,-u,.30])
    const span = side ? b : a, end = side ? a : b
    const crown = side ? ridge : .01 * a, top = side ? .01 * a : ridge
    const low = h + .014, high = low + rise
    quad(f, brekkaGreen, [1, span / (side ? 12 : 6), 0, 0],
      [-span,low,end,-span,0], [span,low,end,span,0], [crown,high,top,crown,4], [-crown,high,top,-crown,4])
  }

  // Each floor has its own irregular spacing. Cut real holes in the painted
  // render and measure the shade and runoff from the same opening as the glass.
  function wall(f: Frame, span: number, upper: boolean, openings: Opening[]) {
    const z = .085, edge = span / 2 + z
    const bottom = upper ? 2.85 : .30, top = upper ? h - .31 : 2.85
    openings.sort((a,b) => a.x - b.x)
    let left = -edge
    for (const [i, {x,y,width,height,doorPaint}] of openings.entries()) {
      const next = openings[i+1]
      const l = x - width / 2, r = x + width / 2
      const right = next ? (r + next.x - next.width / 2) / 2 : edge
      function panel(a: number, b: number, low: number, high: number) {
        quad(f, 0xf3f6f1, [4, y-h, width/2+.09, height/2+.09],
          [a,low,z,a-x,low-h], [b,low,z,b-x,low-h],
          [b,high,z,b-x,high-h], [a,high,z,a-x,high-h])
      }
      panel(left, l, bottom, top)
      if (doorPaint && surface.paint) {
        // The concrete step hides the narrow strip of plaster below an
        // entrance. Use those two triangles on the recessed door instead.
        const u = (width-.04)/2, v = (height-.025)/2, face = .032
        quad(f, doorPaint, [9,u,v,1.67-y],
          [x-u,y-v,face,-u,-v], [x+u,y-v,face,u,-v],
          [x+u,y+v,face,u,v], [x-u,y+v,face,-u,v])
      } else panel(l, r, bottom, y - height/2)
      panel(l, r, y + height/2, top)
      panel(r, right, bottom, top)
      left = right
    }
  }

  // The sea stair is painted white right across the treads. Keep the same
  // rain response as the grey stoops, with UVs running from wall to cheek.
  function paintedTread(f: Frame, left: number, right: number, level: number) {
    const y = level + .004, inner = .85, outer = -.61
    quad(f, 0xf3f6f1, [3, 1, 0, 0],
      [left,y,inner,left,0], [right,y,inner,right,0],
      [right,y,outer,right,inner-outer], [left,y,outer,left,inner-outer])
  }

  return { wall, glass, step, paintedTread, finish: () => finish('Brekka · white cladding, green hip and glazing') }
}
