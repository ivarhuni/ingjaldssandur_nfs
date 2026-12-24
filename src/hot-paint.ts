import type * as T from 'three'

// While a nitro bottle burns, the metal round the pipes and over the driven
// wheels grows hot: dull red first, then orange, and it is a second or two before
// it has cooled down again. The bodywork reads one number for each car
// (src/grime.ts), src/nitro-show.ts writes it.

const hot = new WeakMap<T.Object3D, T.IUniform<number>>()
/** The bodywork of this car glows with this number, 0 to 1. */
export const glowsWith = (root: T.Object3D, heat: T.IUniform<number>) => { hot.set(root, heat) }
export const heatOn = (root: T.Object3D) => hot.get(root)

/** Metal takes its time: this follows the flame, slower on the way down. */
export function warmed(now: number, flame: number, dt: number) {
  const next = now + (flame - now) * -Math.expm1(-dt * (flame > now ? 2.3 : .85))
  return flame === 0 && next < .012 ? 0 : next
}

/** For the fragment shader of a panel: grimeAt, grimeAxles and grimeBody are those of src/grime.ts. unless is true where nothing glows. */
export const hotPaint = (unless: string) => /* glsl */`
  if (grimeHot > 0. && !(${unless})) {
    float r = grimeAxles.z;
    // The lower edge of the tail, up and forward from there, and the rim of the rear arches.
    float stern = smoothstep(grimeBody.y - 1.15,grimeBody.y - .05,grimeAt.z) * exp(-max(grimeAt.y - .95*r,0.) / (.85*r));
    float arch = length(vec2(grimeAt.z - grimeAxles.y,grimeAt.y - r)) - r;
    float rim = exp(-max(arch,0.) / .10) * smoothstep(.74,.96,abs(grimeAt.x) / grimeAxles.w) * smoothstep(-.6*r,.2*r,grimeAt.y);
    float q = grimeHot * clamp(max(stern,.85*rim),0.,1.);
    gl_FragColor.rgb += vec3(1.55*q*q,.52*q*q*q,.10*q*q*q*q);
  }
`