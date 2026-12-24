import type { BedName, SceneRoom } from './scene-cues'
import { bottle, brass, click, cymbal, dice, drum, Filter, fold, hat, loud, midi, place, pluck, ring, rush, snare, soft, Strip, stripRate, tau, tone,
  type Place } from './strip'

// One small band for the whole valley: a langspil with its two drones, a pair
// of low horns, a bass drum and a bottle. It plays the stings of the scenes,
// the music under them and the race's own four moments (src/music-director.ts).
export interface Shape {
  /** 1 as built. */
  pitch:number
  /** How long the scene holds it, when it does. */
  seconds?:number
  take:number
  notes?:readonly number[]
  car?:string
}
export interface Recipe {
  /** Loudest 400 ms with the faders of a new player, in LUFS. */
  lufs:number
  /** Highest peak of the finished strip. Short knocks meet this first. */
  peak?:number
  /** The sound's own place. Without one it is where the scene is. */
  room?:SceneRoom|'stage'|'none'
  /** Seconds of one turn. It comes round until the scene lets go. */
  loop?:number
  /** It comes back in another of its takes. */
  varied?:true
  /** It ends by itself after the seconds it is asked for, and no scene needs to let it go. whole: the room's tail is inside them. */
  ends?:'dry'|'whole'
  /** Seconds a held sound takes to come up. */
  rise?:number
  /** A placed sound has lost half its level this many metres away. */
  reach?:number
  make(shape:Shape):Strip
}

export const rooms:Readonly<Record<SceneRoom|'stage', Place>> = {
  // The open valley: three slopes answer, then a long dark tail.
  valley:{low:2.2, high:.9, size:1.9, wet:-9, dark:3000, early:[[.118, .5, -.5], [.262, .36, .6], [.431, .24, -.2]]},
  yard:{low:.5, high:.3, size:1.1, wet:-15, dark:6000, early:[[.019, .5, -.6], [.034, .4, .6]]},
  barn:{low:.55, high:.22, size:.8, wet:-8, dark:4200, early:[[.012, .5, -.4], [.021, .4, .5]]},
  hall:{low:.8, high:.4, size:1.2, wet:-9, dark:5200, early:[[.017, .5, -.5], [.029, .45, .5], [.052, .3, 0]]},
  cabin:{low:.09, high:.04, size:.16, wet:-6, dark:3800, early:[[.003, .6, -.3], [.006, .5, .4]]},
  tunnel:{low:1.7, high:.9, size:1.5, wet:-4, dark:3600, early:Array.from({length:8}, (_, i) => [.023 * (i + 1), .75 ** i, i % 2 ? .6 : -.6] as const)},
  stage:{low:1.2, high:.7, size:1.5, wet:-12, dark:5200, early:[[.023, .3, -.6], [.037, .25, .6]]},
}

/** The string with its drones behind it. */
function langspil(s:Strip, t:number, note:number, gain:number, {drones = .42, ring: t60 = 1.8, bright = .66, seed = 0} = {}) {
  pluck(s, t, midi(note), gain, {ring:t60, bright, seed:seed + note})
  // Its wooden box answers every pluck.
  ring(s, t, [[212, .5, .09], [436, .4, .06], [790, .2, .04]], gain * .16)
  if (!drones) return
  pluck(s, t + .011, midi(50), gain * drones, {ring:t60 * 1.2, bright:.42, seed:seed + 9})
  pluck(s, t + .019, midi(57), gain * drones * .8, {ring:t60 * 1.2, bright:.42, seed:seed + 8})
}

