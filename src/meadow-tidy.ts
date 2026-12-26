import * as T from 'three'

// Places where somebody works or plays keep a short, tidy lawn without
// flowers or bushes: round a tent, along a wall that is being painted, below a
// table. Whoever sets such a place says so and takes it back when he leaves.
//
//   const lawn = tidy.keep(x, z, radius)            // 4 cm, a metre and a half of ragged edge
//   const lawn = tidy.keep(x, z, radius, .045)      // mown today: finer, of one height, and lighter than the meadow round it
//   const lawn = tidy.keep(x, z, radius, 0)         // nothing grows there
//   const free = tidy.bushes(x, z, radius)          // only the bushes step aside: no lens stands in one
//   lawn()                                          // as it was

export const mostLawns = 16
export type Lawn = { readonly x: number, readonly z: number, readonly radius: number, readonly tall: number }

class Tidy {
  /** Another number whenever a place has come or gone. Nobody keeps a list of what was: whoever draws lawns knows which ones he drew. */
  version = 0
  readonly lawns: Lawn[] = []
  keep(x: number, z: number, radius: number, tall = .08) {
    const lawn = { x, z, radius, tall }
    this.lawns.push(lawn)
    this.version++
    return () => {
      const at = this.lawns.indexOf(lawn)
      if (at < 0) return
      this.lawns.splice(at, 1)
      this.version++
    }
  }
  /** The grass and its flowers stand as they do; it costs no new map. */
  bushes(x: number, z: number, radius: number) { return this.keep(x, z, radius, Infinity) }
  holds(x: number, z: number, room = 0) { return this.lawns.some(l => Math.hypot(x - l.x, z - l.z) < l.radius + room) }
  readonly uniforms = { lawns: { value: Array.from({ length: mostLawns }, () => new T.Vector4()) }, lawnCount: { value: 0 } }
  /** For the map of the ground, whose metres are the whole valley's. */
  fill(origin: { x: number, y: number }) {
    const last = this.lawns.filter(l => l.tall < Infinity).slice(-mostLawns)
    last.forEach(({ x, z, radius, tall }, i) => this.uniforms.lawns.value[i].set(x + origin.x, z + origin.y, radius, tall))
    this.uniforms.lawnCount.value = last.length
  }
  /** The mown lawns for a ground that draws them itself where no blade stands (plain-meadow.ts). They look for themselves whether one has come or gone, each time the ground is drawn. */
  mownOn(origin: { x: number, y: number }): Record<'lawns' | 'lawnCount', T.IUniform> {
    const spots = Array.from({ length: mostLawns }, () => new T.Vector4())
    let seen = -1, count = 0
    const look = () => {
      if (seen === this.version) return
      seen = this.version
      const cut = this.lawns.filter(l => l.tall > 0 && l.tall < .06).slice(-mostLawns)
      cut.forEach(({ x, z, radius, tall }, i) => spots[i].set(x + origin.x, z + origin.y, radius, tall))
      count = cut.length
    }
    return { lawns: { get value() { look(); return spots } }, lawnCount: { get value() { look(); return count } } }
  }
}
export const tidy = new Tidy()

/** lawnAt(): 1 on a lawn that is kept shorter than a hand is broad, 0 beside it and where nothing grows. tidied(): how tall the grass may be at a place, given how tall it would be; herb loses its flowers there. */
export const tidyGLSL = /* glsl */`
  uniform vec4 lawns[${mostLawns}];
  uniform int lawnCount;
  float lawnAt(vec2 base, float rough) {
    float most = 0.;
    for (int i=0;i<lawnCount;i++) if (lawns[i].w > 0. && lawns[i].w < .06)
      most = max(most,1. - smoothstep(-.9,.9,distance(base,lawns[i].xy) - lawns[i].z + 1.2*(rough - .5)));
    return most;
  }
  float tidied(vec2 base, float tall, float rough, inout vec4 what) {
    for (int i=0;i<lawnCount;i++) {
      float in1 = 1. - smoothstep(-.9,.9,distance(base,lawns[i].xy) - lawns[i].z + 1.2*(rough - .5));
      tall = mix(tall,min(tall,lawns[i].w * 2.),in1);
      what.a *= 1. - in1;
      what.g *= 1. - in1;
    }
    return tall;
  }
`
