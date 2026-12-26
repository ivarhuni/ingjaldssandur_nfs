import * as T from 'three'
import { fastNormals } from '../../fast-normals'

// What flies when the car goes through a drift: loose powder that is lit by the
// moon and by the lamps, fine grains, and a few soft lumps that fall and lie.
// The powder is worked out on the card from where and when it was thrown, so it
// costs nothing while it flies. None of it comes near the lens.

const many = 1400, stones = 72

export class Powder {
  readonly root = new T.Group()
  private readonly geometry = new T.InstancedBufferGeometry()
  private readonly born = new T.InstancedBufferAttribute(new Float32Array(4 * many), 4).setUsage(T.DynamicDrawUsage)
  private readonly speed = new T.InstancedBufferAttribute(new Float32Array(4 * many), 4).setUsage(T.DynamicDrawUsage)
  private readonly look = new T.InstancedBufferAttribute(new Float32Array(4 * many), 4).setUsage(T.DynamicDrawUsage)
  private readonly uniforms = { time: { value: 0 }, lamp: { value: new T.Vector3() }, ahead: { value: new T.Vector3(0, 0, -1) } }
  private readonly material: T.ShaderMaterial
  private readonly lumps: T.InstancedMesh<T.BufferGeometry, T.MeshLambertMaterial>
  private readonly at = new Float32Array(3 * stones)
  private readonly fly = new Float32Array(3 * stones)
  private readonly size = new Float32Array(stones)
  private readonly left = new Float32Array(stones)
  private next = 0
  private stone = 0
  private seed = 624
  private fresh = 0
  private last = 0
  private way = 0

