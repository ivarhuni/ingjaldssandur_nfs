import { openScenery } from './open-scenery'
import * as THREE from 'three'
import { activeGraphics } from './graphics'
import { airstrip } from './airstrip'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

// The old strip fades from loose gravel into pasture. Use the surveyed axis
// for both sides. Tufts, individual stones and areas of wear are procedural.
export function airstripVerge(land: ReturnType<typeof terrainFor>, light: SkyLight): THREE.Object3D[] {
  if (land.track.id !== 'airport') return []
  const field = openScenery(land.track)
  const high = activeGraphics().shader === 'high'
  let state = 0x624f17
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const { runway } = land
  const half = airstrip.width / 2
  const grade = new THREE.Color()
  if (light === 'sunset') grade.setRGB(.69,.46,.47)
  if (light === 'rain') grade.setRGB(.29,.35,.41)
  if (light === 'aurora') grade.setRGB(.25,.29,.38)
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const color = new THREE.Color()
  const turf = new THREE.Color(0x707d47)
  const dust = new THREE.Color(0x91897f)
  const gravel = new THREE.Color(0x979391)
  function pack(values: number[], size: number) {
    const packed = new Uint8Array(values.length)
    for (let i = 0; i < packed.length; i++) packed[i] = Math.min(255, values[i] * 255 + .5)
    return new THREE.BufferAttribute(packed, size, true)
  }
  const samples = Math.ceil(airstrip.length)
  for (const side of [-1,1]) {
    for (let i = 0; i <= samples; i++) {
      const s = i * airstrip.length / samples
      const level = land.track.at(s - airstrip.start).position.y
      const north = THREE.MathUtils.smoothstep(s, 170, 590)
      const flare = THREE.MathUtils.smoothstep(s, side > 0 ? 16 : 0, side > 0 ? 31 : 8)
      const growth = flare * (.25 + .37 * north + .24 * Math.sin(s * .123 + side) + .18 * random())
      // Broader fans of pale stone in the gaps between the pasture
      // fingers. Keep the light bases and gravel access clear.
      const fan = high ? flare * (.5 + .5 * Math.sin(s * .47 + 2.3 * growth)) : 0
      const reach = 1.68 + .46 * Math.sin(s * .24 - side) + .65 * random() + fan * .92
      // Start under the road's bevel and bury the outer rim in the actual
      // terrain. The thin, irregular apron hides the vertical skirt.
      for (let j = 0; j < 4; j++) {
        const offset = j === 0 ? .19 : j === 1 ? .59 : j === 2 ? .97 + .22 * random() + .23 * fan : reach
        const {x,z} = runway.at(s, side * (half + offset))
        const y = j === 0 ? level - .087 : j === 1 ? level - .069 - random() * .031 :
          land.height(x,z) + (j === 2 ? .051 + .041 * random() : -.028)
        const n = positions.length / 3
        positions.push(x,y,z)
        uv.push(s / 2.3,offset / 2.3)
        color.copy(gravel).lerp(dust, flare)
        color.lerp(turf, j === 3 ? flare : growth * (j === 2 ? 1 : .22)).multiply(grade)
        color.multiplyScalar((1.23 + .56 * random()) * (j === 2 ? .72 : 1))
        if (high) {
          if (j === 1) color.multiplyScalar(.76 + .62 * fan)
          if (j === 2) color.multiplyScalar(.61 + .72 * fan)
          if (j === 3) color.multiplyScalar(.56)
        }
        colors.push(color.r,color.g,color.b)
        if (i && j) indices.push(n-5,n-4,n,n,n-1,n-5)
      }
    }
  }
  const aggregate = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < aggregate.length; i += 4) {
    aggregate.fill(81 + 174 * random(),i,i+3)
    aggregate[i+3] = 255
  }
  const grit = new THREE.DataTexture(aggregate,64,64)
  grit.minFilter = THREE.LinearMipMapLinearFilter
  grit.magFilter = THREE.LinearFilter
  if (high) grit.anisotropy = 4
  grit.generateMipmaps = true
  grit.wrapS = grit.wrapT = THREE.RepeatWrapping
  grit.needsUpdate = true
  const apron = new THREE.BufferGeometry()
  apron.setAttribute('position', new THREE.Float32BufferAttribute(positions,3))
  apron.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  apron.setAttribute('color',pack(colors,3))
  apron.setIndex(indices)
  const shoulder = new THREE.Mesh(apron,new THREE.MeshBasicMaterial({
    map: grit, vertexColors: true, side: THREE.DoubleSide, toneMapped: false,
  }))
  shoulder.name = 'Flugvöllur | tumbled gravel shoulder'

  // Clumps are opaque, with dark embedded roots and sunlit seed tips. At
  // ground level only the nearest two patches can be visible together.
  const parts: THREE.Object3D[] = [shoulder]
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = land.time
    shader.vertexShader = 'attribute float stalk;\nuniform float windTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */`
        vec3 transformed = position;
        float d = distance(position,cameraPosition);
        float gust = .13 + .11 * sin(dot(position.xz,vec2(.52,.22)) + windTime * 3.45);
        transformed.xz -= vec2(.92,.39) * stalk * gust;
        transformed.y -= smoothstep(49.,95.,d) * .39;
      `)
  }
  const stalks: number[] = []
  function vertex(x: number, y: number, z: number, shade: number, height = 0) {
    positions.push(x,y,z)
    colors.push(color.r * shade,color.g * shade,color.b * shade)
    stalks.push(height)
  }
  const size = airstrip.length / 3
  for (let patch = 0; patch < 3; patch++) {
    positions.length = colors.length = stalks.length = indices.length = 0
    for (const side of [-1,1]) {
      for (let s = size * patch; s < size * (patch + 1); s += .35 + random()) {
        if (s < (side > 0 ? 33 : 10) || s > airstrip.length - 4) continue
        const north = THREE.MathUtils.smoothstep(s, 210, 545)
        const growth = .45 + north * .24 + .26 * Math.sin(s * .123 + side)
        const grass = random() < growth
        // Leave the marker housings clear between offsets .88 and 1.92.
        const offset = grass ? (high ? 2.46 : 2.34) + 1.6 * random() ** 2 : .58 + random() * .16
        const {x,z} = runway.at(s,side * (half + offset))
        if (grass) {
          const y = land.height(x,z) - .027
          const height = (.14 + .18 * random()) * (field?.occupied(x,z,.5) ? .3 : 1)
          color.setHex(random() < .26 ? 0x979256 : 0x7f914d).multiply(grade)
          for (let k = 0; k < 14; k++) {
            const px = x + (random() - .5) * .43, pz = z + (random() - .5) * (high ? .97 : .52)
            const h = (.37 + .63 * random()) * height
            const w = (.011 + .018 * random()) * (high ? 1.34 : 1)
            const i = positions.length / 3
            const dz = w * (random() - .5) * 2
            vertex(px-w,y,pz-dz,.09)
            vertex(px+w,y,pz+dz,.09)
            vertex(px + (px-x) * .39,y+h,pz + (pz-z) * .43,.65 + .87 * random(),h)
            indices.push(i,i+1,i+2)
          }
        } else {
          const y = land.height(x,z) + .09
          const r = .04 + .066 * random() ** 2
          const i = positions.length / 3
          color.setHex(random() < .44 ? 0x99968b : 0x6d6d68).multiply(grade)
          vertex(x+.18*r,y+.037+r*.83,z,1.1)
          for (let k = 0; k < 5; k++) {
            const a = k * Math.PI * .4
            vertex(x + r * Math.cos(a),y,z + 1.54 * r * Math.sin(a),.11)
            indices.push(i,i+1+k,i+1+(k+1)%5)
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',pack(colors,3))
    geometry.setAttribute('stalk',pack(stalks,1))
    geometry.setIndex(indices)
    geometry.computeBoundingSphere()
    const bounds = geometry.boundingSphere!
    const mesh = new THREE.Mesh(geometry,material)
    mesh.name = 'Flugvöllur | edge grasses and loose stone'
    const lod = new THREE.LOD()
    lod.position.copy(bounds.center)
    mesh.position.copy(bounds.center).negate()
    lod.addLevel(mesh,0)
    lod.addLevel(new THREE.Object3D(),96 + bounds.radius)
    parts.push(lod)
  }
  return parts
}
