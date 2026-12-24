import { hasTallCab, isTractor } from './cars'
import { isDescent } from './descent'
import { DescentHud } from './descent-hud'
import { Dial, dial } from './hud-dial'
import { Ladder } from './hud-ladder'
import { RoundMap } from './hud-map'
import { fieldOf, PlaceBoard, placeBoard } from './hud-place'
import { PowerHud, setButton, type DriveHint } from './hud-powers'
import { goKey, goSign } from './kit-sign'
import { TrickHud } from './trick-hud'
import { callsHops, hopBeat } from './hop-beat'
import { WaySign } from './hud-way'
import { keepShots } from './item-shots'
import { dashOf, parkedLight } from './machine-shots'
import { keyCoach } from './key-coach'
import { tr } from './i18n'
import { makeJumpPose } from './race-jumps'
import { pointerFrame, quietsHints } from './set-piece-director'
import { NitroWait } from './nitro-wait'
import type { Profile } from './profile'
import { localGridSize, type Race } from './race'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import { courseOutline } from './course-map'
import type { Camera } from 'three'
import { lapNote, lapNotes } from './lap-note'
import './hud.css'
import './hud-item.css'
import './hud-answer.css'
import './hud-pockets.css'
import './hud-heat.css'
import './hud-drift.css'
import './hud-race.css'
import '@fontsource/barlow-condensed/latin-900-italic.css'

function write(node: Element, value: string) {
  const text = node.firstChild
  if (text && value) {
    if (text.nodeValue !== value) text.nodeValue = value
  } else if (text || value) node.textContent = value
}

// Reserve some of the 15.5 m/s² full brake force for driver reaction and grade.
const deceleration = 12

// SVG coordinates follow the same east/south axes as the circuits.
function survey(track: Track, grip: number, assisted: boolean) {
  // Match the steer / lateral demand ratio used by Race.control.
  const cornering = (assisted ? 22 / .64 : 30 / .89) * grip * .84
  const { samples, step } = courseOutline(track)
  const count = samples.length

  // Smooth short changes in radius. Stitch each sustained bend through the
  // lap seam so its direction and severity stay fixed throughout the turn.
  const curves = samples.map((_, i) => {
    let sum = 0
    for (let j = -2; j <= 2; ++j) sum += samples[(i + j + count) % count].curvature
    return Math.abs(sum) < .022 ? 0 : sum / 5
  })
  const turns = []
  for (let i = 0; i < count; ++i) {
    const sign = Math.sign(curves[i])
    if (!sign || sign === Math.sign(curves[(i + count - 1) % count])) continue
    let angle = 0, peak = 0
    const arc = []
    for (let j = i; j < i + count && Math.sign(curves[j % count]) === sign; ++j) {
      const bend = Math.abs(curves[j % count])
      peak = Math.max(peak, bend)
      angle += bend * step
      arc.push(bend)
    }
    if (angle <= .30) continue
    // Leave the cue up through the last sustained apex, then clear it as the
    // road opens. Back-propagate the grip limit in squared speed (v² + 2as).
    let exit = arc.length
    while (exit > 1 && arc[exit - 1] < peak * .72) exit--
    const plan = new Float32Array(exit)
    let limit = Infinity
    for (let j = exit - 1; j >= 0; --j) {
      limit = Math.min(cornering / arc[j], limit + 2 * deceleration * step)
      plan[j] = limit
    }
    const shape = peak > 1 / 85 && angle > 1.85 ? 2 : peak > 1 / 118 && angle > .68 ? 1 : 0
    turns.push({ start: i * step, length: exit * step, shape, sign, plan })
  }
  return { turns, step }
}

const directions = [
  'M12 42V32Q12 25 18 19L30 7M16 7H30V21',
  'M9 42V26Q9 15 20 15H38M28 5L38 15L28 25',
  'M9 42V19A13 13 0 0 1 35 19V34M26 25L35 34L44 25',
]

const sweepSteps = 40

