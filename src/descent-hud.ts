import { bridge, descentWidth } from './descent'
import { isIcelandic, tr } from './i18n'
import { clock } from './profile'
import { descentTarget, type Race } from './race'
import type { Track } from './types'

// A heading-up window exposes the switchback legs that would overlap if the
// whole route were squeezed into the 200 px corner. Metres run east and south.
const scale = .44
const step = 2
const brake = 10 // m/s², allowing for gravel and downhill sections
// The driver needs time to read the call and move from throttle to brake.
// At 172 km/h the old 0.22 s preview allowed just 10.5 m before braking.
const reaction = 1.1
const markerY = 135
const mapPoint = (x: number, z: number) => (x * scale).toFixed(2) + ' ' + (z * scale).toFixed(2)

const arrows = {
  bend: 'M12 42V32Q12 25 18 19L30 7M16 7H30V21',
  turn: 'M9 42V26Q9 15 20 15H38M28 5L38 15L28 25',
  hairpin: 'M9 42V19A13 13 0 0 1 35 19V34M26 25L35 34L44 25',
  bridge: 'M6 44L13 32V16L6 4M42 44L35 32V16L42 4M24 39V8M17 15L24 8L31 15',
  finish: 'M9 45V6H41V29H9M20 6V29M31 6V29M9 17H41',
}
const icelandicNotes = {
  bend: 'Beygja', turn: 'Kröpp beygja', hairpin: 'Hárnálarbeygja', bridge: 'Áin · brú', finish: 'Mark',
} satisfies Record<keyof typeof arrows, string>
type Note = {
  kind: keyof typeof arrows
  sign: number
  start: number
  end: number
  speed: number // m/s
}

// One open, forward-only survey. Reserve steering at the apex, then propagate
// each speed limit back through the preceding metres, including chained turns.
export function planDescent(track: Track, grip: number) {
  const count = Math.ceil(track.length / step)
  const bend = new Float32Array(count + 1)
  const limit = new Float32Array(count + 1)
  const point = track.at(0)
  const path: string[] = []
  for (let i = 0; i <= count; ++i) {
    const d = Math.min(track.length, i * step)
    const { curvature, forward, position } = track.at(d, point)
    bend[i] = curvature
    // Steering force ramps up linearly below 16 m/s in the stage physics.
    const cap = 20 * grip / (.56 * Math.abs(curvature) * (1 - forward.y ** 2))
    const speed = .94 * (cap < 16 ** 2 ? cap / 16 : Math.sqrt(cap))
    limit[i] = Math.abs(d - bridge) <= 4 ? Math.min(speed, 150 / 3.6) ** 2 : speed ** 2
    // Keep every point near hairpin apices and thin out long straightaways.
    if (i % 5 === 0 || Math.abs(curvature) > .008 || i === count)
      path.push(mapPoint(position.x, position.z))
  }
  const finish = path[path.length - 1]
  const notes: Note[] = []
  let sign = 0, start = 0
  for (let i = 0; i <= count; ++i) {
    let sum = 0
    for (let j = Math.max(0, i - 3); j <= Math.min(count, i + 3); ++j) sum += bend[j]
    const next = Math.abs(sum) < 7 * .0035 || i === count ? 0 : Math.sign(sum)
    if (next === sign) continue
    if (sign) {
      let angle = 0, peak = 0, speed = Infinity
      for (let j = start; j < i; ++j) {
        angle += bend[j] * step * sign
        peak = Math.max(peak, Math.abs(bend[j]))
        speed = Math.min(speed, Math.sqrt(limit[j]))
      }
      // Ignore small GPS kinks. Hold the arrow through the last strong apex.
      if (angle > .34 || (angle > .22 && peak > .014)) {
        let end = i - 1
        while (end > start && Math.abs(bend[end]) < peak * .53) --end
        const kind = angle > 1.9 ? 'hairpin' : peak > .018 || angle > 1.2 ? 'turn' : 'bend'
        notes.push({kind, sign, start:start * step, end:(end + 1) * step, speed})
      }
    }
    sign = next
    start = i
  }
  notes.push({kind:'bridge', sign:0, start:bridge - 4, end:bridge + 4, speed:150 / 3.6},
    {kind:'finish', sign:0, start:track.length, end:track.length, speed:Infinity})
  notes.sort((a,b) => a.start - b.start)
  for (let i = count - 1; i >= 0; --i) limit[i] = Math.min(limit[i], limit[i + 1] + 2 * brake * step)

  function upcoming(distance: number, speed: number, shown?: Note) {
    if (distance >= track.length) return
    for (const note of notes) {
      if (note.end <= distance) continue
      // Reveal the call before the braking point. Once shown it stays through
      // braking even when the driver's speed drops well below the entry speed.
      const slowing = Math.max(0, (speed * speed - note.speed ** 2) / (2 * brake))
      const baseline = note.kind === 'bridge' ? 190 : note.kind === 'finish' ? 250 : 95
      if (note === shown || note.start - distance <= Math.max(baseline, speed * 4, slowing + speed * 1.4))
        return note
    }
  }

  function needsBrake(distance: number, speed: number) {
    const here = Math.max(0, Math.min(count, Math.round(distance / step)))
    const ahead = Math.max(0, Math.min(count, Math.round((distance + speed * reaction) / step)))
    // The backwards pass already accounts for the distance to shed speed.
    // Include every sample during the reaction interval so a tight apex
    // cannot disappear between the front and back of the window.
    const squared = speed * speed
    for (let i = here; i <= ahead; i++) if (squared > limit[i]) return true
    return false
  }

  return { path:'M' + path.join('L'), finish, notes, upcoming, needsBrake }
}

