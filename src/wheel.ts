import { fastNormals } from './fast-normals'
import { vehicleDetail } from './vehicle-detail'
import { activeGraphics } from './graphics'
import * as THREE from 'three'
import type { Car, Tune } from './types'
import { buildRoadRim, roadRim, rimColours, rimVars, rimFragment, rimHeat, shutterSpeed, type RoadRim } from './road-rims'
import { tractorMarkings } from './tractor-markings'
import { DiscBrake, brakeVars, brakeVertex, brakeFragment, type BrakeAxle } from './brakes'

const tau = 2 * Math.PI
type Point = [number, number, number]
type Quad = [Point, Point, Point, Point]
type WheelParts = Pick<Tune, 'rim'|'finish'|'tyres'>
type Colours = typeof rimColours[keyof typeof rimColours]

// Positions are in units of half-width along X and radius along Y/Z. Building
// directly into one indexed buffer per finish keeps the entire wheel at 3 draws.
function polar(x: number, r: number, a: number): Point {
  return [x, r * Math.cos(a), r * Math.sin(a)]
}

export type WheelFinish = Pick<Finish, 'band'|'disc'|'quad'|'sweep'|'sector'>
type WheelSection = { first:number, start:number, n:number, end?:number, stamp?:boolean }
const wheelSections = new WeakMap<THREE.BufferGeometry, WheelSection[]>()

// Sample rings around the axle instead of welding nearby vertices across
// the dish. Keep the vents separate from their rims and the red pinstripe.
export function tractorIndices(g: THREE.BufferGeometry, rear:boolean) {
  const sections=wheelSections.get(g)
  const index=g.index
  if (!sections || !index) return
  const fixed=new Uint8Array(g.attributes.position.count)
  const next:number[]=[]
  let i=0
  const copy=(end:number)=>{while(i<end) next.push(index.getX(i++))}
  for (const {first,start,n,end,stamp} of sections) {
    copy(first)
    if (end !== undefined) {
      // Keep the fastener head, omitting the sub-pixel barrel wall.
      const sides=n>12 ? Math.min(n,rear?24:12) : Math.min(n,5)
      const point=(j:number)=>start+Math.round(j*n/sides)
      for(let j=2;j<sides;j++) next.push(start,point(j-1),point(j))
      i=end
    } else {
      // A complete ring stays centred at every angle. Tag whole strips
      // so a wide bevel never stretches between fixed and moving rows.
      // A printed sidewall keeps the duplicate vertex at the UV seam.
      fixed.fill(stamp ? 2 : 1,start,start+2*(n+Number(!!stamp)))
      const skip=n<48 ? 1 : rear ? 2 : 4
      for (let j=0; j<n; j+=skip) {
        const a=start+2*j, b=start+2*(stamp ? j+skip : (j+skip)%n)
        next.push(a,b,b+1,a,b+1,a+1)
      }
      i=first+n*6
    }
  }
  copy(index.count)
  return {indices:next,fixed}
}

class Finish {
  private readonly sections?: WheelSection[]
  constructor(track=false) { if (track) this.sections=[] }
  // Match adjacent rings at higher quality, including rims that ordinarily
  // economise on facets to fit the original low-detail triangle budget.
  private readonly facets = vehicleDetail(0, 48, 64)
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private indices: number[] = []
  private color = new THREE.Color()
  // Road alloys use the spare UV channel to tag rotating spokes and fasteners.
  sweep?: number
  private spread?: Map<Point, number>

  // Label leading and trailing edges before the side faces duplicate them.
  chevron(top: Quad, side: number, spread = 1) {
    this.spread ??= new Map()
    for (let i = 0; i < 4; i++) this.spread.set(top[i], spread * (i === 0 || i === 3 ? -side : side))
  }

  private point(p: Point, tint: number, u = 0, v = 0) {
    this.positions.push(...p)
    const {r, g, b} = this.color.setHex(tint)
    this.colors.push(r, g, b)
    this.uvs.push(this.spread?.get(p) ?? this.sweep ?? u, v)
    return this.positions.length / 3 - 1
  }

  quad([a, b, c, d]: Quad, tint: number) {
    const i = this.point(a, tint)
    this.point(b, tint)
    this.point(c, tint)
    this.point(d, tint)
    this.indices.push(i, i+1, i+2, i, i+2, i+3)
  }

  // A Blender sector indexes vertices within each finish. Shared points blend
  // the highlight along a vane, with a sharp break at each machined bevel.
  sector(points: number[], faces: number[], colours: number[], angle: number) {
    const start = this.positions.length / 3
    const c = Math.cos(angle) * .0001, s = Math.sin(angle) * .0001
    for (let i = 0; i < points.length; i += 4) {
      const y = points[i+1], z = points[i+2]
      this.point([points[i] * .0001, y*c - z*s, z*c + y*s], colours[points[i+3]])
    }
    for (let i = 0; i < faces.length; i += 4) {
      const a = start + faces[i], b = start + faces[i+1]
      const c = start + faces[i+2], d = start + faces[i+3]
      this.indices.push(a,b,c, a,c,d)
    }
  }

