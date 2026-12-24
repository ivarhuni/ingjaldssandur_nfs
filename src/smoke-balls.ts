import * as T from 'three'
import { drawLate, drawnLate, laidSmoke, type LatePlace, lateUniforms, onlyFor, smokeGLSL } from './late-light'
import { fireFrame, fireTiles, puffTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// Balls of fire and heaps of smoke. Each is one picture of a real volume
// (volume-atlas.ts), turned to the lens and lit by the valley's own sun and
// sky, so it is bright towards the sun, dark underneath and thin at the rim.
// Whoever draws with them writes the whole list every frame. High only.

const stride = 16
export const puffs = puffTiles.cols * puffTiles.rows

const vertexShader = /* glsl */`
  attribute vec4 spot;   // where, and half its size
  attribute vec4 look;   // picture (a fire's frame, or 100 and up for a puff), turn, cover, heat
  attribute vec4 tone;   // the colour of its smoke, and how much of the sun reaches it
  attribute vec4 flame;  // the colour of its fire
  uniform vec3 volumeSun;
  varying vec2 at;
  varying float away;
  varying vec4 vLook, vTone;
  varying vec3 vFlame, sunward, skyward;
  varying float big;
  vec3 turned(vec3 v, float c, float s) { return vec3(c*v.x + s*v.y,c*v.y - s*v.x,v.z); }
  void main() {
    vec4 view = viewMatrix*vec4(spot.xyz,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 right = normalize(cross(above,back)), up = cross(back,right);
    float c = cos(look.y), s = sin(look.y);
    vec2 r = vec2(c*position.x - s*position.y,s*position.x + c*position.y);
    view.xyz += (right*r.x + up*r.y)*spot.w;
    // The light as the picture sees it, before it was turned.
    vec3 sun = mat3(viewMatrix)*volumeSun;
    sunward = turned(vec3(dot(sun,right),dot(sun,up),dot(sun,back)),c,s);
    skyward = turned(vec3(0.,dot(above,up),dot(above,back)),c,s);
    at = position.xy*.5 + .5;
    away = -view.z;
    vLook = look;
    vTone = tone;
    vFlame = flame.rgb;
    // Nothing may fill the lens: thin out what is near it or as tall as the picture.
    float depth = max(-view.z,.01), tall = spot.w*projectionMatrix[1][1]/depth;
    vLook.z *= smoothstep(1.2,4.2,depth)*(1. - .62*smoothstep(.55,1.15,tall));
    big = spot.w;
    gl_Position = projectionMatrix*view;
  }
`

const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform sampler2D fireNear, fireFar;
  uniform vec3 volumeKey, volumeDome, volumeGround;
  varying vec2 at;
  varying float away;
  varying vec4 vLook, vTone;
  varying vec3 vFlame, sunward, skyward;
  varying float big;
  void main() {
    vec4 n, f;
    if (vLook.x < 99.) {
      // Two moments of the fire, blended.
      const vec2 grid = vec2(${fireTiles.cols.toFixed(1)},${fireTiles.rows.toFixed(1)});
      vec2 a = volumeTile(at,floor(vLook.x),grid), b = volumeTile(at,min(floor(vLook.x) + 1.,${(fireTiles.cols * fireTiles.rows - 1).toFixed(1)}),grid);
      float k = fract(vLook.x);
      n = mix(textureLod(fireNear,a,0.),textureLod(fireNear,b,0.),k);
      f = mix(textureLod(fireFar,a,0.),textureLod(fireFar,b,0.),k);
    } else {
      vec2 u = volumeTile(at,vLook.x - 100.,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
      n = textureLod(volumeNear,u,0.);
      f = textureLod(volumeFar,u,0.);
    }
    float cover = n.a*vLook.z*room(away,big);
    if (cover < .002) discard;
    // The pictures hold light times cover. A side that is lit is lit through and through.
    vec3 lit = volumeKey*(volumeLight(n,f,normalize(sunward))*vTone.a)
      + volumeDome*(.62*volumeLight(n,f,normalize(skyward)) + .13*(n.r + f.r + n.b))
      + volumeGround*(.5*volumeLight(n,f,-normalize(skyward)));
    vec3 light = vTone.rgb*lit/n.a;
    if (vLook.w > 0.) {
      float h = max(0.,f.a*2./n.a)*vLook.w;
      vec3 warm = mix(vFlame,vec3(1.,.72,.38),.42), white = mix(vFlame,vec3(1.,.93,.80),.86);
      light += vFlame*(h*1.25) + warm*(h*h*1.15) + white*(h*h*h*h*.42);
    }
    LAY_SMOKE(light,cover)
  }
`

type Side = { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>, buffer: T.InstancedInterleavedBuffer, n: number }

export class SmokeBalls {
  // What each lens sees, sorted for it. The second is made when somebody first drives beside the first.
  private readonly sides: Side[]
  private now: Side
  private readonly stage: Float32Array
  private readonly order: number[] = []
  private readonly depths: Float64Array
  private readonly tint = new T.Color()

  constructor(readonly capacity: number, private readonly name: string, private readonly place: LatePlace) {
    this.stage = new Float32Array(capacity * stride)
    this.depths = new Float64Array(capacity)
    const picture = (t: T.Texture) => ({ value: t })
    const material = new T.ShaderMaterial({ name: 'Smoke and fire', vertexShader, fragmentShader, ...laidSmoke, uniforms: { ...lateUniforms, ...volumeSky,
      volumeNear: picture(volumes.puff.textures[0]), volumeFar: picture(volumes.puff.textures[1]),
      fireNear: picture(volumes.fire.textures[0]), fireFar: picture(volumes.fire.textures[1]) } })
    material.forceSinglePass = true
    this.sides = [this.now = this.side(material)]
  }

  private side(material: T.ShaderMaterial): Side {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    const buffer = new T.InstancedInterleavedBuffer(new Float32Array(this.capacity * stride), stride)
    buffer.setUsage(T.DynamicDrawUsage)
    for (const [i, part] of ['spot', 'look', 'tone', 'flame'].entries())
      geometry.setAttribute(part, new T.InterleavedBufferAttribute(buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const mesh = new T.Mesh(geometry, material)
    mesh.name = this.name
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'smoke', this.place)
    return { mesh, buffer, n: 0 }
  }

  get mesh() { return this.sides[0].mesh }
  /** What the second lens sees, once there is one. */
  get second() { return this.sides[1]?.mesh }
  get shown() { return this.sides.some(side => side.mesh.visible) }
  get count() { return this.now.n }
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

  private add(x: number, y: number, z: number, size: number, picture: number, turn: number, cover: number, heat: number, color: number, sun: number, fire: number) {
    if (this.now.n >= this.capacity || !(cover > .004) || !(size > 0)) return false
    const { stage, tint } = this
    let i = this.now.n++ * stride
    stage[i++] = x; stage[i++] = y; stage[i++] = z; stage[i++] = size
    stage[i++] = picture; stage[i++] = turn; stage[i++] = cover; stage[i++] = heat
    tint.setHex(color)
    stage[i++] = tint.r; stage[i++] = tint.g; stage[i++] = tint.b; stage[i++] = sun
    tint.setHex(fire)
    stage[i++] = tint.r; stage[i++] = tint.g; stage[i++] = tint.b; stage[i] = 0
    return true
  }
  /** A ball of fire at an age from 0 to 1: it burns, turns to smoke and comes apart by itself. */
  fire(x: number, y: number, z: number, size: number, age: number, turn: number, smoke: number, heat = 1, flame = 0xff8a30, cover = 1) {
    return age >= 0 && age < 1 && this.add(x, y, z, size, fireFrame(age), turn, cover, heat, smoke, 1, flame)
  }
  /** A heap of smoke or dust, one of sixteen. */
  puff(x: number, y: number, z: number, size: number, which: number, turn: number, cover: number, color: number, sun = 1) {
    return this.add(x, y, z, size, 100 + Math.floor(which) % puffs, turn, cover, 0, color, sun, 0)
  }

  /** After the last of a frame: sorted from far to near as the lens sees them. warm draws one that nobody sees. */
  end(eye: T.Vector3 | undefined, warm = false) {
    const { stage, order, depths } = this, { mesh, buffer, n } = this.now, data = buffer.array as Float32Array
    order.length = n
    for (let i = 0; i < n; i++) {
      order[i] = i
      depths[i] = eye ? (stage[i * stride] - eye.x) ** 2 + (stage[i * stride + 1] - eye.y) ** 2 + (stage[i * stride + 2] - eye.z) ** 2 : 0
    }
    order.sort((a, b) => depths[b] - depths[a] || a - b)
    for (let i = 0; i < n; i++) data.set(stage.subarray(order[i] * stride, (order[i] + 1) * stride), i * stride)
    const { geometry } = mesh
    geometry.instanceCount = warm ? Math.max(1, n) : n
    mesh.visible = geometry.instanceCount > 0
    // Drawn with the world, one lens after the other, both use the first.
    if (this.sides[1] && !drawnLate()) this.sides[1].mesh.visible = false
    if (!n) return
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, n * stride)
    buffer.needsUpdate = true
  }

  /** Nothing burns any more, for either lens. */
  clear() {
    for (const side of this.sides) {
      side.n = side.mesh.geometry.instanceCount = 0
      side.mesh.visible = false
    }
  }
}
