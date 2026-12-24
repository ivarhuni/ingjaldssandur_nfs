import type { Object3D } from 'three'
import type { RaceRow } from './race-rows'
import type { SceneState } from './replay'
import type { SkyLight } from './sky'
import type { Steps } from './steps'
import type { ValleySky } from './galvanized'
import type { Track, TrackFrame } from './types'
import { airKind } from './piece-air'
import { bankKind } from './piece-bank'
import { dressKind } from './piece-dress'
import { fordKind } from './piece-ford'
import { orbitKind } from './piece-orbit'
import { popKit } from './piece-pop'
import { rippleKind } from './piece-ripple'

// Five engine kinds plus the ford. A profile picks the shape inside a kind;
// a costume is the track's own ornament, kept in src/course-<id>-art.ts.
export type KindId = 'air' | 'orbit' | 'bank' | 'ripple' | 'dress' | 'ford'
type Setting = number | string | boolean

export interface PieceSpec {
  readonly id: string
  readonly kind: KindId
  readonly profile: string
  readonly family?: string
  readonly start: number
  readonly span: number
  readonly combo?: boolean
  // List B pieces may trail the flip; the rules hold on list A alone too.
  readonly list?: 'A' | 'B'
  readonly params?: Readonly<Record<string, Setting>>
  // Display parameters only. Lap two never changes what the simulation reads.
  readonly lap2?: Readonly<Record<string, Setting>>
  readonly costume?: string
}

// Metres above the road, radians of nose-up pitch, and the suspension
// travel at touchdown. Only the display frame moves; the base road stays.
export interface PiecePose {
  lift: number
  pitch: number
  airborne: boolean
  compression: number
}

export function makePiecePose(): PiecePose {
  return {lift:0, pitch:0, airborne:false, compression:0}
}

// The shot a piece asks of the camera director: today's jump pull-back or
// the loop's trackside view with a level horizon.
export type CameraRule = 'pullback' | 'side'

export interface PieceFlags {
  readonly pointer?: boolean
  readonly quietHints?: boolean
  readonly bumper?: 'allow' | 'chase'
  readonly offSurface?: boolean
  readonly reaction?: 'wobble'
}

// A prop a piece places, declared for the tape lint (src/course-rules.ts,
// rule 19). Striped tape always pops; a solid prop never wears the stripes.
// `face` is the widest taped face in metres and `lateral` the metres right
// of the centreline the prop covers.
export interface PieceProp {
  readonly name: string
  readonly role: 'pop' | 'solid'
  readonly taped: boolean
  readonly cracked: boolean
  readonly face: number
  readonly postShaped: boolean
  readonly lateral: readonly [number, number]
}

export interface ArtContext {
  readonly light: SkyLight
  readonly winter: boolean
  readonly prizes: 'none' | 'forks' | 'all'
  readonly sky?: ValleySky
}

export interface PieceArt {
  readonly root: Object3D
  // `ghost` is the race distance of the ghost car where it is drawn this
  // frame, NaN or absent when none is: art that moves for racers moves
  // for it too. `ghostLateral` is its offset, for art that a car carries.
  // `hidden` has bit i set for each of scene.racers the view does not
  // draw, so nothing a car carries draws without it.
  update(dt: number, scene: SceneState, motion: boolean, ghost?: number, ghostLateral?: number, hidden?: number): void
  reset(): void
}

export interface PieceSample {
  readonly track: string
  readonly spec: PieceSpec
}

