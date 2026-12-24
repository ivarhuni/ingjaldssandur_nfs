import type { Pen } from './item-sound-bank'
import type { DriverId } from './driver-roster'
import { air, type Ears, type Family, type StripRecipe } from './strip-bank'

// What the road says to a driver: things that go by, the start, the laps, and the
// horns of the valley, each with its own two notes and its own rhythm.

// The air between the car and something beside it: it opens, is loudest at crest
// and closes darker than it came. low: Hz of its weight.
function breath({mid, both}:Ears, crest:number, long:number, low:number, high:number, body:number) {
  both(p => {
    air(p, 0, {f:high * .55, to:high, sweep:crest, q:.7, peak:.5, attack:crest, hold:long * .25, decay:long * .8})
    air(p, crest * .7, {f:high, to:high * .3, sweep:long, q:.6, peak:.45, attack:crest * .4, hold:long * .2, decay:long})
  })
  air(mid, 0, {f:low * 1.3, to:low * .7, sweep:crest + long, q:.8, peak:body, attack:crest, hold:long * .3, decay:long})
}

// An electric horn: a steel disc that hits its stop hundreds of times a second.
// The hits are the harmonics, the bell in front of it is the hump they stand
// under, and it takes the disc a moment to find its note.
interface Voice {readonly low:number, readonly high:number, readonly hump:number, readonly wind?:number, readonly slow?:number}
function toot(p:Pen, at:number, long:number, f:number, {hump, wind = 0, slow = .012}:Voice, size:number) {
  const top = Math.min(20, Math.floor(6200 / f))
  for (let h = 1; h <= top; h++) {
    const hz = f * h, shape = .34 / h ** .8 + 1.1 * Math.exp(-(((hz - hump) / (hump * .42)) ** 2)) + .28 * Math.exp(-(((hz - hump * 2.3) / (hump * .7)) ** 2))
    p.tone(at, {f:hz * .965, to:hz, sweep:.03 + slow, peak:.24 * size * shape / Math.sqrt(top / 8), attack:slow + .0012 * h, hold:Math.max(0, long - slow), decay:.075, fm:[31 + .7 * h, .0012]})
  }
  air(p, at, {f:hump * 1.6, q:.7, peak:(.05 + wind) * size, attack:slow, hold:long, decay:.07})
  p.noise(at, {f:hump, q:2, peak:.3 * size, attack:.0005, decay:.012})
}
const horn = (voice:Voice, rhythm:readonly (readonly [at:number, long:number])[], lufs = -15):StripRecipe => {
  const last = rhythm.at(-1)!
  return {seconds:last[0] + last[1] + .35, lufs, wide:.35, draw({mid, both}) {
    for (const [at, long] of rhythm) {
      toot(mid, at, long, voice.low, voice, 1)
      toot(mid, at + .004, long, voice.high, voice, .85)
      both((p, side) => toot(p, at + .008, long, voice.low * (1 + .0016 * side), voice, .3))
    }
  }}
}
const car:Voice = {low:415, high:523, hump:2300}, small:Voice = {low:466, high:587, hump:2700}
const old:Voice = {low:330, high:415, hump:1500}, tractor:Voice = {low:196, high:247, hump:900, wind:.05, slow:.04}
const stack:Voice = {low:139, high:175, hump:640, wind:.09, slow:.07}, bike:Voice = {low:622, high:631, hump:3100}

