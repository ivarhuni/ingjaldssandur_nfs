import * as T from 'three'
import { armTable, dirtyMetal, exposure } from './forged-wheel'
import { shutterSpeed } from './road-rims'

// The casting and the discs of the motorbike at speed. They stand in the open,
// so they smear the way the wheels of the cars do (src/forged-wheel.ts): thin
// rings lie on the arms, and know for every radius how much of the way round
// is metal and so how much of the light it kept while the shutter was open.

const tau = 2 * Math.PI, bins = 64, rows = 24

/** One arm of a wheel, drawn on its side: from a radius and an angle to another, how broad it is and how it tapers. */
export type Arm = readonly [r: number, a: number, R: number, A: number, broad: number, taper?: number]
/** Arms that repeat round a wheel, as far as they reach, and the planes they are seen on: metres to the right, outer radius. */
export interface Fan { count: number, arms: readonly Arm[], from: number, to: number, deep: number, planes: readonly (readonly [x: number, radius: number])[], metal: T.MeshStandardMaterial }

/** 1 where an arm covers a place on the wheel. */
export function armCovers(arms: readonly Arm[], count: number, r: number, angle: number) {
  const pitch = tau / count
  for (const [r0, a0, r1, a1, broad, taper = 1] of arms) for (let k = 0; k < count; k++) {
    const a = angle - k * pitch, x = r * Math.cos(a), y = r * Math.sin(a)
    const x0 = r0 * Math.cos(a0), y0 = r0 * Math.sin(a0), dx = r1 * Math.cos(a1) - x0, dy = r1 * Math.sin(a1) - y0, long = Math.hypot(dx, dy)
    const t = ((x - x0) * dx + (y - y0) * dy) / (long * long)
    if (t >= 0 && t <= 1 && Math.abs((x - x0) * dy - (y - y0) * dx) / long < broad / 2 * (1 + (taper - 1) * t)) return 1
  }
  return 0
}

const vertex = /* glsl */`
  attribute vec4 fan;
  varying vec4 fanAt;
  varying vec3 axle, radial;
`
const place = /* glsl */`
  #include <beginnormal_vertex>
  fanAt = fan;
  axle = normalMatrix * vec3(1.,0.,0.);
  radial = normalMatrix * vec3(0.,position.yz);
`

