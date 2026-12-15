import * as T from 'three'
import { cloudCrowns, cumulusSky } from './sky-cumulus'

// The red channel stays white noise for the moon and aurora. Pre-filter
// cloud mass, ridges and a broad flow field once per sky. They repeat
// seamlessly so wind can advect them for the duration of a long stage.
export function skyTile(seed: number, daylight: boolean, depth = false) {
  const bytes = new Uint8Array(256 * 256)
  let state = (seed | 0) || 1
  for (let i = 0; i < bytes.length; ++i) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    bytes[i] = state >>> 24
  }
  const data = daylight ? cloudTile(bytes) : bytes
  if (depth && daylight) cloudCrowns(data, bytes)
  const tile = new T.DataTexture(data, 256, 256, daylight ? T.RGBAFormat : T.RedFormat)
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.generateMipmaps = true
  tile.minFilter = T.LinearMipMapLinearFilter
  tile.magFilter = T.LinearFilter
  tile.needsUpdate = true
  return tile
}

function cloudTile(noise: Uint8Array) {
  const data = new Uint8Array(4 * noise.length)
  // All seven lattices span a 256-pixel tile. Interpolate a horizontal
  // row once, then reuse it until the next lattice boundary.
  function octave(step: number, offset: number) {
    let top = new Float64Array(256), bottom = new Float64Array(256)
    const out = new Float64Array(256)
    const fade = new Float64Array(step)
    for (let d = 0; d < step; d++) {
      const f = d / step
      fade[d] = f * f * (3 - 2 * f)
    }
    function row(target: Float64Array, y: number) {
      const start = offset + y * 256
      const mask = 256 / step - 1
      for (let i = 0; i <= mask; i++) {
        const left = noise[start + i], right = noise[start + ((i + 1) & mask)]
        for (let d = 0; d < step; ++d) {
          const a = fade[d]
          target[i*step+d] = left * (1 - a) + right * a
        }
      }
    }
    row(bottom, 0)
    return (y: number) => {
      const d = y % step
      if (d === 0) {
        const swap = top
        top = bottom
        bottom = swap
        row(bottom, ((y + step) & 255) / step)
        return top
      }
      const b = fade[d]
      for (let x = 0; x < 256; ++x) out[x] = top[x] * (1 - b) + bottom[x] * b
      return out
    }
  }
  // Disjoint lattice strips at each octave avoid repeating small details in
  // larger cloud shapes. Their periods divide the texture size exactly.
  const mass = octave(32, 0), body = octave(16, 12), tuft = octave(8, 32)
  const edge = octave(4, 64), grain = octave(2, 128)
  const coarse = octave(32, 224 * 256), fine = octave(16, 232 * 256)
  for (let y = 0; y < 256; ++y) {
    const a = mass(y), b = body(y), c = tuft(y), d = edge(y), e = grain(y)
    const u = coarse(y), v = fine(y)
    for (let x = 0; x < 256; ++x) {
      const i = 256 * y + x
      data[4*i] = noise[i]
      data[4*i+1] = .46*a[x] + .26*b[x] + .14*c[x] + .084*d[x] + .056*e[x]
      data[4*i+2] = 255 - 2*(.48*Math.abs(b[x]-127.5) + .27*Math.abs(c[x]-127.5)
        + .16*Math.abs(d[x]-127.5) + .09*Math.abs(e[x]-127.5))
      data[4*i+3] = .65 * u[x] + .35 * v[x]
    }
  }
  return data
}

// An accelerated sunset that rests on the horizon for long races. Water
// glints and the sky use the same angle, independent of the cloud seed.
// The baked light and distant shadow maps retain the original key.
export const settingSun = /* glsl */`
vec3 settingSun(vec3 key, float age) {
  vec2 bearing = normalize(key.xz);
  float elevation = mix(.074, .003, smoothstep(0., 160., age));
  return normalize(vec3(bearing.x, elevation, bearing.y));
}
`