// The walking-in-a-row tune: four bars that end on a question. A zero is the
// open string, muted, so the sixteenths never stop.
const walk = [
  62, 0, 69, 0, 65, 62, 0, 69, 67, 0, 65, 0, 62, 60, 62, 0,
  62, 0, 69, 0, 65, 62, 0, 69, 71, 0, 69, 0, 67, 65, 64, 0,
  60, 0, 67, 0, 64, 60, 0, 67, 69, 0, 67, 0, 64, 62, 60, 0,
  57, 0, 64, 0, 61, 57, 0, 64, 69, 0, 67, 0, 64, 61, 64, 0,
]
const walkBass = [[38, 45], [38, 45], [36, 43], [33, 40]]
function walking(chase:boolean) {
  const d = 15 / (chase ? 132 : 112), n = 64, s = new Strip(n * d + 1.2)
  let last = 62
  for (let i = 0; i < n; i++) {
    const t = i * d, bar = walkBass[i >> 4], beat = i % 16, note = walk[i]
    if (note) last = note
    // In the chase every note is said twice.
    if (note || chase) pluck(s, t, midi(chase ? last : note), note ? .5 : .34, {ring:chase ? .5 : .8, bright:.72, seed:i % 5 + last})
    else pluck(s, t, midi(50), .12, {ring:.16, bright:.4, seed:i % 3})
    if (beat % 4 === 2) for (const b of bar) brass(s, t, b, d * (chase ? 1.1 : 1.5), chase ? .2 : .24, .8)
    if (chase) {
      if (beat % 8 === 0 || beat === 6 || beat === 11) drum(s, t, .62, {from:150, to:52, length:.28})
      if (beat % 8 === 4) snare(s, t, .34, i)
      hat(s, t, beat % 4 === 2 ? .1 : .05, .04, i)
      if (i === 0) cymbal(s, t, .14, 1.2)
    } else {
      if (beat % 8 === 0) drum(s, t, .6, {from:132, to:55, length:.4})
      // Boots on boards, on the other beats.
      if (beat % 8 === 4) { ring(s, t, [[178, .6, .07], [402, .4, .04]], .3); rush(s, t, .05, {from:1700, gain:.16, seed:i, env:u => (1 - u) ** 3}) }
      if (beat === 14 && i > 48) drum(s, t, .34, {from:170, to:90, length:.2})
    }
  }
  return s
}

