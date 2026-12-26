import * as T from 'three'
import { groupBlades } from './grass-traffic'
import { measureBody } from './camera-motion'
import { bloomGLSL, fieldGLSL, maxCars } from './meadow-field'
import { rotorWash } from './rescue-wash'
import { MeadowFlowers } from './meadow-flowers'
import { MeadowFluff } from './meadow-fluff'
import { gusts } from './meadow-gusts'
import { MeadowWigs } from './meadow-wig'
import { crowd, hayKind, kindGLSL, species, type Herb } from './meadow-herbs'
import { layTexture } from './meadow-lay'
import { MeadowPlan, planGLSL, reachOfPlan } from './meadow-plan'
import { farPlan, nearPlan, reachOf } from './meadow-size'
import { shadeOf } from './meadow-ground'
import { Trodden } from './meadow-tracks'
import { tidy, type Lawn } from './meadow-tidy'
import { MeadowWake } from './meadow-wake'
import type { HeathTracks } from './rough-tracks'
import { lampMap, lampUniforms, nightShare, paintedGLSL } from './lamp-light'
import { skyDirection, type SkyLight } from './sky'
import { surfaceTexture } from './surface-noise'
import { Shrubs } from './shrubs'
import { send } from './planting'
import { terrainFor } from './terrain-height'
import type { Track, VehicleModel } from './types'
// Installs the direction-aware fog chunks.
import './aerial-fog'

// Standing grass. On High the turf within ninety metres of the lens is real:
// a few hundred thousand blades that lean on the wind, part before a bumper
// and let the low sun through. Beyond that whole tufts stand for the blades,
// thinner and broader with every ring, until the far side of the valley floor.
// All of them take their colour from the map of the ground below them, so no
// ring shows where one hands over to the next.
//
// Nothing about a blade is stored. A square of the field is one instance of a
// patch of blades, and the shader draws lots for each from its place in the
// valley: the same tuft stands in the same spot whenever a car comes by. What
// else grows there, and where the ground heaves into tussocks, is written in a
// second map (meadow-herbs.ts).

type Ring = {
  tile: number, cells: number, levels: readonly number[], fade: readonly [number, number, number, number], width: number
  /** How a blade is drawn: 0 with all it has, 4 a tuft in one triangle. */ look: 0 | 1 | 2 | 3 | 4
  /** How many of the blades stand for the flowers of a drift. */ gather: string
  /** Breadth of the short tufts, and how far their leaves fall apart. */ comb?: readonly [string, string]
  /** Grows from the wide map. */ far?: boolean
  /** The share of its blades that nobody misses at a hundred and sixty kilometres an hour. The others grow broader. */ rush?: number
}
/** The nearest blades bend in five steps; the far ones are a pixel wide and need two, and a tuft in the distance is one triangle. */
export const rings: readonly Ring[] = [
  { tile: 1.6, cells: 32, levels: [0, .24, .47, .69, .88], fade: [-2, -1, 4.5, 7], width: .0105, look: 0, gather: '.03', comb: ['.56', '2.5'], rush: .22 },
  { tile: 2, cells: 25, levels: [0, .34, .63, .86], fade: [4.5, 7, 11, 15], width: .0165, look: 0, gather: '.06', comb: ['.88', '2.4'], rush: .34 },
  { tile: 5, cells: 42, levels: [0, .4, .74], fade: [11, 15, 32, 42], width: .026, look: 1, gather: '.13', comb: ['1.15', '1.9'], rush: .38 },
  { tile: 12, cells: 42, levels: [0, .58], fade: [32, 42, 72, 92], width: .050, look: 2, gather: '.62', comb: ['2.3', '1.3'], rush: .30 },
  { tile: 24, cells: 42, levels: [0], fade: [72, 92, 205, 250], width: .19, look: 3, gather: '.62', far: true },
  { tile: 48, cells: 40, levels: [0], fade: [205, 250, 370, 430], width: .46, look: 4, gather: '.70', far: true },
]
export const meadowReach = 92, farReach = 430
/** Squares of one ring a lens can see at once. */
const room = 420

