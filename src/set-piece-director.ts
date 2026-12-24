import { Box3, MathUtils, Vector3, type Object3D } from 'three'
import { aimRaceLoop } from './race-loops'
import { aimOrbit } from './piece-orbit'
import { courseCard } from './course-cards'
import { courseGenerations } from './family-circuits'
import { raceStunts } from './race-stunts'
import { defaultVisibleWithin, makePiecePose, pieceKinds, type KindId, type PiecePose, type PieceSpec } from './set-piece'
import { makeTrackFrame } from './tracks'
import type { Track, TrackFrame } from './types'

// The display side of the set-piece registry: which piece is under a car,
// its pose on the display frame, the shot it asks of the camera, its map
// glyph and its visibility. The simulation never reads this module.

const none: readonly PieceSpec[] = []
const raced = new WeakMap<Track['at'], readonly PieceSpec[]>()

// The pieces a race draws and poses: the raced card's, on a circuit that
// races its festival layout (the same gate as raceStunts), and none
// anywhere else.
export function coursePieces(track: Track): readonly PieceSpec[] {
  const known = raced.get(track.at)
  if (known) return known
  const {forks, jumps, fords, loops} = raceStunts(track)
  const card = forks.length || jumps.length || fords.length || loops.length ? courseCardPieces(track) : none
  raced.set(track.at, card)
  return card
}

function courseCardPieces(track: Track) {
  return courseCard(track)?.pieces ?? none
}

// Whether the raced card is a long (version 5) layout. Displays new to
// the long layouts, such as the minimap's piece glyphs, wait for it so
// today's layouts draw exactly as before.
export function longLayout(track: Track): boolean {
  const card = courseCard(track)
  return !!card && courseGenerations[track.id]?.v5 === card
}

const pieceEnd = (spec: PieceSpec) => spec.start + spec.span

function station(track: Track, distance: number) {
  const d = distance % track.length
  return d < 0 ? d + track.length : d
}

// The piece whose span holds a race distance. Joins carry the 1e-9 m of
// slack the loop has always had, since a station a lap on moves by ulps.
export function activePiece(track: Track, distance: number): PieceSpec | undefined {
  const d = station(track, distance)
  for (const spec of coursePieces(track)) {
    if (d >= spec.start - 1e-9 && d <= pieceEnd(spec) + 1e-9) return spec
  }
}

// The display pose of a car on the course, through each piece's kind.
// `frame` has to hold the road at this distance (track.at) before the call: a
// piece moves it. Fills `out` inside a piece; elsewhere leaves the frame and
// zeroes the pose. Returns the piece that posed the car.
export function posePieceAt(track: Track, distance: number, lateral: number, speed: number,
                            frame: TrackFrame, out: PiecePose): PieceSpec | undefined {
  out.lift = out.pitch = out.compression = 0
  out.airborne = false
  const pieces = coursePieces(track)
  if (!pieces.length) return
  const d = station(track, distance), lap = Math.floor(distance / track.length)
  for (const spec of pieces) {
    const pose = pieceKinds[spec.kind].pose
    if (pose?.(track, spec, d, lateral, speed, lap, frame, out)) return spec
  }
}

const level = makeTrackFrame()

// The pose alone, on a level straight, for readers that need lift, pitch
// and airtime but not the frame: the HUD, the spray and the stunt sound.
// On a level frame a kind's pitch is the slope of its own curve.
export function levelPose(track: Track, distance: number, lateral: number, speed: number,
                          out: PiecePose): PieceSpec | undefined {
  level.position.set(0, 0, 0)
  level.forward.set(0, 0, 1)
  level.right.set(1, 0, 0)
  level.curvature = 0
  return posePieceAt(track, distance, lateral, speed, level, out)
}

const under = makePiecePose()
/** Metres that the deck of a ramp stands over its road here, 0 where there is none. */
export function deckAt(track: Track, distance: number, lateral: number, speed: number): number {
  return levelPose(track, distance, lateral, speed, under) && !under.airborne ? under.lift : 0
}

