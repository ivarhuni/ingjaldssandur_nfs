import type { Pen } from './item-sound-bank'
import { air, drawStrip, StripBank, stripRate, type Ears, type StripRecipe as Recipe } from './strip-bank'
import type { VoicePool } from './voice-pool'

// What the machine itself says when something happens to it: the bottle, the
// burst out of a slide, a gear, a hop, a pad. Drawn once as stereo strips by the
// tools of the item sounds, so a moment costs one buffer source and has a floor
// you feel, a body, and air that goes out past both ears.
export const driveRate = stripRate
export type { Held } from './strip-bank'

// A bang in a hot pipe: a crack, a thump and the pipe behind it.
function bang({mid, both}:Ears, at:number, size:number) {
  mid.tone(at, {f:170, to:58, sweep:.05, peak:.95 * size, attack:.0008, decay:.12, drive:2.2})
  air(mid, at, {f:1500, q:.5, peak:.8 * size, attack:.0004, decay:.03})
  air(mid, at, {f:420, q:.7, pass:'low', peak:.7 * size, attack:.001, decay:.1})
  both(p => air(p, at + .007 + .006 * p.random(), {f:p.between(620, 980), q:.7, peak:.34 * size, attack:.004, decay:.2}))
}

// The burst out of a slide, one size for each tier.
const launch = (size:number):Recipe => ({seconds:.9 + .35 * size, lufs:-15.5 + 2.6 * size, wide:.9, draw(e) {
  const {mid, both} = e
  mid.tone(.012, {f:88 + 12 * size, to:37, sweep:.34, peak:.6 + .16 * size, attack:.002, hold:.03 * size, decay:.42 + .16 * size, drive:1.6})
  mid.tone(.012, {f:205, to:72, sweep:.07, peak:.55, attack:.0008, decay:.11, drive:2})
  air(mid, .012, {f:360, q:.6, pass:'low', peak:.65, attack:.002, decay:.2 + .06 * size})
  air(mid, .01, {f:2700, q:.6, peak:.42, attack:.0006, decay:.05})
  // The tyres bite, and the air goes past on both sides.
  both((p, side) => {
    air(p, 0, {f:1100, to:760, q:.9, peak:.34, attack:.006, decay:.12, am:[74 + side * 3, .4]})
    air(p, .02, {f:640, to:1900 + 500 * size, sweep:.4, q:.85, peak:.5, attack:.03, hold:.05 * size, decay:.34 + .12 * size})
    p.grains(.03, {count:8 + 7 * size, span:.34, lo:1500, hi:5200, peak:.2, decay:.014})
  })
  if (size > 2) bang(e, .115, .55)
}})

// A tier earned in a slide: a knock that grows heavier from tier to tier, and a
// few sparks. It was a bar struck at 659, 880 and 1175 Hz, a rising scale in
// every bend of every race.
const spark = (size:number):Recipe => ({seconds:.7, lufs:-23 + 1.6 * size, wide:1, draw({mid, both}) {
  mid.tone(0, {f:120, to:58, sweep:.06, peak:.4 + .16 * size, attack:.001, decay:.14, drive:1.4})
  mid.ring(0, [392, 604], .3, .07, .002)
  air(mid, 0, {f:2200, q:.8, peak:.3, attack:.0005, decay:.02})
  both(p => {
    p.grains(.01, {count:10 + 9 * size, span:.2 + .07 * size, lo:1400, hi:4200, peak:.16, decay:.012, q:1})
  })
}})

