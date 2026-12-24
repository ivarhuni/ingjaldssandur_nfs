// What the lab can render in Node. Each sound lane adds its own file,
// scripts/sound-lab/subjects/<lane>.ts, with `export const subjects`. The
// folder is read at start, so no shared list needs an edit. Sounds built from
// Web Audio nodes go in scripts/sound-lab/scenes/<lane>.ts instead (scene.ts).
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { EngineUnit, Rolling } from './cycles'
import type { Stereo } from './signal'

interface Named {
  id: string
  // Which version this is. 'today' is the sound of release 1.4.0 and is only
  // the yardstick: its gates are printed and never fail a run.
  take: string
}

export interface EngineSubject extends Named {
  kind: 'engine'
  cylinders: number          // firings in one cycle
  idle: number; red: number  // crank rpm at the simulation's 900 and 7200
  twoStroke?: true           // one cycle is 360 degrees
  diesel?: true
  // boxer: crank order 1 or 3 stands out. even four: both stay well under.
  // vee: two cylinders and a gap, so the cycle itself is the deepest beat.
  beat: 'boxer' | 'even-four' | 'vee' | 'other'
  // render() takes the simulation's rpm, 900 to 7200, like today's worklet.
  create(rate: number): EngineUnit
}

export interface SurfaceSubject extends Named {
  kind: 'surface'
  // A tone between 620 and 900 Hz at 4 m/s of slip, in a range of its own, or never one.
  squeals: boolean | readonly [low: number, high: number]
  create(rate: number): {render(left: Float32Array, right: Float32Array, rolling: Rolling): void}
}

// One impact, launch, creature, room response or pass. take counts from 0.
export interface ShotSubject extends Named {
  kind: 'shot'
  takes?: number
  expect?: Expect
  render(rate: number, take: number): Stereo | Promise<Stereo>
}

export type Subject = EngineSubject | SurfaceSubject | ShotSubject

// Targets a single sound can set itself. Every one that is present is a gate.
export interface Expect {
  momentary?: readonly [low: number, high: number]   // LUFS, loudest 400 ms
  // Seconds in the mix. Compare the loudest 400 ms inside each interval.
  overBed?: {bed: readonly [number, number]; cue: readonly [number, number]; maxLU: number}
  integrated?: readonly [low: number, high: number]  // LUFS
  truePeak?: number                                  // dBTP at most
  takesBelow?: number                                // likeness of any take to the next, at most
  tone?: {low: number; high: number; prominence: number}    // dB over its surroundings, at least
  noTone?: {low: number; high: number; prominence: number}  // the same, at most
  quietBelow?: {hz: number; db: number}              // energy under hz against the whole, at most
  attack?: number                                    // seconds from 10 % to 90 % of the first rise, at least
  decay?: Readonly<Record<number, number>>           // Hz to RT60 in seconds, within 10 %
  doppler?: {speed: number; exaggeration?: number}   // first quarter against last quarter, within 3 %
}

export async function loadSubjects(extra: readonly string[] = []) {
  const folder = join(import.meta.dirname, 'subjects')
  const files = [...readdirSync(folder).filter(f => f.endsWith('.ts')).sort().map(f => join(folder, f)), ...extra]
  const all: Subject[] = []
  for (const file of files) {
    const module = await import(pathToFileURL(file).href) as {subjects?: readonly Subject[]}
    if (!module.subjects) throw new Error(file + ' exports no subjects')
    all.push(...module.subjects)
  }
  const seen = new Set<string>()
  for (const s of all) {
    const key = s.kind + ' ' + s.id + ' ' + s.take
    if (seen.has(key)) throw new Error('two subjects are called ' + key)
    seen.add(key)
  }
  return all
}
