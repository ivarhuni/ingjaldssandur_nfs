import * as T from 'three'
import type { FieldContext } from '../../field'
import { FlockBody } from '../../herd-body'
import { foldPlan } from '../../herd-fold'
import { foldView } from '../../herd-fold-view'
import { tr } from '../../i18n'
import { missionKit } from '../../mission-kit'
import type { SceneCueName } from '../../scene-cues'
import { fold } from '../../shepherd-land'
import { terrainFor } from '../../terrain-height'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { file, Gate } from './gate'
import { words } from './words'

// Við drögum kindurnar í dilka. Twelve sheep stand in a file at the gate of the fold.
// The white ones go to the left, the dark ones to the right. One key swings the gate,
// the first sheep waits until it stands right, says one word and trots in. That is all.

class Sorting implements MissionField {
  phase: MissionField['phase'] = 'drive'
  score = 0
  readonly gate: Gate
  private readonly kit
  private readonly pen
  private readonly body: FlockBody
  private readonly eye = new T.Vector3()
  private readonly aim = new T.Vector3()
  private readonly eyes = [this.eye]
  private clock = 0
  /** Seconds since the last one was in its pen. */
  private over = 0

  constructor(private readonly ctx: FieldContext, _resume: boolean) {
    const { ground, light, winter, root } = ctx, land = terrainFor(ctx.track), kit = this.kit = missionKit(ctx)
    kit.words(words)
    this.gate = new Gate(fold, { height: ground, wet: (x, z) => land.wet(x, z) })
    this.pen = foldView(ctx, fold, false)
    this.body = new FlockBody(this.gate.flock, { ground, light, winter, bell: false })
    // They are heard once each, at the gate.
    this.body.voice = 0
    root.add(this.pen.root, this.body.root)
    const y = ground(fold.x, fold.z)
    kit.before({ eye: new T.Vector3(fold.x + 34, y + 19, fold.z + 26), aim: new T.Vector3(fold.x, y, fold.z), fov: 46 })
    this.frame(0)
    kit.film([
      // From the side of play, so that the lens never turns away from them on its way there.
      { secs: 3.4, from: { eye: [fold.x - 11, 8.6, fold.z - 27], aim: [fold.x, .6, fold.z - 6], fov: 46 }, to: { eye: [fold.x - 5, 6.8, fold.z - 24], aim: [fold.x, .5, fold.z - 10], fov: 50 }, say: 'gongur-15' },
    ], { land: 2 })
  }
  advance() { if (this.phase === 'outro') this.finish() }
  private finish() {
    if (this.phase === 'done') return
    this.phase = 'done'
    this.score = file.length
    this.kit.win({
      summary: tr('12 sheep are in their pens.', '12 kindur komnar í dilka.'), score: file.length,
      at: { x: fold.x + 28.3 * Math.sin(2.036), z: fold.z - 28.3 * Math.cos(2.036), yaw: 1.93 }, who: ['logi', 'gudni', 'eyrun'],
    })
  }

  update(dt: number, input: Drive) {
    const { ctx, kit, gate } = this, on = this.phase === 'drive' && kit.playing, pair = on ? ctx.seats?.() : undefined
    this.clock += dt
    // Two at the gate: either of them may swing it.
    const steer = pair ? Math.abs(pair.driver.steer) > Math.abs(pair.helper.steer) ? pair.driver.steer : pair.helper.steer : input.steer
    // Right on the screen is where the dark ones go.
    const hand = !on ? 0 : steer > .35 ? -1 : steer < -.35 ? 1 : 0, was = gate.side
    gate.update(dt, hand, on && input.throttle > .3)
    if (gate.side !== was) this.hear('thunk', fold.x, fold.z - foldPlan.inner - foldPlan.race, .45)
    if (gate.went) this.hear('bleat', gate.went.x, gate.went.z, .9)
    if (on && gate.waits) kit.guide.step('gate-' + gate.through, { key: gate.wants > 0 ? 'left' : 'right', press: 'tap' })
    else kit.guide.clear()
    if (this.phase === 'drive' && gate.settled) { this.phase = 'outro'; kit.say('gongur-17'); this.pen.cheer(); this.hear('cheer', fold.x, fold.z, .6) }
    if (this.phase === 'outro' && (this.over += dt) > 3) this.finish()
    ctx.parkMotor?.()
    this.frame(dt)
  }
  private hear(name: SceneCueName, x: number, z: number, gain: number) {
    const dx = x - this.eye.x, dz = z - this.eye.z
    // The lens looks south, so west is on the right.
    this.ctx.sceneCue?.(name, { pan: T.MathUtils.clamp(-dx / (Math.hypot(dx, dz) + .01), -1, 1) * .8, distance: Math.hypot(dx, dz), gain })
  }
  private frame(dt: number) {
    const { ctx, gate, eye, aim, phase } = this, { ground } = ctx, y = ground(fold.x, fold.z - 14)
    // Over the gate, looking back into the fold: white to the left, dark to the right.
    // High enough to see the back of the one that waits behind the leaf.
    eye.set(fold.x + .25 * Math.sin(this.clock * .3), y + 5.3, fold.z - foldPlan.inner - foldPlan.race - 7.4)
    aim.set(fold.x, y + .4, fold.z - 11.8)
    this.body.update(dt, this.eyes)
    this.pen.update(dt, { swing: gate.swing, burst: 0, closed: true, wants: 9, singing: false, seen: true, heroes: phase !== 'done' })
    ctx.draw(eye, aim, 54, dt)
  }
  dispose() { this.body.dispose() }
}
export const begin = (ctx: FieldContext, resume: boolean): MissionField => new Sorting(ctx, resume)
