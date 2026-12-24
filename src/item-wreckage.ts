import * as T from 'three'
import { aloft } from './aloft'
import type { AirField } from './air-field'
import type { FilmedBlast } from './blast-film'
import { unit } from './item-atlas'
import { coated, forged } from './item-models/coat'
import { farm, ramHorn } from './item-farm-models'
import { arc, type Cut, type Forge } from './item-models/forge'
import { stock as s } from './item-models/paints'
import { haySlab, Pieces, steelBar, type PieceWays } from './pieces'

// What a shot was made of, once it has gone off: the nose of a rocket, its fins
// and the split halves of its tube, the bowls and the sprung legs of a mine, the
// flakes a bale peels into, the shell of an egg, the horns and wheels of a wooden ram,
// squares of waffle, the rags of a balloon. They leave the blast, hop on the real ground and lie
// there for a while (pieces.ts). Only where there is real air over the road;
// the other tiers keep the loose fragments of the blast kit.

type Part = 'nose' | 'tube' | 'fin' | 'bowl' | 'leg' | 'flake' | 'shard' | 'horn' | 'wheel' | 'waffle' | 'rag'
interface Kind { draw:(f:Forge)=>void, ways:PieceWays, room:number }
const tin:PieceWays = {bounce:.40, grip:.40, drag:.34}, crisp:PieceWays = {bounce:.30, grip:.55, drag:.7}, limp:PieceWays = {bounce:.10, grip:.8, drag:1.9}

