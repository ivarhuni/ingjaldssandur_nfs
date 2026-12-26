import * as THREE from 'three'
import { skyDirection, type SkyLight } from './sky'
import { openScenery } from './open-scenery'
import { terrainFor } from './terrain-height'
import { rivers, ain } from './terrain-hydrography'
import { bridge, descentWidth, isDescent } from './descent'
import type { Track } from './types'

// Six irregular facets around a rounded crown. The dark skirt sinks into
// the actual bank and the partly lit shoulders give the stones weight.
function cobble(steep = false) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3
    const x = Math.cos(angle), z = Math.sin(angle)
    const radius = .91 + .14 * Math.sin(i * 19.8)
    const shade = steep ? .54 + .11 * x - .08 * z : .47 + .19 * x - .14 * z
    const skirt = steep ? radius * .78 : radius
    positions.push(x * skirt, steep ? -.94 : -.35, z * skirt,
      x * radius * .78, .39 + .15 * Math.sin(i * 7.6), z * radius * .82)
    colors.push(.06,.06,.08,shade,shade,shade * 1.08)
    const a = 2 * i, b = (a + 2) % 12
    indices.push(a,b,a+1, a+1,b,b+1, a+1,b+1,12)
  }
  positions.push(.17,.93,-.12)
  colors.push(1.2,1.18,1.14)
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  shape.setIndex(indices)
  return shape
}

// A tussock is ten tapered blades, darker at the roots. Opaque triangles
// avoid layers of overlapping alpha cards when looking along the channel.
function tussock() {
  const positions: number[] = [], colors: number[] = []
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a)
    const spread = .12 + .074 * i, tip = 1.36 - spread * .84 + .23 * Math.sin(i * 1.6)
    positions.push(x * .24 - z * .16, -.24, z * .24 + x * .16,
      x * .24 + z * .16, -.24, z * .24 - x * .16, x * spread,tip,z * spread)
    colors.push(.08,.1,.06, .13,.13,.07, 1.3,1.15,.82)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  return shape
}

// One soft footprint shared by all the stones and grass. Match each quad
// to the local bank gradient instead of projecting shadows onto the water.
function footprints(capacity: number) {
  const rgba = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < 256; i++) {
    const x = ((i % 16) - 7.5) / 7.5, z = (Math.floor(i / 16) - 7.5) / 7.5
    rgba[4 * i + 3] = 157 * Math.max(0,1 - x * x - z * z) ** 2
  }
  const map = new THREE.DataTexture(rgba,16,16)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  return new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI / 2),material,capacity)
}

/** Metres from the middle of the water to dry ground, by how high the ground lies over the water so many metres out. half: half the width of the river there.
 *  A point of gravel runs out flat under the water, so look on until the ground is dry. Where it never is there is no bank to stand on. */
export function waterline(above: (d: number) => number, half: number) {
  let lo = half * .52, hi = half * 1.49
  while (above(hi) < 0) if ((hi += .5) > half * 2.5) return
  for (let j = 0; j < 5; j++) {
    const d = (lo + hi) * .5
    if (above(d) < 0) lo = d
    else hi = d
  }
  return hi
}

