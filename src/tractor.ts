import { aheadSteps } from './ahead'
import { paintBrand } from './brand-badge'
import { plateRim, vehicleCanvas, vehicleDetail } from './vehicle-detail'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { addGround } from './body-ground'
import { finishPanels } from './vehicle-finish'
import { makeExhaust } from './exhaust'
import { makeWheel, setWheelSpeed } from './wheel'
import { tractorMarkings } from './tractor-markings'
import { SprungBody, springsFor, springsOf } from './sprung-body'
import { Suspension } from './suspension'
import { drain, type Steps } from './steps'
import { paintWord } from './wordmark'
import { paintPlate } from './plates'
import { repaintable } from './plate-repaint'
import { tractorCab, wornPaint } from './tractor-cab'
import { tractorCabStyle } from './parts'
import { tractorSeats } from './tractor-seat'
import { tractorDriver } from './tractor-driver'
import { curvedGuard, guardFinish, guardLip } from './tractor-guards'
import { guideUV, horseshoe, lensSteps, lensUV, makeBeacon, tailLenses } from './tractor-lights'
import { linkage, turned } from './tractor-linkage'
import { modelledTractor, type ModelledTractor } from './tractor-coach'
import { coachOf } from './coachwork'
import { farmWheel, type FarmWheel } from './farm-wheel'
import { Surroundings } from './surroundings'
import type { Car, Tune, Vehicle, VehicleModel } from './types'

type Point = [number, number, number]
const sides = [-1, 1] as const
const halfPi = Math.PI / 2

// The distant grid samples these in triangle order to preserve the
// weight of each collapsed normal when a corner belongs to several faces.
export const indexedCoachwork = new WeakSet<T.BufferGeometry>()

// Bake fittings into their finish, leaving just the axles and exhaust effects movable.
export class Coachwork {
  private batches = new Map<T.Material, T.BufferGeometry[]>()

  add(finish: T.Material, shape: T.BufferGeometry) {
    if (!this.batches.has(finish)) this.batches.set(finish, [])
    if (finish.vertexColors && !shape.hasAttribute('color')) {
      const rgb=new Float32Array(shape.getAttribute('position').count*3)
      shape.setAttribute('color',new T.BufferAttribute(rgb.fill(1),3))
    }
    // Keep one corner per pane in the tinted cab, including its diagonal.
    this.batches.get(finish)!.push(shape.index && finish.name==='Polarized glass' ? shape.toNonIndexed() : shape)
  }

  box(finish: T.Material, size: Point, center: Point, radius = 0, pitch = 0) {
    const geometry = radius ? new RoundedBoxGeometry(...size, 1, radius) : new T.BoxGeometry(...size)
    this.add(finish, geometry.rotateX(pitch).translate(...center))
  }

  bar(finish: T.Material, r: number, start: Point, end: Point, segments = 10) {
    const a = new T.Vector3(...start), b = new T.Vector3(...end)
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    const facets = r >= .04 ? vehicleDetail(segments, segments + 4, segments + 10) : segments
    const shape = new T.CylinderGeometry(r, r, a.distanceTo(b), facets)
    const center = a.lerp(b, .5)
    this.add(finish, shape.applyQuaternion(rotation).translate(center.x, center.y, center.z))
  }

  pipe(finish: T.Material, r: number, ...points: Point[]) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    this.add(finish, new T.TubeGeometry(curve, points.length * vehicleDetail(3, 4, 5), r, vehicleDetail(8, 10, 12)))
  }

  // A heat stain along the eight swept stacks. Shadows at the welds and
  // the polished rim are baked into the existing steel pass.
  header(finish:T.Material, ...points:Point[]) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const bands=[0x463d38,0x664129,0x764132,0x5d4478,0x47538b,0x7685ab,0x816448,
      0xb4a182,0xffffff,0xffffff,0xdbe2ff,0xf6e7c8,0xf5dbb5,0x786887,0x4763a0,0x1d2540,0xfafafa]
    const facets=vehicleDetail(10,14,20)
    const tube=new T.TubeGeometry(curve,bands.length-1,.065,facets)
    const colors:number[]=[], pigment=new T.Color(), steel=new T.Color(0xffffff)
    for(const tint of bands) {
      pigment.setHex(tint).lerp(steel,.058)
      for(let j=0; j<=facets; j++) colors.push(pigment.r,pigment.g,pigment.b)
    }
    tube.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    this.add(finish,tube)
  }

  // Extrude a side elevation along X. Points are (Z, Y) in the vehicle frame.
  profile(finish: T.Material, x: number, width: number, points: [number, number][]) {
    const shape = new T.Shape(points.map(([z,y]) => new T.Vector2(-z,y)))
    const geometry = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
    this.add(finish, geometry.rotateY(halfPi).translate(x - width/2, 0, 0))
  }

  finish(group: T.Group) { drain(this.finishSteps(group)) }
  *finishSteps(group: T.Group): Steps<void> {
    for (const [material, parts] of this.batches) {
      yield
      // Preserve the rings shared by successive sections of tube, spoked
      // fittings and rolled guards, in both the colour and shadow passes.
      // Rounded boxes and extrusions arrive as triangle lists. Only those
      // mixed into an indexed batch need a sequential index of their own.
      if (parts.some(part => part.index)) {
        for (const part of parts) if (!part.index) {
          part.setIndex(Array.from({length:part.attributes.position.count}, (_,i) => i))
        }
      }
      const mesh = new T.Mesh(mergeGeometries(parts), material)
      if (mesh.geometry.index) indexedCoachwork.add(mesh.geometry)
      mesh.name = material.name
      mesh.castShadow = mesh.receiveShadow = material instanceof T.MeshStandardMaterial && !material.transparent
      group.add(mesh)
    }
  }
}

// One locally typeset atlas for both flanks, wing, registration and race numbers.
export function lettering(car: Car): T.MeshBasicMaterial {
  const material = new T.MeshBasicMaterial({name:'Enamel lettering', color:0xedede3, alphaTest:.45})
  if (typeof document === 'undefined') return material
  const { canvas: atlas, ctx: context } = vehicleCanvas(1024, 512)
  const ctx = context!
  const ink = '#0a101c', bone = '#fffbee', scarlet = '#f31d26'
  function text(value:string, x:number, y:number, size:number, color:string, width:number) {
    ctx.fillStyle = color
    ctx.font = 'italic 1000 ' + size + 'px Arial, sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(value,x,y,width)
  }
  ctx.fillStyle = bone
  ctx.fillRect(0,0,1024,512)
  text('MASSEY  FERGUSON',20,67,100,ink,788)
  ctx.fillStyle = ink
  ctx.fillRect(824,0,200,128)
  text('135',844,68,106,bone,161)
  paintPlate(ctx,car.id,0,128,512,128)
  ctx.fillStyle = ink
  ctx.fillRect(512,128,512,128)
  paintWord(ctx,'INGJALDSSANDUR',535,155,466,75,bone)
  ctx.fillStyle = ink
  ctx.fillRect(0,256,1024,256)
  // Reserve the upper half of the number tile for the radiator and rear hub.
  ctx.save()
  ctx.translate(0,256)
  ctx.scale(1,.5)
  text('135',22,395,240,bone,439)
  ctx.restore()
  ctx.clearRect(104,261,296,124)
  paintBrand(ctx,car,168,269,168,107)
  text((car.model.split(' ').pop() ?? '').toUpperCase(),530,370,128,bone,454)
  ctx.fillStyle = scarlet
  ctx.fillRect(528,446,450,24)
  material.map = repaintable(new T.CanvasTexture(atlas),()=>lettering(car).map)
  material.map.colorSpace = T.SRGBColorSpace
  material.map.anisotropy = 4
  return material
}