const kinds:Readonly<Record<Part,Kind>> = {
  nose:{room:16, ways:tin, draw:f=>{
    const cuts:Cut[]=[]
    for(let i=0;i<=8;i++){const t=1-i/8;cuts.push([-.17-.34*t,.092*Math.pow(1-t**1.9,.72),s.attack])}
    f.turn([...cuts,[-.160,.099,s.brass],[-.128,.099,s.brass],[-.124,.092,s.soot],[-.090,.090,s.soot],[-.100,.080,s.soot],[-.150,.078,s.dark],[-.150,0,s.dark]].map(([z,r,p])=>[(z as number)+.28,r,p] as Cut),{sides:18,wear:1})
  }},
  // Half of the tube, torn open along its seam.
  tube:{room:32, ways:tin, draw:f=>f.at([0,-.045,0],()=>{
    f.turn([[-.20,.088],[-.21,.095,s.soot],[-.10,.093,s.attack],[.02,.092,s.cream],[.09,.092,s.cream],[.16,.092,s.attack],[.19,.097,s.brass],[.21,.097,s.brass],[.21,.086,s.soot],[-.20,.086,s.soot]],{sides:20,from:.10,to:Math.PI-.10,wear:1})
  })},
  fin:{room:40, ways:tin, draw:f=>f.at([-.13,-.06,0],()=>{
    f.plate([[.086,-.10],[.176,.075],[.176,.215],[.086,.150]],.0100,s.attack,{bevel:.003,fillet:[0,.02,.014,0]})
    f.plate([[.150,.045],[.1775,.095],[.1775,.216],[.150,.204]],.0116,s.cream,{bevel:.002})
  })},
  bowl:{room:16, ways:steelBar, draw:f=>f.at([0,-.10,0],()=>f.at([0,0,0],()=>{
    const out=Array.from({length:8},(_,i)=>{const a=i/7*Math.PI*.44;return [.022+.215*Math.sin(a),.262*Math.cos(a)**.82,s.attack] as Cut})
    f.turn([[0,.270],[0,.302,s.dark],[.022,.302,s.attack],...out,[.246,.068,s.steel],[.262,.068,s.steel],[.262,.040,s.soot],[.235,.040,s.soot],[.200,.120,s.soot],[.120,.215,s.soot],[.010,.250,s.soot]],{sides:26,wear:1})
  },[-Math.PI/2,0,0]))},
  leg:{room:24, ways:steelBar, draw:f=>{
    f.rod([0,0,-.17],[0,0,.13],.0135,s.bright)
    f.at([0,0,-.10],()=>f.coil(.0235,.0046,.15,6,s.steel))
    f.at([0,0,.13],()=>f.turn([[-.010,0],[-.010,.030,s.rubber],[.022,.048,s.rubber],[.034,.046,s.rubber],[.034,0,s.rubber]],{wear:0}))
    f.at([0,0,-.19],()=>f.turn([[0,0],[0,.026,s.steel],[.040,.026,s.steel],[.040,0,s.steel]]))
  }},
  // A bale is rolled in flakes, and that is how it comes apart.
  flake:{room:48, ways:haySlab, draw:f=>{
    const lot=(i:number)=>{const x=Math.sin(i*91.7+3.1)*43758.5453;return x-Math.floor(x)}
    for(let i=0;i<4;i++)f.at([.02*(lot(i)-.5),-.055+.036*i,.03*(lot(i+9)-.5)],()=>f.plate([[-.26,-.16],[-.05,-.19],[.20,-.17],[.27,-.02],[.22,.16],[-.02,.19],[-.24,.14]].map(([x,y],k)=>[x*(.86+.26*lot(7*i+k)),y*(.86+.26*lot(7*i+k+40))] as [number,number]),.036,i%2 ? s.stubble : s.hay,{bevel:.010}),[Math.PI/2+.10*(lot(i+3)-.5),.10*(lot(i+5)-.5),0])
    for(let i=0;i<30;i++){const a=6.283*lot(i+100), l=.07+.12*lot(i+200);f.at([.22*Math.cos(a),(lot(i+300)-.5)*.12,.15*Math.sin(a)],()=>f.block([l/2,0,0],[l,.0042,.0055],i%3 ? s.hay : s.stubble,{bevel:.0004}),[0,-a+.8*(lot(i+400)-.5),.7*(lot(i+500)-.5)])}
  }},
  // Tractor egg: white outside, yolk inside, with a broken edge.
  shard:{room:40, ways:crisp, draw:f=>f.at([0,-.50,0],()=>{
    for(const [z,w,a,b] of [[-.17,.13,1.22,1.86],[0,.17,1.05,2.12],[.17,.14,1.30,1.96]] as const){
      const r=(t:number)=>Math.sqrt(.55*.55-(z+t)*(z+t)*.8), long=[-w*.62,0,w*.62]
      f.turn([[long[0],r(long[0])-.034],...long.map(t=>[t,r(t),s.paper] as Cut),...[...long].reverse().map(t=>[t,r(t)-.034,farm.yolk] as Cut)].map(([t,q,p])=>[z+(t as number),q,p] as Cut),{sides:14,from:a,to:b,wear:0})
    }
  })},
  horn:{room:8, ways:steelBar, draw:f=>f.at([-.15,0,0],()=>ramHorn(f,1))},
  wheel:{room:16, ways:tin, draw:f=>f.turn([[-.028,0],[-.028,.030,s.brass],[-.020,.060,s.attack],[-.022,.082,s.attack],[-.024,.105,s.rubber],[.024,.105,s.rubber],[.022,.082,s.attack],[.020,.060,s.attack],[.028,.030,s.brass],[.028,0,s.brass]],{sides:20})},
  // A bite of waffle with its squares.
  waffle:{room:36, ways:crisp, draw:f=>f.at([0,0,0],()=>{
    f.plate([[-.17,-.15],[.05,-.18],[.18,-.09],[.16,.13],[-.02,.17],[-.15,.10]],.030,farm.batter,{bevel:.008})
    for(let i=-1;i<=1;i++){
      f.block([i*.095,-.005,0],[.022,.24-.03*Math.abs(i),.062],farm.baked,{bevel:.006})
      f.block([.005,i*.085,0],[.28-.04*Math.abs(i),.022,.062],farm.baked,{bevel:.006})
    }
  },[Math.PI/2,0,0])},
  // Thin red rubber that has let go.
  rag:{room:30, ways:limp, draw:f=>f.at([0,-.30,0],()=>f.turn([[-.16,.286],[-.17,.305,farm.balloon],[-.05,.318,farm.balloon],[.08,.312,farm.balloon],[.18,.292,farm.balloon],[.17,.280,farm.balloon],[.05,.300,farm.balloon],[-.06,.304,farm.balloon],[-.16,.286,farm.balloon]],{sides:22,from:1.02,to:2.05,wear:0}))},
}

/** What each thing falls apart into: how many of a part, how large. */
export const wrecks:Readonly<Record<string,readonly (readonly [part:Part, count:number, size:number])[]>> = {
  bazooka:[['nose',1,1.35],['tube',2,1.35],['fin',4,1.35]],
  homing:[['nose',1,2.1],['tube',4,2.0],['fin',4,2.1]],
  mine:[['bowl',2,1.35],['leg',3,1.35]],
  straw:[['flake',14,1]],
  egg:[['shard',13,1.25]],
  ram:[['horn',2,2.1],['wheel',4,2.1]],
  waffle:[['waffle',11,1.25]],
  balloon:[['rag',12,1.3]],
}
const way = new T.Vector3(), spin = new T.Vector3(), at = new T.Vector3(), size = new T.Vector3(), turn = new T.Quaternion(), euler = new T.Euler(), matrix = new T.Matrix4(), tint = new T.Color()