  // Each band has shared normals around the circumference, hard creases across
  // the profile. A UV seam lets the tread and sidewall stamps wrap around.
  band(x: number, r: number, endX: number, endR: number, tint: number, n = 40, tread = false, stamp = 0,
       u0 = 0, u1 = 1) {
    const pitches = n
    if (n >= 32 && this.facets) n = this.facets
    const start = this.positions.length / 3
    this.sections?.push({first:this.indices.length,start,n,stamp:stamp!==0})
    for (let j = 0; j < n + Number(tread || stamp !== 0); j++) {
      const a = j * tau / n
      const v = stamp ? .25 - stamp * j / n : tread ? j * pitches / n : j
      const i = this.point(polar(x,r,a), tint, u0, v)
      this.point(polar(endX,endR,a), tint, tread ? u1 : 0, v)
      if (j === n) break
      const k = j+1 === n && !tread && !stamp ? start : i+2
      this.indices.push(i, k, k+1, i, k+1, i+1)
    }
  }

  // Faceted extrusions, used for forked spokes and the opposing rows of lugs.
  block(base: Quad, top: Quad, edge: number, face: number, bevel = edge) {
    this.quad(top, face)
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4
      this.quad([base[i], base[j], top[j], top[i]], i === 0 ? bevel : edge)
    }
  }

  // Close off the inboard end of the wheel, including the gap past the rotor.
  backPlate(x: number, r: number, n: number) {
    n = this.facets || n
    const start = this.positions.length / 3
    const first=this.indices.length
    for (let i = 0; i < n; i++) {
      this.point(polar(x,r,-tau*i/n), 0x252b34)
      if (i >= 2) this.indices.push(start, start+i-1, start+i)
    }
    // The distant mesh is double-sided, so one back plate suffices.
    this.sections?.push({first,start,n:0,end:this.indices.length})
    this.disc(x,0,0,r,0x10131a,n)
  }

  // A radial slope seats drill marks flush on a tapered dish.
  disc(cx: number, r: number, a: number, size: number, tint: number,
       n: number, depth = 0, edge = tint, slope = 0) {
    const first=this.indices.length
    const [,y,z] = polar(cx, r, a)
    const rim = (x: number, i: number): Point => {
      const [,dy,dz] = polar(x, size, a + i * tau / n)
      return [slope ? x + slope * (Math.hypot(y+dy,z+dz)-r) : x, y+dy, z+dz]
    }
    const start = this.positions.length / 3
    for (let i = 0; i < n; i++) {
      this.point(rim(cx,i), tint)
      if (i >= 2) this.indices.push(start, start+i-1, start+i)
    }
    if (depth) {
      for (let i = 0; i < n; i++) {
        this.quad([rim(cx-depth,i), rim(cx-depth,i+1), rim(cx,i+1), rim(cx,i)],edge)
      }
    }
    if (r>0 || n>12) this.sections?.push({first,start,n,end:this.indices.length})
  }

  mesh(name: string, material: THREE.MeshStandardMaterialParameters) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    if (material.map || this.spread || this.sweep !== undefined) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    }
    g.setIndex(this.indices)
    if (this.sections) wheelSections.set(g,this.sections)
    fastNormals(g)
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({vertexColors: true, ...material}))
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

// Reuse immutable pixel data across axles and rivals. Keep a separate
// texture per wheel so its normal scene disposal remains independent.
const treadPixels: Partial<Record<Tune['tyres'], Uint8Array>> = {}
function makePitch(tyres: Tune['tyres'], scale: number, w: number, h: number) {
  const pixels = new Uint8Array(w*h*4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - (w-1)/2) / scale
      const rake = scale === 1 ? Math.round(d*.68) : d*.68
      const slash = (y / scale + rake + (x < w/2 ? 0 : 13)) % 32
      const groove = Math.min(Math.abs(d-10),Math.abs(d-21))
      let value = 255
      if (d <= 30 && tyres === 'gravel') {
        value = groove < 1.5 || slash < 8 ? 36 : slash < 11 || groove < 3 ? 248 : 172
      } else if (d <= 30 && tyres === 'standard') {
        value = groove < 1 || (slash < 4 && d > 3) ? 48 :
          groove < 2 || (slash < 5 && d > 3) ? 255 : 188
      }
      // Fine sipes between tread blocks. Keep the original forty pitches
      // around the wheel regardless of texture density or tessellation.
      if (scale > 1 && groove > 2.5 && d > 3 && d < 29) {
        const cut = Math.abs(slash - 17 - .7 * Math.sin(d))
        if (cut < .68 || (scale === 3 && Math.abs(cut - 5) < .42)) value *= .54
      }
      pixels.set([value,value,value,255], (y*w+x)*4)
    }
  }
  return pixels
}

// A single pitch of the road tire. Recessed channels with a lit leading edge
// are mipmapped so they fade at distance without flickering in the chase view.
function roadTread(tyres: Tune['tyres']) {
  // Keep the rolling tyre program shared. A smooth contact band needs just
  // one white texel, and its UVs never enter the grooved exposure blend.
  if (tyres === 'slick') {
    const map = new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1)
    map.needsUpdate = true
    return map
  }
  const scale = vehicleDetail(1, 2, 3)
  const w = 64 * scale, h = 32 * scale
  let pixels = treadPixels[tyres]
  if (pixels?.length !== w*h*4) pixels = treadPixels[tyres] = makePitch(tyres, scale, w, h)
  const map = new THREE.DataTexture(pixels,w,h)
  map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

