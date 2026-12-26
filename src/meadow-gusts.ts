import * as T from 'three'

// What blows on the meadow besides the wind: the front of a blast, that lays
// the grass flat as it runs out and lets it spring up again, and the air below
// a rotor, that parts it in rings for as long as the machine hangs there.
//
//   gusts.blast(x, z, reach, age)         each picture, or once: a blast of so many metres that began `age` seconds ago
//   gusts.downwash(x, z, reach, power)    each picture while the rotor turns: metres, and 0 to 1 (less the higher it hangs)
//
// Whoever has no standing grass (Medium, Low, winter) may call them all the same.

export const mostBlasts = 4, mostWashes = 3
/** Seconds after which the grass stands as it did. */
const over = 3.2
type Blast = { x: number, z: number, reach: number, age: number, since: number, fresh: boolean }

class Gusts {
  readonly uniforms = {
    /** x, z, reach, and the meadow's own time at which it began. */ blasts: { value: Array.from({ length: mostBlasts }, () => new T.Vector4(0, 0, 0, -1e6)) },
    /** x, z, reach, power. */ washes: { value: Array.from({ length: mostWashes }, () => new T.Vector4()) },
    /** How many of each. */ stirred: { value: new T.Vector2() },
    /** 1: the great gust turns the field to silver. 0: it only bends it. Where the lens stands still for minutes that wave reads as a fault in the light. */ silvering: { value: 1 },
  }
  private readonly list: Blast[] = []
  private readonly below: { x: number, z: number, reach: number, power: number }[] = []
  private turn = 0

  blast(x: number, z: number, reach: number, age = 0) {
    if (age > over) return
    const known = this.list.find(b => Math.abs(b.x - x) + Math.abs(b.z - z) < .01 && Math.abs(b.age - age) < .7)
    if (known) { known.age = age; return }
    if (this.list.length >= mostBlasts) this.list.shift()
    this.list.push({ x, z, reach, age, since: NaN, fresh: true })
  }
  downwash(x: number, z: number, reach: number, power = 1) {
    if (power > .01 && this.below.length < mostWashes) this.below.push({ x, z, reach, power: Math.min(1.4, power) })
  }

  /** The meadow takes them in, once a picture. torn is called for each blast that is new and, a little, for each rotor.
   *  press gets twelve strokes a picture from a rotor that hangs low, outwards on a ring that turns: that grass stays down for a while when it has gone. */
  settle(now: number, dt: number, torn: (x: number, z: number, reach: number, much: number) => void, press?: (x: number, z: number, nx: number, nz: number) => void) {
    const { list, below, uniforms: { blasts, washes, stirred } } = this
    for (const b of list) {
      if (Number.isNaN(b.since)) b.since = now - b.age
      if (b.fresh) { b.fresh = false; torn(b.x, b.z, b.reach, 1) }
    }
    for (let i = list.length - 1; i >= 0; i--) if (now - list[i].since > over) list.splice(i, 1)
    list.forEach((b, i) => blasts.value[i].set(b.x, b.z, b.reach, b.since))
    below.forEach((w, i) => { washes.value[i].set(w.x, w.z, w.reach, w.power); if (dt > 0) torn(w.x, w.z, w.reach, dt * w.power) })
    if (dt > 0 && press) for (const w of below) for (let i = 0; i < 12 && w.power > .45; i++) {
      const a = this.turn += 2.399963, r = .3 + 6.4 * Math.sqrt(a * .618034 % 1), nx = Math.cos(a), nz = Math.sin(a)
      press(w.x + nx * r, w.z + nz * r, nx, nz)
    }
    stirred.value.set(list.length, below.length)
    // A picture without a step of time keeps the rotor over its grass.
    if (dt > 0) below.length = 0
  }
  /** Metres from a square to the nearest of them, below zero inside one. */
  reaches(x: number, z: number) {
    for (const b of this.list) if (Math.hypot(x - b.x, z - b.z) < b.reach) return true
    for (const w of this.below) if (Math.hypot(x - w.x, z - w.z) < w.reach) return true
    return false
  }
  reset() { this.list.length = this.below.length = 0; this.uniforms.stirred.value.set(0, 0) }
}
/** The great gust: a wall of wind crosses the valley and lays the whole meadow over in one silver wave. It is as fast as a car, so one may race it.
 *  The next one is 90 seconds behind even for a car that drives from one end of a circuit to the other to meet it. */
export const front = { /** metres between two of them */ apart: 4200, /** metres a second */ speed: 31, /** how deep it is */ deep: 95 } as const
/** Metres that a place lies behind the last front, 0 where it is just arriving. Places are metres of the whole valley, like in windAt. */
export function behindFront(x: number, z: number, time: number) {
  const along = (.921 * x + .39 * z + time * front.speed) / front.apart
  return (along - Math.floor(along)) * front.apart
}
/** One meadow is on the screen at a time. */
export const gusts = new Gusts()

export const gustGLSL = /* glsl */`
  uniform vec4 blasts[${mostBlasts}], washes[${mostWashes}];
  uniform vec2 stirred;
  // Adds to push, and returns how flat it lies.
  float stir(vec2 root, float phase, inout vec2 push) {
    float flat1 = 0.;
    for (int i=0;i<int(stirred.x);i++) {
      vec2 d = root - blasts[i].xy;
      float far1 = length(d), r = far1 / blasts[i].z;
      if (r >= 1.) continue;
      // The front is fast in the middle and tired at the rim.
      float since = now - blasts[i].w - .34*pow(r,1.7);
      if (since <= 0.) continue;
      float k = sqrt(1. - r) * smoothstep(0.,.05,since);
      push += d / max(.2,far1) * k * 3.1 * exp(-1.9*since) * cos(since*(7. + 2.*phase));
      flat1 = max(flat1,.86*k*exp(-1.5*since));
    }
    for (int i=0;i<int(stirred.y);i++) {
      vec2 d = root - washes[i].xy;
      float far1 = length(d), r = far1 / washes[i].z;
      if (r >= 1.) continue;
      float k = washes[i].w * smoothstep(0.,.10,r) * (1. - r);
      push += d / max(.2,far1) * k * (1.9 + 1.5*sin(far1*1.7 - now*19. + 2.4*phase)) + vec2(-d.y,d.x) / max(.2,far1) * k * .5*sin(now*13. + 6.28*phase);
      flat1 = max(flat1,.62*washes[i].w*(1. - r)*(1. - r));
    }
    return min(.92,flat1);
  }
`
