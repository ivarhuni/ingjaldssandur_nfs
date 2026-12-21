// The music director and the scene player on the real audio graph. The test song
// is the game's own "Neonnóttin", at the level every song is trimmed to.
import { MusicDirector } from '../../../src/music-director'
import type { SceneBed, SceneCue, SceneRoom } from '../../../src/scene-cues'
import { renderSong } from '../../../src/scene-score'
import { SceneSound } from '../../../src/scene-sound'
import { coursePieces } from '../../../src/set-piece-director'
import { racingTracks } from '../../../src/tracks'
import { makeRace, type Kit, type Loose, type Scene } from '../scene'

function song(kit: Kit, into: AudioNode, seconds: number) {
  const {left, right} = renderSong('neon', seconds), buffer = kit.ctx.createBuffer(2, left.length, 32000)
  buffer.getChannelData(0).set(left); buffer.getChannelData(1).set(right)
  const source = new AudioBufferSourceNode(kit.ctx, {buffer})
  source.connect(into)
  source.start()
}
// The lab builds its studio without a user's click, so it hands over the director too.
async function desk(kit: Kit, music: number, sfx?: number) {
  const game = await kit.game({music, sfx, scene: 'menu'})
  game.director = new MusicDirector(kit.ctx, game.studio.music)
  return game
}

// Eighteen seconds with everything the race does to a song. With steady noise
// for a song the picture shows the filters themselves.
function plan(race: Loose, t: number) {
  const p = race.player, jump = plan.jump
  race.countdown = t < 3 ? 3 - t : 0
  race.time = Math.max(0, t - 3)
  p.speed = t < 3 ? 0 : 42
  // Along the straight, over the longest flight of the lap, and on.
  p.distance = t < 3 ? 0 : t < 8 ? 30 + (t - 3) * 20 : t < 11 ? jump - 30 + (t - 8) * 42 : t < 14.5 ? race.track.length * 2 + (t - 11) * 30 : race.track.length * 3 - 100
  race.drifting = t > 4 && t < 6
  race.driftTier = race.drifting ? 1 + Math.min(2, Math.floor((t - 4) / .65)) : 0
  race.miniTurbo = t > 6 && t < 7 ? 7 - t : 0
  race.impact = t > 7.2 && t < 7.5 ? .8 * Math.exp(-6 * (t - 7.2)) : 0
  if (t > 11 && race.lapTimes.length < 2) race.lapTimes.push(40, 40)
}
plan.jump = 0
async function course(kit: Kit, game: Loose, won: boolean) {
  const race = makeRace({rivals: true})
  race.track = {...racingTracks.find(t => t.id === 'brekka')!}
  plan.jump = coursePieces(race.track).filter(p => p.kind === 'air').sort((a, b) => b.span - a.span)[0].start
  Object.defineProperty(race, 'position', {get: () => won ? 1 : 3})
  race.countdown = 3
  game.director.expect(race)
  game.mode('race')
  kit.run((t, i) => {
    if (game.scene !== 'race') return
    plan(race, t)
    if (t >= 15) race.player.finished = 90
    game.director.update(i ? 1 / 60 : 0, race)
    if (t >= 15) game.mode('finish')
  })
}

type Eye = {x: number, y: number, z: number}
function film(cues: readonly SceneCue[], seconds: number, room: SceneRoom, bed?: SceneBed, eye: Eye | ((t:number) => Eye) = {x: 0, y: 0, z: 0}): Scene {
  const reed = cues.find(c => c.cue === 'reed'), hush = cues.find(c => c.cue === 'hush')
  const overBed = reed && hush ? {bed: [.5, hush.at], cue: [reed.at, reed.at + (reed.take === 1 ? 2.5 : 4)], maxLU: 6} as const : undefined
  return {seconds, expect: {truePeak: -1, overBed}, play: async kit => {
    const game = await kit.game({music: .4, scene: 'silent'}), s = game.studio
    s.master.gain.value = .7; s.music.gain.value = 1
    game.scene = 'race'
    game.mix()
    game.songLevel = undefined
    game.score?.stop(true)
    game.mixScore = () => {}
    const scene = new SceneSound(kit.ctx, s.roadLevel, s.music, cues, bed, seconds, room)
    kit.run(t => scene.frame(t, {eye: typeof eye === 'function' ? eye(t) : eye, rightX: 1, rightZ: 0}))
  }}
}

