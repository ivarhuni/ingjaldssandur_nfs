import * as T from 'three'
import { groundCell, groundSize, type GroundMap } from './ground-map'
import { ringUpload } from './ring-upload'
import { firstTouch, flightGLSL } from './thrown'

// Real parts of things that broke: a post, a rail, a board, half a bale, a lamp.
// Each keeps the shape and the material it had while it stood, leaves with the
// push that broke it, turns about its own middle, comes down on the real ground,
// hops, slides and lies there on its broad side.
//
// Like the grains (grains.ts) a piece is written once and the card does the
// rest, so a hundred of them cost one draw call and nothing per frame. One
// Pieces holds one kind of part; whoever owns the thing that breaks makes it.

const stride = 28

/** How a kind of part moves. */
export interface PieceWays { /** Share of its fall it comes up with. */ bounce: number, /** How the ground holds it, 0 to 1. */ grip: number, /** How the air holds it, a second. */ drag: number }
export const oak: PieceWays = { bounce: .30, grip: .50, drag: .22 }, steelBar: PieceWays = { bounce: .36, grip: .34, drag: .08 },
  plastic: PieceWays = { bounce: .46, grip: .36, drag: .45 }, haySlab: PieceWays = { bounce: .08, grip: .80, drag: .70 }

const head = (cell: number) => /* glsl */`
  attribute vec4 pieceX, pieceY, pieceZ; // how it stood: its three axes as rows, and its middle
  attribute vec4 pieceGo;    // metres a second, and when it left
  attribute vec4 pieceSpin;  // round which axis, turns times 2 pi a second
  attribute vec4 pieceFate;  // seconds it stays, height of the ground it left, a lot, how high its middle lies at rest
  attribute vec4 pieceTone;
  uniform float pieceSeconds;
  uniform vec3 pieceWays;
  uniform vec3 pieceUp;      // the axis of the part that points up when it lies on its broad side
  ${flightGLSL(cell)}
  vec3 pieceAt;
  mat3 pieceTurned;
  float pieceSize;
  mat3 turnedBy(vec3 a, float r) {
    float c = cos(r), s = sin(r), t = 1. - c;
    return mat3(t*a.x*a.x + c,t*a.x*a.y + s*a.z,t*a.x*a.z - s*a.y, t*a.x*a.y - s*a.z,t*a.y*a.y + c,t*a.y*a.z + s*a.x, t*a.x*a.z + s*a.y,t*a.y*a.z - s*a.x,t*a.z*a.z + c);
  }
  void placePiece() {
    float age = pieceSeconds - pieceGo.w, lot = pieceFate.z, turned, still;
    mat3 stood = transpose(mat3(pieceX.xyz,pieceY.xyz,pieceZ.xyz));
    pieceAt = vec3(pieceX.w,pieceY.w,pieceZ.w);
    pieceSize = age < 0. || age >= pieceFate.x ? 0. : smoothstep(pieceFate.x,pieceFate.x - .5,age);
    if (pieceSize <= 0.) { pieceTurned = mat3(0.); return; }
    vec3 v = pieceGo.xyz, n = vec3(0.,1.,0.);
    fly(pieceAt,v,n,turned,still,age,pieceWays,lot,pieceFate.y,pieceFate.w,0.);
    // It loses its spin to the ground, and falls over onto its broad side.
    mat3 way = turnedBy(pieceSpin.xyz,pieceSpin.w*turned)*stood;
    float lies = smoothstep(0.,.22,still);
    if (lies > 0.) {
      vec3 up = way*pieceUp, over = cross(up,n);
      float s = length(over), c = dot(up,n);
      // Whichever broad side is nearer.
      if (c < 0.) { over = -over; c = -c; }
      if (s > 1e-4) way = turnedBy(over/s,atan(s,c)*lies)*way;
    }
    pieceTurned = way;
  }
`

/** The same material, for parts that fly. Colours of the vertices and of each piece both count. */
function flying(material: T.Material, uniforms: Record<string, T.IUniform>) {
  const own = material.clone(), before = material.onBeforeCompile
  own.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec3 pieceTint;\n' + shader.vertexShader
      .replace('#include <common>', () => `#include <common>\n${head(groundCell)}`)
      .replace('#include <beginnormal_vertex>', 'placePiece(); pieceTint = pieceTone.rgb;\nvec3 objectNormal = pieceTurned*normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = pieceAt + pieceTurned*(position*pieceSize);')
    shader.fragmentShader = 'varying vec3 pieceTint;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= pieceTint;')
  }
  own.customProgramCacheKey = () => `${material.customProgramCacheKey()} piece`
  return own
}

