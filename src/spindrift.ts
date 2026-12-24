import * as T from 'three'
import { approach, isDescent } from './descent'
import { skyDirection, type SkyLight } from './sky'
import { activeGraphics } from './graphics'
import { snowFlurries } from './precipitation'
import { onGravel } from './road-kind'
import { surfaceTexture } from './terrain-material'
import type { Track } from './types'

// One patch per interval, each with broad low billows and a spray of
// individual grains. Clip the long pass to one contiguous draw per frame.
const spacing = 12, radius = 10
const vertex = /* glsl */ `
  uniform float seconds;
  #ifdef LOOSE_POWDER
    uniform vec3 towardsSun;
    varying float scatter;
  #endif
  attribute vec4 flow;  // two grades, start phase and signed intensity
  attribute vec4 size;  // half-length, depth, height and lift
  varying vec2 q;
  varying vec4 plume;

  void main() {
    q = uv;
    bool grain = flow.w < 0.;
    float seed = flow.z;
    // Match the cloud shadow and grass wind. Both axes lie in the plane
    // of the gravel here, including on the steepest part of the descent.
    vec3 wind = vec3(-.921, flow.x, -.389);
    vec3 flank = vec3(.389, flow.y, -.921);
    float phase = dot(position.xz,vec2(.52,.22)) + seconds * 3.45;
    float gust = sin(phase * .17) + .53 * sin(phase * .41 + 2.);
    float t = fract(seed + seconds * (.313 + seed * .076 + (grain ? .086 : 0.))
        + .04 * sin(phase * .44) + .029 * sin(phase * .74));
    float lift = .75 + .27 * sin(phase + 17. * seed) + .18 * gust;
    float rise = size.w * lift;
    float drift = (t * 2. - 1.) * 8.;
    vec3 p = position + drift * wind + .42 * flank * sin(phase * .55 + seed * 9.);
    p.y += rise;
    float range = distance(p, cameraPosition);
    float intensity = abs(flow.w) * (.73 + .29 * gust)
        * smoothstep(0.,.19,t) * (1. - smoothstep(.73,1.,t))
        * smoothstep(2.2,6.5,range) * (1. - smoothstep(46.,88.,range));

    #ifdef LOOSE_POWDER
      // Backlight plumes at grazing angles. Lift and flatten the same
      // bank as the gust passes, keeping the racing line visible.
      float back = max(0.,dot((p-cameraPosition)/max(range,.01),towardsSun));
      scatter = .16 + .84*back*back*back*back;
      // Feather the shoulder curls before they reach the bonnet. Only
      // the ankle-high strands should pass directly under the car.
      if (size.z>.9) intensity *= smoothstep(9.,26.,range);
      if (size.z>2.) {
        p.y -= .45 * rise;
        rise *= .55;
      }
      // Keep the low ribbons continuous underneath the loose crystals.
      intensity *= (grain ? .71 : 1.48 + .62*scatter) * (.94 + .20*sin(phase*.33));
    #endif

    // Give tiny grains a soft footprint at distance to avoid subpixel flashes.
    float h = grain ? max(size.z, range * .0011) : size.z * (.85 + .15 * lift);
    if (grain) intensity *= size.z / h;
    p += wind * (q.x * size.x) + flank * (q.y * size.y);
    float liftOffset = q.y * h + q.x * size.z * .41 * sin(phase + seed * 83.);
    p.y += liftOffset;
    plume = vec4(intensity, flow.w, seed * 13. + seconds * .071, rise + liftOffset);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D noiseMap;
  uniform vec3 ice;
  #ifdef LOOSE_POWDER
    uniform vec3 sunlight;
    varying float scatter;
  #endif
  varying vec2 q;
  varying vec4 plume;

  void main() {
    float opacity = plume.x;
    if (plume.y < 0.) {
      opacity *= (1. - smoothstep(.01,1.,dot(q,q))) * smoothstep(.00,.045,plume.w);
    } else {
      // Long thin strands pulled out of the leading edge. Scroll the fine
      // ridges through the slower, broader eddies to keep them breaking up.
      vec2 uv = q * vec2(.16,.55) + vec2(-plume.z, plume.z * .12);
      vec4 field = texture2D(noiseMap,uv);
      vec2 eddy = q + (field.rg - .5) * vec2(.28,.62);
      float threads = texture2D(noiseMap, uv * vec2(.89,1.7) + eddy * .09).g;
      float density = smoothstep(.31,.78,field.r * .67 + threads * .52);
      // Feather the underside into the road before the depth test cuts
      // through the cloud. Keep the edge soft even on the lowest gust.
      opacity *= smoothstep(.035,.19,plume.w) * (1. - smoothstep(.65,1.,dot(q,q)));
      opacity *= (1. - smoothstep(.02,1.,dot(eddy,eddy))) * density;
    }
    #ifdef LOOSE_POWDER
      // A cold base against the road and warmer light along the crest.
      float rim = smoothstep(.03,1.1,plume.w);
      vec3 tint = mix(ice * (.77+.23*rim), sunlight, scatter*(.3+.7*rim));
      tint += vec3(.12,.135,.16) * rim;
      gl_FragColor = vec4(tint, min(.66, opacity));
    #else
      gl_FragColor = vec4(ice,opacity);
    #endif
    #include <colorspace_fragment>
  }
`