function roadWheel(rubber: Finish, alloy: Finish, trim: Finish, tyres: Tune['tyres'], rim?: RoadRim, colour?: Colours) {
  const shoulder = tyres === 'slick' ? .898 : tyres === 'gravel' ? .756 : .82
  rubber.band(-.83,.70, -1,.85, 0x13161c)
  rubber.band(-1,.85, -.94,.955, 0x1c2027)
  rubber.band(-.94,.955, -shoulder,1, 0x242831)
  const depth = vehicleDetail(0, .009, .016)
  if (depth && tyres !== 'slick') {
    // Cut the four drainage channels through the rolling surface. Map the
    // whole section continuously so the painted grooves sit in the valleys.
    const half = tyres === 'gravel' ? 1.5 : 1
    let last = -32, radius = 1
    function section(at: number, next: number) {
      rubber.band(last * shoulder / 32,radius, at * shoulder / 32,next, 0x282c32,40,true,0,
        .5 + last / 64,.5 + at / 64)
      last = at
      radius = next
    }
    for (const at of [-21,-10,10,21]) {
      section(at - half, 1)
      section(at, 1 - depth)
      section(at + half, 1)
    }
    section(32, 1)
  } else rubber.band(-shoulder,1, shoulder,1, 0x282c32, 40, tyres !== 'slick')
  rubber.band(shoulder,1, .94,.955, 0x23272d)
  rubber.band(.94,.955, 1,.89, 0x1b1e25)
  // The two compound markings are moulded into the sidewall, staying legible
  // at speed. All three profiles retain the same axle, bead and rolling radius.
  const stripe = tyres === 'standard' ? .873 : .858
  rubber.band(1,.89, .986,stripe, tyres === 'gravel' ? 0xe3ac4e : tyres === 'slick' ? 0xf1ead6 : 0x33363a)
  const bead = tyres === 'slick' ? .762 : .782
  rubber.band(.986,stripe, .968,bead, 0x191c22)
  rubber.band(.968,bead, .92,.74, tyres === 'slick' ? 0xd8d3c4 : 0x111319)

  // Deep black barrel, diamond-cut outer lip and pinstripe.
  alloy.backPlate(-.83,.70,40)
  alloy.band(.94,.71, -.83,.70, 0x222833)
  if (!rim) {
    // The original split front wheels remain fitted to the drag tractors.
    alloy.band(.92,.753, .974,.74, 0xc4cbd0)
    trim.band(.974,.74, .975,.723,0xffffff)
    alloy.band(.975,.723, .94,.71, 0x697589)
  }
  // Rotor, machined braking tracks and staggered cross drilling.
  alloy.band(.26,.616, .355,.616, 0x414956)
  alloy.band(.355,.616, .362,.595, 0xb4bdc7)
  alloy.band(.362,.595, .362,.39, 0x86909d)
  alloy.band(.362,.39, .39,.353, 0x535c68)
  alloy.disc(.39,0,0,.355,0x303846,24)
  for (let i = 0; i < 20; i++) {
    const a = tau*i/20
    alloy.disc(.364,.548,a,.017,0x171b24,6)
    alloy.disc(.364,.458,a+.075,.015,0x171b24,6)
  }

  if (rim) return buildRoadRim(alloy, trim, rim)
  // Five swept Y spokes. Each leg rises out of a recessed center, with
  // bright milled edges against the graphite faces.
  function spoke(a: number, b: number, r: number, R: number, x: number, X: number,
                 da: number, db: number) {
    const section = (offset: number, width: number): Quad => [
      polar(x+offset,r,a-da*width), polar(X+offset,R,b-db*width),
      polar(X+offset,R,b+db*width), polar(x+offset,r,a+da*width)
    ]
    alloy.block(section(-.15,1.28),section(0,1),colour?.edge ?? 0x222936,colour?.face ?? 0x454e60,colour?.cut ?? 0x778499)
    const [p,q] = section(.003,1)
    const [u,v] = section(.003,.72)
    alloy.quad([p,q,v,u],colour?.cut ?? 0xb8c5d2)
  }
  for (let i = 0; i < 5; i++) {
    const a = tau*i/5
    spoke(a,a+.12,.15,.36,.75,.814,.34,.17)
    for (const fork of [-1,1]) {
      spoke(a+.12+fork*.075,a+.18+fork*.25,.34,.725,.81,.94,.09,.042)
    }
    alloy.disc(.829,.139,a+.6,.031,0xd5dbe0,6,.061,0x4d5967)
  }
  alloy.disc(.778,0,0,.201,0x2c3544,20,.37,0x181d26)
  trim.band(.78,.101,.829,.086,0xffffff,20)
  alloy.disc(.829,0,0,.086,0x151925,20)
  trim.disc(.835,0,0,.052,0xffffff,6)
}

