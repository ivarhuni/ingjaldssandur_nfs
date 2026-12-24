import type { SkyLight } from './sky'

// The last look of the picture before the colour grade: exposure, a filmic
// curve and how far scattered light spreads. The curve has a soft toe, a
// straight middle and a long shoulder that rolls lamps, sun glints and snow
// into white instead of cutting them off. Values are linear light, where 1 is
// what a white wall in the sun writes.

export type PictureLook = Readonly<{
  exposure: number  // multiplies the light before the curve
  toe: number       // 1 leaves the shadows alone, more deepens them
  shoulder: number  // where the straight part ends (linear)
  white: number     // the light that reaches full white
  bloom: number     // share of the light the lens scatters
  shafts: number    // strength of light shafts past ridges and cloud edges
  vividness: number // saturation of the midtones, before the shoulder
}>

const looks: Record<SkyLight | 'room', PictureLook> = {
  day:    { exposure: 1.10, toe: 1.32, shoulder: .56, white: 5.5, bloom: .055, shafts: .30, vividness: 1.06 },
  sunset: { exposure: 1.20, toe: 1.32, shoulder: .54, white: 6.5, bloom: .085, shafts: .75, vividness: 1.08 },
  aurora: { exposure: 1.12, toe: 1.16, shoulder: .56, white: 6.0, bloom: .11,  shafts: .16, vividness: 1.06 },
  rain:   { exposure: 1.10, toe: 1.32, shoulder: .56, white: 6.0, bloom: .09,  shafts: .20, vividness: 1.00 },
  // Hlaða and other indoor sets without a sky of their own.
  room:   { exposure: 1.06, toe: 1.14, shoulder: .56, white: 6.0, bloom: .075, shafts: 0,   vividness: 1.03 },
}

export function pictureLook(light?: SkyLight, winter = false): PictureLook {
  const look = looks[light ?? 'room']
  // Snow already fills the frame with light: hold the exposure and the glow back.
  return winter && light ? { ...look, exposure: look.exposure * (light === 'day' ? .70 : .90), bloom: look.bloom * .7, white: look.white * 1.2 } : look
}

/** One channel. Identity between the toe and the shoulder; 0 stays 0 and white maps to 1. */
export function toneChannel(x: number, look: Pick<PictureLook, 'toe' | 'shoulder' | 'white'>) {
  const m = .18, { shoulder: s, white, toe } = look
  if (x <= 0) return 0
  if (x < m) return m * (x / m) ** toe
  if (x <= s) return x
  // An exponential that leaves the straight part with slope 1. The tail is
  // rescaled so that it lands on 1 at the white point.
  const room = 1 - s, end = 1 - Math.exp(-(white - s) / room)
  return s + room * Math.min(1, (1 - Math.exp(-(x - s) / room)) / end)
}

export const toneCurveGLSL = /* glsl */`
  uniform vec4 curve;  // exposure, toe, shoulder, white
  vec3 toneChannels(vec3 x) {
    const float m = .18;
    float room = 1. - curve.z;
    vec3 low = m * pow(max(x, 0.) / m, vec3(curve.y));
    vec3 high = curve.z + room * min(vec3(1.), (1. - exp((curve.z - x) / room)) / (1. - exp((curve.z - curve.w) / room)));
    return mix(mix(low, x, step(vec3(m), x)), high, step(vec3(curve.z), x));
  }
  // Rolling each channel alone turns a bright orange yellow and a bright blue
  // cyan. Rolling only the peak keeps the hue but never lets a lamp go white.
  // Film sits between: keep most of the hue and let real highlights bleach.
  vec3 toneCurve(vec3 x) {
    vec3 split = toneChannels(x);
    float peak = max(x.r, max(x.g, x.b));
    if (peak < curve.z) return split;
    float top = toneChannels(vec3(peak)).r;
    float bleach = 1. - 1. / (1. + .16 * max(0., peak - curve.z));
    vec3 whole = mix(x * (top / peak), vec3(top), bleach);
    return mix(split, whole, .62);
  }
`
