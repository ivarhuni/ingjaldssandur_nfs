import { hasTallCab, isTractor } from './cars'
import { isDescent } from './descent'
import { DescentHud } from './descent-hud'
import { driverPortrait } from './driver-art'
import { enamel } from './plate-art'
import { plateStyle } from './plates'
import { PowerHud, type DriveHint } from './hud-powers'
import { tr } from './i18n'
import { makeJumpPose } from './race-jumps'
import { longLayout, minimapGlyphs, pointerFrame, quietsHints } from './set-piece-director'
import { NitroWait } from './nitro-wait'
import { clock, type Profile } from './profile'
import { localGridSize, type Race } from './race'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import type { Camera } from 'three'
import './hud.css'
import './hud-item.css'
import './hud-drift.css'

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
  const count = Math.ceil(track.length / 4)
  const step = track.length / count
  const samples = Array.from({ length: count }, (_, i) => track.at(i * step))
  const x = samples.map(p => p.position.x)
  const z = samples.map(p => p.position.z)
  const west = Math.min(...x), east = Math.max(...x)
  const north = Math.min(...z), south = Math.max(...z)
  const scale = Math.min(200 / (east - west), 163 / (south - north))
  const map = (x: number, z: number) =>
    (118 + scale * (x - (west + east) / 2)).toFixed(2) + ' ' +
    (99 + scale * (z - (north + south) / 2)).toFixed(2)
  const path = 'M' + samples.map(p => map(p.position.x, p.position.z)).join('L') + 'Z'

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
  return { map, path, turns, step, start: map(x[0], z[0]) }
}

const directions = [
  'M12 42V32Q12 25 18 19L30 7M16 7H30V21',
  'M9 42V26Q9 15 20 15H38M28 5L38 15L28 25',
  'M9 42V19A13 13 0 0 1 35 19V34M26 25L35 34L44 25',
]

const redline = 7200
const degrees = (rpm: number) => -115 + 230 * rpm / redline

function tachometer(assisted: boolean) {
  const point = (rpm: number, radius: number) => {
    const angle = degrees(rpm) * Math.PI / 180
    return [(130 + radius * Math.sin(angle)).toFixed(2),
      (125 - radius * Math.cos(angle)).toFixed(2)]
  }
  const sweep = (from: number, to: number) =>
    'M' + point(from, 109) + 'A109 109 0 ' + Number(degrees(to) - degrees(from) > 180) + ' 1 ' + point(to, 109)
  let scale = ''
  for (let rpm = 0; rpm <= redline; rpm += 200) {
    const major = rpm % 1000 === 0
    const color = rpm >= 6400 ? 'var(--hud-hot)' : 'currentColor'
    scale += `<path d="M${point(rpm, 117)}L${point(rpm, major ? 125 : 121)}"
                  stroke="${color}" stroke-width="${major ? 2.5 : 1.2}"/>`
    if (major) {
      const [x, y] = point(rpm, 90)
      scale += `<text x="${x}" y="${y}" fill="${color}" dy="5">${rpm / 1000}</text>`
    }
  }
  return `<svg class="hud-dial" viewBox="0 0 260 215" text-anchor="middle" fill="currentColor">
    <g class="hud-rpm">
    <g aria-hidden="true">${scale}</g>
    <g fill="none" stroke-width="9">
      <path d="${sweep(0, redline)}" stroke="#b9d5ec" opacity=".27"/>
      <path d="${sweep(6400, redline)}" stroke="var(--hud-hot)" opacity=".83"/>
      <path data-revs d="${sweep(0, redline)}" pathLength="${redline}" stroke="currentColor"/>
    </g>
    <path data-needle d="M127 0H133L132 24L130 28L128 24Z" fill="var(--hud-hot)"/>
    <text class="hud-small" x="130" y="65">${tr('RPM × 1000', 'SN/MÍN × 1000')}</text>
    <path class="hud-plate" d="M59 92H92L83 132H50Z"/>
    <text data-gear x="70" y="125"></text>
    <text class="hud-small" data-mode x="64" y="147"></text>
    </g>
    <text data-speed x="146" y="139"></text>
    <text class="hud-unit" x="${assisted ? 98 : 143}" y="${assisted ? 175 : 164}">KM/H</text>${assisted ? `
    <g data-assist transform="translate(125 158)">
      <path d="M6 0H78L72 24H0Z"/>
      <path d="M8 19C8 11 17 13 17 5M15 19C15 11 24 13 24 5" fill="none" stroke="currentColor" stroke-width="2.5"/>
      <text x="49" y="18" fill="currentColor">${tr('ASSIST', 'HJÁLP')}</text>
    </g>` : ''}
    <g transform="translate(35 190) skewX(-15)">
      <path class="hud-bolt" d="M7 -4H15L10 3H16L4 17L7 8H1Z" fill="var(--hud-ice)"/>
      <path class="hud-hold" d="M0 -4H6V16H0ZM10 -4H16V16H10Z" fill="#ffcd69"/>
      <text class="hud-boost" data-boost x="45" y="12" textLength="49" lengthAdjust="spacingAndGlyphs">${tr('BOOST', 'NITRÓ')}</text>
      <path d="M74 6H194" stroke="#a7dbea" stroke-opacity=".27" stroke-width="10"/>
      <path data-bottle role="meter" aria-label="${tr('Nitrous','Nitró')}" aria-valuemin="0" aria-valuemax="100"
        d="M74 6H194" stroke="var(--hud-ice)" stroke-width="10"/>
      <path data-earned stroke="white" stroke-width="12"/>
      <path d="${Array.from({ length: 9 }, (_, i) => 'M' + (86 + i * 12) + ' 1v10').join('')}"
        stroke="var(--hud-ink)" stroke-width="2"/>
    </g>
  </svg>`
}