export const summerSky = /* glsl */`
uniform float golden;
#ifdef SUNSET
uniform float sunAge;
${settingSun}
#endif

#ifdef CLOUD_DEPTH
${cumulusSky}
#else
// A lower bank rolls up into rounded billows with ragged edges.
// Sample the same mass towards the light to estimate self-shadowing.
float bank(vec2 p) {
  vec4 coarse = texture2D(tile, p);
  mat2 turn = mat2(.73,.68,-.68,.73);
  vec4 fine = texture2D(tile, turn * p * 3.82);
  return .77 * coarse.g + .15 * fine.g + .08 * coarse.b + .055 * (fine.b - .62);
}

vec3 summer(vec3 ray) {
  float h = ray.y;
  #ifdef SUNSET
    vec3 sunRay = settingSun(lightDirection, sunAge);
  #else
    vec3 sunRay = lightDirection;
  #endif
  float dist = length(ray - sunRay);
  float halo = exp(-dist * 3.7);
  float facing = .5 + .5 * dot(ray.xz, lightDirection.xz);
  float warmth = golden * facing * facing;
  vec3 zenith = mix(vec3(.042,.286,.619), vec3(.103,.159,.345), golden);
  vec3 low = mix(vec3(.835,.932,.99), vec3(.912,.417,.427), golden);
  float height = 1. - exp(-h * mix(3.1,3.8,golden));
  vec3 sky = mix(low, zenith, height);
  sky += warmth * vec3(.31,.195,-.034) * exp(-h * 2.9);
  sky += halo * mix(vec3(.41,.34,.19), vec3(.528,.327,.118), golden);
  sky += vec3(.13,.08,.06) * golden * exp(-abs(h-.102)*16.);

  vec2 wind = vec2(.0023,.0011) * time;
  vec2 plane = ray.xz / (.067 + h);
  vec2 cirrus = plane * vec2(.087,.496) + wind * .63;
  vec4 veil = texture2D(tile, cirrus);
  float thread = texture2D(tile, cirrus * vec2(2.8,5.) + veil.ga * .174).g;
  float wisps = smoothstep(.427,.733,veil.g * .56 + .26 * veil.a + .18 * thread);
  sky = mix(sky, mix(vec3(1.), vec3(1.,.674,.547), golden),
    (.16 + .24 * thread) * wisps * smoothstep(.01,.19,h));

  vec2 scale = vec2(.167,.206);
  vec2 uv = plane * scale + wind;
  vec2 sun = sunRay.xz / (.067 + sunRay.y) * scale + wind;
  vec2 flow = texture2D(tile, uv * .69 + wind * .13).ag - .5;
  vec2 p = uv + flow * .141;
  float vapor = bank(p);
  // A low, cooler shelf recedes into the mist at grazing angles.
  vec4 shelf = texture2D(tile, plane * vec2(.114,.152) - .31 + wind*.82);
  float shelfLift = (.06 + .46*(shelf.g-.51)) * (1.-smoothstep(.03,.16,h));
  vapor += shelfLift;
  float base = .699 - cover * .37;
  float mass = smoothstep(base-.041,base+.086,vapor);
  vec2 toward = lightDirection.xz * scale;
  float nearSun = bank(p + toward * .078);
  float farSun = bank(p + toward * .322);
  float slope = vapor - nearSun;
  float edge = smoothstep(-.034,.101,slope);
  float broad = smoothstep(-.052,.17,vapor-farSun);
  float shade = smoothstep(base-.02,base+.225,.48 * vapor + .34 * nearSun + .18 * farSun);
  float silver = edge * (1. - smoothstep(base+.024,base+.128,nearSun));
  float lit = clamp(.626 + .21 * broad + .24 * edge - .833 * shade, 0., 1.);
  vec3 dark = mix(vec3(.395,.518,.667), vec3(.188,.185,.346), golden);
  vec3 bright = mix(vec3(1.,1.,1.), vec3(1.,.487,.346), golden);
  bright += warmth * vec3(.146,.179,.034);
  vec3 cloud = mix(dark, bright, lit);
  cloud += halo * vec3(.493,.239,.133) * (1. - .42 * shade);
  cloud += silver * vec3(.278,.318,.212) * (.35 + .65 * facing) * (.59+.41*golden);
  float distant = smoothstep(.018,.32,h);
  float opacity = mass * (.52 + .48 * distant);
  sky = mix(sky, cloud, opacity);

  // Sample sunlight reaching the air below the clouds. Rays converge at
  // the projected sun and drift as gaps open in the moving cloud deck.
  vec3 side = normalize(vec3(-lightDirection.z,0.,lightDirection.x));
  vec2 delta = vec2(dot(ray,side), dot(ray,cross(side,sunRay)));
  float arc = max(.001,length(delta));
  vec2 radial = delta / arc;
  float shadow = 0.;
  for (int i = 0; i < 4; ++i) {
    float r = .087 + .038 * float(i);
    vec2 sampleAt = sun + radial * min(r,arc*1.25);
    float density = texture2D(tile, sampleAt).g;
    shadow += .25 * smoothstep(base-.058,base+.041,density);
  }
  float air = (.25 + .75 * golden) * exp(-dist*1.68) * (1.-smoothstep(.36,.68,h));
  air *= smoothstep(.025,.138,dist) * (1.-smoothstep(.91,1.54,dist));
  sky += mix(vec3(.304,.228,.115),vec3(.457,.387,.227),golden)
       * air * (.51 - shadow) * (1. - opacity*.47);
  float through = 1. - .92 * opacity * shade;
  #ifdef SUNSET
    // Amber under the cloud bank, with red scatter along the surface.
    // Preserve bands of cloud in front of the disk as they cross it.
    float afterglow = exp(-h*6.3) * warmth * (.93 - .42 * opacity);
    sky = mix(sky, vec3(1.12,.228,.068), afterglow);
    sky += vec3(.246,.216,.023) * halo * (1. - .71 * opacity);
    sky += vec3(.239,.231,.116) * exp(-dist*19.) * through;
    float disk = 1. - smoothstep(.020,.022,dist);
    vec3 core = mix(vec3(1.,.763,.267), vec3(1.,.994,.811), smoothstep(0.,.031,h));
    return mix(sky, core, disk * (.44 + .56 * through));
  #else
    float disc = 1. - smoothstep(.018,.020,dist);
    sky += through * exp(-dist*16.) * vec3(.61,.37,.18);
    return mix(sky, vec3(1.,1.,.96), through * disc);
  #endif
}
#endif
`
