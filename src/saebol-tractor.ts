import { fastNormals } from './fast-normals'
import * as T from 'three'
import { ranged } from './descent-scenery'
import { paintPlate, plateNames, plateStyle } from './plates'
import { parkedMassey } from './parked-massey'
import type { Frame } from './farm-kit'

type V = [number, number, number]
const tau = 2*Math.PI
const red = 0xad2721, cherry = 0x871f1b, faded = 0xc54035, iron = 0x363839
const black = 0x181d20, steel = 0xaaa798, pale = 0xe7debf, amber = 0xe79330
const rear = -1.055, front = 1.115, wide = .843, narrow = .769

// Share a single mipmapped atlas for the body, wheels, glass, radiator and
// plate. Reserve a strip of the rubbed paint tile for the enamel.
let atlas: Uint8Array<ArrayBuffer> | undefined
let inscription: string | undefined
function pixelsForTractor() {
  const pixels = new Uint8Array(256*256*4)
  let seed = 77
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = ((x%128)-63.5)/61, v = ((y%128)-63.5)/61
    seed = Math.imul(seed,1664525)+1013904223|0
    const grain = (seed>>>24)/255-.5
    const wear = .47*Math.sin(u*43+v*4)+.34*Math.cos(6*u-v*3)+grain
    const edge = Math.max(Math.abs(u),Math.abs(v))
    let color = 0xffffff, light = .95+.073*grain+.047*wear
    if (edge>.84 && wear>.47) light *= .82
    if (y < 128 && x >= 128) {
      const r = Math.hypot(u,v), a = Math.atan2(v,u)
      color = r < .13 ? 0x71716b : r < .17 ? 0x3d3d38 : r < .485 ? 0xc8c2ab
        : r < .504 ? 0x777568 : r < .565 ? 0xe6e2ce : r < .591 ? 0x15171a
        : r < .618 ? 0x464446 : r < .88 ? 0x2a2b2d : r < .91 ? 0x393939 : 0x232526
      const lug = Math.hypot(r-.274,.274*Math.sin(4*a)/4)
      if (lug < .031) color = lug < .016 ? 0x9d917b : 0x454238
      if (r > .34 && r < .495 && wear+.13*Math.sin(13*a) > .73) color = 0xa6734f
      light = .87 + .16*grain + .075*wear + .14*v
    } else if (y >= 128 && x < 128) {
      const ridge = .08+.17*Math.sin(u*3)+.021*Math.cos(10*u)
      color = v > ridge ? 0x6e8794 : 0x4a6265
      light = .76+.19*v+.052*wear
      if (Math.abs(v-.62*u-.22)<.23) light += .12
      if (v<-.37 && Math.abs(u-.17)<.37) light *= .80
      if (edge>.925) color = edge>.96 ? 0x25262b : 0x566069
    } else if (y >= 128) {
      color = edge>.945 ? 0x373539 : edge>.87 ? 0xc3bcaa
        : Math.abs(u)<.026 ? 0xa9a698 : x%6===0 ? 0x7b7a73 : y%4===0 ? 0x474949 : 0x181c20
      const lamp = Math.hypot(Math.abs(u)-.586,v+.414)
      if (lamp<.267) color = lamp>.213 ? 0x383634 : lamp>.175 ? 0xd9ceb8 : 0xffedbf
      light = .92+.08*wear+(lamp<.175 ? .15*Math.cos(159*u) : 0)
    }
    const i = 4*(x+256*y)
    for (let j = 0; j < 3; j++) pixels[i+j] = Math.min(255,(color >> (16-8*j) & 255)*light)
    pixels[i+3] = 255
  }
  if (typeof document !== 'undefined') {
    const plate = document.createElement('canvas')
    plate.width = 120
    plate.height = 30
    const ctx = plate.getContext('2d')!
    paintPlate(ctx,'massey',0,0,120,30)
    const rgba = ctx.getImageData(0,0,120,30).data
    // DataTexture starts at the bottom, whereas canvas starts at the top.
    for (let y=0; y<30; y++) pixels.set(rgba.subarray(480*y,480*(y+1)),4*(4+256*(123-y)))
  }
  return pixels
}