// Everybody's own. The six who never speak keep the rhythm of horn-signature.ts:
// short is .15 s, long is .5 s, and .12 s between them.
const horns = {
  joi:horn(old, [[0, .95]], -16.5),                                    // long and warm
  betty:horn({low:392, high:494, hump:1900}, [[0, .13], [.25, .13]]),  // beep beep
  gudni:horn(stack, [[0, 1.15]]),                                      // one deep long
  mundi:horn({low:554, high:698, hump:2900}, [[0, .11], [.2, .11]]),   // two short and high
  gummi:horn(tractor, [[0, .55], [.67, .15]]),                         // long, short
  brodir:horn({low:349, high:440, hump:1700}, [[0, .2]]),              // one short
  sigurvins:horn({low:440, high:554, hump:2400}, [[0, .11], [.19, .11], [.38, .2], [.68, .09], [.83, .32]]), // a riff in rhythm
  halli:horn(small, [[0, .09], [.155, .09]]),                          // two quick
  aron:horn({low:523, high:659, hump:2600}, [[0, .13], [.22, .3]]),
  logi:horn(car, [[0, .15], [.27, .15]]),
  eyrun:horn(car, [[0, .5], [.62, .15]]),
  siggi:horn(old, [[0, .5]]),
  halla:horn(small, [[0, .15], [.27, .15], [.54, .15]]),
  kristjan:horn(bike, [[0, .15]]),
  oskar:horn(stack, [[0, .5]]),
} satisfies Record<DriverId, StripRecipe>

// A bar of cast iron hanging at the gate, struck with a hammer, and the ground.
function bar({mid, both}:Ears, at:number, f:number, size:number) {
  mid.tone(at, {f:96, to:41, sweep:.12, peak:.95 * size, attack:.0015, decay:.42, drive:1.7})
  air(mid, at, {f:1900, q:.6, peak:.5 * size, attack:.0004, decay:.02})
  mid.ring(at, [f, f * 2.74, f * 5.37], .5 * size, .5, .001)
  both((p, side) => {
    p.ring(at + .002, [f * (1 + .003 * side), f * 1.52, f * 4.1], .28 * size, .62, .002)
    air(p, at, {f:560, to:240, q:.6, peak:.4 * size, attack:.002, decay:.2})
  })
}

// A shell the size of a football, a few hundred metres off and high up.
function shell({mid, both}:Ears, size:number) {
  mid.tone(0, {f:86, to:29, sweep:.28, peak:1 * size, attack:.004, hold:.02, decay:.72, drive:1.8})
  mid.tone(.004, {f:151, to:62, sweep:.1, peak:.6 * size, attack:.003, decay:.22, drive:1.4})
  air(mid, 0, {f:820, to:210, q:.5, peak:.9 * size, attack:.0025, decay:.17})
  both((p, side) => {
    air(p, .003, {f:p.between(420, 640), to:150, q:.6, peak:.7 * size, attack:.005, decay:.5})
    // It rolls along the slopes.
    for (let i = 0; i < 7; i++) air(p, .26 + .3 * i + .09 * p.random(), {f:190 - 14 * i, to:80, q:.8, peak:.4 * size * .78 ** i, attack:.09, hold:.05, decay:.4 + .03 * side})
  })
}

