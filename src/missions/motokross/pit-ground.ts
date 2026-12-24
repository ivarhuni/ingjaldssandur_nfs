import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { activeGraphics } from '../../graphics'
import { dressGround, hasMaterial } from '../../material-library'
import { heapAt, jumps, wrap, lapLength, nearest, origin, reachU, reachV, rutColumns, rutRows, shoulder, smooth, spotAt, type Pit } from './course'

// The pit as it is drawn: a sheet of earth along the lap that the wheels really
// dig into, and grey gravel round it. The ruts live in one small picture of the
// lane rolled out flat; the graphics card lowers the earth by it and lights it.

const across = 10.4
const laneCode = /* glsl */`
  vec2 q = vec2(vLane.y/10.4 + .5,vLane.x/LAP), px = vec2(1./COLS,1./ROWS);
  float inside = 1. - smoothstep(4.85,5.15,abs(vLane.y)), far = distance(cameraPosition,at);
  vec4 here = texture2D(ruts,q);
  float hl = texture2D(ruts,q - vec2(px.x,0.)).r, hr = texture2D(ruts,q + vec2(px.x,0.)).r, hb = texture2D(ruts,q - vec2(0.,px.y)).r, hf = texture2D(ruts,q + vec2(0.,px.y)).r;
  float dig = here.r*inside, track = smoothstep(.012,.07,-dig), ridge = smoothstep(.008,.05,dig);
  vec2 dug = vec2((hr - hl)/(2.*10.4*px.x),(hf - hb)/(2.*LAP*px.y))*inside;
  float n = noiseAt(at.xz*.11)*.6 + noiseAt(at.xz*.47)*.4, w = abs(vLane.y);
  // Packed loam where they ride, loose stuff thrown to the sides.
  Ground loam = ground(GROUND_MUD,at.xz,dx.xz,dy.xz), hard = ground(GROUND_GRAVEL_HARD,at.xz,dx.xz,dy.xz);
  float bits = clamp(dot(loam.colour,vec3(5.3)),.35,1.9), fine = clamp(dot(hard.colour,vec3(.92)),.45,1.5);
  loam.slope *= .55; loam.rough = .93;
  float moist = clamp(.30 + .55*track - .35*ridge + .35*(n - .5) + .4*vSteep,0.,1.);
  vec3 dry = vec3(.315,.205,.118), damp = vec3(.105,.064,.036);
  loam.colour = mix(dry,damp,moist)*mix(1.,bits,.75);
  hard.colour = mix(vec3(.36,.255,.165),vec3(.150,.096,.058),moist*.8)*mix(1.,fine,.85);
  g = groundMix(loam,hard,clamp(.52 + .7*(n - .5) - .55*track - .4*ridge,0.,1.),.012);
  if (w > 3.6) {
    Ground loose = ground(GROUND_GRAVEL_LOOSE,at.xz,dx.xz,dy.xz);
    loose.colour *= mix(vec3(.80,.60,.42),vec3(1.05,1.02,1.0),smoothstep(5.2,7.6,w + n));
    g = groundMix(g,loose,smoothstep(3.8,6.6,w + 1.6*(n - .5)),.01);
  }
  // Knobs: every wheel prints its tread into the bottom of its rut.
  float near = 1. - smoothstep(5.,17.,far), print = sin(vLane.x*58.)*track*near;
  dug.y += print*.34;
  g.colour *= 1. - .16*track*near*smoothstep(.2,1.,sin(vLane.x*58. + 1.2));
  g.open *= 1. - .35*track;
  float level = soak*clamp(-dig*.95 + .018*soak + .02*(n - .5),0.,.11);
  g = groundWet(g,soak*(.75 + .25*n),level);
  g.rough = mix(g.rough,.36,soak*.55*(1. - ridge));
  // Paint across the lip, worn by the wheels: this is where one lets go.
  float bar = smoothstep(.12,.2,vLip)*(1. - smoothstep(1.35,1.45,vLip))*(1. - smoothstep(4.5,4.6,w)), stripe = step(.5,fract(vLane.y*.55 + vLip*.55));
  bar *= smoothstep(.18,.42,noiseAt(at.xz*7.)*.6 + .4 - .45*track);
  g.colour = mix(g.colour,mix(vec3(.80,.80,.78),vec3(.95,.24,.03),stripe),bar*.92);
  g.rough = mix(g.rough,.6,bar);
  shine = bar*chalk.x*(.55 + .45*sin(chalk.y*14.))*mix(vec3(1.,.9,.7),vec3(1.,.35,.06),stripe);
  float full = smoothstep(.0,.03,level)*step(.01,soak);
  dug *= 1. - .8*full;
  vec3 f = vec3(vAlong.x,0.,vAlong.y), r = vec3(-vAlong.y,0.,vAlong.x);
  up = groundNormal(up,vec3(1.,0.,0.),vec3(0.,0.,1.),g.slope);
  up = groundNormal(up,r,f,dug);`

