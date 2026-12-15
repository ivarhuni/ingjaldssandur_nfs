import * as T from 'three'
import { ranged } from './descent-scenery'
import type { FarmKit, Frame } from './farm-kit'

function sequence(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647
}

// Draw a spray of folded leaves. The gaps remain open at photo distance.
// Coloured transparent texels keep the smaller mip levels free of dark rims.
const size = 128
function leafSpray() {
  const random = sequence(3567)
  const pixels = new Uint8Array(size*size*4)
  for (let k = 0; k < pixels.length; k += 4) {
    pixels[k] = 122
    pixels[k+1] = 144
    pixels[k+2] = 105
  }
  function leaf(cx: number, cy: number, angle: number, length: number, width: number, light: number) {
    const c = Math.cos(angle), s = Math.sin(angle)
    for (let y = Math.floor(cy-length); y <= cy+length; y++)
      for (let x = Math.floor(cx-length); x <= cx+length; x++) {
        if (x < 1 || x >= size-1 || y < 1 || y >= size-1) continue
        const u = ((x-cx)*c + (y-cy)*s)/length
        const v = ((y-cy)*c - (x-cx)*s)/width
        if (u*u + v*v + .21*Math.abs(u) > 1) continue
        const value = light*(v > 0 ? .77 : 1) * (.94 + .12*u)
        const k = 4*(y*size+x)
        pixels[k] = value * (.74 + .001*cy)
        pixels[k+1] = value
        pixels[k+2] = value * (.96 - .002*cy)
        pixels[k+3] = 255
      }
  }
  // Lobes around the outside give the silhouette gaps at different scales.
  for (let i = 0; i < 16; ++i) {
    const a = i*2.4, radius = i < 9 ? 33 + 7*random() : 23*random()
    const x = 64 + radius*Math.cos(a), y = 64 + radius*Math.sin(a)
    const tone = 68 + 105*random()
    for (let j = 0; j < 21; ++j) {
      const tilt = random()*6.28, r = random()*17
      leaf(x+r*Math.cos(tilt),y+r*Math.sin(tilt),tilt+.3,4+random()*4,
        1.8+random()*2.1,tone+83*random())
    }
  }
  pixels.set([255,255,255,255],0) // The same material also draws the bark.
  return pixels
}
let leaves: Uint8Array<ArrayBuffer> | undefined

