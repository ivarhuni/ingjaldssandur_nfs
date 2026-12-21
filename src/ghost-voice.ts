import type { Recipe } from './scene-score'
import { dice, Filter, midi, soft, Strip, tau } from './strip'

// The thing in the wind: D, A and a slow slide to a note that is wrong by a
// hair. A child can hum it after one hearing. It is wind across a pipe, never a
// throat: no hard start, nothing low, nothing sudden, and always far away.
// At the finish line of the last chapter the same three notes come home to A.
export const ghostSeconds = 3.7
const first = midi(62), second = midi(69), wrong = midi(68)
const secondAt = .7, slideAt = 1.8

/** The tune's pitch in Hz at t seconds. */
export function ghostPitch(t:number, home = false) {
  if (t < secondAt) return first
  if (t < slideAt) return second
  const u = t - slideAt
  if (!home) return second * 2 ** (-soft(u / 1.1) / 12)
  // It leans down to the wrong note once more, and then finds the right one.
  return second * 2 ** (-(soft(u / .3) - soft((u - .6) / .7)) / 12)
}

const breathDb = -14
function blow(seconds:number, pitch:(t:number) => number, level:(t:number) => number) {
  const s = new Strip(seconds), air = new Strip(seconds), w = dice(624), slow = dice(62.4)
  const pipe = new Filter(first, 28), third = new Filter(first * 3, 22), mouth = new Filter(1300, .6), rumble = [new Filter(190, .6), new Filter(190, 1.1)], far = new Filter(2400, .6)
  let phase = 0, drift = 0, gust = 0, held = 0, last = 0, hz = first, i = 0
  s.add(0, seconds, age => {
    if (!(i++ & 15)) {
      const now = pitch(age)
      // Every note is plain at first and begins to sway after half a second.
      if (Math.abs(now / last - 1) > .05) held = age
      last = now
      const sway = 18 / 1200 * soft((age - held - .5) / .4) * Math.sin(tau * 4.6 * age)
      hz = now * 2 ** (sway + .004 * drift)
      pipe.tune(hz); third.tune(hz * 3)
    }
    drift += .0006 * (slow() * 22 - drift); gust += .0009 * (slow() * 26 - gust)
    phase += hz / s.rate
    const env = level(age), x = w()
    air.data[i - 1] = env * (pipe.tick(x).band + .4 * third.tick(x).band + .16 * mouth.tick(x).band)
    return env * (1 + .2 * gust) * (Math.sin(tau * phase) + .045 * Math.sin(3 * tau * phase) + .01 * Math.sin(5 * tau * phase))
  })
  // Breath under the tone, then distance: nothing under 150 Hz and no edge.
  const power = (x:Float32Array) => x.reduce((sum, v) => sum + v * v, 0)
  s.mix(air.data, 0, Math.sqrt(power(s.data) / (power(air.data) + 1e-12)) * 10 ** (breathDb / 20))
  return s.shape(x => far.tick(rumble[1].tick(rumble[0].tick(x).high).high).low)
}

function tune(home:boolean) {
  return blow(ghostSeconds + .1, t => ghostPitch(t, home), t =>
    // One breath: it rises over a third of a second, thins between the first
    // two notes and lets go slowly.
    .5 * soft(t / .36) * (1 - .72 * Math.exp(-(((t - secondAt) / .11) ** 2))) * soft((ghostSeconds - t) / .9))
}
const hum = (pitch:(t:number) => number, seconds = 1.7) => blow(seconds, pitch, t => .5 * soft(t / .34) * soft((seconds - t) / .7))

// -20 LUFS is the most any ghost sound may reach, and it starts under that.
export const ghostCeiling = -20
const ghost = (make:() => Strip, lufs = -22):Recipe => ({lufs, room:'valley', reach:140, make})
export const ghosts = {
  ghost:ghost(() => tune(false)), 'ghost-home':ghost(() => tune(true), -21),
  // Three old fence pipes by Road 624, one note each.
  'pipe-long':ghost(() => hum(() => first)), 'pipe-middle':ghost(() => hum(() => second)),
  'pipe-short':ghost(() => hum(t => second * 2 ** (-soft((t - .25) / .9) / 12), 2)),
}