const fieldCode = /* glsl */`
  float n = noiseAt(at.xz*.06)*.55 + noiseAt(at.xz*.21)*.3 + noiseAt(at.xz*.9)*.15;
  Ground hard = ground(GROUND_GRAVEL_HARD,at.xz,dx.xz,dy.xz), loose = ground(GROUND_GRAVEL_LOOSE,at.xz,dx.xz,dy.xz);
  hard.colour *= vec3(.80,.83,.92); loose.colour *= vec3(1.05,1.06,1.12);
  g = groundMix(hard,loose,smoothstep(.36,.66,n + .5*vKind.w),.01);
  // Tracks of the machines that dug it, criss-cross.
  float belt = max(1. - smoothstep(.0,.12,abs(abs(fract((at.x*.83 + at.z*.55 + 6.*sin(at.z*.03))/17.) - .5) - .055)*8.),1. - smoothstep(.0,.12,abs(abs(fract((at.z*.9 - at.x*.44 + 9.*sin(at.x*.05))/23.) - .5) - .042)*10.))*smoothstep(.45,.6,noiseAt(at.xz*.045 + 9.));
  g.colour *= 1. - .22*belt; 
  // Brown where the bikes have thrown it, green at the rim.
  float brown = (1. - smoothstep(.0,6.5,vKind.y + 5.*(n - .5)))*.85;
  g.colour = mix(g.colour,vec3(.20,.13,.075)*clamp(dot(g.colour,vec3(1.35)),.4,1.6),brown);
  if (vKind.x < .75) {
    Ground turf = ground(GROUND_TURF,at.xz,dx.xz,dy.xz);
    turf.height += .02; turf.colour *= vec3(.50,.47,.40);
    g = groundMix(turf,g,smoothstep(.12,.62,vKind.x + .5*(n - .5)),.02);
  }
  if (vKind.z < 11.) {
    Ground rolled = ground(GROUND_SHINGLE,at.xz,dx.xz,dy.xz);
    g = groundMix(rolled,g,smoothstep(6.5,10.,vKind.z + 4.*(n - .5)),.03);
    g = groundWet(g,1. - smoothstep(4.2,5.6,vKind.z),0.);
  }
  g = groundWet(g,soak*.9,soak*clamp((.5 - n)*.09,0.,.03));
  up = groundNormal(up,vec3(1.,0.,0.),vec3(0.,0.,1.),g.slope);`

const noise = /* glsl */`
  float hashAt(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float noiseAt(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(hashAt(i),hashAt(i + vec2(1.,0.)),f.x),mix(hashAt(i + vec2(0.,1.)),hashAt(i + vec2(1.,1.)),f.x),f.y); }
`

export class PitGround {
  readonly root = new T.Group()
  /** 0 bone dry, 1 an hour of rain. */
  readonly soak = { value: 0 }
  /** The bar of colour at every lip where one lets go: how bright it shines, and the clock of its pulse. */
  readonly chalk = { value: new T.Vector2(.0, 0) }
  private readonly picture: T.DataTexture
  private readonly halves: Uint16Array

