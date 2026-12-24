import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { FieldContext } from './field'
import { FarmKit, type Frame } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { parcels } from './farm-parcels'
import { Lights, star, gold, cream, berry, ice, leaf, night, type Point, type Palette } from './christmas-world-lights'

export type ChristmasSite=Pick<FieldContext,'ground'|'light'|'track'|'root'|'motion'>
export const treeLocation={x:-908,z:-2508.5}
const turn=Math.PI*2
const names=['brekka','hraun','vonarland','astun','saebol'] as const
type House=typeof names[number]
const colors:Record<House,Palette>={
  brekka:[cream,gold,cream,cream],
  hraun:[berry,berry,cream,leaf,leaf,cream],
  vonarland:[gold,cream,berry,cream,gold,ice],
  astun:[ice,0x459aff,0xe2f4ff,ice,0xe2f4ff],
  saebol:[cream,berry,gold,leaf,ice,cream],
}

// Use the same parcel origins, eave bearings and grade adjustment as
// makeScenery. All the seasonal decorations are fictional and removable.
export function parcel(kit:FarmKit,ctx:ChristmasSite,name:House) {
  const [,lat,lon,bearing,w,d,,dx=0,dz=0]=parcels.find(([id])=>id===name)!
  const x=(lon-ctx.track.lon)*45400,z=(ctx.track.lat-lat)*111500
  const p=kit.world.at(x,0,z,(180-bearing)*Math.PI/180).ground(dx,dz)
  const nx=Math.ceil(w/3),nz=Math.ceil(d/3)
  let high=p.origin.y
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++) {
    high=Math.max(high,p.ground(w*(i/nx-.5),d*(j/nz-.5)).origin.y)
  }
  p.origin.y=Math.max(p.origin.y,high-.39)
  return {p,w,d}
}

function wreath(p:Frame,lights:Lights,r:number) {
  p.shape('ring',0x11633d,0,0,0,r*2,r*2,.82)
  for(let i=0;i<24;i++) {
    const a=i*turn/24,x=Math.sin(a)*r,y=Math.cos(a)*r
    p.shape('rock',i%2?0x13724b:0x074437,x,y,0,.3,.33,.19,a)
    lights.bulb(p.point(x,y,.128),i%3?gold:berry,.28,.39+i*.014)
  }
  for(const s of [-1,1])p.box(0xd1102c,s*.11,-r-.08,.16,.143,.39,.11,.46*s)
}

function snowflake(p:Frame,lights:Lights) {
  for(let i=0;i<6;i++) {
    const a=i*turn/6
    const point=(r:number,dx=0):Point=>[r*Math.cos(a)-dx*Math.sin(a),r*Math.sin(a)+dx*Math.cos(a),0]
    lights.strand(p,point(.03),point(.73),[0xe2faff],0,.1,.24,.41,.31)
    for(const s of [-1,1])lights.strand(p,point(.38),point(.59,.19*s),[ice],0,.09,.19,.58,.14)
  }
}

