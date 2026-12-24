import * as T from 'three'
import { Parts, pivot } from './story-machinery-parts'
import { Spring } from './hands-worker'

// Clean washing on a line, white and in colours, that swings in the wind, flies up when
// somebody runs through it, gets paw marks, and may land on whoever that was.

const cloth = (hex: number, stripes: number, uniforms: Record<string, T.IUniform>, bell: boolean) => {
  const m = new T.MeshStandardMaterial({ name: bell ? 'Sheet on somebody' : 'Washing', color: 0xffffff, roughness: .92, side: T.DoubleSide })
  const hue = { value: new T.Color(hex) }, how = { value: stripes }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { hue, how })
    shader.vertexShader = `uniform float blow, swing, lot; uniform vec2 wide; varying vec2 vCloth;
      vec3 hang(vec2 q) {
        ${bell ? `float a = q.x*6.2831853, v = q.y, out3 = pow(v,.62)*(1. + .10*v*sin(a*7. + lot) + .07*v*sin(a*4. - blow*6.));
        return vec3(sin(a)*out3*wide.x*.42,(1. - pow(v,1.7))*wide.y - .02,cos(a)*out3*wide.x*.78 - v*v*swing*.35);`
        : `float v = q.y, a = swing*(.35 + .65*v) + v*(.10*sin(blow*1.7 + q.x*3.1 + lot) + .05*sin(blow*3.9 - q.x*6. + v*4. + lot*3.));
        return vec3((q.x - .5)*wide.x*(1. - .05*v*sin(blow + lot)),-v*wide.y*cos(a),v*wide.y*sin(a) + .05*(1. - v*.4)*sin(q.x*19. + lot));`}
      }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `vCloth = uv;
      vec3 c0 = hang(uv), c1 = hang(uv + vec2(.01,0.)) - hang(uv - vec2(.01,0.)), c2 = hang(uv + vec2(0.,.01)) - hang(uv - vec2(0.,.01));
      vec3 objectNormal = normalize(cross(c2,c1) + vec3(1e-6));`).replace('#include <begin_vertex>', 'vec3 transformed = c0;')
    shader.fragmentShader = 'varying vec2 vCloth; uniform vec3 hue; uniform float how, paws, lot;\n' + shader.fragmentShader.replace('#include <color_fragment>', `{
      vec3 white = vec3(.93,.94,.95); float s = how < .5 ? 1. : how < 1.5 ? smoothstep(.46,.50,abs(fract(vCloth.x*6.) - .5)*2.) : how < 2.5 ? 1. - smoothstep(.20,.23,length(fract(vCloth*vec2(7.,6.)) - .5)) : 0.;
      diffuseColor.rgb = mix(white,hue,s);
      ${bell ? `vec2 e = (vCloth - vec2(0.,.33)); e.x = abs(e.x - floor(e.x + .5)); diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.03),1. - smoothstep(.030,.036,length((e - vec2(.052,0.))*vec2(1.,.62))));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.03),1. - smoothstep(.026,.032,length((e - vec2(0.,.15))*vec2(1.,.45))));` : ''}
      // Paws that ran over it.
      for (int i = 0; i < 5; i++) if (float(i) < paws) { vec2 q = (vCloth - vec2(.15 + .17*float(i),.42 + .20*fract(lot*7. + float(i)*.41)))*vec2(1.3,1.); q *= 14.; float d = length(q*vec2(1.,1.25)) - .42; for (int k = 0; k < 4; k++) d = min(d,length(q - vec2(-.55 + .37*float(k),.62 + .16*sin(1.05*float(k)))) - .20); diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.085,.05),1. - smoothstep(0.,.06,d)); }
    }`)
  }
  m.customProgramCacheKey = () => 'washing' + bell
  return m
}
interface Sheet { root: T.Group, mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, u: Record<'blow' | 'swing' | 'lot' | 'paws', { value: number }>, angle: Spring, line: number, x: number, off: boolean }

const wardrobe: readonly (readonly [number, number, number, number])[] = [[0xffffff, 0, 1.7, 1.5], [0x4aa3e0, 1, 1.5, 1.35], [0xffd23c, 0, 1.6, 1.45], [0xe2452f, 2, 1.5, 1.3], [0xffffff, 0, 1.7, 1.5], [0x3fae6a, 1, 1.4, 1.4], [0xff7fb4, 2, 1.6, 1.4], [0xffffff, 0, 1.7, 1.5], [0x8e5bd0, 1, 1.5, 1.4]]
export class Laundry {
  readonly root = new T.Group()
  readonly sheets: Sheet[] = []
  /** The one that lands on somebody: put it where he is, and turn it as he runs. */
  readonly ghost: Sheet
  private t = 0
  /** lines: the middle of each in the world, the way one walks through it, and how long it is. */
  constructor(ground: (x: number, z: number) => number, readonly lines: readonly { x: number, z: number, yaw: number, long: number }[]) {
    const { root } = this, p = new Parts(), posts = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 })
    root.name = 'Clean washing'
    let k = 0
    lines.forEach((line, i) => {
      const g = pivot(root, 'Line', line.x, ground(line.x, line.z), line.z)
      g.rotation.y = line.yaw
      for (const s of [-1, 1]) { const x = s * line.long / 2; p.bar(0xf2efe6, .045, [x, -.3, 0], [x, 2.22, 0], 12); p.bar(0xd8332a, .05, [x, 2.0, 0], [x, 2.12, 0], 12); p.bar(0xf2efe6, .03, [x, 2.14, -.35], [x, 2.14, .35], 10) }
      p.pipe(0xe8e4d8, .008, [[-line.long / 2, 2.14, 0], [0, 2.02, 0], [line.long / 2, 2.14, 0]], 16)
      p.finish(g, 'Posts and line', posts)
      const n = Math.max(1, Math.round((line.long - .6) / 1.85))
      for (let j = 0; j < n; j++, k++) { const x = (j - (n - 1) / 2) * 1.85, [hex, how, w, h] = wardrobe[k % wardrobe.length]; this.sheets.push(this.sheet(g, hex, how, w, h, i, x, 2.06 - .04 * Math.abs(x) / line.long)) }
    })
    this.ghost = this.sheet(root, 0xffffff, 0, .95, .74, -1, 0, 0, true)
    this.ghost.root.visible = false
  }
  private sheet(parent: T.Group, hex: number, how: number, w: number, h: number, line: number, x: number, y: number, bell = false): Sheet {
    const u = { blow: { value: 0 }, swing: { value: 0 }, lot: { value: this.sheets.length * 1.7 + .3 }, paws: { value: 0 } }, g = new T.PlaneGeometry(1, 1, bell ? 48 : 18, 14), root = pivot(parent, bell ? 'Sheet on somebody' : 'Sheet', x, y, 0)
    // From the pegs down: v is 0 at the line.
    const uv = g.attributes.uv as T.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const mesh = new T.Mesh(g, cloth(hex, how, { ...u, wide: { value: new T.Vector2(w, h) } }, bell))
    mesh.frustumCulled = false; mesh.receiveShadow = true
    root.add(mesh)
    return { root, mesh, u, angle: new Spring(0, 9, 1.5), line, x, off: false }
  }
  /** Somebody ran through a line there, so fast and that way along it: the nearest sheet flies. True when one was hit. */
  through(x: number, z: number, fast: number, paws = 2) {
    let hit = false
    for (const s of this.sheets) {
      if (s.off) continue
      const l = this.lines[s.line], c = Math.cos(l.yaw), q = Math.sin(l.yaw), dx = x - l.x, dz = z - l.z, along = c * dx - q * dz, over = q * dx + c * dz
      if (Math.abs(over) < .30 && Math.abs(along - s.x) < .95 && Math.abs(s.angle.v) < 3) { s.angle.v += fast; s.u.paws.value = Math.min(5, s.u.paws.value + paws); hit = true }
    }
    return hit
  }
  /** Takes a sheet off its line and gives the place it hung at. */
  take(line: number, out: T.Vector3) {
    const s = this.sheets.find(q => q.line === line && !q.off)
    if (!s) return false
    s.off = true; s.root.visible = false
    s.root.getWorldPosition(out)
    return true
  }
  clean() { for (const s of this.sheets) { s.off = false; s.root.visible = true; s.u.paws.value = 0 } }
  update(dt: number, wind = 1) {
    this.t += dt
    for (const s of [...this.sheets, this.ghost]) {
      s.u.blow.value = this.t * 1.3
      s.angle.v += dt * (.7 + .9 * Math.sin(this.t * .9 + s.x) * wind)
      s.u.swing.value = s === this.ghost ? s.u.swing.value : Math.max(-1.9, Math.min(1.9, s.angle.to(.10 * wind, dt)))
    }
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.root.removeFromParent() }
}
