import type { Vector3 } from 'three'
import { activeGraphics } from './graphics'
import type { particleDetail } from './particle-detail'

// A rising, ragged sheet follows the rear contact patch. Its lower edge
// follows the road grade and its outer edge curls up away from the car.
// The second pool carries individual ballistic droplets in the same light.
export const rainVertex = /* glsl */ `
  uniform float seconds;
  uniform float activity;
  uniform vec3 trackingVelocity;
  attribute vec4 birth;
  attribute vec4 motion;
  attribute vec4 shape;
  attribute vec4 shade; // tail lamp, following beam, sediment and opacity
  varying vec2 local;
  varying vec4 pigment;
  varying vec2 phase;

  void main() {
    float age = seconds - birth.w;
    float f = age / max(.001, motion.w);
    if (age < 0. || f >= 1.) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    vec2 q = position.xy;
    local = q;
    phase = vec2(f, abs(shape.w));
    float lamp = shade.r * (1. - smoothstep(.018, .132, age));
    vec3 water = mix(vec3(.48, .67, .81), vec3(.222, .189, .163), shade.b);
    #ifdef WATER_WAKE
      // Aerated water reflects the cold sky, even on a muddy road.
      water = mix(water, vec3(.51,.71,.89), .39) * waterRim(birth.xyz);
    #endif
    water += shade.g * vec3(.51, .63, .72);
    pigment = vec4(sprayCount > 0 ? water : mix(water, vec3(1., .082, .048), lamp), shade.a);

    float drag = (1. - exp(-4.4 * age)) / 4.4;
    vec3 p = birth.xyz + motion.xyz * drag;
    #ifdef CLOUD
      float size = abs(shape.x) * (.34 + 1.81 * sqrt(f));
      float crest = .5 + .5 * q.x;
      vec4 camera;
      #ifdef WATER_WAKE
        // Spread the film along the wheel path. A narrow root fans out
        // into fine strands with a lofted edge above the heavier sheet.
        vec3 across = vec3(shape.y, 0., shape.z);
        vec3 ahead = vec3(across.z, 0., -across.x);
        float thrust = dot(ahead, motion.xyz);
        ahead.y = motion.y / max(.1, thrust);
        float mist = step(0., -shape.w);
        float speed = smoothstep(2., 15., thrust);
        float trail = .5 + .5 * q.y;
        float flutter = .73 + .51 * fract(phase.y);
        float spread = size * (.44 + .67 * trail + .37 * mist);
        float sweep = size * (1.03 + .56 * speed - .26 * mist);
        // The water sheet breaks away from its dense base. Drag arrests
        // the droplets as the top rolls out over the lip of the sheet.
        float peel = smoothstep(.0, .24, age) * (1. - .65 * f);
        float lip = crest * (.41 + .59 * trail);
        p += across * sign(shape.x) * (lip * peel * (.61 + .48 * speed));
        p += across * sign(shape.x) * (spread * q.x + .13 * sweep * q.y)
          - ahead * (sweep * q.y + .21 * spread * q.x);
        p.y += .055 + size * (.10 + .62 * crest + .16 * lip + mist * (.49 - .42 * q.y))
          * flutter * (1. - .53 * f);
        phase.y = shape.w;
        camera = modelViewMatrix * vec4(p, 1.);
        float exposure = .51 + 1.24 * crest + .24 * mist;
        pigment.a *= 1.17 - .29 * mist;
      #else
        if (shape.w < 0.) {
          // Suspended mist stays visible above the sheet at grazing angles.
          // Let its finer particles pick up more sky than the heavier silt.
          float height = .1 + size * (.43 + .23 * fract(phase.y));
          p.y += height;
          camera = modelViewMatrix * vec4(p, 1.);
          camera.xy += q * vec2(size * 1.34, height * .91);
          crest = .5 + .5 * q.y;
          pigment.rgb = mix(pigment.rgb, vec3(.7,.81,.91), .23 * crest);
        } else {
          vec3 across = vec3(shape.y, 0., shape.z);
          vec3 ahead = vec3(across.z, 0., -across.x);
          ahead.y = motion.y / max(.1, dot(ahead, motion.xyz));
          float lift = (.18 + .63 * crest) * (.78 + .39 * fract(shape.w));
          p += size * (across * sign(shape.x) * q.x - ahead * (1.32 * q.y + .43 * q.x));
          p.y += .044 + size * lift * (1. - .54 * f);
          camera = modelViewMatrix * vec4(p, 1.);
        }
        float exposure = .47 + 1.06 * crest + .24 * q.y;
      #endif
      if (sprayCount > 0) pigment.rgb = scatterLight(p, pigment.rgb);
      pigment.rgb *= exposure;
      pigment.a *= (1. - f) * (1. - f) * mix(.67, 1., activity);
    #else
      p.y += shape.y * drag - 4.905 * age * age;
      vec4 camera = modelViewMatrix * vec4(p, 1.);
      vec3 v = motion.xyz;
      v.y += shape.y;
      v = v * (1. - 4.4 * drag) - trackingVelocity;
      v.y -= 9.81 * age;
      vec3 velocity = mat3(modelViewMatrix) * v;
      vec2 projected = velocity.xy + camera.xy * velocity.z / max(.1, -camera.z);
      vec2 axis = normalize(projected + vec2(.0001));
      float streak = min(.124, length(projected) * (.0014 + shape.w * .0036));
      #ifdef WATER_WAKE
        // Tiny bright drops freeze at the leading edge of the wake.
        streak *= 1. - .71 * shape.z;
      #endif
      camera.xy += q.y * axis * (shape.x + streak * mix(.44, 1., activity))
        + q.x * vec2(axis.y, -axis.x) * shape.x;
      if (sprayCount > 0) pigment.rgb = scatterLight(p, pigment.rgb);
      #ifdef WATER_WAKE
        pigment.rgb *= .90 + 3.3 * shape.z;
      #else
        pigment.rgb *= .74 + 1.52 * shape.z;
      #endif
      pigment.a *= (1. - smoothstep(.44, 1., f)) * mix(.53, 1., activity);
    #endif
    pigment.a *= beforeReuse() * smoothstep(1.15, 3.35, -camera.z) * (1. - smoothstep(58., 95., -camera.z));
    gl_Position = projectionMatrix * camera;
  }
`