export class Pieces {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.Material>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private readonly tint = new T.Color()
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity
  /** Half its thickness: how high its middle lies when it has come to rest. */
  readonly rest: number

  /** part stands about its own middle, in metres. ground tells which map belongs to the lens that draws. */
  constructor(part: T.BufferGeometry, material: T.Material, readonly capacity: number, name: string, readonly ways: PieceWays,
    ground: (camera: T.Camera) => GroundMap | undefined, readonly seconds: { value: number }, wind = new T.Vector2()) {
    const geometry = new T.InstancedBufferGeometry()
    for (const [key, attribute] of Object.entries(part.attributes)) geometry.setAttribute(key, attribute as T.BufferAttribute)
    geometry.setIndex(part.index)
    part.computeBoundingBox()
    // It comes to lie on its broad side: along its thinnest axis.
    const size = part.boundingBox!.getSize(new T.Vector3()), up = size.x <= size.y && size.x <= size.z ? new T.Vector3(1, 0, 0) : size.y <= size.z ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1)
    this.rest = Math.min(size.x, size.y, size.z) / 2
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, key] of ['pieceX', 'pieceY', 'pieceZ', 'pieceGo', 'pieceSpin', 'pieceFate', 'pieceTone'].entries())
      geometry.setAttribute(key, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const none = new T.DataTexture(new Float32Array(1).fill(-1e4), 1, 1, T.RedFormat, T.FloatType)
    none.needsUpdate = true
    const uniforms = { pieceSeconds: seconds, pieceWays: { value: new T.Vector3(ways.bounce, ways.grip, ways.drag) }, pieceUp: { value: up },
      ground: { value: none as T.Texture }, middle: { value: new T.Vector3(0, 0, groundSize) }, wind: { value: wind } }
    const mesh = this.mesh = new T.Mesh<T.InstancedBufferGeometry, T.Material>(geometry, flying(material, uniforms))
    mesh.name = name
    mesh.frustumCulled = mesh.visible = false
    mesh.receiveShadow = true
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const map = ground(camera)
      uniforms.ground.value = map?.texture ?? none
      if (map) uniforms.middle.value.set(map.corner.x * groundCell + groundSize / 2, map.corner.z * groundCell + groundSize / 2, groundSize)
    }
    geometry.addEventListener('dispose', () => { none.dispose(); mesh.material.dispose() })
  }

  /**
   * One piece leaves the place where it stood. matrix is that place (turned and
   * scaled as it was), v its speed, spin the axis it turns about times how fast,
   * home the height of the ground there. Returns when and where it first touches
   * down, for its sound and its dust.
   */
  add(matrix: T.Matrix4, start: number, v: T.Vector3, spin: T.Vector3, stay: number, home: number, color: T.ColorRepresentation = 0xffffff, lot = 0) {
    const { data, tint } = this, m = matrix.elements, rate = spin.length()
    tint.set(color)
    let i = this.cursor * stride
    for (let row = 0; row < 3; row++) { data[i++] = m[row]; data[i++] = m[4 + row]; data[i++] = m[8 + row]; data[i++] = m[12 + row] }
    data[i++] = v.x; data[i++] = v.y; data[i++] = v.z; data[i++] = start
    data[i++] = rate ? spin.x / rate : 0; data[i++] = rate ? spin.y / rate : 1; data[i++] = rate ? spin.z / rate : 0; data[i++] = rate
    data[i++] = stay; data[i++] = home; data[i++] = lot; data[i++] = this.rest
    data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i] = 1
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % this.capacity
    this.expiry = Math.max(this.expiry, start + stay)
    this.dirty++
    return firstTouch(m[12], m[13], m[14], v.x, v.y, v.z, this.ways.drag, () => home, this.rest)
  }

  flush(warm = false) {
    const { mesh } = this
    mesh.visible = this.seconds.value < this.expiry
    if (!mesh.visible) mesh.geometry.instanceCount = this.cursor = 0
    else this.upload(this.cursor, this.dirty)
    this.dirty = 0
    if (warm && !mesh.visible) {
      mesh.visible = true
      mesh.geometry.instanceCount = 1
    }
  }

  reset() {
    this.cursor = this.dirty = this.mesh.geometry.instanceCount = 0
    this.expiry = -Infinity
    this.mesh.visible = false
    this.buffer.clearUpdateRanges()
    this.data.fill(0)
    this.buffer.needsUpdate = true
  }
}