export class Hud {
  private readonly root = document.createElement('div')
  private readonly course?: ReturnType<typeof survey>
  private readonly descent?: DescentHud
  private readonly powers?: PowerHud
  private readonly markers: {node: SVGGElement, distance: number, lateral: number, yaw: number, transform: string}[]
  private readonly mapFrame = makeTrackFrame()
  private readonly ringFrame = makeTrackFrame()
  private readonly jump = makeJumpPose()
  private readonly pointer:HTMLElement
  private rivalMapTime = -1
  private readonly fields: Record<string, Element> = {}
  private readonly digits: Text[]
  private milliseconds = 0
  private displayedRevs = -1
  private needleAngle = ''
  private charge = ''
  private trail = ''
  private readonly launch: HTMLElement
  private readonly cue: HTMLElement
  private indicated?: ReturnType<typeof survey>['turns'][number]
  private readonly nearby: SVGSVGElement[]
  private readonly closest = [Infinity, Infinity, Infinity]
  private previousNitro: number
  private readonly nitroWait = new NitroWait()
  private lastRaceTime = 0
  private chargingUntil = 0
  private earnedFrom = 0
  private completed = 0
  private splitUntil = 0
  private lastPlace: number
  private movedAt = -1
  private approach = 0
  private brakeAt = -1
  private assistLit = false

