import * as T from 'three'
import type { Frame } from './farm-kit'

// Smoke from a chimney: soft balls that rise, spread and lean down the valley.
// They follow the clock of the scene alone, so a Retry starts them again.
const count = 15, life = 8.5
const tones = { day: [.80, .83, .87], sunset: [.72, .58, .52], rain: [.52, .56, .60], aurora: [.085, .10, .13] } as const

let shape: T.InstancedBufferGeometry | undefined
function puffs() {
  if (shape) return shape
  shape = new T.InstancedBufferGeometry()
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  shape.setIndex([0, 1, 2, 0, 2, 3])
  shape.setAttribute('puff', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => i / count)), 1))
  shape.instanceCount = count
  shape.boundingSphere = new T.Sphere(new T.Vector3(2.6, 3, .7), 6)
  return shape
}

export function chimneySmoke(p: Frame, strength = 1) {
  const { light, time } = p.kit
  const material = new T.ShaderMaterial({
    name: 'Farms · smoke', transparent: true, depthWrite: false, fog: true,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { tone: { value: new T.Vector3(...tones[light]) }, strength: { value: strength * (light === 'rain' ? .7 : 1) } }]),
    vertexShader: /* glsl */`
      attribute float puff;
      uniform float clock;
      varying vec2 vAt;
      varying float vAge, vSeed;
      #include <fog_pars_vertex>
      void main() {
        float turn = clock / ${life.toFixed(2)} + puff, age = fract(turn), round_ = floor(turn);
        float seed = fract(sin((round_ + puff * 17.) * 12.9898) * 43758.5);
        float gust = .75 + .25 * sin(clock * .31 + seed * 2.);
        vec3 place = vec3(0., 4.6 * pow(age, .8) - .12, 0.);
        place.xz += vec2(.96, .28) * 6.4 * pow(age, 1.45) * gust;
        place += vec3(sin(seed * 40. + age * 5.), 0., cos(seed * 31. + age * 4.)) * .34 * age;
        float size = .15 + 1.25 * pow(age, .85) * (.8 + .4 * seed), a = seed * 6.28 + age * (seed - .5) * 3.;
        vec4 mvPosition = modelViewMatrix * vec4(place, 1.);
        mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
        gl_Position = projectionMatrix * mvPosition;
        vAt = position.xy; vAge = age; vSeed = seed;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 tone;
      uniform float strength;
      varying vec2 vAt;
      varying float vAge, vSeed;
      #include <fog_pars_fragment>
      void main() {
        float d = length(vAt), rag = sin(vAt.x * 4.1 + vSeed * 50.) * sin(vAt.y * 3.7 + vSeed * 31.) + .5 * sin(vAt.x * 8.3 - vAt.y * 6.9 + vSeed * 17.);
        float body = smoothstep(1., .12, d + .16 * rag * smoothstep(.1, .8, d));
        float alpha = body * strength * .44 * smoothstep(0., .015, vAge) * pow(1. - vAge, 1.5);
        if (alpha < .004) discard;
        // Lit from above, a little darker below.
        gl_FragColor = vec4(tone * (.88 + .16 * vAt.y + .07 * rag), alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  material.uniforms.clock = time
  const smoke = new T.Mesh(puffs(), material), lod = new T.LOD()
  smoke.name = 'Farms · chimney smoke'
  smoke.renderOrder = 3
  lod.name = smoke.name
  lod.position.copy(p.origin)
  lod.addLevel(smoke, 0)
  lod.addLevel(new T.Object3D(), 330, .05)
  p.kit.add(lod)
}
