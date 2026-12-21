// One wind for everything. The grass, the fence wires, the rope on the pole, the
// air around the car and the rain all read this, so a gust is one event that
// passes through the valley and not five sounds that happen to swell.

const frac = (x: number) => x - Math.floor(x)
const draw = (n: number, seed: number) => frac(Math.sin(n * 127.1 + seed * 311.7) * 43758.5453)
const rise = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)

const pace = 7.4 // seconds between one chance of a gust and the next

// 0 to 1 at time t in seconds. It comes in quickly, leaves slowly and never
// comes round, because each gust draws its own start, strength and length.
export function gustAt(t: number, seed: number) {
  let wind = .16 + .07 * Math.sin(.31 * t + seed) + .05 * Math.sin(.83 * t + seed * 2.3)
  const n = Math.floor(t / pace)
  for (let i = n - 2; i <= n; i++) {
    const strength = draw(i, seed)
    if (strength < .22) continue
    const age = t - (i + .8 * draw(i + .5, seed)) * pace
    const swell = .9 + 1.1 * draw(i + .25, seed), fade = 3.2 + 4 * draw(i + .75, seed)
    if (age <= 0 || age >= swell + fade) continue
    wind += .72 * strength * (age < swell ? rise(age / swell) : (1 - rise((age - swell) / fade)))
  }
  return Math.min(1, wind)
}
