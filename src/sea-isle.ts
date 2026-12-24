import * as T from 'three'
import type { FieldContext } from './field'
import { Parts, pivot } from './story-machinery-parts'
import { lead, type Gate } from './sea-lead'
import type { SeaDrive } from './sea-drive'
import type { Sea } from './sea-water'
import { fastNormals } from './fast-normals'

// A skerry of basalt columns, with a tunnel through it that a boat fits into at
// full speed. Half way in, on a ledge, stands an old chest. It opens by itself
// for whoever comes past, and its gold flies along with the boat.

type Sound = Partial<Pick<FieldContext, 'sceneCue' | 'trick' | 'chime'>>
const matrix = new T.Matrix4(), turn = new T.Quaternion(), place = new T.Vector3(), size = new T.Vector3(1, 1, 1), euler = new T.Euler(), tint = new T.Color()
const lot = (x: number, z: number, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s) }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Half the width of the tunnel, and how high its keystone stands. */
const half = 4.3, crown = 6.4
const pitch = .92, radius = 19

export class SeaIsle {
  readonly root = new T.Group()
  private readonly lid: T.Group
  private readonly glow: T.Mesh
  private readonly coins: T.InstancedMesh
  private readonly gold: { x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number, w: number, left: number }[] = []
  private open = 0
  private rest = 0
  private spilling = 0
  private readonly s: number
  private readonly c: number
  readonly chest: { x: number, z: number }
  private readonly gate: Gate

