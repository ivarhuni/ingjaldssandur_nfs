import * as T from 'three'
import { Craft, coral, gold, ink, sea, snow, tau } from './race-festival-kit'
import { trainingGates, type TrainingLesson } from './training-course'
import { trainingIcon, trainingRim } from './training-icons'
import type { Race } from './race'
import type { SkyLight } from './sky'
import type { Track } from './types'

// The lesson begins before its sign, so both the picture and the physical
// control are in view together. Clear the two starting flags at 22 and 36 m.
export const trainingSigns = trainingGates.map(({lesson,distance}) => ({
  lesson, distance:distance+34,
}))

// A single local print sheet. The circular crops leave a gutter around each
// impression and keep even the distant mip levels off the neighbouring sign.
function printSheet(track:Track) {
  const cells = trainingSigns.map(({lesson,distance}, i) => {
    const icon = trainingIcon(lesson,track.at(distance).curvature<0 ? -1 : 1)
      .replace('<svg ', '<svg x="20" y="20" width="88" height="88" ')
    return `<g transform="translate(${i%4*128} ${Math.floor(i/4)*128})">
      <rect width="128" height="128" fill="#07172b"/>
      <circle cx="64" cy="64" r="58" stroke="#fffde1" stroke-width="5" fill="${trainingRim[lesson]}"/>
      <circle cx="64" cy="64" r="50" fill="#0d2a48"/>
      <path d="M17 48A50 50 0 0 1 110 46Q65 28 17 48" fill="#254867"/>
      <path d="M17 80 38 61 53 77 79 53 91 68 98 63 111 80A50 50 0 0 1 17 80" fill="#06172e"/>
      <path d="M25 28A52 52 0 0 1 68 11" fill="none" stroke="#fffbe1" stroke-width="4" stroke-linecap="round"/>
      ${icon}</g>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">${cells.join('')}</svg>`
  const map = new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg))
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

const height = 4.25, radius = 2.43
function easel() {
  const post = new Craft()
  // A weighted foot and two crossed spruce braces behind the enamel disc.
  post.box(ink,[1.73,1.26,1.42],[0,-.10,-.14])
  post.box(gold,[1.77,.19,1.45],[0,.32,-.14])
  for(const s of [-1,1]) {
    post.bar(0xb36b38,.19,[s*.62,.38,-.15],[s*.43,height,-.15],8)
    post.bar(snow,.20,[s*.59,.72,-.15],[s*.57,1.14,-.15],8)
    post.bar(coral,.20,[s*.57,1.15,-.15],[s*.55,1.54,-.15],8)
    post.bar(0x744020,.14,[s*.55,.82,-.35],[-s*.94,3.3,-.35],8)
  }
  post.bar(ink,radius,[0,height,-.33],[0,height,.1],48)
  post.bar(0xb8c2d0,radius+.03,[0,height,-.24],[0,height,-.12],48)
  return post
}

// A lamb looks over the top of each sign. Its hooves stay on the rim
// as the head tilts. All dimensions are relative to that pivot.
function lamb() {
  const p = new Craft()
  for(const s of [-1,1]) {
    p.puff(ink,[s*1.19,1.02,-.08],[.64,.31,.28],s*.28,8)
    p.puff(0xff957f,[s*1.21,1.02,.1],[.43,.16,.13],s*.28,8)
  }
  p.puff(ink,[0,.73,-.11],[1.04,1,.73],0,12)
  for(const s of [-1,1]) {
    p.puff(snow,[s*.4,.87,.51],[.34,.39,.18],0,8)
    p.puff(0x071328,[s*.36,.84,.66],[.18,.24,.09],0,8)
    p.puff(snow,[s*.36-.05,.93,.74],[.06,.065,.03],0,6)
    p.puff(ink,[s*.95,-.2,.14],[.27,.23,.21],s*-.37,7)
  }
  p.puff(0xffb293,[0,.25,.49],[.55,.33,.26],0,10)
  for(const s of [-1,1])p.puff(ink,[s*.18,.28,.73],[.062,.09,.04],s*.32,6)
  for(let j=-1;j<=1;j++)p.puff(snow,[j*.64,1.7-.25*j*j,.15],[.58,.46,.49],-j*.26,9)
  return p
}

// The pennants are folded along the middle. Even the lowest tip of the
// string stays over five metres above the centreline.
function bunting(span:number) {
  const p = new Craft()
  const y = (x:number) => 6.44 + 1.11*(x/span)**2
  for(let j=0;j<18;j++) {
    const x = span*(j/9-1), w = span/9
    p.bar(ink,.044,[x,y(x),-.31],[x+w,y(x+w),-.31],5)
    if(j<2 || j>=16)continue
    const color = [coral,snow,sea,gold][j%4]
    const mid = x+.5*w, tail = mid+.14
    for(const side of [-1,1]) {
      const tip = mid+side*w*.43
      p.facet(color,[mid,y(mid),-.3],[tip,y(tip),-.3],[tail,y(mid)-1.05,-.05])
    }
  }
  return p
}

function award() {
  const p = new Craft()
  for(const [size,z,color] of [[1.52,0,ink],[1.38,.1,snow],[1.25,.2,gold]]) {
    p.cut(color,Array.from({length:10},(_,i)=>{
      const r = size*(i%2?.57:1)
      return [r*Math.sin(i*tau/10),r*Math.cos(i*tau/10)]
    }),z)
  }
  p.cut(ink,[[-.59,0],[-.39,.21],[-.13,-.06],[.38,.46],[.59,.25],[-.13,-.46]],.3)
  return p
}

const capacity = 2*trainingSigns.length

// One submission for each physical part, shared by all visible lessons.
// The same five meshes survive retry. Stage disposes the sheet and buffers.
function batch(root:T.Group, name:string, shape:Craft|T.BufferGeometry, paint:T.Material) {
  const geometry = shape instanceof Craft ? shape.finish(new T.Group(),name,paint).geometry : shape
  const mesh = new T.InstancedMesh(geometry,paint,capacity)
  mesh.name = name
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  return mesh
}

export class TrainingArt {
  readonly root = new T.Group()
  private readonly stands
  private readonly flags
  private readonly stars
  private readonly sheep
  private readonly signs
  private readonly tiles = new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
    .setUsage(T.DynamicDrawUsage)
  private readonly batches
  private readonly displays
  private readonly tilt = new T.Matrix4()
  private readonly pose = new T.Matrix4()

  constructor(private readonly track:Track, light:SkyLight) {
    this.root.name = 'Driving school'
    const paint = new T.MeshLambertMaterial({vertexColors:true})
    paint.color.multiplyScalar(light==='day'?1.2:light==='aurora'?2.45:1.68)
    const enamel = new T.MeshBasicMaterial({toneMapped:false,vertexColors:true,side:T.DoubleSide})
    const face = new T.MeshBasicMaterial({map:printSheet(track),toneMapped:false})
    // Leave the bunting in view for guidance. Light up the teaching picture
    // on approach, once the previous gate has gone behind the driver.
    face.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec3 tile; varying float reveal;\n'+shader.vertexShader
        .replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv = (vMapUv+tile.xy)*.25; reveal = tile.z;')
      shader.fragmentShader = 'varying float reveal;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          float rim = smoothstep(.38,.42,length(fract(vMapUv*4.)-.5));
          vec3 unlit = vec3(.009,.025,.053)+rim*vec3(.12,.16,.18);
          diffuseColor.rgb = mix(unlit,diffuseColor.rgb,reveal);`)
    }
    // Keep the spruce bases outside the entire drivable shoulder.
    const span = track.width*.5+3.36
    const disc = new T.CircleGeometry(radius,48).setAttribute('tile',this.tiles)
    this.stands = batch(this.root,'Spruce and enamel',easel(),paint)
    this.flags = batch(this.root,'Pennants',bunting(span),enamel)
    this.stars = batch(this.root,'Earned stars',award(),enamel)
    this.sheep = batch(this.root,'Lambs',lamb(),paint)
    this.signs = batch(this.root,'Lesson pictures',disc,face)
    this.batches = [this.stands,this.flags,this.stars,this.sheep,this.signs]
    this.displays = trainingSigns.map(({lesson,distance},i) => {
      const {position,right} = track.at(distance)
      const base = new T.Matrix4().makeRotationY(Math.atan2(-right.z,right.x)).setPosition(position)
      const star = base.clone().multiply(new T.Matrix4().makeTranslation(0,6.37,.4))
      const posts = [-1,1].map(side=>{
        const stand = base.clone().multiply(new T.Matrix4().makeRotationY(-side*.28).setPosition(side*span,0,0))
        const sign = stand.clone().multiply(new T.Matrix4().makeTranslation(0,height,.12))
        const head = stand.clone().multiply(new T.Matrix4().makeTranslation(0,height+radius,0))
        return {stand,sign,head,side}
      })
      return {base,posts,star,distance,lesson,i}
    })
  }

  update(race:Race & {earned?:ReadonlySet<TrainingLesson>}, motion:boolean) {
    const lap = race.player.distance%this.track.length
    for(const mesh of this.batches)mesh.count = 0
    for(const {base,posts,star,lesson,distance,i} of this.displays) {
      const gap = T.MathUtils.euclideanModulo(distance-lap+50,this.track.length)-50
      if(gap>410)continue
      this.flags.setMatrixAt(this.flags.count++,base)
      const reveal = 1-T.MathUtils.smoothstep(gap,74,110)
      const sway = motion ? Math.sin(2.7*race.time + distance)*.09 : 0
      if(race.earned?.has(lesson)) {
        this.pose.multiplyMatrices(star,this.tilt.makeRotationZ(sway))
        this.stars.setMatrixAt(this.stars.count++,this.pose)
      }
      for(const {stand,sign,head,side} of posts) {
        this.stands.setMatrixAt(this.stands.count++,stand)
        this.tiles.setXYZ(this.signs.count,i%4,3-Math.floor(i/4),reveal)
        this.signs.setMatrixAt(this.signs.count++,sign)
        this.pose.multiplyMatrices(head,this.tilt.makeRotationZ(sway-side*.1))
        this.sheep.setMatrixAt(this.sheep.count++,this.pose)
      }
    }
    this.tiles.needsUpdate = true
    for(const mesh of this.batches) {
      mesh.visible = mesh.count>0
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
