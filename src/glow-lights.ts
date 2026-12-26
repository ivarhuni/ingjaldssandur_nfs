import * as T from 'three'
import { addedLight, drawLate, drawnLate, lateGLSL, lateUniforms, onlyFor, placeGLSL } from './late-light'
import { transferGLSL } from './hdr'
import { lampField } from './lamp-field'

// Fire lights what stands near it. A lamp of Three's costs every material of the
// valley a loop; these cost only the pixels they reach. Each is a ball of light,
// laid over the finished world: the depth tells where a pixel lies and which way
// it faces, and its own colour how much of the light it gives back. A blast, a
// boost, a drift on fire and a rocket all throw theirs into the same few.
//
// The same list goes to the dust and the smoke (glowGLSL), so a plume beside a
// flame burns with it. Whoever draws with them writes the list every frame.
//
// On the black land of the night the picture does not tell what anything is made
// of. There they go into the map of all lamps instead, which the materials read.

/** Lights a lens can have, and how many of the strongest the air is lit by. */
const room = 28
export const glowsInAir = 6

const vertexShader = /* glsl */`
  attribute vec4 spot, tone; // where and how far it reaches; its light
  uniform vec4 lateBox;
  flat varying vec4 vSpot;
  flat varying vec3 vTone;
  void main() {
    vSpot = vec4((viewMatrix*vec4(spot.xyz,1.)).xyz,spot.w);
    vTone = tone.rgb;
    // The square its ball covers, or the whole picture from inside it.
    float z = -vSpot.z, r = spot.w;
    vec4 middle = projectionMatrix*vec4(vSpot.xyz,1.);
    if (z < -r) { gl_Position = vec4(2.,2.,2.,1.); return; }
    vec2 slope = vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    vec2 corner = position.xy;
    if (z > r + .001) {
      // Tangents to the sphere in the xz and yz planes. Intersect the
      // previous quad with those bounds. Fragments outside always failed
      // the radius test, even on a split lens shifted off its centre.
      float det = z*z - r*r;
      vec2 xy = vSpot.xy;
      vec2 edge = (xy*z + position.xy*r*sqrt(xy*xy + det)) / det;
      vec2 bound = edge * slope - projectionMatrix[2].xy + position.xy * .002;
      if (z >= r*1.05 + .4) {
        vec2 wide = slope*r/sqrt(det)*1.08;
        corner = middle.xy/middle.w + position.xy*wide*(1. + length(middle.xy/middle.w)*.35);
      }
      corner = position.xy * min(corner*position.xy, bound*position.xy);
    }
    gl_Position = vec4(corner,0.,1.);
  }
`

const fragmentShader = /* glsl */`
  flat varying vec4 vSpot;
  flat varying vec3 vTone;
  uniform highp sampler2D world;
  ${lateGLSL}
  ${placeGLSL}
  ${transferGLSL}
  void main() {
    if (apart && (dot(gl_FragCoord.xy,divide.xy) + divide.z)*divide.w < 0.) discard;
    ivec2 q = ivec2(gl_FragCoord.xy);
    float d = texelFetch(relief,q,0).r;
    if (d >= 1.) discard;
    vec3 p = placed(gl_FragCoord.xy,metres(d)), to = vSpot.xyz - p;
    float far = dot(to,to)/(vSpot.w*vSpot.w);
    if (far >= 1.) discard;
    // The nearer neighbour on each side lies on the same surface.
    vec3 l = placed(gl_FragCoord.xy - vec2(1.,0.),metres(texelFetch(relief,q - ivec2(1,0),0).r)), r = placed(gl_FragCoord.xy + vec2(1.,0.),metres(texelFetch(relief,q + ivec2(1,0),0).r));
    vec3 b = placed(gl_FragCoord.xy - vec2(0.,1.),metres(texelFetch(relief,q - ivec2(0,1),0).r)), t = placed(gl_FragCoord.xy + vec2(0.,1.),metres(texelFetch(relief,q + ivec2(0,1),0).r));
    vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p;
    vec3 n = normalize(cross(dx,dy) + vec3(0.,0.,1e-9)), way = normalize(to);
    float edge = 1. - far, facing = max(0.,dot(n,way))*.86 + .14;
    float falls = edge*edge/(1. + 14.*far);
    // What the sun and the sky made of its colour tells most of what it is.
    vec3 seen = toLight(texelFetch(world,q,0).rgb);
    vec3 own = seen/(.22 + max(seen.r,max(seen.g,seen.b)));
    gl_FragColor = vec4(vTone*own*falls*facing,1.);
  }
`