function tractorTyre(rubber: Finish, side: -1|1, tyres: Tune['tyres']) {
  const gravel = tyres === 'gravel'
  rubber.band(-.75,.476, -.94,.708, 0x12151b,tyres === 'slick' ? 40 : 32)
  if (tyres === 'slick') {
    // Broad drag casing. There is no block sweep or chevron imprint.
    rubber.band(-.94,.708, -1,.866, 0x1c2026,40)
    rubber.band(-1,.866, -.965,.966, 0x24272b,40)
    rubber.band(-.965,.966, -.886,1, 0x2a2d30,40)
    rubber.band(-.886,1, .886,1, 0x25282c,40)
    rubber.band(.886,1, .965,.966, 0x2a2d30,40)
    rubber.band(.965,.966, 1,.866, 0x24272b,40)
    rubber.band(1,.866, 1,.834, 0xe5ddc8,40)
    rubber.band(1,.834, .989,.787, 0x14171b,40)
    rubber.band(.989,.787, .985,.774, 0xd8d3c4,40)
    rubber.band(.985,.774, .976,.553, 0x1a1e24,40)
    rubber.band(.976,.553, .91,.486, 0x11141a,40)
    return
  }
  rubber.band(-.94,.708, -.86,.86, 0x21262c,32)
  rubber.band(-.86,.86, .86,.86, 0x12151a,32)
  rubber.band(.86,.86, .959,.743, 0x21242a,32)
  rubber.band(.959,.743, .987,.72, gravel ? 0xe3ac4e : 0x373a3e,32,false,side)
  rubber.band(.987,.72, .994,.609, 0x202327,32,false,side)
  rubber.band(.994,.609, .97,.54, 0x1b1d22,32,false,side)
  rubber.band(.97,.54, .969,.531, 0x36393e,32,false,side)
  rubber.band(.969,.531, .91,.486, 0x11141a,32,false,side)
  const tip = .068
  for (let i = 0; i < 16; i++) {
    for (const s of [-1,1]) {
      const a = tau*(i+(s>0 ? .5 : 0))/16 + tip
      const row = (x: number, inner: number, r: number, R: number, width: number): Quad => {
        const w = s*width
        return [polar(s*inner,r,a-w), polar(s*inner,r,a+w),
                polar(s*x,R,a+.208+w), polar(s*x,R,a+.208-w)]
      }
      const base = row(.933,-.03,.818,.747,.108)
      const lip = row(1,.005,.977,gravel ? .944 : .915,.083)
      const top = row(gravel ? .978 : .925,.032,1,gravel ? .978 : .947,tip)
      rubber.chevron(base,s,.69)
      rubber.chevron(lip,s,.883)
      rubber.chevron(top,s)
      rubber.quad(top,0x37393b)
      for (let j = 0; j < 4; j++) {
        const k = (j+1)%4
        rubber.quad([base[j],base[k],lip[k],lip[j]],j === 2 ? 0x252930 : 0x171b21)
        rubber.quad([lip[j],lip[k],top[k],top[j]],j === 2 ? 0x303337 : 0x424342)
      }
    }
  }
}

function tractorRim(alloy: Finish, trim: Finish, style: Tune['rim'], colour?: Colours) {
  // Rolled bead, red pinstripe, steel dish and relieved wheel centre.
  alloy.backPlate(-.75,.477,32)
  alloy.band(.84,.423, -.75,.477, 0x323842,32)
  alloy.band(.91,.5, 1,.486, colour?.face ?? 0x9aa4ac,32)
  alloy.band(1,.486, 1,.47, colour?.cut ?? 0xe7e9e6,32)
  trim.band(1,.47, .992,.451,0xffffff,32)
  alloy.band(.992,.451, .955,.44, colour?.edge ?? 0x303844,32)
  alloy.band(.955,.44,.965,.424,colour?.cut ?? 0xc2c9c8,32)
  alloy.band(.965,.424,.55,.393,colour?.edge ?? 0x596371,32)
  alloy.band(.55,.393,.56,.371,colour?.cut ?? 0xb2babe,32)
  if (style === 'rally') {
    // Flatten the dish into a perforated plate with a rolled perimeter.
    alloy.band(.56,.371,.795,.356,colour?.cut ?? 0xf3f6f4,32)
    alloy.band(.795,.356,.795,.236,colour?.face ?? 0xe4e5e1,32)
    for (let i = 0; i < 12; i++) {
      alloy.disc(.798,.299,tau*i/12,.049,colour?.edge ?? 0x656a72,7)
      alloy.disc(.802,.299,tau*i/12,.037,0x10141b,7)
    }
  } else if (style === 'mesh') {
    // Crossing webs meet opposite sides of each bolt. Stagger the heights
    // of each pair so the ribs remain separate where their faces cross.
    alloy.band(.56,.371,.73,.236,0x1b222b,32)
    alloy.sweep = 1
    for (let i = 0; i < 8; i++) for (const s of [-1,1]) {
      const a = tau*i/8
      const rib = (x: number, X: number, w: number): Quad => [
        polar(x,.225,a-w), polar(X,.376,a+s*.59-w*.59),
        polar(X,.376,a+s*.59+w*.59), polar(x,.225,a+w)
      ]
      alloy.block(rib(.71,.541,.115),rib(.865+s*.045,.727+s*.045,.081),
        colour?.edge ?? 0x79491c,colour?.face ?? 0xd79e4d,colour?.cut ?? 0xffdf88)
    }
    alloy.sweep = 0
  } else {
    alloy.band(.56,.371,.73,.236,colour?.face ?? 0x777f87,32)
  }
  alloy.band(style === 'rally' ? .795 : .73,.236,.77,.22,colour?.cut ?? 0xe6e8e0,32)
  alloy.disc(.77,0,0,.22,0x343c47,32)
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8
    if (style === 'stock') {
      alloy.disc(.649,.31,a,.054,colour?.cut ?? 0xc3c9c9,10,0,0,-.17/.135)
      alloy.disc(.654,.31,a,.047,0x131a22,10,0,0,-.17/.135)
    }
    alloy.disc(.773,.181,a+tau/16,.038,0x111620,8)
    alloy.disc(.851,.181,a+tau/16,.029,0xeff0ed,6,.082,0x87909c)
  }
  trim.band(.77,.136,.886,.119,0xffffff,24)
  alloy.band(.886,.119,.888,.103,0xc6c9cc,24)
  alloy.disc(.888,0,0,.103,0x161923,24)
  alloy.disc(.962,0,0,.074,0x91969d,8,.075,0x485261)
  trim.disc(.966,0,0,.039,0xffffff,8)
}

