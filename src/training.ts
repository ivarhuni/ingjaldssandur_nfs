import { cars } from './cars'
import { Race } from './race'
import { trainingGates, trainingRows, trainingTrack, type TrainingLesson } from './training-course'
import type { Car, Drive, Tune } from './types'

const companions = cars.filter(car => ['lancer', 'rover', 'volvo'].includes(car.id))
const clip = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

// The same chassis, driving assists, inventory, shots and effects as a race.
// Only the traffic and scoring change. The lesson line is always open, even
// when a driver stops to look around or skips an exercise entirely.
export class Training extends Race {
  readonly earned = new Set<TrainingLesson>()
  stage = 0
  rounds = 0
  succeeded = false
  automaticUse = false
  input: Drive = {
    throttle: 0, brake: 0, steer: 0, boost: false, clutch: 0,
    handbrake: false, shiftUp: false, shiftDown: false, reset: false,
  }
  private challengeSent = false

  constructor(car: Car, tune: Tune, manual: boolean, assisted = true) {
    super(trainingTrack, car, tune, manual, 'rookie', 0, assisted, {
      partners: companions.filter(c => c.id !== car.id).slice(0, 2),
      rows: trainingRows,
    })
    this.racers[1].distance = 68
    this.racers[1].lateral = -3
    this.racers[2].distance = -18
    this.racers[2].lateral = 3
  }

  get lesson() { return trainingGates[this.stage].lesson }
  get stageProgress() {
    const start = trainingGates[this.stage].distance
    const end = trainingGates[this.stage + 1]?.distance ?? this.track.length
    return (this.player.distance % this.track.length - start) / (end - start)
  }
  get direction(): -1 | 1 { return this.lesson === 'steer' ? -1 : 1 }

  private complete() {
    this.succeeded = true
    this.earned.add(this.lesson)
  }

  cameraChanged() {
    if (this.lesson === 'camera') this.complete()
  }

  // A guide ahead demonstrates the bale and tyre. A second car follows in
  // the mirrors for the slick and Guard exercises. Both wait when the driver
  // stops. Neither can steal a cog, rear-end a child or push them off line.
  protected override moveField(dt: number) {
    const p = this.player
    const start = p.distance
    this.advance(p, dt, false)
    const at = p.distance % this.track.length
    const rounds = Math.floor(p.distance / this.track.length)
    const stage = trainingGates.findLastIndex(gate => gate.distance <= at)
    if (stage !== this.stage || rounds !== this.rounds) {
      this.stage = stage
      this.rounds = rounds
      this.succeeded = this.automaticUse = this.challengeSent = false
      if (this.lesson === 'nitro') this.nitro = 1
    }
    const aim = this.lesson === 'turbo' || this.lesson === 'bale' || this.lesson === 'tyre'
    const follow = this.lesson === 'oil' || this.lesson === 'shield'
    this.partner(1, dt, start, aim ? 31 : 68, aim ? p.lateral : -3)
    this.partner(2, dt, start, -Math.max(18, 8 + p.speed * 1.01), follow ? p.lateral : 3)
    if (this.lesson === 'shield' && this.items.player.held === 'shield' && !this.challengeSent) {
      this.challengeSent = true
      this.items.states[2].held = 'bale'
    }
  }

  private partner(index: number, dt: number, start: number, gap: number, lane: number) {
    const car = this.racers[index]
    const slow = this.items.states[index].hit > 0
    const error = start + gap - car.distance
    const change = slow ? -this.player.speed * .22 : clip(error * 1.8, 12)
    // Follow the actual distance travelled on a bend, including the shorter
    // inside line. Ease into the demonstration lane without snapping across.
    car.distance += Math.max(0, this.player.distance - start + change * dt)
    car.speed = Math.max(0, this.player.speed + change)
    car.sideSpeed = clip((lane - car.lateral) * 4, Math.min(8, car.speed * .4))
    car.lateral += car.sideSpeed * dt
    car.yaw = Math.atan2(car.sideSpeed, Math.max(8, car.speed))
    car.steer = clip(car.sideSpeed * .1, 1)
    car.brake = slow || this.player.brake
  }

  override step(dt: number, drive: Drive) {
    if (!(dt > 0)) return
    this.input = drive
    const nitro = this.nitro, gear = this.gear
    const pressed = drive.item || this.items.itemQueued
    super.step(dt, drive)
    if (this.succeeded) return
    let done = false
    switch (this.lesson) {
      case 'throttle': done = drive.throttle > .15; break
      case 'steer': done = Math.abs(drive.steer) > .15; break
      case 'brake': done = drive.brake > .1; break
      case 'nitro': done = drive.boost && this.nitro < nitro; break
      case 'drift': done = this.miniTurbo > 0; break
      case 'pad': done = !!this.items.riddenPad; break
      case 'gear':
        // On the open practice road, recovery selects first before a shift
        // on the same tick. Only the driver's accepted shift earns the star.
        if (this.manual) {
          done = (drive.shiftUp || drive.shiftDown) && this.gear !== (drive.reset ? 1 : gear)
          break
        }
        // Give automatic drivers time to watch the gearbox even if they
        // reach this bend in a gear they can carry through to the exit.
        done = gear !== this.gear || (this.stageProgress > .55 && drive.throttle > .15)
        break
      case 'reset': done = drive.reset; break
      case 'camera': break
      default:
        for (const event of this.items.events) {
          if (!event.age && !event.racer && event.kind === 'use' && event.item === this.lesson) {
            this.automaticUse = !pressed
            done = true
          }
        }
    }
    if (done) this.complete()
  }
}