export function distanceToFinish(metres: number) {
  const left = Math.max(0, Math.ceil(metres))
  if (left < 1000) return left + ' m'
  const km = (left / 1000).toFixed(2)
  return (isIcelandic() ? km.replace('.', ',') : km) + ' km'
}

function label(element: Element, value: string) {
  const text = element.firstChild
  if (!text) element.textContent = value
  else if (text.nodeValue !== value) text.nodeValue = value
}

export class DescentHud {
  private readonly road
  private readonly target
  private readonly frame
  private readonly ahead
  private readonly behind
  private readonly route
  private readonly player
  private readonly remaining
  private readonly progress
  private readonly goal
  private readonly cue
  private readonly arrow
  private readonly title
  private readonly distance
  private readonly advice
  private readonly speed
  private shown?: Note
  private braking = false
  private lastDistance = NaN
  private lastYaw = NaN
  private lastLateral = NaN

  constructor(root: HTMLElement, race: Race, grip: number) {
    const track = race.track
    this.road = planDescent(track, grip)
    this.frame = track.at(0)
    this.ahead = track.at(0)
    this.behind = track.at(0)
    this.target = descentTarget(race.difficulty)
    root.classList.add('hud-descent')
    root.insertAdjacentHTML('afterbegin', `
      <div class="hud-standing">
        <div>${tr('To Sæból', 'Til Sæbóls')}<strong data-remaining></strong>
          <div class="hud-progress"><i></i></div>
        </div>
      </div>
      <div class="hud-turn" hidden>
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linejoin="round">
          <path data-arrow/>
        </svg>
        <div><small data-note></small><strong data-distance></strong></div>
        <div class="hud-advice"><small data-action></small><strong data-limit></strong></div>
      </div>
      <div class="hud-map">
        <svg viewBox="0 0 236 198" fill="none" stroke-linejoin="round">
          <g data-route>
            <path d="${this.road.path}" stroke="var(--hud-ink)" stroke-width="9" opacity=".85"/>
            <path d="${this.road.path}" stroke="white" stroke-width="4"/>
            <path data-trail d="${this.road.path}" stroke="var(--hud-ice)" stroke-width="4" pathLength="1"/>
            <g transform="translate(${this.road.finish})">
              <path d="M0 0V-16H12V-7H0" fill="white" stroke="#08111b" stroke-width="2"/>
              <path d="M0 -16h4v4H0ZM8 -16h4v4H8ZM4 -12h4v4H4Z" fill="#08111b"/>
            </g>
          </g>
          <g data-player>
            <path d="M0 -14L10 10L0 5L-10 10Z" stroke="var(--hud-ink)" stroke-width="5"/>
            <path d="M0 -14L10 10L0 5L-10 10Z" stroke="white" stroke-width="1.5" fill="var(--hud-ice)"/>
          </g>
        </svg>
        <div data-farm>${tr('Road 624', 'Vegur 624')}</div>
      </div>`)
    const find = <E extends Element = HTMLElement>(selector: string) => root.querySelector<E>(selector)!
    this.route = find<SVGGElement>('[data-route]')
    this.player = find<SVGGElement>('[data-player]')
    this.remaining = find('[data-remaining]')
    this.progress = find('.hud-progress i')
    this.goal = find('[data-target]')
    this.cue = find('.hud-turn')
    this.arrow = find<SVGPathElement>('[data-arrow]')
    this.title = find('[data-note]')
    this.distance = find('[data-distance]')
    this.advice = find('[data-action]')
    this.speed = find('[data-limit]')
    this.goal.textContent = clock(this.target).replace(/\.000$/, '')
  }