export class Hud {
  private readonly root = document.createElement('div')
  private readonly course?: ReturnType<typeof survey>
  private readonly descent?: DescentHud
  private readonly powers?: PowerHud
  private readonly trick?: TrickHud
  private readonly dial: Dial
  private readonly place?: PlaceBoard
  private readonly ladder?: Ladder
  private readonly map?: RoundMap
  private readonly way?: WaySign
  private readonly ringFrame = makeTrackFrame()
  private readonly jump = makeJumpPose()
  private readonly pointer:HTMLElement
  private readonly fields: Record<string, Element> = {}
  private readonly digits: Text[]
  private milliseconds = 0
  private readonly launch: HTMLElement
  private readonly go: (race: Race) => boolean
  private readonly cue: HTMLElement
  private indicated?: ReturnType<typeof survey>['turns'][number]
  private readonly nearby: SVGSVGElement[]
  private readonly closest = [Infinity, Infinity, Infinity]
  private previousNitro: number
  private readonly nitroWait = new NitroWait()
  private lastRaceTime = 0
  private chargingUntil = 0
  private earnedFrom = 0
  private lapNotes?: ReturnType<typeof lapNotes>
  private approach = 0
  private swept = -1
  private brakeAt = -1
  private assistLit = false
  private readonly teach = keyCoach(0)
  private taught?: boolean
  private dash = ''

