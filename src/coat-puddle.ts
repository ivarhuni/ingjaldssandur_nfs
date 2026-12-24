import * as T from 'three'
import { coatTile } from './coat-tile'
import { fastNormals } from './fast-normals'

// A brown puddle on a meadow, with the sky in it. Whoever runs through it leaves rings.

export class Puddle {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly rings = Array.from({ length: 6 }, () => new T.Vector4(0, 0, -9, 0))
  private readonly clock = { value: 0 }
  private next = 0
  constructor(ground: (x: number, z: number) => number, readonly x: number, readonly z: number, readonly r: number) {
    const n = 21, at = new Float32Array(3 * n * n), index: number[] = []
    // Water lies level: as high as the ground in the middle, and the ground takes its edge.
    const level = Math.max(ground(x, z), (ground(x + r * .5, z) + ground(x - r * .5, z) + ground(x, z + r * .5) + ground(x, z - r * .5)) / 4) + .03
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) * 2 - 1) * r * 1.3, v = (j / (n - 1) * 2 - 1) * r * 1.3, k = i + n * j
      at.set([x + u, Math.max(level, ground(x + u, z + v) + .02), z + v], 3 * k)
      if (i && j) { const a = k - n - 1; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setIndex(index)
    fastNormals(g)
    const material = new T.MeshStandardMaterial({ name: 'Puddle', color: 0x66523e, roughness: .12, envMapIntensity: .5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { rings, clock } = this
    material.userData.castShadow = false
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { rings: { value: rings }, puddleClock: clock, coatTile: { value: coatTile.map }, puddle: { value: new T.Vector3(x, z, r) } })
      shader.vertexShader = 'varying vec2 vPuddle; uniform vec3 puddle;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPuddle = position.xz - puddle.xy;')
      shader.fragmentShader = `varying vec2 vPuddle; uniform vec3 puddle; uniform vec4 rings[${rings.length}]; uniform float puddleClock; uniform sampler2D coatTile; float puddleRim = 0.;
      ` + shader.fragmentShader.replace('#include <lights_physical_fragment>', `{
        float a = atan(vPuddle.y,vPuddle.x), edge = length(vPuddle)/puddle.z + .17*sin(a*2. + 1.) + .10*sin(a*3. + 4.) + .06*sin(a*7.) + .16*(texture2D(coatTile,vPuddle*.23).r - .5);
        float there = 1. - smoothstep(.90,.97,edge); puddleRim = 1. - smoothstep(.97,1.22,edge + .3*(texture2D(coatTile,vPuddle*.9).g - .5));
        if (puddleRim <= .004) discard;
        vec2 lean = vec2(0.);
        for (int i = 0; i < ${rings.length}; i++) { vec2 d = vPuddle - rings[i].xy; float age = puddleClock - rings[i].z, far = length(d) + 1e-3, w = far - age*1.7; if (age < 3.) lean += d/far*cos(w*15.)*exp(-w*w*7.)*rings[i].w*exp(-age*1.6)*.6; }
        lean += (vec2(texture2D(coatTile,vPuddle*.5 + puddleClock*.013).r,texture2D(coatTile,vPuddle*.5 + .4 - puddleClock*.011).r) - .5)*.035;
        normal = normalize(normal - mat3(viewMatrix)*vec3(lean.x,0.,lean.y)*.55*there);
        // Trodden mud round it.
        vec3 soil = vec3(.105,.068,.040)*(.6 + .8*texture2D(coatTile,vPuddle*.8).r);
        diffuseColor.rgb = mix(soil,diffuseColor.rgb*(.8 + .4*texture2D(coatTile,vPuddle*.3).r),there);
        roughnessFactor = mix(.62,.11,there);
        diffuseColor.a = puddleRim;
      }
      #include <lights_physical_fragment>`)
    }
    material.customProgramCacheKey = () => 'brown-puddle'
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Brown puddle'
    this.mesh.receiveShadow = true
  }
  in(x: number, z: number) { return Math.hypot(x - this.x, z - this.z) < this.r * .92 }
  /** A foot goes in there. */
  step(x: number, z: number, strength = 1) { this.rings[this.next].set(x - this.x, z - this.z, this.clock.value, strength); this.next = (this.next + 1) % this.rings.length }
  update(dt: number) { this.clock.value += dt }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