export function riverbank(track: Track, light: SkyLight, texture?: THREE.Texture): THREE.Group {
  const root = new THREE.Group()
  root.name = 'Áin | meadow bends'
  const deck = isDescent(track) ? track.at(bridge) : undefined
  if (!deck && track.id !== 'villingadalur') return root
  if (deck) root.name = 'Áin | bridge banks'
  const land = terrainFor(track)
  // Áin follows the existing IS 50V survey (docs/landmarks.md).
  // Gravel bars and tufts are art direction, not surveyed objects.
  const { points, width } = land.streams[rivers.indexOf(ain)]
  let seed = track.seed
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })
  const gravel = new THREE.InstancedMesh(cobble(!!deck),material,deck ? 1400 : 1024)
  const sedge = material.clone()
  // Bend only the tips in the same moving gusts as the roadside grass.
  sedge.onBeforeCompile = shader => {
    shader.uniforms.windTime = land.time
    shader.vertexShader = 'uniform float windTime;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', /* glsl */`
        vec3 root = instanceMatrix[3].xyz;
        vec4 blade = instanceMatrix * vec4(transformed,1.);
        float gust = sin(dot(root.xz,vec2(.52,.22)) + windTime * 3.45);
        blade.xz -= vec2(.92,.39) * max(0.,blade.y - root.y) * (.27 + .19 * gust);
        vec4 mvPosition = modelViewMatrix * blade;
        gl_Position = projectionMatrix * mvPosition;
      `)
  }
  // Share the land's grain and erosion texture on the large near stones.
  if (deck && texture) material.onBeforeCompile = shader => {
    shader.uniforms.strata = {value:texture}
    shader.vertexShader = 'varying vec3 stone;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        stone = (instanceMatrix * vec4(position,1.)).xyz;
      `)
    shader.fragmentShader = 'varying vec3 stone; uniform sampler2D strata;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec4 grit = texture2D(strata,(stone.xz + vec2(.43,.89)*stone.y) / 1.8);
        vec4 seam = texture2D(strata,vec2(stone.z-.6*stone.x,stone.y*1.6) / 3.2);
        float flecks = .72*(grit.a-.5) + .91*(grit.b-.5) + .59*(seam.a-.5);
        diffuseColor.rgb *= max(.24,1.24 + flecks + grit.r-.5 - .68*smoothstep(.31,.67,seam.g));
      `)
  }
  const grass = new THREE.InstancedMesh(tussock(),sedge,deck ? 660 : 1280)
  const contact = footprints(gravel.count + grass.count)
  gravel.name = 'Áin | shingle fans'
  grass.name = 'Áin | sedge'
  contact.name = 'Áin | contact shade'
  gravel.count = grass.count = contact.count = 0
  const pose = new THREE.Object3D()
  const tangent = new THREE.Matrix4()
  const color = new THREE.Color(), grade = new THREE.Color()
  if (light === 'day') grade.setRGB(3.34,3.69,2.84)
  if (light === 'sunset') grade.setRGB(2.72,1.86,1.62)
  const field = openScenery(track)
  const clear = (x: number,z: number) =>
    land.distance(x,z) > track.width * .5 + 7 && !land.inYard(x,z) && !field?.occupied(x,z,3)
  function place(mesh: THREE.InstancedMesh,x: number,y: number,z: number,tint: number,shade: number) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    pose.position.set(x,y,z)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,color.setHex(tint).multiply(grade).multiplyScalar(shade))
    const radius = pose.scale.x * (mesh === grass ? .71 : 1.35)
    const dx = land.height(x + radius,z) - land.height(x - radius,z)
    const dz = land.height(x,z + radius) - land.height(x,z - radius)
    tangent.set(2 * radius,0,0,x, dx,1,dz,y + .012, 0,0,2 * radius,z, 0,0,0,1)
    contact.setMatrixAt(contact.count++,tangent)
  }

  // The stream narrows sharply under the deck. Follow the bank at each
  // sampled cross-section, finding a target elevation on the rendered cut
  // instead of drawing a uniform border at the nominal channel width.
  const sun = deck && skyDirection(track,light)
  const axis = new THREE.Vector3()
  function bridgeReach(i: number) {
    if (!deck || !sun) return
    const p = deck.position, a = points[i-1], b = points[i]
    const reach = Math.hypot(b.x-p.x,b.z-p.z)
    if (reach > 69) return
    const dx = b.x-a.x, dz = b.z-a.z, len = Math.hypot(dx,dz)
    if (len < .1) return
    const near = reach < 23, footing = reach < 10
    for (const side of [-1,1]) {
      const nx = -dz / len * side, nz = dx / len * side
      const density = random(), centre = random()
      const stones = footing ? 55 : 2 + Math.floor((near ? 32 : 16) * density ** 1.4)
      const plants = footing ? 10 : Math.floor((near ? 23 : 16) * random() ** 1.6)
      for (let k = 0; k < stones + plants; ++k) {
        const tuft = k >= stones
        const large = !tuft && (k < 2 || random() < (footing ? .49 : .19))
        const r = tuft ? .17 + .45 * random() : large ? .33 + .69 * random() ** 2 : .065 + .23 * random() ** 2
        const t = random() < .54 ? random() : centre + (random() - .5) * .48
        const x = a.x + dx*t, z = a.z + dz*t, level = a.y + (b.y-a.y)*t + .04
        // Large blocks buttress the four corners. Smaller washed stones
        // collect at the waterline. Leave stretches of open bank between bars.
        const pile = footing && !tuft && random() < .47
        const target = tuft ? 1.7 + 1.76 * random() : pile && large ? .28 + 2.48 * random() ** 1.85
          : (random() - .34) * r * .88 + random() ** 2 * (large ? .95 : .43)
        let lo = 0, hi = width * 2
        for (let j = 0; j < 7; j++) {
          const d = (lo + hi) * .5
          if (land.height(x + nx*d,z + nz*d) < level + target) lo = d
          else hi = d
        }
        const d = (lo + hi) * .5 + (tuft ? random() ** 2 * 2.7 : 0)
        const px = x + nx*d, pz = z + nz*d
        const y = land.height(px,pz)
        if (y + .41*r < level || land.inYard(px,pz)) continue
        const span = (px-p.x)*deck.forward.x + (pz-p.z)*deck.forward.z
        const gap = land.distance(px,pz) - 1.26*r
        // Underneath the bridge the road occupies a different elevation.
        // Keep the beam, rail feet and both approaches clear.
        const below = !tuft && y + 1.2*r < p.y - 1.1 && Math.abs(span) + 1.2*r < 4
        if (!below && gap < descentWidth(bridge + span)*.5 + .73) continue
        if (tuft) {
          if (land.wet(px,pz) || y < level + 1.27 || gap < 4.6) continue
          pose.rotation.set(0,random()*6.28,0)
          pose.scale.set(r,.13 + .26*random(),r)
          place(grass,px,y,pz,random() < .24 ? 0x6d6745 : 0x555c40,.32 + random()*.39)
        } else {
          // Align the broad face to the local cut. The flattest stones
          // settle into the ledge and the highest blocks break its outline.
          const rise = land.height(px + nx*r,pz + nz*r) - land.height(px - nx*r,pz - nz*r)
          const tilt = .78 * Math.atan2(rise,2*r) + (random()-.5)*.26
          pose.quaternion.setFromAxisAngle(axis.set(-nz,0,nx),tilt)
          pose.rotateY(random()*6.28)
          pose.rotateX((random()-.5)*.34)
          pose.scale.set(r,r*(.33+.34*random()),r*(.48+.38*random()))
          const tint = random() < .18 ? 0x56544d : 0x484f56
          const dry = THREE.MathUtils.smoothstep(y-level,-.13,1.25)
          const exposed = THREE.MathUtils.smoothstep(gap,.3,4)
          const shade = (.42 + .48*random()) * (.72 + .28*dry) * (.57 + .43*exposed)
          const direct = (2*r*sun.y - (sun.x*nx + sun.z*nz)*rise) / Math.hypot(2*r,rise)
          place(gravel,px,y,pz,tint,shade * (.39 + .6*Math.max(0,direct)))
        }
      }
    }
  }

  for (let i = 1; i < points.length; i++) {
    if (deck) { bridgeReach(i); continue }
    const a = points[i-1], b = points[i]
    if (b.x < -368 || b.x > -248 || b.z < -70 || b.z > 148) continue
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx,dz)
    if (!length) continue
    const ux = dx / length, uz = dz / length
    for (const side of [-1,1]) {
      // Locate the waterline on the rendered terrain, including the
      // widening and shallowing of the bed around each survey bend.
      const t = random()
      const x = a.x + t * dx, z = a.z + t * dz, level = a.y + (b.y - a.y) * t + .04
      const nx = -uz * side, nz = ux * side
      const hi = waterline(d => land.height(x + nx * d,z + nz * d) - level, (a.width ?? width) + ((b.width ?? width) - (a.width ?? width)) * t)
      if (hi === undefined) continue
      const near = b.z < 82
      const density = random()
      const stones = Math.floor((near ? 34 : 13) * density ** 2.2) + 2
      const span = 1.4 + density * 3.7
      for (let k = 0; k < stones; k++) {
        const run = (random() + random() - 1) * span
        const d = hi - .28 + random() ** 1.52 * (2.65 - Math.abs(run) * .32)
        const px = x + nx * d + ux * run, pz = z + nz * d + uz * run
        const y = land.height(px,pz)
        const r = .13 + .48 * random() ** 2 + (k === 0 ? .59 * density : 0)
        if (y < level - .48 * r || y > level + 2.48 || !clear(px,pz)) continue
        pose.rotation.set(random() * .24,random() * 6.28,random() * .32)
        pose.scale.set(r,r * (.51 + .54 * random()),r * (.54 + .52 * random()))
        const tint = random() < .23 ? 0x686252 : 0x546071
        place(gravel,px,y,pz,tint,.37 + random() ** 2 * 1.12)
      }
      // A few broad stands along the upper lip, breaking into isolated
      // clumps in the meadows so the detail doesn't outline the whole bed.
      const tufts = Math.floor((near ? 38 : 19) * random() ** 1.6) + 2
      const centre = hi + 2.25 + random() ** 2 * 9.7
      const tint = random() < .22 ? 0x6d673f : 0x4e5835
      for (let k = 0; k < tufts; k++) {
        const run = (random() + random() - 1) * 6.1
        const d = centre + (random() + random() - 1) * 3.3
        const px = x + nx * d + ux * run, pz = z + nz * d + uz * run
        const y = land.height(px,pz)
        if (y < level + .86 || land.wet(px,pz) || !clear(px,pz)) continue
        const r = .38 + .78 * random()
        pose.rotation.set(0,random() * 6.28,0)
        pose.scale.set(r,.24 + .46 * random(),r)
        place(grass,px,y,pz,tint,.54 + random() * .55)
      }
    }
  }
  const patch = new THREE.LOD()
  const detail = new THREE.Group()
  detail.add(gravel,grass,contact)
  if (deck) patch.position.copy(deck.position)
  else patch.position.set(-315,11,35)
  detail.position.copy(patch.position).negate()
  patch.addLevel(detail,0)
  patch.addLevel(new THREE.Object3D(),deck ? 325 : 445)
  root.add(patch)
  return root
}