/** The blades of one square, in an order that thins evenly when only the first are drawn. */
export function patch({ cells, levels }: Ring) {
  const each = levels.length * 2 + 1, blades = cells * cells, corners = blades * each
  const blade = new Uint8Array(corners * 4), index: number[] = []
  const order = Array.from({ length: blades }, (_, i) => i)
  let seed = 7411
  for (let i = blades - 1; i > 0; i--) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0
    const j = seed % (i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  groupBlades(order)
  for (let n = 0; n < blades; n++) {
    const cell = order[n], x = cell % cells, y = Math.floor(cell / cells), first = n * each
    for (let k = 0; k < each; k++) {
      const tip = k === each - 1
      blade.set([x, y, tip ? 250 : Math.round(levels[k >> 1] * 250), tip ? 1 : k % 2 * 2], (first + k) * 4)
    }
    for (let k = 0; k + 1 < levels.length; k++) {
      const a = first + 2 * k
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    index.push(first + each - 3, first + each - 2, first + each - 1)
  }
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('blade', new T.Uint8BufferAttribute(blade, 4))
  // Three counts corners by this one. The shader makes the place itself.
  geometry.setAttribute('position', geometry.attributes.blade)
  geometry.setIndex(corners > 65535 ? new T.Uint32BufferAttribute(index, 1) : new T.Uint16BufferAttribute(index, 1))
  // Where a square lies, and which cars may touch what grows in it.
  const corner = new T.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('corner', corner)
  geometry.instanceCount = 0
  return { geometry, corner }
}

// For each species: how tall it stands in metres, where on the stalk its flowers begin, how broad they are, and how many of the blades of a ring carry one.
const stature: Readonly<Record<Herb, readonly [number, number, number]>> = {
  buttercup: [.36, .88, .032], dandelion: [.22, .84, .04], cranesbill: [.42, .86, .036], bedstraw: [.32, .55, .032], cotton: [.38, .82, .04], meadowsweet: [.70, .84, .085],
  sorrel: [.44, .48, .017], clover: [.20, .82, .030], lupine: [.88, .44, .062], angelica: [1.12, .82, .26], mayweed: [.30, .88, .040], thyme: [.10, .40, .05],
  clock: [.30, .84, .050], campion: [.06, .30, .08], crowberry: [.12, .10, .10],
}

const vertexShader = /* glsl */`
  attribute vec4 blade;
  attribute vec3 corner;
  uniform vec4 fade;
  uniform vec2 sowing;    // metres between blades, breadth of a blade
  uniform float pixel;    // metres a pixel covers one metre away
  uniform vec4 fresh;     // colour of a young leaf against its own brightness, and how much of it
  uniform vec4 stature[${species.length}];
  varying vec3 tone;
  varying float edge;
  #ifdef LAMPS
    uniform vec2 nightShare;
    ${paintedGLSL}
  #endif
  #include <common>
  #include <packing>
  #include <fog_pars_vertex>
  #if RING > 2
    ${planGLSL(farPlan, 'far')}
  #else
    ${planGLSL(nearPlan)}
  #endif
  ${bloomGLSL}
  ${fieldGLSL}

  void main() {
    vec2 id = corner.xy + blade.xy;
    vec4 lot = chance(id,SALT);
    vec2 root = (id + .5 + (lot.xy-.5)*.98) * sowing.x;
    // Too far, or nothing grows here: fold the blade away.
    gl_Position = vec4(2.,2.,2.,1.);
    tone = vec3(0.);
    edge = 0.;
    vec4 turf = turfAt(root);
    if (turf.a < .035) return;
    float ground = groundAt(root);
    vec3 foot = vec3(root.x,ground,root.y);
    float range = distance(foot,cameraPosition);
    float stand = smoothstep(fade.x,fade.y,range) * (1. - smoothstep(fade.z,fade.w,range));
    stand = clamp((stand - lot.w*.82) * 5.6,0.,1.);
    if (stand <= 0.) return;

    vec4 herb = herbAt(root), more = chance(id,SALT + 11u);
    // A mown lawn (meadow-tidy.ts): fine short leaves of one height, for people stand in it and it is seen from close by.
    float lawn = 1. - smoothstep(.085,.115,turf.a);
    // Neighbours of one tuft share height, lean and colour.
    #if RING < 4
      vec4 lay = layAt(root);
    #else
      vec4 lay = vec4(lot.z*.6,more.xy - .5,lot.y);
    #endif
    float dry = herb.b, mound = lay.x * herb.g;
    Touch hit = Touch(vec2(0.),0.,9.,0.);
    #if RING < 3
      hit = touched(root,ground,lot.x,corner.z);
    #endif
    mound *= 1. - hit.pressed;
    foot.y += .36 * mound;
    int kind = ${kindGLSL('herb')};
    // Cut hay in rows: dry blades that lie every way on a ridge until a car goes through it.
    bool hay = kind == ${hayKind};
    float ridge = 0.;
    if (hay) {
      kind = 0;
      #if RING < 2
        ridge = ridgeAt(root);
      #else
        ridge = herb.a;
      #endif
      ridge *= 1. - .82*hit.pressed;
      foot.y += .46 * ridge * sqrt(lot.y);
    }

    float t = blade.z / 250.;
    float step1 = t;
    float tall = turf.a * .5 * (.58 + .70*lot.z*lot.z) * (.66 + .70*lay.w) * (1. - .30*mound) * stand;
    float breadth = sowing.y * (.66 + .72*lot.y) * (1. - .35*lawn);
    tall = mix(tall,turf.a * .5 * (.80 + .40*lot.z) * stand,lawn);
    // One in sixteen carries a seed head on a thin stalk above the rest, more where the field is ripe.
    float ripe = .035 + .10 * dry * smoothstep(.3,.7,turf.a);
    bool seeded = more.x > 1. - ripe && turf.a > .24 && !hay;
    bool straw = !seeded && more.x < .05 + .17*dry && !hay;
    if (seeded) tall *= 1.34;
    if (straw) tall *= .80;
    // Matted below, loose stalks on top.
    if (hay) { tall = (.15 + .22*lot.z) * stand; breadth *= 1.15 + 1.2*lot.x; }

    // Flowers. Near the lens they are plants of their own (meadow-flowers.ts), farther out the tips of the blades.
    vec4 form = stature[kind];
    float blooms1 = herb.a * form.w * GATHER;
    #if RING < 3
      // Nearer than this it is a plant of its own.
      float own = kind == 9 ? 48. : kind == 10 ? 100. : kind == 6 ? 28. : 21.;
      blooms1 *= smoothstep(own*.76,own*1.24,range + 7.*(lot.z-.5));
    #endif
    bool flower = kind > 0 && more.y < blooms1;
    if (flower) {
      tall = form.x * (.72 + .5*lot.z) * stand;
      seeded = straw = false;
      // Put the corners where the flower begins and where it is broadest.
      #if RING == 1
        t = t < .1 ? 0. : t < .5 ? form.y : t < .9 ? mix(form.y,1.,.5) : 1.;
      #elif RING == 2
        t = t < .1 ? 0. : t < .9 ? form.y : 1.;
      #endif
    }

    // The undercoat: a comb of short leaves where another blade would be one tall one. It covers the soil, all of it where the turf is short.
    bool comb = false;
    #if RING < 3
      comb = !flower && !seeded && !straw && fract(more.w*31.7) < (hay ? .62 : mix(.90,.26,smoothstep(.24,.60,turf.a)));
      float tooth = 0.;
      if (comb) {
        // Corners on the left lie along the ground, those on the right are tips and gaps in turn.
        float k = blade.w == 1. ? COMB : floor(blade.z / 250. * STEP + .5);
        float up = blade.w == 0. ? 0. : mod(k,2.) < .5 ? .66 + .34*sin(k*2.6 + 40.*lot.x) : .06;
        // The leaves of one tuft come out of a hand's breadth of soil and fall apart towards their tips.
        tooth = (k/COMB - .5) * (.052 + .026*lot.y) * COMBED * (1. - .5*lawn) * (up > .3 ? FAN : 1.) + (up > .3 ? .020*sin(k*4.1 + 50.*lot.z) : 0.);
        t = up;
        if (!hay) tall = min(tall,.085 + .16*turf.a) * (1. + .5*lay.w);
      }
    #endif

    float turn = 6.2832 * mix(lot.w*7.13 + more.y,lay.w,.42);
    vec2 facing = vec2(cos(turn),sin(turn));
    vec2 lean = facing * (.18 + .95*more.z*more.z) + lay.yz * (1.15 + .5*mound);
    if (straw) lean += facing * .9;
    if (hay) lean = facing * (1.1 + 2.6*more.z);
    if (flower) lean *= .35;
    vec3 wind = windAt(root,more.y);
    float gust = wind.z;
    lean += wind.xy * (flower ? .6 : 1.) * (.75 + .5*lot.z) + hit.push;
    tall = min(tall * (1. - .76*hit.pressed),hit.most);
    #if RING < 3
      tall = min(tall,underSight(root,ground));
    #endif

    // Bend without growing longer.
    float l = dot(lean,lean), curl = inversesqrt(1. + .85*l*t*t);
    vec3 at = foot + tall * t * curl * vec3(lean.x*t,1.,lean.y*t);
    at.y -= .03 * (1.-t);
    vec3 rise = normalize(vec3(lean.x*2.*t,1.,lean.y*2.*t));
    vec3 toEye = normalize(cameraPosition - at);
    vec3 side = vec3(-facing.y,0.,facing.x);
    vec3 broad = normalize(cross(toEye,rise));
    if (dot(broad,side) < 0.) broad = -broad;
    side = normalize(mix(side,broad,RING == 0 ? .35 : .8));
    float least = pixel * range * 1.15;
    float taper = 1. - pow(t,RING == 0 ? 2.4 : 1.6);
    breadth = max(breadth,least);
    if (seeded) taper = t < .7 ? .30 : .30 + .75*sin(3.1416*(t-.7)/.3);
    if (flower) {
      #if RING > 2
        breadth = max(breadth * .6,form.z * 2.2);
        taper = 1. - .8*t;
      #else
        breadth = max(form.z * (RING == 2 ? .8 : 1.),least * 1.4);
        taper = step1 < .1 ? .12 : RING == 1 && step1 < .5 ? .3 : 1.;
      #endif
    }
    edge = blade.w - 1.;
    #if RING < 3
      if (comb) {
        side = normalize(mix(vec3(-facing.y,0.,facing.x),broad,.5));
        at += side * tooth + vec3(facing.x,0.,facing.y) * .03 * sin(tooth*70. + 6.*lot.w);
        // Each leaf is folded: dark in the crease, its two halves turned to different sides.
        edge = blade.w == 0. ? -.8 : t > .3 ? .1 : 1.;
      } else
    #endif
    at += side * edge * breadth * .5 * taper;

    vec3 normal = normalize(cross(side,rise));
    if (dot(normal,toEye) < 0.) normal = -normal;
    // Light: what the ground below has, less of it at the root, more at the tip.
    // A tuft and a tussock are round: one flank faces the sun and the other lies in shade.
    float flank = dot(lay.yz,sun.xz) / max(.34,sun.y);
    float body = clamp(1. + flank * (1.05 + .5*mound),.52,1.65);
    // Along the ground only the tips are seen. They may not be brighter than the field they stand in.
    float level = (1. - smoothstep(.03,.22,toEye.y)) * smoothstep(12.,70.,range);
    float deep = mix(.44 + .2*level,mix(1.40,1.04,level),pow(t,.85)) * mix(1.,.80 + .30*lay.x,herb.g);
    // From above one looks past the tips down to the roots, and still the field has the colour it has from the side.
    deep *= 1. + .42*smoothstep(.30,.85,toEye.y) * mix(.30,1.,smoothstep(2.,10.,range));
    float hue = .55*lay.w + .45*lot.y;
    vec3 leaf = mix(vec3(.90,1.06,1.10),vec3(1.20,1.15,1.02),hue) * (.88 + .40*more.w);
    // The young side of the field is cool and lush, the old side ochre.
    leaf *= mix(vec3(.92,1.02,1.02),vec3(1.14,1.02,.88),dry);
    leaf = mix(leaf,leaf * vec3(1.20,1.09,.84),t*t*(.35 + .5*dry));
    if (seeded) leaf = mix(leaf,mix(vec3(1.72,1.22,.92),vec3(1.95,1.62,1.05),step(.5,lay.w)),smoothstep(.52,.8,t));
    else if (straw) leaf = mix(vec3(1.35,1.12,.78),vec3(2.05,1.68,1.10),more.w);
    else if (hay) {
      // Still green in the shade of the ridge, bleached where the sun has turned it.
      leaf = mix(vec3(.86,.84,.50),vec3(1.40,1.22,.68),.7*more.w + .3*lay.w);
      deep = mix(.58,1.16,sqrt(lot.y)) * mix(.62,1.,smoothstep(.1,.6,ridge));
    }
    vec3 soil = mix(turf.rgb,dot(turf.rgb,vec3(.2126,.7152,.0722)) * fresh.rgb,fresh.a);
    #ifdef LAND
      // A deep stand holds its own shade, and its green is a full one.
      soil *= mix(vec3(1.),vec3(.80,.78,.58),smoothstep(.34,.80,turf.a));
    #endif
    // Dead stalks have the brightness of the field and a colour of their own.
    if (straw || hay) soil = vec3(dot(soil,vec3(.3,.6,.1))) * vec3(1.05,.98,.80);
    // What feet have laid flat is in the light along its whole length, and shows its pale side.
    deep = mix(deep,1.7,hit.laid);
    tone = soil * leaf * deep * mix(1.,body,.35 + .65*t) * mix(vec3(1.),vec3(1.34,1.30,1.16),hit.laid);
    // A gust lays the blades over and shows their pale side.
    tone *= 1. + (.34*gust - .08) * t * breeze;
    // In the great gust the whole field turns to silver.
    float silver = max(0.,gust - 1.) * (.35 + .65*t);
    tone = mix(tone,vec3(dot(tone,vec3(.3,.6,.1))) * vec3(1.12,1.15,1.04),.42 * silver) * (1. + .38*silver);
    vec3 petal = petals * blooms[kind] * (.72 + .5*more.w);
    if (flower) {
      #if RING > 2
        tone = mix(tone,petal,t * .62);
      #else
        tone = mix(tone * .9,mix(petal,tone * 1.2,kind == 7 ? .45 : .12) * (.8 + .35*t),step(RING == 1 ? .5 : .1,step1));
      #endif
    }
    float lit = litAt(foot + vec3(0.,tall*.6,0.));
    float facingSun = dot(normal,sun);
    float glance = .76 + .46*abs(facingSun);
    // What the sky alone lights is still green: the leaves round it hand their own light on.
    tone *= mix(vec3(.42,.52,.54),vec3(glance),lit);
    #ifdef LOW_SUN
      // Thin leaves glow all through where the sun falls on them. The ground knows of the shade of a mountain or a cloud.
      float sunned = smoothstep(SHADED,dot(soil,vec3(.2126,.7152,.0722)));
      tone += (flower ? vec3(0.) : soil * vec3(.62,.74,.05)) * leaf * lit * sunned * t * (.15 + .2*abs(facingSun));
      // A blade between the lens and the sun lets the light through.
      float through = max(0.,dot(-toEye,sun));
      through *= through * through;
      tone += (flower ? petal * .5 : soil) * sunlight * lit * sunned * vec3(1.05,1.12,.42) * through * t * (1.6 + .9*gust);
      vec3 half2 = normalize(sun + toEye);
      // Under a cloud nothing glistens: there it drew a white rim round every leaf of a dark field.
      float gloss = pow(max(0.,dot(normal,half2)),26.) * sunned;
      tone += sunlight * lit * gloss * t * (straw || flower ? .03 : .085);
    #endif
    #ifdef LAMPS
      #ifdef LAND
        // The moon and the sky are in the colour of the ground already. A lamp finds the leaf as it is by day.
        const vec3 rods = vec3(.16,.60,.24);
        tone = mix(tone,vec3(.80,1.,1.24) * dot(tone,rods),lampData[5].y);
        vec3 skin = flower ? blooms[kind] * .8 : soil / max(1e-4,dot(soil,vec3(.3,.6,.1))) * .20 * leaf * mix(.25,1.3,t);
        tone += underLamps(skin,at,vec3(0.),0.,1.7);
      #else
        tone = underLamps(tone,at,vec3(0.),mix(nightShare.x,nightShare.y,lit * (.35 + .65*t)),3.6);
      #endif
    #endif
    vec4 mvPosition = viewMatrix * vec4(at,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const fragmentShader = /* glsl */`
  varying vec3 tone;
  varying float edge;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // A fold down the middle of the leaf.
    gl_FragColor = vec4(tone * (.86 + .22*edge*edge),1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export type GrassCar = { root: T.Object3D, /** Nothing of the field stays on it. */ clean?: boolean, axles?: Partial<Pick<VehicleModel['axles'], 'rear' | 'rearTyre'>> }

// The painted ground is a little blue and grey for leaves that the sun shines on.
const leaves: Readonly<Record<SkyLight, readonly [number, number, number, number]>> = {
  day: [1.00, 1.18, .46, .50], sunset: [1.42, 1.12, .24, .42], rain: [.92, 1.16, .54, .40], aurora: [.80, 1.10, .86, .25],
}
/** The light on a petal that faces the sky. */
const daylight: Readonly<Record<SkyLight, readonly [number, number, number]>> = {
  day: [.92, .90, .84], sunset: [.86, .52, .34], rain: [.34, .40, .43], aurora: [.040, .062, .085],
}
export type GrassWorld = { track: Track, light: SkyLight, world: T.Object3D, still: readonly T.Object3D[], /** Its lamps light the map of the ground. */ scene?: T.Scene }

const box = new T.Box3(), clip = new T.Matrix4(), frustum = new T.Frustum(), place = new T.Vector3(), nose = new T.Vector3(), buffer = new T.Vector2()
type Parked = { /** Its place in the list. */ who: number, x: number, y: number, z: number, nx: number, nz: number, right: number, ahead: number, speed: number, away: number }

export class Meadow {
  readonly root = new T.Group()
  /** The map of the ground round each lens. Two players have one each. */
  readonly plans: MeadowPlan[] = []
  /** The same as far as the valley floor goes. */
  readonly wide: MeadowPlan[] = []
  /** Where wheels have gone over it. */
  readonly trodden = new Trodden()
  readonly shared
  /** The flowers near the lens. */
  readonly flowers: MeadowFlowers
  /** Willow, dwarf birch and what else stands taller than the grass. */
  readonly shrubs: Shrubs
  /** Seeds and petals in the wind. */
  readonly fluff: MeadowFluff
  /** What the cars wear home from the field. */
  readonly wigs: MeadowWigs
  /** What the cars and the blasts shake loose. */
  private readonly wake: MeadowWake
  private readonly fields: { ring: Ring, geometry: T.InstancedBufferGeometry, corner: T.InstancedBufferAttribute, mesh: T.Mesh }[]
  /** What darkens the ground below the blades. */
  private readonly below: { depth?: T.IUniform<number>, plan?: T.IUniform }
  private readonly noise = surfaceTexture()
  private readonly past = new WeakMap<T.Object3D, { x: number, z: number, speed: number, extent: T.Vector4 }>()
  private readonly draft: (size: typeof nearPlan) => MeadowPlan
  /** Nothing grows over the instances of this mesh any more (earth-site.ts). */
  clear(node: T.InstancedMesh) { for (const plan of [...this.plans, ...this.wide]) plan.clear(node) }
  /** Moving clouds change the light on the ground. */
  private readonly clouded: boolean
  /** Share of the blades to draw. */
  density = 1
  /** How much of a blur the meadow is to each player: 0 at a stroll, 1 at a hundred and sixty. */
  private readonly rush = [0, 0]
  /** Where cars have driven through the grass in this race. */
  tracks?: HeathTracks
  private readonly land
  private readonly half: number
  private readonly parked: Parked[] = []
  private readonly wearers: { root: T.Object3D, half: number, reach: number }[] = []
  private sown = false
  /** This field is a race's, so the first cars are those of its drivers. */
  private raced = false
  /** The lawns its maps were drawn with (meadow-tidy.ts), and the number they had. */
  private kept: readonly Lawn[] = []
  private tidied = -1
  private guests = 0
  /** Height of the ground below each square, so that squares behind a rise or above the picture are left out. */
  private readonly lies = rings.map(() => new Map<number, number>())

  constructor({ track, light, world, still, scene = new T.Scene() }: GrassWorld) {
    const ground = world.getObjectsByProperty('name', 'ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry>[]
    if (!ground.length) throw Error('No ground for the grass')
    const soil = ground[0].material
    this.below = soil instanceof T.ShaderMaterial ? { depth: soil.uniforms.meadowDepth, plan: soil.uniforms.meadowPlan } : { depth: shadeOf(soil as T.Material) }
    this.land = terrainFor(track)
    this.half = track.width / 2
    this.draft = size => new MeadowPlan(ground, [...still, ...this.standing], size, { scene, noise: this.noise })
    const plan = this.plans[0] = this.draft(nearPlan), wide = this.wide[0] = this.draft(farPlan)
    const { time } = this.land, noiseMap = { value: this.noise }, origin = { value: new T.Vector2((track.lon + 23.69) * 45400, (66.04 - track.lat) * 111500) }
    const sunny = light === 'day' || light === 'sunset'
    this.clouded = light !== 'aurora'
    // Wrappers of their own: which map they point at changes with the lens.
    this.shared = { meadowPlan: { value: plan.uniforms.meadowPlan.value }, meadowLie: { value: plan.uniforms.meadowLie.value }, meadowHerb: { value: plan.uniforms.meadowHerb.value },
      farPlan: { value: wide.uniforms.meadowPlan.value }, farLie: { value: wide.uniforms.meadowLie.value }, farHerb: { value: wide.uniforms.meadowHerb.value },
      noiseMap, time, origin, layMap: { value: layTexture() }, pixel: { value: .001 }, breeze: { value: light === 'rain' ? 1.25 : 1 }, rotor: rotorWash,
      sun: { value: skyDirection(track, light) },
      sunlight: { value: light === 'sunset' ? new T.Vector3(1.9, 1.05, .5) : new T.Vector3(1.25, 1.18, 1) },
      fresh: { value: new T.Vector4(...leaves[light].slice(0, 3), leaves[light][3] * (soil instanceof T.ShaderMaterial ? 1 : .3)) }, petals: { value: new T.Vector3(...daylight[light]) },
      stature: { value: species.map(s => s === 'none' ? new T.Vector4() : new T.Vector4(...stature[s], crowd[s] / 9)) },
      cars: { value: Array.from({ length: maxCars }, () => new T.Vector4()) },
      bodies: { value: Array.from({ length: maxCars }, () => new T.Vector4()) }, parked: { value: 0 }, trod: { value: 0 },
      sightFrom: { value: new T.Vector3() }, sight: { value: new T.Vector4() },
      trodden: { value: this.trodden.target.texture }, owners: { value: this.trodden.owners }, now: { value: 0 }, rolled: { value: 0 }, ...gusts.uniforms,
      nightShare: { value: new T.Vector2(...nightShare[light] ?? [1, 1]) }, lampMap, ...lampUniforms }
    this.root.name = 'Meadow'
    this.fields = rings.map((ring, i) => {
      const { geometry, corner } = patch(ring)
      const material = new T.ShaderMaterial({ name: 'Meadow grass r' + i, side: T.DoubleSide, lights: true, fog: true, toneMapped: false,
        defines: { RING: ring.look, SALT: i + 'u', GATHER: ring.gather, COMB: ring.levels.length + '.', STEP: ((ring.levels.length - 1) / Math.max(.01, ring.levels.at(-1)!)).toFixed(3), COMBED: ring.comb?.[0] ?? '1.', FAN: ring.comb?.[1] ?? '1.', ...(sunny && { LOW_SUN: 1, /* How light the ground is in full shade and in the sun. */ SHADED: light === 'day' ? '.060,.120' : '.036,.066' }), ...(light !== 'day' && { LAMPS: 1 }), ...(soil instanceof T.MeshStandardMaterial && { LAND: 1 }) },
        uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...T.UniformsUtils.clone(T.UniformsLib.lights), ...this.shared,
          fade: { value: new T.Vector4(...ring.fade) }, sowing: { value: new T.Vector2(ring.tile / ring.cells, ring.width) } },
        vertexShader, fragmentShader })
      const mesh = new T.Mesh(geometry, material)
      mesh.name = 'Meadow | standing grass'
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      this.root.add(mesh)
      return { ring, geometry, corner, mesh }
    })
    const sky = { ...(sunny && { LOW_SUN: 1 }), ...(light !== 'day' && { LAMPS: 1 }) }
    this.flowers = new MeadowFlowers(track, this.shared, sky)
    this.fluff = new MeadowFluff(this.shared, sky)
    this.wigs = new MeadowWigs(this.shared, sky)
    this.wake = new MeadowWake(this.land, origin.value, this.fluff, this.wigs)
    gusts.reset()
    this.shrubs = new Shrubs(track, this.shared, sky)
    this.root.add(this.flowers.root, this.shrubs.root, this.fluff.mesh, this.wigs.root)
    // The painted ground below them lies in their shade.
    this.shade(1)
  }

  private readonly standing: T.Object3D[] = []
  /** Things a mission has put on the meadow, before the first picture. */
  stand(things: readonly T.Object3D[]) {
    this.standing.push(...things)
    for (const plan of [...this.plans, ...this.wide]) plan?.stand(things)
  }

  private shade(amount: number) {
    const { depth, plan } = this.below
    if (plan) plan.value = amount ? this.shared.meadowPlan.value : null
    if (depth) depth.value = amount
  }

  /** How fast the car goes that has just met a bush. */
  private readonly gone = new T.Vector2()
  private readonly shaken = (x: number, y: number, z: number, colours: readonly number[], many: number) => {
    this.wake.shake(x, y, z, this.gone.x, this.gone.y, colours, many)
  }
  private readonly torn = (x: number, z: number, reach: number, much: number) => this.wake.burst(x, z, reach, much, this.trodden.now)
  /** The wind of a rotor goes over the grass, two and a half metres outwards. */
  private readonly pressed = (x: number, z: number, nx: number, nz: number) => this.trodden.stroke(x, z, nx * 2.5, nz * 2.5, 1.7)

  /** Where the cars stand, once a frame. They flatten what is below them and part what is beside them. */
  part(cars: readonly GrassCar[], dt: number) {
    const { parked, trodden, wearers } = this
    parked.length = wearers.length = 0
    trodden.pass(dt)
    this.shared.now.value = trodden.now
    this.shared.rolled.value = trodden.rolled
    for (const [i, car] of cars.entries()) {
      if (!car.root.visible) { trodden.leave(car.root); continue }
      place.setFromMatrixPosition(car.root.matrixWorld)
      nose.set(0, 0, -1).transformDirection(car.root.matrixWorld)
      const last = this.past.get(car.root) ?? { x: place.x, z: place.z, speed: 0, extent: measureBody(car.root) }
      if (dt > 0) last.speed = Math.min(90, Math.hypot(place.x - last.x, place.z - last.z) / dt)
      last.x = place.x
      last.z = place.z
      this.past.set(car.root, last)
      const { extent } = last, flat = Math.hypot(nose.x, nose.z) || 1, nx = nose.x / flat, nz = nose.z / flat
      if (!car.clean) wearers.push({ root: car.root, half: extent.x - .3, reach: extent.z - .45 })
      parked.push({ who: i, x: place.x, y: place.y, z: place.z, nx, nz, right: extent.x - .3, ahead: extent.z - .5, speed: last.speed, away: 0 })
      const { rear, rearTyre } = car.axles ?? {}
      if (!(dt > 0) || rear === undefined || !rearTyre) continue
      // On the road there is nothing to press down or tear out, and neither is there in the air.
      const grass = this.land.nearbyRoad(place.x, place.z) >= this.half + .6 && place.y - this.land.height(place.x, place.z) <= 1.1
      trodden.roll(car.root, { x: place.x - nx * rear, z: place.z - nz * rear, rx: -nz, rz: nx, track: rearTyre.x, width: Math.max(.42, rearTyre.width * 1.6), body: extent.x - .3 }, grass)
      if (!grass) continue
      this.wake.drive(car.root, { x: place.x, y: place.y, z: place.z, nx, nz, rear, track: rearTyre.x, right: extent.x - .3, ahead: extent.z - .5, speed: last.speed }, trodden.now, dt, i < 2 ? 1 : .45)
      this.gone.set(nx * last.speed, nz * last.speed)
      this.shrubs.brush(place.x, place.z, nx, nz, extent.x - .3, extent.z - .5, last.speed * dt, this.shaken)
    }
    this.wigs.update(wearers, dt)
    gusts.settle(trodden.now, dt, this.torn, this.pressed)
  }

  /** The field of a race, behind the loading screen: every roof is measured. */
  race(cars: readonly GrassCar[]) {
    this.raced = true
    this.part(cars, 0)
    this.wigs.fit(this.wearers)
  }

  /** No grass where a mission has trodden the ground bare (MeadowPlan.bare). */
  bare(earth: T.Mesh) { for (const plan of [...this.plans, ...this.wide]) plan.bare(earth) }

  /** The race starts again in a field that nobody has driven in. */
  reset() {
    this.trodden.reset()
    this.fluff.reset()
    this.wake.reset()
    this.wigs.reset()
    gusts.reset()
  }

  /** The cars that this lens may see in the grass, the nearest first. */
  private near(eye: T.Vector3) {
    const { parked, shared } = this
    for (const car of parked) car.away = Math.hypot(car.x - eye.x, car.z - eye.z)
    parked.sort((a, b) => a.away - b.away)
    let n = 0
    for (const { x, y, z, nx, nz, right, ahead, speed, away } of parked) {
      if (n === maxCars || away > 120) break
      // Turn a place in the valley into metres right of the car and ahead of it.
      shared.cars.value[n].set(x, z, nx, -nz)
      shared.bodies.value[n].set(right, ahead, speed, y)
      n++
    }
    shared.parked.value = n
    this.guests = n
    shared.trod.value = this.trodden.lies ? 1 : 0
  }

  /** In a race nothing stands higher than the line from a driver's lens to the sills of his own car. A lens in the car, or one that films from afar, asks for nothing. */
  private watch(eye: T.Vector3, seat: 0 | 1) {
    const { sight: { value: sight }, sightFrom } = this.shared, own = this.raced ? this.parked.find(car => car.who === seat) : undefined
    sightFrom.value.copy(eye)
    if (own && own.away > 3 && own.away < 14) sight.set(own.x, own.z, own.y + .4, own.right + .35)
    else sight.set(0, 0, 0, 0)
  }

  /** The cars that may bend something in a square, a bit for each: those that stand near it or have just gone by. */
  company(x: number, z: number, tile: number) {
    const { cars, bodies } = this.shared, half = tile / 2, own = tile * .71
    let bits = 0
    for (let i = 0; i < this.guests; i++) {
      const car = cars.value[i], { z: speed, y: ahead } = bodies.value[i], dx = x + half - car.x, dz = z + half - car.y
      const along = dx * car.z - dz * car.w, aside = Math.abs(dx * car.w + dz * car.z)
      if (aside < own + 7 && along < ahead + own + 2 && along > -(ahead + own + (speed > 6 ? 28 : 2))) bits |= 1 << i
    }
    return bits
  }

  /** Something that must not see the grass, like the small picture in a mirror. */
  without(draw: () => void) {
    this.root.visible = false
    this.shade(0)
    try { draw() } finally {
      this.root.visible = true
      this.shade(1)
    }
  }

  /** Lowest and highest blade of a square, stored as the middle and the half. */
  private lie(ring: number, i: number, j: number, tile: number) {
    // Small enough for a whole number, and no two places of one valley share it.
    const lies = this.lies[ring], key = (i & 32767) * 32768 + (j & 32767)
    let y = lies.get(key)
    if (y === undefined) {
      // Everywhere the lens has been stays known, up to a whole lap of the longest course.
      if (lies.size > 20000) lies.clear()
      lies.set(key, y = this.land.height((i + .5) * tile, (j + .5) * tile))
    }
    return y
  }

  /** Hands the programs of its maps to the driver, while the scene links. */
  link(renderer: T.WebGLRenderer) {
    this.plans[0]?.link(renderer, this.tracks)
    this.wide[0]?.link(renderer)
    this.trodden.link(renderer)
  }

  /** Before a picture: the map round this lens and the squares it can see. rows is the height of the picture in pixels. */
  prepare(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, seat: 0 | 1 = 0, rows = renderer.getDrawingBufferSize(buffer).y) {
    camera.updateMatrixWorld()
    const eye = place.setFromMatrixPosition(camera.matrixWorld), { shared } = this
    const plan = this.plans[seat] ??= this.draft(nearPlan), wide = this.wide[seat] ??= this.draft(farPlan)
    if (tidy.version !== this.tidied) {
      // Somebody works here now, or has packed up: these places are drawn again.
      const { value: origin } = shared.origin
      tidy.fill(origin)
      const kept = [...tidy.lawns], changed = this.tidied < 0 ? [] : [...this.kept.filter(l => !kept.includes(l)), ...kept.filter(l => !this.kept.includes(l))]
      for (const { x, z, radius, tall } of changed) if (tall < Infinity) for (const map of [...this.plans, ...this.wide]) map.forget(x, z, radius + 3)
      this.kept = kept
      this.tidied = tidy.version
      this.shrubs.forget()
    }
    plan.follow(renderer, eye, Math.min(reachOfPlan, meadowReach + 2), this.clouded, this.tracks, 4)
    wide.follow(renderer, eye, Math.min(reachOf(farPlan), farReach + 4), this.clouded, undefined, 4, 2)
    this.trodden.draw(renderer)
    this.fluff.prepare(this.trodden.now)
    this.near(eye)
    this.watch(eye, seat)
    // The car that this lens follows. It takes a second to thin out, so no blade is seen to go.
    const pace = Math.min(1, Math.max(0, ((this.parked[0]?.speed ?? 0) - 14) / 30)), rush = this.rush[seat] += Math.min(.02, Math.max(-.02, pace - this.rush[seat]))
    shared.meadowPlan.value = plan.uniforms.meadowPlan.value
    shared.meadowLie.value = plan.uniforms.meadowLie.value
    shared.meadowHerb.value = plan.uniforms.meadowHerb.value
    shared.farPlan.value = wide.uniforms.meadowPlan.value
    shared.farLie.value = wide.uniforms.meadowLie.value
    shared.farHerb.value = wide.uniforms.meadowHerb.value
    this.shade(1)
    shared.pixel.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, rows))
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    const company = (x: number, z: number, tile: number) => this.company(x, z, tile)
    this.flowers.prepare(eye, frustum, company, this.sown ? 5 : Infinity)
    this.shrubs.prepare(eye, frustum, company, this.sown ? 5 : Infinity, seat)
    this.sown = true
    for (const [level, { ring, geometry, corner, mesh }] of this.fields.entries()) {
      const { tile, cells, fade } = ring, reach = fade[3], at = corner.array as Float32Array
      // Only what differs from the last picture goes to the card.
      let n = 0, from = Infinity, to = 0
      for (let j = Math.floor((eye.z - reach) / tile); j * tile < eye.z + reach; j++) for (let i = Math.floor((eye.x - reach) / tile); i * tile < eye.x + reach; i++) {
        const x = i * tile, z = j * tile
        const dx = Math.max(x - eye.x, eye.x - x - tile, 0), dz = Math.max(z - eye.z, eye.z - z - tile, 0)
        if (dx * dx + dz * dz > reach * reach) continue
        const y = this.lie(level, i, j, tile), slope = tile * .75, dy = Math.max(0, Math.abs(eye.y - y) - slope - .7)
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue
        const wx = Math.max(Math.abs(x - eye.x), Math.abs(x + tile - eye.x)), wz = Math.max(Math.abs(z - eye.z), Math.abs(z + tile - eye.z))
        const wy = Math.abs(eye.y - y) + slope + .7
        if (fade[0] > 0 && wx * wx + wz * wz + wy * wy < fade[0] * fade[0]) continue
        // Banks as steep as grass can hold on to.
        box.min.set(x - .6, y - slope - .3, z - .6)
        box.max.set(x + tile + .6, y + slope + .7, z + tile + .6)
        if (!frustum.intersectsBox(box) || n === room) continue
        const k = 3 * n++, a = i * cells, b = j * cells, near = ring.far ? 0 : this.company(x, z, tile)
        if (at[k] === a && at[k + 1] === b && at[k + 2] === near) continue
        at[k] = a
        at[k + 1] = b
        at[k + 2] = near
        from = Math.min(from, k)
        to = k + 3
      }
      geometry.instanceCount = n
      if (to) send(corner, from, to)
      const thin = rush * (ring.rush ?? 0)
      ;(mesh.material as T.ShaderMaterial).uniforms.sowing.value.y = ring.width * (1 + .62 * thin)
      geometry.setDrawRange(0, Math.round(this.density * (1 - thin) * cells * cells) * (ring.levels.length * 2 - 1) * 3)
    }
  }

  dispose() {
    this.shade(0)
    for (const plan of [...this.plans, ...this.wide]) plan.dispose()
    this.trodden.dispose()
    this.flowers.dispose()
    this.shrubs.dispose()
    this.fluff.dispose()
    this.wigs.dispose()
    this.shared.layMap.value.dispose()
    this.noise.dispose()
    for (const { geometry, mesh } of this.fields) {
      geometry.dispose()
      ;(mesh.material as T.Material).dispose()
    }
  }
}
