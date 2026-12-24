import type { TestContext } from 'node:test'
import { Group, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { PhotoHost } from '../src/photo'
import { Race, localGridSize } from '../src/race'
import type { SkyLight } from '../src/sky'
import type { Stage } from '../src/stage'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { racingTracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'
import { MiniElement, miniDocument } from './mini-dom'

// The photo mode over a stage that only counts: what is lit, what is taken and
// what is saved, in the order it happens.

const pen = new Proxy({}, { get: (_, name) => name === 'measureText' ? () => ({ width: 0 }) : () => {}, set: () => true })

export const keyboard = { fly: 'WASD', look: 'Mouse', place: 'Q', car: 'E', shoot: '␣' }

export async function photoRoom(t: TestContext, more: Partial<PhotoHost> = {}) {
  const body = miniDocument(t), win = Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win })
  Object.defineProperty(globalThis, 'devicePixelRatio', { configurable: true, value: 1 })
  const { getContext } = MiniElement.prototype
  MiniElement.prototype.getContext = () => pen as never
  t.after(() => { MiniElement.prototype.getContext = getContext; Reflect.deleteProperty(globalThis, 'devicePixelRatio') })
  const { Photo } = await import('../src/photo')
  const track = racingTracks.find(t => t.id === 'brekka')!, race = new Race(track, cars[0], makeTune(cars[0]), false, 'club', 0, true, undefined, undefined, false, localGridSize)
  race.racers.forEach((r, i) => { r.distance = 300 - 8 * i })
  const models = race.racers.map(r => {
    const frame = track.at(r.distance), root = new Group()
    stuntFrame(track, r.distance, r.lateral, r.speed, frame, makeJumpPose())
    root.position.copy(frame.position).addScaledVector(frame.right, r.lateral)
    root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(frame.right, new Vector3().crossVectors(frame.right, frame.forward), frame.forward.clone().negate()))
    return { root } as unknown as VehicleModel
  })
  const log: string[] = [], saves: ((kept: boolean) => void)[] = []
  let sky: SkyLight = more.light ?? 'day', director: { pose(cars: readonly VehicleModel[]): void, aim(cam: PerspectiveCamera): void } | undefined
  const view = new PerspectiveCamera(40, 1.6)
  const stage = {
    view, viewportRevision: 0,
    get director() { return director }, set director(to) { director = to },
    drawShow() { director?.pose(models); director?.aim(view); view.updateMatrixWorld(); log.push('draw ' + sky) },
    develop() { log.push('develop ' + sky); const picture = document.createElement('canvas'); picture.width = 1600; picture.height = 900; return picture },
    savePhoto() { log.push('save'); return new Promise<boolean>(done => saves.push(done)) },
  } as unknown as Stage
  const ui = new MiniElement('main')
  body.append(ui)
  let lit: (() => void) | undefined
  const photo = new Photo(stage, race, ui as unknown as HTMLElement, {
    light: sky, keys: () => keyboard, failed: e => { throw e },
    relight: light => { log.push('relight ' + light); return new Promise<void>(done => { lit = () => { sky = light; done() } }) }, ...more,
  })
  t.after(() => photo.dispose())
  const settled = () => new Promise(done => setTimeout(done))
  return {
    photo, ui, log, saves, settled, window: win,
    /** The place stands in its new light. */
    async light() { while (!lit) await new Promise(done => setTimeout(done, 10)); lit(); lit = undefined; await settled() },
    key(code: string, down = true) { win.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code })) },
    prints: () => ui.querySelectorAll('.photo-prints figure').map(card => card.className),
  }
}