  constructor(container: HTMLElement, race: Race,
    private profile?: Pick<Profile, 'camera' | 'tunes'> & Partial<Pick<Profile,'motion'|'light'|'winter'>>,
    private view?: Camera, hint?:DriveHint, driver?:{name:string,id:string}) {
    const { track } = race
    this.previousNitro = race.nitro
    this.lastRaceTime = race.time
    const car = race.player.car
    // A boosted seat takes the same bend faster, so its cue comes later.
    const grip = car.grip * race.spec.grip * (race.spec.wind ?? 1)
    if (!isDescent(track)) this.course = survey(track, grip, race.assisted)
    this.root.className = 'race-hud'
    const motion = profile?.motion!==false
    if(motion)this.root.classList.add('hud-motion')
    // The instruments stand in the light of the valley they lie over.
    const light = parkedLight() ?? {light:profile?.light ?? 'day', winter:!!profile?.winter}
    this.root.dataset.light = light.light
    if(light.winter)this.root.dataset.winter = ''
    this.root.dataset.field = fieldOf(race)
    const simple = race.difficulty === 'rookie' && race.assisted
    const brake = tr('Brake','Bremsa')
    const timer = `<div role="timer">${Array.from('00:00.000', c => '<b>' + c + '</b>').join('')}</div>`
    const instruments = this.course ? `
      <div class="hud-standing">
        ${placeBoard(race)}
        <div class="hud-notices"></div>
      </div>
      ${lapNote(true)}
      <div class="hud-time"><span class="hud-assistive">${tr('Race time', 'Keppnistími')}</span>${timer}</div>
      <div class="hud-turn" hidden>
        <svg class="hud-bend" viewBox="-5 -3 58 54" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <g data-arrow><path/><path/><path pathLength="1"/></g>
        </svg>
        <span class="hud-assistive" data-distance></span>
        <span data-brake hidden>
          <svg viewBox="0 0 58 44" class="${profile?.motion===false ? '' : 'hud-brake-pulse'}" role="img" aria-label="${brake}">
            <path d="M45 2H35L31 25H41Z" fill="#dce8ef" stroke="#182b3e" stroke-width="2"/>
            <path d="M24 16H48Q52 16 53 20L56 36Q57 41 52 41H20Q15 41 16 36L19 20Q20 16 24 16Z"
              fill="#dd2e0b" stroke="white" stroke-width="3"/>
            <path d="M26 23L25 34M33 23V34M40 23V34M47 23L48 34" stroke="white" stroke-width="3.4" stroke-linecap="round"/>
            <path d="M10 4V23M3 16L10 23L17 16" fill="none" stroke="#ffcf3e" stroke-width="4.5" stroke-linecap="round"/>
          </svg>
        </span>
      </div>
      <div class="hud-map"><div data-farm></div></div>
      ${dial(race.assisted)}
      ${['left', 'right', 'ahead'].map(side => `
        <svg class="hud-near" data-near="${side}" viewBox="0 0 28 32" aria-hidden="true" hidden>
          <path d="M3 2H14L25 16L14 30H3L14 16Z" stroke="#041020" stroke-width="4" stroke-linejoin="round"/>
          <path d="M3 2H14L25 16L14 30H3L14 16Z" fill="var(--hud-hot)"/>
          <path d="M3 2H7L18 16L7 30H3L14 16Z" fill="white"/>
        </svg>`).join('')}` : `
      <div class="hud-time">${tr('Target', 'Marktími')} <strong data-target></strong>${timer}</div>
      ${dial(race.assisted)}`
    this.root.innerHTML = `${instruments}
      <div class="hud-locator" aria-hidden="true" hidden>
        <svg viewBox="0 0 44 30" stroke-width="3" stroke-linejoin="round">
          <path d="M2 3H42L22 28Z" stroke="#091728" fill="#ffda40"/>
          <path d="M8 6H36L22 13Z" fill="#fff5c7"/>
        </svg>
      </div>
      <div class="hud-count" role="status"><span data-count></span></div>${goSign}`
    if (!this.course) this.descent = new DescentHud(this.root, race, grip)
    else {
      // Five things for a beginner: place, laps, prize, map and speed (hud-race.css).
      if(race.difficulty==='rookie')this.root.classList.add('hud-calm')
      if(!race.turn && race.time<.56)this.root.classList.add('hud-grid')
      if(race.difficulty==='pro' && race.proDrifterSlot===1 && race.countdown>0) {
        const car=race.racers[1].car
        const champion=document.createElement('div')
        champion.className='hud-champion'
        champion.innerHTML='<strong></strong><span></span>'
        champion.firstChild!.textContent=tr('Drift champion','Skriðmeistari')
        champion.lastChild!.textContent=(race.racers.length===localGridSize?'#02 · ':'')+(isTractor(car)?'MF':car.make)+' '+car.model
        this.root.querySelector('.hud-map')!.append(champion)
      }
      this.map = new RoundMap(track, race.racers, light)
      this.root.querySelector('.hud-map')!.prepend(this.map.root)
      this.ladder = new Ladder(race, driver, this.root.dataset.field !== 'race')
      this.root.append(this.ladder.root)
      this.way = new WaySign(hint, setButton)
      this.root.append(this.way.root)
      this.place = new PlaceBoard(this.root, motion)
      if(race.items.competitive)keepShots(race.items.availableKinds)
      this.powers = new PowerHud(this.root,motion,hint,simple)
      if(race.tricks || callsHops(race.track)) this.trick = new TrickHud(this.root,()=>hint?.('handbrake') || tr('Space','Bil'),setButton)
    }
    const standings = this.course ? ['arrow','distance','farm','brake'] : ['trail']
    for (const name of [...standings,'gear','count','mode','boost']) {
      this.fields[name] = this.root.querySelector('[data-' + name + ']')!
    }
    if (this.course) {
      write(this.fields.farm, track.name)
      this.lapNotes = lapNotes(this.root, true)
    }
    this.dial = new Dial(this.root)
    if (race.assisted) this.fields.assist = this.root.querySelector('[data-assist]')!
    // Store only the seven numeric columns, from milliseconds up to tens of minutes.
    const columns = this.root.querySelectorAll('.hud-time b')
    this.digits = [8, 7, 6, 4, 3, 1, 0].map(i => columns[i].firstChild as Text)
    this.pointer = this.root.querySelector('.hud-locator')!
    this.launch = this.root.querySelector('.hud-count')!
    this.cue = this.root.querySelector('.hud-turn')!
    const go = goKey(this.root, setButton)
    this.go = race => go(race, () => hint?.('throttle') ?? '')
    this.nearby = Array.from(this.root.querySelectorAll<SVGSVGElement>('.hud-near'))
    container.append(this.root)
    this.update(race)
  }

  private showTime(time: number) {
    let previous = this.milliseconds
    let current = this.milliseconds = Math.round(time * 1000)
    // Seconds roll over at 60. Stop at the first unchanged higher group.
    for (let i = 0; i < 6; i++) {
      if (current === previous) return
      const base = i === 4 ? 6 : 10
      const digit = current % base
      if (digit !== previous % base) this.digits[i].data = String(digit)
      previous = Math.floor(previous / base)
      current = Math.floor(current / base)
    }
    if (current !== previous) this.digits[6].data = String(current)
  }

