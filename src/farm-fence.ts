import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Frame } from './farm-kit'
import { drain, type Steps } from './steps'
import { wired } from './farm-netting'

// Split timber, cut slightly across the grain. The lower course darkens
// towards the ground. The buried end does not need a closing face.
export function fencePost(): T.BufferGeometry {
  const vertices: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const corners = [[-.5,-.48],[-.47,.5],[.48,.49],[.5,-.5]]
  const crown = [.472,.496,.5,.476]
  for (let face = 0; face < 4; face++) {
    const first = vertices.length/3
    for (let k = 0; k < 2; k++) for (let side = 0; side < 2; side++) {
      const i = (face+side)%4
      const [x,z] = corners[i]
      const h = k ? crown[i] : -.5
      const taper = k ? .96 : 1
      vertices.push(x*taper,h,z*taper)
      uv.push((face+side)/4,h+.5)
      if (k) colors.push(1.09,1.09,1.07)
      else colors.push(.5,.56,.37)
    }
    indices.push(first,first+1,first+2,first+2,first+1,first+3)
  }
  const top = vertices.length/3
  corners.forEach(([x,z],i) => {
    vertices.push(x*.96,crown[i],z*.96)
    colors.push(1.06,.98,.88)
    uv.push(.5+.21*x,.78+.12*z)
  })
  indices.push(top,top+1,top+2,top,top+2,top+3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}

// A single narrow tile wraps the four faces. Grain sweeps around a knot,
// splits near the exposed end and picks up a dark stain at soil level.
// Mipmaps integrate the narrowest grooves into the silvered wood at speed.
const width = 128, height = 192
let wood: Uint8Array<ArrayBuffer> | undefined
function* timber(): Steps<Uint8Array<ArrayBuffer>> {
  const pixels = new Uint8Array(width * height * 4)
  let state = 0x6f7272
  const random = () => (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    if (i === 0 && j % 16 === 0) yield
    const k = (j * width + i) * 4
    const face = Math.floor(i/32), u = (i%32 + .5)/32, v = (j+.5)/height
    const dx = u - (.33 + .24*Math.sin(face*1.66))
    const dy = v - (.55 + .21*Math.cos(4*face))
    const ring = Math.sqrt(dx*dx*22 + dy*dy*830)
    const knot = Math.max(0,1 - .49*ring)
    const line = i + .83*Math.sin(v*16 + face*8) + 8*dx*knot
    const fibre = Math.sin(line*1.85) + .67*Math.cos(line*4.46) + .26*Math.sin(i*12.67 + v*33)
    const grain = .79 + .092*fibre + .085*Math.sin(line*.68) + .13*(random()-.5)
    const split = Math.max(0,1 - Math.abs(u-.63-.013*Math.sin(v*46+face))*28)
    const fissure = split * T.MathUtils.smoothstep(v,.73+.1*Math.sin(face*5),.93)
    const foot = 1 - T.MathUtils.smoothstep(v,.14,.36+.04*fibre)
    const patina = grain - .46*fissure - knot*(.21 + .16*Math.cos(ring*13)) - .36*foot
    // Bake the contact gradient so each upright needs four side quads.
    const shade = .03 + .97*Math.min(1,v/.36)**.78
    const value = Math.max(.04,Math.min(.99,patina))*shade*255
    pixels[k] = value
    pixels[k+1] = value*(1-.07*foot)
    pixels[k+2] = value*(1-.32*foot-.09*knot)
    pixels[k+3] = 255
  }
  return pixels
}
export function* timberSteps(): Steps<void> { wood ??= yield* timber() }
export function fenceTimber(): T.DataTexture {
  const map = new T.DataTexture(wood ??= drain(timber()),width,height)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Adjacent frames can have different elevations or headings on a curved road.
function link(a: Frame, b: Frame, color: number, size: number) {
  a.kit.world.beam(color, a.origin.toArray(), b.origin.toArray(), size)
}

function weather(p: Frame) {
  return Math.sin(p.origin.x*1.859 + p.origin.z*3.19)
}

// The two substantial uprights, pale mesh and zig-zag brace follow the
// marsh view in docs/brekka-reference.md. Keep both ends on their own grade.
function sheepGate(p: Frame, prev: Frame) {
  const inset = Math.min(.2,.184 / prev.origin.distanceTo(p.origin))
  function point(t: number, h: number) {
    const q = prev.at(0,0,0)
    q.origin.lerp(p.origin,t)
    q.origin.y += h
    return q
  }
  const iron = 0xabbcc0
  // The gate is discovered one station after the first post was batched.
  // Give the hinge end a wider timber jacket around that smaller upright.
  prev.shape('post',0xd4d3c7,0,.49,0,.22,1.74,.22)
  for (const t of [inset,1-inset]) link(point(t,.17),point(t,1.19),iron,.067)
  for (let i = 0; i <= 6; ++i) {
    const h = .17 + i*.17
    const rail = i === 0 || i === 6
    link(point(inset,h),point(1-inset,h),rail ? iron : 0xaeb7b5,rail ? .063 : .023)
  }
  for (let i = 1; i <= 4; i++) {
    const t = inset + i*(1-2*inset)/5
    link(point(t,.17),point(t,1.19),0x9ca7a8,.02)
  }
  let a = point(inset,.17)
  for (let i = 1; i <= 3; ++i) {
    const b = point(inset + i*(1-2*inset)/3,i%2 ? 1.19 : .17)
    link(a,b,0xc7cfcc,.053)
    a = b
  }
  for (const h of [.28,1.08]) link(point(0,h),point(inset,h),0x66655b,.082)
  link(point(1-inset,.91),point(1,.91),0x717974,.072)
  prev.shade(.71,.63,.58)
  p.shade(.71,.63,.58)
}

export function fence(p: Frame, prev: Frame | null, gate: boolean): void {
  if (wired(p, prev, gate)) return
  // Fixed world-space variation. A slight lean stays well inside the post
  // radius so tension wire always enters the wood at both ends.
  const wear = weather(p)
  const tilt = Math.sin(p.origin.x*3.12 - p.origin.z*2.38)
  if (gate) p.shape('post',0xd8d9cb,0,.49,0,.22,1.85,.22)
  else {
    const w = .12 + .005*tilt
    const tint = wear > .55 ? 0xd2d2c6 : wear < -.42 ? 0xb9b7ac : 0xc5c3b1
    p.at(0,0,0,wear*.094).shape('post',tint,0,.49,0,w,1.445+.085*wear,w,.017*tilt,.014*wear)
  }
  if (!prev) return
  if (gate) sheepGate(p,prev)
  else {
    const start = .016*weather(prev), end = .016*wear
    for (const h of [.39,.72,1.055]) link(prev.at(0,h+start,0),p.at(0,h+end,0),0x777972,.024)
  }
}
