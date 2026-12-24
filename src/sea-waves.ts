import * as T from 'three'
import type { SkyLight } from './sky'

// The shape of the sea, once for the processor and once for the graphics card.
// Boats, barrels and seals ask SeaWaves.height() and ride the very waves the
// picture shows, because both sides read the same few numbers.
//
// Two long swells come in from the open fjord. They feel the bottom: they slow
// down and follow the curve of the beach, stand up, lean over and break, and
// what is left runs up the sand. Eight shorter waves ride on them and answer
// the wind of the day. d is the distance off the tide line in metres, positive
// at sea.

/** How the sea is today. wind 0 is a mirror and 1 a gale, swell scales the long waves, from is the way the wind waves run (radians, 0 is towards the beach). */
export interface SeaWeather { wind: number, swell: number, from: number }
export const seaWeather: Readonly<Record<SkyLight, SeaWeather>> = {
  day: { wind: .52, swell: 1, from: .38 },
  sunset: { wind: .30, swell: .92, from: .25 },
  aurora: { wind: .24, swell: .78, from: -.3 },
  rain: { wind: .92, swell: 1.42, from: .55 },
}

export const chopCount = 8
const lengths = [27, 18.2, 12.1, 8.0, 5.3, 3.6, 2.45, 1.7]
const spread = [.12, -.42, .55, -.18, .82, -.74, .30, -1.05]
const steep = [.105, .108, .118, .115, .108, .092, .070, .050]
const g = 9.81, tau = Math.PI * 2

// The two swells: seconds between crests, height of a crest in deep water, how
// much they run along the beach, and where they start.
const swells = [
  { seconds: 8.4, tall: .66, along: .0052, start: .4 },
  { seconds: 6.1, tall: .46, along: -.0094, start: 2.9 },
] as const

/** The table of the swells: rows of [phase 1, height 1, phase 2, height 2] and [sharpness, breaking, wind waves, bed]. */
export const shoalFrom = -48, shoalStep = 1.5, shoalCount = 256
const shoalEnd = shoalFrom + shoalStep * (shoalCount - 1)
/** Shorelines are kept every so many metres of easting. */
export const shoreFrom = -4800, shoreStep = 12, shoreCount = 801

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How deep the bed of the bay lies off the sand, in metres. */
export const bedDepth = (d: number) => d < 0 ? d * .046 : Math.min(d * .046, 8) + Math.max(0, d - 174) * .03

function waveNumber(omega: number, depth: number) {
  // Newton on omega² = g k tanh(k h).
  const h = Math.max(.12, depth)
  let k = omega * omega / g / Math.sqrt(Math.tanh(omega * omega * h / g))
  for (let i = 0; i < 6; i++) {
    const t = Math.tanh(k * h), f = g * k * t - omega * omega, df = g * t + g * k * h * (1 - t * t)
    k -= f / df
  }
  return k
}

function shoalTable(weather: SeaWeather) {
  const table = new Float32Array(shoalCount * 8), row = shoalCount * 4
  swells.forEach(({ seconds, tall }, i) => {
    const omega = tau / seconds, deep = waveNumber(omega, bedDepth(shoalEnd))
    const speed = (k: number, h: number) => omega / k * .5 * (1 + 2 * k * h / Math.sinh(Math.min(20, 2 * k * h)))
    const off = speed(deep, bedDepth(shoalEnd))
    let phase = 0
    for (let j = 0; j < shoalCount; j++) {
      const d = shoalFrom + j * shoalStep, h = Math.max(.12, bedDepth(d)), k = waveNumber(omega, h)
      phase += Math.min(k, .62) * shoalStep
      // A wave that slows down grows, until the bed holds it no longer.
      const grown = tall * weather.swell * Math.sqrt(off / speed(k, h)) * (1 + .18 * smooth(150, 45, d)), most = .40 * h + .115 * weather.swell
      const up = Math.min(grown, most) * smooth(-14, -2, d)
      table[j * 4 + i * 2] = phase
      table[j * 4 + i * 2 + 1] = up
      if (i === 0) {
        const steepness = up / h
        table[row + j * 4] = Math.min(1, smooth(.05, .36, steepness) * smooth(-6, 4, d))
        table[row + j * 4 + 1] = smooth(.86, 1.0, most > 0 ? grown / most : 0) * smooth(0, 9, d) * smooth(78, 44, d)
      }
    }
  })
  for (let j = 0; j < shoalCount; j++) {
    const d = shoalFrom + j * shoalStep
    table[row + j * 4 + 2] = .10 * smooth(-10, 2, d) + .90 * smooth(6, 82, d)
    table[row + j * 4 + 3] = bedDepth(d)
  }
  return table
}