  update(race: Race): void {
    const { player, track, gear, rpm, nitro, countdown, time } = race
    const f = this.fields
    this.showTime(time)
    const dash = dashOf(0)
    if (dash !== this.dash) this.root.dataset.dash = this.dash = dash
    if (this.powers) {
      const teach = this.teach(race)
      if (teach !== this.taught) this.root.dataset.keys = (this.taught = teach) ? 'shown' : 'known'
    }
    const keyed = this.go(race)
    if (this.descent) this.descent.update(race)
    else {
      this.place!.update(race)
      this.ladder!.update(race)
      this.map!.update(race)
      this.way!.update(race, keyed)
      const beat=race.tricks ?? hopBeat(race)
      if(this.trick && beat) this.trick.update(beat,!!race.tricks && !race.assisted && race.difficulty!=='rookie')
      this.lapNotes!(race)
    }
    this.dial.speed(player.speed * 3.6)
    write(f.gear, String(gear))
    write(f.mode, race.manual ? 'M' : 'A')
    if (f.assist) {
      // Match the brake lights on entry. Smoothed pressure decays toward zero,
      // so release at a lower threshold to avoid flicker near the grip limit.
      const braking = race.assistBraking > (this.assistLit ? .04 : .08)
      if (braking !== this.assistLit) {
        this.assistLit = braking
        f.assist.classList.toggle('is-braking', braking)
      }
    }
    this.dial.engine(rpm)
    this.dial.nitro(nitro)
    this.root.classList.toggle('hud-redline', rpm >= 6550)
    this.root.classList.toggle('hud-boosting', player.boost)
    this.nitroWait.update(race,time-this.lastRaceTime)
    this.lastRaceTime=time
    const pending=this.nitroWait.pending
    this.root.classList.toggle('hud-boost-pending', pending)
    // Only show a drift reward when the bottle actually gained charge.
    if (race.drifting && nitro > this.previousNitro) {
      if (time >= this.chargingUntil) this.earnedFrom = this.previousNitro
      this.chargingUntil = time + .2
      this.dial.gain(this.earnedFrom, nitro)
    }
    if (player.boost || nitro < this.previousNitro) this.chargingUntil = 0
    this.previousNitro = nitro
    const charging = !pending && !player.boost && time < this.chargingUntil
    this.root.classList.toggle('hud-charging', charging)
    write(f.boost, pending ? tr('WAIT', 'BÍÐUR') : charging ? tr('DRIFT +', 'SKRIÐ +') : tr('BOOST', 'NITRÓ'))

    if (this.descent) {
      const progress = Math.max(0, Math.min(1, player.distance / track.length)).toFixed(3)
      if (f.trail.getAttribute('stroke-dasharray') !== progress + ' 1') f.trail.setAttribute('stroke-dasharray', progress + ' 1')
    }
    if (this.launch.hidden !== (time >= .56)) {
      this.launch.hidden = time >= .56
      if(this.launch.hidden && this.root.classList.contains('hud-grid')) {
        this.root.classList.remove('hud-grid')
        if(this.profile?.motion!==false)this.root.classList.add('hud-running')
      }
    }
    if (!this.launch.hidden) {
      const count = Math.ceil(countdown)
      const beat = countdown > 0 ? count - countdown : time / .56
      // Fit the count between the gantry and the next roof as the camera
      // moves. A tractor in the front row leaves a much narrower gap.
      const longGrid = race.racers.length === localGridSize
      const ahead = !longGrid && race.racers.find(r => r !== player && Math.abs(r.lateral - player.lateral) < 1)
      if (count && ((this.profile?.camera ?? 0) >= 2 || longGrid)) {
        // The distant gate at the head of a long grid leaves no reliable
        // gap between the lights and the roofs. Stay above both.
        this.launch.style.setProperty('--line', '11vh')
        this.launch.style.setProperty('--count-size', '13vh')
      } else if (count && this.view && ahead) {
        const gate = track.at(0).position
        gate.y += 4.7
        const roof = track.at(ahead.distance)
        roof.position.addScaledVector(roof.right, ahead.lateral)
        roof.position.y += hasTallCab(ahead.car) ? 2.8 : 1.54
        const top = 50 - 50 * gate.project(this.view).y
        const bottom = 50 - 50 * roof.position.project(this.view).y
        const center = Math.min(41, Math.max(12, (top + bottom) / 2))
        this.launch.style.setProperty('--line', center.toFixed(2) + 'vh')
        this.launch.style.setProperty('--count-size', Math.max(6, bottom - top).toFixed(2) + 'vh')
      }
      write(f.count, count ? String(count) : tr('GO!', 'Áfram!'))
      this.launch.classList.toggle('is-go', !count)
      this.launch.style.setProperty('--beat', String(Math.pow(1 - beat, 6)))
      this.launch.style.setProperty('--rise', String(1 - Math.pow(1 - Math.min(1, time / .25), 3)))
      // Nothing counts before the clock runs: the film over the course ends first.
      this.launch.style.opacity = countdown >= 3 ? '0' : String(Math.min(1, (1 - beat) * 6))
    }
    if (this.course) {
      this.showTurn(race, this.course)
      this.showNearby(race)
      this.powers?.update(race,!!this.indicated && this.brakeAt<0,this.view,(this.profile?.camera ?? 0)>=2,this.indicated?.sign)
    }
  }