// Share one exposure for the two moving finishes. The physical wheel keeps
// its real angle, including in a replay. Ghost meshes use their own material.
interface Exposure {
  spin: THREE.Uniform<number>
  distant?: THREE.Uniform<THREE.Vector3>
  phase?: THREE.Uniform<number>
  brake?: DiscBrake
  tread?: THREE.Uniform<THREE.Vector3>
  road?: { load: THREE.Uniform<number>, rim: RoadRim }
}
const exposures = new WeakMap<THREE.Group, Exposure>()

// Every wheel on a road shell shares one rolling radius. Let the distant
// mesh follow its own near model's angle, speed and filtered phase without
// giving it a second clock or teaching it how to handle replay and reset.
export function roadWheelMotion(wheel: THREE.Group) {
  const state = exposures.get(wheel)
  if (!state?.road || !state.phase || !state.brake) return
  return { spin: state.spin, phase: state.phase, frame: state.brake.frame, load: state.road.load, rim: state.road.rim }
}

export function tractorRoll(wheel: THREE.Group) {
  const state=exposures.get(wheel)
  if (state) return state.distant ??= new THREE.Uniform(new THREE.Vector3(1,0,0))
}

export function setWheelSpeed(wheel: THREE.Group, speedMps: number, radius: number, dt = 0, braking = false, shell?: THREE.Group) {
  const state = exposures.get(wheel)
  if (!state) return
  state.spin.value = Math.abs(speedMps) / radius
  let roll = wheel.rotation.x
  if (state.road) {
    // Change in arch clearance at this upright. The sprung shell moves by
    // at most a few degrees, so the first-order roll/pitch terms suffice.
    const hub = wheel.parent?.position
    const compression = shell && hub ? hub.y - radius - shell.position.y
      - shell.rotation.z * hub.x + shell.rotation.x * hub.z : 0
    state.road.load.value = THREE.MathUtils.clamp(1 + 20 * compression, .56, 1.4)
    // Once the shutter covers the whole disc, only the projected spokes
    // should move. Counter-rotate the three concentric finishes as a unit
    // so the polygon edges of the polished lip don't twinkle. Keep the
    // wheel's real angle for when the individual spokes resolve again.
    const swept = state.spin.value * state.road.rim.count >= shutterSpeed
    const counter = swept ? -roll : 0
    for (const part of wheel.children) if (part.rotation.x !== counter) part.rotation.x = counter
    if (swept) roll = 0
  }
  state.brake?.update(roll, dt, speedMps, braking)
  if (state.phase) {
    // Once the casting is unresolved, keep the residual highlight travelling
    // in the actual direction of rotation. Cap its frequency at four hertz.
    const rate = Math.min(4 * tau, 7 + state.spin.value * .30)
    state.phase.value = speedMps ? (state.phase.value + Math.sign(speedMps) * rate * dt) % tau : 0
  }
  if (state.tread) {
    // The real 16-lug pattern passes the camera hundreds of times a second.
    // Cancel its rotation and roll a soft residual at up to 6 Hz, leaving
    // at least four samples per period even in a 24 fps recording.
    const phase = state.tread.value
    phase.x = Math.cos(wheel.rotation.x)
    phase.y = Math.sin(wheel.rotation.x)
    const rate = Math.min(16 * state.spin.value, 13 + .35 * state.spin.value, 6 * tau)
    phase.z = speedMps ? (phase.z + Math.sign(speedMps) * rate * dt) % tau : 0
  }
  if (state.distant) {
    const p=state.tread?.value
    state.distant.value.set(p?.x ?? Math.cos(roll),p?.y ?? Math.sin(roll),state.spin.value)
  }
}