// A part that flies at the lens gets out of its way: it shrinks inside eight metres,
// where the driver's own car is.
// The paint as it is made, before a race hangs its own sun and clouds on it: this one gets those itself.
const broken = coated.clone(), paint = coated.onBeforeCompile, paintKey = coated.customProgramCacheKey
broken.name = 'Broken item'
broken.onBeforeCompile = (shader, renderer) => {
  paint.call(coated, shader, renderer)
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', () =>
    'transformed = mix(pieceAt,transformed,smoothstep(3.5,8.,distance(cameraPosition,pieceAt)));\n#include <project_vertex>')
}
broken.customProgramCacheKey = () => paintKey.call(coated) + ' broken'

export class ItemWreckage {
  readonly root = new T.Group()
  private readonly parts = new Map<Part,Pieces>()
  private readonly seconds = {value:0}
  // Which events have been here, and when.
  private readonly known = new Float64Array(16).fill(-1)
  private readonly when = new Float64Array(16)
  private last = 0
  private readonly whole = {kind:'', size:'M' as FilmedBlast['size'], x:0, y:0, z:0, radius:4, seed:0}

  constructor() {
    this.root.name = 'Broken items'
    const ground = (camera:T.Camera) => aloft.air?.ground(camera)
    for(const [name,{draw,ways,room}] of Object.entries(kinds) as [Part,Kind][]) {
      const made = new Pieces(forged(draw, true), broken, room, `Broken item | ${name}`, ways, ground, this.seconds)
      this.parts.set(name, made)
      this.root.add(made.mesh)
    }
  }

  /** Whether this blast throws parts of its own, so the kit's loose fragments stay away. */
  has(b:Pick<FilmedBlast,'kind'>) { return !!aloft.air && !!wrecks[b.kind ?? ''] }

  /** The same for something with a picture of its own (item-farm-show.ts): asked in every frame and by every seat, it breaks once. high: how far over the road. */
  once(id:number, kind:string, x:number, y:number, z:number, age:number, high = 0) {
    const {air} = aloft
    if(!air) return 0
    for(let i = 0; i < 16; i++) if(this.known[i]===id && Math.abs(air.seconds - this.when[i]) < 4) return 0
    this.known[this.last] = id
    this.when[this.last] = air.seconds
    this.last = (this.last + 1) % 16
    const b = this.whole
    b.kind = kind; b.x = x; b.y = y; b.z = z; b.seed = id * 2654435761 >>> 0
    return this.add(b, age, air, high)
  }

  /** The parts of one shot leave. Once for each blast; everything follows from its seed. */
  add(b:Pick<FilmedBlast,'kind'|'size'|'x'|'y'|'z'|'radius'|'seed'>, age:number, air:AirField, high = 0) {
    const recipe = wrecks[b.kind ?? '']
    if(!recipe) return 0
    const start = air.seconds - age, small = b.size==='S', straw = b.kind==='straw'
    let n = 0
    for(const [part,count,scale] of recipe) for(let i = 0; i < count; i++, n++) {
      const lot = (k:number) => unit(b.seed, 31 * 97 + n, k)
      // Golden angle, so that no two parts leave side by side.
      const theta = 6.283 * (n * .618 + .16 * lot(0)), lift = straw ? .35 + .75 * lot(1) : .55 + .70 * lot(1)
      const v = (small ? 2.6 + 2.6 * lot(2) : straw ? 3.5 + 6 * lot(2) : 5.5 + 6 * lot(2)) * Math.sqrt(Math.max(.6, Math.min(b.radius, 6) / 4))
      const cos = Math.cos(theta), sin = Math.sin(theta), away = straw ? .45 : .22
      at.set(b.x + cos * away, b.y + high + (small ? .1 : .45) + .3 * lot(3), b.z + sin * away)
      way.set(cos * Math.cos(lift) * v, Math.sin(lift) * v + (small ? .8 : 1.6), sin * Math.cos(lift) * v)
      spin.set(lot(4) - .5, .6 * (lot(5) - .5), lot(6) - .5).normalize().multiplyScalar((straw ? 3 : 7) + 9 * lot(7))
      turn.setFromEuler(euler.set(6.283 * lot(8), 6.283 * lot(9), 6.283 * lot(10)))
      // Some of it has been nearer to the fire than the rest.
      const near = straw || small ? 1 : .42 + .58 * lot(11)
      this.parts.get(part)!.add(matrix.compose(at, turn, size.setScalar(scale * (straw ? .75 + .6 * lot(12) : 1))), start, way, spin, 9 + 6 * lot(13), b.y, tint.setRGB(near, near * (.94 + .06 * near), near * (.88 + .12 * near)), lot(14))
    }
    return n
  }

  /** Before each view; warm shows one of each so the card knows them. */
  flush(warm = false) {
    this.seconds.value = aloft.air?.seconds ?? 0
    for(const p of this.parts.values()) p.flush(warm)
  }
  get live() { for(const p of this.parts.values()) if(p.mesh.visible) return true; return false }
  reset() { this.known.fill(-1); for(const p of this.parts.values()) p.reset() }
}