export interface SeaPoint {
  /** Height of the water, metres. */ y: number
  /** How steep it is towards +x and +z. */ sx: number, sz: number
  /** How fast it rises, m/s, and how the water itself goes, m/s. */ up: number, vx: number, vz: number
  /** 0 to 1: a wave is breaking right here. */ breaking: number
}
export const seaPoint = (): SeaPoint => ({ y: 0, sx: 0, sz: 0, up: 0, vx: 0, vz: 0, breaking: 0 })

export class SeaWaves {
  readonly table: Float32Array<ArrayBuffer>
  /** The tide line, and a gentler copy of it that the crests follow. */
  readonly shore = new Float32Array(shoreCount)
  readonly curve = new Float32Array(shoreCount)
  private readonly chop: { kx: number, kz: number, omega: number, tall: number, start: number, ux: number, uz: number, k: number }[]
  readonly uniforms
  private readonly shoal: T.DataTexture
  private readonly line: T.DataTexture

  constructor(shoreline: (x: number) => number, readonly weather: SeaWeather) {
    const table = this.table = shoalTable(weather)
    for (let i = 0; i < shoreCount; i++) this.shore[i] = shoreline(shoreFrom + i * shoreStep)
    // Crests do not copy every rock of the coast.
    const reach = 11
    for (let i = 0; i < shoreCount; i++) {
      let sum = 0, total = 0
      for (let j = -reach; j <= reach; j++) {
        const w = Math.exp(-.5 * (j / 4.6) ** 2)
        sum += w * this.shore[Math.min(shoreCount - 1, Math.max(0, i + j))]
        total += w
      }
      this.curve[i] = sum / total
    }
    this.chop = lengths.map((length, i) => {
      const k = tau / length, way = weather.from + spread[i] * (1.15 - .3 * weather.wind)
      const ux = Math.sin(way), uz = Math.cos(way)
      return { k, ux, uz, kx: k * ux, kz: k * uz, omega: Math.sqrt(g * k), tall: steep[i] / k * (weather.wind * (i < 3 ? 1.1 : .95) + (i > 3 ? .10 : .05)), start: (i * 2.399) % tau }
    })
    this.shoal = new T.DataTexture(table, shoalCount, 2, T.RGBAFormat, T.FloatType)
    this.shoal.name = 'Sea | how the swell meets the beach'
    this.shoal.needsUpdate = true
    const lines = new Float32Array(shoreCount * 2)
    for (let i = 0; i < shoreCount; i++) { lines[2 * i] = this.shore[i]; lines[2 * i + 1] = this.curve[i] }
    this.line = new T.DataTexture(lines, shoreCount, 1, T.RGFormat, T.FloatType)
    this.line.name = 'Sea | the tide line'
    this.line.needsUpdate = true
    this.uniforms = {
      seaShoal: { value: this.shoal as T.Texture }, seaShore: { value: this.line as T.Texture },
      // kx, kz, phase now, height
      seaChop: { value: this.chop.map(c => new T.Vector4(c.kx, c.kz, 0, c.tall)) },
      // phase of either swell now, the clock, the wind
      seaNow: { value: new T.Vector4(0, 0, 0, weather.wind) },
    }
    this.at(0)
  }

  /** Puts the picture at this second of the sea. */
  at(t: number) {
    const { seaChop, seaNow } = this.uniforms
    this.chop.forEach((c, i) => { seaChop.value[i].z = (c.start - c.omega * t) % tau })
    seaNow.value.x = (swells[0].start + tau / swells[0].seconds * t) % tau
    seaNow.value.y = (swells[1].start + tau / swells[1].seconds * t) % tau
    seaNow.value.z = t
  }

  private along(line: Float32Array, x: number) {
    const u = Math.min(shoreCount - 1.001, Math.max(0, (x - shoreFrom) / shoreStep)), i = Math.floor(u), f = u - i
    return line[i] * (1 - f) + line[i + 1] * f
  }
  /** Metres off the tide line, positive at sea. */
  offshore(x: number, z: number) { return this.along(this.shore, x) - z }