function roof(lights:Lights,p:Frame,w:number,d:number,name:House) {
  const palette=colors[name]
  const h={brekka:5.24,hraun:4.07,vonarland:3.24,astun:3.22,saebol:2.93}[name]
  const ridge={brekka:0,hraun:0,vonarland:5.51,astun:6.08,saebol:4.5}[name]
  const a=w/2+.39,b=d/2+.39
  const outline:Point[]=[[a,h,b],[a,h,-b]]
  if(name==='hraun') {
    // A separate hip covers the northwest wing at Hraun.
    outline.push([-a,h,-b],[-a,h,-b+6.51],[-a+2.5,h,-b+6.51],[-a+2.5,h,b])
  } else {
    if(ridge)outline.push([0,ridge,-b])
    outline.push([-a,h,-b],[-a,h,b])
    if(ridge)outline.push([0,ridge,b])
  }
  for(let i=0;i<outline.length;i++) {
    const start=outline[i],end=outline[(i+1)%outline.length]
    const hip=start[1]===end[1]
    const n=hip?Math.ceil(Math.hypot(end[0]-start[0],end[2]-start[2])/5.1):1
    const at=(u:number):Point=>[start[0]+(end[0]-start[0])*u,start[1]+(end[1]-start[1])*u,start[2]+(end[2]-start[2])*u]
    const span=.7/outline.length
    for(let k=0;k<n;k++)lights.strand(p,at(k/n),at((k+1)/n),palette,
      hip?.19:0,.335,.54,(i+k/n)*span,span/n)
  }
  if(name==='astun') {
    // Icicle drops along the long side nearest the arrival camera.
    for(let i=0;i<29;i++){
      const z=(i/28-.5)*d,n=[3,1,2,1][i%4]
      for(let j=0;j<n;j++)lights.bulb(p.point(a,h-.3-j*.158,z),j===n-1?ice:0xa2ecff,.29,.14+i*.019)
    }
    snowflake(p.at(0,h+1.04,b),lights)
  }
  // Close to the wall, so that its shadow lies behind it and not beside it.
  if(name==='hraun')wreath(p.at(.22,2.86,-d/2-.15,Math.PI),lights,.58)
  if(name==='brekka')wreath(p.at(0,4.14,b),lights,.55)
  if(name==='vonarland') {
    const front=p.at(0,0,d/2+.36)
    for(const s of [-1,1]) {
      wreath(front.at(s*1.49,1.58,0),lights,.386)
      lights.strand(front,[s*2.97,3.21,0],[s*.76,3.46,0],palette,.38,.24,.36,.37,.29)
      lights.strand(front,[s*.74,3.18,0],[s*.74,.53,0],[gold,cream],0,.25,.42,.45,.25)
    }
  }
}