const scenes: Record<string, Scene> = {
  // Nothing happens: the song through the director less the song itself.
  'music-idle': {seconds: 3, expect: {truePeak: -100}, play: kit => {
    const out = new GainNode(kit.ctx), against = new GainNode(kit.ctx, {gain: -1}), director = new MusicDirector(kit.ctx, out)
    const noise = new AudioBufferSourceNode(kit.ctx, {buffer: (() => {
      const b = kit.ctx.createBuffer(2, kit.rate * 3, kit.rate)
      for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = Math.random() - .5 }
      return b
    })()})
    noise.connect(director.input); noise.connect(against).connect(out)
    out.connect(kit.ctx.destination)
    noise.start()
  }},
  'music-filters': {seconds: 18.5, expect: {truePeak: -1}, play: async kit => {
    const game = await desk(kit, .65, 0), s = game.studio
    const steady = new AudioBufferSourceNode(kit.ctx, {buffer: s.noise, loop: true}), level = new GainNode(kit.ctx, {gain: .2})
    steady.connect(level).connect(game.director.input)
    steady.start()
    game.mixScore = () => {}
    game.score?.stop(true); game.score = undefined
    await course(kit, game, true)
  }},
  'music-race': {seconds: 18.5, expect: {truePeak: -1}, play: async kit => {
    const game = await desk(kit, .4)
    song(kit, game.director.input, 18.5)
    game.mixScore = () => {}
    game.score?.stop(true); game.score = undefined
    await course(kit, game, true)
  }},
  // The whole race with its engines, the generated score standing in for a song.
  'music-mix': {seconds: 18.5, meterLimiter: true, expect: {truePeak: -1}, play: async kit => {
    const game = await desk(kit, .4), race = makeRace({rivals: true, festival: true})
    race.track = {...racingTracks.find(t => t.id === 'brekka')!}
    plan.jump = coursePieces(race.track).filter(p => p.kind === 'air').sort((a, b) => b.span - a.span)[0].start
    race.countdown = 3
    song(kit, game.director.input, 18.5)
    game.mixScore = () => {}
    game.score?.stop(true); game.score = undefined
    game.prepareRace(race)
    game.mode('race')
    Object.defineProperty(race, 'position', {get: () => 1})
    kit.run((t, i) => {
      if (game.scene !== 'race') return
      plan(race, t)
      race.throttle = t < 3 ? .3 : 1
      race.rpm = t < 3 ? 1800 : 4200 + 1500 * Math.sin(t * 2)
      race.gear = t < 3 ? 1 : 4
      race.racers.forEach((other: Loose, n: number) => { if (other !== race.player) { other.distance = race.player.distance + (n - 3) * 9; other.speed = race.player.speed; other.lateral = n % 2 ? 2.4 : -2.4 } })
      if (t >= 15) race.player.finished = 90
      game.update(i ? 1 / 60 : 0, race)
      if (t >= 15) { game.mode('finish'); game.ui('success') }
    })
  }},
  // Chapter 7, opening: "Vaktin" from 12 s to 38 s, without the spoken lines.
  'film-vaktin': film([
    {at: 0, cue: 'wind', until: 25.6, gain: .7, room: 'valley'}, {at: 0, cue: 'surf', until: 25.6, gain: .3},
    {at: 5, cue: 'hush', until: 6.2},
    {at: 6.2, cue: 'reed', take: 1, room: 'cabin', gain: .45},
    {at: 13.5, cue: 'windows'}, {at: 15.7, cue: 'key'}, {at: 19.6, cue: 'button'},
    {at: 20.8, cue: 'ghost', pos: [-60, 6, -70]}, {at: 23.3, cue: 'beep', pos: [40, 0, 0], room: 'valley'},
  ], 26, 'cabin', {name: 'night', steps: [{t: 0, level: 1, wall: 9000, lag: .4}]}),
  // Chapter 7, ending: "Hver ertu?" from 6 s to 20 s. No ghost or resolution here.
  'film-hver-ertu': film([
    {at: 0, cue: 'wind', until: 13.6}, {at: 2, cue: 'hush', until: 3.2},
    {at: 3.2, cue: 'reed', take: 2, room: 'valley', gain: .45}, {at: 7.2, cue: 'sheet', until: 9.2, gain: .3}, {at: 9.2, cue: 'cloth', gain: .3},
    {at: 10, cue: 'crunch', pos: [3, 0, -5]}, {at: 11, cue: 'bleat', pos: [3, 0, -5]}, {at: 12.2, cue: 'button'},
  ], 14, 'valley', {name: 'night', steps: [{t: 0, level: .7, wall: 9000, lag: .4}]}),
  // Chapter 10: the last approach, then the flag and the answering band at Sæból.
  'film-finish': film([
    {at: 0, cue: 'surf', until: 9.6}, {at: .3, cue: 'ghost-home', pos: [-37, 5, -68]},
    {at: 4, cue: 'solved'}, {at: 4, cue: 'cloth'}, {at: 4.1, cue: 'cheer', pos: [4, 0, -40], until: 9.5},
  ], 10, 'valley', undefined, t => ({x: 0, y: 1.5, z: -10 * t})),
  // "Í fyrra" as the cutscene lane wrote it.
  'film-i-fyrra': film([
    {at: .1, cue: 'hiss', until: 1.3, gain: .5}, {at: 1.2, cue: 'ident', gain: .8}, {at: 3.5, cue: 'cheer', until: 11, gain: .9}, {at: 4.1, cue: 'key'},
    {at: 7.13, cue: 'start', pos: [-689, 37, -751], pitch: .62, gain: .7, until: 15.4}, {at: 7.53, cue: 'start', pos: [-689, 37, -755.5], pitch: .9, gain: .7, until: 15.4},
    {at: 7.93, cue: 'start', pos: [-689, 37, -760], pitch: 1.1, gain: .7, until: 15.4}, {at: 8.33, cue: 'start', pos: [-689, 37, -764], pitch: 1.25, gain: .7, until: 15.4},
    {at: 8.78, cue: 'start', pos: [-689, 37, -769], pitch: 1, gain: .8, until: 15.5}, {at: 12.65, cue: 'jacket', gain: .3},
    {at: 15.02, cue: 'cloth'}, {at: 15.35, cue: 'launch', gain: 1.7, until: 20}, {at: 16.1, cue: 'cheer', until: 18, gain: 1.3},
  ], 20, 'yard', {name: 'neon', steps: [
    {t: 0, level: 0, wall: 900, lag: .01}, {t: 1.2, level: .5, wall: 1800, lag: .5}, {t: 3.5, level: .62, wall: 2600, lag: .3},
    {t: 7.5, level: .42, wall: 700, lag: .4}, {t: 11, level: .36, wall: 320, lag: .08}, {t: 14.6, level: .16, wall: 320, lag: .1},
    {t: 15.02, level: 1, wall: 16000, lag: .04}, {t: 18.8, level: .85, wall: 16000, lag: .4},
  ]}, {x: -686, y: 38, z: -760}),
}
export { scenes }
