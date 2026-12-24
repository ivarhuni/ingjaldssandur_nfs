import * as T from 'three'
import { coatRow, type Coat as Fur } from './creatures/coats'
import { Herd } from './creatures/herd'
import { packOf, type Species } from './creatures/pack'
import { Beast, Rig, sheepWay, type Frame4, type Gait, type Ground } from './creatures/rig'
import { SoftCoat, SoftGrid, SoftSheet, softGLSL, type SoftOptions } from './coat-soft'
import { Suds } from './coat-suds'
import type { Dirt } from './coat-look'

// Animals one can wash: the bodies of the valley (creatures/herd.ts), each with a soft coat
// of its own over its hide. Foam hangs on them and goes along when they lean, look and
// shake themselves. The first one in the list is row 0 of the herd and of the coats.

const walk: Gait = { beat: [.25, .75, 0, .5], duty: .64, stride: [.62, .44], lift: .075, knee: .80, hock: .42, bob: .010, times: 2, rock: .010, bend: .008, nod: .055 }
const trot: Gait = { beat: [.5, 0, 0, .5], duty: .42, stride: [.80, .30], lift: .13, knee: 1.35, hock: .80, bob: .030, times: 2, rock: .014, bend: .012, nod: .02 }
const romp: Gait = { beat: [.44, .56, 0, .10], duty: .28, stride: [1.25, .22], lift: .20, knee: 1.55, hock: 1.10, bob: .090, times: 1, rock: .15, bend: .09, nod: .06 }
/** A calf: a slow swinging walk, and a romp with all four in the air. */
export const calfWay: Frame4 = { ...sheepWay, gaits: [[1.4, walk], [3.1, trot], [99, romp]], neck: .02, nape: .02, head: -.02, tail: 0, bite: .40, down: .38, ears: 'side', stream: 1.3 }
/** The colours of Icelandic calves: skjöldótt, hyrnt eða kollótt, all of them soft. low: legs, belly and tail; spot: the white. */
export const calfCoats = {
  red: { coat: 0x9a5230, low: 0xb98860, belly: .7, legs: .3, spot: 0xf3ecde, spots: .16, nose: 0xc98f82 },
  pied: { coat: 0x2f2826, low: 0x3a322e, belly: .3, legs: .3, spot: 0xf3efe6, spots: .56, nose: 0x5a4642 },
  dun: { coat: 0xb98f60, low: 0xe2cba4, belly: 1, legs: .5, spot: 0xf5eee0, spots: .30, nose: 0xb98678 },
  white: { coat: 0xeee6d8, low: 0xf4eee4, belly: .8, legs: .2, spot: 0x8a5a3c, spots: .42, nose: 0xd59a90 },
} as const satisfies Record<string, Fur>
/** Dark round eyes. */
export function calfRow(name: keyof typeof calfCoats) { const row = coatRow(calfCoats[name], true); row[12] = -Math.max(row[12], .001); return [...row, 0] }