  // Everything at the resting place (x, z) of a drop of water: where it is now.
  private readonly drop = { x: 0, y: 0, z: 0, sx: 0, sz: 0, up: 0, vx: 0, vz: 0, breaking: 0 }
  private stir(x: number, z: number, t: number, full: boolean) {
    const { drop, table } = this, row = shoalCount * 4
    drop.x = drop.y = drop.z = drop.sx = drop.sz = drop.up = drop.vx = drop.vz = 0
    const line = this.along(this.curve, x), d = line - z
    const bend = full ? (this.along(this.curve, x + 6) - this.along(this.curve, x - 6)) / 12 : 0
    // Sand bars: the waves do not break in one straight row.
    const bar = d + 8 * Math.sin(.0231 * x + .6) + 4.5 * Math.sin(.0713 * x - 1.1)
    const group = .80 + .20 * Math.sin(.019 * x + .011 * d + .09 * t)
    const read = (offset: number, at: number) => {
      const u = Math.min(shoalCount - 1.001, Math.max(0, (at - shoalFrom) / shoalStep)), i = Math.floor(u), f = u - i
      return table[offset + i * 4] * (1 - f) + table[offset + i * 4 + 4] * f
    }
    const far = Math.max(0, d - shoalEnd)
    const sharp = read(row, bar)
    drop.breaking = 0
    for (let i = 0; i < 2; i++) {
      const s = swells[i], omega = tau / s.seconds
      const u = Math.min(shoalCount - 1.001, Math.max(0, (d - shoalFrom) / shoalStep)), j = Math.floor(u)
      const k = (table[j * 4 + 4 + i * 2] - table[j * 4 + i * 2]) / shoalStep
      const phase = table[j * 4 + i * 2] + k * (u - j) * shoalStep + far * k + s.along * x + omega * t + s.start
      const tall = read(i * 2 + 1, bar) * group, c = Math.cos(phase), n = Math.sin(phase), half = Math.max(1e-4, .5 + .5 * c), p = 1 + 3.2 * sharp
      const peak = Math.pow(half, p)
      drop.y += tall * (c + (1.35 * peak - .38 - c) * sharp)
      if (!full) continue
      const slope = -n * (1 + (1.35 * p * .5 * peak / half - 1) * sharp) * tall
      // The crest moves with rising phase: towards the beach.
      drop.sx += slope * (k * bend + s.along)
      drop.sz -= slope * k
      drop.up += slope * omega
      drop.vz += omega * tall * Math.max(-.25, c)
      if (!i) drop.breaking = read(row + 1, bar) * smooth(.45, .95, c) * smooth(.62, .85, group)
    }
    const windy = read(row + 2, d)
    for (const c of this.chop) {
      const th = c.kx * x + c.kz * z - c.omega * t + c.start, a = c.tall * windy, cos = Math.cos(th), sin = Math.sin(th)
      drop.y += a * cos
      drop.x -= c.ux * a * sin
      drop.z -= c.uz * a * sin
      if (!full) continue
      drop.sx -= c.kx * a * sin
      drop.sz -= c.kz * a * sin
      drop.up += c.omega * a * sin
      drop.vx += c.ux * a * c.omega * cos
      drop.vz += c.uz * a * c.omega * cos
    }
    return drop
  }

  /** Height of the water over a place, in metres. */
  height(x: number, z: number, t: number) {
    // The crests lean together, so the drop above a place came from beside it.
    let d = this.stir(x, z, t, false)
    d = this.stir(x - d.x, z - d.z, t, false)
    return this.stir(x - d.x, z - d.z, t, false).y
  }

  /** The same, with its slope, its rise and the way the water goes. */
  read(x: number, z: number, t: number, out: SeaPoint) {
    let d = this.stir(x, z, t, false)
    d = this.stir(x - d.x, z - d.z, t, false)
    d = this.stir(x - d.x, z - d.z, t, true)
    out.y = d.y; out.sx = d.sx; out.sz = d.sz; out.up = d.up; out.vx = d.vx; out.vz = d.vz; out.breaking = d.breaking
    return out
  }

  dispose() { this.shoal.dispose(); this.line.dispose() }
}