export interface PieceKind {
  readonly id: KindId
  // A stub kind is a placeholder file that its kind slice replaces.
  readonly stub?: boolean
  // The profiles this kind builds; the validator rejects any other.
  readonly profiles: readonly string[]
  // Specs the contract test poses besides the raced cards' pieces, one at
  // least for each profile no raced card uses yet. Each names a raced circuit.
  readonly samples?: readonly PieceSample[]
  validate(track: Track, spec: PieceSpec): string[]
  // Pure in every argument. `station` is the wrapped lap station and
  // `frame` the base road frame there. Inside its span the pose moves the
  // frame, fills `out` and returns true; outside it touches neither.
  pose?(track: Track, spec: PieceSpec, station: number, lateral: number, speed: number, lap: number,
        frame: TrackFrame, out: PiecePose): boolean
  // The speed floor in m/s at a fraction u of the span, 0 for none.
  carry?(spec: PieceSpec, u: number): number
  // Item rows the piece adds, the same on every lap.
  pads?(spec: PieceSpec): readonly RaceRow[]
  readonly camera?: CameraRule
  readonly cues?: readonly { readonly name: string, readonly at: number }[]
  // A kind whose cues vary by profile or lap answers here instead, per
  // piece and lap; lap is 0 or 1, and only lap-two settings change it.
  cuesFor?(spec: PieceSpec, lap: number): readonly { readonly name: string, readonly at: number }[]
  readonly flags?: PieceFlags
  // Metres from the camera within which the piece is drawn; beyond it the
  // director hides it. The course rules count pieces in view with it.
  readonly visibleWithin?: number
  // Every pop or solid prop the piece places, for the tape lint.
  props?(spec: PieceSpec): readonly PieceProp[]
  // Builds what takes long a step at a time, for the same build() to take (made-ahead.ts).
  ahead?(track: Track, specs: readonly PieceSpec[], ctx: ArtContext): Steps<void>
  build(track: Track, specs: readonly PieceSpec[], ctx: ArtContext): PieceArt
  // Per piece: draw calls, triangles and new shader programs.
  readonly budget: { readonly draws: number, readonly triangles: number, readonly programs: number }
}

// A kind that declares no distance is drawn within 400 m: the distance at
// which a piece's draws are live in the scene, not the horizon. A tall
// kind whose silhouette reads further declares its own, up to 800 m.
export const defaultVisibleWithin = 400

export const pieceKinds: Readonly<Record<KindId, PieceKind>> = {
  air: airKind, orbit: orbitKind, bank: bankKind, ripple: rippleKind, dress: dressKind, ford: fordKind,
}

// Shared checks, then the kind's own. A card naming a stub kind or an
// unbuilt profile cannot pass, so a track cannot run ahead of its kinds.
export function validatePiece(track: Track, spec: PieceSpec): string[] {
  const kind = Object.hasOwn(pieceKinds, spec.kind) ? pieceKinds[spec.kind] : undefined
  if (!kind) return [`${spec.id}: unknown kind ${spec.kind}`]
  if (kind.stub) return [`${spec.id}: the ${spec.kind} kind is not built yet`]
  if (spec.profile === 'pop' && !popKit.ready) return [`${spec.id}: the pop kit is not built yet`]
  if (!kind.profiles.includes(spec.profile)) return [`${spec.id}: the ${spec.profile} profile is not built yet`]
  const errors: string[] = []
  if (!spec.id.startsWith(track.id + '.')) errors.push(`${spec.id}: id must start with ${track.id}.`)
  if (!(spec.span > 0) || !Number.isFinite(spec.span)) errors.push(`${spec.id}: span ${spec.span}`)
  if (!(spec.start >= 0) || !(spec.start + spec.span <= track.length))
    errors.push(`${spec.id}: ${spec.start}+${spec.span} m leaves the ${track.length} m lap`)
  return [...errors, ...kind.validate(track, spec)]
}

function wrap(track: Track, distance: number) {
  const d = distance % track.length
  return d < 0 ? d + track.length : d
}

// The display pose of a car at a race distance, from the first piece whose
// pose answers. Resets `out`; leaves `frame` as the road frame elsewhere.
export function posePiece(track: Track, pieces: readonly PieceSpec[], distance: number, lateral: number,
                          speed: number, frame: TrackFrame, out: PiecePose): boolean {
  out.lift = out.pitch = out.compression = 0
  out.airborne = false
  const station = wrap(track, distance), lap = Math.floor(distance / track.length)
  for (const spec of pieces) {
    const pose = pieceKinds[spec.kind].pose
    if (pose?.(track, spec, station, lateral, speed, lap, frame, out)) return true
  }
  return false
}