// Conifer with layered, folded boughs. The same branch tips support the
// string lights and ornaments, so the strands follow its uneven silhouette.
function fir(p:Frame,lights:Lights,height:number,palette:Palette) {
  const pos:number[]=[],rgb:number[]=[]
  const color=new T.Color()
  function face(tint:number,a:Point,b:Point,c:Point) {
    color.setHex(tint)
    pos.push(...a,...b,...c)
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b)
  }
  const big=height>5,tiers=big?10:6
  p.box(0x553825,0,height*.35,0,height*.053,height*.69,height*.053)
  for(let j=0;j<tiers;j++){
    const t=j/tiers
    const y=height*(.12+t*.805),r=height*(.367-.326*t)
    const n=big?30-j*2:14
    const point=(i:number,dy:number,rad:number):Point=>{
      const a=i*turn/n+2.4*j
      return [Math.sin(a)*rad,y+dy,Math.cos(a)*rad]
    }
    const edge=(i:number)=>point(i%n,.048*r*Math.sin(i%n*5.9),r*(.91+.072*Math.cos(i%n*3.32)))
    for(let i=0;i<n;i++){
      const tip=point(i+.5,-r*.086,r*(1+.075*Math.cos(i*8+j)))
      const peak=point(0,j===tiers-1?height-y:height*(.136+.04*(1-t)),0)
      const mid=point(i+.5,r*.137,r*.7)
      const left=edge(i),right=edge(i+1)
      face(0x074136,left,peak,mid)
      face(0x10654e,mid,peak,right)
      face(i%5===0?0x91afba:0x135345,left,mid,tip)
      face(i%5===0?0xcce7f2:0x257760,tip,mid,right)
      const down=point(0,height*.039,0)
      face(0x09312b,tip,down,left)
      face(0x0b372a,tip,right,down)
      const [x,h,z]=tip
      lights.bulb(p.point(x,h,z),palette[(i+3*j)%palette.length],big?.57:.327,.11+.62*t+i/n*.064)
      if(big&&i%2===0) {
        p.shape('rock',palette[(i+j)%palette.length],x,h-.177,z,.237,.262,.237)
        p.box(0xe5bb62,x,h-.049,z,.077,.094,.077)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  fastNormals(g)
  const tree=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  tree.name='Jólaljós · fir'
  tree.position.copy(p.origin)
  p.kit.add(tree)
  p.shade(height*.9,height*.8,.44)
}

export function lantern(p:Frame,lights:Lights,tint:number,h=1.36) {
  p.box(night,0,h*.5,0,.12,h,.12)
  p.box(0x802239,0,h-.29,0,.64,.12,.64)
  p.box(night,0,h+.298,0,.67,.081,.67)
  p.box(0xffe7b5,0,h,0,.44,.52,.44)
  for(const s of [-1,1])for(const t of [-1,1]) {
    p.box(night,s*.255,h,t*.255,.058,.558,.058)
    lights.bulb(p.point(s*.148,h,t*.148),tint,.97)
  }
  p.box(0xfff8d7,0,h+.359,0,.596,.063,.596)
}

function present(p:Frame,i:number,h:number,size=1) {
  const hue=[0x176856,0xc92244,0x19729a][i%3]
  p.box(hue,0,h/2,0,.89*size,h,.84*size)
  p.box(hue,0,h,0,.932*size,.152*size,.88*size)
  p.box(0xe7ba50,0,h/2+.046*size,0,.147*size,h+.102*size,.887*size)
  p.box(0xe7ba50,0,h/2+.046*size,0,.936*size,h+.102*size,.15*size)
  for(const s of [-1,1])p.box(0xffc863,s*.114*size,h+.163*size,0,.264*size,.109*size,.102*size,.58*s)
}

// The sleigh with the presents, as long as a car, its nose at +z.
function sleigh(p:Frame,lights:Lights) {
  const red=0xc21f36,dark=0x8f1529,brass=0xd9a437
  const runner:Point[]=[[0,.07,-1.75],[0,.07,1.3],[0,.2,1.72],[0,.52,1.98],[0,.86,1.93],[0,.98,1.7]]
  const rail:Point[]=[[0,1.62,-1.62],[0,1.52,-.7],[0,1.25,-.2],[0,1.08,.3],[0,1.12,.95],[0,1.4,1.45]]
  for(const s of [-1,1]) {
    const on=([,y,z]:Point,x:number):Point=>[x*s,y,z]
    for(let i=1;i<runner.length;i++)p.beam(brass,on(runner[i-1],.66),on(runner[i],.66),.09)
    for(const z of [-1.15,-.1,.95])p.beam(night,[s*.66,.07,z],[s*.6,.55,z],.07)
    // Boards one above the other, high round the seat and low where one steps in.
    for(const [y,from,to] of [[.64,-1.38,1.3],[.85,-1.44,1.36],[1.04,-1.5,.3],[1.23,-1.55,-.22],[1.41,-1.6,-.62],[1.04,.98,1.42],[1.2,1.2,1.46]])
      p.beam(red,[s*.62,y,from],[s*.62,y,to],.07,.2)
    for(let i=1;i<rail.length;i++) {
      const a=on(rail[i-1],.63),b=on(rail[i],.63)
      p.beam(brass,a,b,.1,.07)
      lights.strand(p.at(0,.06,0),a,b,[cream,gold,berry],0,.19,.36,.12+i*.09,.09)
    }
  }
  p.box(dark,0,.57,-.04,1.24,.1,2.7)
  p.box(red,0,1.03,-1.5,1.24,.9,.08)
  p.box(red,0,.93,1.4,1.24,.62,.08)
  p.box(brass,0,1.53,-1.52,1.3,.08,.12)
  p.box(0x5a3a25,0,.86,-1.05,1.14,.12,.6)
  for(const [i,[x,y,z,h,size]] of ([[-.27,.62,.72,.42,.6],[.29,.62,.78,.5,.52],[.24,.62,.18,.46,.66],[-.3,.62,.12,.6,.56],[0,1.04,.68,.32,.5],[.05,1.1,.12,.34,.5],[.02,.92,-1.05,.52,.7]] as const).entries())
    present(p.at(x,y,z,.3*Math.sin(i*2.4)),i,h,size)
  p.shade(1.9,3.9,.5)
}

// Three ewes with scarves before the house at Ástún, their heads up. They sing.
function choir(kit:FarmKit) {
  const scarves=[0xc92244,0x1f8f7c,0xe0a52c]
  return [[-651.9,-1251.9,.95],[-649.6,-1253.9,.55],[-646.7,-1254.7,.1]].map(([x,z,yaw],i)=>{
    const p=kit.world.ground(x,z,yaw),scarf=scarves[i]
    // Two turns close round the neck, behind the head that turns, one end on the breast.
    p.shape('ring',scarf,0,.765,.55,.43,.46,1.5,0,-.54)
    p.shape('ring',scarf,0,.79,.61,.37,.4,1.35,0,-.54)
    p.shape('box',scarf,.13,.55,.68,.13,.42,.045,.16,-.12)
    p.shape('box',0xf4ead2,.095,.36,.705,.14,.05,.05,.16,-.12)
    p.shade(1.1,1.6,.42,'oval')
    return {p,black:i===1}
  })
}

function festival(kit:FarmKit,lights:Lights) {
  const {x,z}=treeLocation
  const p=kit.world.ground(x,z,.861)
  fir(p,lights,8.93,colors.saebol)
  const crown=star(0xffc838)
  crown.position.copy(p.point(0,9.4,0))
  crown.rotation.y=p.yaw
  crown.scale.setScalar(1.13)
  kit.add(crown)
  lights.bulb(p.point(0,9.42,.402),cream,2.65,.75)
  for(let i=0;i<9;i++) {
    const a=i*turn/9
    // Keep the two eastern parcels just inside the garden wire.
    const r=i===1||i===2?2.79:3.41
    const gift=p.ground(Math.sin(a)*r,Math.cos(a)*r,.36*i)
    present(gift,i,.39+.25*(1+Math.cos(i*8)))
    gift.shade(1.25,1.25,.53)
  }
  // A pair of festive canopies keeps the tree's silhouette clear.
  for(const s of [-1,1]) {
    const posts=[p.ground(4.6*s,-4.5),p.ground(8.7*s,.65),p.ground(11.3*s,6.4)]
    for(const [i,post] of posts.entries()) {
      lantern(post,lights,cream,4.5)
      if(!i)continue
      const left=posts[i-1].origin,right=post.origin
      lights.strand(kit.world,[left.x,left.y+4.2,left.z],[right.x,right.y+4.2,right.z],colors.saebol,.98,.355,.58,.22,.35)
    }
  }
  return crown
}

export function houses(ctx:ChristmasSite,root:T.Group,alreadyLit=0) {
  const farms=names.map((name,index)=>{
    const kit=new FarmKit(ctx.ground,ctx.light)
    const lights=new Lights()
    const {p,w,d}=parcel(kit,ctx,name)
    roof(lights,p,w,d,name)
    if(name==='hraun')fir(p.ground(8.56,-7.2),lights,3.83,colors.hraun)
    if(name==='astun')fir(p.ground(7.73,5.15),lights,4.47,colors.astun)
    const top=name==='saebol'?festival(kit,lights):null
    if(name==='vonarland')sleigh(p.ground(9.5,8.5,-1.04),lights)
    const flock=name==='astun'?choir(kit):[]
    const lamps=lights.mesh()
    const farm=kit.finish()
    farm.name='Jólaljós · '+name
    farm.add(lamps)
    const breath=new T.Uniform(0)
    const ewes=flock.length?makeSheep(flock,ctx.light,breath) as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>:null
    if(ewes) {
      // Each at a moment of her own of the same slow nod, heads up.
      flock.forEach(({black},i)=>ewes.geometry.getAttribute('coat').setXYZ(i,-2.4+.09*(i-1),.3+.2*i,black?1:0))
      farm.add(ewes)
    }
    root.add(farm)
    let power=index<=alreadyLit?1:0
    return (dt:number,clock:number,x:number,z:number,lit:number,glow:number)=>{
      farm.visible=(x-p.origin.x)**2+(z-p.origin.z)**2<345**2
      const full=index<=lit?1:index===lit+1?glow:0
      power=ctx.motion===false?full:Math.min(full,power+dt*(top?.512:.665))
      if(!farm.visible)return
      lights.time.value=clock
      lights.power.value=power
      lamps.visible=power>0
      if(ewes) {
        breath.value=.16*Math.sin(clock*1.9)
        // The light of the house on their wool: the white ones shine, the black one stays black.
        const lit=T.MathUtils.smoothstep(power,0,.83)
        ewes.material.color.setRGB(1+1.5*lit,1+1.25*lit,1+.9*lit)
      }
      if(top) {
        top.material.color.setHex(0xffc838).multiplyScalar(.134+.93*T.MathUtils.smoothstep(power,.73,.92))
        top.rotation.y=.861+.29*Math.sin(clock*.66)
      }
    }
  })
  /** glow: how far the lights of the house after the lit ones have come, 0 to 1. */
  return (dt:number,clock:number,x:number,z:number,lit:number,glow=0)=>{
    for(const update of farms)update(dt,clock,x,z,lit,glow)
  }
}