// Work in the upright frame shared with the fixed caliper. The flattening
// ends at the original rolling radius, even within the drainage channels.
const tyreFlex = /* glsl */ `
  #include <begin_vertex>
  vec2 down = vec2(-brakeFrame.x,brakeFrame.y);
  float height = dot(down,position.yz);
  float radius = length(position.yz);
  float load = tyreLoad * smoothstep(.73,.95,height);
  transformed.x *= 1. + .068 * load * smoothstep(.75,.875,radius);
  float footprint = smoothstep(.88,.985,height);
  transformed.yz += down * (footprint * min(radius - height, .024 * tyreLoad));
  tyreSection = vec3(position.x,radius,height);
`

const sidewall = /* glsl */ `
  #include <color_fragment>
  // Rounded bead protector, twin mould lines and the shoulder rib. A
  // stationary radial profile stays legible as the tread blurs over it.
  float radius = tyreSection.y;
  float pixel = fwidth(radius);
  if (tyreSection.x > .89 && radius < .962) {
    float bead = smoothstep(.748,.793,radius) * (1. - smoothstep(.793,.84,radius));
    float rib = smoothstep(.845,.886,radius) * (1. - smoothstep(.886,.962,radius));
    float seam = min(abs(radius - .813),abs(radius - .852));
    float fine = (1. - smoothstep(.002,.007,seam)) * (1. - smoothstep(.003,.015,pixel));
    diffuseColor.rgb += vec3(.026,.03,.036) * (.7 * bead + .61 * rib + .56 * fine);
  }
`

