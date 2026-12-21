import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { drain, type Steps } from './steps'
import { terrainNoise } from './surface-noise'

const size = 512
let relief: Uint8Array<ArrayBuffer> | undefined

// An original tile of angular fragments, from small splinters to split slabs.
// Clip each stone against four pairs of planes, then cut a slanted ridge into
// its cap. Wrapping both the stamps and the slope samples closes the seams.
function* splitStone(): Steps<Uint8Array<ArrayBuffer>> {
  let seed = 0x3752c011
  const random = () => {
    seed = Math.imul(seed,1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  const index = (x:number,y:number) => (x & 511) + ((y & 511) << 9)
  const height = new Float32Array(size * size)
  const tone = new Float32Array(height.length)
  for (let i=0; i<7200; i++) {
    if (i % 200 === 0) yield
    const x = random()*size, y = random()*size
    const a = 2.4 + 1.8*random() + 17*(i/7200)**5*(.46 + .54*random())
    const b = a * (.34 + .62*random())
    const angle = random()*Math.PI, c = Math.cos(angle), s = Math.sin(angle)
    const shear = random()*.6 - .3
    const cut = .98 + random()*.66, corner = 1.07 + random()*.57
    const tilt = .57*random() - .285, pitch = .55*random() - .275
    const ridge = random() - .5, lift = (.34 + .4*random())*b
    const value = .34 + .56*random()
    const radius = Math.ceil(1.65*a)
    for (let j=Math.floor(y)-radius; j<=y+radius; j++) {
      for (let k=Math.floor(x)-radius; k<=x+radius; k++) {
        const u = ((k-x)*c + (j-y)*s)/a
        const v = ((j-y)*c - (k-x)*s)/b + shear*u
        const d = Math.max(Math.abs(u),Math.abs(v),Math.abs(u+v)/cut,Math.abs(u-v)/corner)
        if (d >= 1) continue
        const cap = .84 + tilt*u + pitch*v - .29*Math.abs(v - .36*u - ridge)
        const h = lift * Math.min(2.4*(1-d),cap)
        const p = index(k,j)
        if (h <= height[p]) continue
        height[p] = h
        tone[p] = value + .12*(cap-.7)
      }
    }
  }

  // Red and green store the signed slopes. Blue carries the mineral value
  // and alpha measures shelter in the gaps between neighbouring stones.
  const bytes = new Uint8Array(4*height.length)
  const encode = (n:number) => Math.max(0,Math.min(255,Math.round(n*255)))
  for (let y=0; y<size; y++) {
    if (y % 32 === 0) yield
    for (let x=0; x<size; x++) {
      const p = index(x,y)
      const dx = height[index(x-1,y)] - height[index(x+1,y)]
      const dy = height[index(x,y-1)] - height[index(x,y+1)]
      const facing = .5 / Math.sqrt(4 + dx*dx + dy*dy)
      const neighbours = height[index(x-4,y)] + height[index(x+4,y)]
                       + height[index(x,y-4)] + height[index(x,y+4)]
      bytes[4*p] = encode(.5 + dx*facing)
      bytes[4*p+1] = encode(.5 + dy*facing)
      bytes[4*p+2] = encode(tone[p] || .31)
      bytes[4*p+3] = encode(.5 + .24*(height[p] - .25*neighbours))
    }
  }
  return bytes
}

export function rockTexture() {
  const tile = new DataTexture(relief ??= drain(splitStone()),size,size)
  tile.name = 'Fractured basalt and scree'
  tile.wrapS = tile.wrapT = RepeatWrapping
  tile.magFilter = LinearFilter
  tile.minFilter = LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 4
  tile.needsUpdate = true
  return tile
}

// One metre per texel, including room for the dip of the beds on either
// side of the valley. The beds are an artistic interpretation. The DEM
// controls which portions of the cross-section are actually exposed.
// Read bottom to top: a weathered recess, a hard face, then a narrow lip
// catching the sky. Mipmaps integrate those features together at distance.
const columnHeight = 1024
function columnBuilder() {
  const values = new Uint8Array(4 * columnHeight)
  let seed = 0x15d9c3e
  function random() {
    seed = Math.imul(seed,1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  const clamp = (v:number) => Math.min(1,Math.max(0,v))
  function bed(foot:number, next:number, rise:number, strength:number, ledge:number, oxide:number) {
    for (let i = Math.floor(foot); i < Math.min(columnHeight,Math.floor(next)); i++) {
      const z = i + .5 - foot
      const rim = z - rise
      const face = clamp(z / 2.4) * clamp(.54 - rim * .47)
      const cap = clamp(1 - Math.abs(1 - 2 * rim / ledge))
      const recess = clamp(1 - Math.abs(z - 1) / 2.5)
      const stain = clamp(1 - Math.abs(rim - ledge - 1) / 5)
      values[4*i] = Math.round(255 * strength * face)
      values[4*i+1] = Math.round(255 * strength * cap)
      values[4*i+2] = Math.round(255 * strength * recess)
      values[4*i+3] = Math.round(255 * oxide * stain)
    }
  }
  return { values, random, bed }
}

// The escarpment's upper cliffs: firm beds of similar strength whose
// spacing suits its section of about one row per metre of height.
function makeCliffColumn() {
  const { values, random, bed } = columnBuilder()
  for (let foot = 0; foot < columnHeight;) {
    const rise = 4 + 12 * random()
    const strength = .32 + .68 * random()
    const ledge = 1.5 + 2.6 * random()
    const oxide = random() ** 2
    const next = foot + rise + ledge + 3 + 13 * random()
    bed(foot,next,rise,strength,ledge,oxide)
    foot = next
  }
  return values
}

// The lower faces' beds (W9).
function makeColumn() {
  const { values, random, bed } = columnBuilder()
  // Flows come in packages, as in the Westfjords lava pile: a thick
  // simple flow, or a run of thin lobes of one compound flow, now and then
  // over a wide weathered interbed. Bed spacing spans a factor of ten,
  // so neighbouring beds rarely repeat a spacing.
  for (let foot = 0; foot < columnHeight;) {
    const compound = random() < .35
    const lobes = compound ? 2 + Math.floor(3 * random()) : 1
    const interbed = random() < .14 ? 8 + 18 * random() : 0
    for (let lobe = 0; lobe < lobes && foot < columnHeight; lobe++) {
      const rise = compound ? 3 + 8 * random() ** 1.5 : 10 + 32 * random() ** 1.4
      const strength = compound ? .3 + .35 * random() : .55 + .45 * random()
      const ledge = compound ? 1.2 + 1.3 * random() : 2 + 3 * random()
      const oxide = random() ** 2
      const gap = compound ? 1.5 + 6 * random() ** 1.5 : 3 + 12 * random() ** 2
      const next = foot + rise + ledge + gap + (lobe === lobes - 1 ? interbed : 0)
      bed(foot,next,rise,strength,ledge,oxide)
      foot = next
    }
  }
  return values
}

let column: Uint8Array<ArrayBuffer> | undefined
let tile: Uint8Array<ArrayBuffer> | undefined
export function bedColumn() { return column ??= makeColumn() }
// One 1 x 2048 tile, so neither column costs a sampler: the cliff column
// in rows 0-1023, the lower faces' bed column in rows 1024-2047. Mip
// texels never straddle row 1024, and both readers clamp clear of it.
export function basaltBeds() {
  if (!tile) {
    tile = new Uint8Array(8 * columnHeight)
    tile.set(makeCliffColumn())
    tile.set(bedColumn(),4 * columnHeight)
  }
  const map = new DataTexture(tile,1,2 * columnHeight)
  map.name = 'Basalt · hard beds and weathered contacts'
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// The terrain's lower faces read the irregular bed column for their dark
// ledges. Column metres per metre of height: a bed averages about 19
// column metres, so on the hillside the beds average about 45 m, close to
// the old regular ladder, and one pass through the column spans 2.4 km.
export const bedStretch = .42
// TypeScript mirror of bedLedge on the linearly filtered column, for tests.
export function bedLedge(row: number) {
  const data = bedColumn()
  const y = Math.min(columnHeight - 1, Math.max(0, row - .5))
  const i = Math.floor(y), j = Math.min(columnHeight - 1, i + 1), f = y - i
  const at = (k: number, c: number) => data[4 * k + c] / 255
  const channel = (c: number) => at(i, c) + (at(j, c) - at(i, c)) * f
  return 2.6 * (channel(0) + .8 * channel(1)) - 1
}

// Project each map onto the sides and top of the slope, then lift its signed
// gradients into the same world frame. Skip projections with zero weight.
// Return mineral and cavity contrast, change in sunlight and sky exposure.
export const rockGLSL = /* glsl */`
  uniform sampler2D brokenRock;
  uniform sampler2D erosion;
  uniform sampler2D basaltBeds;
  const float columnHeight = ${columnHeight}.;
  const float bedStretch = ${bedStretch};
  // Dark face plus lip of one bed, about -1 in a weathered contact.
  float bedLedge(vec4 bed) { return 2.6 * (bed.r + .8 * bed.g) - 1.; }
  vec3 rockLight(vec3 uv, vec3 du, vec3 dv, vec3 weights, vec3 n) {
    vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
    if (weights.x > 0.) a = weights.x * (textureGrad(brokenRock,uv.zy,du.zy,dv.zy) - .5);
    if (weights.y > 0.) b = weights.y * (textureGrad(brokenRock,uv.xz,du.xz,dv.xz) - .5);
    if (weights.z > 0.) c = weights.z * (textureGrad(brokenRock,uv.xy,du.xy,dv.xy) - .5);
    vec3 tilt = vec3(b.r + c.r,a.g + c.g,a.r + b.g);
    vec3 normal = normalize(n + 1.25*(tilt - n*dot(tilt,n)));
    vec2 mineral = (a.ba + b.ba + c.ba) - vec2(.083,0.);
    float direct = max(0.,dot(normal,moon)) - max(0.,dot(n,moon));
    return vec3(dot(mineral,vec2(.57,.88)),direct,normal.y - n.y);
  }
`

// The metre-space origin stays fixed when switching tracks. Keep the large
// ledges aligned with the existing beds and let smaller stones break loose
// on the fans. Take derivatives before branching so mip levels are stable.
export const rockShading = /* glsl */`
    // Project slabs in metre space, with only slow movement across
    // strike. Short, high-amplitude bends smear a steep face at speed.
    #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
      // Basalt beds run along the wall. Keep a narrow profile on
      // both vertical projections without moving the horizon.
      const vec3 bedSize = vec3(311.,146.,342.);
    #else
      const vec3 bedSize = vec3(248.,193.,269.);
    #endif
    vec3 beds = vec3(base.x + .11 * driftField.x,altitude + .09 * driftField.x,
                     base.y + .09 * driftField.y) / bedSize;
    #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
      // Let the fracture print cross the bands, on a different bearing
      // from the drainage above. All three projections share one warp.
      beds += vec3(.51 * driftField.y,.18 * driftField.y,-.63 * driftField.x) / bedSize;
    #endif
    vec3 bedX = dFdx(beds), bedY = dFdy(beds);
    vec3 rubblePoint = p + vec3(.54*rubble.r,.32*rubble.g,.61*rubble.r);
    vec3 rubbleX = dFdx(rubblePoint), rubbleY = dFdy(rubblePoint);
    vec3 nearX = dFdx(p), nearY = dFdy(p);
    // Feather between the local triangle and the broader survey. The
    // triangle selects which print faces the rock, the continuous
    // normal lights it. Compute derivatives outside all mask branches.
    vec3 geometric = cross(nearX,nearY);
    vec3 plane = geometric * geometric / max(.000001,dot(geometric,geometric));
    float steepWall = smoothstep(.052,.33,1. - faceNormal.y + .074 * shoulder)
                    * smoothstep(37.,111.,altitude) * reliefWeight;
    float fanToe = (1. - smoothstep(287.,775.,range)) * (1. - pasture)
                 * smoothstep(.006,.14,1. - faceNormal.y + .023 * (rubble.g - .43))
                 * smoothstep(5.,14.,coverage.y) * smoothstep(3.,6.8,coverage.z);
    float outcropMask = max(rockCover.x,.82 * fanToe) * (1. - smoothstep(2540.,5110.,range));
    float spall = 0.;
    if (outcropMask > 0.) {
      vec3 axis = mix(faceNormal * faceNormal,plane,.82 * steepWall);
      axis = max(axis*axis - .008,vec3(0.));
      #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
        // The top view stretches downhill. Prefer the side projections
        // on exposed rock while retaining a positive normalisation sum.
        axis.y *= 1. - .81 * steepWall;
      #endif
      axis /= dot(axis,vec3(1.));
      vec3 variation = rockLight(beds,1.17 * bedX,1.17 * bedY,axis,faceNormal);
      #ifdef DESCENT
        variation.y *= 1. + .47 * steepWall;
        variation *= .36 + .53 * rockCover.y + 1.41 * steepWall;
      #elif defined(AURORA)
        variation *= .35 + .45 * rockCover.y + 1.26 * steepWall;
      #elif (defined(DAY) || defined(SUNSET)) && !defined(WINTER)
        variation *= .43 + .33 * rockCover.y + 1.24 * steepWall;
      #else
        variation *= .43 + .33 * rockCover.y + .87 * steepWall;
      #endif
      if (range < 1980.) {
        const vec3 scale = vec3(1./84.,1./74.,1./69.);
        vec3 chips = rockLight(rubblePoint*scale,rubbleX*scale,rubbleY*scale,axis,faceNormal);
        #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
          // Reuse the filtered chip relief to expose patches of shale
          // through the turf at the foot of the cut. Keep clear of fields.
          float shardFoot = smoothstep(.063,.243,abs(chips.x) + .36 * abs(chips.z));
          float screeCover = fanToe * shardFoot * smoothstep(-.22,.16,.78 * (mottle.r - .5)
                         + .46 * (broad.g - .43) - .69 * recess + .37 * gill);
          col = mix(col,vec3(.288,.272,.244),.65 * screeCover);
          chips *= 1. + .56 * screeCover;
        #endif
        variation += chips * (1. - smoothstep(415.,1980.,range)) * (.63 + .45 * steepWall + .27 * fanToe);
      }
      // Fractures carry through both snow and exposed rock. The noise-free
      // geometric footprint bounds the mip choice on steep foreshortened cuts.
      spall = outcropMask * (.61 * variation.x + .51 * variation.z + .24 * variation.y);
      if (range < 145.) {
        vec3 shards = rockLight(p*.173,nearX*.173,nearY*.173,axis,faceNormal);
        variation += shards * (1. - smoothstep(26.,145.,range)) * .56;
      }
      float rake = variation.y;
      #ifdef VALLEY_LIGHT
        rake *= mountainLight;
      #endif
      vec3 keyTint = vec3(.84,.749,.617);
      #ifdef SUNSET
        keyTint = vec3(.97,.52,.28);
      #elif defined(RAIN) || defined(AURORA)
        keyTint = vec3(.31,.34,.39);
      #endif
      vec3 contrast = vec3(variation.x) + vec3(.24,.30,.38)*variation.z + keyTint*rake;
      col *= 1. + outcropMask*clamp(contrast,vec3(-.61),vec3(.76));
      // Fracture the exposed stone between abutting bands. The lip sees
      // the key. The face immediately below receives cool indirect light.
      float notch = .53 * (joint.r - .5) + .31 * recess + .29 * variation.x;
      float scarpTop = smoothstep(.078,.34,shoulder + .14 * land.a + notch);
      float facing = smoothstep(.016,.44,variation.z + .36 * variation.y);
      float projecting = steepWall * scarpTop * outcropMask;
      col *= 1. - projecting * vec3(.31,.27,.19) * (1. - facing);
      col += vec3(.17,.168,.153) * facing * projecting;
      // A broken contact edge appears where the beds intersect the scarp.
      float breaker = smoothstep(.16,.42,-variation.z - .37 * variation.x);
      col *= 1. - breaker * outcropMask * walls * vec3(.27,.27,.22);
      #ifdef AURORA
        col += vec3(.085,.141,.182) * steepWall * smoothstep(.12,.54,variation.x + .37 * variation.z);
      #endif
    }
`

// A separate scale from the loose stones. Bedrock is cut by long, branching
// runnels, with a sharp bottom and a rounder spine. Build a periodic signed
// relief once and let mip filtering integrate both slopes as they recede.
// The source is the white channel of the existing 256² terrain print.
let eroded: Uint8Array<ArrayBuffer> | undefined
function* carve(terrain: Uint8Array): Steps<Uint8Array<ArrayBuffer>> {
  const side = 256
  const address = (x:number,y:number) => (x & 255) + ((y & 255) << 8)
  const sample = (x:number,y:number) => terrain[4 * address(x,y) + 2] / 255 - .5
  function noise(x:number,y:number,nx:number,ny:number,seed:number) {
    const u = x * nx / side, v = y * ny / side
    const i = Math.floor(u), j = Math.floor(v)
    const a = (i & (nx-1)) + seed, b = ((i+1) & (nx-1)) + seed
    const c = j & (ny-1), d = (j+1) & (ny-1)
    const s = u-i, t = v-j
    const p = s*s*(3-2*s), q = t*t*(3-2*t)
    return (1-q)*((1-p)*sample(a,c) + p*sample(b,c)) + q*((1-p)*sample(a,d) + p*sample(b,d))
  }
  const height = new Float32Array(side * side)
  for (let y = 0; y < side; y++) {
    if (y % 8 === 0) yield
    for (let x = 0; x < side; x++) {
      const u = x + 19*noise(x,y,4,4,93) + 5*noise(x,y,16,16,31)
      const v = y + 11*noise(x,y,8,8,67)
      let h = 0, gain = 1
      for (let n = 8; n <= 128; n *= 2) {
        const incised = Math.abs(noise(u,v,n,n/4,7+n))
        h += gain * (incised - .18)
        gain *= .63
      }
      height[address(x,y)] = h + .14 * noise(u,v,32,128,175)
    }
  }
  const pixels = new Uint8Array(height.length*4)
  const byte = (v:number) => Math.round(Math.min(255,Math.max(0,(v+.5)*255)))
  const at = (x:number,y:number) => height[address(x,y)]
  for (let y = 0; y < side; y++) {
    if (y % 32 === 0) yield
    for (let x = 0; x < side; x++) {
      const i = address(x,y), h = height[i]
      const across = at(x-1,y) - at(x+1,y), rise = at(x,y-1) - at(x,y+1)
      const gap = h - .25*(at(x-4,y)+at(x+4,y)+at(x,y-4)+at(x,y+4))
      pixels[4*i] = byte(2.83 * across)
      pixels[4*i+1] = byte(3.15 * rise)
      pixels[4*i+2] = byte(1.33 * h)
      pixels[4*i+3] = byte(3.9 * gap)
    }
  }
  return pixels
}

export function erosionTexture(terrain: Uint8Array) {
  const tile = new DataTexture(eroded ??= drain(carve(terrain)),256,256)
  tile.name = 'Eroded basalt · wind and water cuts'
  tile.wrapS = tile.wrapT = RepeatWrapping
  tile.magFilter = LinearFilter
  tile.minFilter = LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 2
  tile.needsUpdate = true
  return tile
}

/** Both prints ahead of the material that reads them, a little at a time. */
export function* rockSteps(): Steps<void> {
  relief ??= yield* splitStone()
  eroded ??= yield* carve(terrainNoise())
}
