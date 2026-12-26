import * as T from 'three'

// Every light of the evening in one draw. Far down the valley a window is a
// star with a white middle, never smaller than the eye can find. Close by a
// candle has a flame: round below, drawn out to a point above. And a pane with
// seven of them is warm all over. They stand still. Nothing flickers.

export type Kind = 'star' | 'flame' | 'warmth'
const kinds: readonly Kind[] = ['star', 'flame', 'warmth']
interface Place { x: number, y: number, z: number }

export class Lights {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly centre: T.InstancedBufferAttribute
  private readonly tint: T.InstancedBufferAttribute
  private readonly lamp: T.InstancedBufferAttribute
  private readonly way: T.InstancedBufferAttribute
  private count = 0

  constructor(readonly capacity: number, name: string) {
    const geometry = new T.InstancedBufferGeometry(), own = (size: number) => new T.InstancedBufferAttribute(new Float32Array(capacity * size), size)
    geometry.setIndex([0, 1, 2, 2, 3, 0])
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geometry.setAttribute('centre', this.centre = own(3))
    geometry.setAttribute('tint', this.tint = own(3))
    geometry.setAttribute('lamp', this.lamp = own(4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute)
    geometry.setAttribute('way', this.way = own(4))
    geometry.instanceCount = capacity
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      name, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        // Radius in metres, the smallest radius as a share of the distance, how much of it burns, what it is.
        attribute vec3 centre, tint;
        attribute vec4 lamp;
        // The side a window looks to, and from how far it is a star.
        attribute vec4 way;
        varying vec3 hue;
        varying vec2 corner;
        varying float level, kind;
        void main() {
          vec4 p = modelViewMatrix * vec4(centre,1.);
          float depth = max(.01,-p.z), radius = max(lamp.x,depth * lamp.y), seen = 1.;
          if (dot(way.xy,way.xy) > .5) seen = smoothstep(-.02,.2,dot(normalize(cameraPosition.xz - centre.xz),way.xy));
          if (way.w > 0.) seen *= smoothstep(way.z,way.w,depth);
          hue = tint; corner = position.xy; level = lamp.z * seen; kind = lamp.w;
          p.xy += position.xy * radius;
          // Nearer along the line of sight: the picture stays, and the wall behind does not cut into it.
          p.xyz *= 1. - min(.4,.5 * radius / depth);
          gl_Position = projectionMatrix * p;
          if (level <= .002) gl_Position = vec4(2.,2.,2.,1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 hue;
        varying vec2 corner;
        varying float level, kind;
        void main() {
          float r = length(corner);
          if (r > 1. || level <= .002) discard;
          float air = (1. - r) * (1. - r), a;
          vec3 c = hue;
          if (kind < .5) {
            float core = exp(-15. * r * r);
            a = core + .3 * air;
            c = mix(hue,vec3(1.),.4 * core * level);
          } else if (kind < 1.5) {
            vec2 q = corner * 3.4;
            float t = q.y * .5 + .5, wide = 1.16 * sqrt(max(0.,t)) * max(0.,1. - t), edge = max(.09,1.3 * fwidth(q.x)), body = smoothstep(edge,-edge,abs(q.x) - wide) * step(0.,t) * step(t,1.);
            float heart = smoothstep(.95,.15,abs(q.x) / max(.05,wide)) * (1. - .55 * t);
            c = mix(hue * vec3(1.,.74,.46),vec3(1.,.95,.84),heart * body);
            a = body * .95 + .34 * air * air;
          } else a = .4 * pow(1. - r,2.4);
          gl_FragColor = vec4(c,min(1.,a) * level);
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
  }

  /** size: radius in metres. far: the smallest radius as a share of the distance. face: the side it looks to. from: metres where a star begins to show and where it is whole. */
  add(kind: Kind, hex: number, size: number, far: number, at: Place, power: number, { face, from }: { face?: { x: number, z: number }, from?: readonly [number, number] } = {}) {
    const i = this.count++, c = new T.Color(hex)
    if (i >= this.capacity) throw new Error('No room for another light')
    this.tint.setXYZ(i, c.r, c.g, c.b)
    this.lamp.setXYZW(i, size, far, power, kinds.indexOf(kind))
    this.centre.setXYZ(i, at.x, at.y, at.z)
    this.way.setXYZW(i, face?.x ?? 0, face?.z ?? 0, from?.[0] ?? 0, from?.[1] ?? 0)
    return i
  }
  dim(i: number, power: number) { if (this.lamp.getZ(i) !== power) { this.lamp.setZ(i, power); this.lamp.needsUpdate = true } }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