function surfaces() {
  // Share the baked pixels across race changes. Each scenery owns its GPU texture.
  const key=plateStyle('massey')+'|'+plateNames.massey
  if (!atlas || inscription !== key) {
    atlas = pixelsForTractor()
    inscription = key
  }
  const map = new T.DataTexture(atlas,256,256)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

/** near is the one in the garage, an arm's length from the car. */
export function parkedTractor(p: Frame, near = false) {
  const height = (x: number, z: number) => {
    const q = p.point(x,0,z)
    return p.kit.height(q.x,q.z)
  }
  const rl = height(-wide,rear), rr = height(wide,rear)
  const fl = height(-narrow,front), fr = height(narrow,front)
  const slopeX = ((rr-rl)/wide + (fr-fl)/narrow)/4
  const slopeZ = (fl+fr-rl-rr)/(2*(front-rear))
  const base = (rl+rr)/2 - slopeZ*rear
  const across = new T.Vector3(1,slopeX,0).normalize()
  const vertical = new T.Vector3(-slopeX,1,-slopeZ).normalize()
  const along = new T.Vector3().crossVectors(across,vertical)
  const basis = new T.Matrix4().makeBasis(across,vertical,along)
  // With her file at hand the family's own Massey stands here. She drives towards -z, this frame looks towards +z.
  const massey = parkedMassey(near, (x, z) => height(-x,-z) - base - (-x*slopeX - z*slopeZ))
  if (massey) {
    for (const [x,z,w,d] of [[0,0,2.5,4.3],[.99,-1.18,.9,1.2],[-.99,-1.18,.9,1.2],[.84,1.43,.6,.8],[-.84,1.43,.6,.8]]) p.at(x,0,z).shade(w,d,x ? .8 : .54)
    massey.matrixAutoUpdate = false
    massey.matrix.makeRotationY(p.yaw).setPosition(p.origin.x,base,p.origin.z).multiply(basis).multiply(new T.Matrix4().makeRotationY(Math.PI))
    const stand = new T.Group()
    stand.name = 'Sæból · parked tractor'
    stand.add(massey)
    p.kit.add(near ? stand : ranged(stand,190))
    return
  }
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const tint = new T.Color(), local = new T.Vector3()
  const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw)
  let lift = 0, cab = false
  function vertex([x,y,z]: V, paint: number, u: number, v: number, tile = 0) {
    if (cab) {
      const lean = (y-1.19)/1.235
      z -= .108*lean
      x *= 1-.039*lean
    }
    local.set(x,y,z).applyMatrix4(basis)
    positions.push(p.origin.x + cos*local.x + sin*local.z, base + local.y + lift,
      p.origin.z - sin*local.x + cos*local.z)
    const ao = .45+.55*T.MathUtils.smoothstep(y,-.08,1.06)
    tint.setHex(paint).multiplyScalar(ao)
    colors.push(tint.r,tint.g,tint.b)
    if (tile === 4 || tile === 5) {
      // Each side's two panes pick up a continuous horizon across the door post.
      u = tile === 4 ? .406*u-.593 : .579*u+.407
      v = (y-1.84)*1.92
      tile = 2
    }
    if (tile === 6) uv.push((64+59*u)/256,(109+14*v)/256)
    else uv.push(.25+.5*(tile%2)+.238*u,tile===0 ? .18+.164*v : .25+(tile>=2 ? .5 : 0)+.238*v)
  }
  function face(color: number, a: V,b: V,c: V,d: V, tile = 0) {
    const start = positions.length/3
    vertex(a,color,-1,-1,tile); vertex(b,color,1,-1,tile)
    vertex(c,color,1,1,tile); vertex(d,color,-1,1,tile)
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  function box(color: number,x: number,y: number,z: number,w: number,h: number,d: number) {
    const v = (i:number,j:number,k:number):V => [x+w*i/2,y+h*j/2,z+d*k/2]
    for (const i of [-1,1]) {
      face(color,v(i,-1,-1),v(i,-1,1),v(i,1,1),v(i,1,-1))
      face(color,v(-1,i,-1),v(1,i,-1),v(1,i,1),v(-1,i,1))
      face(color,v(-1,-1,i),v(1,-1,i),v(1,1,i),v(-1,1,i))
    }
  }
  function post(color: number,x: number,z: number,y: number,h: number,r: number) {
    const pt = (i:number,t:number): V => [x+r*Math.sin(i*tau/8),y+t,z+r*Math.cos(i*tau/8)]
    for (let i=0;i<8;i++) {
      face(color,pt(i,0),pt(i+1,0),pt(i+1,h),pt(i,h))
      if (i>0 && i<7) {
        const k = positions.length/3
        for (const n of [0,i,i+1]) vertex(pt(n,h),color,0,0)
        indices.push(k,k+1,k+2)
      }
    }
  }

  // Seat each tyre independently on a non-planar patch. The body keeps one
  // rigid orientation fitted to the four contact elevations.
  function wheel(side: number, big: boolean) {
    const z = big ? rear : front, x = side*(big ? wide : narrow)
    const R = big ? .796 : .525, W = big ? .229 : .152, n = big ? 18 : 14
    local.set(x,0,z).applyMatrix4(basis)
    lift = height(local.x,local.z)-base-local.y
    p.at(local.x,0,local.z).shade(3.1*W,R*.94,.82)
    const pt = (w:number, r:number, a:number):V =>
      [x+side*w*W,Math.max(-.023,(.973+r*Math.cos(a))*R),z+r*R*Math.sin(a)]
    const profile = [[.90,.16],[.64,.43],[.97,.54],[1,.728],[.81,.895],[-.81,.895],[-.96,.69]]
    const start = positions.length/3
    for (const [w,r] of profile) for (let i=0;i<n;i++) {
      const a = tau*i/n
      vertex(pt(w,r,a),0xffffff,r*Math.sin(a),r*Math.cos(a),1)
    }
    for (let i=0;i<n;i++) {
      const j=(i+1)%n
      for (let k=0;k<profile.length-1;k++) {
        const a=start+k*n+i,b=start+k*n+j
        indices.push(a,b,b+n,a,b+n,a+n)
      }
      if (i>0 && i<n-1) {
        indices.push(start,start+i,start+j)
        const hub = start+(profile.length-1)*n
        indices.push(hub,hub+j,hub+i)
      }
    }
    const count = big ? 24 : 18
    for (let i=0;i<count;i++) {
      const s = i%2 ? 1 : -1, a = tau*i/count
      const lug = (w:number,r:number,h:number) => [
        pt(0,r,a-h),pt(0,r,a+h),pt(s*w,r-.044,a+.285+h),pt(s*w,r-.044,a+.285-h)]
      const toe = lug(.95,1,big ? .107 : .136), foot = lug(.93,.831,big ? .132 : .158)
      face(i%5 ? 0x42403d : 0x524c42,toe[0],toe[1],toe[2],toe[3])
      for (let j=0;j<4;j++) {
        const k=(j+1)%4
        face(j===2 ? 0x343231 : 0x222326,foot[j],foot[k],toe[k],toe[j])
      }
    }
    const cap = positions.length/3
    for (let i=0;i<8;i++) {
      const a=tau*i/8, b=tau*(i+1)/8
      face(iron,pt(.852,.137,a),pt(1.046,.137,a),pt(1.046,.137,b),pt(.852,.137,b))
      if(i>0 && i<7) indices.push(cap+1,cap+4*i+1,cap+4*i+2)
    }
    lift=0
  }
  p.shade(2.61,4.12,.54)
  for (const side of [-1,1]) { wheel(side,true); wheel(side,false) }
  box(iron,0,.74,rear,1.72,.26,.32)
  box(iron,0,.51,front,1.51,.14,.145)
  box(iron,0,.706,.128,.63,.34,3.19)
  box(black,0,1.035,.91,.728,.495,1.55)
  box(cherry,0,1.084,-.66,1.233,.54,1.62)
  // Shoulders of the bonnet turn up to the sun-faded top panel.
  box(cherry,0,.961,1.73,.874,.311,.206)
  box(red,0,1.275,.952,.886,.546,1.757)
  face(faded,[-.364,1.633,.074],[.364,1.633,.074],[.364,1.633,1.831],[-.364,1.633,1.831])
  for (const s of [-1,1]) {
    face(red,[s*.443,1.545,.074],[s*.364,1.633,.074],[s*.364,1.633,1.831],[s*.443,1.545,1.831])
    const z = s>0 ? 1.831 : .074
    face(red,[-.443,1.547,z],[.443,1.547,z],[.364,1.633,z],[-.364,1.633,z])
  }
  face(0xffffff,[-.407,.801,1.841],[.407,.801,1.841],[.407,1.55,1.841],[-.407,1.55,1.841],3)
  box(cherry,0,.813,1.75,.891,.127,.205)
  for (let i=-3;i<=3;i++) box(i%2 ? 0x504c43 : iron,i*.104,.668,1.797,.097,.247,.32)
  post(black,-.317,.535,1.605,.86,.046)
  post(0x56504a,-.317,.535,1.663,.565,.085)
  post(iron,.318,.327,1.6,.435,.045)
  post(black,.318,.327,1.94,.09,.089)

  // Square cab with the front pillars leaning back under a shallow roof.
  cab = true
  box(black,0,1.824,-.753,1.233,1.276,1.422)
  face(0xffffff,[-.57,1.47,-.036],[.57,1.47,-.036],[.57,2.401,-.036],[-.57,2.401,-.036],2)
  face(0xd0dae1,[-.57,1.525,-1.47],[.57,1.525,-1.47],[.57,2.38,-1.47],[-.57,2.38,-1.47],2)
  box(iron,0,2.45,-.757,1.375,.093,1.57)
  box(red,0,2.54,-.757,1.424,.145,1.647)
  box(faded,0,2.618,-.774,1.284,.053,1.478)
  post(black,.51,-1.28,2.623,.065,.064)
  post(amber,.51,-1.28,2.688,.09,.057)
  face(black,[-.36,1.58,-.029],[-.34,1.58,-.029],[.193,2.298,-.029],[.166,2.298,-.029])

  cab = false
  for (const s of [-1,1]) {
    const panel = (x:number,y:number,z:number,w:number,h:number,color:number,tile=0) => {
      face(color,[s*x,y,z],[s*x,y,z+w],[s*x,y+h,z+w],[s*x,y+h,z],tile)
    }
    panel(.447,1.366,.122,1.628,.104,cherry)
    panel(.448,1.381,.136,1.6,.083,pale)
    panel(.447,1.001,.10,1.674,.031,0x71554a)
    panel(.449,1.04,.892,.012,.317,0x6d2420)
    panel(.449,1.383,.204,.44,.056,iron)
    panel(.448,1.079,.953,.789,.206,black)
    for (let i=0;i<11;i++) panel(.454,1.094,.966+i*.07,.035,.172,0x595952)
    box(iron,s*.369,.919,.367,.127,.187,.646)
    panel(.441,.933,.086,.517,.032,steel)
    for(let j=0;j<5;j++) panel(.45,.84,.169+j*.073,.024,.079,0x787364)
    cab = true
    panel(.624,1.52,-1.396,.507,.842,0xbcc7c6,4)
    panel(.626,1.327,-.855,.738,1.033,0xf5ffff,5)
    panel(.631,1.413,-.813,.165,.029,pale)
    box(iron,s*.781,2.304,-.171,.35,.044,.044)
    box(black,s*.937,2.211,-.164,.076,.244,.166)
    cab = false
    box(0x6b777a,s*.778,1.074,-.06,.44,.086,.48)
    for (let j=0;j<3;j++) panel(1.002,1.04,-.258+.128*j,.074,.023,iron)
    for (let i=0;i<2;i++) {
      box(iron,s*.648,.753-i*.28,.044,.301,.056,.416)
      box(steel,s*.806,.753-i*.28,.044,.03,.046,.416)
    }
    box(iron,s*.552,.751,.044,.056,.595,.122)
    // Bent sheet-metal guards cover the high rear wheels.
    const guard = [[-1.87,1.261],[-1.5,1.627],[-1.255,1.688],[-.718,1.69],[-.414,1.399]]
    for (let j=1;j<guard.length;j++) {
      const [z,y] = guard[j-1], [Z,Y] = guard[j]
      face(faded,[s*.584,y,z],[s*1.121,y,z],[s*1.121,Y,Z],[s*.584,Y,Z])
      face(red,[s*1.121,y,z],[s*1.121,y-.076,z],[s*1.121,Y-.076,Z],[s*1.121,Y,Z])
      face(cherry,[s*.602,y,z],[s*.602,.842,z],[s*.602,.842,Z],[s*.602,Y,Z])
    }
    box(iron,s*.924,1.367,-1.78,.279,.125,.118)
    box(amber,s*1.002,1.37,-1.844,.086,.084,.019)
    box(0x9c2321,s*.887,1.37,-1.844,.126,.084,.019)
    box(iron,s*.346,.498,-1.617,.087,.076,.615)
    box(steel,s*.346,.506,-1.908,.103,.115,.115)
    face(steel,[s*.336,.537,-1.838],[s*.361,.537,-1.85],[s*.234,1.13,-1.659],[s*.186,1.128,-1.649])
    box(pale,s*.489,2.473,-.071,.17,.079,.065)
  }
  box(black,0,.859,-1.469,.597,.58,.329)
  box(iron,0,.669,-1.746,.214,.148,.308)
  box(steel,0,.923,-1.643,.248,.167,.058)
  box(cherry,0,1.24,-1.649,.588,.117,.084)
  // Seen from behind this tractor faces away along +Z, so +X is on the left.
  face(0xffffff,[.323,1.17,-1.695],[-.323,1.17,-1.695],[-.323,1.33,-1.695],[.323,1.33,-1.695],6)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  const mesh = new T.Mesh(geometry,new T.MeshLambertMaterial({map:surfaces(),vertexColors:true,side:T.DoubleSide}))
  // Ground contact already lives in the farm shadow batch. Avoid redrawing
  // this static yard detail when the moving shadow camera passes the barn.
  mesh.material.userData.castShadow = false
  mesh.name = 'Sæból · parked tractor'
  p.kit.add(ranged(mesh,190))
}