// Whether a piece carries the car off the base road here. A pointer kind
// (a ring) covers the road over its whole span; any other kind does only
// while it lifts the car. Returns the lift, or -1 on the road.
export function liftOffRoad(track: Track, distance: number, lateral: number, speed: number, out: PiecePose): number {
  const spec = levelPose(track, distance, lateral, speed, out)
  const flags = spec && pieceKinds[spec.kind].flags
  if (!flags?.offSurface) return -1
  if (flags.pointer) return 0
  return out.lift > 0 ? out.lift : -1
}

// The lift the landing detector reads. Only a kind with a carry floor
// throws a car into the air; any other rides its own surface, so its lift
// is no airtime and coming down off it is no landing. Those pieces thump
// on their cues instead (PieceThumps, src/set-piece-cues.ts).
export function landingLift(spec: PieceSpec | undefined, lift: number): number {
  return spec && !pieceKinds[spec.kind].carry ? 0 : lift
}

// The HUD's reading of the piece under the player: the chassis pointer
// where the lens leaves the road (posed into `frame`), and quiet proximity
// hints where the car rides above the road below.
export function pointerFrame(track: Track, distance: number, lateral: number, speed: number,
                             frame: TrackFrame, out: PiecePose): boolean {
  const spec = activePiece(track, distance)
  if (!spec || !pieceKinds[spec.kind].flags?.pointer) return false
  return !!pieceKinds[spec.kind].pose?.(track, spec, station(track, distance), lateral, speed,
    Math.floor(distance / track.length), frame, out)
}

export function quietsHints(track: Track, distance: number, lateral: number, speed: number, out: PiecePose): boolean {
  const spec = levelPose(track, distance, lateral, speed, out)
  return !!spec && !!pieceKinds[spec.kind].flags?.quietHints && out.lift > .15
}

// The shots a piece asks of the camera. `side` and `pullback` are the
// loop's level side view and the jump's pull-back; the others are
// takeovers that move eye and target from the chase and give it back.
export type Shot = 'side' | 'pullback' | 'hero' | 'wide' | 'push' | 'kerb'

// A profile picks its shot; the kind's own camera rule covers the rest.
const profileShots: Readonly<Partial<Record<KindId, Readonly<Record<string, Shot>>>>> = {
  air: {big: 'hero', glide: 'wide', float: 'wide', swing: 'wide', lift: 'wide'},
  bank: {wall: 'kerb', pipe: 'kerb', berm: 'kerb'},
  dress: {tunnel: 'push', run: 'push', pop: 'push'},
}

export function pieceShot(spec: PieceSpec): Shot | undefined {
  return profileShots[spec.kind]?.[spec.profile] ?? pieceKinds[spec.kind].camera
}

// What the piece under the player asks of the lens this frame.
export interface Ride {
  spec?: PieceSpec
  shot?: Shot
  // The level side view through a ring: the lens leaves the chase.
  side: boolean
  // Bumper view falls back to the chase camera.
  chase: boolean
  // No camera roll: rings and glides keep the horizon level.
  level: boolean
}

export function makeRide(): Ride {
  return {side: false, chase: false, level: false}
}

export function rideAt(track: Track | undefined, distance: number, out: Ride): Ride {
  const spec = track && activePiece(track, distance)
  out.spec = spec
  out.shot = spec && pieceShot(spec)
  out.side = out.shot === 'side'
  out.chase = !!spec && pieceKinds[spec.kind].flags?.bumper === 'chase'
  out.level = out.side || out.shot === 'wide'
  return out
}

/** The second ramp of Sæból throws a car high over the valley. The lens flies with it. */
export const flownHigh = (ride: Ride) => ride.spec?.id === 'saebol.jump-2'

// A takeover in split screen shrinks to this share of its offset and of
// its change of field of view.
export const splitShare = .25

interface Takeover {
  // Span fractions the shot holds between; it eases in and out over
  // `ease` metres inside them, so the chase is back before a landing.
  readonly from: number
  readonly to: number
  readonly ease: number
  readonly fov: number
}
const takeovers: Readonly<Record<'hero' | 'wide' | 'push' | 'kerb', Takeover>> = {
  hero: {from: 0, to: .85, ease: 40, fov: 0},
  wide: {from: 0, to: .85, ease: 45, fov: 4},
  push: {from: 0, to: 1, ease: 25, fov: 8},
  kerb: {from: 0, to: 1, ease: 30, fov: 0},
}