  constructor(private readonly ground: (x: number, z: number) => number) {
    this.root.name = 'Heim fyrir jól · mjöll'
    const { geometry } = this
    geometry.setIndex([0, 1, 2, 2, 3, 0])
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    this.born.array.fill(-99)
    geometry.setAttribute('born', this.born); geometry.setAttribute('speed', this.speed); geometry.setAttribute('look', this.look)
    geometry.instanceCount = many
    this.material = new T.ShaderMaterial({
      name: 'Heim fyrir jól · mjöll', uniforms: this.uniforms, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        // Where and when; how fast and for how long; size, growth, how thick, and how much the air holds it.
        attribute vec4 born, speed, look;
        uniform float time;
        uniform vec3 lamp, ahead;
        varying vec2 corner;
        varying vec3 hue;
        varying float level, soft, kind;
        void main() {
          float t = time - born.w, u = t / max(.01,speed.w);
          corner = position.xy;
          level = 0.; soft = 0.; hue = vec3(0.); kind = 0.;
          gl_Position = vec4(2.,2.,2.,1.);
          if (u >= 0. && u < 1.) {
            float k = look.w, slow = (1. - exp(-k * t)) / k, weight = k > 2. ? 1.3 : 6.;
            vec3 p = born.xyz + speed.xyz * slow;
            p.y -= weight * (t - slow) / k;
            float size = look.x + look.y * sqrt(u);
            vec4 q = viewMatrix * vec4(p,1.);
            float depth = -q.z;
            // A grain is never finer than the picture can hold.
            q.xy += position.xy * max(size,look.y > 0. ? 0. : depth * .0011);
            gl_Position = projectionMatrix * q;
            level = look.z * smoothstep(0.,.10,u) * (1. - u) * (1. - .4 * u) * smoothstep(4.2,7.4,depth);
            soft = look.y > 0. ? 1. : 0.;
            kind = fract(born.x * 7.31 + born.z * 3.17);
            vec3 to = p - lamp;
            float far = length(to), beam = smoothstep(.90,.985,dot(to / max(.2,far),ahead)) * exp(-.09 * far);
            hue = mix(vec3(.46,.57,.76),vec3(.80,.88,1.),.5 + .5 * position.y) + vec3(.62,.60,.52) * beam;
          }
        }`,
      fragmentShader: /* glsl */`
        varying vec2 corner;
        varying vec3 hue;
        varying float level, soft, kind;
        float lot(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1))) * 9413.7); }
        float cloth(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lot(i),lot(i + vec2(1.,0.)),f.x),mix(lot(i + vec2(0.,1.)),lot(i + 1.),f.x),f.y); }
        void main() {
          float r = length(corner);
          if (r > 1. || level <= .002) discard;
          float a = 1. - smoothstep(.2,1.,r);
          if (soft > .5) {
            vec2 p = corner * 2.1 + 31. * kind;
            a = pow(1. - r,1.25) * smoothstep(.12,.92,.62 * cloth(p) + .38 * cloth(p * 2.3) + .30 * (1. - r));
          }
          gl_FragColor = vec4(min(hue,vec3(1.)),a * level);
          #include <colorspace_fragment>
        }`,
    })
    const cloud = new T.Mesh(geometry, this.material)
    cloud.name = 'Heim fyrir jól · mjöll'
    cloud.frustumCulled = false
    cloud.renderOrder = 4

    const lump = new T.IcosahedronGeometry(1, 2), p = lump.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + .13 * Math.sin(3.1 * x + 1.7 * y) + .09 * Math.sin(5.3 * z - 2.1 * x)
      p.setXYZ(i, x * r * 1.12, y * r * .74, z * r)
    }
    fastNormals(lump)
    this.lumps = new T.InstancedMesh(lump, new T.MeshLambertMaterial({ color: 0xf2f6ff, emissive: 0x4d5a74 }), stones)
    this.lumps.name = 'Heim fyrir jól · snjókögglar'
    this.lumps.frustumCulled = false
    for (let i = 0; i < stones; i++) this.lumps.setMatrixAt(i, pose.makeScale(0, 0, 0))
    this.root.add(cloud, this.lumps)
  }
  private lot() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647 }
  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, thick: number, drag: number) {
    const i = this.next = (this.next + 1) % many
    this.born.setXYZW(i, x, y, z, this.uniforms.time.value)
    this.speed.setXYZW(i, vx, vy, vz, life)
    this.look.setXYZW(i, size, grow, thick, drag)
    this.fresh++
  }

  /** The nose goes into the snow at (x, y, z), the way (fx, fz) at speed metres a second. */
  burst(x: number, y: number, z: number, fx: number, fz: number, speed: number, amount: number) {
    const rx = -fz, rz = fx, R = () => this.lot()
    for (let n = 0; n < 200 * amount; n++) {
      const side = R() * 2 - 1, on = speed * (.55 + .75 * R()), out = side * (3 + 5.4 * R()), up = (1.5 + 4.6 * R()) * (.6 + .5 * amount)
      this.put(x + rx * side * .95, y + R() * .5 * amount, z + rz * side * .95, fx * on + rx * out, up, fz * on + rz * out, .85 + .7 * R(), .15 + .17 * R(), .55 + .8 * R(), .30 + .28 * R(), 2.1 + .8 * R())
    }
    for (let n = 0; n < 260 * amount; n++) {
      const side = R() * 2 - 1, on = speed * (.6 + .8 * R()), out = side * (1.4 + 6 * R()), up = (1.6 + 5 * R()) * (.55 + .5 * amount)
      this.put(x + rx * side, y + R() * .6 * amount, z + rz * side, fx * on + rx * out, up, fz * on + rz * out, .8 + .6 * R(), .010 + .014 * R() ** 2, 0, .75, .7 + .5 * R())
    }
    for (let n = 0; n < 20 * amount; n++) {
      const i = this.stone = (this.stone + 1) % stones, side = R() < .5 ? -1 : 1, on = speed * (.45 + .5 * R()), out = side * (1.6 + 2.6 * R())
      this.at.set([x + rx * side * (.5 + .5 * R()), y + .1 + .4 * R() * amount, z + rz * side * (.5 + .5 * R())], 3 * i)
      this.fly.set([fx * on + rx * out, 1.2 + 2.3 * R(), fz * on + rz * out], 3 * i)
      this.size[i] = .02 + .036 * R() ** 2
      this.left[i] = 3 + 2 * R()
    }
  }
  /** Both walls of the cut let go of a little, for so many metres of way. */
  spray(x: number, y: number, z: number, fx: number, fz: number, speed: number, metres: number, amount: number) {
    const rx = -fz, rz = fx, R = () => this.lot()
    for (this.way += Math.min(3, metres); this.way > .12; this.way -= .12) for (const side of [-1, 1]) {
      const back = R() * .8
      this.put(x + rx * side * .95 - fx * back, y + .25 * R(), z + rz * side * .95 - fz * back, fx * speed * (.35 + .4 * R()) + rx * side * (1.9 + 3.4 * R()), 1 + 3.1 * R() * amount, fz * speed * (.35 + .4 * R()) + rz * side * (1.9 + 3.4 * R()), .75 + .5 * R(), .12 + .13 * R(), .45 + .6 * R(), (.24 + .22 * R()) * (.5 + .5 * amount), 2.2)
      if (R() < .8) this.put(x + rx * side - fx * back, y + .3 * R(), z + rz * side - fz * back, fx * speed * (.4 + .5 * R()) + rx * side * (1.2 + 3.8 * R()), 1 + 2.4 * R() * amount, fz * speed * (.4 + .5 * R()) + rz * side * (1.2 + 3.8 * R()), .7 + .5 * R(), .010 + .012 * R() ** 2, 0, .7, .8)
    }
  }
  /** All that is in the air goes with the car from one place to another, turned by so much about it. What lay on the ground stays behind. */
  carry(x0: number, y0: number, z0: number, x: number, y: number, z: number, turned: number) {
    const c = Math.cos(turned), s = Math.sin(turned), { at, fly, left } = this, a = this.born.array, v = this.speed.array
    for (let i = 0; i < 4 * many; i += 4) {
      const dx = a[i] - x0, dz = a[i + 2] - z0, vx = v[i], vz = v[i + 2]
      a[i] = x + dx * c - dz * s; a[i + 1] += y - y0; a[i + 2] = z + dx * s + dz * c
      v[i] = vx * c - vz * s; v[i + 2] = vx * s + vz * c
    }
    this.fresh = many
    for (let i = 0; i < 3 * stones; i += 3) {
      const dx = at[i] - x0, dz = at[i + 2] - z0, vx = fly[i], vz = fly[i + 2]
      if (!vx && !fly[i + 1]) left[i / 3] = Math.min(left[i / 3], 1e-3)
      at[i] = x + dx * c - dz * s; at[i + 1] += y - y0; at[i + 2] = z + dx * s + dz * c
      fly[i] = vx * c - vz * s; fly[i + 2] = vx * s + vz * c
    }
  }
  update(dt: number, lamp?: T.Vector3, ahead?: T.Vector3) {
    this.uniforms.time.value += dt
    if (lamp && ahead) { this.uniforms.lamp.value.copy(lamp); this.uniforms.ahead.value.copy(ahead) }
    if (this.fresh) {
      for (const a of [this.born, this.speed, this.look]) {
        a.clearUpdateRanges()
        // The ring may have turned over since the last picture.
        const from = this.last + 1, n = Math.min(many, this.fresh)
        if (from + n <= many) a.addUpdateRange(4 * from, 4 * n)
        else { a.addUpdateRange(4 * Math.min(from, many - 1), 4 * (many - Math.min(from, many - 1))); a.addUpdateRange(0, 4 * (from + n - many)) }
        a.needsUpdate = true
      }
      this.last = this.next
      this.fresh = 0
    }
    let moved = false
    const { at, fly, left, size, lumps } = this
    for (let i = 0; i < stones; i++) if (left[i] > 0) {
      const k = 3 * i
      moved = true
      left[i] -= dt
      if (fly[k + 1] !== 0 || fly[k] !== 0) {
        at[k] += fly[k] * dt; at[k + 1] += (fly[k + 1] - 4.9 * dt) * dt; at[k + 2] += fly[k + 2] * dt
        fly[k + 1] -= 9.8 * dt
        const slow = Math.exp(-dt * .5), floor = this.ground(at[k], at[k + 2]) + .45 * size[i]
        fly[k] *= slow; fly[k + 2] *= slow
        // Snow does not bounce. It lands and lies.
        if (at[k + 1] < floor && fly[k + 1] < 0) { at[k + 1] = floor; fly[k] = fly[k + 1] = fly[k + 2] = 0 }
      }
      const a = left[i] * 1.7 + i, s = Math.max(0, size[i] * Math.min(1, left[i] / .7)), lies = fly[k + 1] === 0
      pose.compose(spot.set(at[k], at[k + 1], at[k + 2]), turn.setFromEuler(euler.set(lies ? i : a, i * 1.3, lies ? 0 : a * .6)), scale.setScalar(s))
      lumps.setMatrixAt(i, pose)
    }
    if (moved) lumps.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.root.removeFromParent()
    this.geometry.dispose(); this.material.dispose()
    this.lumps.geometry.dispose(); this.lumps.material.dispose(); this.lumps.dispose()
  }
}
const pose = new T.Matrix4(), spot = new T.Vector3(), turn = new T.Quaternion(), euler = new T.Euler(), scale = new T.Vector3()
