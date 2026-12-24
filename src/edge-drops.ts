import * as T from 'three'

// What the wind tears off a car: water from the trailing edge of its wing or
// roof, and the snow it stood in. Every bit of it finds its place from the clock
// and the metres of the race, so there is nothing to step and nothing to rewind.

const life = .34

/** Where the top of a body ends towards the tail: height and place for nine points across. */
export function trailingEdge(meshes: readonly { geometry: T.BufferGeometry, frame: T.Matrix4 }[], half: number, top: number) {
  const bins = 9, edge = Array.from({ length: bins }, () => ({ y: 0, z: -Infinity })), p = new T.Vector3()
  for (const { geometry, frame } of meshes) {
    const at = geometry.attributes.position
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).applyMatrix4(frame)
      const k = Math.round((p.x / half + 1) * (bins - 1) / 2)
      if (p.y < .80 * top || p.z < 0 || k < 0 || k >= bins) continue
      if (p.z > edge[k].z) { edge[k].y = p.y; edge[k].z = p.z }
    }
  }
  const found = edge.filter(e => e.z > 0)
  if (!found.length) return
  return edge.map((e, k) => {
    const own = e.z > 0 ? e : found[0]
    return new T.Vector3((2 * k / (bins - 1) - 1) * half, own.y, own.z)
  })
}

const place = (snow: boolean) => /* glsl */`
  #include <begin_vertex>
  {
    float turn = edgeRun.x / ${(snow ? 2.2 * life : life).toFixed(3)} + seed.x, age = fract(turn), round_ = floor(turn);
    vec3 k = fract(sin(vec3(seed.y,seed.z,seed.x) * 71.7 + round_ * vec3(.754,.569,.317)) * 437.585);
    float lane = k.x * 8., low = floor(lane);
    vec3 from = mix(edgeAt[int(low)],edgeAt[int(min(low + 1.,8.))],lane - low);
    float wind = clamp(edgeRun.y / 45.,0.,1.4), there = step(k.y,edgeRun.z * (.25 + .75 * min(wind,1.)));
    ${snow ? 'from.z *= 1. - 1.35 * k.z; from.y += .012;' : ''}
    // It hangs on for a moment, then the air has it.
    vec3 go = vec3((k.z - .5) * .5,(k.x - .3) * ${snow ? '1.5' : '.5'},0.);
    float t = age * ${(snow ? 2.2 * life : life).toFixed(3)}, t0 = max(t - .010,0.);
    vec3 pull = vec3(0.,${snow ? '-.6' : '-4.9'},6. + 26. * wind);
    vec3 head = from + go * t + pull * t * t, tail = from + go * t0 + pull * t0 * t0;
    vec4 a = modelViewMatrix * vec4(head,1.), b = modelViewMatrix * vec4(tail,1.);
    vec2 along = a.xy - b.xy;
    along = length(along) > .0005 ? normalize(along) : vec2(0.,1.);
    float size = ${snow ? '.010 + .026 * k.y' : '.0032 + .0034 * k.y'};
    edgePoint = position.xy;
    edgeSeen = there * smoothstep(0.,.08,age) * (1. - age);
    vec4 eye = mix(b,a,position.y * .5 + .5);
    eye.xy += (vec2(-along.y,along.x) * position.x + along * position.y) * size;
    edgeEye = there > 0. ? eye : vec4(0.,0.,1.,1.);
  }
`

/** One draw of a hundred quads. run holds seconds, metres a second and how much there is to lose. */
export function edgeDrops(edge: readonly T.Vector3[], snow: boolean, tint: T.Color) {
  const count = snow ? 150 : 96, g = new T.InstancedBufferGeometry(), seeds = new Float32Array(3 * count)
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (let i = 0; i < seeds.length; i++) { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; seeds[i] = s - Math.floor(s) }
  g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 3))
  g.instanceCount = count
  const run = { value: new T.Vector3() }
  const material = new T.MeshBasicMaterial({ name: snow ? 'Snow in the wind' : 'Water in the wind', color: tint, transparent: true, depthWrite: false, side: T.DoubleSide, opacity: snow ? .85 : .62 })
  material.customProgramCacheKey = () => 'edge-' + (snow ? 'snow' : 'drops')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { edgeRun: run, edgeAt: { value: edge } })
    shader.vertexShader = 'attribute vec3 seed; uniform vec3 edgeRun; uniform vec3 edgeAt[9]; varying vec2 edgePoint; varying float edgeSeen; vec4 edgeEye;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', place(snow)).replace('#include <project_vertex>', 'vec4 mvPosition = edgeEye; gl_Position = projectionMatrix * mvPosition;')
    shader.fragmentShader = 'varying vec2 edgePoint; varying float edgeSeen;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      diffuseColor.a *= edgeSeen * (1. - smoothstep(.25,1.,length(edgePoint * vec2(1.,.86))));
    `)
  }
  const mesh = new T.Mesh(g, material)
  mesh.name = material.name
  mesh.frustumCulled = mesh.castShadow = mesh.receiveShadow = false
  mesh.visible = false
  return { mesh, run: run.value }
}