// How far a takeover holds at a race distance, 0 to 1, before the split
// screen and Motion settings. Station-pure.
export function takeoverWeight(track: Track, spec: PieceSpec, shot: Shot, distance: number): number {
  if (shot === 'side' || shot === 'pullback') return 0
  const {from, to, ease} = takeovers[shot]
  const along = station(track, distance) - spec.start
  const inside = Math.min(along - from * spec.span, to * spec.span - along)
  return inside > 0 ? MathUtils.smoothstep(inside, 0, Math.min(ease, (to - from) * spec.span / 2)) : 0
}

// One per lens, refilled every frame. The eye and target are moved in place.
export interface Lens {
  // The car the lens follows.
  here: Vector3
  eye: Vector3
  target: Vector3
  // The base road's frame under the car.
  forward: Vector3
  right: Vector3
  lift: number
  pitch: number
  // Metres the caller has not yet raised the eye and target by the lift.
  raise: number
  // The bumper view and its arm: the motorbike's rider, and the reach.
  bumper: boolean
  rider: boolean
  reach: number
  split: boolean
  motion: boolean
  // The car's offset, and the way up to look with: the lens turns over with
  // the car on the roads that turn over (src/trick-deck.ts).
  lateral: number
  above: Vector3
  // Can the caller's camera roll? Without it a ring keeps its view from the side.
  tilts: boolean
  // Metres the car is over its road because of a trick.
  rise: number
}

export function makeLens(): Lens {
  const none = new Vector3()
  return {here: none, eye: none, target: none, forward: none, right: none, lift: 0, pitch: 0,
    raise: 0, bumper: false, rider: false, reach: 0, split: false, motion: false, lateral: 0, above: new Vector3(0, 1, 0), tilts: false, rise: 0}
}

// Pull back as the front axle climbs. A fixed chase distance can crop the
// rear bumper just when the driver needs to see the wheels leave the lip.
export function jumpPullback(lift: number, pitch: number) {
  const crest = Math.max(0, Math.min(1, pitch / .39))
  return Math.min(lift * .52, 1.45) + crest * crest * 1.15
}

const vantage = new Vector3(), focus = new Vector3(), up = new Vector3(0, 1, 0)

// Place eye and target for the piece under the car. Shake, kicks and lens
// punches stay with CameraTrauma, which applies after this. Returns the
// degrees the shot widens the field of view by.
export function directCamera(track: Track, distance: number, ride: Ride, lens: Lens): number {
  const {here, eye, target, forward, lift, pitch, raise, bumper} = lens
  lens.above.set(0, 1, 0)
  if (ride.side) {
    if (ride.spec && (ride.spec.profile === 'helix' || ride.spec.profile === 'whale' && lens.tilts))
      aimOrbit(track, ride.spec, station(track, distance), 0, here, eye, target, lens.above, lens.lateral, lens.rise)
    else {
      aimRaceLoop(track, distance, here, eye, target)
      keepInMiddle(here, eye, target, lens.split ? .13 : .26)
    }
    return 0
  }
  if (lens.rise && !bumper) {
    eye.y += .5 * lens.rise
    target.y += .7 * lens.rise
  }
  if (lift) {
    if (bumper) {
      // On the bike, scale the launch rise to the shorter arm and
      // follow the landing arc without an extra downward dip.
      eye.y += lens.rider ? Math.max(0, pitch) * 1.6 * lens.reach / 1.73 : pitch * 1.6
      target.y += pitch * 12 - Math.min(lift * .22, 2.4)
    } else {
      eye.addScaledVector(forward, -jumpPullback(lift, pitch))
      eye.y += raise + Math.min(1.35, lift * .13)
      target.y += raise - Math.max(0, pitch) * 2.3 - Math.min(lift * .18, 2.1)
    }
  }
  const {spec, shot} = ride
  if (!spec || !shot || !lens.motion || bumper) return 0
  const weight = takeoverWeight(track, spec, shot, distance) * (lens.split ? splitShare : 1)
  if (!weight || shot === 'side' || shot === 'pullback') return 0
  aim(track, spec, shot, lens)
  eye.lerp(vantage, weight)
  target.lerp(focus, weight)
  return takeovers[shot].fov * weight
}