export const stings = {
  call:{lufs:-19, room:'stage', make() { // D, A, B over the drones: somebody needs us.
    const s = new Strip(2.5)
    for (const [t, note] of [[0, 62], [.36, 69], [.74, 71]] as const) langspil(s, t, note, .5)
    brass(s, .74, 50, 1.15, .13, .5)
    brass(s, .74, 57, 1.1, .1, .5)
    drum(s, .74, .62)
    return s
  }},
  title:{lufs:-16, room:'valley', make() { // One blow, and the mountain says it back.
    const s = new Strip(2.9)
    drum(s, 0, .85, {from:170, to:50, length:.8})
    drum(s, .028, .3, {from:120, to:62, length:.4, snap:.9})
    for (const [note, gain] of [[38, .3], [45, .24], [50, .16]] as const) brass(s, .008, note, 1.15, gain, .95)
    langspil(s, .004, 62, .42, {bright:.85})
    click(s, .002, .3, 1900)
    // The answer belongs to the fell: late, dull, once.
    const far = new Strip(1.1)
    drum(far, 0, .5, {from:104, to:48, length:.7, snap:0})
    brass(far, .01, 38, .5, .12, .1)
    return s.mix(far.data, 1.75, .3)
  }},
  clue:{lufs:-20, room:'stage', make() {
    const s = new Strip(1.7)
    bottle(s, 0, midi(76), .42, .34)
    bottle(s, .2, midi(83), .7, .36)
    langspil(s, .52, 62, .34, {drones:.2, ring:1.1})
    return s
  }},
  // Something is out there: a bowed string, and a heart that forgets every fourth beat.
  lurk:{lufs:-30, room:'stage', rise:1.2, loop:8 * 60 / 54, make() {
    const beat = 60 / 54, whole = 8 * beat, s = new Strip(whole + 1.4)
    tone(s, 0, whole + 1.2, {hz:midi(38), gain:.14, voice:'flute', attack:1.2, release:1.2, pair:7, vibrato:4,
      open:(_, age) => .16 + .14 * Math.sin(tau * age / whole - 1)})
    tone(s, whole * .45, whole * .4, {hz:midi(45), gain:.05, voice:'flute', attack:1.1, release:1.3, pair:5, open:.1})
    for (let i = 0; i < 8; i++) if (i % 4 !== 3) {
      drum(s, i * beat, .5, {from:92, to:64, length:.34, snap:.06})
      drum(s, i * beat + .24, .28, {from:84, to:62, length:.3, snap:.03})
    }
    return s
  }},
  plan:{lufs:-22, room:'stage', loop:64 * 15 / 112, make:() => walking(false)},
  chase:{lufs:-20, room:'stage', loop:64 * 15 / 132, make:() => walking(true)},
  button:{lufs:-21, room:'stage', make() { // Two steps down. Then the bottle, late.
    const s = new Strip(1.2)
    brass(s, 0, 45, .17, .5, .9)
    brass(s, .2, 38, .3, .55, .9)
    // A cork: the air lets go, then the neck rings upward.
    rush(s, .69, .02, {from:1600, gain:.5, env:u => (1 - u) ** 2})
    let phase = 0
    s.add(.69, .09, (age, u) => { phase += (520 + 420 * u) / s.rate; return .7 * Math.sin(tau * phase) * (1 - u) ** 1.6 * Math.min(1, age * 900) })
    return s
  }},
  // The ghost's three notes in D major, with everyone playing. The last one slides home.
  solved:{lufs:-17, room:'stage', make() {
    const s = new Strip(5)
    const home = (age:number) => midi(68) * 2 ** (soft(age / .42) / 12)
    for (const [t, note, length] of [[0, 62, .7], [.7, 69, 1.1]] as const) {
      langspil(s, t, note, .5)
      brass(s, t, note - 12, length * .96, .2, .7)
      tone(s, t, length, {hz:midi(note), gain:.08, voice:'flute', attack:.08, release:.14, vibrato:14, open:.2})
      drum(s, t, .6)
    }
    tone(s, 1.8, 2.6, {hz:home, gain:.22, voice:'brass', attack:.05, release:.6, vibrato:10, open:(u, age) => .25 + .4 * Math.min(1, age * 2) * (1 - u)})
    tone(s, 1.8, 2.6, {hz:age => 2 * home(age), gain:.07, voice:'flute', attack:.1, release:.7, vibrato:16, open:.25})
    for (const [note, gain] of [[38, .2], [45, .15], [50, .12], [54, .12], [57, .1]] as const) brass(s, 2.22, note, 2.1, gain, .6)
    for (const t of [1.8, 2.22]) drum(s, t, .62)
    for (const [i, note] of [62, 66, 69, 74, 78, 81].entries()) langspil(s, 2.22 + i * .105, note, .34, {drones:i ? 0 : .5, ring:2.2})
    cymbal(s, 2.22, .1, 2)
    return s
  }},
  ident:{lufs:-23, room:'stage', make({notes = [62, 69, 74]}) { // Mummi's guitar: three notes and the name.
    const s = new Strip(2.6)
    for (const [i, note] of notes.entries()) strum(s, i * .2, [note], .5)
    return s
  }},
  jingle:{lufs:-22, room:'stage', make({notes = [62, 66, 69, 74]}) { // A place says its name on the radio.
    const s = new Strip(.17 * notes.length + 1.6)
    for (const [i, note] of notes.entries()) {
      const last = i === notes.length - 1
      pluck(s, i * .17, midi(note), .4, {ring:last ? 1.7 : .8, bright:.75, seed:note})
      bottle(s, i * .17, midi(note), last ? .8 : .26, .13)
    }
    return s
  }},
  // Kolla's song: the guide's eight notes of the bonfire page, strummed slowly.
  strum:{lufs:-23, room:'stage', ends:'dry', make({seconds = 4.6, notes = [67, 71, 74, 71, 76, 74, 71, 67]}) {
    const s = new Strip(seconds + 1.2), step = seconds / (notes.length + .8)
    const under:Record<number, readonly number[]> = {67:[55, 59, 62], 71:[55, 59, 62], 74:[50, 57, 62], 76:[48, 55, 64]}
    for (const [i, note] of notes.entries()) {
      // The hand lies on the strings of the chord: one of them is in every chord, and it would sing on under the whole song.
      if (i % 2 === 0) strum(s, i * step, under[note] ?? [55, 59, 62], .22, .55)
      strum(s, i * step + .035, [note], .46)
      if (i % 2) strum(s, i * step + step * .5, (under[note] ?? [55, 59, 62]).slice(1), .12, .55)
    }
    return s
  }},
  pluck:{lufs:-24, room:'stage', make({notes = [62], pitch}) {
    const s = new Strip(1.4 + .03 * notes.length)
    for (const [i, note] of notes.entries()) langspil(s, i * .03, note + 12 * Math.log2(pitch), .5, {drones:.24, ring:1.2})
    return s
  }},
  drum:{lufs:-21, room:'stage', make({pitch}) {
    const s = new Strip(.9)
    drum(s, 0, .8, {from:150 * pitch, to:56 * pitch, length:.6})
    return s
  }},
} satisfies Record<string, Recipe>