export const rainFragment = /* glsl */ `
  uniform sampler2D flow;
  varying vec2 local;
  varying vec4 pigment;
  varying vec2 phase;
  void main() {
    vec4 c = pigment;
    #ifdef CLOUD
      vec2 seed = vec2(phase.y, phase.y * .73);
      #ifdef WATER_WAKE
        // Two filtered samples. Follow the length of the sheet instead of
        // crossing the car. Thin highlights shear apart as the spray slows.
        float mist = step(0., -phase.y);
        vec2 uv = local * vec2(.39, .10 + .09 * mist) - vec2(.03,.17) * phase.x;
        float wash = texture2D(flow, seed + uv).r - .5;
        float lace = texture2D(flow, seed + uv * vec2(3.37,3.26) + vec2(.08 * wash, -.11 * phase.x)).r;
        float line = smoothstep(.51,.78,lace + .29 * wash);
        float edge = dot(local,local) * (1. - .2 * wash);
        c.a *= (1. - smoothstep(.06, .89, edge)) * (.43 + .47 * wash + .93 * line);
        c.rgb *= .88 + .53 * line + .48 * wash;
      #else
        vec2 field = local * vec2(.32, .115);
        float wash = texture2D(flow, seed + field - phase.xx * vec2(.14, .08)).r;
        float foam = texture2D(flow, seed + field * 3.76 + wash * .11 - phase.xx * .39).r;
        float r = length(local) + .78 * (.53 - wash) + .39 * (.48 - foam);
        float beads = smoothstep(.49, .72, foam);
        c.a *= (1. - smoothstep(.12, .97, r)) * (.37 + .68 * wash + .77 * beads);
        c.rgb *= .5 + .79 * wash + .69 * beads;
      #endif
    #else
      #ifdef WATER_WAKE
        vec2 tip = local - vec2(0., .38);
        float head = 1. - smoothstep(0., .33, dot(tip, tip));
        c.a *= (1. - smoothstep(.009, .94, dot(local, local))) * (.69 + .19 * local.y + .52 * head);
      #else
        c.a *= (1. - smoothstep(.025, 1., dot(local, local))) * (.74 + .26 * local.y);
      #endif
    #endif
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`

interface Pool {
  add(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number,
    a: number, b: number, c: number, d: number, tail: number, beam: number, mud: number, alpha: number): void
}

