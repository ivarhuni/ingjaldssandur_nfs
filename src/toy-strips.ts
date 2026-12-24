import type { Pen } from './item-sound-bank'
import { step } from './scale'
import { air, type Ears, type Family, type StripRecipe } from './strip-bank'

// What stands on the heath, as sound: planks, hay, springs, milk churns, a ball
// as high as a man. Every one is soft or funny, and none of them a tone that
// goes on, so the engine is always heard through it.

// Wood on wood or on turf: a bar's own partials, short and dry, with a knock under.
function plank(p:Pen, at:number, f:number, size:number) {
  for (const [late, k] of [[0, 1], [.085 + .03 * p.random(), .5], [.15 + .05 * p.random(), .26]]) {
    p.ring(at + late, [f, f * 2.76, f * 5.4], .5 * size * k, .075, .03)
    p.tone(at + late, {f:f * .46, to:f * .3, sweep:.03, peak:.6 * size * k, attack:.0008, decay:.07})
    air(p, at + late, {f:f * 6, q:.8, peak:.22 * size * k, attack:.0004, decay:.012})
  }
}

// A round bale: hay takes the blow, the film around it squeaks.
function whump({mid, both}:Ears, at:number, size:number, film = 0) {
  mid.tone(at, {f:104, to:42, sweep:.13, peak:.95 * size, attack:.003, decay:.26, drive:1.5})
  air(mid, at, {f:300, to:140, q:.6, pass:'low', peak:.75 * size, attack:.003, decay:.2})
  both(p => {
    air(p, at + .004, {f:p.between(620, 860), to:320, q:.6, peak:.42 * size, attack:.006, decay:.17})
    p.grains(at + .01, {count:Math.round(14 * size), span:.3, lo:2600, hi:8200, peak:.13 * size, decay:.008})
  })
  if (!film) return
  const squeak = mid.between(820, 1180)
  mid.tone(at + .02, {f:squeak, to:squeak * 1.9, sweep:.11, peak:.2 * film, attack:.012, hold:.05, decay:.07, wave:'saw', am:[mid.between(74, 96), .85]})
  both(p => p.grains(at + .02, {count:20, span:.22, lo:3200, hi:9000, peak:.2 * film, decay:.006}))
}

// Dry hay in the air: thousands of straws, no tone anywhere.
function straw({mid, both}:Ears, at:number, size:number) {
  mid.tone(at, {f:78, to:40, sweep:.16, peak:.55 * size, attack:.005, decay:.24})
  both((p, side) => {
    air(p, at, {f:2300, to:760, sweep:.5, q:.5, peak:.62, attack:.03, hold:.06 * size, decay:.5 + .35 * size})
    air(p, at + .08, {f:5200, to:2600, q:.7, peak:.2, attack:.12, decay:.55 + .3 * size, am:[11 + side, .4]})
    p.grains(at + .02, {count:Math.round(60 * size), span:.55 + .5 * size, lo:2600, hi:9800, peak:.2, decay:.007})
  })
}

// One voice of the flock: harmonics under the two humps of an open mouth, and
// the shake every sheep has.
function bleat(p:Pen, at:number, f:number, size:number) {
  const shake = p.between(7.5, 10), long = p.between(.34, .62)
  for (let h = 1; h <= 11; h++) {
    const hz = f * h, mouth = Math.exp(-(((hz - 820) / 420) ** 2)) + .55 * Math.exp(-(((hz - 2100) / 620) ** 2)) + .1
    p.tone(at, {f:hz * .93, to:hz, sweep:.07, peak:.2 * size * mouth, attack:.04, hold:long, decay:.16, am:[shake, .75], fm:[shake, .018]})
  }
  air(p, at, {f:1500, q:.8, peak:.05 * size, attack:.03, hold:long, decay:.1, am:[shake, .8]})
}