const recipes = {
  // The bottle: the valve draws breath for sixty milliseconds, then the floor
  // drops out, the flame catches and the air tears away on both sides.
  ignite:{seconds:1.9, lufs:-11, wide:.95, draw(e) {
    const {mid, both} = e, at = .06
    air(mid, 0, {f:480, to:3400, sweep:.056, q:1.2, peak:.3, attack:.05, decay:.02})
    mid.tone(at, {f:112, to:33, sweep:.52, peak:.9, attack:.003, hold:.1, decay:.95, drive:1.8})
    mid.tone(at, {f:240, to:64, sweep:.09, peak:.8, attack:.0008, decay:.17, drive:2.6})
    air(mid, at, {f:280, q:.6, pass:'low', peak:.95, attack:.002, hold:.05, decay:.5})
    air(mid, at, {f:3100, q:.5, peak:.55, attack:.0006, decay:.05})
    air(mid, at + .02, {f:165, q:1, peak:.6, attack:.05, hold:.35, decay:.9, am:[29, .5]})
    both((p, side) => {
      air(p, at, {f:560, to:2500, sweep:.6, q:.8, peak:.5, attack:.045, hold:.2, decay:.85, am:[23 + 2 * side, .3]})
      air(p, at + .01, {f:5600, to:2300, sweep:.5, q:.6, peak:.18, attack:.02, decay:.6})
      p.grains(at + .02, {count:26, span:.6, lo:800, hi:4400, peak:.24, decay:.02})
    })
  }},
  // The flame while it burns: no tone in it at all, only a torn, uneven roar.
  roar:{seconds:2.6, loop:true, lufs:-19, wide:1.05, draw({mid, both}) {
    const flutter = (p:Pen, depth:number) => {
      const parts = [37, 61, 83, 109, 149].map(turns => [2 * Math.PI * turns / 2.6, 2 * Math.PI * p.random()] as const)
      return (t:number) => Math.max(.1, 1 + depth * parts.reduce((sum, [w, phase]) => sum + Math.sin(w * t + phase), 0) / 2.2)
    }
    mid.bed({f:88, q:.9, peak:1.1, shape:flutter(mid, .7)})
    mid.bed({f:240, q:.8, peak:.5, shape:flutter(mid, .6)})
    both(p => {
      const shape = flutter(p, .55)
      p.bed({f:430, q:.7, peak:.42, shape})
      p.bed({f:1150, q:.6, peak:.3, shape})
      p.bed({f:3400, q:.6, peak:.13, shape:flutter(p, .4)})
    })
  }},
  // It goes out: the valve, what is left in the pipe, and the wind falling away.
  flameout:{seconds:1.15, takes:3, lufs:-16, wide:1, draw(e, take) {
    const {mid, both} = e
    air(mid, 0, {f:4300, to:1500, q:.8, peak:.3, attack:.001, decay:.16})
    both(p => air(p, 0, {f:2100, to:230, sweep:.6, q:.7, peak:.36, attack:.012, decay:.75}))
    const at = [[.07, .16, .21, .42], [.05, .19, .36], [.09, .14, .29, .34, .52]][take]
    at.forEach((t, i) => bang(e, t, (.95 - .13 * i) * mid.between(.7, 1)))
  }},
  launch1:launch(1), launch2:launch(2), launch3:launch(3),
  spark1:spark(1), spark2:spark(2), spark3:spark(3),
  // A gear: dogs, a sleeve that lands, and the slack going out of the driveline.
  shiftUp:{seconds:.26, takes:4, lufs:-19, wide:.5, draw({mid, both}) {
    mid.tone(.004, {f:mid.between(118, 134), to:50, sweep:.06, peak:.9, attack:.001, decay:.12, drive:2})
    air(mid, 0, {f:2500, q:.8, peak:.4, attack:.0004, decay:.016})
    mid.ring(.002, [318, 752, 1730], .4, .06, .04)
    mid.ring(.03, [436, 1150, 2620], .26, .045, .04)
    both(p => air(p, .03, {f:3300, q:.9, peak:.16, attack:.004, decay:.05}))
  }},
  shiftDown:{seconds:.3, takes:4, lufs:-19, wide:.5, draw({mid, both}) {
    mid.ring(0, [402, 1040, 2380], .32, .05, .04)
    air(mid, 0, {f:2900, q:.9, peak:.34, attack:.0004, decay:.014})
    mid.tone(.036, {f:mid.between(104, 122), to:44, sweep:.08, peak:.95, attack:.001, decay:.15, drive:2})
    mid.ring(.036, [286, 690, 1560], .4, .07, .04)
    both(p => air(p, .036, {f:1900, q:.8, peak:.2, attack:.002, decay:.06}))
  }},
  // A big compressor catches its breath, and the casing takes the torque twice.
  spool:{seconds:.95, lufs:-12.5, wide:.9, draw({mid, both}) {
    for (const [at, size] of [[.16, 1], [.235, .75]]) {
      mid.tone(at, {f:158, to:62, sweep:.07, peak:.95 * size, attack:.001, decay:.2, drive:2})
      mid.ring(at, [218, 506, 990], .3 * size, .09, .03)
      air(mid, at, {f:900, q:.6, peak:.5 * size, attack:.0008, decay:.04})
    }
    both((p, side) => air(p, 0, {f:420, to:1100, sweep:.45, q:.6, peak:.55, attack:.2, hold:.12, decay:.4, am:[27 + side, .35]}))
  }},
  // The pedal comes up and the pressure has nowhere to go: it stutters back out.
  dump:{seconds:.85, takes:3, lufs:-12.5, wide:1, draw({mid, both}, take) {
    let at = 0
    for (let i = 0; i < 4 + take; i++) {
      const size = .78 ** i
      mid.tone(at, {f:134, to:70, sweep:.03, peak:.55 * size, attack:.001, decay:.06, drive:1.6})
      air(mid, at, {f:1500, to:900, q:1, peak:.5 * size, attack:.002, hold:.01, decay:.04})
      both(p => air(p, at + .002, {f:p.between(2300, 2900), to:1200, sweep:.05, q:1.1, peak:.85 * size, attack:.003, hold:.012, decay:.05}))
      at += .042 + .009 * i + .008 * mid.random()
    }
    both(p => air(p, at - .02, {f:3300, to:820, sweep:.35, q:.8, peak:.42, attack:.02, decay:.38}))
  }},
  // Straight-cut dogs in a rally box, and the pipe answering.
  shiftDog:{seconds:.32, takes:4, lufs:-16.5, wide:.6, draw(e) {
    const {mid} = e
    air(mid, 0, {f:3300, q:.7, peak:.6, attack:.0004, decay:.014})
    mid.ring(0, [512, 1370, 2950, 4630], .45, .06, .03)
    mid.tone(.003, {f:142, to:52, sweep:.05, peak:.9, attack:.0008, decay:.12, drive:2.2})
    bang(e, .034, .5)
  }},
  // The springs throw the car up, and it lands on all four, front wheels first.
  hop:{seconds:.36, lufs:-19, wide:.9, draw({mid, both}) {
    mid.tone(0, {f:58, to:126, sweep:.1, peak:.8, attack:.012, decay:.16, drive:1.4})
    mid.ring(.004, [236, 612, 1480], .24, .08, .02)
    both(p => air(p, .01, {f:760, to:2700, sweep:.14, q:.9, peak:.5, attack:.045, decay:.18}))
  }},
  slap:{seconds:.5, takes:3, lufs:-14.5, wide:.9, draw({mid, both}) {
    mid.tone(0, {f:98, to:38, sweep:.12, peak:1, attack:.0015, decay:.28, drive:1.6})
    mid.tone(.045, {f:84, to:41, sweep:.1, peak:.6, attack:.0015, decay:.2, drive:1.6})
    air(mid, 0, {f:330, q:.7, pass:'low', peak:.7, attack:.001, decay:.09})
    both((p, side) => {
      for (const at of [0, .045]) air(p, at + (side > 0 ? .006 : 0), {f:p.between(880, 1300), q:.6, peak:.6, attack:.0008, decay:.07})
      p.grains(.02, {count:16, span:.24, lo:1700, hi:5400, peak:.26, decay:.012})
    })
  }},
  // A pad: four ribs under the tyres, and the shove they lead to.
  pad:{seconds:1.15, lufs:-13.5, wide:1, draw(e) {
    const {mid, both} = e
    for (let i = 0; i < 4; i++) {
      const at = .05 * i, up = 1.16 ** i
      mid.tone(at, {f:104 * up, to:62 * up, sweep:.03, peak:.6, attack:.001, decay:.07, drive:2})
      mid.ring(at, [392 * up, 1010 * up, 2240 * up], .2, .09, .01)
    }
    mid.tone(.2, {f:74, to:38, sweep:.3, peak:.9, attack:.003, hold:.05, decay:.6, drive:1.6})
    air(mid, .2, {f:320, q:.6, pass:'low', peak:.6, attack:.003, decay:.3})
    both(p => {
      air(p, .02, {f:420, to:3300, sweep:.5, q:1, peak:.55, attack:.17, hold:.08, decay:.55})
      p.grains(.2, {count:12, span:.3, lo:2400, hi:7200, peak:.14, decay:.014})
    })
  }},
} satisfies Record<string, Recipe>

export type DriveClip = keyof typeof recipes
export const driveClips = Object.keys(recipes) as DriveClip[]
export const takesOf = (name:DriveClip) => (recipes[name] as Recipe).takes ?? 1

export const drawDrive = (name:DriveClip, take = 0) => drawStrip(recipes[name], 1 + driveClips.indexOf(name) * 6007, take)

export class DriveBank extends StripBank<DriveClip> {
  constructor(ctx:BaseAudioContext, voices?:VoicePool) { super(ctx, recipes, voices) }
}