  /** yaw: the way the tunnel runs. */
  constructor(private readonly sea: Sea, readonly x: number, readonly z: number, yaw: number, private readonly sound: Sound) {
    this.root.name = 'Sea | basalt isle'
    this.s = Math.sin(yaw); this.c = Math.cos(yaw)
    const flat = new T.CylinderGeometry(pitch * .575, pitch * .585, 1, 6, 1).toNonIndexed(), stand: { x: number, z: number, top: number, foot: number }[] = []
    fastNormals(flat)
    const n = Math.ceil(radius / pitch) + 1
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const a = (i + (j & 1) * .5) * pitch, b = j * pitch * .866, top = this.top(a, b)
      if (top === undefined) continue
      const vault = this.vault(a), inside = Math.abs(a) < half + .3
      if (inside) { if (top > vault + .8) stand.push({ x: a, z: b, top, foot: vault + .35 * lot(a, b, 3) }) } else stand.push({ x: a, z: b, top, foot: -9 })
    }
    const rock = new T.MeshStandardMaterial({ name: 'Basalt', roughness: .78, metalness: .02 })
    rock.customProgramCacheKey = () => 'sea-basalt-1'
    rock.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;\nvarying float vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = (instanceMatrix*vec4(position,1.)).xyz; vTop = normal.y;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRock; varying float vTop;
        float rockHash(vec3 p) { p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz + 33.33); return fract((p.x + p.y)*p.z); }
        float rockNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
          return mix(mix(mix(rockHash(i),rockHash(i + vec3(1,0,0)),f.x),mix(rockHash(i + vec3(0,1,0)),rockHash(i + vec3(1,1,0)),f.x),f.y),mix(mix(rockHash(i + vec3(0,0,1)),rockHash(i + vec3(1,0,1)),f.x),mix(rockHash(i + vec3(0,1,1)),rockHash(i + vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float blotch = rockNoise(vRock*1.7), grain = rockNoise(vRock*19.), crack = smoothstep(.0,.07,abs(fract(vRock.y*.62 + blotch*.35 + diffuseColor.r*5.) - .5));
          diffuseColor.rgb *= (.62 + .55*blotch)*(.86 + .28*grain)*mix(.55,1.,crack);
          // Grass and lichen on top, black and shining where the sea reaches.
          float green = smoothstep(.5,.9,vTop)*smoothstep(3.2,5.2,vRock.y + 1.6*blotch);
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(vec3(.085,.190,.028),vec3(.220,.300,.050),grain),green);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.27,.05),smoothstep(.64,.84,blotch)*.30*(1. - green)*smoothstep(1.2,2.4,vRock.y));
          // Where the birds sit it is white, and it runs down the columns.
          float limed = smoothstep(.56,.80,rockNoise(vec3(vRock.x*1.9,vRock.y*.14,vRock.z*1.9)))*smoothstep(5.,9.5,vRock.y);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.62,.61,.56),limed*.45*(1. - .6*green));
          float wet = 1. - smoothstep(.5,1.7,vRock.y + .7*blotch);
          diffuseColor.rgb *= mix(1.,.42,wet);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,.22,wet);')
    }
    const columns = new T.InstancedMesh(flat, rock, stand.length)
    columns.name = 'Sea | basalt columns'
    stand.forEach(({ x: a, z: b, top, foot }, i) => {
      const px = a * this.c - b * this.s, pz = a * this.s + b * this.c, k = .15 + .085 * lot(a, b, 5)
      columns.setMatrixAt(i, matrix.compose(place.set(px, (top + foot) / 2, pz), turn.setFromEuler(euler.set((lot(a, b, 7) - .5) * .02, -yaw, (lot(a, b, 8) - .5) * .02)), size.set(1, top - foot, 1)))
      columns.setColorAt(i, tint.setRGB(k * 1.02, k, k * .98))
    })
    columns.castShadow = columns.receiveShadow = true
    columns.computeBoundingSphere()
    this.root.position.set(x, 0, z)
    this.gate = { x, z, yaw, reach: 115, wide: 24, both: true }
    this.root.add(columns)

    // The chest on its ledge, in the tunnel's right wall.
    const niche = pivot(this.root, 'Chest', 0, 0, 0), ledge = half - .35
    niche.position.set(ledge * this.c, 0, ledge * this.s)
    niche.rotation.y = -yaw - Math.PI / 2
    this.chest = { x: x + niche.position.x, z: z + niche.position.z }
    const box = new Parts(), teak = 0x7c4a22, iron = 0x3a4148, brass = 0xf2b632
    box.box(0x2c3034, [2.6, .5, 1.5], [0, 1.02, -.15], .06)
    box.box(teak, [1.55, .72, .95], [0, 1.64, 0], .04)
    for (const s of [-.62, 0, .62]) box.box(brass, [.12, .75, .99], [s, 1.64, 0], .015)
    box.box(brass, [1.60, .08, .99], [0, 1.98, 0], .02); box.box(iron, [.26, .30, .05], [0, 1.86, .50], .02)
    box.add(0xffd34d, new T.SphereGeometry(.62, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, .42, .62).translate(0, 1.92, 0))
    box.finish(niche, 'Chest', new T.MeshStandardMaterial({ name: 'Chest', vertexColors: true, roughness: .42, metalness: .35 })).castShadow = true
    this.lid = pivot(niche, 'Chest lid', 0, 2.0, -.47)
    const top = new Parts()
    top.add(teak, new T.CylinderGeometry(.475, .475, 1.55, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0, .47))
    for (const s of [-.62, 0, .62]) top.add(brass, new T.CylinderGeometry(.50, .50, .12, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(s, 0, .47))
    top.finish(this.lid, 'Chest lid', new T.MeshStandardMaterial({ name: 'Chest', vertexColors: true, roughness: .42, metalness: .35, side: T.DoubleSide }))
    // The gold shines up out of it, less and less the higher.
    const beam = new T.ConeGeometry(1.0, 2.4, 24, 4, true).rotateX(Math.PI).translate(0, 3.1, 0), up = beam.attributes.position, tone = new Float32Array(up.count * 3)
    for (let i = 0; i < up.count; i++) { const k = Math.max(0, 1 - (up.getY(i) - 1.9) / 2.3) ** 2.2; tone[i * 3] = 1.3 * k; tone[i * 3 + 1] = .82 * k; tone[i * 3 + 2] = .20 * k }
    beam.setAttribute('color', new T.BufferAttribute(tone, 3))
    this.glow = new T.Mesh(beam, new T.MeshBasicMaterial({ name: 'Chest glow', vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }))
    niche.add(this.glow)

    this.coins = new T.InstancedMesh(new T.CylinderGeometry(.13, .13, .028, 14).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ name: 'Gold', color: 0xffc53a, metalness: .85, roughness: .24, emissive: 0x3a2400 }), 90)
    this.coins.name = 'Sea | gold'
    this.coins.frustumCulled = this.coins.visible = false
    for (let i = 0; i < 90; i++) this.gold.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, w: 0, left: 0 })
  }

  /** How high the columns stand at a place of the isle's own, or nothing beside it. */
  private top(a: number, b: number) {
    const r = Math.hypot(a * .92, b), edge = radius * (.80 + .16 * Math.sin(Math.atan2(b, a) * 3 + 1) + .07 * Math.sin(Math.atan2(b, a) * 7))
    if (r > edge) return
    // A flat green top with steep sides, and steps where whole bundles of columns have broken away.
    const dome = 11.4 * (1 - smooth(edge * .66, edge, r)) + .9, side = smooth(edge * .55, edge * .8, r), step = (lot(Math.round(a / 2.7), Math.round(b / 2.7)) * 3.4 - 1.2) * side + lot(a, b) * (.35 + .5 * side)
    return Math.max(.7, dome + step)
  }
  /** The underside of the vault over the tunnel. */
  private vault(a: number) { const u = Math.min(1, Math.abs(a) / (half + .3)); return 3.2 + (crown - 3.2) * Math.sqrt(1 - u * u) }

  /** The ground a boat meets here, far below zero where there is only water. */
  readonly ground = (x: number, z: number) => {
    const dx = x - this.x, dz = z - this.z
    if (dx * dx + dz * dz > radius * radius * 1.1) return -99
    const a = dx * this.c + dz * this.s, b = -dx * this.s + dz * this.c
    return Math.abs(a) < half - .15 ? -99 : this.top(a, b) ?? -99
  }
  /** Is this place in the isle or its tunnel? */
  covers(x: number, z: number, more = 0) { return (x - this.x) ** 2 + (z - this.z) ** 2 < (radius + more) ** 2 }

  /** Whoever comes roughly the right way is led into the tunnel, unless he steers himself. */
  guide(drive: SeaDrive, dt: number) { lead(drive, this.gate, dt) }
  /** Keeps a lens out of the rock: in the tunnel it stays under the vault, beside it on this side of the wall. */
  steady(eye: T.Vector3, boat: SeaDrive) {
    if (!this.covers(eye.x, eye.z, 3)) return
    const dx = eye.x - this.x, dz = eye.z - this.z, a = dx * this.c + dz * this.s, ba = (boat.x - this.x) * this.c + (boat.z - this.z) * this.s
    if (Math.abs(ba) < half && Math.abs(a) < half + 5) {
      const in_ = Math.max(-2.5, Math.min(2.5, a))
      eye.x += (in_ - a) * this.c; eye.z += (in_ - a) * this.s
      eye.y = Math.min(eye.y, this.vault(in_) - .7)
      return
    }
    for (let k = 0; k < 7 && this.ground(eye.x, eye.z) > eye.y - .8; k++) { eye.x += (boat.x - eye.x) * .2; eye.z += (boat.z - eye.z) * .2; if (k > 2) eye.y += .25 }
  }

  update(dt: number, drive: SeaDrive | undefined, t: number, lens: T.Vector3) {
    const { chest } = this, near = (lens.x - this.x) ** 2 + (lens.z - this.z) ** 2 < 700 ** 2
    this.root.visible = near
    if (!near || !(dt > 0)) return
    this.rest -= dt
    const by = drive && (drive.x - chest.x) ** 2 + (drive.z - chest.z) ** 2 < 7.5 ** 2
    if (by && this.rest <= 0 && this.open < .1) {
      this.rest = 45
      this.spilling = 1.1
      drive.nitro = 1
      this.sound.sceneCue?.('creak', { gain: .8 })
      this.sound.trick?.(2, .95, 0)
    }
    this.open += ((this.rest > 38 ? 1 : 0) - this.open) * Math.min(1, dt * (this.rest > 38 ? 9 : 2))
    this.lid.rotation.x = -this.open * 1.9
    ;(this.glow.material as T.MeshBasicMaterial).opacity = this.open * (.32 + .08 * Math.sin(t * 9))
    this.glow.visible = this.open > .02
    if (this.spilling > 0) {
      this.spilling -= dt
      for (let k = 0, i = 0; i < this.gold.length && k < 3; i++) {
        const g = this.gold[i]
        if (g.left > 0) continue
        k++
        Object.assign(g, { x: chest.x, y: 2.3, z: chest.z, vx: (drive?.vx ?? 0) * (.55 + .5 * Math.random()) + (Math.random() - .5) * 7 - this.c * 2.6, vy: 4 + 6 * Math.random(), vz: (drive?.vz ?? 0) * (.55 + .5 * Math.random()) + (Math.random() - .5) * 7 - this.s * 2.6, a: Math.random() * 6, w: 8 + 14 * Math.random(), left: 4 })
      }
    }
    let any = false
    for (let i = 0; i < this.gold.length; i++) {
      const g = this.gold[i]
      if (g.left <= 0) { size.setScalar(0); this.coins.setMatrixAt(i, matrix.compose(place.set(0, -50, 0), turn.identity(), size)); continue }
      any = true
      g.left -= dt; g.vy -= 9.81 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += g.w * dt
      const level = this.sea.height(g.x, g.z, t)
      if (g.y < level && g.vy < 0) {
        // It skips over the water a few times before it goes down.
        if (g.vy < -2 && Math.random() < .75) { g.vy *= -.52; g.vx *= .8; g.vz *= .8; this.sea.splash(g.x, g.z, .4, -1.2) } else g.left = 0
      }
      size.setScalar(1)
      this.coins.setMatrixAt(i, matrix.compose(place.set(g.x, g.y, g.z), turn.setFromEuler(euler.set(g.a * .6, g.a, 0)), size))
    }
    size.setScalar(1)
    this.coins.visible = any
    if (any) this.coins.instanceMatrix.needsUpdate = true
  }
  addTo(root: T.Group) { root.add(this.root, this.coins) }
}