function smear(fans: readonly Fan[], turn: Turn) {
  const table = armTable(rows * fans.length, bins, j => {
    const fan = fans[Math.floor(j / rows)], r = fan.from + (fan.to - fan.from) * (j % rows) / (rows - 1)
    return Float32Array.from({ length: bins }, (_, i) => armCovers(fan.arms, fan.count, r, (i + .5) / bins * tau / fan.count))
  }, j => tau / fans[Math.floor(j / rows)].count)
  table.name = 'Swept motorbike'
  const position: number[] = [], normal: number[] = [], uv: number[] = [], fan: number[] = [], index: number[] = [], around = 48
  for (const [which, { count, planes, from, to, deep }] of fans.entries()) for (const [x, radius] of planes) {
    const side = Math.sign(x), first = position.length / 3
    for (let j = 0; j < 2; j++) for (let i = 0; i <= around; i++) {
      const a = i * tau / around, r = j ? radius : from, inner = .5 + j * (rows - 1)
      position.push(x, r * Math.cos(a), r * Math.sin(a))
      normal.push(side, 0, 0)
      uv.push(0, (which * rows + inner) / (rows * fans.length))
      // How many arms, which turn it follows, how deep they are, and how to find the row for a place on the ring.
      fan.push(count, which, deep, 0)
    }
    for (let i = 0; i < around; i++) {
      const p = first + i, q = p + around + 1
      if (side > 0) index.push(p, p + 1, q, q, p + 1, q + 1)
      else index.push(p, q, p + 1, q, q + 1, p + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('fan', new T.Float32BufferAttribute(fan, 4))
  geometry.setIndex(index)
  const { metal } = fans[0]
  const material = new T.MeshStandardMaterial({ name: 'Wheel and hub', roughness: metal.roughness + .12, metalness: metal.metalness, transparent: true, depthWrite: false })
  material.customProgramCacheKey = () => 'bike-smear'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { armTable: { value: table }, armSpin: turn.spin, armPhase: turn.phase, armBlur: turn.blur, armTints: { value: fans.map(f => f.metal.color) } })
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <beginnormal_vertex>', place).replace('#include <uv_vertex>', '#include <uv_vertex>\n  fanRow = uv.y;')
      .replace('#include <common>', '#include <common>\nvarying vec2 fanPoint;\nvarying float fanRow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  fanPoint = position.yz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`
      #include <common>
      uniform sampler2D armTable;
      uniform float armSpin;
      uniform vec2 armPhase, armBlur;
      uniform vec3 armTints[2];
      varying vec4 fanAt;
      varying vec3 axle, radial;
      varying vec2 fanPoint;
      varying float fanRow;
    `).replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      {
        bool disc = fanAt.y > .5;
        float ring = length(fanPoint), pitch = 6.2831853 / fanAt.x, angle = atan(fanPoint.y,fanPoint.x) + (disc ? armPhase.y : armPhase.x);
        float arc = max(armSpin * ${exposure.toFixed(5)},1.5 * length(fwidth(fanPoint)) / ring);
        vec2 a = texture2D(armTable,vec2((angle + .5 * arc) / pitch,fanRow)).rg;
        vec2 b = texture2D(armTable,vec2((angle - .5 * arc) / pitch,fanRow)).rg;
        float share = clamp(a.g + (a.r - b.r) / arc,0.,1.);
        // Arms are deep: from ahead or behind their flanks close more of the gap.
        vec3 sight = normalize(vViewPosition), along = normalize(cross(axle,radial));
        float lean = abs(dot(sight,along)) / max(abs(dot(sight,normalize(axle))),.1);
        float wall = min((1. - share) * .9,fanAt.z * lean / (pitch * ring));
        diffuseColor.rgb = (disc ? armTints[1] : armTints[0]) * mix(.45,1.,share / max(share + wall,.001));
        diffuseColor.a = pow(share + wall,.66) * min(2. * (disc ? armBlur.y : armBlur.x),1.);
      }
    `)
  }
  dirtyMetal(material, 'length(fanPoint) * 3.1')
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Swept spokes'
  mesh.visible = false
  mesh.receiveShadow = true
  material.userData.castShadow = false
  // The distant copy of the bike keeps the arms themselves.
  mesh.userData.forged = true
  return mesh
}

interface Turn { spin: T.IUniform<number>, phase: T.IUniform<T.Vector2>, blur: T.IUniform<T.Vector2>, drift: T.Vector2 }
const wheels = new WeakMap<T.Object3D, (speed: number, dt: number) => void>()

/** Lays the rings on a wheel whose arms are meshes of their own, one for each fan. */
export function sweepBikeWheel(wheel: T.Group, radius: number, fans: readonly [Fan, Fan]) {
  const turn: Turn = { spin: { value: 0 }, phase: { value: new T.Vector2() }, blur: { value: new T.Vector2() }, drift: new T.Vector2() }
  const arms = fans.map(({ metal }) => wheel.children.find(part => part instanceof T.Mesh && part.material === metal)!)
  for (const [i, { metal }] of fans.entries()) {
    metal.customProgramCacheKey = () => 'bike-arms' + i
    metal.onBeforeCompile = shader => {
      shader.uniforms.armBlur = turn.blur
      // What replaces them lies over them before they go.
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 armBlur;').replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        {
          float gone = clamp(2. * armBlur.${'xy'[i]} - 1.,0.,1.);
          if (gone > 0. && fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))) < gone) discard;
        }
      `)
    }
    dirtyMetal(metal, '.6')
  }
  const layer = smear(fans, turn)
  wheel.add(layer)
  wheels.set(wheel, (speed, dt) => {
    const spin = turn.spin.value = Math.abs(speed) / radius
    for (const [i, { count }] of fans.entries()) {
      const pitch = tau / count, blur = T.MathUtils.smoothstep(spin * exposure, .045 * pitch, .10 * pitch), axis = i ? 'y' : 'x'
      turn.blur.value[axis] = blur
      arms[i].visible = blur < 1
      // Once too fast to follow, the lanes between the arms drift by at a calm pace, as on the cars.
      turn.drift[axis] = speed ? (turn.drift[axis] + Math.sign(speed) * Math.min(4 * tau, 7 + spin * .3) * dt) % tau : 0
      turn.phase.value[axis] = spin * count >= shutterSpeed ? wheel.rotation.x + turn.drift[axis] / count : 0
    }
    layer.visible = turn.blur.value.y > 0 || turn.blur.value.x > 0
  })
}

/** After the wheel has been turned. */
export function turnBikeWheel(wheel: T.Object3D, speed: number, dt: number) { wheels.get(wheel)?.(speed, dt) }