function strum(s:Strip, t:number, notes:readonly number[], gain:number, long = 1.5) {
  for (const [i, note] of notes.entries()) {
    pluck(s, t + i * .014, midi(note), gain, {ring:long, bright:.45, seed:note, pick:.23})
    pluck(s, t + i * .014 + .003, midi(note) * 1.0025, gain * .45, {ring:long - .2, bright:.4, seed:note + 1, pick:.31})
  }
  ring(s, t, [[104, .5, .12], [203, .4, .09], [398, .2, .05]], gain * .12)
}

// ---------------------------------------------------------------- music under a scene

// "Neonnóttin": eight bars at 120, a low string riff in D with a tune on top
// once the wall comes down. Bars fall on the odd seconds, so a flag at 15.02 s
// drops on a downbeat.
const neonRoots = [38, 38, 41, 43, 38, 45, 34, 36], neonRiff = [0, 3, 6, 8, 11, 14]
const neonTune = [0,74,3, 3,77,3, 6,76,2, 8,74,4, 12,69,4, 16,72,3, 19,74,3, 22,77,2, 24,79,6, 30,77,2,
  32,81,4, 36,79,2, 38,77,4, 42,74,2, 44,76,4, 48,74,3, 51,72,3, 54,71,2, 56,74,8,
  64,74,3, 67,77,3, 70,81,2, 72,82,4, 76,81,4, 80,79,3, 83,76,3, 86,73,2, 88,76,6, 94,74,2,
  96,77,4, 100,74,2, 102,70,4, 106,72,2, 108,74,4, 112,76,3, 115,72,3, 118,79,2, 120,74,8]