const strips = {
  post:{seconds:.26, takes:3, lufs:-19, wide:1, draw(e:Ears) { breath(e, .07, .1, 210, e.mid.between(1500, 2300), .3) }},
  rail:{seconds:1.05, takes:2, lufs:-19, wide:1, draw(e:Ears) {
    breath(e, .09, .55, 240, 2700, .35)
    // Posts of the rail go by one after another.
    e.both(p => { for (let i = 0; i < 9; i++) air(p, .06 + .085 * i, {f:1800, q:.9, peak:.3 * (1 - i / 12), attack:.012, decay:.05}) })
  }},
  arch:{seconds:.62, takes:3, lufs:-16, wide:1, draw(e:Ears) {
    breath(e, .13, .26, 120, e.mid.between(900, 1200), .85)
    e.mid.tone(.05, {f:74, to:46, sweep:.2, peak:.5, attack:.07, decay:.26})
  }},
  house:{seconds:1.15, takes:2, lufs:-17, wide:1, draw(e:Ears) {
    breath(e, .24, .52, 140, 760, .9)
    e.both(p => air(p, .1, {f:2600, to:1500, q:.6, peak:.2, attack:.14, hold:.1, decay:.4}))
  }},
  // A hand's breadth: another car, with its own weight of air.
  by:{seconds:.85, takes:3, lufs:-15, wide:1, draw(e:Ears) {
    breath(e, .16, .34, 105, 1300, 1)
    const {mid} = e, f = mid.between(150, 190)
    // Its body bends the pitch a little as it passes. Low and round: a saw that
    // fell five semitones was a small siren for every car.
    mid.tone(.02, {f:f * 1.05, to:f * .95, sweep:.3, peak:.3, attack:.13, hold:.04, decay:.3, am:[f / 5, .4]})
    mid.tone(.06, {f:66, to:44, sweep:.24, peak:.6, attack:.09, decay:.3})
  }},
  count:{seconds:1.15, takes:1, lufs:-13.5, wide:.9, draw(e:Ears) { bar(e, 0, 392, 1) }},
  // Green: the hammer, the big horn on the gate, and everything the valley has under it.
  go:{seconds:2.1, lufs:-10.5, wide:1, draw(e:Ears) {
    bar(e, 0, 784, .9)
    const {mid, both} = e
    mid.tone(0, {f:82, to:33, sweep:.4, peak:.9, attack:.002, hold:.05, decay:.8, drive:1.7})
    for (const f of [233, 293.7, 349.2]) toot(mid, .012, .42, f, {low:f, high:f, hump:560, wind:.05, slow:.03}, .62)
    both((p, side) => {
      toot(p, .02, .42, 233 * (1 + .002 * side), {low:233, high:233, hump:560, wind:.05, slow:.03}, .4)
      air(p, 0, {f:900, to:3800, sweep:.4, q:.6, peak:.34, attack:.05, hold:.1, decay:.9})
    })
  }},
  // A lap: the hammer on the bar once, as the car goes under.
  lap:{seconds:1.3, lufs:-16, wide:.9, draw(e:Ears) { bar(e, 0, 587.3, .8); bar(e, .16, 784, .5) }},
  // The last lap: the bell by the line, struck once.
  bell:{seconds:1.4, lufs:-17, wide:.9, draw({mid, both}:Ears) {
    const f = 784
    mid.ring(0, [f * .5, f, f * 1.19], .34, .45, .002)
    both((p, side) => p.ring(.002, [f * (1 + .002 * side), f * 1.51], .16, .35, .002))
    air(mid, 0, {f:1800, q:.7, peak:.2, attack:.0005, decay:.012})
  }},
  // Brass on the road's own bell post.
  brass:{seconds:.8, lufs:-20, wide:.7, draw({mid, both}:Ears) {
    mid.ring(0, [830.6, 1671, 2990], .5, .5, .001)
    both((p, side) => p.ring(.002, [830.6 * (1 + .0018 * side), 1248, 3480], .28, .6, .001))
    air(mid, 0, {f:4600, q:1.2, peak:.18, attack:.0004, decay:.01})
  }},
  ...horns,
  // Kvitta, the one answer the children have, on whatever they sit in.
  honkCar:horn(car, [[0, .34]], -19), honkTractor:horn(tractor, [[0, .42]], -19), honkRover:horn({low:392, high:494, hump:1900}, [[0, .38]], -19),
  honkBike:horn(bike, [[0, .15], [.23, .15]], -19),
  // An old aeroplane has a rubber bulb by the seat. Somebody squeezes it twice.
  honkPlane:horn({low:554, high:560, hump:1250, wind:.14, slow:.02}, [[0, .14], [.22, .16]], -19),
  // Corrugated iron takes the air of a car and gives it back: every sheet hums on its nails.
  iron:{seconds:.8, takes:3, lufs:-20, wide:1.1, draw({mid, both}:Ears) {
    const f = mid.between(104, 128)
    mid.tone(.02, {f:f * 1.06, to:f, sweep:.3, peak:.5, attack:.07, hold:.08, decay:.42, wave:'saw', am:[f / 4, .7]})
    both((p, side) => {
      for (const [k, at] of [[2.7, .04], [4.4, .07], [7.1, .03]]) p.tone(at, {f:f * k * (1 + .006 * side), peak:.13, attack:.05, hold:.06, decay:.32, am:[f / 3 + 2 * side, .9], fm:[23, .006]})
      // Loose nails.
      for (let i = 0; i < 12; i++) air(p, .05 + .042 * i + .012 * p.random(), {f:p.between(2100, 3600), q:1.6, peak:.32 * (1 - i / 15), attack:.0006, decay:.012})
    })
  }},
  // The show after the race. A shell leaves its tube, and hisses on its way up.
  mortar:{seconds:1.2, takes:2, lufs:-19, wide:.8, draw({mid, both}:Ears) {
    mid.tone(0, {f:118, to:44, sweep:.09, peak:1, attack:.002, decay:.2, drive:1.6})
    air(mid, 0, {f:360, to:170, q:.7, peak:.6, attack:.002, decay:.12})
    both((p, side) => air(p, .03, {f:1100, to:2600, sweep:.9, q:.9, peak:.17, attack:.12, hold:.35, decay:.55, am:[23 + side, .4]}))
  }},
  // It opens: no crack, for it is far away, but all the weight, and the hills under it.
  peony:{seconds:3.4, takes:3, lufs:-12.5, wide:1, draw(e:Ears) {
    shell(e, 1)
    e.both(p => p.grains(.3, {count:60, span:1.5, lo:2200, hi:7200, peak:.16, decay:.01, early:.9}))
  }},
  // Every star of it cracks once more.
  crackle:{seconds:3.2, takes:2, lufs:-13, wide:1.1, draw(e:Ears) {
    shell(e, .8)
    e.both(p => { for (let i = 0; i < 95; i++) {
      const at = .42 + 1.7 * p.random() ** .8, size = p.between(.12, .5)
      air(p, at, {f:p.between(900, 3600), q:.8, peak:size, attack:.0004, decay:p.between(.008, .024)})
      if (i % 4 === 0) p.tone(at, {f:p.between(210, 420), to:120, sweep:.02, peak:size * .7, attack:.0006, decay:.04})
    } })
  }},
  // Golden rain that hangs and sinks: it sizzles all the way down.
  willow:{seconds:4.4, lufs:-14.5, wide:1.2, draw(e:Ears) {
    shell(e, .9)
    e.both((p, side) => {
      air(p, .25, {f:5400, to:2300, sweep:3, q:.7, peak:.2, attack:.4, hold:.9, decay:2.4, am:[13 + side, .5]})
      p.grains(.4, {count:90, span:3, lo:2600, hi:8800, peak:.2, decay:.008, early:.8})
    })
  }},
  // The cannon of paper: a chestful of air, and nine hundred scraps in it.
  paper:{seconds:1.9, lufs:-14.5, wide:1.1, draw({mid, both}:Ears) {
    mid.tone(0, {f:138, to:52, sweep:.08, peak:1, attack:.002, decay:.24, drive:1.5})
    air(mid, 0, {f:900, to:300, q:.6, peak:.8, attack:.002, decay:.14})
    both(p => {
      air(p, .004, {f:1900, to:4200, sweep:.3, q:.6, peak:.5, attack:.02, hold:.05, decay:.5})
      p.grains(.1, {count:90, span:1.6, lo:1800, hi:6400, peak:.17, decay:.012, early:.9})
    })
  }},
  // Two rows of sparks stand up at the line.
  spray:{seconds:2.4, lufs:-18, wide:1.2, draw({mid, both}:Ears) {
    air(mid, 0, {f:500, to:240, q:.7, peak:.5, attack:.004, decay:.16})
    both((p, side) => {
      air(p, 0, {f:3800, to:5600, sweep:.5, q:.6, peak:.42, attack:.03, hold:.8, decay:1.2, am:[27 + 2 * side, .35]})
      p.grains(.02, {count:120, span:1.9, lo:2400, hi:9200, peak:.26, decay:.007, early:1.1})
    })
  }},
} satisfies Record<string, StripRecipe>

export type ValleyClip = keyof typeof strips
export const valleyStrips:Family<ValleyClip> = strips
// What every race needs, whoever drives in it.
export const roadStrips:readonly ValleyClip[] = ['post', 'rail', 'arch', 'house', 'by', 'count', 'go', 'lap', 'bell', 'brass', 'spray', 'iron']
// And the show at its end.
export const showStrips = ['mortar', 'peony', 'crackle', 'willow', 'paper'] as const
export const hornSeconds = (who:DriverId) => horns[who].seconds