// Turns the lens just enough that the car stays in the middle third of the
// picture, all the way out to the side of a ring and back again. `reach` is how
// far beside the axis it may stand, as a share of its distance.
function keepInMiddle(here: Vector3, eye: Vector3, target: Vector3, reach: number) {
  const ax = target.x - eye.x, az = target.z - eye.z, bx = here.x - eye.x, bz = here.z - eye.z
  const off = Math.atan2(ax * bz - az * bx, ax * bx + az * bz), over = Math.abs(off) - Math.atan(reach)
  if (over <= 0) return
  const turn = Math.sign(off) * over, sin = Math.sin(turn), cos = Math.cos(turn)
  target.x = eye.x + ax * cos - az * sin
  target.z = eye.z + ax * sin + az * cos
}

// Each takeover's eye and target, relative to the car or the chase.
// `here` is the displayed car, already lifted in every caller, so the
// shots placed from it take no raise; the chase-relative ones inherit it.
function aim(track: Track, spec: PieceSpec, shot: 'hero' | 'wide' | 'push' | 'kerb', {here, eye, target, forward, right}: Lens) {
  switch (shot) {
    case 'hero':
      // Side-on from the left, as the loop's view is, a little ahead.
      vantage.copy(here).addScaledVector(right, -14).addScaledVector(forward, 6)
      vantage.y += 2.5
      focus.copy(here).addScaledVector(forward, 4)
      focus.y += 1
      return
    case 'wide':
      vantage.copy(here).addScaledVector(forward, -16)
      vantage.y += 7
      focus.copy(here).addScaledVector(forward, 10)
      focus.y += 1
      return
    case 'push':
      vantage.copy(eye).addScaledVector(up, -.4)
      focus.copy(target)
      return
    case 'kerb': {
      // Low by the inside kerb, so the car rides above the player. The
      // side is the piece's, fixed by its mid-span bend, so a road that
      // changes direction under the piece never swings the lens across.
      const inside = kerbSide(track, spec)
      vantage.copy(eye).addScaledVector(right, 2.2 * inside).addScaledVector(up, -1.1)
      focus.copy(target).addScaledVector(up, 1.4)
    }
  }
}

const kerbSides = new WeakMap<PieceSpec, number>()
function kerbSide(track: Track, spec: PieceSpec) {
  let side = kerbSides.get(spec)
  if (side === undefined) kerbSides.set(spec, side = track.at(spec.start + spec.span / 2).curvature < 0 ? -1 : 1)
  return side
}

// Minimap and atlas glyphs, one per piece. Renderers own the drawings.
export type PieceGlyph = 'jump' | 'flight' | 'hops' | 'loop' | 'bank' | 'ripple' | 'boost' | 'ford'
const kindGlyphs: Readonly<Record<KindId, PieceGlyph>> = {
  air: 'jump', orbit: 'loop', bank: 'bank', ripple: 'ripple', dress: 'boost', ford: 'ford',
}
const profileGlyphs: Readonly<Record<string, PieceGlyph>> = {
  glide: 'flight', float: 'flight', swing: 'flight', lift: 'flight', hops: 'hops',
}

export function pieceGlyph(spec: PieceSpec): PieceGlyph {
  return (spec.kind === 'air' ? profileGlyphs[spec.profile] : undefined) ?? kindGlyphs[spec.kind]
}

// Glyphs in the order the circuit atlas has always listed them: jumps,
// fords, then loops, then the kinds that came after.
const glyphOrder: readonly KindId[] = ['air', 'ford', 'orbit', 'bank', 'ripple', 'dress']
export function glyphMarks(track: Track): { readonly spec: PieceSpec, readonly glyph: PieceGlyph, readonly middle: number }[] {
  const pieces = coursePieces(track)
  return glyphOrder.flatMap(kind => pieces.filter(p => p.kind === kind)
    .map(spec => ({spec, glyph: pieceGlyph(spec), middle: (spec.start + pieceEnd(spec)) / 2})))
}