  constructor(container: HTMLElement, race: Race,
    private profile?: Pick<Profile, 'camera' | 'tunes'> & Partial<Pick<Profile,'motion'>>,
    private view?: Camera, hint?:DriveHint, driver?:{name:string,id:string}) {
    const { track } = race
    this.lastPlace = race.position
    this.previousNitro = race.nitro
    this.lastRaceTime = race.time
    const car = race.player.car
    const grip = car.grip * race.spec.grip
    if (!isDescent(track)) this.course = survey(track, grip, race.assisted)
    this.root.className = 'race-hud'
    if(profile?.motion!==false)this.root.classList.add('hud-motion')
    const simple = race.difficulty === 'rookie' && race.assisted
    const brake = tr('Brake','Bremsa')
    const timer = `<div role="timer">${Array.from('00:00.000', c => '<b>' + c + '</b>').join('')}</div>`
    const instruments = this.course ? `
      <div class="hud-standing">
        <div><span class="hud-stat-name">${race.turn ? tr('Player', 'Leikmaður') : tr('Position', 'Sæti')}</span><div class="hud-stat"><b data-position></b><span>/</span>${race.turn?2:race.racers.length}</div></div>
        <div><span class="hud-stat-name">${tr('Lap', 'Hringur')}</span><div class="hud-stat"><b data-lap></b><span>/</span>${track.laps}</div></div>
        <div class="hud-notices"><div data-split hidden></div></div>
      </div>
      <div class="hud-time">${tr('Race time', 'Keppnistími')}${timer}</div>
      <div class="hud-turn" hidden>
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linejoin="round">
          <path data-arrow/>
        </svg>
        <span data-distance></span>
        <span data-brake hidden>
          <svg viewBox="0 0 58 44" class="${profile?.motion===false ? '' : 'hud-brake-pulse'}" role="img" aria-label="${brake}">
            <path d="M45 2H35L31 25H41Z" fill="#dce8ef" stroke="#182b3e" stroke-width="2"/>
            <path d="M24 16H48Q52 16 53 20L56 36Q57 41 52 41H20Q15 41 16 36L19 20Q20 16 24 16Z"
              fill="#dd2e0b" stroke="white" stroke-width="3"/>
            <path d="M26 23L25 34M33 23V34M40 23V34M47 23L48 34" stroke="white" stroke-width="3.4" stroke-linecap="round"/>
            <path d="M10 4V23M3 16L10 23L17 16" fill="none" stroke="#ffcf3e" stroke-width="4.5" stroke-linecap="round"/>
          </svg>${simple ? '' : `<b aria-hidden="true">${brake}</b>`}
        </span>
        <i data-approach></i>
      </div>
      <div class="hud-map">
        <svg viewBox="0 0 236 198" fill="none" stroke-linejoin="round">
          <path d="${this.course.path}" stroke="var(--hud-ink)" stroke-width="8" stroke-opacity=".75"/>
          <path d="${this.course.path}" stroke="currentColor" stroke-width="4"/>
          <path data-trail d="${this.course.path}" stroke="var(--hud-ice)" stroke-width="4" pathLength="1"/>
          <g transform="translate(${this.course.start})">
            <path d="M0 0V-16H12V-7H0" fill="white" stroke="#08111b" stroke-width="2"/>
            <path d="M0 -16h4v4H0ZM8 -16h4v4H8ZM4 -12h4v4H4Z" fill="#08111b"/>
          </g>
          ${longLayout(track) ? minimapGlyphs(track, this.course.map) : ''}
          ${race.racers.slice(1).map(() => race.racers.length === localGridSize
            ? '<g class="hud-rival"><circle r="3.75" stroke="var(--hud-ink)" stroke-width="1.3" fill="var(--hud-hot)"/></g>'
            : `<g class="hud-rival"><circle r="8.5" fill="var(--hud-hot)" opacity=".45"/><circle r="5.5" stroke="var(--hud-ink)"
            stroke-width="2" fill="var(--hud-hot)"/></g>`).join('')}
          <g data-player><path d="M0 -12L8 9L0 5L-8 9Z" stroke="var(--hud-ink)" stroke-width="4" fill="var(--hud-ice)"/>
            <path d="M0 -12L8 9L0 5L-8 9Z" stroke="white" stroke-width="1.35" fill="var(--hud-ice)"/></g>
        </svg>
        <div data-farm></div>
      </div>
      ${tachometer(race.assisted)}
      ${['left', 'right', 'ahead'].map(side => `
        <svg class="hud-near" data-near="${side}" viewBox="0 0 28 32" aria-hidden="true" hidden>
          <path d="M3 2H14L25 16L14 30H3L14 16Z" stroke="#041020" stroke-width="4" stroke-linejoin="round"/>
          <path d="M3 2H14L25 16L14 30H3L14 16Z" fill="var(--hud-hot)"/>
          <path d="M3 2H7L18 16L7 30H3L14 16Z" fill="white"/>
        </svg>`).join('')}` : `
      <div class="hud-time">${tr('Target', 'Marktími')} <strong data-target></strong>${timer}</div>
      ${tachometer(race.assisted)}`
    this.root.innerHTML = `${instruments}
      <div class="hud-locator" aria-hidden="true" hidden>
        <svg viewBox="0 0 44 30" stroke-width="3" stroke-linejoin="round">
          <path d="M2 3H42L22 28Z" stroke="#091728" fill="#ffda40"/>
          <path d="M8 6H36L22 13Z" fill="#fff5c7"/>
        </svg>
      </div>
      <div class="hud-count" role="status"><span data-count></span></div>`
    if (!this.course) this.descent = new DescentHud(this.root, race, grip)
    else {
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
      if (driver) {
        const portrait = document.createElement('div')
        portrait.className = 'hud-driver'
        portrait.innerHTML = driverPortrait(driver.id) + '<span></span>'
        const style=plateStyle(race.player.car.id)
        portrait.dataset.design=style
        const name=portrait.querySelector('span')!
        name.textContent=driver.name
        if(style!=='classic') {
          const {top,bottom,ink,rim}=enamel[style]
          name.style.background='linear-gradient('+top+','+bottom+')'
          name.style.color=ink
          name.style.borderColor=rim
        }
        this.root.querySelector('.hud-standing')!.prepend(portrait)
      }
      this.powers = new PowerHud(this.root,profile?.motion!==false,hint,simple)
    }
    const standings = this.course ? ['position','lap','arrow','distance','farm','split','brake','approach'] : []
    for (const name of [...standings,'trail','gear','speed','bottle','revs','needle','count','mode','boost','earned']) {
      this.fields[name] = this.root.querySelector('[data-' + name + ']')!
    }
    if (this.course) write(this.fields.farm, track.name)
    if (race.assisted) this.fields.assist = this.root.querySelector('[data-assist]')!
    // Store only the seven numeric columns, from milliseconds up to tens of minutes.
    const columns = this.root.querySelectorAll('.hud-time b')
    this.digits = [8, 7, 6, 4, 3, 1, 0].map(i => columns[i].firstChild as Text)
    this.pointer = this.root.querySelector('.hud-locator')!
    this.launch = this.root.querySelector('.hud-count')!
    this.cue = this.root.querySelector('.hud-turn')!
    this.nearby = Array.from(this.root.querySelectorAll<SVGSVGElement>('.hud-near'))
    this.markers = [this.root.querySelector<SVGGElement>('[data-player]')!,
      ...Array.from(this.root.querySelectorAll<SVGGElement>('.hud-rival'))]
      .map(node => ({node, distance: NaN, lateral: NaN, yaw: NaN, transform: ''}))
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
    if (this.descent) this.descent.update(race)
    else this.showStanding(race)
    write(f.speed, String(Math.round(player.speed * 3.6)))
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
    const revs = Math.round(rpm)
    if (revs !== this.displayedRevs) {
      this.displayedRevs = revs
      f.revs.setAttribute('stroke-dasharray', revs + ' ' + redline)
    }
    const angle = degrees(rpm).toFixed(2)
    if (angle !== this.needleAngle) {
      this.needleAngle = angle
      f.needle.setAttribute('transform', 'rotate(' + angle + ' 130 125)')
    }
    const charge = (120 * nitro).toFixed(1)
    if (charge !== this.charge) {
      this.charge = charge
      f.bottle.setAttribute('stroke-dasharray', charge + ' 120')
      f.bottle.setAttribute('aria-valuenow', String(Math.round(nitro * 100)))
    }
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
      f.earned.setAttribute('d', 'M' + (74 + this.earnedFrom * 120) + ' 6H' + (74 + nitro * 120))
    }
    if (player.boost || nitro < this.previousNitro) this.chargingUntil = 0
    this.previousNitro = nitro
    const charging = !pending && !player.boost && time < this.chargingUntil
    this.root.classList.toggle('hud-charging', charging)
    write(f.boost, pending ? tr('WAIT', 'BÍÐUR') : charging ? tr('DRIFT +', 'SKRIÐ +') : tr('BOOST', 'NITRÓ'))

