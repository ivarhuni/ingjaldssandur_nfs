import * as T from 'three'
import type { Coat } from './coat'
import { scatter } from './coat-chart'
import type { SoftSheet } from './coat-soft'
import { coatTile } from './coat-tile'
import { gpuJob } from './gpu-jobs'

// Foam one can grab: round lumps that swell where a coat has foam on it, tremble, slide
// down and burst. Suds sit on what lives and moves (coat-soft.ts), Froth on walls (coat.ts).

const soap = (name: string) => new T.MeshStandardMaterial({ name, color: 0xf6fafd, roughness: .30, emissive: 0x5d6b80, emissiveIntensity: .28 })
/** A skin of soap: thin colours at the edge, small bubbles in it. */
const soapy = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = 'varying vec3 sudV;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    float edge3 = 1. - abs(dot(normalize(normal),normalize(vViewPosition)));
    diffuseColor.rgb *= 1. + .16*edge3*cos(vec3(0.,2.1,4.2) + edge3*9. + sudV.y*2.);`)
}
/** A ball without the half that nobody sees: up is where it stands out. */
function dome() {
  const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, keep: number[] = []
  for (let i = 0; i < p.count; i += 3) if (p.getY(i) + p.getY(i + 1) + p.getY(i + 2) > -1.1) for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k))
  const out = new T.BufferGeometry(), a = new T.Float32BufferAttribute(keep, 3)
  out.setAttribute('position', a); out.setAttribute('normal', a)
  g.dispose()
  return out
}

/** Foam on a coat that was unwrapped: so many lumps to the square metre of the parts named. Hangs below the coat's own root. */
export class Froth {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshStandardMaterial>
  private readonly free: () => void
  constructor(private readonly coat: Coat, parts: readonly number[], many = 100, size = 1) {
    const square: number[] = [], { at, up } = scatter(coat.charts, many, 11, square, p => parts.includes(p)), n = at.length / 3, g = new T.InstancedBufferGeometry(), ball = dome()
    g.setAttribute('position', ball.attributes.position); g.setAttribute('normal', ball.attributes.normal)
    const a = new Float32Array(4 * n), b = new Float32Array(3 * n)
    let seed = 5
    for (let i = 0; i < n; i++) { seed = Math.imul(seed, 1664525) + 1013904223 | 0; a.set([at[3 * i], at[3 * i + 1], at[3 * i + 2], (seed >>> 0) / 4294967296], 4 * i); b.set([up[3 * i], up[3 * i + 1], up[3 * i + 2]], 3 * i) }
    g.setAttribute('sudAt', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('sudUp', new T.InstancedBufferAttribute(b, 3)); g.setAttribute('sudSquare', new T.InstancedBufferAttribute(new Float32Array(square), 4))
    g.instanceCount = n
    const material = soap('Froth'), { coatFilm, coatNow } = coat.uniforms
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { coatFilm, coatNow })
      shader.vertexShader = `attribute vec4 sudAt, sudSquare; attribute vec3 sudUp; varying vec3 sudV; uniform sampler2D coatFilm; uniform float coatNow;
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        float lot3 = sudAt.w, run3 = coatNow*(.05 + .07*lot3) + lot3*37., phase3 = fract(run3), steep3 = sqrt(max(0.,1. - sudUp.y*sudUp.y)), slip3 = phase3*.42*steep3;
        float foam3 = textureLod(coatFilm,sudSquare.xy + sudSquare.zw*slip3,0.).g;
        float grow3 = smoothstep(.06 + .42*lot3,.36 + .46*lot3,foam3)*smoothstep(0.,.10,phase3)*(1. - smoothstep(.86,1.,phase3));
        float size3 = grow3*(.026 + .052*lot3*lot3)*${size.toFixed(3)};
        vec3 ay3 = sudUp, ax3 = normalize(abs(ay3.y) < .95 ? cross(vec3(0.,1.,0.),ay3) : vec3(1.,0.,0.)), az3 = cross(ax3,ay3);
        vec3 heart3 = sudAt.xyz + vec3(ay3.x*ay3.y,ay3.y*ay3.y - 1.,ay3.z*ay3.y)/max(steep3,.05)*slip3 + ay3*size3*(.25 + .10*sin(coatNow*5. + lot3*40.));
        vec3 squash3 = position*vec3(1.,.82,1.)*(1. + .14*sin(position.yzx*3.1 + lot3*20.));
        vec3 objectNormal = ax3*normal.x + ay3*normal.y + az3*normal.z;
        sudV = position;`)
        .replace('#include <begin_vertex>', `vec3 transformed = heart3 + (ax3*squash3.x + ay3*squash3.y + az3*squash3.z)*size3;
        if (grow3 <= .001) transformed = vec3(0.,-1e4,0.);`)
      soapy(shader)
    }
    material.customProgramCacheKey = () => 'froth' + size.toFixed(3)
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Froth'
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.free = gpuJob(r => coatTile.bake(r))
  }
  /** Only where there is foam at all does it cost anything. */
  update() { this.mesh.visible = this.coat.foams > 0 }
  dispose() { this.free(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Heaps of foam that stand out from whatever has foam on it: round, trembling, sliding down with it. */
export class Suds {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshStandardMaterial>
  private readonly free: () => void
  /** skin: for animals, where the bones of each point are (herd.ts keeps the table). */
  constructor(sheet: SoftSheet, many: number, size = 1, skin?: { herd: T.Texture, carry: (x: number, y: number, z: number) => { joint: ArrayLike<number>, weight: ArrayLike<number> } }) {
    const { grid, rows } = sheet, real: number[] = []
    for (let i = 0; i < grid.cube.length; i++) if (grid.real[i]) real.push(i)
    const n = Math.min(many, real.length), g = new T.InstancedBufferGeometry(), ball = new T.IcosahedronGeometry(1, 1)
    let seed = 7
    const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 | 0, (seed >>> 0) / 4294967296)
    for (let i = real.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [real[i], real[j]] = [real[j], real[i]] }
    g.setAttribute('position', ball.attributes.position); g.setAttribute('normal', ball.attributes.normal); g.setIndex(ball.index)
    const at = new Float32Array(4 * n * rows), up = new Float32Array(4 * n * rows), joint = new Float32Array(4 * n * rows), weight = new Float32Array(4 * n * rows)
    for (let i = 0; i < n; i++) {
      const k = real[i], x = grid.at[3 * k] + (random() - .5) * grid.cell, y = grid.at[3 * k + 1] + (random() - .5) * grid.cell, z = grid.at[3 * k + 2] + (random() - .5) * grid.cell, lot = random(), c = skin?.carry(x, y, z)
      for (let r = 0; r < rows; r++) {
        const o = 4 * (i * rows + r)
        at.set([x, y, z, lot], o); up.set([grid.up[3 * k], grid.up[3 * k + 1], grid.up[3 * k + 2], r], o)
        if (c) { joint.set([c.joint[0], c.joint[1], c.joint[2], 0], o); weight.set([c.weight[0], c.weight[1], c.weight[2], 0], o) }
      }
    }
    g.setAttribute('sudAt', new T.InstancedBufferAttribute(at, 4)); g.setAttribute('sudUp', new T.InstancedBufferAttribute(up, 4))
    if (skin) { g.setAttribute('sudJoint', new T.InstancedBufferAttribute(joint, 4)); g.setAttribute('sudWeight', new T.InstancedBufferAttribute(weight, 4)) }
    g.instanceCount = n * rows
    const material = soap('Suds')
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, sheet.uniforms, skin ? { herd: { value: skin.herd } } : {})
      shader.vertexShader = `attribute vec4 sudAt, sudUp; varying vec3 sudV;
        uniform highp sampler3D softMap; uniform vec3 softLow, softWide; uniform vec2 softRows; uniform float softNow;
        ${skin ? 'attribute vec4 sudJoint, sudWeight; uniform highp sampler2D herd;' : ''}
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        vec3 q3 = (sudAt.xyz - softLow)/softWide;
        q3.z = (sudUp.w + clamp(q3.z,.5/softRows.y,1. - .5/softRows.y))/softRows.x;
        float foam3 = textureLod(softMap,q3,0.).b, lot3 = sudAt.w, grow3 = smoothstep(.10 + .42*lot3,.42 + .46*lot3,foam3);
        float size3 = grow3*(.014 + .040*lot3*lot3)*${size.toFixed(3)};
        vec3 heart3 = sudAt.xyz + sudUp.xyz*size3*.5 + vec3(sin(softNow*5. + lot3*40.),.4*cos(softNow*6.1 + lot3*31.),cos(softNow*4.3 + lot3*57.))*size3*.10;
        ${skin ? `{
          int row3 = int(sudUp.w + .5);
          vec4 a3 = vec4(0.), b3 = vec4(0.), c3 = vec4(0.);
          for (int k = 0; k < 3; k++) { float w = k == 0 ? sudWeight.x : k == 1 ? sudWeight.y : sudWeight.z; int j = 3*int((k == 0 ? sudJoint.x : k == 1 ? sudJoint.y : sudJoint.z) + .5);
            if (w > 0.) { a3 += texelFetch(herd,ivec2(j,row3),0)*w; b3 += texelFetch(herd,ivec2(j + 1,row3),0)*w; c3 += texelFetch(herd,ivec2(j + 2,row3),0)*w; } }
          vec4 h = vec4(heart3,1.);
          size3 *= length(vec3(a3.x,b3.x,c3.x));
          heart3 = vec3(dot(a3,h),dot(b3,h),dot(c3,h));
        }` : ''}
        vec3 objectNormal = normal;
        sudV = position;`)
        .replace('#include <begin_vertex>', `vec3 transformed = heart3 + position*size3*vec3(1.,.88,1.)*(1. + .16*sin(position.yzx*3.1 + lot3*20.));
        if (grow3 <= 0.) transformed = vec3(0.,-1e4,0.);`)
      soapy(shader)
    }
    material.customProgramCacheKey = () => 'suds' + size.toFixed(3) + (skin ? 'skin' : '')
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Suds'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = true
    this.free = gpuJob(r => coatTile.bake(r))
  }
  dispose() { this.free(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