/** flakes: false where the air already snows on its own (snow-air.ts). */
export function makeSpindrift(track: Track, light: SkyLight, winter = false, flakes = true) {
  const root = new T.Group()
  const downhill = isDescent(track)
  const loose = winter && onGravel(track) && light!=='rain'
  root.name = downhill ? 'Sandsheiði · spindrift' : 'Winter · crosswind'
  if ((!downhill && !loose) || light==='rain') return { root, update() {}, reset() {} }

  let state = 0x624765
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const start = downhill ? -approach : 0
  const frame = track.at(start)
  // On a closed circuit, repeat only the cells across the start line.
  // Seeding by station keeps both copies identical even on reverse passes.
  let count = Math.ceil((track.length-start)/spacing)
  if (!loose) {
    count = 0
    for (let d = start + spacing / 2; d < track.length; d += spacing) {
      if (track.at(d, frame).position.y <= 367) break
      count++
    }
  }
  const pitch = downhill ? spacing : track.length/count
  const pad = downhill ? 0 : radius
  const cells = count + 2*pad
  const flurries = loose && flakes && activeGraphics().particles === 'high'
  const exposedPass = loose && activeGraphics().particles === 'high' && downhill
  const particles = loose ? 16 : 30, stride = particles*6
  const vertices = cells * particles * 4
  const index = vertices>=65535 ? new Uint32Array(cells * stride) : new Uint16Array(cells * stride)
  const points = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
  const uv = new T.BufferAttribute(new Int8Array(vertices * 2), 2)
  const flow = new T.BufferAttribute(new Int16Array(vertices * 4), 4, true)
  const sizes = new T.BufferAttribute(new Float32Array(vertices * 4), 4)
  for (let c = 0; c < cells; ++c) {
    const station = (c - pad + count) % count
    if (loose) state = Math.imul(station+1, 0x9e3779b1) ^ 0x624765
    const centre = station * pitch + start + 4 + 4 * random()
    const {position} = track.at(centre, frame)
    const high = T.MathUtils.smoothstep(position.y, 367, 457)
    // Exposed stretches and sheltered gaps are fixed in the valley.
    // Do not use a phase based on lap progress, which would jump at the line.
    const lee = Math.sin(position.x*.047 + position.z*.014) + .58*Math.sin(position.z*.071)
    const cover = loose ? Math.max(high,.44+.54*T.MathUtils.smoothstep(lee,-.92,.88)) : high
    const gust = cover * (.48 + .52 * random())
    for (let i = 0; i < particles; ++i) {
      const { position: p, forward: f } = track.at(centre + (random() - .5) * 8, frame)
      const slope = f.y / (1 - f.y * f.y)
      const windGrade = slope * (-.921 * f.x - .389 * f.z)
      const sideGrade = slope * (.389 * f.x - .921 * f.z)
      const seed = random()
      const veil = loose && i >= 14
      const grain = !veil && i >= (loose ? 7 : 6)
      // The first two clouds are torn off the shoulder. Broad, taller
      // edges catch the light, while the low strands skim both wheel ruts.
      const curl = loose && i < 2
      if (curl || veil) p.addScaledVector(frame.right, (i%2 ? 1 : -1)*track.width*(veil ? .88 : .40))
      const density = veil ? gust * .56 : gust * (grain ? -.4 - .56 * random() : (loose ? .47 : .24) + .30 * random())
      // Above the pass snowline, every 12 m cell carries a full gust.
      // Several tall veils overlap along a driver's sightline. Thin those
      // first and keep the individual grains at their original contrast.
      const thinning = exposedPass ? high * (veil ? .85 : curl ? .73 : grain ? 0 : .58) : 0
      const opacity = density * (1 - thinning)
      const length = veil ? 14 : grain ? .055 + .16 * random() : (loose ? 3.45 : 2.14) + 2.16 * random()
      const depth = veil ? 4.1 : grain ? 0 : (loose ? 1.14 : .37) + random() * .88
      const height = veil ? 2.35+random()*1.63 : grain ? .006 + .009 * random() : (curl ? .92 : .12) + random() * (loose ? .52 : .37)
      const lift = grain ? .075 + .66 * random() ** 2 : .16 + .69 * height
      const n = c * particles + i, base = n * 4
      for (let j = 0; j < 4; ++j) {
        points.setXYZ(base + j, p.x, p.y, p.z)
        flow.setXYZW(base + j, windGrade, sideGrade, seed, opacity)
        sizes.setXYZW(base + j, length, depth, height, lift)
        uv.setXY(base + j, j === 1 || j === 2 ? 1 : -1, j < 2 ? -1 : 1)
      }
      index.set([base,base+1,base+2,base,base+2,base+3], n * 6)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(new T.BufferAttribute(index, 1))
  geometry.setAttribute('position', points)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('flow', flow)
  geometry.setAttribute('size', sizes)
  const seconds = new T.Uniform(0)
  const ice = new T.Color(light === 'day' ? 0xeff9ff : light === 'sunset' ? 0xffe8d9 : 0xa8c9ee)
  const towardsSun = skyDirection(track,light)
  const sunlight = new T.Color(light==='sunset'?0xffbb83:light==='day'?0xfffcf2:0xd0eeff)
  const material = new T.ShaderMaterial({
    defines: loose ? {LOOSE_POWDER:1} : {},
    uniforms: {
      seconds, ice: { value: ice }, noiseMap: { value: surfaceTexture() },
      towardsSun: {value:towardsSun},
      sunlight: {value:sunlight},
    },
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    vertexShader: vertex, fragmentShader: fragment,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  root.add(mesh)

  const falling = flurries ? snowFlurries(seconds,towardsSun,sunlight) : undefined
  if (falling) root.add(falling.mesh)

  function update(distance: number, dt: number, motion = true, speed = 0) {
    if (falling) {
      falling.mesh.visible = motion
      falling.pace.value = motion && Number.isFinite(speed) ? speed : 0
    }
    if (Number.isFinite(dt) && dt > 0) seconds.value += Math.min(dt, .1)
    const d = downhill ? distance : T.MathUtils.euclideanModulo(distance,track.length)
    // An extra lap can shift an exact station down by a few ulps.
    const cell = Number.isFinite(d) ? Math.floor((d-start)/pitch+1e-9) + pad : -radius-1
    const first = Math.min(index.length, Math.max(0, (cell - radius) * stride))
    const last = Math.min(index.length, (cell + radius + 1) * stride)
    root.visible = last > first
    geometry.setDrawRange(first, Math.max(0, last - first))
  }
  function reset() {
    seconds.value = 0
    update(0, 0)
  }
  reset()
  return { root, update, reset }
}