  private showNearby({ player, racers, track, time }: Race) {
    const camera = this.profile?.camera ?? 0
    const { car } = player
    const tall = hasTallCab(car)
    const tune = this.profile?.tunes[car.id]
    const roofWing = (tune?.wing ?? true) && (tune?.spoiler==='gt' ||
      (tune?.spoiler!=='lip' && ['cx30', 'cx3', 'volvo', 'legacy01', 'rover'].includes(car.id)))
    const obscured = camera === 0 && (tall || roofWing)
    const closest = this.closest.fill(Infinity)
    // The camera swings side-on at a loop. Mark the player's actual chassis
    // in the pack and withhold proximity hints projected onto the road below.
    const loop = this.view && pointerFrame(track,player.distance,player.lateral,player.speed,this.ringFrame,this.jump)
    const lift = quietsHints(track,player.distance,player.lateral,player.speed,this.jump)
    if (loop && this.view) {
      const {position, right}=this.ringFrame
      position.addScaledVector(right,player.lateral).project(this.view)
      this.pointer.style.left=(50+position.x*50).toFixed(2)+'%'
      this.pointer.style.top=(50-position.y*50).toFixed(2)+'%'
      this.pointer.hidden=false
    } else if (!this.pointer.hidden) this.pointer.hidden=true
    if (!loop && !lift && time >= .85 && player.speed > 4 && player.finished === null) {
      for (const r of racers) {
        if (r === player || r.finished !== null) continue
        // As in Race.contact, a car on another lap can still be alongside.
        const delta = r.distance - player.distance
        const gap = delta - Math.round(delta / track.length) * track.length
        const offset = r.lateral - player.lateral
        const length = player.halfLength + r.halfLength
        const space = Math.abs(offset) - player.halfWidth - r.halfWidth
        const alongside = Math.abs(gap) < length - .3 && space > -.45 && space < 1
        // A tall opponent remains visible over the player's wing or cab.
        const ahead = obscured && !hasTallCab(r.car) && Math.abs(offset) < .8 &&
          gap >= length - .3 && gap < length + 1.65
        if (!alongside && !ahead) continue
        const side = ahead ? 2 : offset < 0 ? 0 : 1
        const distance = gap * gap + offset * offset
        if (distance >= closest[side]) continue
        const icon = this.nearby[side]
        if (ahead && this.view) {
          const roof = track.at(r.distance)
          roof.position.addScaledVector(roof.right, r.lateral)
          roof.position.y += 1.5
          roof.position.project(this.view)
          const cab = track.at(player.distance)
          cab.position.addScaledVector(cab.right, player.lateral)
          cab.position.y += !tall ? 1.54 : car.id === 'massey-rally' ? 2.95 : 2.6
          cab.position.project(this.view)
          if (roof.position.y > cab.position.y + .16) continue
          icon.style.left = (50 + 50 * roof.position.x).toFixed(2) + '%'
          icon.style.top = (46 - 50 * Math.max(cab.position.y, roof.position.y)).toFixed(2) + '%'
        } else if (camera < 2 && this.view) {
          const door = track.at(player.distance + gap * .4)
          door.position.addScaledVector(door.right, player.lateral + Math.sign(offset) * (player.halfWidth + .56))
          door.position.y += tall ? 1.6 : 1.1
          door.position.project(this.view)
          icon.style.left = Math.max(6, Math.min(94, 50 + 50 * door.position.x)).toFixed(2) + '%'
          icon.style.top = Math.max(52, Math.min(72, 50 - 50 * door.position.y)).toFixed(2) + '%'
        } else {
          const x = ahead ? offset * 7 : (side ? 1 : -1) * (camera >= 2 ? 40 : camera === 1 ? 15 : 22)
          const y = ahead ? 42 : (camera >= 2 ? 52 : 65) - gap * 2.2
          icon.style.left = 'calc(50% + ' + x.toFixed(1) + (camera >= 2 ? 'vw)' : 'vmin)')
          icon.style.top = y.toFixed(1) + '%'
        }
        closest[side] = distance
        icon.style.opacity = String(1 - Math.max(0, ahead ? gap - length : space) * .35)
      }
    }
    for (let i = 0; i < this.nearby.length; i++) {
      const icon = this.nearby[i]
      if (closest[i] !== Infinity) icon.removeAttribute('hidden')
      else if (icon.style.opacity !== '0') icon.style.opacity = '0'
    }
  }