function tree(low=false) {
  const positions: number[] = [], normals: number[] = [], shades: number[] = []
  const coords: number[] = [], indices: number[] = []
  const random = sequence(8219)
  const up = new T.Vector3(0,1,0)
  function vertex(p: T.Vector3, n: T.Vector3, tint: T.Color, u = 0, v = 0) {
    positions.push(p.x,p.y,p.z)
    normals.push(n.x,n.y,n.z)
    shades.push(tint.r,tint.g,tint.b)
    coords.push(u,v)
  }
  function limb(from: T.Vector3, to: T.Vector3, base: number, tip: number, sides: number) {
    const axis = to.clone().sub(from).normalize()
    const across = axis.clone().cross(new T.Vector3(1,0,0)).normalize()
    const first = positions.length/3
    for (let j = 0; j < sides; j++) {
      const n = across.clone().applyAxisAngle(axis,2*Math.PI*j/sides)
      const tint = new T.Color(0x746659).multiplyScalar(.62 + .5*random())
      vertex(from.clone().addScaledVector(n,base),n,from.y < 0 ? tint.clone().multiplyScalar(.06) : tint)
      vertex(to.clone().addScaledVector(n,tip),n,tint)
      const a = first + 2*j, b = first + 2*((j+1)%sides)
      indices.push(a,b,a+1,a+1,b,b+1)
    }
  }
  const root = new T.Vector3(0,-.08,0), fork = new T.Vector3(.025,.26,-.024)
  const elbow = new T.Vector3(-.021,.53,-.013), tip = new T.Vector3(.034,.8,.01)
  const foot = new T.Vector3(0,.082,-.005)
  limb(root,foot,.041,.024,6)
  limb(foot,fork,.024,.019,6)
  limb(fork,elbow,.019,.012,5)
  limb(elbow,tip,.012,.004,4)
  const count = low ? 12 : 22
  for (let i = 0; i < count; ++i) {
    const t = i/(count-1), a = i*2.4+.34*random()
    const rise = .244 + .518*t + .027*Math.sin(13.35*i)
    const reach = (.179 + random()*.12) * Math.sqrt(1.08-(1.82*t-.8)**2)
    const end = new T.Vector3(Math.sin(a)*reach+.035*t,rise,Math.cos(a)*reach)
    const start = rise < .44 ? foot.clone().lerp(fork,(rise-.22)/.22)
      : rise < .72 ? fork.clone().lerp(elbow,(rise-.44)/.28)
      : elbow.clone().lerp(tip,(rise-.72)/.36)
    if(!low) limb(start,end,.009-.004*t,.0025,3)
    const sun = .4 + .55*t + .45*random()
    const tint = new T.Color(i%4 ? 0x74855d : 0x879456).multiplyScalar(sun)
    // Inclined sprays around each branch end. Their broad, rounded normals
    // represent the canopy volume and avoid flat panels in side light.
    for (let j = 0; j < 3; j++) {
      const angle = a+j*2.09
      const cross = new T.Vector3(Math.cos(angle),0,-Math.sin(angle))
      const growth = up.clone().applyAxisAngle(cross,.26+random()*1.24)
      const w = .15+random()*.068, h = .139+random()*.047
      const first = positions.length/3
      for (const v of [0,1]) for (const u of [0,1]) {
        const p = end.clone().addScaledVector(cross,(2*u-1)*w).addScaledVector(growth,(2*v-.68)*h)
        const n = new T.Vector3(p.x,p.y*.55-.134,p.z).normalize()
        const color = tint.clone().multiplyScalar(v ? 1.24 : .48)
        vertex(p,n,color,u ? 1 : .012,v ? 1 : .012)
      }
      indices.push(first,first+1,first+2,first+2,first+1,first+3)
    }
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  shape.setIndex(indices)
  shape.computeBoundingSphere()
  shape.boundingSphere!.radius += .16
  return shape
}

const wind = /* glsl */ `
  uniform float canopyTime;
  uniform float rainGust;
  vec3 bentBough() {
    vec3 world = (instanceMatrix * vec4(position,1.)).xyz;
    float phase = dot(world.xz,vec2(.46,.29));
    float gust = sin(1.74*canopyTime-phase) + .33*sin(2.81*canopyTime-.57*phase);
    float ripple = sin(5.4*canopyTime + 21.*position.y + 2.7*phase);
    float bend = smoothstep(.04,1.,position.y);
    vec2 drift = vec2(.014,.009)*gust + vec2(.003,-.003)*ripple;
    // Express the common wind direction in this tree's local frame.
    mat2 axes = mat2(normalize(instanceMatrix[0].xz),normalize(instanceMatrix[2].xz));
    vec2 local = drift * axes;
    // Individual crowns lean and branch at different heights.
    vec3 habit = vec3(.05*axes[0].x,.12*dot(position.xz,axes[1]),.038*axes[0].y);
    return position + bend*(habit + rainGust*vec3(local.x,.003*ripple,local.y));
  }
`

function belt(kit: FarmKit, low=false) {
  const map = new T.DataTexture(leaves ??= leafSpray(),size,size)
  map.anisotropy = 4
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  const wet = kit.light === 'rain'
  const material = new T.MeshLambertMaterial({
    map, vertexColors:true, alphaTest:.28, alphaToCoverage:true, side:T.DoubleSide,
    color:wet ? 0xe5eee4 : 0xffffff,
  })
  const shadow = new T.MeshDepthMaterial({
    map, side:T.DoubleSide, alphaTest:.33, depthPacking:T.RGBADepthPacking,
  })
  const time = kit.time, gust = new T.Uniform(wet ? 1.64 : 1)
  for (const layer of [material,shadow]) layer.onBeforeCompile = shader => {
    shader.uniforms.canopyTime = time
    shader.uniforms.rainGust = gust
    shader.vertexShader = wind + shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed = bentBough();')
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;')
  }
  material.addEventListener('dispose', () => shadow.dispose())
  // Hraun has two rows of 11 and 7 trees. Sæból has one low row.
  const mesh = new T.InstancedMesh(tree(low),material,18)
  mesh.count = 0
  mesh.customDepthMaterial = shadow
  mesh.name = low ? 'Sæból | garden hedge' : 'Farms · Hraun shelterbelt'
  if(!low) kit.add(mesh)
  return mesh
}

const trees = new WeakMap<FarmKit,ReturnType<typeof belt>>()

export function shelter(p: Frame, height: number): void {
  let mesh = trees.get(p.kit)
  if (!mesh) trees.set(p.kit,mesh = belt(p.kit))
  const i = mesh.count++
  const width = height*(.938+.098*Math.sin(2.6*p.yaw))
  const transform = new T.Matrix4().makeRotationY(p.yaw)
    .scale(new T.Vector3(width,height,width*.9)).setPosition(p.origin)
  mesh.setMatrixAt(i,transform)
  mesh.setColorAt(i,new T.Color(1-.12*Math.cos(5*p.yaw),1+.05*Math.sin(2*p.yaw),1))
  p.shade(.87*height,.78*height,.41)
}

// The low dark row along the south garden in the 2022 flight. Keep its
// irregular top below the eaves, and leave the gables clear.
export function gardenHedge(p: Frame) {
  const mesh = belt(p.kit,true)
  const m = new T.Matrix4(), tint=new T.Color()
  for(let i=0;i<18;i++) {
    const q=p.ground(-19+.31*Math.sin(i*1.4),(i-8.5)*1.39)
    const h=1.44+.22*Math.sin(i*2.07)+.18*Math.sin(i*.62)
    m.makeRotationY(q.yaw+.16*Math.sin(5.24*i)).scale(new T.Vector3(2.45,h,3.05))
    m.setPosition(q.origin.x,q.origin.y-.18,q.origin.z)
    mesh.setMatrixAt(i,m)
    mesh.setColorAt(i,tint.setRGB(.78+.17*Math.sin(4*i),.94+.16*Math.cos(i),.72))
    q.shade(2.69,2.14,.49)
  }
  mesh.count=18
  p.kit.add(ranged(mesh,215))
}