const neonDrop = 14.9
function neon(seconds:number) {
  const s = new Strip(seconds), low = new Strip(seconds), drive = new Strip(seconds), keys = new Strip(seconds), d = .125, lead = 1
  for (let i = 0; lead + i * d < seconds; i++) {
    const t = lead + i * d, beat = i % 16, bar = (i >> 4) % 8, root = neonRoots[bar], full = t > neonDrop
    if (neonRiff.includes(beat)) {
      const length = d * (beat === 14 ? 2 : 2.7)
      for (const [note, gain] of [[root + 12, .4], [root + 19, .3], ...(beat % 8 ? [] : [[root + 24, .2]])])
        tone(drive, t, length, {hz:midi(note), gain, voice:'bow', attack:.006, release:.03, open:.9, pair:9, env:(_, age) => Math.exp(-age * 2.2)})
    }
    if (beat % 2 === 0) tone(low, t, d * 1.8, {hz:midi(root), gain:.36, voice:'reed', attack:.006, release:.03, open:(_, age) => .7 * Math.exp(-age * 9), pair:0})
    if (beat === 0 || beat === 6 || beat === 8 || beat === (bar % 2 ? 11 : 10)) drum(low, t, .72, {from:165, to:50, length:.3, snap:.5})
    if (beat === 4 || beat === 12) snare(s, t, full ? .42 : .34, i)
    hat(s, t, (beat % 4 === 2 ? .12 : .06) * (full ? 1.3 : 1), beat % 4 === 2 ? .07 : .035, i)
    if (beat === 0 && full && bar % 4 === 3) cymbal(s, t, .22, 1.6)
  }
  for (let pass = 0; lead + pass * 16 < seconds; pass++) for (let i = 0; i < neonTune.length; i += 3) {
    const t = lead + pass * 16 + neonTune[i] * d, note = neonTune[i + 1], length = neonTune[i + 2] * d
    if (t >= seconds) break
    // The tune hums along on one string. When the wall falls, the horns sing it.
    const sing = t > neonDrop
    pluck(keys, t, midi(note), sing ? .4 : .26, {ring:length * 1.5 + .4, bright:.75, seed:note})
    if (sing) {
      tone(keys, t, length * .95, {hz:midi(note - 12), gain:.2, voice:'brass', attack:.02, release:.05, open:.75, vibrato:8, pair:8})
      tone(keys, t, length * .95, {hz:midi(note), gain:.1, voice:'reed', attack:.02, release:.05, open:.5, vibrato:10, pair:12})
    }
  }
  // The amplifier: shape it, then a cabinet that stops at 3.4 kHz.
  const cabinet = new Filter(3400, .8), feet = new Filter(95, .7)
  const {data} = s
  for (let i = 0; i < data.length; i++) {
    const string = feet.tick(cabinet.tick(Math.tanh(drive.data[i] * 2.6)).low).high
    data[i] = Math.tanh(.95 * (data[i] + .85 * low.data[i] + .34 * string + keys.data[i]))
  }
  return s
}
// A string now and then over a bowed drone: a morning, or a night.
function quiet(seconds:number, morning:boolean) {
  const s = new Strip(seconds), notes = morning ? [62, 66, 69, 74, 71, 69, 78, 74] : [62, 57, 65, 64, 62, 69, 65, 57], draw = dice(morning ? 31 : 32)
  tone(s, 0, seconds, {hz:midi(50), gain:.06, voice:'bow', attack:1.6, release:1.4, open:(_, age) => .12 + .1 * Math.sin(age * .7), vibrato:5})
  tone(s, 0, seconds, {hz:midi(57), gain:.045, voice:'bow', attack:2, release:1.4, open:(_, age) => .1 + .08 * Math.sin(age * .53 + 2), vibrato:5})
  for (let i = 0, t = .3; t < seconds - .4; i++) {
    langspil(s, t, notes[i % notes.length], .3 + .06 * draw(), {drones:i % 4 ? 0 : .3, ring:2.6, bright:morning ? .6 : .4, seed:i})
    t += (morning ? .82 : 1.5) * (i % 4 === 3 ? 1.6 : 1) * (1 + .03 * draw())
  }
  return s
}

// A scene's music at the level of a song on the radio, for the music fader.
export const bedLufs = -10.5
const bedLevel:Readonly<Record<BedName, number>> = {neon:bedLufs, plan:-16.5, spring:-20, night:-22}
export interface Sounding { left:Float32Array, right:Float32Array, loop?:number }
export function renderSong(name:BedName, seconds:number):Sounding {
  if (name === 'plan') {
    const turn = stings.plan.loop, {left, right} = place(stings.plan.make(), rooms.stage, 1)
    const sound = {left:fold(left, turn), right:fold(right, turn), loop:turn}
    loud([sound.left, sound.right], bedLevel.plan)
    return sound
  }
  const s = name === 'neon' ? neon(seconds) : quiet(seconds, name === 'spring'), n = s.data.length
  let {left, right} = place(s, name === 'neon' ? {...rooms.stage, wet:-16} : rooms.stage, 0)
  left = left.subarray(0, n); right = right.subarray(0, n)
  // It closes at the last frame, where the scene's own sound takes over.
  const close = Math.round(.05 * stripRate)
  for (let i = 0; i < close && i < n; i++) { left[n - 1 - i] *= i / close; right[n - 1 - i] *= i / close }
  loud([left, right], bedLevel[name], .97)
  return {left, right}
}

// ---------------------------------------------------------------- the race's own moments