interface Patch {
  x: number, y: number, z: number, rx: number, rz: number, clouds: number, stones: number
}

// Emission is per metre. A small fraction of the droplets persists long
// enough to catch a following beam, well below a rival's rear window.
export function rainEmitter(foam: Pool, drops: Pool, random: () => number,
  detail: ReturnType<typeof particleDetail>, field=false) {
  const fineMist = activeGraphics().particles === 'high'
  return function emit(wheel: Patch, dx: number, dy: number, dz: number, travel: number,
    ahead: Vector3, right: Vector3, side: number, tread: number, speed: number,
    slip: number, gripLoss: number, mud: number, rx: number, rz: number, tail: number, beam: number,
    player: boolean, animate: boolean, now: number, dt: number, split = false) {
    const rolling = Math.min(1, Math.max(0, (speed - 3) / 33))
    if (!rolling) return
    const heavy = tread > .4
    // Deep lugs lift water from the wet field even at mowing pace. Scale
    // the fan, not its forward velocity, and converge at racing speeds.
    const fast = field ? 1 - (1 - rolling) ** (heavy ? 6 : 2.4) : rolling
    const size = (heavy ? 1.23 : 1) * (.61 + .39 * fast + .2 * slip)
    const pressure = Math.min(1.4, fast * (1 + .45 * slip))
    const spread = side * (2.6 + 4.9 * fast + 1.5 * slip) + .38 * gripLoss
    const width = animate ? detail.width : 1
    // Keep neighbouring sheets in the same moving wake at speed.
    // Individual drops retain their full sideways scatter.
    const haze = animate && fineMist ? fast : 0
    // Share the extra camera detail equally in split play. Neither
    // driver's drops need to expire early to make room for the other.
    const share = player ? (split ? .5 : 1) : 0
    for (let pass = 0; pass < 2; pass++) {
      const fan = pass === 0
      const density = fan ? 1.85 + .47 * share : (3.95 + 10.55 * share) * (animate ? detail.density : .59)
      const rate = density * travel * (.46 + .54 * fast)
      const total = rate + (fan ? wheel.clouds : wheel.stones)
      const count = Math.floor(total)
      if (fan) wheel.clouds = total - count
      else wheel.stones = total - count
      for (let i = 1; i <= count; i++) {
        const t = 1 - (total - i) / rate
        const birth = now - dt * (1 - t)
        const jitter = (random() - .5) * (heavy ? 2 : tread)
        const x = wheel.x + t * dx + jitter * (heavy ? wheel.rx + (rx - wheel.rx) * t : right.x)
        const y = wheel.y + t * dy
        const z = wheel.z + t * dz + jitter * (heavy ? wheel.rz + (rz - wheel.rz) * t : right.z)
        const along = speed * (fan ? .17 + .31 * random() : .024 + .21 * random())
        const scatter = spread * (.37 + random()) + (random() - .5) * (fan ? 2.9 : 10.6)
        const out = fan && haze ? scatter + (.75 * spread - scatter) * .51 * haze : scatter
        const vx = ahead.x * along + right.x * out, vy = ahead.y * along, vz = ahead.z * along + right.z * out
        if (fan) {
          const mist = random() < (player ? .23 : .45) + .04 * haze
          const seed = 1 + random() * 99
          const fog = mist ? haze : 0
          // One motorcycle tyre sheds water on both sides. A signed
          // zero here would collapse each sheet to a single point.
          const bank = side || (seed < 50 ? -.72 : .72)
          foam.add(x, y, z, birth, vx, vy, vz, .30 + .16 * random() + .085 * fog,
            bank * size * (.48 + .38 * random()) * (1 + .08 * fog), right.x, right.z, mist ? -seed : seed,
            tail, beam, mud, pressure * (player ? (mist ? .205 : .39) : .285))
        } else {
          const up = 1.55 + random() * (1.1 + fast * 4.7 + .56 * slip)
          const shine = random() ** 2
          drops.add(x, y + .024, z, birth, vx, vy, vz, .128 + .079 * random(),
            (.005 + random() * .009) * (1 + .26 * mud) * width, up, shine, random(),
            tail, beam, mud, Math.min(1, pressure * (.36 + .44 * shine)) * width * (1 - .23 * haze))
        }
      }
    }
  }
}
