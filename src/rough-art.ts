import * as T from 'three'
import { clearOfLens } from './lens-clear'
import type { Toy } from './rough-plan'
import { activeGraphics } from './graphics'
import { roughPlan } from './rough-plan'
import { HeathTracks } from './rough-tracks'
import { backAfter, type RoughState } from './rough-run'
import type { SkyLight } from './sky'
import { landAt, terrainFor } from './terrain-height'
import type { SceneState } from './replay'
import { heathToys, toyActs, toyWater, type HeathToys } from './toy-heath'
import type { Track, VehicleModel } from './types'

// What stands in the heath, drawn. The one place where the stage meets the toys:
// valley.ts builds it, stage.ts calls update once a frame and reset at the grid.
// Until the roughtoys lane's models land these are plain shapes of the right
// size in the right place, that fly apart when a car goes through them.

export interface RoughArt {
  readonly root: T.Object3D
  /** The ruts that stay in the grass for the whole race. */
  readonly tracks: HeathTracks
  /** state is undefined for a replay or a race without a heath. */
  /** The modelled ones, if their files are here. */
  readonly real?: HeathToys
  update(state: RoughState | undefined, time: number, dt: number, race?: SceneState, machines?: readonly VehicleModel[], seats?: number): void
  reset(): void
}

type Form = 'box' | 'roll' | 'shoe' | 'orb' | 'dome' | 'sheet'
interface Piece { form: Form, toy: Toy, slot: number, x: number, y: number, z: number, turn: T.Quaternion, size: T.Vector3, loose: boolean, seed: number }