const splash = (seconds:number, lufs:number, size:number):StripRecipe => ({seconds, takes:2, lufs, wide:1.1, draw({mid, both}) {
  mid.tone(0, {f:150, to:62, sweep:.07, peak:.7 * size, attack:.002, decay:.13, drive:1.4})
  both(p => {
    air(p, 0, {f:900, to:3400, sweep:.16, q:.6, peak:.7, attack:.014, hold:.05 * size, decay:.32 + .2 * size})
    // Drops, each a small bubble that shuts.
    for (let i = 0; i < 16 * size; i++) {
      const at = .12 + p.random() ** 1.4 * (seconds - .35), f = p.between(620, 2300)
      p.tone(at, {f, to:f * 1.7, sweep:.025, peak:.13 * p.between(.3, 1), attack:.001, decay:.035})
    }
    p.grains(.1, {count:Math.round(34 * size), span:seconds - .4, lo:2400, hi:7600, peak:.13, decay:.012})
  })
}})

const recipes = {
  gate:{seconds:2.1, takes:2, lufs:-13.5, wide:.9, draw({mid, both, left, right}) {
    // The bar breaks,
    mid.tone(0, {f:196, to:60, sweep:.06, peak:.95, attack:.0006, decay:.17, drive:2.2})
    air(mid, 0, {f:1650, q:.5, peak:.95, attack:.0003, decay:.036})
    mid.ring(0, [392, 1080, 2210], .55, .08, .05)
    both(p => {
      air(p, .004, {f:p.between(850, 1450), q:.7, peak:.5, attack:.001, decay:.13})
      p.grains(.008, {count:22, span:.34, lo:1300, hi:5200, peak:.32, decay:.012})
    })
    // and the planks come down one after another, wherever they like.
    const n = 6 + Math.floor(5 * mid.random())
    for (let i = 0; i < n; i++) {
      const at = .44 + 1.12 * (i + mid.random() * .8) / n, f = mid.between(215, 470), size = mid.between(.45, .85), side = mid.random()
      plank(left, at, f, size * (1 - .75 * side))
      plank(right, at + .0004, f, size * (.25 + .75 * side))
    }
  }},
  // Forged iron on a nail: struck once, sweet, never quite in tune with itself.
  shoe:{seconds:1.25, lufs:-20, wide:.8, draw({mid, both}) {
    air(mid, 0, {f:4600, q:1.2, peak:.2, attack:.0004, decay:.012})
    mid.ring(0, [659.3, 1323, 1986], .5, .62, .001)
    both((p, side) => {
      p.ring(.002, [659.3 * (1 + .0021 * side), 659.3 * 2.76, 659.3 * 5.42], .34, .8, .001)
      p.ring(.01, [659.3 * 4.05], .14, .4, .003)
    })
  }},
  // A link of the chain: the bottom of an enamel cup.
  link:{seconds:.4, takes:2, lufs:-24, wide:.5, draw({mid, both}) {
    mid.tone(0, {f:523.3, to:515, peak:.5, attack:.0008, decay:.16})
    mid.ring(0, [1395, 2510, 4120], .34, .13, .006)
    air(mid, 0, {f:3000, q:1, peak:.16, attack:.0004, decay:.01})
    both(p => p.ring(.003, [1395 * p.between(.996, 1.004), 3260], .16, .2, .004))
  }},
  bale:{seconds:.95, takes:3, lufs:-15, wide:.9, draw(e) {
    whump(e, 0, 1, .9)
    whump(e, e.mid.between(.36, .44), .42)
  }},
  hay:{seconds:1.4, lufs:-17, wide:1, draw(e) { straw(e, 0, .8) }},
  haystack:{seconds:2.1, lufs:-14, wide:1.1, draw(e) {
    straw(e, 0, 1.25)
    straw(e, .2, .7)
  }},
  boing:{seconds:2.2, lufs:-14, wide:1, draw({mid, both}) {
    // The cloth gives, and throws.
    mid.tone(0, {f:61, to:128, sweep:.17, peak:1, attack:.01, hold:.02, decay:.5, drive:1.7, fm:[13, .05]})
    mid.tone(.03, {f:183, to:372, sweep:.17, peak:.4, attack:.02, hold:.05, decay:.7, fm:[11.5, .07]})
    mid.tone(.05, {f:366, to:744, sweep:.19, peak:.16, attack:.02, hold:.04, decay:.6, fm:[11.5, .07]})
    air(mid, 0, {f:260, q:.7, pass:'low', peak:.5, attack:.004, decay:.12})
    // Forty springs go on talking about it.
    both(p => {
      for (let i = 0; i < 20; i++) {
        const f = 520 * 6 ** p.random()
        p.tone(.02 + .12 * p.random(), {f, to:f * p.between(.985, 1.02), peak:.055 * p.between(.4, 1), attack:.004, decay:p.between(.5, 1.5), am:[p.between(9, 27), .8]})
      }
    })
    // The frame comes down again.
    mid.tone(.35, {f:92, to:50, sweep:.08, peak:.5, attack:.001, decay:.14})
    mid.ring(.35, [246, 655, 1510], .26, .14, .02)
    both(p => p.grains(.35, {count:12, span:.25, lo:1400, hi:4600, peak:.1, decay:.014}))
  }},
  churn:{seconds:1.9, takes:2, lufs:-15.5, wide:.9, draw({mid, both, left, right}) {
    const f = mid.between(455, 560)
    mid.tone(0, {f:210, to:104, sweep:.05, peak:.6, attack:.0008, decay:.12, drive:1.5})
    air(mid, 0, {f:3100, q:.7, peak:.4, attack:.0003, decay:.018})
    mid.ring(0, [f, f * 1.58, f * 2.41, f * 3.37, f * 4.9], .55, .85, .004)
    both(p => p.ring(.004, [f * 1.006, f * 2.02, f * 3.9], .26, .95, .008))
    // It rolls: the handle and the lid knock on every turn, slower and slower.
    let at = .3
    for (let i = 0; at < 1.6; i++) {
      const size = .4 * .8 ** i, p = i % 2 ? left : right
      p.ring(at, [f * 1.58, f * 2.41, f * 5.3], size, .16, .02)
      mid.tone(at, {f:132, to:88, sweep:.03, peak:.5 * size, attack:.001, decay:.07})
      at += .13 * 1.17 ** i
    }
  }},
  drum:{seconds:1.8, takes:2, lufs:-14.5, wide:.9, draw({mid, both, left, right}) {
    const f = mid.between(82, 98)
    mid.tone(0, {f:f * 1.5, to:f, sweep:.05, peak:1, attack:.001, decay:.62, drive:1.6})
    mid.ring(0, [f * 1.59, f * 2.3, f * 3.6, f * 5.2], .5, .5, .01)
    air(mid, 0, {f:950, q:.6, peak:.55, attack:.0004, decay:.04})
    both(p => {
      p.ring(.003, [f * 4.1, f * 7.3, f * 11.7], .24, .34, .02)
      air(p, .005, {f:420, q:1.6, peak:.3, attack:.006, decay:.3})
    })
    let at = .34
    for (let i = 0; at < 1.5; i++) {
      const size = .5 * .78 ** i, p = i % 2 ? left : right
      p.ring(at, [f * 1.59, f * 3.6, f * 7.3], size, .2, .02)
      mid.tone(at, {f:f * 1.1, to:f * .9, peak:.8 * size, attack:.002, decay:.17})
      at += .17 * 1.15 ** i
    }
  }},
  tub:{seconds:.95, takes:3, lufs:-15.5, wide:.8, draw({mid, both}) {
    for (const [at, k] of [[0, 1], [.24, .5], [.41, .34], [.52, .2]]) {
      const f = mid.between(172, 236)
      mid.tone(at, {f:f * 1.35, to:f, sweep:.02, peak:.95 * k, attack:.0008, decay:.12, drive:1.3})
      mid.ring(at, [f * 1.72, f * 2.95], .4 * k, .06, .03)
      air(mid, at, {f:1250, q:1.2, peak:.36 * k, attack:.0004, decay:.02})
      both(p => air(p, at + .002, {f:p.between(420, 620), q:2, peak:.3 * k, attack:.002, decay:.07}))
    }
  }},
  // A ball as high as a man: skin, a lot of air inside it, and the ring that air has.
  ball:{seconds:1.3, lufs:-13, wide:.9, draw({mid, both}) {
    mid.tone(0, {f:112, to:57, sweep:.05, peak:1, attack:.002, hold:.03, decay:.62, drive:1.5})
    mid.tone(.004, {f:171, to:144, sweep:.1, peak:.5, attack:.002, decay:.36})
    air(mid, 0, {f:1100, q:.7, peak:.6, attack:.0004, decay:.03})
    both((p, side) => {
      p.tone(.004, {f:438 + 5 * side, to:424, peak:.2, attack:.002, decay:.4})
      p.tone(.006, {f:866 - 7 * side, peak:.09, attack:.002, decay:.3})
      air(p, .004, {f:620, to:260, q:.8, peak:.4, attack:.004, decay:.2})
    })
  }},
  bounce:{seconds:.7, takes:2, lufs:-18, wide:.6, draw({mid, both}) {
    mid.tone(0, {f:96, to:59, sweep:.05, peak:1, attack:.003, decay:.38})
    mid.tone(0, {f:152, peak:.36, attack:.003, decay:.22})
    both(p => {
      p.tone(.003, {f:430 * p.between(.98, 1.02), peak:.12, attack:.002, decay:.24})
      air(p, 0, {f:520, q:.7, peak:.3, attack:.002, decay:.05})
    })
  }},
  // The net, two old tractors by the pitch, and the whole flock is pleased.
  goal:{seconds:2.7, lufs:-14, wide:1.1, draw({mid, both}) {
    both(p => {
      air(p, 0, {f:3400, to:1300, q:.7, peak:.5, attack:.03, decay:.42})
      p.grains(.02, {count:18, span:.4, lo:2200, hi:6400, peak:.12, decay:.02})
    })
    mid.ring(0, [268, 706, 1390], .4, .5, .01)
    both((p, side) => {
      const f = side < 0 ? 311 : 392
      for (const [at, long] of side < 0 ? [[.3, .16], [.56, .16], [.82, .5]] : [[.36, .62], [1.15, .2]]) {
        p.tone(at, {f, peak:.36, attack:.02, hold:long, decay:.09, wave:'saw', am:[f / 6, .35]})
        p.tone(at, {f:f * 1.007, peak:.26, attack:.03, hold:long, decay:.09, wave:'saw'})
      }
      for (let i = 0; i < 5; i++) bleat(p, .42 + 1.15 * p.random(), p.between(215, 380), p.between(.6, 1.2))
    })
  }},
  mud:{seconds:.95, takes:2, lufs:-15.5, wide:1, draw({mid, both}) {
    mid.tone(0, {f:128, to:47, sweep:.09, peak:.9, attack:.003, decay:.2, drive:1.6})
    air(mid, 0, {f:420, to:170, q:.8, pass:'low', peak:.8, attack:.003, decay:.16})
    both(p => {
      air(p, .004, {f:p.between(700, 980), to:360, q:.9, peak:.62, attack:.008, decay:.2})
      // Fat lumps let go, and fall back.
      for (let i = 0; i < 15; i++) {
        const at = .03 + p.random() ** 1.3 * .72, f = p.between(170, 560)
        p.tone(at, {f, to:f * p.between(1.5, 2.4), sweep:.045, peak:.3 * p.between(.3, 1), attack:.004, decay:.05})
        air(p, at, {f:f * 2.4, q:2.4, peak:.2, attack:.002, decay:.035})
      }
    })
  }},
  puddle:splash(1.15, -16.5, 1),
  // Off the edge of the road and home, with everything that was earned out there.
  home:{seconds:2.4, lufs:-12.5, wide:1, draw({mid, both}) {
    mid.tone(0, {f:66, to:150, sweep:.5, peak:.7, attack:.02, hold:.12, decay:.9, drive:2.2, fm:[27, .08]})
    mid.tone(.04, {f:132, to:300, sweep:.5, peak:.3, attack:.05, hold:.12, decay:.7, wave:'saw', am:[27, .6]})
    air(mid, 0, {f:210, to:420, q:.8, peak:.7, attack:.03, hold:.25, decay:.9, am:[24, .5]})
    both((p, side) => {
      air(p, .02, {f:480, to:3600, sweep:.7, q:.8, peak:.6, attack:.09, hold:.22, decay:1.1, am:[21 + 2 * side, .35]})
      p.grains(.1, {count:40, span:1.4, lo:700, hi:4200, peak:.26, decay:.02, early:1.1})
      for (let i = 0; i < 6; i++) p.noise(.55 + 1.2 * p.random(), {f:p.between(340, 900), q:1.2, peak:.7, attack:.001, decay:.05})
    })
  }},
  // The leap that is being saved up: a torn, uneven growl, no note in it.
  growl:{seconds:2.3, loop:true, lufs:-21, wide:.8, draw({mid, both}) {
    const torn = (p:Pen, depth:number) => {
      const parts = [41, 53, 67, 97, 131].map(turns => [2 * Math.PI * turns / 2.3, 2 * Math.PI * p.random()] as const)
      return (t:number) => Math.max(.06, 1 + depth * parts.reduce((sum, [w, phase]) => sum + Math.sin(w * t + phase), 0) / 2)
    }
    mid.bed({f:92, q:1.3, peak:1.2, shape:torn(mid, .9)})
    mid.bed({f:205, q:1.6, peak:.7, shape:torn(mid, .9)})
    both(p => {
      const shape = torn(p, .85)
      p.bed({f:480, q:1.1, peak:.3, shape})
      p.bed({f:1250, q:.8, peak:.14, shape})
    })
  }},
  // Ice that has carried a whole winter: it cracks far away from where you are.
  pond:{seconds:1.7, lufs:-17, wide:1.1, draw({mid, both, left, right}) {
    both(p => air(p, 0, {f:5200, to:3600, q:1.4, peak:.3, attack:.05, hold:.2, decay:.6, am:[37, .5]}))
    for (const [at, p, size] of [[.04, left, 1], [.38, right, .7], [.86, mid, .5]] as const) {
      const f = mid.between(2300, 3400)
      p.tone(at, {f, to:f * .16, sweep:.09, peak:.55 * size, attack:.001, decay:.22})
      p.tone(at + .002, {f:f * .62, to:f * .1, sweep:.13, peak:.36 * size, attack:.001, decay:.34})
      mid.tone(at + .004, {f:210, to:96, sweep:.16, peak:.4 * size, attack:.004, decay:.4})
    }
    mid.ring(.02, [1910, 3270, 4480], .16, .5, .02)
  }},
  washing:{seconds:1.5, lufs:-17.5, wide:1.1, draw({mid, both, left, right}) {
    mid.ring(0, [174, 351, 531], .26, .55, .004)
    // Pegs fly off, and the sheets crack in the wind behind the car.
    both(p => { for (let i = 0; i < 5; i++) p.ring(.01 + .16 * p.random(), [p.between(1500, 2300), p.between(3600, 5200)], .22, .03, .02) })
    let at = 0
    for (let i = 0; i < 8; i++) {
      const p = i % 2 ? left : right, size = .9 * .8 ** i
      air(p, at, {f:460, to:190, q:.7, pass:'low', peak:.8 * size, attack:.004, decay:.09})
      air(p, at + .012, {f:2300, q:.7, peak:.42 * size, attack:.0008, decay:.026})
      air(mid, at, {f:800, q:.6, peak:.3 * size, attack:.006, decay:.07})
      at += .085 + .018 * i + .02 * p.random()
    }
  }},
  // Posts go one after another, and what held them together sings.
  fence:{seconds:2, lufs:-14.5, wide:1, draw({mid, both, left, right}) {
    let at = 0
    for (let i = 0; i < 6; i++) {
      const p = i % 2 ? left : right, size = 1 - .11 * i, f = p.between(270, 420)
      air(p, at, {f:1900, q:.6, peak:.8 * size, attack:.0003, decay:.022})
      p.ring(at, [f, f * 2.7, f * 5.1], .6 * size, .07, .04)
      mid.tone(at, {f:140, to:64, sweep:.04, peak:.6 * size, attack:.0008, decay:.1, drive:1.6})
      p.tone(at + .01, {f:p.between(1500, 2300), to:p.between(520, 760), sweep:.2, peak:.15 * size, attack:.001, decay:.34})
      at += .07 + .022 * i
    }
    both((p, side) => {
      for (const f of [97, 194.5, 292, 389]) p.tone(.03, {f:f * (1 + .004 * side), to:f * .93, sweep:.9, peak:.16, attack:.02, decay:1.5, am:[p.between(8, 15), .55]})
    })
  }},
  // Nobody touches it. Something under the stone breathes out through glass.
  elf:{seconds:3.4, lufs:-20, wide:1.2, draw({mid, both}) {
    air(mid, 0, {f:1900, to:3100, q:2.2, peak:.12, attack:.7, hold:.2, decay:1.4})
    both((p, side) => {
      for (const f of [1174.7, 1318.5, 1760, 2349, 2637, 3520]) {
        const hz = f * p.between(.997, 1.003)
        p.tone(.1 + .9 * p.random(), {f:hz, peak:.15 * 1100 / hz ** .97, attack:p.between(.12, .4), decay:p.between(1.1, 1.9), am:[p.between(3, 6.5) + side, .4]})
      }
      air(p, .2, {f:5200, q:1.4, peak:.07, attack:.6, decay:1.5})
    })
  }},
  drift:{seconds:1.4, takes:2, lufs:-15.5, wide:1, draw({mid, both}) {
    mid.tone(0, {f:92, to:39, sweep:.15, peak:1, attack:.004, decay:.3, drive:1.4})
    air(mid, 0, {f:520, to:170, q:.6, pass:'low', peak:.95, attack:.006, decay:.34})
    both(p => {
      air(p, .006, {f:1500, to:480, q:.5, peak:.5, attack:.02, hold:.05, decay:.5})
      air(p, .08, {f:5600, to:3600, q:.7, peak:.1, attack:.12, decay:.8})
      // Frozen crust, then lumps back on the snow.
      p.grains(0, {count:26, span:.16, lo:900, hi:2600, peak:.28, decay:.011})
      p.grains(.4, {count:16, span:.8, lo:300, hi:900, peak:.22, decay:.03, early:1})
    })
  }},
  snowball:{seconds:1.1, lufs:-15, wide:.9, draw({mid, both}) {
    mid.tone(0, {f:132, to:46, sweep:.08, peak:1, attack:.002, decay:.26, drive:1.6})
    air(mid, 0, {f:760, to:240, q:.7, peak:.9, attack:.002, decay:.16})
    both(p => {
      air(p, .003, {f:p.between(900, 1300), to:420, q:.6, peak:.5, attack:.006, decay:.24})
      p.grains(0, {count:40, span:.22, lo:700, hi:2300, peak:.36, decay:.016})
      p.grains(.25, {count:14, span:.6, lo:260, hi:800, peak:.26, decay:.04, early:1})
    })
  }},
  flowers:{seconds:.9, takes:2, lufs:-22, wide:1.1, draw({both}) {
    both((p, side) => {
      air(p, 0, {f:3600, to:2500, q:.6, peak:.34, attack:.06, hold:.1, decay:.42, am:[17 + 2 * side, .5]})
      p.grains(0, {count:44, span:.6, lo:2600, hi:9000, peak:.24, decay:.006, early:1.1})
      p.grains(.03, {count:9, span:.5, lo:900, hi:1700, peak:.24, decay:.012, early:1})
    })
  }},
  // A row of traffic cones: hollow plastic that hops and rolls on its rim.
  cone:{seconds:1.5, takes:3, lufs:-16, wide:1, draw({mid, both, left, right}) {
    let at = 0
    for (let i = 0; i < 9 && at < 1.2; i++) {
      const f = mid.between(290, 410), size = .84 ** i, p = i % 2 ? left : right
      p.tone(at, {f:f * 1.4, to:f, sweep:.014, peak:.7 * size, attack:.0006, decay:.065})
      p.ring(at, [f * 1.83, f * 3.1], .3 * size, .045, .04)
      air(mid, at, {f:mid.between(1500, 2300), q:1, peak:.4 * size, attack:.0004, decay:.014})
      at += i < 4 ? mid.between(.018, .06) : mid.between(.1, .19)
    }
    mid.tone(0, {f:150, to:84, sweep:.03, peak:.6, attack:.001, decay:.08})
    both(p => air(p, .3, {f:700, to:420, q:1.4, peak:.12, attack:.1, hold:.3, decay:.4, am:[14, .8]}))
  }},
  // The club aeroplane that wakes when somebody drives round it: four cylinders in
  // a cowling, hardly silenced, and the blade that slaps the air with every stroke.
  prop:{seconds:1.6, loop:true, lufs:-19, wide:.7, draw({mid, both}) {
    const beats = 40, beat = 1.6 / beats
    for (let i = 0; i < beats; i++) {
      const at = i * beat + mid.between(0, .0022), size = [1, .8, .94, .74][i % 4] * mid.between(.84, 1.1)
      mid.tone(at, {f:112, to:58, sweep:.016, peak:.8 * size, attack:.0014, decay:.036, drive:1.8})
      air(mid, at, {f:520, to:300, q:.8, peak:.5 * size, attack:.001, decay:.018})
      both((p, side) => air(p, at + .002 + .0016 * side, {f:p.between(900, 1500), q:.7, peak:.26 * size, attack:.0008, decay:.012}))
      if (!(i % 2)) both((p, side) => air(p, at + .012 + .003 * side, {f:380, q:1, peak:.34, attack:.009, decay:.026}))
    }
  }},
  // Flame out of the pipe while the leap home is saved up: a dry bang the size of a fist.
  spit:{seconds:.34, takes:5, lufs:-17, wide:.8, draw({mid, both}) {
    const f = mid.between(120, 176)
    mid.tone(0, {f, to:f * .4, sweep:.03, peak:1, attack:.0008, decay:.075, drive:2})
    air(mid, 0, {f:mid.between(700, 1300), q:.6, peak:.7, attack:.0004, decay:.024})
    both(p => {
      air(p, .002, {f:p.between(1500, 2700), to:800, q:.6, peak:.42, attack:.001, decay:.05})
      air(p, .03, {f:430, to:240, q:.7, peak:.3, attack:.012, decay:.2})
    })
  }},
  // The golden turnip lets go of the ground: a long wet pull, a cork, and gold on the way down.
  turnip:{seconds:2.1, lufs:-14, wide:1, draw({mid, both}) {
    mid.tone(0, {f:96, to:238, sweep:.13, peak:.6, attack:.02, hold:.08, decay:.04, wave:'saw', am:[41, .6]})
    air(mid, 0, {f:420, to:900, sweep:.13, q:1.2, peak:.5, attack:.02, hold:.07, decay:.05})
    mid.tone(.15, {f:260, to:760, sweep:.05, peak:.95, attack:.001, decay:.09})
    mid.tone(.155, {f:92, to:48, sweep:.08, peak:.8, attack:.002, decay:.2, drive:1.4})
    both((p, side) => {
      p.grains(.17, {count:26, span:.7, lo:320, hi:1300, peak:.26, decay:.02, early:1})
      for (let i = 0; i < 11; i++) {
        const f = 1046.5 * step(i + (side > 0 ? 1 : 0)) / 2
        p.ring(.24 + .062 * i + .02 * p.random(), [f, f * 2.76], .17 * (1 - i / 16), .5, .003)
      }
    })
  }},
} satisfies Record<string, StripRecipe>

export type ToyClip = keyof typeof recipes
export const toyStrips:Family<ToyClip> = recipes