function rollingFinish(material: THREE.MeshStandardMaterial, state: Exposure, alloy: boolean, tractor: boolean,
                       rim?: RoadRim, coating?: THREE.Color, web = false) {
  const brake = alloy ? state.brake : undefined
  const finishKey = (alloy ? 'rim' : 'tire') + Number(tractor)
  material.customProgramCacheKey = () => 'rolling-' + finishKey + (brake ? '-disc' : '') + (rim ? '-forged' : '') +
    (coating ? '-coated' : '') + (web ? '-web' : '') + (state.road ? '-loaded' : '')
  material.onBeforeCompile = shader => {
    shader.uniforms.wheelSpin = state.spin
    const common = 'uniform float wheelSpin;\n'
    if (!alloy) {
      if (state.tread) {
        // As consecutive chevrons overlap within an exposure the highlights
        // converge toward the circumferential normal. Keep the sculpted edges.
        shader.uniforms.treadPhase = state.tread
        const tread = common + 'uniform vec3 treadPhase;\nvarying vec3 treadPoint;\n'
        shader.vertexShader = tread + shader.vertexShader
          .replace('#include <beginnormal_vertex>', `
            #include <beginnormal_vertex>
            float travel = smoothstep(4., 37., wheelSpin);
            if (length(position.yz) > .84 || abs(uv.x) > .1) {
              objectNormal = mix(objectNormal, vec3(0.,position.yz), .91 * travel);
              vColor = mix(vColor, vec3(.021,.025,.031), .87 * travel);
            }
          `)
          .replace('#include <begin_vertex>', `
            #include <begin_vertex>
            // A .128 radian sweep closes the gap between adjacent .068
            // half-width tips at speed, suppressing flashing slivers of sky.
            float sweep = uv.x * mix(.119 * travel,.128,smoothstep(.35,.85,travel));
            transformed.yz = position.yz * (1. - .5 * sweep * sweep) + vec2(-position.z,position.y) * sweep;
            #ifdef USE_MAP
              vMapUv = position.x > .9 && length(position.yz) < .745
                ? vec2(uv.y,(length(position.yz)-.532)/.215)
                : vec2(abs(position.x)*.249,uv.x*.46+.5);
            #endif
            treadPoint = vec3(position.x, transformed.yz * treadPhase.x + vec2(-transformed.z,transformed.y) * treadPhase.y);
          `)
        // Match the pitch, rake and half-step of the two physical lug rows.
        // Fade unresolved tread into a dusty contact band at a distance.
        shader.fragmentShader = tread + shader.fragmentShader.replace('#include <map_fragment>', '')
          .replace('#include <color_fragment>', `
          #include <color_fragment>
          float radius = length(treadPoint.yz);
          #ifdef USE_MAP
            vec3 stamp = texture2D(map,vMapUv).rgb;
            float ink = mix(stamp.r,stamp.g*.32,smoothstep(1.3,14.,wheelSpin));
            float wall = step(.963,treadPoint.x)*step(radius,.737)*step(abs(vMapUv.y-.5),.46);
            diffuseColor.rgb += vec3(.27,.25,.216)*ink*wall;
            diffuseColor.rgb *= mix(1.,.2+1.2*stamp.b,smoothstep(.931,.951,radius));
          #endif
          float across = abs(treadPoint.x);
          float crown = smoothstep(.84,.935,radius) * smoothstep(8.,40.,wheelSpin);
          float pitch = 16. * (atan(treadPoint.z,treadPoint.y) - .068 - .208 * across) + treadPhase.z;
          float resolved = 1. - smoothstep(1.,3.,fwidth(pitch));
          vec2 relief = vec2(cos(pitch),sin(pitch)) * sign(-treadPoint.x);
          float ridge = smoothstep(-.65,.72,relief.x) + .37 * smoothstep(.37,.94,relief.y);
          float rib = mix(.58,ridge,resolved) * smoothstep(.01,.1,across);
          float wear = smoothstep(.06,.25,across) * (1. - smoothstep(.66,.96,across));
          float contact = .5 + .5 * smoothstep(-1.,-.5,treadPoint.y);
          vec3 rubber = vec3(.014,.017,.021) + vec3(.018,.018,.019) * rib;
          rubber += vec3(.021,.018,.014) * wear * (.29 + .71 * rib);
          diffuseColor.rgb = mix(diffuseColor.rgb, rubber * contact, crown);
        `)
      } else {
        shader.fragmentShader = common + shader.fragmentShader.replace('#include <map_fragment>', `
          vec4 tread = texture2D(map, vMapUv);
          float travel = smoothstep(2., 24., wheelSpin) * step(.001, vMapUv.x);
          float centre = abs(vMapUv.x - .5);
          float groove = min(abs(centre - .15625), abs(centre - .328125));
          float pitch = .33 + .39 * smoothstep(.006, .022, groove);
          diffuseColor.rgb *= mix(tread.rgb, vec3(pitch), travel * .97);
        `)
        if (state.road && state.brake) {
          shader.uniforms.brakeFrame = state.brake.frame
          shader.uniforms.tyreLoad = state.road.load
          const section = 'varying vec3 tyreSection;\n'
          shader.vertexShader = section + 'uniform vec4 brakeFrame; uniform float tyreLoad;\n' +
            shader.vertexShader.replace('#include <begin_vertex>', tyreFlex)
          shader.fragmentShader = section + shader.fragmentShader
            .replace('#include <color_fragment>', sidewall)
            .replace('#include <opaque_fragment>', `
              // Road and liner occlude the sky at opposite ends of the tyre.
              outgoingLight *= 1. - .76 * smoothstep(.76,1.,tyreSection.z)
                - .61 * smoothstep(.36,.94,-tyreSection.z);
              #include <opaque_fragment>
            `)
        }
      }
      return
    }
    // An exposure averages the narrow edges first, then the wider spokes.
    // Shade this radial profile on the original geometry, leaving the outer
    // lip, accent and central cap intact. No extra disc or transparency pass.
    if (brake) shader.uniforms.brakeFrame = brake.frame
    if (rim) {
      shader.uniforms.rimPhase = state.phase!
      shader.uniforms.rimMetal = {value: rim.metal}
      shader.uniforms.rimProfile = {value: rim.profile}
    }
    if (coating) shader.uniforms.wheelCoating = { value: coating }
    const vars = common + (state.road ? '#define RIM_HIGH\n' : '') + (rim ? rimVars : '') + 'varying vec3 hub, axle, radial;\n' + (brake ? brakeVars : '') +
      (coating ? 'uniform vec3 wheelCoating;\n' : '')
    shader.vertexShader = vars + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        axle = normalize(normalMatrix[0]);
        ${tractor ? 'hub = position;' : `
          // Project the barrel and recessed rotor to the spoke plane along
          // the sight line. This keeps the sweep circular at oblique angles.
          vec3 eye = isOrthographic ? vec3(0.,0.,1.) : -(modelViewMatrix * vec4(position,1.)).xyz;
          vec3 local = eye * normalMatrix;
          ${brake ? brakeVertex : ''}
          hub = vec3(local.x, position.yz * local.x + local.yz * (${rim ? 'rimProfile.y' : '.89'} - position.x));
        `}
        radial = mat3(modelViewMatrix) * vec3(0., hub.yz);
      `)
    if (rim) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      rimPoint = position.yz;
      // The projected exposure covers the entire rotor once the gaps close.
      // Retire the individual silhouettes so no spoke tips flash at the lip.
      if (uv.x > .5 && wheelSpin * rimMetal.w >= ${shutterSpeed}.) transformed = vec3(0.);
    `)
    if (tractor) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      // Settle protruding studs into the dish as the exposure becomes a ring.
      float radius = length(position.yz);
      float shutter = smoothstep(4.,26.,wheelSpin);
      if (position.x > .771 && radius > .14 && radius < .22)
        transformed.x = mix(position.x,.768,shutter);
      ${web ? 'if (uv.x > .5) transformed.x = mix(position.x,.529,shutter);' : ''}
    `)
    shader.fragmentShader = vars + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float spin = 0.;
      float ring = length(hub.yz)${tractor ? '' : ' / max(.01, hub.x)'};
      ${rim ? rimFragment : `
      if (wheelSpin > 4. && hub.x > .06 && ring < ${tractor ? '.42' : '.723'}) {
        spin = smoothstep(4., ${tractor ? '26.' : '75.'}, wheelSpin) * smoothstep(.06,.23,hub.x);
        ${tractor ? `
          float vent = 1. - smoothstep(.012, .062, abs(ring - .312));
          float stud = 1. - smoothstep(.01, .044, abs(ring - .184));
          float dish = smoothstep(.214,.235,ring);
          vec3 rim = mix(vec3(.046,.059,.079),${coating ? 'wheelCoating' : 'vec3(.232,.261,.279)'},dish);
          rim *= 1. - .7*vent;
          rim += vec3(.16)*stud + vec3(.36)*(1.-smoothstep(.003,.014,abs(ring-.228)));
          spin *= smoothstep(.11,.15,ring) * (1. - smoothstep(.36,.385,ring));` : `
          float rotor = smoothstep(.342, .374, ring) * (1. - smoothstep(.594,.623,ring));
          float spoke = cos(5. * atan(hub.z, hub.y) - 1.5 * ring);
          float sweep = 1. - .9 * smoothstep(30., 136., wheelSpin);
          float bolt = 1. - smoothstep(.01,.038,abs(ring-.14));
          float channel = 1. - smoothstep(.0,.018,min(abs(ring-.548),abs(ring-.458)));
          float edge = 1. - smoothstep(.0,.018,abs(ring-.606));
          vec3 rim = ${coating ? 'wheelCoating * .41' : 'vec3(.059,.074,.095)'} * (1. + 1.38 * rotor + .46 * sweep * spoke
            + 1.12 * bolt - .34 * channel + .88 * edge);
          spin *= smoothstep(.086,.126,ring) * (1. - smoothstep(.697,.722,ring));`}
        diffuseColor.rgb = mix(diffuseColor.rgb, rim, spin * ${tractor ? '1.' : '.97'});
      }
      `}
      ${brake ? brakeFragment : ''}
      ${rim ? rimHeat : ''}
    `).replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      if (spin > 0.) {
        // Retain the machined dish and its travelling specular highlight.
        float bevel = ${tractor ? '.05 + .36 * smoothstep(.209,.248,ring)' :
          '.13 - .26 * smoothstep(.19,.41,ring) + .4 * smoothstep(.565,.665,ring)'};
        normal = normalize(mix(normal, axle + normalize(radial) * bevel, spin));
        nonPerturbedNormal = normal;
      }
    `)
    if (brake) shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, axle, bridge));
      `)
      .replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        float oxide = 1. - .84 * hotMetal;
        reflectedLight.directDiffuse *= oxide;
        reflectedLight.indirectDiffuse *= oxide;
        reflectedLight.directSpecular *= oxide;
        reflectedLight.indirectSpecular *= oxide;
      `)
  }
}

export function makeWheel(radius: number, width: number, accent: string, side: -1|1,
                          tractor = false, axle?: BrakeAxle, carId?: Car['id'], parts?: WheelParts): THREE.Group {
  const wheel = new THREE.Group()
  const high=activeGraphics()
  const track=!!carId?.startsWith('massey') && high.model==='high' && high.shader==='high'
  const rubber = new Finish(track), alloy = new Finish(track), trim = new Finish(track)
  const {rim: style = 'stock', finish = 'stock', tyres = 'standard'} = parts ?? {}
  const colour = finish === 'stock' ? undefined : rimColours[finish]
  const rim = !tractor && axle && carId ? roadRim(carId, style, finish) : undefined
  const lugged = tractor && tyres !== 'slick'
  wheel.name = tractor ? (lugged ? 'Chevron wheel' : 'Drag slick') : rim ? carId + ' wheel' : 'Split five-spoke wheel'
  if (tractor) {
    tractorTyre(rubber, side, tyres)
    tractorRim(alloy, trim, style, colour)
  } else roadWheel(rubber, alloy, trim, tyres, rim, colour)
  const exposure: Exposure = {spin: new THREE.Uniform(0)}
  if (rim) exposure.phase = new THREE.Uniform(0)
  if (rim && activeGraphics().shader === 'high') exposure.road = { load: new THREE.Uniform(1), rim }
  if (lugged) exposure.tread = new THREE.Uniform(new THREE.Vector3(1, 0, 0))
  else if (axle) exposure.brake = new DiscBrake(axle)
  exposures.set(wheel, exposure)
  const tire = rubber.mesh('Tire', {roughness: .82, map: lugged ? tractorMarkings() : roadTread(tyres)})
  const hub = alloy.mesh('Wheel and hub', {metalness: .58,
    roughness: finish === 'polished' ? .19 : finish === 'graphite' ? .43 : .31})
  // Opt the forged face into the valley's filtered metal environment.
  if (exposure.road) hub.material.name = hub.name
  const face = colour?.face ?? (style === 'mesh' ? 0xd79e4d : style === 'rally' ? 0xe4e5e1 : undefined)
  const coating = !rim && face ? new THREE.Color(face).multiplyScalar(style === 'mesh' ? .55 : .86) : undefined
  rollingFinish(tire.material, exposure, false, lugged)
  rollingFinish(hub.material, exposure, true, tractor, rim, coating, tractor && style === 'mesh')
  wheel.add(tire, hub,
    trim.mesh('Accent', {color: accent, emissive: accent, emissiveIntensity: .42,
                         metalness: .32, roughness: .28})
  )
  wheel.scale.set(side * width/2, radius, radius)
  return wheel
}