// They join the song after its filters, so they are set against a song at its
// reference level. beat is the song's own beat in seconds when it is known.
export type RaceCue = 'riser'|'kick'|'fill'|'fanfare'
export const riserSeconds = 1.2, fanfareSeconds = 2.6, plainBeat = .375
const raceLufs:Readonly<Record<RaceCue, number>> = {riser:-13.5, kick:-14, fill:-9.5, fanfare:-8.5}
export function renderRace(cue:RaceCue, beat = plainBeat):Sounding {
  const make:Record<RaceCue, () => Strip> = {
    riser() { // The wall leans. The last step is the light turning green.
      const s = new Strip(riserSeconds)
      rush(s, 0, riserSeconds, {from:260, to:5200, q:1.6, gain:.7, env:u => u ** 2.1})
      tone(s, 0, riserSeconds, {hz:age => midi(38) * 2 ** (2 * (age / riserSeconds) ** 1.6), gain:.4, voice:'bow', attack:.3, release:.02, open:u => u, pair:14, env:u => .2 + .8 * u ** 1.5})
      for (let i = 0; i < 16; i++) snare(s, riserSeconds * (i / 16) ** .82, .05 + .22 * (i / 16) ** 2, i)
      return s.shape((x, t) => x * Math.min(1, (riserSeconds - t) / .025))
    },
    kick() {
      const s = new Strip(.5)
      drum(s, 0, .9, {from:128, to:50, length:.42, snap:.22})
      return s
    },
    fill() { // Four beats, hands down the drums, and the line is crossed.
      const s = new Strip(beat * 4 + 1.3), d = beat / 4
      for (let i = 0; i < 16; i++) {
        const t = i * d, hand = 'S.SSHH.HMM.MLSSS'[i]
        if (hand === 'S') snare(s, t, .34 + .016 * i, i)
        else if (hand !== '.') {
          const hz = hand === 'H' ? 172 : hand === 'M' ? 124 : 92
          drum(s, t, .72, {from:hz * 1.7, to:hz, length:.34, snap:.6})
        }
        if (i % 4 === 0) drum(s, t, .62, {from:150, to:52, length:.26, snap:.3})
      }
      drum(s, beat * 4, .95, {from:170, to:48, length:.5})
      cymbal(s, beat * 4, .3, 1.2)
      return s
    },
    fanfare() { // Three quick steps up, a look back, and home in D.
      const s = new Strip(fanfareSeconds + .6)
      const step = (t:number, length:number, notes:readonly number[], gain:number) => {
        for (const note of notes) brass(s, t, note, length, gain, .95)
      }
      step(0, .13, [57, 69], .24); step(.15, .13, [57, 69], .24); step(.3, .13, [59, 71], .26)
      step(.45, .56, [50, 57, 66, 74], .26)
      step(1.05, .17, [55, 59, 71], .25); step(1.25, .17, [55, 61, 73], .26)
      step(1.45, 1.3, [38, 50, 57, 66, 69, 78], .24)
      for (const [i, t] of [.45, 1.05, 1.25, 1.45].entries()) drum(s, t, i % 3 ? .4 : .75)
      for (const t of [0, .15, .3, 1.35, 1.4]) snare(s, t, .2, t * 50)
      cymbal(s, .45, .14, 1)
      cymbal(s, 1.45, .24, 1.7)
      for (const [i, note] of [62, 66, 69, 74, 78].entries()) pluck(s, 1.45 + i * .02, midi(note), .3, {ring:1.6, bright:.8, seed:note})
      return s
    },
  }
  const dry = make[cue]()
  // Drums and horns lean into each other, so they stand over a song without spikes.
  if (cue === 'fill' || cue === 'fanfare') { let top = 0; for (const v of dry.data) top = Math.max(top, Math.abs(v)); dry.shape(x => Math.tanh(2.6 * x / top)) }
  const wet = cue === 'kick' || cue === 'riser' ? -24 : -15
  const {left, right} = place(dry, {...rooms.stage, wet}, cue === 'fanfare' ? .6 : 0)
  loud([left, right], raceLufs[cue], .96)
  return {left, right}
}