export interface BatherOptions extends SoftOptions {
  dirt?: readonly Dirt[]
  /** Metres of one cube, how many lumps of foam on each, and their size. */
  cell?: number, suds?: number, bubble?: number
}
export class Bathers {
  readonly root = new T.Group()
  readonly herd: Herd<Beast>
  readonly beasts: Beast[]
  readonly coats: SoftCoat[]
  readonly sheet: SoftSheet
  readonly suds: Suds
  private readonly back: number
  private readonly m = new T.Matrix4()
  /** Nothing when the animal's file is not here. */
  static of(name: Species, way: Frame4, rows: readonly (readonly number[])[], o: BatherOptions) { return packOf(name) ? new Bathers(name, way, rows, o) : undefined }
  private constructor(name: Species, way: Frame4, rows: readonly (readonly number[])[], o: BatherOptions) {
    const pack = packOf(name)!, copy = pack.copy(0), n = copy.position.length / 3, at = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) at[3 * i + k] = copy.low[k] + copy.position[3 * i + k] / 65535 * copy.size[k]
    this.sheet = new SoftSheet(new SoftGrid([{ position: at, index: copy.index }], o.cell ?? .045), rows.length, o.dirt)
    this.herd = new Herd<Beast>(pack, new Rig(pack, way), rows.length, 'bathing ' + name, 1)
    this.beasts = rows.map((coat, i) => { const b = new Beast(0, 0, 0, 1, (i * .37 + .11) % 1); b.coat = coat; return b })
    this.herd.beasts.push(...this.beasts)
    this.coats = rows.map((_, i) => new SoftCoat(this.sheet, i, undefined, o))
    this.back = Math.max(0, pack.bone('loin'))
    // ---- the hide learns what lies on it
    const seen = new Set<T.Material>()
    this.herd.root.traverse(x => { if (x instanceof T.Mesh && x.material instanceof T.MeshLambertMaterial) seen.add(x.material) })
    for (const m of seen) if (m.name === 'Creatures · hide') {
      const before = m.onBeforeCompile, key = m.customProgramCacheKey()
      m.onBeforeCompile = (shader, renderer) => {
        before.call(m, shader, renderer)
        Object.assign(shader.uniforms, this.sheet.uniforms)
        shader.vertexShader = 'varying float vRow;\n' + shader.vertexShader.replace('vec3 transformed = out3;', 'vec3 transformed = out3; vRow = beast;')
        shader.fragmentShader = 'varying float vRow;\n' + softGLSL(this.sheet) + shader.fragmentShader.replace('diffuseColor.rgb = fur;', `if (kind != 5) {
          float rough3 = .9, hides3, high3; vec3 glow3, face3 = normalize(cross(dFdx(vRest),dFdy(vRest)) + vec3(1e-6));
          softLies(vRest,face3,floor(vRow + .5),fur,rough3,hides3,high3,glow3);
          hideBack *= 1. - .85*hides3; hideSheen *= 1. - hides3; hideGloss = mix(hideGloss,.5*(1. - rough3),hides3); hideCurl *= 1. - hides3; hideAo = mix(hideAo,.92,hides3);
          totalEmissiveRadiance += glow3;
        }
${name === 'calf' ? `// A calf's coat is short: its tufts lie on the hide and throw no dark at their roots.
        if (kind == 1 || kind == 8) { hideAo = mix(hideAo,vOpen,.8); hideWrap = .7; hideBack = max(hideBack,.4); }` : ''}
        diffuseColor.rgb = fur;`)
      }
      m.customProgramCacheKey = () => key + '+soft' + this.sheet.rows + (name === 'calf' ? '+calf' : '')
      m.needsUpdate = true
    }
    // ---- foam hangs on the bones of the nearest point
    const { joint, weight } = copy, list = Array.from({ length: n }, (_, i) => i).filter(i => i % 3 === 0 || n < 4000)
    this.suds = new Suds(this.sheet, o.suds ?? 420, o.bubble ?? 1, { herd: (this.herd as unknown as { texture: T.Texture }).texture, carry: (x, y, z) => {
      let best = Infinity, k = 0
      for (const i of list) { const d = (at[3 * i] - x) ** 2 + (at[3 * i + 1] - y) ** 2 + (at[3 * i + 2] - z) ** 2; if (d < best) { best = d; k = i } }
      return { joint: [joint[4 * k], joint[4 * k + 1], joint[4 * k + 2]], weight: [weight[4 * k] / 255, weight[4 * k + 1] / 255, weight[4 * k + 2] / 255] }
    } })
    this.root.add(this.herd.root, this.suds.mesh)
    this.root.name = 'Bathing ' + name
  }
  /** Moves them on. ground: what they stand on. */
  update(dt: number, eyes: readonly T.Vector3[], ground: Ground) {
    this.herd.update(dt, eyes, ground, true)
    this.coats.forEach((c, i) => { c.place(this.herd.bone(i, this.back, this.m)); c.update(dt) })
    this.beasts.forEach((b, i) => { const wet = Math.min(1, this.coats[i].wet * 3); b.wet = Math.max(b.wet - dt * (wet < .1 ? .3 : .02), wet) })
    this.sheet.update(dt)
  }
  dispose() { this.herd.dispose(); this.suds.dispose(); this.sheet.dispose(); this.root.removeFromParent() }
}