/** The strongest lights, for whatever floats near them. */
export const glowUniforms = {
  glowCount: { value: 0 }, glowAt: { value: Array.from({ length: glowsInAir }, () => new T.Vector4()) }, glowTone: { value: Array.from({ length: glowsInAir }, () => new T.Vector3()) },
}
export const glowGLSL = /* glsl */`
  uniform int glowCount;
  uniform vec4 glowAt[${glowsInAir}];
  uniform vec3 glowTone[${glowsInAir}];
  // Light that reaches a place in the air from the fires round it.
  vec3 glowing(vec3 p) {
    vec3 sum = vec3(0.);
    for (int i=0;i<${glowsInAir};i++) {
      if (i >= glowCount) break;
      vec3 to = glowAt[i].xyz - p;
      float far = dot(to,to)*glowAt[i].w;
      if (far < 1.) sum += glowTone[i]*(1. - far)*(1. - far)/(1. + 22.*far);
    }
    return sum;
  }
`

type Side = { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>, buffer: T.InstancedInterleavedBuffer, n: number }
const tint = new T.Color()

export class GlowLights {
  private readonly sides: Side[]
  private now: Side
  /** Whether the land is dark. */
  night = false

  constructor() {
    const material = new T.ShaderMaterial({ name: 'Light of a fire', vertexShader, fragmentShader, ...addedLight, depthTest: false, uniforms: { ...lateUniforms } })
    material.forceSinglePass = true
    this.sides = [this.now = this.side(material)]
  }

  private side(material: T.ShaderMaterial): Side {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    const buffer = new T.InstancedInterleavedBuffer(new Float32Array(room * 8), 8)
    buffer.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('spot', new T.InterleavedBufferAttribute(buffer, 4, 0))
    geometry.setAttribute('tone', new T.InterleavedBufferAttribute(buffer, 4, 4))
    geometry.instanceCount = 0
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'Light of fires'
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'light', 'glow')
    return { mesh, buffer, n: 0 }
  }

  get mesh() { return this.sides[0].mesh }

  begin(seat: 0 | 1 = 0) {
    const i = seat && drawnLate() ? 1 : 0
    if (i && !this.sides[1]) {
      const { mesh } = this.sides[1] = this.side(this.mesh.material)
      this.mesh.parent?.add(mesh)
      onlyFor(this.mesh, 0)
      onlyFor(mesh, 1)
    }
    this.now = this.sides[i]
    this.now.n = 0
  }

  /**
   * A fire at a place in the valley: how far its light reaches, its colour, and how bright a white wall beside it would be.
   * lamp is false for what the map of lamps has already, such as the flame of a boost.
   */
  add(x: number, y: number, z: number, reach: number, color: T.ColorRepresentation, power: number, lamp = true) {
    if (!(power > .004)) return
    // One map of lamps serves both lenses. The first writes it.
    if (this.night && lamp && this.now === this.sides[0]) lampField.add(x, y, z, reach, color, power * .8)
    const data = this.now.buffer.array as Float32Array
    let k = this.now.n
    if (k === room) {
      // The faintest gives way.
      let least = power
      for (let i = 0; i < room; i++) if (data[i * 8 + 7] < least) { least = data[i * 8 + 7]; k = i }
      if (k === room) return
    } else this.now.n++
    tint.set(color)
    let i = k * 8
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = reach
    data[i++] = tint.r * power; data[i++] = tint.g * power; data[i++] = tint.b * power; data[i] = power
  }

  end(warm = false) {
    const { mesh, buffer, n } = this.now, { geometry } = mesh, data = buffer.array as Float32Array
    geometry.instanceCount = warm ? Math.max(1, n) : n
    mesh.visible = geometry.instanceCount > 0 && (warm || !this.night)
    if (this.sides[1] && !drawnLate()) this.sides[1].mesh.visible = false
    // The air takes the strongest few. The order of the list keeps ties calm.
    const { glowCount, glowAt, glowTone } = glowUniforms, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => data[b * 8 + 7] * data[b * 8 + 3] - data[a * 8 + 7] * data[a * 8 + 3])
    glowCount.value = Math.min(n, glowsInAir)
    for (let i = 0; i < glowsInAir; i++) {
      // Nothing of an earlier race stays behind.
      if (i >= n) {
        glowAt.value[i].set(0, 0, 0, 0)
        glowTone.value[i].set(0, 0, 0)
        continue
      }
      const o = order[i] * 8
      glowAt.value[i].set(data[o], data[o + 1], data[o + 2], 1 / (data[o + 3] * data[o + 3]))
      glowTone.value[i].set(data[o + 4], data[o + 5], data[o + 6])
    }
    if (!n) return
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, n * 8)
    buffer.needsUpdate = true
  }
}