  constructor(private readonly pit: Pit) {
    this.root.name = 'Motocross · pit'
    const fine = activeGraphics().shader === 'high'
    this.halves = new Uint16Array(4 * rutRows * rutColumns)
    this.picture = new T.DataTexture(this.halves, rutColumns, rutRows, T.RGBAFormat, T.HalfFloatType, undefined, T.ClampToEdgeWrapping, T.RepeatWrapping, T.LinearFilter, T.LinearFilter)
    this.picture.name = 'Motocross · ruts'
    for (let row = 0; row < rutRows; row++) this.row(row)
    pit.seen()
    this.picture.needsUpdate = true
    this.lane(fine)
    this.field(fine)
  }
  private row(row: number) {
    for (let i = 0, k = row * rutColumns; i < rutColumns; i++, k++) this.halves[4 * k] = T.DataUtils.toHalfFloat(this.pit.ruts[k])
  }
  /** Shows what the wheels have dug since the last look. */
  update() {
    const { stale } = this.pit
    if (!stale.length) return
    if (stale.length < 400) for (const row of stale) { this.row(row); this.picture.addUpdateRange(4 * row * rutColumns, 4 * rutColumns) }
    else for (const row of stale) this.row(row)
    this.pit.seen()
    this.picture.needsUpdate = true
  }

  private lane(fine: boolean) {
    const { pit } = this, material = new T.MeshStandardMaterial({ name: 'Motocross lane', color: 0xffffff, roughness: 1, metalness: 0 })
    if (!hasMaterial('mud')) material.color.set(0x6b4a30)
    const defines = `const float LAP = ${lapLength.toFixed(4)}, COLS = ${rutColumns}., ROWS = ${rutRows}.;\nuniform sampler2D ruts;\n`, glow = 'vec3 shine = vec3(0.);\n'
    const uniforms = { ruts: { value: this.picture }, soak: this.soak, chalk: this.chalk }
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        ${defines} attribute vec2 lane; attribute vec2 along; attribute vec2 steep; varying vec2 vLane; varying vec2 vAlong; varying float vSteep; varying float vLip;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLane = lane; vAlong = along; vSteep = steep.x; vLip = steep.y;
        if (abs(lane.y) < 5.15) transformed.y += texture2D(ruts,vec2(lane.y/10.4 + .5,lane.x/LAP)).r;`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => `#include <common>
        ${defines} uniform float soak; uniform vec2 chalk; varying vec2 vLane; varying vec2 vAlong; varying float vSteep; varying float vLip;${glow}${noise}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shine;')
    }
    material.customProgramCacheKey = () => 'motocross lane 2'
    dressGround(material, 'mud', { code: laneCode })
    const lats: number[] = []
    for (let l = -shoulder; l < -5.2; l += .55) lats.push(l)
    const gap = fine ? .2 : .4
    for (let l = -5.2; l < 5.21; l += gap) lats.push(l)
    for (let l = 5.2 + .55; l <= shoulder + .01; l += .55) lats.push(Math.min(shoulder, l))
    const lips = jumps.map(j => j.lip), chunks = 16, step = fine ? .35 : .6, spot = { x: 0, z: 0, fx: 0, fz: 0 }, n = lats.length
    for (let c = 0; c < chunks; c++) {
      const a = lapLength * c / chunks, b = lapLength * (c + 1) / chunks, rows = Math.ceil((b - a) / step)
      const position = new Float32Array(3 * n * (rows + 1)), lane = new Float32Array(2 * n * (rows + 1)), along = new Float32Array(2 * n * (rows + 1)), normal = new Float32Array(3 * n * (rows + 1)), steep = new Float32Array(2 * n * (rows + 1)), index: number[] = []
      for (let j = 0; j <= rows; j++) {
        const s = a + (b - a) * j / rows, e = .18
        for (let i = 0; i < n; i++) {
          const k = j * n + i, lat = lats[i], y = pit.shape(s, lat)
          spotAt(s, lat, spot)
          position.set([spot.x, y, spot.z], 3 * k)
          lane.set([s, lat], 2 * k)
          along.set([spot.fx, spot.fz], 2 * k)
          const ds = (pit.shape(s + e, lat) - pit.shape(s - e, lat)) / (2 * e), dl = (pit.shape(s, lat + e) - pit.shape(s, lat - e)) / (2 * e), l = Math.hypot(ds, dl, 1)
          normal.set([(-ds * spot.fx + dl * spot.fz) / l, 1 / l, (-ds * spot.fz - dl * spot.fx) / l], 3 * k)
          steep[2 * k] = Math.min(1, Math.max(0, ds) * 1.4)
          steep[2 * k + 1] = lips.reduce((near, lip) => { const d = wrap(lip - s); return Math.min(near, d) }, 40)
          if (j < rows && i < n - 1) index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(position, 3))
      g.setAttribute('normal', new T.BufferAttribute(normal, 3))
      g.setAttribute('lane', new T.BufferAttribute(lane, 2))
      g.setAttribute('along', new T.BufferAttribute(along, 2))
      g.setAttribute('steep', new T.BufferAttribute(steep, 2))
      g.setIndex(index)
      g.computeBoundingSphere()
      const mesh = new T.Mesh(g, material)
      mesh.name = 'Motocross lane ' + c
      mesh.receiveShadow = mesh.castShadow = true
      this.root.add(mesh)
    }
    this.root.children[0].addEventListener('removed', () => {})
    material.addEventListener('dispose', () => this.picture.dispose())
  }

