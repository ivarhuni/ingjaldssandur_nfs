import * as T from 'three'
import { activeGraphics } from './graphics'
import { particleDetail } from './particle-detail'
import { precipitationGeometry, showerDensity } from './precipitation'
import { dip, lensCentre, spread } from './vehicle-light'
import type { Vehicle } from './types'

const slots = 4

const vertexShader = /* glsl */ `
  attribute vec4 seed;
  uniform float seconds;
  uniform vec3 tracking;
  uniform float motion;
  uniform float dropWidth;
  uniform vec4 nose[${slots}];
  uniform vec4 tail[${slots}];
  uniform vec4 warmth;
  uniform mat4 shelter;
  uniform vec3 direction[${slots}], across[${slots}];
  varying vec4 tint;
  varying vec2 q;
  ${showerDensity}

  void main() {
    q = position.xy;
    // Two overlapping volumes keep fine drops near the lens and a deeper
    // veil in the headlights. Only the wrap boundary follows the camera.
    vec3 span = seed.w < .42 ? vec3(19.,14.,19.) : vec3(46.,28.,46.);
    vec3 forward = -vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
    vec3 origin = cameraPosition + forward * (.225 * span.z);
    float mass = fract(seed.w * 47.3);
    float gust = seconds * 1.83 + seed.z * 6.28;
    vec3 fall = vec3(-4.8,-7.1,-2.03) + vec3(-1.5,-3.8,-.63) * mass;
    vec3 travel = fall * seconds + vec3(.34,0.,.12) * sin(gust);
    #ifdef SHOWER
      // Ribbons of water share a crosswind, with a little independent
      // flutter. Differentiate the displacement for the shutter as well.
      vec3 wind = vec3(-.921,0.,-.389) * motion;
      travel += wind * (1.44 * sin(.73 * seconds) + .54 * sin(1.19 * seconds));
      fall += wind * (1.0512 * cos(.73 * seconds) + .6426 * cos(1.19 * seconds));
    #endif
    vec3 cell = fract(seed.xyz + (travel - origin) / span + .5) - .5;
    vec3 point = origin + cell * span;
    vec3 view = (viewMatrix * vec4(point,1.)).xyz;
    vec4 clip = projectionMatrix * vec4(view,1.);
    // Nothing falls under the roof somebody stands under.
    if (clip.w < .8 || all(lessThan(abs((shelter * vec4(point,1.)).xyz),vec3(1.))) || any(greaterThan(abs(clip.xy),vec2(clip.w * 1.15)))) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }

    // Streaks have real depth from end to end. Bound the projected length
    // on fast descents and stay clear of the lens in bumper view.
    vec3 velocity = mat3(viewMatrix) * (fall + vec3(.622,0.,.22) * cos(gust) - tracking);
    vec2 projected = velocity.xy + view.xy * velocity.z / clip.w;
    float extent = length(projected);
    float scale = clip.w / projectionMatrix[1][1];
    float shutter = (.0085 + .0079 * mass) * mix(.42,1.,motion);
    shutter = min(shutter, scale * mix(.012,.052,motion) / max(.01,extent));
    shutter = min(shutter, .09 * clip.w / max(.01,abs(velocity.z)));
    vec2 normal = vec2(projected.y,-projected.x) / max(.01,extent);
    float radius = (.0024 + scale * (.00186 + .00122 * mass)) * dropWidth;
    #ifdef SHOWER
      // Keep the in-focus streaks fine. Near the camera the same light
      // spreads across a wider, shorter trace instead of flashing white.
      float blur = motion * (1. - smoothstep(2.,7.,clip.w));
      radius *= 1. + .36 * motion + 2.4 * blur;
      shutter *= 1. - .12 * motion - .30 * blur;
    #endif
    view += q.y * velocity * shutter;
    view.xy += q.x * normal * radius;
    gl_Position = projectionMatrix * vec4(view,1.);

    // Sample the cones at the drop, once per vertex. A red reflection
    // behind a braking rival only reaches the first few metres.
    float beam = 0., red = 0., warm = 0.;
    for (int i = 0; i < ${slots}; ++i) {
      if (nose[i].w == 0.) continue;
      vec3 axis = direction[i];
      vec3 d = point - nose[i].xyz;
      float z = dot(d,axis);
      if (z > 0. && z < 28.) {
        vec3 right = across[i];
        float x = (abs(dot(d,right)) - nose[i].w - ${spread}*z) / (.21 + .26*z);
        float y = (dot(d,cross(right,axis)) + ${dip}*z) / (.17 + .114*z);
        float cone = 1. - smoothstep(.04,1.4,x*x+y*y);
        float exposure = cone * (1. - smoothstep(5.,28.,z));
        if (exposure > beam) {
          warm = warmth[i];
          beam = exposure;
        }
      } else if (tail[i].w > 0.) {
        vec3 behind = point - tail[i].xyz;
        float reach = 1. - smoothstep(.45,8.,dot(behind,behind));
        red = max(red,reach * tail[i].w * smoothstep(.0,.45,-dot(behind,axis)));
      }
    }
    vec3 edge = abs(cell);
    float fade = 1. - smoothstep(.395,.498,max(max(edge.x,edge.y),edge.z));
    fade *= smoothstep(mix(3.6,1.4,motion),mix(9.,4.,motion),clip.w);
    float glint = fract(seed.x * 53.8);
    float opacity = (.135 + .315 * glint * glint + .60 * beam + .34 * red)
      * fade * (.66 + .34 * mass) * mix(.61,1.,motion);
    vec3 source = mix(vec3(.86,.96,1.),vec3(1.,.761,.455),warm);
    vec3 colour = mix(vec3(.58,.76,.91),source,beam);
    #ifdef SHOWER
      float density = showerDensity(point,seconds);
      float back = max(0.,dot(normalize(point-cameraPosition),vec3(-.38,.136,-.915)));
      float light = back * back * back * back * motion;
      colour = mix(colour,vec3(1.,.82,.63),light * (1. - beam));
      opacity *= mix(1.,density * (1.18 + .24 * light - .43 * smoothstep(10.,27.,clip.w)),motion)
        / (1. + 1.7 * blur);
    #endif
    tint = vec4(mix(colour,vec3(1.,.058,.044),red),min(.81,opacity) * dropWidth);
  }
`