    const progress = Math.max(0, Math.min(1, player.distance / track.length - (race.lap - 1))).toFixed(5)
    if (progress !== this.trail) {
      this.trail = progress
      f.trail.setAttribute('stroke-dasharray', progress + ' 1')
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
      if (count && (this.profile?.camera === 2 || longGrid)) {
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
      write(f.count, count ? String(count) : tr('GO!', 'ÁFRAM!'))
      this.launch.classList.toggle('is-go', !count)
      this.launch.style.setProperty('--beat', String(Math.pow(1 - beat, 6)))
      this.launch.style.setProperty('--rise', String(1 - Math.pow(1 - Math.min(1, time / .25), 3)))
      this.launch.style.opacity = String(Math.min(1, (1 - beat) * 6))
    }
    if (this.course) {
      this.showTurn(race, this.course)
      this.showNearby(race)
      this.powers?.update(race,!!this.indicated && this.brakeAt<0,this.view,this.profile?.camera===2,this.indicated?.sign)
    }
  }

  private showStanding(race: Race) {
    const { player, track, time } = race
    const f = this.fields
    const course = this.course!
    const place = race.position
    if (place !== this.lastPlace) {
      this.movedAt = place < this.lastPlace ? time : -1
      this.lastPlace = place
    }
    write(f.position, String(race.turn || place))
    f.position.classList.toggle('is-pass', time - this.movedAt > .22 && time - this.movedAt < .88)
    write(f.lap, String(race.lap))
    if (race.lapTimes.length > this.completed && player.finished === null) {
      this.completed = race.lapTimes.length
      this.splitUntil = time + 1.75
      const label = race.lap === track.laps ? tr('Final lap', 'Síðasti hringur')
        : tr('Lap ' + this.completed, this.completed + '. hringur')
      write(f.split, label + '  ·  ' + clock(race.lapTimes[this.completed - 1]))
    }
    f.split.toggleAttribute('hidden', time >= this.splitUntil)
    f.lap.classList.toggle('is-pass', time < this.splitUntil)
    // At this map scale a quick rival advances less than a pixel in 50 ms.
    // Keep steering and the player's own marker at the display refresh rate.
    const refresh = race.racers.length !== localGridSize || time < this.rivalMapTime || time - this.rivalMapTime >= .05
    if (refresh) this.rivalMapTime = time
    for (let i = 0; i < (refresh ? race.racers.length : 1); i++) {
      const r = race.racers[i]
      const marker = this.markers[i]
      const gone = r !== player && r.finished !== null && time - r.finished > 3
      marker.node.toggleAttribute('hidden', gone)
      if (gone || (marker.distance === r.distance && marker.lateral === r.lateral &&
        (i || marker.yaw === r.yaw))) continue
      marker.distance = r.distance
      marker.lateral = r.lateral
      marker.yaw = r.yaw
      const { position, forward, right } = track.at(r.distance, this.mapFrame)
      const at = course.map(position.x + right.x * r.lateral, position.z + right.z * r.lateral)
      let transform = 'translate(' + at + ')'
      if (!i) {
        const yaw = (Math.atan2(forward.x, -forward.z) + r.yaw) * 180 / Math.PI
        transform += 'rotate(' + yaw.toFixed(2) + ')'
      }
      if (transform !== marker.transform) {
        marker.transform = transform
        marker.node.setAttribute('transform', transform)
      }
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
        } else if (camera !== 2 && this.view) {
          const door = track.at(player.distance + gap * .4)
          door.position.addScaledVector(door.right, player.lateral + Math.sign(offset) * (player.halfWidth + .56))
          door.position.y += tall ? 1.6 : 1.1
          door.position.project(this.view)
          icon.style.left = Math.max(6, Math.min(94, 50 + 50 * door.position.x)).toFixed(2) + '%'
          icon.style.top = Math.max(52, Math.min(72, 50 - 50 * door.position.y)).toFixed(2) + '%'
        } else {
          const x = ahead ? offset * 7 : (side ? 1 : -1) * (camera === 2 ? 40 : camera === 1 ? 15 : 22)
          const y = ahead ? 42 : (camera === 2 ? 52 : 65) - gap * 2.2
          icon.style.left = 'calc(50% + ' + x.toFixed(1) + (camera === 2 ? 'vw)' : 'vmin)')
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
      this.fields.arrow.setAttribute('d', directions[turn.shape])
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
    const approach = this.fields.approach as HTMLElement
    if (approach.hidden !== (next <= 0)) approach.hidden = next <= 0
    approach.style.transform = 'scaleX(' + (1 - Math.max(0, next) / this.approach).toFixed(3) + ')'
    write(this.fields.distance, next > 2.5 ? Math.round(next / 5) * 5 + ' m' : '')
  }

  dispose(): void {
    this.root.remove()
  }
}