// One small mark per set-piece on the HUD minimap, so a pre-reader sees
// the next one coming. Each stays inside the margin the fitted lap leaves;
// `map` is the minimap's own projection.
const minimapMarks: Readonly<Record<PieceGlyph, string>> = {
  jump: '<path d="M-5 3.5L4.5 -3.5V3.5Z" fill="#ffd068"/>',
  flight: '<path d="M-5 2Q0 -5 5 2" stroke="#ffd068" stroke-width="2.2"/>',
  hops: '<path d="M-5 3Q-3.3 -2 -1.7 3Q0 -1.5 1.7 3Q3.3 -1 5 3" stroke="#ffd068" stroke-width="1.8"/>',
  loop: '<path d="M-5 4H0a3.4 3.4 0 1 1 .01 0H5" stroke="white" stroke-width="1.8"/>',
  bank: '<path d="M-5 4H3Q5 4 5 -4" stroke="#ffb064" stroke-width="2.2"/>',
  ripple: '<path d="M-5 2Q-2.5 -2 0 2T5 2" stroke="#ffb064" stroke-width="2"/>',
  boost: '<path d="M-4 -4L0 0L-4 4M0 -4L4 0L0 4" stroke="var(--hud-ice)" stroke-width="1.8"/>',
  ford: '<path d="M-5 0Q-2.5 -3 0 0T5 0" stroke="#71ceff" stroke-width="2"/>',
}

export function minimapGlyphs(track: Track, map: (x: number, z: number) => string) {
  return glyphMarks(track).map(({glyph, middle}) => {
    const {x, z} = track.at(middle).position
    return `<g class="hud-piece" transform="translate(${map(x, z)})"><circle r="6.5" fill="var(--hud-ink)" opacity=".8"/>${minimapMarks[glyph]}</g>`
  }).join('')
}

// A tagged node whose top stands this many metres above the road is drawn
// out to this many times that height, however far that is, so it never
// pops into a 720-line view taller than about 13 px: cut at the kind's
// distance, a 15 m tower would appear about 24 px tall where the air is
// still clear. The 800 m limit binds only a kind's declared distance.
export const silhouetteReach = 50

// How far a node's art stands above the highest road under its piece.
const bounds = new Box3()
function silhouette(node: Object3D, road: readonly Vector3[]) {
  node.updateWorldMatrix(true, true)
  bounds.setFromObject(node)
  return bounds.isEmpty() ? 0 : Math.max(0, bounds.max.y - Math.max(...road.map(q => q.y)))
}

// Hides each piece's art beyond its kind's distance, or beyond the distance
// its silhouette reads from when that is further. A kind opts in by
// tagging the node that holds one piece's art with userData.piece = the
// piece id; the director then owns that node's `visible`. Untagged art is
// drawn at every distance, as today's ramps, rings and fords are. Every
// node stays attached, so the warm-up sees it before the line-up.
export class PieceCulling {
  private readonly entries: { readonly node: Object3D, readonly points: readonly Vector3[], readonly reach: number }[] = []
  private readonly at = makeTrackFrame()

  constructor(private readonly track: Track, roots: readonly Object3D[]) {
    const pieces = new Map(coursePieces(track).map(spec => [spec.id, spec]))
    for (const root of roots) root.traverse(node => {
      const spec = typeof node.userData.piece === 'string' ? pieces.get(node.userData.piece) : undefined
      if (!spec) return
      const points = [0, .25, .5, .75, 1].map(u => track.at(spec.start + u * spec.span).position.clone())
      const reach = Math.max(pieceKinds[spec.kind].visibleWithin ?? defaultVisibleWithin,
        silhouetteReach * silhouette(node, points))
      this.entries.push({node, points, reach: reach * reach})
    })
  }

  get size() { return this.entries.length }

  // Distances are measured in plan from the viewed driver's road position.
  update(distance: number) {
    if (!this.entries.length) return
    const {x, z} = this.track.at(distance, this.at).position
    for (const {node, points, reach} of this.entries)
      node.visible = points.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < reach)
  }

  reset() {
    for (const {node} of this.entries) node.visible = true
  }
}
