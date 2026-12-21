// The scene sounds, the stings, the ghost and the race's own band, as a new
// player hears them: 4.5 dB under the strips, which the effects fader takes.
import { ghosts } from '../../../src/ghost-voice'
import type { SceneCueName, SceneRoom } from '../../../src/scene-cues'
import { faderLoss, recipes, renderScene, type CueShape } from '../../../src/scene-foley'
import { renderRace, renderSong, type RaceCue, type Sounding } from '../../../src/scene-score'
import { amp, stripRate } from '../../../src/strip'
import type { Stereo } from '../signal'
import type { Expect, ShotSubject } from '../subjects'

const heard = ({left, right}: Sounding, decibels: number): Stereo =>
  ({left: left.map(v => v * amp(decibels)), right: right.map(v => v * amp(decibels)), rate: stripRate})
// Takes of one thing are related, so only a copy fails.
const alike = .985

function cue(name: Exclude<SceneCueName, 'hush'>, shape: CueShape = {}, id: string = name): ShotSubject {
  const {lufs, varied} = recipes[name], ghost = name in ghosts
  const expect: Expect = {
    // Clicks and knocks meet their peak first and may stay under their level.
    momentary: [lufs - 6, lufs + .4], truePeak: -1,
    ...(varied ? {takesBelow: alike} : {}),
    ...(ghost ? {attack: .12, quietBelow: {hz: 150, db: -26}} : {}),
  }
  return {kind: 'shot', id: 'score-' + id, take: 'next', takes: varied ? 6 : 1, expect,
    render: (_, take) => heard(renderScene(name, varied ? {take: take + 1, ...shape} : shape), -faderLoss)}
}
const inRoom = (name: Exclude<SceneCueName, 'hush'>, room: SceneRoom) => cue(name, {room}, name + '-' + room)

// The music fader of a new player takes 11 dB off a song (src/mix-bus.ts).
const band = (name: RaceCue): ShotSubject => ({kind: 'shot', id: 'score-race-' + name, take: 'next', expect: {truePeak: 0},
  render: () => heard(renderRace(name), 0)})
const bed = (name: 'neon' | 'spring' | 'night' | 'plan', lufs: number): ShotSubject => ({kind: 'shot', id: 'score-bed-' + name, take: 'next',
  expect: {momentary: [lufs - .6, lufs + .6], truePeak: 0}, render: () => heard(renderSong(name, 20), 0)})

export const subjects: readonly ShotSubject[] = [
  ...(Object.keys(recipes) as Exclude<SceneCueName, 'hush'>[]).map(name => cue(name)),
  cue('reed', {take: 1, room: 'cabin'}, 'reed-vaktin'), cue('reed', {take: 2, room: 'valley'}, 'reed-hver-ertu'),
  cue('start', {car: 'massey'}, 'start-massey'), cue('start', {car: 'lancer'}, 'start-lancer'),
  inRoom('boots', 'barn'), inRoom('door', 'cabin'), inRoom('thunk', 'tunnel'),
  ...(['riser', 'kick', 'fill', 'fanfare'] as const).map(band),
  bed('neon', -10.5), bed('spring', -20), bed('night', -22), bed('plan', -16.5),
]