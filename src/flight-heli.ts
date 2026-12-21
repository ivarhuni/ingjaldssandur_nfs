import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Airframe, blue, ink, scarlet, sides } from './flight-craft-detail'
import { Parts, dark, ivory, pivot, rubber, steel, yellow, tau, type Point } from './story-machinery-parts'

// Þyrlubjörgun's helicopter (spec heli 11.1, pass 1): a compact twin-engine
// rescue type in the storybook proportions of the cars. Signal red with an
// ivory belly band and a clear-coated finish, a framed bubble nose with both
// pilots in view, a fenestron in the fin, a hoist above the left door and a
// lamp pod under the nose. Four tapered blades droop at rest and blur into a
// streaked disc from 35% rpm. The world drives the rotor level, the lamp and
// the hoist through root.userData.heli (see heliControls).

const navy=0x13285a, belly=0x3a4452, band=0xfbf1dc
type Section=[z:number,halfWidth:number,bottom:number,top:number]
// Cabin to fenestron, metres; local -Z is forward.
const sections:Section[]=[
  [-2.5,.16,1.06,1.34],[-2.36,.5,.8,1.76],[-2.08,.8,.63,2.06],[-1.6,.97,.55,2.3],
  [-.9,1.04,.52,2.42],[.2,1.04,.53,2.46],[1.05,.93,.62,2.48],[1.85,.66,.94,2.42],
  [2.6,.38,1.38,2.22],[3.6,.25,1.62,2.13],[4.55,.21,1.72,2.09],[5.0,.19,1.76,2.06],
]
const n=2.7
const cr=(a:number,b:number,c:number,d:number,t:number)=>
  .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)
// Dense rows along the body, Catmull-Rom between the sections.
const rows:Section[]=[]
for(let i=0;i<sections.length-1;i++) {
  const s=(k:number)=>sections[Math.max(0,Math.min(sections.length-1,k))]
  const steps=i<5?6:4
  for(let j=0;j<steps;j++) {
    const t=j/steps
    rows.push([0,1,2,3].map(k=>cr(s(i-1)[k],s(i)[k],s(i+1)[k],s(i+2)[k],t)) as Section)
  }
}
rows.push(sections[sections.length-1])
// The section at any z, for trim and markings laid on the skin.
function at(z:number):Section {
  let i=0
  while(i<rows.length-2 && rows[i+1][0]<z)i++
  const a=rows[i],b=rows[i+1],t=T.MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1)
  return [z,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]
}
// A point on the skin: frac 0 is the keel, 1 the roof; side picks the flank.
function skin(z:number,frac:number,side:number,out=0):Point {
  const [,w,bottom,top]=at(z),mid=(bottom+top)/2,h=(top-bottom)/2
  const v=T.MathUtils.clamp((bottom+frac*(top-bottom)-mid)/h,-1,1)
  const x=w*Math.max(0,1-Math.abs(v)**n)**(1/n)
  return [side*(x+out),mid+v*h,z]
}
// Window panes: the bubble nose and chin, and two doors a side.
function pane(z:number,frac:number) {
  if(z< -1.12 && frac>.4)return true
  if(z< -1.85 && frac>.14 && frac<.36)return true
  if(frac>.5 && frac<.86 && ((z>-.98 && z<-.2)||(z>-.06 && z<.72)))return true
  return false
}
function loft() {
  const around=48,position:number[]=[],uv:number[]=[],color:number[]=[],body:number[]=[],glass:number[]=[]
  const c=new T.Color()
  rows.forEach(([z,w,bottom,top],r)=>{
    const mid=(bottom+top)/2,h=(top-bottom)/2
    for(let j=0;j<=around;j++) {
      const a=j/around*tau,s=Math.sin(a),k=Math.cos(a)
      const x=w*Math.sign(s)*Math.abs(s)**(2/n),y=mid+h*Math.sign(k)*Math.abs(k)**(2/n)
      position.push(x,y,z)
      uv.push(j/around,r/(rows.length-1))
      const frac=(y-bottom)/(top-bottom)
      const tail=z>4.15&&z<4.45
      c.set(frac<.07?belly:(frac>.19&&frac<.38&&z<3.4)||tail?band:frac>=.38&&frac<.405&&z<3.4?navy:scarlet)
      color.push(c.r,c.g,c.b)
    }
  })
  for(let r=0;r<rows.length-1;r++)for(let j=0;j<around;j++) {
    const a=r*(around+1)+j,b=a+around+1
    const z=(rows[r][0]+rows[r+1][0])/2
    const y=(position[a*3+1]+position[(a+1)*3+1]+position[b*3+1])/3
    const [,,bottom,top]=at(z)
    const list=pane(z,(y-bottom)/(top-bottom))?glass:body
    list.push(a,b,a+1,a+1,b,b+1)
  }
  const make=(index:number[])=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    fastNormals(g)
    return g
  }
  const shell=make(body)
  return {shell,colors:new T.Float32BufferAttribute(color,3),glass:make(glass)}
}