  private showTurn({ player, track, time }: Race, course: ReturnType<typeof survey>) {
    const { length, laps } = track
    const d = player.distance
    let next = Infinity
    const speed = player.speed
    const lookahead = Math.max(95, speed * 4)
    let turn
    if (time >= .56 && player.finished === null) {
      for (const candidate of course.turns) {
        // Include a bend already entered and suppress the next lap on the final straight.
        const start = candidate.start + length * Math.floor((d - candidate.start) / length)
        const gap = (start + candidate.length > d ? start : start + length) - d
        // Keep the warning visible under braking, even as lookahead shrinks.
        const range = candidate === this.indicated ? Math.max(this.approach, lookahead) : lookahead
        if (gap < range && gap < next && d + gap < laps * length) {
          next = gap
          turn = candidate
        }
      }
    }
    if (turn !== this.indicated) {
      this.indicated = turn
      this.brakeAt = -1
      this.approach = lookahead
      this.cue.hidden = !turn
      if (!turn) return
      for (const path of this.fields.arrow.children) path.setAttribute('d', directions[turn.shape])
      this.swept = -1
      this.fields.arrow.setAttribute('transform', turn.sign < 0 ? 'translate(48 0) scale(-1 1)' : '')
    }
    if (!turn) return
    const sample = Math.max(0, -next / course.step)
    const index = Math.min(turn.plan.length - 1, Math.floor(sample))
    const cap = turn.plan[index]
    const interpolated = cap + (sample - index) * ((turn.plan[index + 1] ?? cap) - cap)
    const remaining = Math.max(0, next - speed * .38)
    const excess = speed * speed - interpolated - 2 * deceleration * remaining
    if (excess <= 0) this.brakeAt = -1
    else if (this.brakeAt < 0) this.brakeAt = time
    this.fields.brake.toggleAttribute('hidden', this.brakeAt < 0 || time - this.brakeAt > 1.4)
    this.cue.classList.toggle('is-tight', excess > 0)
    // The arrow fills up on the way to the bend: full means now.
    const swept = Math.round(sweepSteps * (1 - Math.max(0, next) / this.approach)) / sweepSteps
    if (swept !== this.swept)
      this.fields.arrow.lastElementChild!.setAttribute('stroke-dasharray', (this.swept = swept) + ' 1')
    write(this.fields.distance, next > 2.5 ? Math.round(next / 5) * 5 + ' m' : '')
  }

  dispose(): void {
    this.ladder?.dispose()
    this.map?.dispose()
    this.root.remove()
  }
}