/** The same sea on the card. seaStir gives where a drop has moved to, seaSlope how steep the water is, both from its resting place. */
export const seaWavesGLSL = /* glsl */`
  uniform highp sampler2D seaShoal, seaShore;
  uniform vec4 seaChop[${chopCount}], seaNow;
  vec2 seaLine(float x) {
    float u = clamp((x - (${shoreFrom.toFixed(1)}))/${shoreStep.toFixed(1)},0.,${(shoreCount - 1.001).toFixed(3)}), i = floor(u);
    return mix(texelFetch(seaShore,ivec2(int(i),0),0).rg,texelFetch(seaShore,ivec2(int(i) + 1,0),0).rg,u - i);
  }
  vec4 seaRow(float d, int row) {
    float u = clamp((d - (${shoalFrom.toFixed(1)}))/${shoalStep.toFixed(1)},0.,${(shoalCount - 1.001).toFixed(3)}), i = floor(u);
    return mix(texelFetch(seaShoal,ivec2(int(i),row),0),texelFetch(seaShoal,ivec2(int(i) + 1,row),0),u - i);
  }
  float seaBar(float x, float d) { return d + 8.*sin(.0231*x + .6) + 4.5*sin(.0713*x - 1.1); }
  // Phases and how fast they turn with the distance off the beach.
  void seaPhases(float x, float d, out vec2 phase, out vec2 k) {
    float u = clamp((d - (${shoalFrom.toFixed(1)}))/${shoalStep.toFixed(1)},0.,${(shoalCount - 1.001).toFixed(3)}), i = floor(u);
    vec2 a = texelFetch(seaShoal,ivec2(int(i),0),0).rb, b = texelFetch(seaShoal,ivec2(int(i) + 1,0),0).rb;
    k = (b - a)/${shoalStep.toFixed(1)};
    phase = a + k*((u - i)*${shoalStep.toFixed(1)} + max(0.,d - ${shoalEnd.toFixed(1)})) + vec2(${swells[0].along},${swells[1].along})*x + seaNow.xy;
  }
  float seaGroup(float x, float d) { return .80 + .20*sin(.019*x + .011*d + .09*seaNow.z); }
  // coarse: metres between two points of the mesh here. Waves it cannot show stay out of it.
  vec3 seaStir(vec2 p, float coarse, out vec4 surf) {
    float d = seaLine(p.x).y - p.y, bar = seaBar(p.x,d);
    vec4 tall = seaRow(bar,0), way = seaRow(bar,1);
    vec2 phase, k;
    seaPhases(p.x,d,phase,k);
    float group = seaGroup(p.x,d), sharp = way.x;
    vec2 c = cos(phase), peak = pow(max(vec2(1e-4),.5 + .5*c),vec2(1. + 3.2*sharp));
    vec2 up = tall.ga*group*mix(c,1.35*peak - .38,sharp);
    vec3 to = vec3(0.,up.x + up.y,0.);
    // The lip runs ahead of its foot and comes down in front of it.
    float lip = way.y*smoothstep(.30,1.,c.x)*smoothstep(.62,.85,group);
    to.z += lip*lip*tall.g*2.7;
    to.y += lip*(1. - lip)*tall.g*.55;
    surf = vec4(lip,sin(phase.x),way.y,d);
    float windy = seaRow(d,1).z;
    for (int i=0;i<${chopCount};i++) {
      vec4 w = seaChop[i];
      float n = length(w.xy), a = w.w*windy*(1. - smoothstep(.18,.42,coarse*n*.15915494));
      if (a < 1e-4) continue;
      float th = dot(w.xy,p) + w.z;
      to += vec3(-w.x/n*sin(th),cos(th),-w.y/n*sin(th))*a;
    }
    return to;
  }
  // Slope of the water. lost gathers what is too fine for a pixel this wide; pinch is how hard the wind waves crowd together.
  vec2 seaSlope(vec2 p, float wide, out float lost, out float pinch, out float height) {
    vec2 line = seaLine(p.x);
    float d = line.y - p.y, bar = seaBar(p.x,d), bend = (seaLine(p.x + 6.).y - seaLine(p.x - 6.).y)/12.;
    vec4 tall = seaRow(bar,0), way = seaRow(bar,1);
    vec2 phase, k;
    seaPhases(p.x,d,phase,k);
    float sharp = way.x;
    vec2 c = cos(phase), s = sin(phase), half_ = max(vec2(1e-4),.5 + .5*c), e = vec2(1. + 3.2*sharp), peak = pow(half_,e);
    vec2 a = tall.ga*seaGroup(p.x,d);
    vec2 turn = -s*mix(vec2(1.),1.35*e*.5*peak/half_,sharp)*a;
    vec2 g = vec2(dot(turn,k*bend + vec2(${swells[0].along},${swells[1].along})),-dot(turn,k));
    height = dot(a,mix(c,1.35*peak - .38,sharp));
    float windy = seaRow(d,1).z;
    lost = 0.;
    pinch = 0.;
    for (int i=0;i<${chopCount};i++) {
      vec4 w = seaChop[i];
      float n = length(w.xy), seen = 1. - smoothstep(.22,.60,wide*n*.15915494), a = w.w*windy;
      lost += a*a*n*n*.5*(1. - seen*seen);
      if (seen < .004) continue;
      float th = dot(w.xy,p) + w.z, up = cos(th)*a*seen;
      g -= w.xy*sin(th)*a*seen;
      height += up;
      pinch += up*n;
    }
    return g/max(.45,1. - pinch*.8);
  }
`