// Angular streaks for the blur disc, brighter at the yellow tips.
function streaks() {
  const size=256,rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const x=(i%size)/(size-1)*2-1,y=Math.floor(i/size)/(size-1)*2-1
    const r=Math.hypot(x,y),a=Math.atan2(y,x)
    const tip=T.MathUtils.smoothstep(r,.86,.9)*(1-T.MathUtils.smoothstep(r,.97,1))
    const blade=.5+.5*Math.cos(a*4)
    const body=T.MathUtils.smoothstep(r,.1,.2)*(1-T.MathUtils.smoothstep(r,.96,1))
    const alpha=r>1?0:body*(.16+.22*blade**3+.12*Math.sin(r*60)**2)+tip*.55
    const warm=tip>.2
    rgba.set([warm?255:34,warm?208:40,warm?60:52,Math.round(255*Math.min(1,alpha))],4*i)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// The marking sheet: navy BJÖRGUN on the ivory band, a pinstripe and a row
// of rivets. One 1024 canvas; browsers only, like the plate.
function markings(root:T.Group) {
  if(typeof HTMLCanvasElement==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=256
  const g=canvas.getContext('2d')
  if(!g)return
  g.clearRect(0,0,1024,256)
  g.fillStyle='#13285a'
  g.font='italic 800 168px "Barlow Condensed", "Arial Narrow", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillText('BJÖRGUN',512,132,900)
  g.fillStyle='#e91d2f'
  g.fillRect(40,236,944,10)
  g.fillStyle='rgba(19,40,90,.55)'
  for(let x=48;x<980;x+=26){g.beginPath();g.arc(x,18,4,0,tau);g.fill()}
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const material=new T.MeshStandardMaterial({name:'Markings',map,transparent:true,roughness:.38,metalness:.1,
    polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false})
  const position:number[]=[],uv:number[]=[],index:number[]=[]
  for(const s of sides) {
    const plane=new T.PlaneGeometry(1.9,.47,24,4)
    const a=plane.getAttribute('position'),u=plane.getAttribute('uv'),base=position.length/3
    for(let i=0;i<a.count;i++) {
      const z=-.18+a.getX(i)*-s
      const [,,bottom,top]=at(z)
      position.push(...skin(z,(1.31+a.getY(i)-bottom)/(top-bottom),s,.014))
      uv.push(u.getX(i),u.getY(i))
    }
    for(const k of plane.index!.array)index.push(base+k)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  fastNormals(geometry)
  const mesh=new T.Mesh(geometry,material)
  mesh.name='BJÖRGUN markings'
  root.add(mesh)
}

export type HeliControls={rotor(level:number):void,lamp(on:number):void,hoist(out:boolean):void}

class Rescue extends Airframe {
  readonly paint=new Parts()
  readonly metal=new Parts()
  private readonly droop=new T.Uniform(.22)
  private blades?:T.Mesh
  private disc?:T.Mesh
  private fan?:T.Mesh
  private fanBlur?:T.Mesh
  private lampPod?:T.Group
  private lens?:T.Mesh
  private hook?:T.Group
  constructor(root:T.Group,private readonly label:string) {
    super(root,.98,-.98,.36)
  }
  build() {
    const {paint:p,shell:t,metal:m,lights:l,glass:g}=this
    const {shell,colors,glass}=loft()
    p.add(scarlet,shell)
    shell.setAttribute('color',colors)
    g.add(0x6fb7d8,glass)
    // Window frames: the centre post, the door pillars and the sills.
    for(const s of sides) {
      for(const z of [-1.12,-.98,-.2,-.06,.72])t.pipe(ink,.024,[.4,.55,.7,.86].map(f=>skin(z,f,s,.008)))
      for(const f of [.5,.86])t.pipe(ink,.022,[-.98,-.6,-.2].map(z=>skin(z,f,s,.008)))
      for(const f of [.5,.86])t.pipe(ink,.022,[-.06,.33,.72].map(z=>skin(z,f,s,.008)))
      t.pipe(ink,.022,[-2.42,-2.2,-1.9,-1.5,-1.12].map(z=>skin(z,.4,s,.006)))
      // Door cut lines and handles.
      for(const z of [-1.02,-.13,.78])t.pipe(0x8c1420,.012,[.2,.33,.45].map(f=>skin(z,f,s,.006)))
      m.bar(steel,.018,skin(-.35,.47,s,.03),skin(-.55,.47,s,.03),6)
      m.bar(steel,.018,skin(.45,.47,s,.03),skin(.25,.47,s,.03),6)
    }
    t.pipe(ink,.026,[[0,1.4,-2.48],[0,1.95,-2.25],[0,2.3,-1.7],[0,2.42,-1.12]])
    // Engine cowl, intakes, exhausts and the mast fairing.
    p.box(scarlet,[1.18,.5,2.5],[0,2.58,.82],.2)
    p.box(scarlet,[.86,.3,1.2],[0,2.86,.42],.14)
    p.oval(scarlet,[.42,.22,.5],[0,3.0,.2])
    for(const s of sides) {
      t.box(dark,[.04,.26,.5],[s*.59,2.62,.5],.03)
      for(let i=0;i<5;i++)t.box(ink,[.05,.025,.44],[s*.6,2.52+i*.05,.5])
      m.bar(steel,.1,[s*.32,2.62,1.95],[s*.44,2.66,2.42],14,.12)
      t.bar(0x23262b,.075,[s*.44,2.66,2.43],[s*.445,2.66,2.45],14)
    }
    m.bar(steel,.09,[0,2.95,.2],[0,3.13,.2],14)
    // Tailplane with end plates and the fin around the fenestron.
    p.box(scarlet,[2.0,.07,.42],[0,1.92,4.32],.03)
    for(const s of sides) {
      p.profile(band,.06,s*1.0,[[4.12,1.62],[4.18,2.3],[4.55,2.34],[4.58,1.66]],.012)
      l.oval(s<0?0xff3d27:0x5bff90,[.04,.05,.08],[s*1.04,1.98,4.18])
    }
    p.profile(scarlet,.2,0,[[4.95,2.4],[5.05,3.1],[5.55,3.22],[5.72,2.55],[5.62,2.38]],.03)
    p.profile(scarlet,.2,0,[[4.95,1.62],[5.62,1.62],[5.5,1.36],[5.12,1.42]],.03)
    p.add(scarlet,new T.CylinderGeometry(.58,.58,.24,32,1,true).rotateZ(Math.PI/2).translate(0,2.02,5.28))
    p.add(scarlet,new T.TorusGeometry(.58,.045,8,32).rotateY(Math.PI/2).translate(.12,2.02,5.28))
    p.add(scarlet,new T.TorusGeometry(.58,.045,8,32).rotateY(Math.PI/2).translate(-.12,2.02,5.28))
    t.add(0x2b2f36,new T.CylinderGeometry(.55,.55,.22,32,1,true).rotateZ(Math.PI/2).translate(0,2.02,5.28))
    for(let i=0;i<4;i++) {
      const a=i*tau/4+.3
      t.bar(ink,.022,[-.07,2.02,5.28],[-.07,2.02+.54*Math.sin(a),5.28+.54*Math.cos(a)],5)
    }
    l.oval(0xffffff,[.05,.05,.05],[0,1.95,5.7])
    this.flag(.105,2.82,5.32)
    this.beacon([0,2.98,1.28])
    // Skids, cross tubes and steps.
    for(const s of sides) {
      m.pipe(steel,.055,[[s*1.06,.34,-2.12],[s*1.06,.2,-1.98],[s*1.06,.1,-1.75],[s*1.06,.065,-1.5]],10)
      m.bar(steel,.055,[s*1.06,.06,-1.52],[s*1.06,.06,1.3],12)
      m.pipe(steel,.055,[[s*1.06,.06,1.28],[s*1.06,.075,1.45],[s*1.06,.12,1.56]],6)
      for(const z of [-1.05,.82]) {
        m.bar(steel,.05,skin(z,.06,s,-.08),[s*1.06,.07,z],8)
        t.box(dark,[.26,.035,.2],[s*.92,.32,z+.18])
      }
      t.oval(rubber,[.058,.058,.058],[s*1.06,.12,1.57])
    }
    // Inside: the instrument panel and its glowing screens.
    t.box(ink,[1.4,.36,.22],[0,1.42,-1.86],.05,-.5)
    for(const x of [-.42,-.14,.14,.42])l.box(x<0?0x47d8ff:0xffb347,[.2,.15,.02],[x,1.5,-1.76],0,-.5)
    t.box(0x24303d,[.18,.5,.6],[0,.95,-1.5],.04)
    // The hoist above the left door and the lamp pod under the nose.
    m.bar(steel,.055,[-1.0,2.2,-.42],[-1.05,2.6,-.42],10)
    m.bar(steel,.05,[-1.05,2.58,-.42],[-1.52,2.58,-.42],10)
    t.add(yellow,new T.CylinderGeometry(.13,.13,.36,16).rotateX(Math.PI/2).translate(-1.1,2.66,-.42))
    m.add(steel,new T.TorusGeometry(.08,.025,6,14).rotateY(Math.PI/2).translate(-1.52,2.52,-.42))
    const hoist=pivot(this.root,'Hoist',-1.52,2.45,-.42)
    const hook=pivot(hoist,'Hook',0,-.12,0)
    const h=new Parts()
    h.bar(dark,.02,[0,0,0],[0,-.22,0],5)
    h.box(yellow,[.13,.15,.09],[0,-.29,0],.02)
    h.add(steel,new T.TorusGeometry(.085,.024,6,12,tau*.78).rotateZ(-1.95).translate(0,-.46,0))
    h.finish(hook,'Rescue hook',new T.MeshStandardMaterial({name:'Polished steel',vertexColors:true,metalness:.86,roughness:.2}))
    this.hook=hook
    const lamp=pivot(this.root,'Lamp',.32,.6,-1.95)
    const pod=new Parts()
    pod.add(dark,new T.CylinderGeometry(.13,.15,.3,16).rotateX(Math.PI/2).translate(0,-.1,-.04))
    pod.bar(steel,.035,[0,.04,0],[0,-.08,0],8)
    pod.box(ink,[.34,.04,.06],[0,.02,0],.01)
    pod.finish(lamp,'Lamp pod',new T.MeshStandardMaterial({name:'Lamp pod',vertexColors:true,metalness:.5,roughness:.35}))
    const lens=new T.Mesh(new T.CircleGeometry(.12,20).rotateY(Math.PI).translate(0,-.1,-.2),
      new T.MeshBasicMaterial({name:'Lamp lens',color:0xbfd3e0,toneMapped:false}))
    lens.name='Lamp lens'
    lamp.add(lens)
    this.lampPod=lamp
    this.lens=lens
    // The main rotor: four tapered blades with yellow tips over a hub with
    // pitch links, and the blur disc that takes over as it spins up.
    this.rotor('Main rotor',[0,3.14,.2],'y',4.25,4,yellow,21)
    const main=this.root.getObjectByName('Main rotor') as T.Group
    const stock=main.getObjectByName('Balanced blades') as T.Mesh
    main.remove(stock)
    stock.geometry.dispose()
    const blade=new Parts()
    for(let i=0;i<4;i++) {
      const angle=i*tau/4
      const piece=(from:number,to:number,hex:number)=>{
        const g=new T.BoxGeometry(to-from,.05,1,Math.max(1,Math.round((to-from)*2)),1,1)
        const a=g.getAttribute('position')
        for(let k=0;k<a.count;k++) {
          const x=a.getX(k)+(from+to)/2
          const chord=T.MathUtils.lerp(.34,.22,T.MathUtils.clamp((x-.6)/3.65,0,1))
          a.setXYZ(k,x,a.getY(k),a.getZ(k)*chord+(a.getZ(k)>0?.03:0))
        }
        fastNormals(g)
        blade.add(hex,g.rotateX(.08).rotateY(angle))
      }
      piece(.28,.7,steel)
      piece(.7,3.9,ink)
      piece(3.9,4.25,yellow)
      blade.bar(steel,.025,[.18*Math.cos(angle),.18,-.18*Math.sin(angle)],[.3*Math.cos(angle),-.02,-.3*Math.sin(angle)],5)
    }
    blade.add(steel,new T.CylinderGeometry(.2,.26,.2,16).translate(0,.02,0))
    blade.add(scarlet,new T.SphereGeometry(.17,14,8,0,tau,0,Math.PI/2).translate(0,.12,0))
    const bladeMaterial=new T.MeshStandardMaterial({name:'Rotor blades',vertexColors:true,metalness:.3,roughness:.42,transparent:true})
    const droop=this.droop
    bladeMaterial.onBeforeCompile=shader=>{
      shader.uniforms.droop=droop
      shader.vertexShader='uniform float droop;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat reach=length(transformed.xz);\ntransformed.y-=droop*reach*reach/18.0;')
    }
    this.blades=blade.finish(main,'Rotor blades',bladeMaterial)
    this.disc=new T.Mesh(new T.CircleGeometry(4.25,72).rotateX(-Math.PI/2),new T.MeshBasicMaterial({name:'Rotor disc',
      map:streaks(),transparent:true,depthWrite:false,side:T.DoubleSide,opacity:0}))
    this.disc.name='Rotor disc'
    this.disc.position.y=.02
    main.add(this.disc)
    // The fenestron fan: the stock blades as ten short ivory-tipped vanes.
    this.rotor('Tail rotor',[0,2.02,5.28],'x',.5,10,ivory,-37)
    const tail=this.root.getObjectByName('Tail rotor') as T.Group
    this.fan=tail.getObjectByName('Balanced blades') as T.Mesh
    this.fan.name='Fenestron fan'
    this.fanBlur=new T.Mesh(new T.CircleGeometry(.5,32).rotateY(Math.PI/2),new T.MeshBasicMaterial({name:'Fan blur',
      color:0x6c7680,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}))
    this.fanBlur.name='Fan blur'
    tail.add(this.fanBlur)
    this.plate(this.label,[-.56,2.05,4.56],.62)
    markings(this.root)
    return this
  }
  override finish() {
    this.paint.finish(this.root,'Bodywork',new T.MeshPhysicalMaterial({name:'Bodywork',vertexColors:true,
      roughness:.3,metalness:.14,clearcoat:1,clearcoatRoughness:.06}))
    this.shell.finish(this.root,'Trim',new T.MeshStandardMaterial({name:'Trim',vertexColors:true,roughness:.5,metalness:.2}))
    this.metal.finish(this.root,'Steel fittings',new T.MeshStandardMaterial({name:'Polished steel',vertexColors:true,metalness:.86,roughness:.2}))
    this.lights.finish(this.root,'Position lamps',new T.MeshBasicMaterial({name:'Position lamps',vertexColors:true,toneMapped:false}))
    this.glass.finish(this.root,'Cabin glazing',new T.MeshPhysicalMaterial({name:'Polarized glass',vertexColors:true,
      roughness:.04,metalness:.05,clearcoat:1,transparent:true,opacity:.26,depthWrite:false,envMapIntensity:1.7,side:T.DoubleSide}))
  }
  // level 0 at rest to 1 at full rpm: the blades droop and show at rest,
  // fade into the disc from 35%.
  rotor(name:string,origin:Point,axis:'x'|'y'|'z',r:number,count:number,tip:number,rate:number):void
  rotor(level:number):void
  rotor(...args:unknown[]) {
    if(typeof args[0]==='string') {
      const [name,origin,axis,r,count,tip,rate]=args as [string,Point,'x'|'y'|'z',number,number,number,number]
      return super.rotor(name,origin,axis,r,count,tip,rate)
    }
    const level=args[0] as number
    const blur=T.MathUtils.smoothstep(level,.35,.75)
    this.droop.value=.22*(1-T.MathUtils.smoothstep(level,.1,.6))-.04*blur
    if(this.blades) {
      const m=this.blades.material as T.MeshStandardMaterial
      m.opacity=1-blur
      m.depthWrite=blur<.5
      this.blades.visible=blur<.98
    }
    if(this.disc) {
      ;(this.disc.material as T.MeshBasicMaterial).opacity=blur*.85
      this.disc.visible=blur>.02
    }
    if(this.fanBlur&&this.fan) {
      ;(this.fanBlur.material as T.MeshBasicMaterial).opacity=blur*.7
      this.fanBlur.visible=blur>.02
      this.fan.visible=blur<.98
    }
  }
  lamp(on:number) {
    if(this.lampPod)this.lampPod.rotation.x=-.85*T.MathUtils.smoothstep(on,0,1)
    if(this.lens)(this.lens.material as T.MeshBasicMaterial).color.setHex(on>.5?0xfffbe8:0xbfd3e0)
  }
  hoist(out:boolean) {
    if(this.hook)this.hook.visible=!out
  }
}

export function helicopter(root:T.Group,plate:string) {
  const body=new Rescue(root,plate).build()
  const controls:HeliControls={
    rotor:level=>body.rotor(level),lamp:on=>body.lamp(on),hoist:out=>body.hoist(out),
  }
  root.userData.heli=controls
  body.rotor(0)
  return body
}
