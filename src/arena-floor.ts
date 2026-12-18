import * as T from 'three'
import { airRaceGateName } from './air-race-gates'
import { airstripFrame } from './airstrip'
import type { FieldContext } from './field'
import { activeGraphics } from './graphics'
import { arenaNameLines } from './arena-name'
import { arenaRadius, type ArenaLayout } from './arena-sim'
import { terrainFor } from './terrain-height'

const tau=Math.PI*2
const deckRadius=arenaRadius+1.15
const red='#ff5429', white='#edf3ef', blue='#63e9ed', ink='#141d29'

function generator() {
  let seed=624
  return () => {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}

// The old airstrip stays untouched. Each bay points from the driver's
// actual starting slot to the centre of this temporary festival deck.
// The crate town stands inside its own tyre wall, so it drops the ring's
// launch bays and rim paint: nothing on its deck marks a ring-out edge.
function festivalFloor(winter:boolean, drivers:number, town:boolean) {
  const c=document.createElement('canvas')
  const detail=activeGraphics().model
  const size=c.width=c.height=detail==='high'?4096:detail==='medium'?3072:2048
  const g=c.getContext('2d')!
  const scale=size/(2*deckRadius)
  g.translate(size/2,size/2)
  g.scale(scale,scale)
  const random=generator()
  function line(radius:number,width:number,colour:string,from=0,to=tau) {
    g.beginPath()
    g.arc(0,0,radius,from,to)
    g.lineWidth=width
    g.strokeStyle=colour
    g.stroke()
  }
  function chevron(z:number,half:number,len:number,width:number,colour:string) {
    g.fillStyle=colour
    g.beginPath()
    g.moveTo(-half,z)
    g.lineTo(0,z-len)
    g.lineTo(half,z)
    g.lineTo(half,z+width)
    g.lineTo(0,z-len+width)
    g.lineTo(-half,z+width)
    g.fill()
  }
  const r=arenaRadius
  g.fillStyle=winter?'#738192':'#494e58'
  g.fillRect(-deckRadius,-deckRadius,deckRadius*2,deckRadius*2)
  // Separate the panels with a bevel and a pair of recessed fittings.
  const bands=[12,20,28,36,44,52,60,68]
  for(let i=0;i<48;i++) {
    g.rotate(tau/48)
    g.fillStyle='#0c131f70'
    g.fillRect(-.055,12,.084,r-12)
    g.fillStyle='#abbed145'
    g.fillRect(.029,12,.043,r-12)
    for(const v of bands) {
      g.fillStyle='#1420328a'
      g.fillRect(-.29,v-.1,.58,.2)
      g.fillStyle='#bcd7e265'
      for(const x of [-.22,.12]) g.fillRect(x,v-.06,.1,.09)
    }
  }
  for(const v of bands) line(v,.088,'#1a21277d')
  for(const v of [20,36,52]) line(v+4,7.8,'#13172913')
  // Wide launch ribbons are visible from the chase camera. Repeating
  // arrowheads lead a driver through the otherwise empty outer third.
  for(let i=0;i<(town?0:drivers);i++) {
    g.save()
    g.rotate(-i*tau/drivers)
    const tint=i%2?blue:red
    g.fillStyle='#10192955'
    g.fillRect(-2.36,r-30,4.72,26)
    for(const side of [-1,1]) {
      g.fillStyle=white
      g.fillRect(2.12*side-.095,r-10,.19,5.6)
      g.fillStyle=tint
      for(let j=0;j<6;j++) g.fillRect(2.12*side-.095,r-13.1-j*3.1,.19,2.1)
    }
    g.fillStyle=white
    g.fillRect(-2.21,r-10.2,4.42,.24)
    for(let j=0;j<3;j++) chevron(r-13-j*2.04,1.75,1,.81,tint)
    // Distance bars on the run-in, leaving the inner scrum unobstructed.
    for(let j=0;j<5;j++) {
      g.fillStyle='#b6d7db6b'
      g.fillRect(-.115,r-32-j*3.32,.23,1.94)
    }
    g.restore()
  }
  // A single, continuous edge line is also the simulated ring-out limit.
  if(!town) {
    line(r-2.1,5.3,ink)
    line(r-4.9,.24,red)
    line(r-5.36,.13,white)
    line(r,.37,white)
  }
  for(let i=0;i<(town?0:96);i++) {
    line(r-.72,.77,i%2?red:white,.001,tau/96-.001)
    chevron(r-2.64,1.86,1.1,1.05,red)
    g.fillStyle='#dae8f880'
    g.fillRect(-.08,r-6.35,.16,.67)
    g.rotate(tau/96)
  }
  // The shield, two broken timing rings and place names give the middle
  // of the pad its own silhouette from any of the start positions.
  line(11.2,.32,white)
  line(11.76,.14,red)
  for(let i=0;i<24;i++) {
    line(12.57,.65,i%2?blue:red,0,.201)
    line(27.45,.23,'#b3d3df9c',.02,.24)
    line(43.54,.16,'#b3d3df87',.04,.22)
    g.rotate(tau/24)
  }
  g.textAlign='center'
  g.fillStyle=ink
  g.beginPath()
  g.roundRect(-7.2,-4.7,14.4,9.4,1.03)
  g.fill()
  g.strokeStyle=white
  g.lineWidth=.38
  g.stroke()
  g.font='italic 800 9px "Barlow Condensed", sans-serif'
  g.fillStyle=white
  g.fillText('624',-.29,3.03,12)
  // A two-word name stacks its first word over the second inside a taller
  // strip that stays between the fittings at radius 20 and 28.
  const name=arenaNameLines().map(word=>word.toUpperCase())
  for(let i=0;i<4;i++) {
    g.font='italic 800 3.35px "Barlow Condensed", sans-serif'
    g.fillStyle='#dce3e9b8'
    g.fillText('INGJALDSSANDUR',0,17.65,18)
    g.fillStyle='#0c2034bb'
    if(name.length>1) {
      g.fillRect(-8.75,20.6,17.5,5.9)
      g.fillStyle=white
      g.font='700 2.3px "Barlow Condensed", sans-serif'
      g.fillText(name[0],0,23.1,15.8)
      g.font='700 2.8px "Barlow Condensed", sans-serif'
      g.fillText(name[1],0,25.95,15.8)
    } else {
      g.fillRect(-8.75,21,17.5,3.14)
      g.font='700 2.8px "Barlow Condensed", sans-serif'
      g.fillStyle=white
      g.fillText(name[0],0,23.55,15.8)
    }
    g.rotate(tau/4)
  }
  // The oldest tyre marks have faded into the paint. Do not muddy the
  // hard edge which has to be readable even at night.
  g.save()
  g.beginPath()
  g.arc(0,0,r-5.6,0,tau)
  g.clip()
  for(let i=0;i<164;i++) {
    g.save()
    const d=Math.sqrt(random())*(r-6), t=random()*tau
    g.translate(Math.sin(t)*d,Math.cos(t)*d)
    const radius=random()*20+4, a=random()*tau, b=a+.3+random()*2
    line(radius,.26,'#08101932',a,b)
    line(radius+1.59,.26,'#08101932',a,b)
    g.restore()
  }
  g.restore()
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// Keep aggregate at centimetre scale under the car without a valley-sized
// texture. One filtered lookup gives both flecks and roughness variation.
function deckGrain() {
  const n=256, data=new Uint8Array(n*n*4)
  const random=generator()
  for(let i=0;i<data.length;i+=4) {
    const v=(random()+random())*.5
    data[i]=v*255
    data[i+1]=198+v*57
    data[i+3]=255
  }
  const map=new T.DataTexture(data,n,n)
  map.generateMipmaps=true
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.repeat.setScalar(2*deckRadius/3.6)
  map.needsUpdate=true
  return map
}

function festivalBanner() {
  const c=document.createElement('canvas')
  c.width=1024
  c.height=256
  const g=c.getContext('2d')!
  g.fillStyle=ink
  g.fillRect(0,0,1024,256)
  for(let end=0;end<2;end++) {
    g.fillStyle=red
    g.fillRect(0,0,1024,14)
    for(let i=0;i<2;i++) {
      g.fillStyle=i?blue:white
      g.beginPath()
      g.moveTo(16+i*44,54)
      g.lineTo(46+i*44,54)
      g.lineTo(92+i*44,128)
      g.lineTo(46+i*44,202)
      g.lineTo(16+i*44,202)
      g.lineTo(62+i*44,128)
      g.fill()
    }
    g.translate(1024,256)
    g.rotate(Math.PI)
  }
  const name=arenaNameLines().map(word=>word.toUpperCase())
  g.textAlign='center'
  g.fillStyle=white
  if(name.length>1) {
    // Stacked between the chevrons, clear of the red edge stripes.
    g.font='italic 800 88px "Barlow Condensed", sans-serif'
    g.fillText(name[0],505,117,716)
    g.font='italic 800 112px "Barlow Condensed", sans-serif'
    g.fillText(name[1],505,224,716)
  } else {
    g.font='italic 800 153px "Barlow Condensed", sans-serif'
    g.fillText(name[0],505,179,716)
  }
  const banner=new T.CanvasTexture(c)
  banner.colorSpace=T.SRGBColorSpace
  return banner
}

// The short pennants follow the airfield windsock. Pin their near edge to
// each tower, moving only the cloth, and freeze them for reduced motion.
function pennants(ctx:FieldContext,count:number) {
  const airTime=ctx.motion===false?new T.Uniform(0):terrainFor(ctx.track).time
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false})
  material.onBeforeCompile=shader=>{
    shader.uniforms.airTime=airTime
    shader.vertexShader='uniform float airTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      float u=uv.x;
      float gust=4.6*airTime+dot(instanceMatrix[3].xz,vec2(.52,.22))-u*8.;
      vec3 transformed=vec3(3.9*u,(uv.y-.5)*(1.75-1.63*u)-u*.52+.19*u*sin(gust),
        u*.41*cos(gust));
      vColor.rgb*=.79+.21*sin(gust+1.3);
    `)
  }
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1,12,1),material,count)
  mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(1.95,0,0),2.6)
  mesh.name='Karmageddon · pennants'
  return mesh
}

export function arenaFloor(ctx:FieldContext,drivers:number,layout:ArenaLayout='ring') {
  const town=layout==='town'
  const center=airstripFrame(ctx.track).at(274)
  function ground(a:number,r:number) {
    return ctx.ground(center.x+Math.sin(a)*r,center.z+Math.cos(a)*r)
  }
  // The new footprint straddles a slope. Measure both extremes so no
  // fence pokes through the paint and the outer skirt reaches the field.
  let high=ctx.ground(center.x,center.z), low=high
  for(let i=0;i<64;i++) {
    const a=i*tau/64
    for(let j=1;j<=8;j++) {
      const y=ground(a,deckRadius*j/8)
      high=Math.max(high,y)
      low=Math.min(low,y)
    }
  }
  const root=new T.Group()
  root.name='Flugvöllur · Karmageddon'
  root.position.set(center.x,high+1.58,center.z)
  ctx.root.add(root)
  let scene:T.Object3D=ctx.root
  while(scene.parent) scene=scene.parent
  clearDeck(scene,center.x,center.z)
  const mat=new T.MeshStandardMaterial({
    map:festivalFloor(ctx.winter,drivers,town),roughnessMap:deckGrain(),
    roughness:ctx.light==='rain'?.57:.98,metalness:.045,envMapIntensity:.21,
  })
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      T.ShaderChunk.roughnessmap_fragment+'\n diffuseColor.rgb *= .68 + texelRoughness.r * .64;')
  }
  mat.userData.castShadow=false
  const pad=new T.Mesh(new T.CircleGeometry(deckRadius,192),mat)
  pad.rotation.x=-Math.PI/2
  pad.receiveShadow=true
  pad.name='Arena floor'
  root.add(pad)
  const depth=root.position.y-low+1
  const plinth=new T.Mesh(new T.CylinderGeometry(deckRadius,deckRadius,depth,192,1,true),
    new T.MeshStandardMaterial({color:0x253142,roughness:.92}))
  plinth.material.userData.castShadow=false
  plinth.position.y=-depth/2
  root.add(plinth)

  const gates=8, segments=town?0:96
  const lamps=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),segments+gates*6)
  const posts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.54,metalness:.62}),gates*8)
  const sponsor=new T.InstancedMesh(new T.PlaneGeometry(10,2.5),
    new T.MeshBasicMaterial({map:festivalBanner(),color:ctx.light==='day'?0xffffff:0xc7dcf1}),gates)
  const cloth=pennants(ctx,gates*2)
  lamps.name='Karmageddon · edge lights and floodlights'
  posts.name='Karmageddon · towers'
  sponsor.name='Karmageddon · banners'
  const matrix=new T.Matrix4(), scale=new T.Vector3(),colour=new T.Color()
  function place(mesh:T.InstancedMesh,i:number,a:number,r:number,y:number,w:number,h:number,d:number,c?:number) {
    matrix.makeRotationY(a+Math.PI)
    matrix.scale(scale.set(w,h,d))
    matrix.setPosition(Math.sin(a)*r,y,Math.cos(a)*r)
    mesh.setMatrixAt(i,matrix)
    if(c!==undefined) mesh.setColorAt(i,colour.setHex(c))
  }
  const rim=arenaRadius+.69
  for(let i=0;i<segments;i++) {
    const tint=i%2?0xff481e:0xffd8ae
    place(lamps,i,i*tau/segments,rim,.022,tau*rim/segments-.13,.042,.24,tint)
  }
  // Leave room beyond the chase camera even when a driver is reversing
  // towards the edge. Each floodlight reaches its own patch of ground.
  const towers=arenaRadius+18
  for(let i=0;i<gates;i++) {
    const a=i*tau/gates
    place(sponsor,i,a,towers,3.12,1,1,1)
    for(const side of [-1,1]) {
      const j=i*2+Number(side===1), b=a+side*Math.atan2(4.56,towers)
      const r=Math.hypot(towers+.15,4.56)
      const foot=ground(b,r)-root.position.y-.66
      place(posts,4*j,b,r,(foot+4.6)/2,.27,4.6-foot,.28,0x232834)
      place(posts,4*j+1,b,r,5.05,2.14,1.25,.42,0x26394d)
      place(posts,4*j+2,b,r,4.48,2.33,.18,.52,0xe54a21)
      place(posts,4*j+3,b,r,6.7,.115,2.4,.115,0x96b2bd)
      matrix.makeRotationY(Math.atan2(.39,-.92))
      matrix.setPosition(Math.sin(b)*r,6.93,Math.cos(b)*r)
      cloth.setMatrixAt(j,matrix)
      cloth.setColorAt(j,colour.setHex(side===1?0xff5026:0x7affff))
      for(let k=0;k<3;k++) place(lamps,segments+j*3+k,b,r-.22,4.76+k*.33,1.88,.22,.16,0xffecd2)
    }
  }
  root.add(posts,lamps,sponsor,cloth)
  return root
}

// The airfield's inflatable race pylons stand on the runway under the deck
// and poke up through it, where cars would drive through them. Drop every
// pylon triangle over the deck; the pylons beyond its rim stay.
export function clearDeck(scene:T.Object3D,x:number,z:number,reach=deckRadius) {
  const gates=scene.getObjectByName(airRaceGateName)
  if(!(gates instanceof T.Mesh) || !gates.geometry.index) return
  const geometry:T.BufferGeometry=gates.geometry, index=geometry.index!, p=geometry.getAttribute('position')
  const over=(v:number)=>Math.hypot(p.getX(v)-x,p.getZ(v)-z)<reach
  const kept:number[]=[]
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(!over(a) && !over(b) && !over(c)) kept.push(a,b,c)
  }
  if(kept.length<index.count) geometry.setIndex(kept)
}

// One instanced batch retains recent pairs of skid marks from the entire
// field. Sampling in metres keeps wheel prints joined on a 30 or 120 Hz host.
export function arenaSkids(root:T.Group) {
  const detail=activeGraphics().particles
  const budget=detail==='high'?2304:detail==='medium'?1536:768
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0, 1,0,0, 1,1,0, -1,1,0,
  ],3))
  geometry.setIndex([0,1,2,0,2,3])
  geometry.instanceCount=0
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(budget*8),8).setUsage(T.DynamicDrawUsage)
  const path=new T.InterleavedBufferAttribute(buffer,4,0)
  const imprint=new T.InterleavedBufferAttribute(buffer,4,4)
  geometry.setAttribute('path',path)
  geometry.setAttribute('imprint',imprint)
  const now={value:0}
  const marks=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{now},transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      uniform float now;
      attribute vec4 path, imprint;
      varying vec2 samplePos;
      varying float strength;
      void main() {
        float u=position.x, v=position.y;
        vec2 delta=path.zw-path.xy;
        vec2 axis=delta/max(.001,length(delta));
        vec2 p=mix(path.xy,path.zw,v)+vec2(-axis.y,axis.x)*imprint.z*u;
        p+=axis*(v-.5)*.046;
        strength=imprint.y*(1.-smoothstep(1.3,4.5,now-imprint.x));
        strength*=1.-smoothstep(${arenaRadius.toFixed(2)},${(deckRadius-.2).toFixed(2)},length(p));
        samplePos=vec2(u,imprint.w+v*length(delta));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,.008,p.y,1.);
      }`,
    fragmentShader:`
      varying vec2 samplePos;
      varying float strength;
      void main() {
        float edge=1.-smoothstep(.7,1.,abs(samplePos.x));
        float tread=.82+.18*cos(samplePos.y*28.+abs(samplePos.x)*3.);
        gl_FragColor=vec4(.025,.038,.061,edge*tread*strength);
      }`,
  }))
  marks.name='Arena tyre marks'
  marks.frustumCulled=false
  marks.renderOrder=-1
  root.add(marks)
  let head=0
  const prev=Array.from({length:16},()=>({valid:false,x:0,z:0,travel:0}))
  return (time:number,slot:number,x:number,z:number,yaw:number,rear:number,wide:boolean,alpha:number)=>{
    now.value=time
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    for(let side=0;side<2;side++) {
      const p=prev[2*slot+side]
      if(alpha<=0) { p.valid=false; continue }
      const width=(wide?.87:.81)*(side*2-1)
      const wx=x+cs*width-sn*rear,wz=z+sn*width+cs*rear
      const length=Math.hypot(wx-p.x,wz-p.z)
      if(p.valid && length<.38) continue
      if(p.valid && length<3.8) {
        path.setXYZW(head,p.x,p.z,wx,wz)
        imprint.setXYZW(head,time,alpha,wide?.31:.154,p.travel)
        p.travel+=length
        // Upload just the new segments in one contiguous range, or two
        // when this circular buffer wraps before the next draw.
        const ranges=buffer.updateRanges, last=ranges[ranges.length-1]
        if(last && last.start+last.count===head*8) last.count+=8
        else if(ranges.length<2) buffer.addUpdateRange(head*8,8)
        else {
          buffer.clearUpdateRanges()
          buffer.addUpdateRange(0,budget*8)
        }
        buffer.needsUpdate=true
        head=(head+1)%budget
        geometry.instanceCount=Math.min(geometry.instanceCount+1,budget)
      }
      p.x=wx; p.z=wz; p.valid=true
    }
  }
}
