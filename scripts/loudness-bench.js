// Browser half of scripts/check-loudness.mjs. Renders the real mixer (Studio,
// Soundtrack, RaceFoley, the impact kit and the song trims) offline at 48 kHz
// and returns interleaved PCM for the Node half to meter with ffmpeg.
import { BenchStudio as Studio, Soundtrack, engineSpec } from '../src/audio'
import { RaceFoley } from '../src/racing-foley'
import { songTrim, songTrimDb } from '../src/music-loudness'
import { soundtrack } from '../src/soundtrack-list'
import { measureLoudness } from '../src/loudness'
import { ArenaAudio } from '../src/arena-audio'

const rate = 48000
const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
const toBase64 = f => { const u = new Uint8Array(f.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const race = () => ({gear:3, drifting:false, player:{car:{id:'cx30', topSpeed:190}, lateral:0, distance:100, speed:30},
  items:{playerIndex:0, states:[{warning:0}], shots:[], events:[]}, racers:[{finished:null}]})

// Events at t = 6 s, through the same calls the game makes.
const events = {
  // RaceFoley's collision branch: bed dip, music duck by force, then the contact with its layered crash.
  crash_max: (game, s, t) => { s.duckMusic(t, 5, .1, .5); foley(s).contact(t, 'car', 1, 0) },
  crash_mid: (game, s, t) => { s.duckMusic(t, 5 * Math.sqrt(.25), .1, .5); foley(s).contact(t, 'car', .5, 0) },
  // StuntSound's landing at full weight (layered part and its duck).
  landing: (game, s, t) => { s.duckMusic(t, 5, .1, .5); s.impact(s.booms, t, 'landing', 1) },
  ringout_boom: game => game.trick('out', 1, 0),
  boom: game => game.playImpact('boom', 1),
  // Kassaveisla through its own mapping: a full stack toppling and a blast
  // beside the player, with their material accents.
  town_topple: game => arenaEvent(game, 'topple', 12),
  town_blast: game => arenaEvent(game, 'blast', 10),
  pileup: (game, s, t) => { for (const [dt, k] of [[0, 'boom'], [.06, 'crash'], [.12, 'boom'], [.2, 'crash'], [.3, 'boom']]) s.impact(s.booms, t + dt, k, 1) },
}
function arenaEvent(game, event, size) {
  const audio = new ArenaAudio((kind, intensity, position, mix) => game.playImpact(kind, intensity, position, mix),
    (kind, level, pan) => game.town(kind, level, pan))
  // The player's own stack or blast, beside the car.
  if (!audio.hear(event, 0, 2, size, 0, {x:0, z:0, azimuth:0}, true)) throw Error(event + ' was not heard')
}
function foley(s) {
  const out = s.bus(s.roadLevel), bed = s.bus(out)
  return new RaceFoley(s, out, race(), true, false, false, bed.gain, engineSpec('cx30'),
    (t, kind, intensity, pan) => s.impact(s.booms, t, kind, intensity, {pan}))
}

async function render({song, id, faders, scene = 'race', event}) {
  const ctx = new OfflineAudioContext(2, 14 * rate, rate)
  let now = 0
  Object.defineProperty(ctx, 'currentTime', {get:() => now})
  const game = new Soundtrack()
  game.mode(scene)
  const s = game.studio = new Studio(ctx)
  if (!await s.limiter) throw Error("master limiter did not load")
  if (!await s.impacts.ready) throw Error('impact kit did not bake')
  game.settings(...faders)
  // The fallback score only plays without songs. Keep it out of the measurement.
  if (game.score) { clearInterval(game.score.timer); game.score.volume.disconnect(); game.score = undefined }
  if (song) {
    const pcm = new Float32Array(fromBase64(song).buffer), frames = pcm.length / 2
    const buffer = ctx.createBuffer(2, frames, rate)
    for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < frames; i++) d[i] = pcm[2 * i + c] }
    // music-player.ts localStream: the stream's trim, then the music bus.
    const source = new AudioBufferSourceNode(ctx, {buffer})
    source.connect(new GainNode(ctx, {gain:songTrim(soundtrack.find(t => t.id === id))})).connect(s.music)
    source.start(0)
  }
  if (event) { now = 6; events[event](game, s, 6); now = 0 }
  const out = await ctx.startRendering()
  const L = out.getChannelData(0), R = out.getChannelData(1), pcm = new Float32Array(L.length * 2)
  for (let i = 0; i < L.length; i++) { pcm[2 * i] = L[i]; pcm[2 * i + 1] = R[i] }
  return toBase64(pcm)
}

// One render or one import measurement per call keeps each message small.
window.bench = {
  render,
  async measure(bytes) {
    const lufs = await measureLoudness(new Blob([fromBase64(bytes)]))
    return {lufs, trimDb:songTrimDb({lufs})}
  },
}
