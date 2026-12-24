import * as T from 'three'
import { Parts, pivot } from './story-machinery-parts'
import { Spring } from './hands-worker'

// Clean washing on a line, white and in colours, that swings in the wind.

const cloth = (hex: number, stripes: number, uniforms: Record<string, T.IUniform>) => {
  const m = new T.MeshStandardMaterial({ name: 'Washing', color: 0xffffff, roughness: .92, side: T.DoubleSide })
  const hue = { value: new T.Color(hex) }, how = { value: stripes }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { hue, how })
    shader.vertexShader = `uniform float blow, swing, lot; uniform vec2 wide; varying vec2 vCloth;
      vec3 hang(vec2 q) {
        float v = q.y, a = swing*(.35 + .65*v) + v*(.10*sin(blow*1.7 + q.x*3.1 + lot) + .05*sin(blow*3.9 - q.x*6. + v*4. + lot*3.));
        return vec3((q.x - .5)*wide.x*(1. - .05*v*sin(blow + lot)),-v*wide.y*cos(a),v*wide.y*sin(a) + .05*(1. - v*.4)*sin(q.x*19. + lot));
      }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `vCloth = uv;
      vec3 c0 = hang(uv), c1 = hang(uv + vec2(.01,0.)) - hang(uv - vec2(.01,0.)), c2 = hang(uv + vec2(0.,.01)) - hang(uv - vec2(0.,.01));
      vec3 objectNormal = normalize(cross(c2,c1) + vec3(1e-6));`).replace('#include <begin_vertex>', 'vec3 transformed = c0;')
    shader.fragmentShader = 'varying vec2 vCloth; uniform vec3 hue; uniform float how;\n' + shader.fragmentShader.replace('#include <color_fragment>', `{
      vec3 white = vec3(.93,.94,.95); float s = how < .5 ? 1. : how < 1.5 ? smoothstep(.46,.50,abs(fract(vCloth.x*6.) - .5)*2.) : how < 2.5 ? 1. - smoothstep(.20,.23,length(fract(vCloth*vec2(7.,6.)) - .5)) : 0.;
      diffuseColor.rgb = mix(white,hue,s);
    }`)
  }
  m.customProgramCacheKey = () => 'washing'
  return m
}
interface Sheet { root: T.Group, mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, u: Record<'blow' | 'swing' | 'lot', { value: number }>, angle: Spring, x: number }

const wardrobe: readonly (readonly [number, number, number, number])[] = [[0xffffff, 0, 1.7, 1.5], [0x4aa3e0, 1, 1.5, 1.35], [0xffd23c, 0, 1.6, 1.45], [0xe2452f, 2, 1.5, 1.3], [0xffffff, 0, 1.7, 1.5], [0x3fae6a, 1, 1.4, 1.4], [0xff7fb4, 2, 1.6, 1.4], [0xffffff, 0, 1.7, 1.5], [0x8e5bd0, 1, 1.5, 1.4]]
export class Laundry {
  readonly root = new T.Group()
  readonly sheets: Sheet[] = []
  private t = 0
  /** lines: the middle of each in the world, the way one walks through it, and how long it is. */
  constructor(ground: (x: number, z: number) => number, lines: readonly { x: number, z: number, yaw: number, long: number }[]) {
    const { root } = this, p = new Parts(), posts = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 })
    root.name = 'Clean washing'
    let k = 0
    for (const line of lines) {
      const g = pivot(root, 'Line', line.x, ground(line.x, line.z), line.z)
      g.rotation.y = line.yaw
      for (const s of [-1, 1]) { const x = s * line.long / 2; p.bar(0xf2efe6, .045, [x, -.3, 0], [x, 2.22, 0], 12); p.bar(0xd8332a, .05, [x, 2.0, 0], [x, 2.12, 0], 12); p.bar(0xf2efe6, .03, [x, 2.14, -.35], [x, 2.14, .35], 10) }
      p.pipe(0xe8e4d8, .008, [[-line.long / 2, 2.14, 0], [0, 2.02, 0], [line.long / 2, 2.14, 0]], 16)
      p.finish(g, 'Posts and line', posts)
      const n = Math.max(1, Math.round((line.long - .6) / 1.85))
      for (let j = 0; j < n; j++, k++) { const x = (j - (n - 1) / 2) * 1.85, [hex, how, w, h] = wardrobe[k % wardrobe.length]; this.sheets.push(this.sheet(g, hex, how, w, h, x, 2.06 - .04 * Math.abs(x) / line.long)) }
    }
  }
  private sheet(parent: T.Group, hex: number, how: number, w: number, h: number, x: number, y: number): Sheet {
    const u = { blow: { value: 0 }, swing: { value: 0 }, lot: { value: this.sheets.length * 1.7 + .3 } }, g = new T.PlaneGeometry(1, 1, 18, 14), root = pivot(parent, 'Sheet', x, y, 0)
    // From the pegs down: v is 0 at the line.
    const uv = g.attributes.uv as T.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const mesh = new T.Mesh(g, cloth(hex, how, { ...u, wide: { value: new T.Vector2(w, h) } }))
    mesh.frustumCulled = false; mesh.receiveShadow = true
    root.add(mesh)
    return { root, mesh, u, angle: new Spring(0, 9, 1.5), x }
  }
  update(dt: number, wind = 1) {
    this.t += dt
    for (const s of this.sheets) {
      s.u.blow.value = this.t * 1.3
      s.angle.v += dt * (.7 + .9 * Math.sin(this.t * .9 + s.x) * wind)
      s.u.swing.value = Math.max(-1.9, Math.min(1.9, s.angle.to(.10 * wind, dt)))
    }
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.root.removeFromParent() }
}
