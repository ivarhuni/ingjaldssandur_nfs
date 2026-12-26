import * as T from 'three'
import type { Pack } from './pack'

// Two small things one sees of an animal before the animal itself: the dark spot
// it stands on, far beyond the reach of the sun's shadows, and at night its eyes.

let spot: T.DataTexture | undefined
function soft() {
  if (spot) return spot
  const n = 32, rgba = new Uint8Array(n * n * 4).fill(255)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 15.5, y - 15.5) / 15.5
    rgba[4 * (y * n + x) + 3] = Math.round(255 * Math.max(0, 1 - r * r) ** 1.5)
  }
  spot = new T.DataTexture(rgba, n, n)
  spot.magFilter = T.LinearFilter
  spot.minFilter = T.LinearMipmapLinearFilter
  spot.generateMipmaps = true
  spot.needsUpdate = true
  return spot
}

/** Dark spots under animals that throw no shadow of their own any more. */
export function spots(room: number, name: string) {
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  // The pixels are the same for all, the picture is its own: a scene that is dropped empties the pictures it had.
  const map = soft().clone()
  const mesh = new T.InstancedMesh(plane, new T.MeshBasicMaterial({ map, color: 0x0a0f0a, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), room)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name = 'Creatures · ' + name + ' spots'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.count = 0
  mesh.renderOrder = -1
  return mesh
}

const buffer = new T.Vector2()
/** Eyes that answer the headlamps: two green-white points at the verge. */
export function eyeshine(pack: Pack, room: number, herd: T.Uniform<T.Texture>, name: string) {
  const g = new T.BufferGeometry(), beast = new Float32Array(2 * room), side = new Float32Array(2 * room)
  for (let i = 0; i < 2 * room; i++) { beast[i] = i >> 1; side[i] = i % 2 ? -1 : 1 }
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * room), 3))
  g.setAttribute('beast', new T.BufferAttribute(beast, 1))
  g.setAttribute('side', new T.BufferAttribute(side, 1))
  const eye = pack.eye()
  const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    uniforms: { herd, eye: { value: new T.Vector3(...eye) }, tall: { value: 1000 } },
    vertexShader: /* glsl */`
      attribute float beast, side;
      uniform highp sampler2D herd;
      uniform vec3 eye;
      uniform float tall;
      varying float glow;
      vec4 row(int i) { return texelFetch(herd, ivec2(${pack.bone('head') * 3} + i, int(beast + .5)), 0); }
      void main() {
        vec4 at = vec4(eye.x * side, eye.yz, 1.), r0 = row(0), r1 = row(1), r2 = row(2);
        vec3 world = vec3(dot(r0, at), dot(r1, at), dot(r2, at));
        // An eye looks out to the side and a little ahead, and sends the light back the way it came.
        vec3 out3 = vec3(side * .72, .1, .68);
        vec3 gaze = normalize(vec3(dot(r0.xyz, out3), dot(r1.xyz, out3), dot(r2.xyz, out3)));
        vec4 seen = viewMatrix * vec4(world, 1.);
        vec3 back = normalize(cameraPosition - world);
        float far = -seen.z, blink = 1. - texelFetch(herd, ivec2(${pack.bones.length * 3 + 4}, int(beast + .5)), 0).x;
        // Only what the beams reach: ahead, not far to the side, and not right under the bumper.
        float beam = (1. - smoothstep(.28, .52, abs(seen.x) / max(far, 1.))) * smoothstep(7., 16., far) * (1. - smoothstep(95., 150., far));
        glow = beam * blink * smoothstep(.05, .7, dot(gaze, back)) * step(.5, length(r0.xyz) * 2.5);
        gl_Position = glow > .004 ? projectionMatrix * seen : vec4(2., 2., 2., 1.);
        gl_PointSize = clamp(tall * .055 / max(far, 1.), tall * .0024, tall * .012);
      }`,
    fragmentShader: /* glsl */`
      varying float glow;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = 1. - smoothstep(.15, .5, r), halo = pow(max(0., 1. - r), 2.);
        gl_FragColor = vec4(vec3(.62, 1., .66) * (core * 3.2 + halo * .8) * glow, 1.);
        #include <colorspace_fragment>
      }` })
  const mesh = new T.Points(g, material)
  mesh.name = 'Creatures · ' + name + ' eyes'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.onBeforeRender = renderer => { material.uniforms.tall.value = renderer.getDrawingBufferSize(buffer).y }
  return mesh
}