const fragmentShader = /* glsl */ `
  varying vec2 q;
  varying vec4 tint;
  void main() {
    float width = 1. - smoothstep(.08,1.,abs(q.x));
    float lengthwise = (1. - smoothstep(.16,1.,abs(q.y))) * (.91 + .28 * q.y);
    gl_FragColor = vec4(tint.rgb,tint.a * width * lengthwise);
    #include <colorspace_fragment>
  }
`

export function makeRain() {
  const detail = particleDetail()
  const drops = 3584 * detail.density
  const root = new T.Group()
  root.name = 'Windblown rain'
  const geometry = precipitationGeometry(drops, 0x67147)
  const nose = Array.from({ length: slots }, () => new T.Vector4(0,0,0,0))
  const tail = Array.from({ length: slots }, () => new T.Vector4(0,0,0,0))
  const direction = Array.from({ length: slots }, () => new T.Vector3())
  const across = Array.from({ length: slots }, () => new T.Vector3())
  const warmth = new T.Vector4(0,0,0,0)
  const tracking = new T.Vector3(), centre = new T.Vector3()
  const previous = new T.Vector3(), measured = new T.Vector3()
  let previousSpeed = 0
  const uniforms = {
    seconds: new T.Uniform(0), motion: new T.Uniform(1), tracking: new T.Uniform(tracking),
    dropWidth: new T.Uniform(detail.width),
    /** A room in the world, brought to the cube from -1 to 1: it stays dry. None unless a mission says so. */
    shelter: new T.Uniform(new T.Matrix4().makeScale(0,0,0).setPosition(9,9,9)),
    warmth: new T.Uniform(warmth), across: new T.Uniform(across),
    nose: new T.Uniform(nose), tail: new T.Uniform(tail), direction: new T.Uniform(direction),
  }
  const material = new T.ShaderMaterial({
    defines: activeGraphics().particles === 'high' ? { SHOWER: 1 } : {},
    vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, toneMapped: false,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  root.add(mesh)

  function update(camera: T.PerspectiveCamera, vehicles: Vehicle[], seconds: number,
                  speed: number, motion: boolean, performance: boolean, origin?:T.Vector3, share = 1) {
    // A chase camera travels sideways in a bend. Measure that motion between
    // samples. Reuse it for a freeze and fall back to the current car heading
    // across camera cuts, replay seeks and grid resets.
    const dt = seconds - uniforms.seconds.value
    const pace = motion ? speed : 0
    if (!pace) tracking.setScalar(0)
    else if (dt !== 0 || previousSpeed !== pace || !previous.equals(camera.position)) {
      tracking.set(0,0,-1).applyQuaternion(vehicles[0]?.root.quaternion ?? camera.quaternion)
        .multiplyScalar(pace)
      if (previousSpeed && dt > .0001 && dt <= .125) {
        measured.subVectors(camera.position,previous).divideScalar(dt)
        if (measured.distanceToSquared(tracking) < (6 + pace * .55) ** 2) {
          tracking.lerp(measured,.8)
        }
      }
    }
    previous.copy(camera.position)
    previousSpeed = pace
    uniforms.seconds.value = seconds
    uniforms.motion.value = +motion
    uniforms.dropWidth.value = motion ? detail.width : 1
    // A shower that comes begins with a few drops.
    geometry.instanceCount = Math.floor((motion ? drops : 1280) / (performance ? 2 : 1) * share)
    for (let i = 0; i < slots; ++i) {
      const car = vehicles[i]
      if (!car || (i > 0 && !car.root.visible)) {
        nose[i].w = tail[i].w = 0
        warmth.setComponent(i,0)
        continue
      }
      const { root, lamps: { frame, front, rear, emission } } = car
      warmth.setComponent(i,emission.y)
      direction[i].set(0,0,-1).applyQuaternion(frame.quaternion).applyQuaternion(root.quaternion)
      across[i].set(1,0,0).applyQuaternion(frame.quaternion).applyQuaternion(root.quaternion)
      lensCentre(centre,car,front)
      if(origin) centre.add(origin)
      nose[i].set(centre.x,centre.y,centre.z,front[0])
      lensCentre(centre,car,rear)
      if(origin) centre.add(origin)
      // The hidden bumper car still has a working headlight beam.
      tail[i].set(centre.x,centre.y,centre.z,root.visible ? .46 + .54 * emission.x : 0)
    }
  }
  const { nose: front, warmth: warm, across: right, direction: forward, motion, seconds } = uniforms
  return { root, update, beams: { front, warm, right, forward, motion, seconds } }
}