  private field(fine: boolean) {
    const { pit } = this, material = new T.MeshStandardMaterial({ name: 'Motocross gravel', roughness: 1, metalness: 0 }), uniforms = { soak: this.soak }
    if (!hasMaterial('mud')) material.color.set(0xa79a84)
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 kind; varying vec4 vKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => '#include <common>\nuniform float soak; varying vec4 vKind;' + noise)
    }
    material.customProgramCacheKey = () => 'motocross gravel 1'
    dressGround(material, 'gravel-loose', { code: fieldCode })
    const step = fine ? 1 : 2, wide = reachU[1] - reachU[0], deep = reachV[1] - reachV[0], parts = 4
    for (let p = 0; p < parts; p++) for (let q = 0; q < 2; q++) {
      const cols = Math.round(wide / parts / step), rows = Math.round(deep / 2 / step), n = cols + 1, position = new Float32Array(3 * n * (rows + 1)), kind = new Float32Array(4 * n * (rows + 1)), index: number[] = [], under = new Uint8Array(n * (rows + 1))
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const k = j * n + i, u = reachU[0] + wide * p / parts + i * step, v = reachV[0] + deep * q / 2 + j * step, x = origin.x + v, z = origin.z - u, near = nearest(x, z)
        position.set([x, pit.outfield(x, z), z], 3 * k)
        kind.set([smooth(1, 12, pit.hem(x, z)), Math.max(0, Math.min(20, near.away - shoulder)), Math.min(20, pit.brook(x, z)), pit.heap(x, z)], 4 * k)
        under[k] = near.away < shoulder - 2.6 ? 1 : 0
        if (i < cols && j < rows) index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(position, 3))
      g.setAttribute('kind', new T.BufferAttribute(kind, 4))
      // What lies wholly under the lane is not there at all.
      g.setIndex(index.filter((_, i) => { const t = i - i % 3; return !(under[index[t]] && under[index[t + 1]] && under[index[t + 2]]) }))
      fastNormals(g)
      g.computeBoundingSphere()
      const mesh = new T.Mesh(g, material)
      mesh.name = 'Motocross gravel ' + p + q
      mesh.receiveShadow = mesh.castShadow = true
      this.root.add(mesh)
    }
    void heapAt; void across
  }
}