const forms: Record<Form, () => T.BufferGeometry> = {
  box: () => new T.BoxGeometry(1, 1, 1),
  roll: () => new T.CylinderGeometry(.5, .5, 1, 20).rotateZ(Math.PI / 2),
  shoe: () => new T.TorusGeometry(.5, .11, 8, 26, Math.PI * 1.62).rotateZ(Math.PI * 1.69),
  orb: () => new T.IcosahedronGeometry(.5, 3),
  dome: () => new T.SphereGeometry(.5, 18, 10, 0, 7, 0, Math.PI / 2),
  sheet: () => new T.BoxGeometry(1, 1, 1, 1, 1, 1),
}
const wraps = [0xf2f4f0, 0xf2f4f0, 0xa9d8b4, 0xf0a3bd, 0x24282a]
const up = new T.Vector3(0, 1, 0), e = new T.Euler()
// A string shows its next shoes, not the whole valley's: they grow out of nothing ahead.
const near = (shader: T.WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed *= smoothstep(135., 95., distance((modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, cameraPosition));`)
}

export function roughArt(track: Track, light: SkyLight, winter: boolean, real = heathToys(track, light, winter)): RoughArt {
  const root = new T.Group(), { toys } = roughPlan(track, winter), land = terrainFor(track)
  // real: the modelled ones; plain shapes stand in for the kinds that have no model yet.
  if (real) root.add(real.root)
  root.name = 'Heath toys'
  const tracks = new HeathTracks(track, winter, activeGraphics().model === 'low')
  root.add(tracks.mesh)
  const pieces: Piece[] = [], colours: number[] = [], per = { box: [], roll: [], shoe: [], orb: [], dome: [], sheet: [] } as Record<Form, Piece[]>
  const right = new T.Vector3(), ahead = new T.Vector3(), at = new T.Vector3(), basis = new T.Matrix4()
  for (const toy of toys) {
    if (real && (toyActs[toy.kind] || toyWater.has(toy.kind))) continue
    const f = track.at(toy.s), c = Math.cos(toy.yaw), s = Math.sin(toy.yaw), flat = Math.hypot(f.forward.x, f.forward.z)
    ahead.set(f.forward.x / flat * c + f.right.x * s, 0, f.forward.z / flat * c + f.right.z * s)
    right.crossVectors(ahead, up).normalize()
    const stand = new T.Quaternion().setFromRotationMatrix(basis.makeBasis(right, up, ahead.clone().negate()))
    // u ahead, v right, h over the ground under that very point.
    const put = (form: Form, colour: number, u: number, v: number, h: number, l: number, w: number, t: number, loose = true, rx = 0, ry = 0, rz = 0) => {
      at.copy(f.position).addScaledVector(f.right, toy.x).addScaledVector(ahead, u).addScaledVector(right, v)
      const list = per[form], piece = { form, toy, slot: list.length, x: at.x, y: land.height(at.x, at.z) + h, z: at.z,
        turn: stand.clone().multiply(new T.Quaternion().setFromEuler(e.set(rx, ry, rz))), size: new T.Vector3(w, t, l), loose, seed: Math.abs(Math.sin(pieces.length * 12.9898) * 43758.5453) % 1 }
      list.push(piece); pieces.push(piece); colours.push(colour)
    }
    const hw = toy.width / 2, wrap = wraps[toy.id % wraps.length]
    switch (toy.kind) {
      case 'gate':
        for (const v of [-hw, hw]) put('box', 0x8a6a3a, 0, v, .75, .2, .2, 1.7, false)
        for (let i = 0; i < 4; i++) for (const v of [-hw / 2, hw / 2]) put('box', 0xf6c21c, 0, v, .35 + i * .36, .06, hw - .05, .2)
        put('shoe', 0xffc83a, -.1, 0, 1, .7, .7, .7)
        break
      case 'shoe': put('shoe', 0xffbd2a, 0, 0, toy.size, 1.25, 1.25, 1.25); break
      case 'bale': put('roll', wrap, 0, 0, toy.size / 2, toy.size, 1.2, toy.size); break
      case 'snowball': put('orb', 0xf4f8ff, 0, 0, toy.size / 2, toy.size, toy.size, toy.size); break
      case 'pyramid': {
        const rows = toy.size > 6 ? 4 : 3
        for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) put('roll', wraps[(toy.id + r + i) % wraps.length], 0, (i - (rows - r - 1) / 2) * 1.4, .68 + r * 1.18, 1.35, 1.2, 1.35, true, 0, Math.PI / 2)
        break
      }
      case 'haystack': for (let i = 0; i < 5; i++) put('dome', 0xd9b65a, Math.cos(i * 1.3) * .5 * i / 4, Math.sin(i * 1.3) * .5 * i / 4, i * .3, 3.4 - i * .5, 3.4 - i * .5, 2.4); break
      case 'trampoline':
        put('roll', 0x15181c, 0, 0, toy.size, toy.width * .86, .05, toy.width * .86, false, 0, 0, Math.PI / 2)
        put('roll', 0x2f7ff0, 0, 0, toy.size - .06, toy.width, .1, toy.width, false, 0, 0, Math.PI / 2)
        for (let i = 0; i < 6; i++) put('box', 0xb9c2c8, Math.cos(i * 1.047) * hw * .93, Math.sin(i * 1.047) * hw * .93, toy.size / 2, .07, .07, toy.size, false)
        break
      case 'goal':
        for (const v of [-hw, hw]) put('box', 0xffffff, 0, v, toy.size / 2, .16, .16, toy.size, false)
        put('box', 0xffffff, 0, 0, toy.size, .16, toy.width + .16, .16, false)
        put('box', 0xdfe8ee, 2.2, 0, toy.size * .4, .04, toy.width, toy.size * .8, false)
        break
      case 'mud': case 'puddle': case 'pond': {
        const n = Math.max(1, Math.round(toy.length / 3)), m = Math.max(1, Math.round(toy.width / 3))
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) put('roll', toy.kind === 'mud' ? 0x4a3323 : toy.kind === 'pond' ? 0xcfe6f2 : 0x3c5361, (i + .5 - n / 2) * 3, (j + .5 - m / 2) * 3, .02, 3.9, .1, 3.9, false, 0, 0, Math.PI / 2)
        break
      }
      case 'washing': {
        for (const v of [-hw, hw]) put('box', 0xd8d2c4, 0, v, 1.3, .1, .1, 2.6, false)
        const cloth = [0xffffff, 0xe8463a, 0x2f7ff0, 0xffffff, 0xf6c21c, 0x9a6b3f]
        for (let i = 0; i < 6; i++) put('sheet', cloth[i], 0, (i - 2.5) * toy.width / 6.6, 1.7, .03, toy.width / 7.6, 1.4)
        break
      }
      case 'churn': case 'drum': case 'tub':
        for (let i = 0; i < toy.size; i++) {
          const a = i * 2.4, r = i ? .55 + .13 * i : 0, drum = toy.kind === 'drum'
          if (toy.kind === 'tub') put('box', 0x2b8fd0, Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5, .4, 1.2, 1, .75, true, 0, a)
          else put('roll', drum ? [0xe8463a, 0x2f7ff0, 0xf6c21c][i % 3] : 0xc9d2d6, Math.cos(a) * r, Math.sin(a) * r, drum ? .45 : .38, drum ? .6 : .42, drum ? .9 : .76, drum ? .6 : .42, true, 0, 0, Math.PI / 2)
        }
        break
      case 'fence': for (let i = 0; i <= 7; i++) put('box', 0x9b8b74, 0, -hw + i * toy.width / 7, .55, .12, .12, 1.25)
        for (const h of [.35, .7, 1.05]) put('box', 0xc9d2d6, 0, 0, h, .02, toy.width, .02)
        break
      case 'cone': for (let i = 0; i < toy.size; i++) {
        const v = (i - (toy.size - 1) / 2) * toy.width / toy.size
        put('box', 0xe8541a, 0, v, .03, .42, .42, .05); put('roll', 0xf2641f, 0, v, .34, .3, .3, .6, true, 0, 0, Math.PI / 2); put('roll', 0xffffff, 0, v, .42, .32, .32, .13, true, 0, 0, Math.PI / 2)
      } break
      case 'plane': {
        // Nose, tail and high wings of a little club plane, white and red.
        put('dome', 0xf4f5f2, .2, 0, .95, toy.length * .9, 1.15, 1.7, false); put('box', 0xd2362b, -toy.length * .3, 0, 1.25, toy.length * .36, .34, .4, false)
        put('box', 0xf4f5f2, .5, 0, 2.2, 1.45, toy.width, .16, false); for (const v of [-1, 1]) { put('box', 0xd2362b, .5, v * (hw - .7), 2.21, 1.47, 1.4, .17, false); put('box', 0xc4cace, .55, v * 1.35, 1.6, .09, 1.9, .08, false, 0, 0, v * .55); put('roll', 0x1b1d1f, .5, v * .95, .28, .56, .2, .56, false) }
        put('box', 0xd2362b, -toy.length * .46, 0, 2, .9, .1, 1.4, false); put('box', 0xf4f5f2, -toy.length * .46, 0, 1.5, .8, 3, .09, false)
        put('box', 0x1f2a33, 1, 0, 1.8, 1.5, 1, .55, false); put('box', 0x2a2d30, toy.length * .5, 0, 1.25, .07, 1.9, .17, false, .5); put('roll', 0x1b1d1f, toy.length * .36, 0, .24, .48, .16, .48, false)
        break
      }
      case 'elfstone': put('dome', 0x6d6f68, 0, 0, -.2, 5, 5, 6.4, false); put('dome', 0x77806a, 1.3, 1.4, -.2, 3, 3, 3, false); break
      case 'drift': put('dome', 0xf4f8ff, 0, 0, -.1, toy.length, toy.width, toy.size * 2); break
      case 'flowers': for (let i = 0; i < 34; i++) { const a = i * 2.4, r = Math.sqrt(i / 34); put('dome', [0x7a4fd0, 0xf6d21c, 0xf5f7f2, 0xc9b25a, 0xf4f8ff][toy.size], Math.cos(a) * r * toy.length / 2, Math.sin(a) * r * hw, 0, .5, .5, 1.3) } break
    }
  }
  const meshes = {} as Record<Form, T.InstancedMesh>, colour = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), spin = new T.Quaternion(), v = new T.Vector3()
  for (const form of Object.keys(per) as Form[]) {
    if (!per[form].length) continue
    const gold = form === 'shoe'
    const mesh = meshes[form] = new T.InstancedMesh(forms[form](), new T.MeshStandardMaterial({ roughness: gold ? .28 : .62, metalness: gold ? .9 : 0, emissive: gold ? 0xff9a10 : 0, emissiveIntensity: gold ? (light === 'aurora' ? .9 : .5) : 0 }), per[form].length)
    if (gold) mesh.material.onBeforeCompile = near
    clearOfLens(mesh.material)
    mesh.castShadow = !gold; mesh.receiveShadow = true; mesh.frustumCulled = false
    for (const p of per[form]) { mesh.setMatrixAt(p.slot, m.compose(v.set(p.x, p.y, p.z), p.turn, p.size)); mesh.setColorAt(p.slot, colour.setHex(colours[pieces.indexOf(p)])) }
    root.add(mesh)
  }
  // The ball rolls by itself.
  const balls = toys.filter(t => t.kind === 'ball'), ball = new T.InstancedMesh(new T.IcosahedronGeometry(.5, 1), new T.MeshStandardMaterial({ roughness: .5, flatShading: true, color: 0xffffff, emissive: 0x9fb4ff, emissiveIntensity: light === 'aurora' ? .5 : .04 }), Math.max(1, balls.length))
  clearOfLens(ball.material)
  ball.castShadow = true; ball.frustumCulled = false; if (!(real && toyActs.ball)) root.add(ball)
  const serials = new Map<number, { time: number, speed: number, x: number, z: number, weight: number, dx: number }>()
  const byToy = new Map<number, Piece[]>()
  for (const p of pieces) { const l = byToy.get(p.toy.id); if (l) l.push(p); else byToy.set(p.toy.id, [p]) }
  const flying = new Set<number>()
  let seen = 0, clock = 0
  function rest(p: Piece) { meshes[p.form].setMatrixAt(p.slot, m.compose(v.set(p.x, p.y, p.z), p.turn, p.size)); meshes[p.form].instanceMatrix.needsUpdate = true }
  function reset() { real?.reset(); for (const id of flying) byToy.get(id)?.forEach(rest); flying.clear(); serials.clear(); seen = 0; clock = 0; update(undefined, 0, 0) }
  function update(state: RoughState | undefined, time: number, dt: number, race?: SceneState, machines?: readonly VehicleModel[], seats = 1) {
    clock += dt
    if (race && machines?.length) real?.update(dt, race, machines, state, seats)
    const ground = landAt(track)
    if (state) {
      if (state.serial < seen) reset()
      const fresh = Math.min(state.hits.length, state.serial - seen)
      for (const h of state.hits.slice(state.hits.length - fresh)) {
        if (!byToy.has(h.toy)) continue
        const toy = toys[h.toy], f = track.at(toy.s), c = Math.cos(h.away), s = Math.sin(h.away)
        serials.set(h.toy, { time: h.time, speed: h.speed, weight: h.weight, dx: h.dx, x: f.forward.x * c + f.right.x * s, z: f.forward.z * c + f.right.z * s })
        flying.add(h.toy)
      }
      seen = state.serial
      for (const id of flying) {
        const hit = serials.get(id)!, age = time - hit.time, list = byToy.get(id)!
        if (age > backAfter || age < 0) { list.forEach(rest); flying.delete(id); continue }
        if (age > 6) continue
        for (const p of list) if (p.loose) {
          const mesh = meshes[p.form]
          if (p.form === 'shoe') { const k = Math.min(1, age / .35); mesh.setMatrixAt(p.slot, m.compose(v.set(p.x, p.y + 2.2 * k, p.z), spin.setFromAxisAngle(up, age * 22).multiply(p.turn), q2(p.size, 1 - k * k))) }
          else {
            // Ahead of the car, faster than it, and well out to one side: never back into the lens.
            const side = Math.abs(hit.dx) > .15 ? -Math.sign(hit.dx) : p.seed < .5 ? -1 : 1, out = side * (9 + 9 * p.seed) * (1 - Math.exp(-age * 1.4)) / 1.4, lift = 2.5 + 4 * ((p.seed * 7) % 1)
            const travel = hit.speed * (1.25 + .3 * p.seed) * (1 - Math.exp(-age * .8)) / .8
            const x = p.x + hit.x * travel - hit.z * out, z = p.z + hit.z * travel + hit.x * out
            const g = ground.height(x, z), t1 = 2 * lift / 14
            let h = lift * age - 7 * age * age
            if (age > t1) { const b = age - t1, l2 = lift * .45, t2 = 2 * l2 / 14; h = b < t2 ? l2 * b - 7 * b * b : 0 }
            const calm = 1 - Math.exp(-age * .9)
            spin.setFromAxisAngle(v.set(hit.z, .3 * (p.seed - .5), -hit.x).normalize(), -calm * hit.speed * .55 * (.6 + p.seed))
            mesh.setMatrixAt(p.slot, m.compose(v.set(x, g + Math.max(0, h) + Math.min(p.size.x, p.size.y, p.size.z) * .5, z), q.copy(spin).multiply(p.turn), p.size))
          }
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    }
    // The strings turn, all of them in one slow wave.
    const shoes = per.shoe
    for (const p of shoes) if (!flying.has(p.toy.id) && p.toy.kind === 'shoe') meshes.shoe.setMatrixAt(p.slot, m.compose(v.set(p.x, p.y + .08 * Math.sin(clock * 2.4 + p.toy.s * .3), p.z), spin.setFromAxisAngle(up, .55 * Math.sin(clock * 1.9 - p.toy.s * .09)).multiply(p.turn), p.size))
    if (shoes.length) meshes.shoe.instanceMatrix.needsUpdate = true
    balls.forEach((toy, i) => {
      const b = state?.balls.find(x => x.toy === toy.id), f = track.at(b?.s ?? toy.s), x = b?.x ?? toy.x
      v.copy(f.position).addScaledVector(f.right, x); v.y = ground.height(v.x, v.z) + toy.size / 2 + (b?.y ?? 0)
      const roll = b ? spin.setFromAxisAngle(right.copy(f.right), -b.turn / (toy.size / 2)) : spin.identity()
      ball.setMatrixAt(i, m.compose(v, roll, at.setScalar(toy.size)))
    })
    ball.instanceMatrix.needsUpdate = true
  }
  const small = new T.Vector3()
  const q2 = (s: T.Vector3, k: number) => small.copy(s).multiplyScalar(Math.max(.001, k))
  update(undefined, 0, 0)
  return { root, tracks, update, reset, real }
}