function halo() {
  const rgba = new Uint8Array(32*32*4)
  for (let i = 0; i < 1024; i++) {
    const distance = Math.hypot(i % 32 - 15.5, Math.floor(i/32) - 15.5) / 16
    rgba.set([255,255,255,255 * Math.max(0, 1-distance) ** 2], 4*i)
  }
  const map = new T.DataTexture(rgba, 32, 32)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export const makeTractor = (car: Car, tune: Tune): VehicleModel => drain(tractorSteps(car, tune))

/** The same build with a pause every few fittings. */
export function* tractorSteps(car: Car, tune: Tune): Steps<VehicleModel> {
  const rally = car.id === 'massey-rally'
  const rod = car.id === 'massey-rod'
  const puller = car.id === 'massey-super'
  const max = car.id === 'massey-max'
  const legacy = !(rally || rod || puller || max)
  const retro = tractorCabStyle(car,tune.cab) === 'retro'
  const root = new T.Group(), body = new T.Group(), build = new Coachwork()
  root.name = car.make + ' ' + car.model
  body.name = 'Sprung chassis'
  root.add(body)
  const paint = new T.MeshStandardMaterial({
    name:'Coach enamel', color:car.paint, emissive:car.paint, emissiveIntensity:.18, metalness:.32, roughness:.23
  })
  const accent = new T.MeshStandardMaterial({
    name:'Pinstripes', color:tune.accent, emissive:tune.accent, emissiveIntensity:.4, metalness:.21, roughness:.24
  })
  const chrome = new T.MeshStandardMaterial({name:'Polished steel', vertexColors:true, color:0xe0e7ee, metalness:.8, roughness:.18})
  const steel = new T.MeshStandardMaterial({name:'Cast iron', color:0x545c65, metalness:.58, roughness:.42})
  const black = new T.MeshStandardMaterial({name:'Graphite', color:0x171a21, metalness:.28, roughness:.44})
  const cream = new T.MeshStandardMaterial({name:'Ivory', color:0xfff8e4, metalness:.13, roughness:.29})
  const lamp = (name:string, color:number) => new T.MeshBasicMaterial({name,color,toneMapped:false})
  const light = lamp('Headlights',0xe2faff), amber = lamp('Markers',0xff8a1f)
  // The light source sits behind fluted glass. Allow it to be brighter
  // than the output so the red core survives filtering in the chase view.
  const cold = new T.Color(0xff4132).multiplyScalar(1.48)
  const hot = new T.Color(0xffb97b).multiplyScalar(1.53)
  const tail = lamp('Brake lights',0xffffff)
  tail.color.copy(cold)
  yield* aheadSteps('prints', lensSteps(), 'lenses of the tractor')
  tail.map = amber.map = light.map = tailLenses()
  let heat = 0
  let beacon:ReturnType<typeof makeBeacon> | undefined
  yield
  const text = lettering(car)
  yield
  const haloMap = halo()
  const glow = (name:string,color:number,opacity:number) => new T.MeshBasicMaterial({
    name,color,map:haloMap,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
  })
  const redGlow = glow('Brake glow',0xff1122,.5), whiteGlow = glow('Headlight glow',0x95deff,.53)
  const box = build.box.bind(build), bar = build.bar.bind(build), pipe = build.pipe.bind(build)
  function strip(finish:T.Material, size:Point, center:Point, radius=0) {
    const lens=radius ? new RoundedBoxGeometry(...size,1,radius) : new T.BoxGeometry(...size)
    const project=finish===tail ? guideUV : lensUV
    build.add(finish,project(lens,size[0],size[1]).translate(...center))
  }
  function badge(row:number, col:number, w:number, h:number, at:Point, yaw=0, pitch=0, panel=build) {
    const plane = new T.PlaneGeometry(w,h)
    const uv = plane.getAttribute('uv')
    for (let i=0; i<4; i++) {
      const v = row===2 && col===0 ? uv.getY(i)*.235 : 1-(row+(1-uv.getY(i))*(row===2 ? 2 : 1))*.25
      uv.setXY(i, (col+uv.getX(i))*(row===0 ? 1 : .5), v)
    }
    panel.add(text, plane.rotateY(yaw).rotateX(pitch).translate(...at))
  }
  function beams(material:T.Material, w:number, h:number, where:Point, front=false) {
    build.add(material, new T.PlaneGeometry(w,h).rotateY(front ? Math.PI : 0).translate(...where))
  }
  function headlight(x:number,y:number,z:number,r:number, warm=false) {
    bar(black,r*1.18,[x,y,z+.16],[x,y,z+.025],16)
    bar(chrome,r*1.08,[x,y,z+.05],[x,y,z],20)
    const lens=new T.CylinderGeometry(r*.87,r*.87,.019,vehicleDetail(20,24,30)).rotateX(halfPi)
    build.add(warm ? amber : light,lensUV(lens,r*1.74,r*1.74,true).translate(x,y,z-.0095))
    if (!warm) beams(whiteGlow,6*r,5*r,[x,y,z-.03],true)
  }

  const rearR = rod ? .76 : puller ? 1.01 : max ? .86 : .92
  const frontR = rod ? .405 : puller ? .39 : max ? .49 : rally ? .615 : .52
  const rearW = puller || max || rod ? .69 : .55
  const frontW = puller ? .21 : rod || max ? .44 : .33
  const rearX = 1.265 - rearW/2, rearZ = puller ? 1.1 : 1.18
  const frontZ = puller ? -1.77 : rod ? -1.652 : -1.43
  const wheels: {wheel:T.Group, pivot:T.Group, radius:number, front:boolean, roll?:FarmWheel}[] = []
  yield
  if (tune.tyres === 'slick') root.userData.slick = true
  else tractorMarkings()
  for (const s of sides) {
    for (const front of [true,false]) {
      yield
      const pivot = new T.Group(), radius = front ? frontR : rearR
      const width = front ? frontW : rearW
      const broad = !front || !(rod || max || puller)
      const axle = !broad && (tune.rim === 'mesh' || tune.rim === 'rally') ? 'front' : undefined
      const wheel = makeWheel(radius,width,tune.accent,s,broad,axle,car.id,tune)
      pivot.position.set(s * (front ? .84 : rearX), radius, front ? frontZ : rearZ)
      pivot.name = front ? 'Steering knuckle' : 'Rear spindle'
      pivot.add(wheel)
      root.add(pivot)
      yield
      wheels.push({wheel,pivot,radius,front,roll:farmWheel(wheel,s,front,car.id,tune,car.paint)})
    }
  }
  const axles=addGround(root,1.47,3.41,tune,
    {x:.84,z:frontZ,width:frontW,radius:frontR},
    {x:rearX,z:rearZ,width:rearW,radius:rearR})

  const top = rod ? 1.32 : max ? 1.49 : 1.65
  const nose = puller ? -1.86 : -2.03
  const deck = rearR+.514
  const guardR = rearR+.112, tailZ = rearZ+guardR*.807, tailY = rearR+guardR*.596
  const guard = { radius:guardR, start:rod ? -.54 : puller ? -.79 : -1.228,
    width:rearW+.072, axle:rearZ, centre:rearX, height:rearR }
  const exhaustY = rearR+.060, exhaustX = .439
  const exhaustR = max ? .154 : tune.kit==='turbo' ? .134 : .104
  const seatHeight=rod?1.051:rally?1.385:max?1.158:1.339
  yield
  const vinyl = guardFinish(car,tune,guard)
  let driver: ReturnType<typeof tractorDriver> | undefined
  // A body from Blender (src/tractor-coach.ts) brings all of this along.
  const coach = coachOf(car.id)
  function* plainBody():Steps<void> {
    // Frame rails, transaxle and the exposed engine under the narrow 135 bonnet.
    bar(steel,.133,[-rearX,rearR,rearZ],[rearX,rearR,rearZ])
    bar(black,.079,[-.85,frontR,frontZ],[.85,frontR,frontZ])
    box(steel,[.64,.56,.92],[0,rearR,1.14],.09)
    yield
    const hoodLength = .16-nose, mid = nose + hoodLength/2
    box(black,[.57,.31,3.72],[0,frontR+.115,-.16],.04)
    box(steel,[.65,.65,1.69],[0,top-.75,-.84],.07)
    box(paint,[.94,.58,hoodLength],[0,top-.29,mid],.087)
    box(paint,[.913,.87,.34],[0,top-.545,nose+.17],.065)
    box(black,[.76,.81,.085],[0,top-.544,nose-.013],.039)
    for (let i=-8; i<=8; i++) {
      box(steel,[.015,.7,.038],[.04*i,top-.547,nose-.063])
    }
    for (const y of [.168,.76,.919]) box(chrome,[.737,.03,.04],[0,top-y,nose-.065])
    box(chrome,[.037,.751,.032],[0,top-.54,nose-.087])
    function crest(y:number,z:number,w:number) {
      const plane = new T.PlaneGeometry(w,w*.65)
      const uv = plane.getAttribute('uv')
      for (let i=0; i<4; i++) uv.setXY(i,(168+168*uv.getX(i))/1024,1-(376-107*uv.getY(i))/512)
      build.add(text, plane.rotateY(z<0 ? Math.PI : 0).translate(0,y,z))
    }
    box(black,[.372,.255,.05],[0,top-.31,nose-.12],.02)
    crest(top-.31,nose-.15,.369)
    box(black,[.24,.014,hoodLength-.15],[0,top,mid])
    for (const s of sides) {
      yield
      const x = .476*s
      box(accent,[.025,.015,hoodLength-.15],[.16*s,top,mid])
      badge(0,0,hoodLength-.18,.205,[x,top-.221,mid],s*halfPi)
      box(accent,[.019,.027,hoodLength-.18],[x,top-.352,mid])
      box(black,[.035,.153,.72],[x,top-.463,nose+.488])
      for (let i=0; i<9; i++) box(steel,[.024,.146,.027],[.505*s,top-.466,nose+.201+i*.071],0,.2)
      box(steel,[.25,.062,.134],[.508*s,top-.489,nose+.08])
      headlight(.592*s,top-.486,nose-.085,.118)
      bar(steel,.052,[.25*s,frontR,frontZ],[.287*s,top-.65,-.51])
      bar(chrome,.023,[.77*s,frontR+.06,frontZ],[.23*s,frontR+.13,frontZ+.3])
      for (let i=0; i<4; i++) {
        const z = -1.3 + .223*i
        pipe(chrome,.044,[.28*s,top-.646,z],[.405*s,top-.696,z],[.428*s,top-.88,z+.056],[.407*s,top-.901,z+.172])
      }
      bar(steel,.071,[.404*s,top-.913,-1.18],[.404*s,top-.913,-.27])
      box(black,[.32,.059,.56],[.5*s,.625,.025])
      box(chrome,[.038,.053,.56],[.658*s,.626,.025])
      for (let i=0; i<6; i++) box(steel,[.255,.022,.026],[.492*s,.66,-.186+i*.081])
    }

    // The puller carries a long ballast sled. The two low chassis get splitters.
    yield
    const bumperY = frontR+.064
    const tip = puller ? -2.334 : -2.31
    box(steel,[.732,.15,.416],[0,bumperY,tip+.22],.03)
    if (max || rod) {
      box(paint,[1.31,.19,.216],[0,.34,-2.17],.049)
      box(black,[1.55,.067,.25],[0,.239,-2.221],.023)
      box(accent,[1.51,.018,.033],[0,.24,-2.349])
      for (const s of sides) {
        bar(chrome,.017,[.688*s,.27,-2.301],[.35*s,.65,-2.059])
        box(black,[.307,.102,.072],[.408*s,.341,-2.274])
        strip(light,[.25,.026,.014],[.408*s,.353,-2.315])
      }
    } else {
      for (let i=-4; i<=4; i++) box(i===0 ? paint : black,[.082,.283,.319],[i*.089,bumperY,tip+.162],.024)
      bar(chrome,.026,[-.41,bumperY+.028,tip+.039],[.41,bumperY+.028,tip+.039])
    }
    if (rally || tune.kit === 'rally') {
      const y = top-.72
      pipe(steel,.045,[-.43,bumperY,tip+.101],[-.53,y+.065,tip+.101],[-.391,y+.137,tip+.101],
        [.391,y+.137,tip+.101],[.53,y+.065,tip+.101],[.43,bumperY,tip+.101])
      for (const x of [-.326,-.107,.107,.326]) headlight(x,y,tip,.087,Math.abs(x)>.2)
    }

    // Upright silencer, chopped side pipes, or eight individual pulling headers.
    for (const s of sides) {
      yield
      if (puller || rod) {
        for (let i=0; i<4; i++) {
          const z=-1.23+i*.22, y=top+(puller ? .57 : .06)+i*.072
          build.header(chrome,[.417*s,top-.89,z],[.568*s,top-.856,z],[.699*s,top-.366,z+.01],[.748*s,y,z+.117])
          bar(black,.052,[.748*s,y-.021,z+.117],[.748*s,y+.002,z+.117],12)
        }
      } else if (s===-1 || max || tune.kit==='turbo') {
        const y=max ? 2.32 : 2.52, z=-.431
        pipe(steel,.062,[.4*s,top-.91,z],[.562*s,top-.78,z],[.56*s,top-.44,z])
        bar(chrome,.071,[.56*s,top-.46,z],[.56*s,y,z],14)
        bar(black,.115,[.56*s,top-.28,z],[.56*s,y-.27,z],16)
        for (const height of [top-.212,top+.052,y-.344]) {
          bar(chrome,.119,[.56*s,height,z],[.56*s,height+.04,z],16)
        }
        bar(chrome,.081,[.56*s,y-.082,z],[.56*s,y+.047,z+.075],16)
        bar(black,.065,[.56*s,y+.036,z+.069],[.56*s,y+.048,z+.076],16)
      } else {
        bar(black,.044,[.322,top-.07,-.34],[.322,top+.237,-.34])
        bar(chrome,.083,[.322,top+.198,-.34],[.322,top+.294,-.34])
        bar(black,.092,[.322,top+.291,-.34],[.322,top+.326,-.34])
      }
    }
    yield
    if (puller || max || tune.kit==='turbo') {
      const height = (puller ? .39 : .17) + (tune.kit==='turbo' ? .075 : 0)
      box(steel,[.494,height,.728],[0,top+height*.5,-.969],.041)
      for (let i=0; i<7; i++) box(chrome,[.522,height*.86,.033],[0,top+height*.5,-1.242+i*.091])
      box(puller ? chrome : paint,[.723,.294,.78],[0,top+height+.137,-1.055],.09)
      for (const x of [-.204,0,.204]) {
        const y=top+height+.143
        bar(chrome,.103,[x,y,-1.386],[x,y,-1.526],16)
        bar(black,.084,[x,y,-1.506],[x,y,-1.531],16)
        box(tune.kit==='turbo' ? accent : paint,[.157,.026,.013],[x,y,-1.537],.005)
      }
    } else if (rod) {
      for (const s of sides) for (let i=0; i<4; i++) {
        const x=.152*s, z=-1.267+i*.224
        bar(chrome,.061,[x,top,z],[x,top+.23,z])
        bar(chrome,.086,[x,top+.204,z],[x,top+.261,z],14)
        bar(black,.071,[x,top+.26,z],[x,top+.263,z],14)
      }
    } else {
      bar(chrome,.079,[0,top,-1.73],[0,top+.04,-1.73],16)
    }

    // Bent sheet metal wheel guards follow the rear tire with a rolled outer lip.
    const sector = guardLip(guard)
    for (const s of sides) {
      yield
      build.add(vinyl,curvedGuard(guard,s))
      build.profile(legacy ? chrome : black,s*1.305,.044,sector)
      if (max || rally || tune.kit==='rally') {
        box(black,[rearW+.064,.418,.082],[rearX*s,tailY-.179,tailZ+.055],.027)
        box(paint,[rearW+.055,.071,.1],[rearX*s,tailY-.35,tailZ+.053])
        if (tune.kit==='rally' && !max) badge(2,0,.274,.132,[rearX*s,tailY-.222,tailZ+.102])
      }
      const x = rearX*s
      bar(steel,.034,[s*.242,rearR,1.018],[s*.51,rearR+guardR-.03,1.068])
      bar(steel,.036,[s*.484,rearR+guardR-.05,1.068],[x,rearR+guardR-.05,1.068])
      if (legacy || rod) {
        // The Heritage has a separate amber marker. Lowboy gets staggered
        // twin bulls-eyes with a dark centre floating inside each hot ring.
        box(paint,[rearW+.05,.206,.136],[x,tailY,tailZ],.056)
        for (const side of sides) {
          const cx = x+side*s*(rod ? .16 : .13)
          const r = rod ? (side<0 ? .138 : .161) : (side<0 ? .143 : .108)
          const facets=vehicleDetail(16,22,28)
          const bezel=turned(cx,tailY,[
            [r,.028],[r,.099],[r*.947,.117],[r*.866,.121],[r*.82,.111]
          ],facets)
          build.add(chrome,bezel.translate(0,0,tailZ))
          // Stand the annular guide proud of the reflector. Lowboy's core
          // drops away into the centre cap, Heritage has a lit convex centre.
          const lens=turned(0,0,[
            [r*.884,.105],[r*.88,.121],[r*.733,.145],[r*.604,.15],
            [r*.475,rod ? .137 : .146],[0,rod ? .135 : .149]
          ],facets)
          build.add(!rod && side>0 ? amber : tail,
            lensUV(lens,r*1.768,r*1.768,true).translate(cx,tailY,tailZ))
          if (rod) {
            bar(black,r*.438,[cx,tailY,tailZ+.136],[cx,tailY,tailZ+.151],14)
            bar(chrome,r*.196,[cx,tailY,tailZ+.148],[cx,tailY,tailZ+.155],10)
          }
        }
      } else if (max) {
        box(black,[rearW+.069,.175,.14],[x,tailY,tailZ+.009],.044)
        // Paired blade lights end in a single bright outside return.
        for (const y of [-.049,.049]) strip(tail,[rearW+.012,.067,.052],[x,tailY+y,tailZ+.074],.012)
        strip(tail,[.061,.14,.027],[x+.329*s,tailY,tailZ+.089])
        box(chrome,[rearW+.019,.015,.071],[x,tailY+.092,tailZ+.064])
        for (let i=0;i<3;i++) {
          box(steel,[.5,.022,.104],[x,tailY-.15-i*.066,tailZ+.106],0,.385)
          box(chrome,[.5,.012,.018],[x,tailY-.167-i*.066,tailZ+.153],0,.385)
        }
        // Flush outer fixings and a black separation between each LED segment.
        for (const edge of sides) {
          const post=x+edge*.288
          for (const dy of [-.14,-.284]) bar(chrome,.016,[post,tailY+dy,tailZ+.085],[post,tailY+dy,tailZ+.11],6)
          for (const dx of [.114,.233]) box(black,[.014,.166,.012],[x+edge*dx,tailY,tailZ+.103])
        }
      } else if (puller) {
        // Three rising stacks on the pulling machine. The individual hoods
        // and raked light blades leave daylight beneath the outer pair.
        for (let i=0;i<3;i++) {
          const cx=x+(i-1)*s*.23, y=tailY+(i-1)*.064
          // The inner pod sits lower, directly over the top of a passing lug.
          box(black,[.228,.269,.088],[cx,y,tailZ+.045],.033)
          box(chrome,[.206,.024,.13],[cx,y+.127,tailZ+.055])
          if (i===2) strip(amber,[.128,.023,.024],[cx,y+.102,tailZ+.111])
          build.add(tail,horseshoe().translate(cx,y,tailZ+.084))
        }
      } else {
        box(black,[rearW+.05,.205,.127],[x,tailY,tailZ+.016],.049)
        box(chrome,[rearW+.007,.156,.052],[x,tailY,tailZ+.079],.021)
        box(black,[rearW-.011,.138,.055],[x,tailY,tailZ+.087],.018)
        for (let j=0; j<3; j++) {
          const dx = j*rearW*.21 - rearW*.30
          strip(tail,[rearW*.185,.119,.052],[x+dx*s,tailY,tailZ+.114],.019)
        }
        strip(amber,[rearW*.17,.119,.046],[x+s*rearW*.317,tailY,tailZ+.114],.015)
        // Fjall's work lamps have a cage below the weather hood and two
        // ivory ribbed kick plates on the hanging rubber flaps.
        box(cream,[rearW+.036,.03,.132],[x,tailY+.097,tailZ+.088])
        for (const edge of sides) {
          box(steel,[.041,.189,.09],[x+edge*.271,tailY,tailZ+.104])
          box(chrome,[.021,.164,.028],[x+edge*.271,tailY,tailZ+.141])
        }
        if (tune.kit!=='rally') for(const edge of sides) {
          const rib=new T.BoxGeometry(.266,.048,.027).rotateZ(edge*.38)
          build.add(cream,rib.translate(x+edge*.12,tailY-.222,tailZ+.102))
        }
      }
      beams(redGlow,rod || puller || max ? .914 : .763,.62,[x-.053*s,tailY,tailZ+.158])
    }

    // Rear differential, hydraulic links, registration, exhausts and towing eye.
    yield
    box(paint,[1.079,.435,.411],[0,deck-.154,1.535],.05)
    box(black,[.978,.231,.122],[0,deck-.146,1.754],.026)
    badge(1,0,.75,.181,[0,deck-.146,1.82])
    plateRim(deck-.146,1.82,.75,.181,(a,b,n)=>bar(chrome,.0025,a,b,n))
    box(black,[.81,.084,.106],[0,deck+.041,1.724],.029)
    strip(tail,[.727,.052,.045],[0,deck+.044,1.769],.015)
    if (tune.kit!=='turbo') for (const s of sides) {
      box(chrome,[.053,.134,.044],[s*.433,deck-.146,1.807],.015)
      for(const dy of [-.044,.044]) bar(steel,.014,[s*.433,deck-.146+dy,1.822],[s*.433,deck-.146+dy,1.841],6)
    }
    linkage(build,{paint,accent,steel,chrome,black},rearR,max || puller)
    crest(rearR-.049,2.084,.27)
    // Keep the cans inboard of the inside sidewalls. Redline's big tips
    // flare only after the tyre ends, Superstock's sit between taller tyres.
    const room = rearX-rearW/2-exhaustX-.001
    for (const s of sides) {
      yield
      const x = exhaustX*s, r = exhaustR
      // Leave a step under the steel collar even on the widest cans. Equal
      // radii on cylinders of different facet counts interleave at the seam.
      bar(black,Math.min(room-.004,r*1.21),[x,exhaustY,1.39],[x,exhaustY,1.998],18)
      // Turn the metal lip back into the pipe. A recessed throat catches
      // the rim light even when the afterburner is off.
      const neck=Math.min(room-.007,r*.99), lip=puller ? Math.min(room,r*1.035) : r*1.035
      build.add(chrome,turned(x,exhaustY,[
        [neck,1.993],[neck,2.051],[r,2.073],[lip,2.084],[lip-.0003,2.095],
        [.984*r,2.102],[.901*r,2.102],[.88*r,2.089],[.872*r,2.062]
      ],24))
      bar(black,r*.879,[x,exhaustY,2.061],[x,exhaustY,2.067],24)
      bar(steel,Math.min(room,r*1.12),[x,exhaustY,1.985],[x,exhaustY,2.014],20)
      if (tune.kit==='turbo') {
        // Keep the clamp open. A capped cylinder would paint over the bore
        // when viewed from the race camera with the turbo kit fitted.
        const clamp=puller ? Math.min(room,r*1.08) : r*1.08
        build.add(accent,turned(x,exhaustY,[
          [neck,2.051],[clamp,2.057],[clamp,2.075],[.997*r,2.079]
        ],24))
        bar(chrome,.082,[s*.469,deck-.256,1.809],[s*.469,deck-.033,1.809],12)
        bar(accent,.086,[s*.469,deck-.21,1.809],[s*.469,deck-.107,1.809],12)
      }
    }
    if (max) {
      box(black,[1.12,.117,.684],[0,.306,1.888],.031)
      for (let i=-3; i<=3; i++) {
        // Drop the centre vane below the bottom of the towing eye.
        const top=i===0 ? .403 : .515
        build.profile(i%3 ? black : paint,i*.172,.038,[[1.574,.256],[2.229,.245],[2.229,top],[1.61,.37]])
        const foot=.2535, edge=top-.0345
        box(i%3 ? steel : accent,[.036,edge-foot,.023],[i*.172,(edge+foot)/2,2.231])
      }
    } else if (puller) {
      // The long frame stops below the drawbar. Fold a shoe around the
      // bottom of each rail so the bare end is visible below the tow eye.
      for (const s of sides) {
        build.profile(steel,s*.232,.103,[[1.38,.3],[1.773,.3],[1.849,.398],
          [1.849,.558],[1.689,.573],[1.67,.369],[1.38,.365]])
        bar(chrome,.034,[s*.232,.461,1.845],[s*.232,.461,1.869],6)
      }
      box(paint,[.388,.053,.075],[0,.379,1.788],.014)
    }

    yield
    if (rally || max) {
      // The winter cab has upright glass and a cream sun visor. The track cab
      // uses a raked screen and short red roof over a tapering rear quarter.
      const roof = rally ? 2.685 : 2.217, wind = rally ? .159 : .542, back = rally ? 1.512 : 1.269
      if (retro) {
        box(black,[.552,.536,.13],[0,seatHeight+.26,1.11],.062,.1)
        bar(black,.044,[0,top-.11,.084],[0,seatHeight+.4,.414])
      }
      const base = top-.27
      box(paint,[1.108,.566,1.617],[0,base-.164,.814],.068)
      if(retro) box(black,[1.037,.026,1.394],[0,base+.126,.816],.009)
      if (retro) {
        wornPaint(paint,max,top,roof+.127,.551)
        // The two dark-tinted racers need visible drivers only with open cabs.
        const eye=seatHeight+.738
        box(steel,[.472,.58,.337],[0,seatHeight+.235,.843],.106)
        bar(black,.111,[0,eye-.26,.819],[0,eye-.15,.819])
        driver=tractorDriver(body,eye,paint.color.getHex())
      } else {
        const glass = new T.MeshStandardMaterial({
          name:'Polarized glass', color:0x223147, metalness:.62, roughness:.1
        })
        build.profile(glass,0,1.096,[[.018,base],[wind,roof],[back,roof],[1.587,base]])
      }
      box(black,[1.255,.095,back-wind+.274],[0,roof,(wind+back)/2],.045)
      box(rally ? cream : paint,[1.338,.122,back-wind+.37],[0,roof+.066,(wind+back)/2],.051)
      box(black,[.342,.014,back-wind+.259],[0,roof+.127,(wind+back)/2])
      box(black,[.784,.19,.085],[0,roof-.128,back+.072],.015)
      badge(2,1,.754,.174,[0,roof-.134,back+.118])
      if (max) for (let i=0;i<4;i++) {
        box(black,[.973,.032,.176],[0,roof-.272-.125*i,back+.153+.042*i],0,-.274)
      }
      for (const s of sides) {
        yield
        const x = .551*s
        bar(paint,.063,[x,base,.016],[x,roof,wind])
        // The track cab uses flat-section steel over the wider rear tyres.
        // Its rear post and sill stay just inside the sidewall at x = .575.
        if (max) build.profile(paint,s*.54,.06,[[1.531,base],[1.651,base],[back+.06,roof],[back-.06,roof]])
        else bar(paint,.061,[x,base,1.59],[x,roof,back])
        const pillar=max ? s*.534 : x
        bar(black,.036,[pillar,base,1.086],[pillar,roof,1.069])
        bar(steel,.025,[x,roof-.239,wind],[s*.741,roof-.278,wind-.115])
        box(black,[.127,.21,.08],[s*.756,roof-.313,wind-.12],.034)
        box(chrome,[.108,.19,.02],[s*.756,roof-.313,wind-.074],.01)
        box(paint,[.053,.114,1.55],[max ? s*.544 : x,base+.099,.8])
        bar(steel,.022,[x,base+.034,.24],[x,roof-.018,.624])
        badge(2,0,.364,.171,[s*.589,base+.041,.293],s*halfPi)
        bar(black,.028,[s*.5,deck+.025,1.633],[-s*.5,roof-.06,back+.062])
        strip(tail,[.214,.038,.042],[.456*s,roof-.019,back+.136])
        if (rally) {
          headlight(.438*s,roof+.038,wind-.224,.073)
          headlight(.258*s,roof+.038,wind-.224,.073)
        } else {
          strip(light,[.413,.037,.057],[.299*s,roof-.017,wind-.139])
        }
      }
      if (rally) {
        bar(black,.094,[-.472,roof+.115,1.247],[-.472,roof+.167,1.247])
        bar(chrome,.096,[-.472,roof+.159,1.247],[-.472,roof+.17,1.247],20)
        bar(black,.079,[-.472,roof+.277,1.247],[-.472,roof+.292,1.247],20)
        beacon=makeBeacon(body,haloMap,roof)
        for (const s of sides) {
          bar(black,.025,[s*.511,roof+.174,.201],[s*.511,roof+.174,1.174])
          for (const z of [.24,1.127]) bar(steel,.033,[s*.511,roof+.119,z],[s*.511,roof+.178,z])
        }
        if (tune.kit==='rally') {
          box(black,[1.099,.133,.142],[0,roof+.195,.201],.027)
          for (let i=-4;i<=4;i++) strip(Math.abs(i)===4 ? amber : light,[.09,.071,.033],[i*.117,roof+.199,.124])
          box(paint,[.881,.128,.638],[0,roof+.19,.741],.055)
          for (const x of [-.267,.267]) box(black,[.086,.135,.65],[x,roof+.19,.741],.014)
        }
      }
    } else {
      // Both open and clear-glazed cabs expose the bucket, wheel and visor.
      const eye = rod ? 1.785 : 2.073, seat = eye-.738
      box(black,[.622,.242,.591],[0,seat-.118,.835],.084)
      box(black,[.604,.698,.164],[0,seat+.309,1.116],.074,.13)
      box(paint,[.463,.416,.127],[0,seat+.375,1.219],.057,.13)
      badge(2,0,.387,.181,[0,seat+.39,1.291],0,.13)
      bar(black,.044,[0,top-.11,.084],[0,eye-.33,.414])
      box(steel,[.472,.58,.337],[0,seat+.235,.843],.106)
      bar(black,.111,[0,eye-.26,.819],[0,eye-.15,.819])
      yield
      driver = tractorDriver(body,eye,paint.color.getHex())
      yield
      for (const s of sides) {
        bar(black,.078,[s*.125,seat+.001,.843],[s*.24,seat+.023,.369])
        bar(black,.071,[s*.24,seat+.023,.369],[s*.251,.694,.261])
        // The harness wraps over the rounded shoulders and into the bucket.
        build.profile(paint,s*.117,.056,[
          [.666,eye-.65],[.666,eye-.316],[.673,eye-.275],[.699,eye-.235],
          [.736,eye-.211],[.777,eye-.204],[.868,eye-.204],[.868,eye-.229],
          [.767,eye-.229],[.724,eye-.252],[.695,eye-.29],[.685,eye-.325],[.685,eye-.65]
        ])
        box(black,[.064,.052,.022],[s*.117,eye-.461,.663])
        box(chrome,[.043,.013,.017],[s*.117,eye-.461,.648])
      }
      yield
      tractorCab(build,car,{paint,accent,chrome,steel,black,cream,tail,light,amber},badge,strip,retro)
    }

  }
  if (coach) {
    const eye = rally || max ? seatHeight+.738 : rod ? 1.785 : 2.073
    driver = tractorDriver(body,eye,paint.color.getHex())
    yield
    for (const s of sides) beams(redGlow,rod || puller || max ? .914 : .763,.62,[rearX*s-.053*s,tailY,tailZ+.158])
    for (const s of sides) beams(whiteGlow,6*.118,5*.118,[.592*s,top-.486,nose-.125],true)
    if (rally) beacon = makeBeacon(body,haloMap,2.685)
  } else yield* plainBody()

  // The view from the seat starts here. The low glass line of the two closed cabs lies behind the bonnet.
  tractorSeats.set(body,rally || max
    ? {eye:seatHeight+.738,hood:top,belt:top+.06,brow:(rally?2.685:2.217)-.06,width:.551,post:rally?.053:.193,wind:rally?.152:.510,back:rally?1.516:1.288,rear:rally?1.57:1.482,glazed:!retro}
    : {eye:rod?1.785:2.073,hood:top,belt:rod?1.318:puller?1.627:1.537,brow:rod?2.052:puller?2.385:2.468,width:rod||puller?.49:.54,
      post:.079,wind:rod?.414:puller?.38:.131,back:rod?1.204:puller?1.268:1.429,rear:1.414,glazed:!retro})
  yield
  let flap:T.Group | undefined
  if (coach) {
    if (tune.wing && tune.spoiler !== 'lip') {
      const gt = tune.spoiler === 'gt', h = (rod ? 1.729 : max ? 2.341 : puller ? 2.269 : 2.087) + (gt ? .169 : 0)
      const w = gt ? 2.574 : legacy ? 1.203 : rod ? 1.814 : 2.463, span = w*(legacy ? .23 : max ? .36 : rally ? .19 : .255)
      for (const s of sides) beams(redGlow,span+.16,.26,[s*(w*.5-span*.5-.067),h+.03,2.343])
    }
  } else if (tune.wing && tune.spoiler === 'lip') {
    // A short folded tail between the mudguards, just above the centre lamp.
    // The support bases bed into the cast rear deck on all five chassis.
    const h = deck + .236
    for (const s of sides) {
      build.profile(black,s*.375,.043,[[1.53,deck],[1.709,deck],[1.974,h],[1.875,h]])
      bar(chrome,.014,[s*.375,deck+.038,1.676],[s*.375,h,2.034],6)
      build.profile(paint,s*.496,.03,[[1.783,h-.04],[2.112,h+.015],[2.11,h+.119],[1.813,h+.021]])
    }
    box(black,[.995,.056,.314],[0,h,1.94],.019,-.18)
    box(paint,[.995,.048,.103],[0,h+.045,2.056],.013,-.56)
    box(accent,[1,.019,.022],[0,h+.086,2.092])
    badge(1,1,.556,.106,[0,h+.024,1.905],0,-halfPi-.18)
  } else if (tune.wing) {
    const gt = tune.spoiler === 'gt'
    const h = (rod ? 1.729 : max ? 2.341 : puller ? 2.269 : 2.087) + (gt ? .169 : 0)
    const w = gt ? 2.574 : legacy ? 1.203 : rod ? 1.814 : 2.463
    for (const s of sides) {
      const x=s*.418
      if (gt) {
        build.profile(black,x,.063,[[1.516,deck],[1.715,deck],[1.756,h+.059],[1.91,h+.079],
          [1.951,h-.008],[2.043,h],[1.963,h+.164],[1.684,h+.126]])
        bar(chrome,.021,[x,deck+.011,1.715],[x,h+.083,1.706])
        build.profile(paint,s*w/2,.054,[[1.754,h-.089],[2.289,h-.121],[2.459,h+.326],
          [2.028,h+.331],[1.791,h+.099]])
        for (const z of [1.847,2.239]) bar(chrome,.018,[s*w/2,h+.008,z],[s*(w/2+.037),h+.008,z],6)
      } else {
        build.profile(black,x,.057,[[1.457,deck],[1.722,deck],[2.167,h],[1.975,h]])
        bar(chrome,.019,[x,deck-.062,1.608],[x,h-.034,2.193])
        // Identify the blade from the side too. The Heritage gets a rolled
        // round tip, Lowboy a swept fin and Redline a tall double fence.
        const tip=s*w/2
        if (legacy) {
          build.profile(paint,tip,.049,[[1.751,h-.019],[1.783,h-.071],[2.244,h-.139],
            [2.312,h-.122],[2.36,h-.069],[2.37,h+.04],[2.349,h+.11],
            [2.284,h+.148],[1.88,h+.136],[1.791,h+.091]])
          bar(chrome,.022,[tip,h+.126,1.871],[tip,h+.14,2.292],8)
        } else if (rod) {
          build.profile(paint,tip,.049,[[1.756,h-.06],[2.165,h-.106],[2.402,h-.228],
            [2.345,h+.188],[2.181,h+.147],[1.794,h+.07]])
          build.profile(cream,tip+s*.025,.006,[[2.257,h+.127],[2.317,h+.146],[2.371,h-.176],[2.33,h-.13]])
        } else if (rally) {
          build.profile(cream,tip,.049,[[1.739,h-.054],[2.267,h-.165],[2.375,h-.089],
            [2.375,h+.14],[2.31,h+.198],[1.797,h+.147]])
          bar(steel,.032,[tip,h-.104,2.377],[tip,h+.15,2.377],8)
        } else if (puller) {
          build.profile(paint,tip,.049,[[1.722,h-.084],[2.32,h-.141],[2.425,h+.264],
            [2.201,h+.264],[2.175,h+.19],[1.989,h+.19],[1.958,h+.124],[1.748,h+.095]])
        } else {
          build.profile(paint,tip,.049,[[1.717,h-.092],[2.289,h-.152],[2.383,h-.106],
            [2.491,h+.303],[1.959,h+.304],[1.721,h+.073]])
          build.profile(black,tip+s*.025,.007,[[1.866,h+.182],[2.43,h+.184],
            [2.455,h+.267],[1.958,h+.264]])
        }
      }
      badge(2,0,.297,.128,[s*(w/2+.028),h+.019,2.064],s*halfPi)
      if (max || gt) {
        bar(black,.028,[s*.94,h-.03,2.093],[s*.94,h+.211,2.093])
        bar(steel,.046,[s*.9,h+.211,2.093],[s*.986,h+.211,2.093],12)
        if (!gt) for(const z of [1.86,2.257]) bar(chrome,.016,[s*w/2,h-.049,z],[s*(w/2+.032),h-.049,z],6)
      }
    }
    box(legacy || rally ? cream : black,[w,.076,.48],[0,h,2.052],.033,-.13)
    // Each wing has a distinct trailing edge at chase distance. The
    // Redline air brake still swings on separate bearings above this spar.
    box(accent,[w,.05,.036],[0,h+.055,2.286],.01)
    for (const s of sides) {
      const span=w*(legacy ? .23 : max ? .36 : rally ? .19 : .255)
      const x=s*(w*.5-span*.5-.067)
      box(black,[span+.045,.105,.052],[x,h+.03,2.287],.018)
      strip(tail,[span,.071,.029],[x,h+.03,2.314],.011)
      beams(redGlow,span+.16,.26,[x,h+.03,2.343])
      if (puller) for (let i=0;i<3;i++) {
        box(black,[.038,.083,.025],[x+s*(i-1)*.128,h+.03,2.326])
      }
      if (rally) {
        for (const d of [.161,.269,.377]) {
          const rib=new T.BoxGeometry(.059,.023,.432).rotateX(-.13)
          build.add(paint,rib.translate(s*(w/2-d),h+.042,2.051))
        }
      }
    }
    badge(1,1,.777,.172,[0,h+.046,2.048],0,-halfPi-.13)
    if (gt && !max) {
      box(paint,[w,.063,.317],[0,h+.232,2.191],.029,-.22)
      box(black,[w,.045,.035],[0,h+.263,2.343],.009,-.22)
      badge(2,1,.697,.173,[0,h+.266,2.185],0,-halfPi-.22)
    } else if (max) {
      // The second element pivots about the two bearings above the fixed
      // wing. Leave running clearance inside both sets of tall endplates.
      const blade=new Coachwork()
      const span = w-.08
      blade.box(paint,[span,.068,.323],[0,0,.102],.027)
      blade.box(black,[span,.052,.041],[0,0,.259],.012)
      for (const side of sides) {
        for (const dx of [.087,.17]) blade.box(black,[.042,.071,.275],[side*(span/2-dx),0,.102])
      }
      badge(2,1,.582,.18,[0,.036,.102],0,-halfPi,blade)
      badge(1,1,.845,.202,[0,-.036,.108],0,halfPi,blade)
      flap=new T.Group()
      flap.name='Redline air brake'
      flap.position.set(0,h+.211,2.093)
      flap.rotation.x=-.162
      blade.finish(flap)
      body.add(flap)
    }
  }

  let modelled:ModelledTractor | undefined
  if (coach) {
    const made = new T.Group()
    yield* build.finishSteps(made)
    modelled = yield* modelledTractor(body,made,coach,car,tune,{paint,accent,chrome,steel,black,cream,tail,light,amber,text,guard:vinyl.map},
      {root,radius:frontR,front:wheels.filter(w=>w.front).map(({pivot})=>({pivot,side:Math.sign(pivot.position.x)}))})
    flap = modelled.brake
    if (flap) flap.rotation.x=-.162
    root.userData.lacquer = Surroundings.live
  } else yield* build.finishSteps(body)
  yield
  finishPanels(body)
  const emission = new T.Vector4(0,0,0,0)
  const exhaust = makeExhaust(body, [-exhaustX,exhaustX], exhaustY, 2.104, exhaustR*.79,
    max ? 2.16 : puller ? 1.89 : rod ? 1.71 : rally ? 1.57 : 1.43, emission)
  const suspension = new Suspension(true), springs = new SprungBody(springsFor(car.id))
  springsOf.set(root,springs)
  let lit = false
  const lamps: Vehicle['lamps'] = {
    emission, frame:body, front:[.592,top-.486,nose-.085],
    rear:[rearX-.053,tailY,tailZ+.158], exhaust:[exhaustX,exhaustY,2.223],
    paint:paint.color, halfWidth:1.265, brake:false, boosting:false
  }
  const model: VehicleModel = {
    root, lamps, axles,
    renew() {
      model.resetMotion?.()
      driver?.renew()
    },
    resetMotion() {
      suspension.update(0,0,0,false,false)
      springs.reset(); lit = false
      // A fresh set of tyre marks starts at the first lug on Retry.
      for (const {wheel, radius, roll} of wheels) {
        wheel.rotation.x = 0
        setWheelSpeed(wheel, 0, radius)
        roll?.(0,0)
      }
      beacon?.(0,false)
      modelled?.rest()
      lamps.brake = lamps.boosting = false
      emission.x = heat = 0
      tail.color.copy(cold)
      redGlow.opacity = .385
      exhaust(0,0,0,false)
    },
    update(dt,speed,steer,brake,boost,motion = true,twist = 0,gridRpm,load) {
      const riding = load && motion && gridRpm === undefined ? load : undefined
      if (riding) {
        if (boost && !lit) springs.kick(.5,0,-.12)
        lit = boost
        springs.update(dt,riding)
      }
      driver?.(dt,steer,speed,brake,boost)
      lamps.brake = brake
      lamps.boosting = boost
      if (flap) {
        // A visual servo only. The same braking and grip apply with or
        // without a wing. A zero-time redraw preserves the angle for photos.
        if (speed===0 || !motion) flap.rotation.x=-.162
        else if (dt>0) {
          const extension=T.MathUtils.smoothstep(speed,9,32)
          const target=-.162 + extension*(brake ? -.91 : boost ? .134 : 0)
          flap.rotation.x+=(target-flap.rotation.x)*-Math.expm1(-dt*(brake?13:8))
        }
      }
      for (const {pivot,wheel,radius,front,roll} of wheels) {
        const corner = (front ? 0 : 2) + (pivot.position.x > 0 ? 1 : 0)
        pivot.position.y = radius + (riding ? springs.hub[corner] : pivot.position.x * pivot.position.z > 0 ? twist : -twist)
        // Only the front axle swings, about its middle. The rear one is bolted to the box and leans with it.
        pivot.rotation.z = riding ? front ? (springs.hub[1] - springs.hub[0]) / 1.6 : springs.roll * .35 : 0
        wheel.rotation.x = (wheel.rotation.x - speed*dt/radius) % (2*Math.PI)
        setWheelSpeed(wheel, speed, radius, dt, brake)
        roll?.(dt,speed)
        if (front) pivot.rotation.y = riding ? -riding.lock : -.395*steer
      }
      if (!riding && (dt > 0 || (speed === 0 && gridRpm === undefined))) suspension.update(dt,speed,steer,brake,boost,gridRpm)
      const { pitch, roll, heave } = riding ? springs : suspension
      // Pivot the tall chassis around the frame above the rear axle.
      body.rotation.set(pitch,0,roll)
      body.position.set(1.23*Math.sin(roll),heave,-1.23*Math.sin(pitch))
      beacon?.(dt,motion)
      if (motion) modelled?.move(dt,speed,riding ? -riding.lock : -.395*steer,boost,gridRpm === undefined ? 0 : T.MathUtils.clamp((gridRpm-900)/5000,0,1))
      // Fast LED attack and a short incandescent afterglow on release.
      if (!motion) heat=Number(brake)
      else if (dt>0) heat+=(Number(brake)-heat)*-Math.expm1(-dt*(brake?95:23))
      emission.x = heat
      redGlow.opacity = .385+1.215*heat
      tail.color.lerpColors(cold,hot,heat)
      exhaust(dt,speed,steer,boost,motion)
    }
  }
  return model
}
