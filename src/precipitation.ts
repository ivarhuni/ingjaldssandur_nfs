import * as T from 'three'

// The same rain bands pass through the headlights and the open valley.
export const showerDensity = /* glsl */ `
  float showerDensity(vec3 point, float seconds) {
    float band = dot(point.xz,vec2(.21,.09)) + seconds * 1.46;
    return .91 + .24 * sin(band) + .11 * cos(band * 1.76);
  }
`

// The same four corners serve every flake or drop. A fixed, normalised
// seed per instance lets the GPU rewind a shower with a single clock.
export function precipitationGeometry(count: number, state: number) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3))
  geometry.setIndex([0,1,2,0,2,3])
  const seeds = new Uint16Array(count * 4)
  for (let i = 0; i < seeds.length; ++i) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    seeds[i] = state >>> 16
  }
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4, true))
  geometry.instanceCount = count
  return geometry
}

// Snow lifted above the verge, caught in the same prevailing wind as
// the powder crossing the road. Wrap the volume, never the camera's sky.
export function snowFlurries(seconds: T.Uniform<number>, towardsSun: T.Vector3, sunlight: T.Color) {
  const pace = new T.Uniform(0)
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { seconds, pace, towardsSun: { value: towardsSun }, sunlight: { value: sunlight } },
    vertexShader: /* glsl */ `
      uniform float seconds, pace;
      uniform vec3 towardsSun, sunlight;
      attribute vec4 seed;
      varying vec2 q;
      varying vec4 flake;
      void main() {
        gl_Position = vec4(2.,2.,2.,1.);
        vec3 span = seed.w < .39 ? vec3(17.,11.,17.) : vec3(40.,22.,40.);
        vec3 ahead = -vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
        vec3 origin = cameraPosition + ahead * (.235 * span.z);
        vec3 wind = vec3(-.921,0.,-.389);
        float mass = fract(28.4 * seed.w);
        float turn = seed.x * 31. + seconds * (1.4 + 1.1 * mass);
        float drift = seconds * (3.9 + .84 * mass) + .82 * sin(.91 * seconds);
        vec3 travel = wind * drift + vec3(.31 * sin(turn),
          -seconds * (.69 + .85 * mass) + .2 * cos(turn), .33 * cos(.83 * turn));
        vec3 cell = fract(seed.xyz + (travel - origin) / span + .5) - .5;
        vec3 point = origin + span * cell;
        vec4 view = viewMatrix * vec4(point,1.);
        float depth = -view.z;
        vec4 clip = projectionMatrix * view;
        if (depth < 1.2 || any(greaterThan(abs(clip.xy),vec2(depth * 1.05)))) return;

        // A shared gust breaks the fall into bands of loose snow and
        // clearer air. Individual flakes turn edge-on as they tumble.
        float phase = dot(point.xz,vec2(.52,.22)) + seconds * 3.45;
        float gust = .68 + .23 * sin(phase * .17) + .15 * sin(phase * .41 + 2.);
        vec3 edge = abs(cell);
        float fade = 1. - smoothstep(.36,.498,max(edge.x,max(edge.y,edge.z)));
        fade *= smoothstep(1.2,3.3,depth);
        float face = .77 + .23 * cos(turn * 2.1);
        float sun = max(0., dot(normalize(point - cameraPosition),towardsSun));
        float glint = sun * sun * sun * sun;
        vec3 colour = mix(vec3(.75,.875,1.),sunlight,.12 + .83 * glint);

        // Keep the footprint soft at both ends of the focus range. The
        // shutter follows the chase but caps the nearest streaks in turns.
        float scale = depth / projectionMatrix[1][1];
        float radius = .017 + .031 * mass * mass;
        float blur = 1. - smoothstep(2.,6.,depth);
        // Keep large foreground flakes quiet over the driver's sightline.
        vec2 screen = clip.xy / depth;
        fade *= 1. - .55 * blur * (1. - smoothstep(.02,.28,dot(screen,screen)));
        float width = max(radius,scale * .00355) + .018 * blur;
        vec3 v = mat3(viewMatrix) * (wind * 4.4 - ahead * pace + vec3(0.,-1.,0.));
        vec2 projected = v.xy + view.xy * v.z / depth;
        float speed = length(projected);
        float stretch = min(speed * .00135, scale * .007);
        vec2 axis = speed > .001 ? projected / speed : vec2(0.,1.);
        q = position.xy;
        view.xy += q.x * vec2(axis.y,-axis.x) * width * face + q.y * axis * (width + stretch);
        float opacity = (.42 + .52 * mass) * (radius / width) * gust * fade * (.65 + .35 * face);
        flake = vec4(colour,opacity * (1. - .52 * blur) * (1. - .42 * stretch / (width + stretch)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 q;
      varying vec4 flake;
      void main() {
        float body = max(0., 1. - dot(q,q));
        gl_FragColor = vec4(flake.rgb, flake.a * body * (.34 + .66 * body));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(precipitationGeometry(1664, 0x62495), material)
  mesh.name = 'Winter · flurries'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return { mesh, pace }
}
