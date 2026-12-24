import * as T from 'three'

// What comes out of the pipe of a diesel: a grey breath when it runs light, a
// dark shove when it has to work. Soft round puffs that rise, grow and drift.
// The same puffs in white are steam.

export class Smoke {
  readonly mesh: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>
  private readonly at; private readonly v; private readonly age; private readonly size
  private readonly look: T.InstancedBufferAttribute
  private next = 0
  private readonly owed = new Map<T.Object3D, number>()
  private readonly p = new T.Vector3(); private readonly m = new T.Matrix4()
  constructor(steam = false, private readonly room = 90) {
    this.at = new Float32Array(room * 3); this.v = new Float32Array(room * 3); this.age = new Float32Array(room).fill(9); this.size = new Float32Array(room)
    const g = new T.PlaneGeometry(1, 1)
    this.look = new T.InstancedBufferAttribute(new Float32Array(room * 2), 2)
    g.setAttribute('look', this.look)
    const m = new T.ShaderMaterial({ name: steam ? 'Steam' : 'Diesel smoke', transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec2 look; varying vec2 at, how; void main() { at = position.xy*2.; how = look; vec4 p = viewMatrix*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float s = length(instanceMatrix[0].xyz); p.xy += position.xy*s; gl_Position = projectionMatrix*p; }`,
      fragmentShader: /* glsl */`varying vec2 at, how; void main() { float r = length(at + .16*vec2(sin(at.y*5. + how.y*40.),cos(at.x*6. + how.y*31.))); float a = how.x*smoothstep(1.,.15,r); if (a < .004) discard; vec3 c = ${steam ? 'mix(vec3(.62,.69,.76),vec3(1.18,1.17,1.15),smoothstep(-.7,.6,at.y + .5*at.x))' : 'mix(vec3(.085,.08,.075),vec3(.30,.31,.32),clamp(.5 + .5*at.y - how.x*.5,0.,1.))'}; gl_FragColor = vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
    this.mesh = new T.InstancedMesh(g, m, room)
    this.mesh.name = steam ? 'Steam' : 'Diesel smoke'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 9010
    for (let i = 0; i < room; i++) this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0))
  }
  /** hard: 0 runs light, 1 gives all it has. */
  puff(pipe: T.Object3D, dt: number, hard: number) {
    const owed = (this.owed.get(pipe) ?? 0) + dt * (3 + 15 * hard)
    this.owed.set(pipe, owed % 1)
    if (owed < 1) return
    const { x, y, z } = pipe.getWorldPosition(this.p)
    this.add(x, y, z, (Math.random() - .5) * .3, 1.1 + 2.6 * hard, (Math.random() - .5) * .3, .16 + .16 * hard, .10 + .44 * hard)
  }
  /** One puff somewhere: how it goes, how large it is, how dense. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, dense: number) {
    const i = this.next, o = 3 * i, { at, v } = this
    this.next = (i + 1) % this.room
    at[o] = x; at[o + 1] = y; at[o + 2] = z; v[o] = vx; v[o + 1] = vy; v[o + 2] = vz
    this.age[i] = 0; this.size[i] = size
    this.look.setXY(i, dense, Math.random())
  }
  update(dt: number) {
    const { at, v, age, size, look, mesh, m, room } = this, slow = Math.exp(-dt * 1.3)
    for (let i = 0; i < room; i++) {
      if (age[i] > 2.4) continue
      const o = 3 * i, a = age[i] += dt
      v[o] += dt * .5; v[o + 1] *= slow
      at[o] += v[o] * dt; at[o + 1] += v[o + 1] * dt; at[o + 2] += v[o + 2] * dt
      const s = a > 2.4 ? 0 : size[i] * (1 + a * 3.2)
      look.setX(i, look.getX(i) * Math.exp(-dt * 1.5))
      mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(at[o], at[o + 1], at[o + 2]))
    }
    mesh.instanceMatrix.needsUpdate = look.needsUpdate = true
  }
}
