import * as T from 'three'

// Places where somebody works or plays keep a short, tidy lawn without
// flowers or bushes: round a tent, along a wall that is being painted, below a
// table. Whoever sets such a place says so and takes it back when he leaves.
//
//   const lawn = tidy.keep(x, z, radius)            // 4 cm, a metre and a half of ragged edge
//   const lawn = tidy.keep(x, z, radius, 0)         // nothing grows there
//   const free = tidy.bushes(x, z, radius)          // only the bushes step aside: no lens stands in one
//   lawn()                                          // as it was

export const mostLawns = 16
export type Lawn = { readonly x: number, readonly z: number, readonly radius: number, readonly tall: number }

class Tidy {
  /** Every place that has come or gone, in order. */
  private readonly changes: Lawn[] = []
  /** Another number whenever one has. */
  get version() { return this.changes.length }
  since(version: number): readonly Lawn[] { return this.changes.slice(version) }
  readonly lawns: Lawn[] = []
  keep(x: number, z: number, radius: number, tall = .08) {
    const lawn = { x, z, radius, tall }
    this.lawns.push(lawn)
    this.changes.push(lawn)
    return () => {
      const at = this.lawns.indexOf(lawn)
      if (at < 0) return
      this.lawns.splice(at, 1)
      this.changes.push(lawn)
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
}
export const tidy = new Tidy()

/** tidied(): how tall the grass may be at a place, given how tall it would be; herb loses its flowers there. */
export const tidyGLSL = /* glsl */`
  uniform vec4 lawns[${mostLawns}];
  uniform int lawnCount;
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