  update({track, player, time}: Race) {
    this.goal.classList.toggle('is-late', time > this.target)
    const d = Math.min(track.length, Math.max(0, player.distance))
    if (d !== this.lastDistance) {
      label(this.remaining, distanceToFinish(track.length - d))
      this.progress.style.transform = 'scaleX(' + (d / track.length).toFixed(4) + ')'
    }
    if (d !== this.lastDistance || player.yaw !== this.lastYaw || player.lateral !== this.lastLateral) {
      this.lastDistance = d
      this.lastYaw = player.yaw
      this.lastLateral = player.lateral
      // A centred chord smooths the map heading without rotating the arrow away
      // from the car's actual bearing. Clamp both samples at the timing lines.
      const {position, forward, right} = track.at(d, this.frame)
      const a = track.at(Math.max(0,d - 15), this.behind).position
      const b = track.at(Math.min(track.length,d + 15), this.ahead).position
      const heading = Math.atan2(b.x - a.x, a.z - b.z) * 180 / Math.PI
      const yaw = (Math.atan2(forward.x, -forward.z) + player.yaw) * 180 / Math.PI
      position.addScaledVector(right,player.lateral)
      const centre = 'translate(118 ' + markerY + ')rotate('
      this.route.setAttribute('transform', centre + (-heading).toFixed(2) + ')translate(' +
        mapPoint(-position.x,-position.z) + ')')
      this.player.setAttribute('transform', centre + (yaw - heading).toFixed(2) + ')')
    }
    const note = time >= .56 && player.finished === null ? this.road.upcoming(d,player.speed,this.shown) : undefined
    if (note !== this.shown) {
      this.shown = note
      this.braking = false
      this.cue.hidden = !note
      if (!note) return
      this.arrow.setAttribute('d', arrows[note.kind])
      this.arrow.setAttribute('transform', note.sign < 0 ? 'translate(48 0) scale(-1 1)' : '')
      label(this.title, tr(note.kind === 'bridge' ? 'Áin bridge' : note.kind, icelandicNotes[note.kind]))
      label(this.speed, note.kind === 'finish' ? '' : Math.floor(note.speed * 3.6 / 5) * 5 + ' km/h')
      this.speed.parentElement!.hidden = note.kind === 'finish'
    }
    if (!note) return
    const gap = note.start - d
    label(this.distance, gap > 2.5 ? Math.round(gap / 5) * 5 + ' m' : tr('Now', 'Núna'))
    const align = note.kind === 'bridge' && Math.abs(player.lateral) > descentWidth(bridge) / 2 - player.halfWidth - .16
    // Keep the cue steady across small throttle corrections near the limit.
    this.braking = this.road.needsBrake(d, player.speed + (this.braking ? 1 : 0))
    label(this.advice, this.braking ? tr('Brake', 'Bremsa') : align ? tr('Center car', 'Á miðjan veg')
      : note.kind === 'bridge' ? tr('Cross at', 'Yfir brú') : tr('Apex', 'Í beygju'))
    this.cue.classList.toggle('is-tight', this.braking || align)
  }
}
