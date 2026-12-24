import * as T from 'three'
import { Figure, cream, gold, ink, red } from './story-figure'

// Storybook visitors, staged for the family album. Colour and scale help
// distinguish them at a distance. These encounters are fictional.
const snow=0xfffdf3, charcoal=0x162237, coral=0xf14b21
const surface=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.63})

function eye(f:Figure,x:number,y:number,z:number,side:number,rim:number) {
  f.oval(rim,x,y,z*side,3.85,4.2,1.34)
  f.oval(0x101721,x,y,z*side+side*.94,2.92,3.18,1.08)
  f.oval(snow,x+.84,y+1.08,z*side+side*1.94,.92,.98,.32)
}

function seabird(index:number) {
  const root=new T.Group()
  const f=new Figure(surface())
  const puffin=index===0, gull=index===1
  const coat=gull?0x8498ab:charcoal, breast=puffin?0x202739:gull?snow:ink
  const foot=gull?0xd49646:puffin?coral:0xc24c46
  const height=puffin?26:gull?33:31
  const legs=[-1,1].map(side=>{
    f.line(foot,1.76,[0,0,0],[-2,-height*.48,0],[1,1.8-height,0])
    const toes=height-1.78
    f.oval(foot,4,-toes,0,7.5,1.92,3.6)
    for(const i of [-1,0,1])f.oval(foot,9,-toes,3.4*i,5,1.67,1.6)
    return f.joint(root,'Feet',side*4,height,side*7.8)
  })
  // The gull sits more horizontally than the upright puffin.
  const tilt=puffin?.98:.26
  f.oval(breast,0,0,0,28,18.9,17,tilt)
  f.oval(snow,puffin?4:0,-4,0,25.9,15.7,16.7,tilt)
  f.oval(coat,-6,5,0,24,14,16,tilt)
  for(const s of [-1,1]) {
    f.oval(coat,puffin?-18:-28,puffin?-13:3,s*4.4,13,3.4,5.3,puffin?.27:-.13)
    f.oval(coat,-6,3,s*12,21,11.6,6.46,tilt*.83)
    for(let i=0;i<4;i++) f.oval(gull?0x4f6176:0x31445b,-15-i*2.5,2+i*.7-(puffin?i*3.2:0),
      s*(18-i*.85),10-i,1.5,1.14,tilt*.71)
    if(!puffin) f.oval(snow,-16,4,16.8*s,7.5,2.4,2.3,.14)
  }
  const body=f.joint(root,'Plumage',0,height,0)
  f.oval(gull?snow:charcoal,0,0,0,puffin?16:13,14.5,13.5)
  for(const s of [-1,1]) {
    if(puffin) {
      f.oval(cream,2,-1.9,s*6.3,12.6,10.4,8.1,.18)
      f.oval(0x27384d,4,-1.8,s*13.6,2.68,5.5,.76,-.34)
    }
    eye(f,puffin?4:4.6,1,puffin?14.1:12,s,puffin?coral:gull?gold:0xf54c19)
  }
  if(puffin) {
    f.oval(coral,19,-3,0,12,7.1,5,-.37)
    f.oval(gold,14.4,-1.4,0,5,8.5,5.8,.31)
    f.oval(0x39718b,12.9,-1.4,0,3.96,7,6,.29)
    for(const s of [-1,1]) {
      f.oval(gold,10,-6.2,6.2*s,2.5,2.5,1.3)
      f.line(ink,.47,[12,-4,6*s],[19,-5,5*s],[28,-7,2.8*s])
    }
  } else {
    f.oval(gull?gold:coral,gull?20:25,-2.6,0,gull?11:16,gull?3.3:2.46,3.1,-.1)
    if(gull)f.oval(red,26,-4.65,0,2.35,1.46,2.49)
  }
  const head=f.joint(body,'Head',puffin?9:17,puffin?22:15.3)
  root.scale.setScalar(.012)
  return {root,pose(time:number,excited:number,moving:number,look=0,blend=1,facing=gull?-1:1){
    const walk=Math.sin(time*9)*moving
    legs[0].rotation.z=walk*.19
    legs[1].rotation.z=-walk*.19
    body.position.y=height+Math.abs(walk)*1.4
    body.rotation.z=.025*Math.sin(time*3)+excited*.12
    // facing: the gull stands to the left. A nudge towards the bill shows the
    // profile, the other way brings the face around to the photographer.
    const profile=look===facing
    const pitch=look?(profile?.16:-.16):.075*Math.sin(time*3.7)+excited*.21
    const yaw=look?facing*(profile?.12:-.76):-.2+.23*Math.sin(time*1.7)-excited*.57
    head.rotation.z=T.MathUtils.lerp(head.rotation.z,pitch,blend)
    head.rotation.y=T.MathUtils.lerp(head.rotation.y,yaw,blend)
  }}
}

function trout(index:number) {
  const root=new T.Group()
  const f=new Figure(surface())
  const back=[0x20667c,0x81593d,0x20434c][index]
  const flank=[0x68cbd2,0xefbc61,0xe57960][index]
  const fin=[0x326da0,0xb45829,0xd14a2d][index]
  f.oval(flank,0,0,0,37,11.9,10.4)
  f.oval(back,-2,4.4,0,33.8,8.6,10)
  f.oval(cream,3,-4.9,0,31.8,7.6,9.36)
  f.oval(flank,22,-.3,0,14.7,9.76,8.6)
  f.oval(fin,-6,12,0,9.8,4.38,1.42,-.3)
  for(const s of [-1,1]) {
    f.oval(fin,8,-5,s*9.38,9.7,3.56,1.8,.35)
    for(let i=0;i<7;i++) {
      const x=-22+i*5.4
      f.oval(i%2?gold:snow,x,5+i%3*2,s*(10*Math.sqrt(1-(x/33)**2)),1.16,1.16,1.16)
    }
    eye(f,24,2,8.43,s,gold)
    f.line(ink,.55,[28,-3.25,8*s],[32,-4.55,5.9*s],[36,-3.55,1.84*s])
  }
  f.joint(root,'Scales')
  for(const s of [-1,1])f.oval(fin,-7,s*5.1,0,12.4,4.7,2.62,-s*.53)
  const tail=f.joint(root,'Tail',-30)
  root.scale.setScalar(.012)
  return {root,pose(time:number,excited:number){
    tail.rotation.y=Math.sin(time*(excited?19:10))*.54
    root.rotation.x=.15+Math.sin(time*2)*.08
  }}
}

export function visitors(birds:boolean) {
  return [0,1,2].map(i=>birds?seabird(i):trout(i))
}

export function fishingKit() {
  const root=new T.Group()
  const f=new Figure(surface())
  f.oval(red,0,0,0,.112,.158,.112)
  f.oval(snow,0,.046,0,.112,.082,.112)
  f.oval(ink,0,.194,0,.023,.18,.023)
  f.oval(gold,0,.325,0,.035,.072,.035)
  const float=f.joint(root,'Float')
  const rings=[0,1,2].map(()=>{
    const mesh=new T.Mesh(new T.RingGeometry(.96,1,56),
      new T.MeshBasicMaterial({color:0xe2fffe,transparent:true,depthWrite:false}))
    mesh.rotation.x=-Math.PI/2
    root.add(mesh)
    return mesh
  })
  const spray=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({color:0xd6fcff}),16)
  const drop=new T.Matrix4()
  spray.frustumCulled=false
  root.add(spray)
  const tip=new T.Vector3(1.12,.93,3.02)
  const butt=new T.Vector3(1.79,.24,5.11)
  const direction=tip.clone().sub(butt).normalize()
  const up=new T.Vector3(0,1,0)
  const rod=(colour:number,a:number,b:number,r:number)=>{
    f.add(colour,new T.CylinderGeometry(r*.9,r,tip.distanceTo(butt)*(b-a),12)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,direction))
      .translate(...butt.clone().lerp(tip,(a+b)/2).toArray()))
  }
  rod(0x16385b,0,1,.026)
  for(const a of [.46,.49,.72,.91])rod(gold,a,a+.018,.031)
  rod(coral,.95,1.01,.03)
  const shaft=f.joint(root,'Rod')
  const points=new T.BufferAttribute(new Float32Array(3*18),3)
  const line=new T.Line(new T.BufferGeometry().setAttribute('position',points),new T.LineBasicMaterial({color:0xd9faff}))
  line.frustumCulled=false
  root.add(line)
  return {root,update(x:number,fish:number,time:number,ready:boolean,reward:number,pan:number) {
    // Two short arcs of drops when the fish jumps and lands.
    const splash=reward<.55?reward/.23:(reward-.63)/.27
    spray.visible=splash>0 && splash<1
    if(spray.visible) {
      for(let i=0;i<16;i++) {
        const a=i*Math.PI/8, d=(.13+splash*.42)*(1+i%3*.12)
        const size=.026*(1-splash*.52)
        drop.makeScale(size,size*1.47,size)
        drop.setPosition(fish+Math.sin(a)*d,(1.2+(i%5)*.24)*splash*(1-splash), Math.cos(a)*d-.15)
        spray.setMatrixAt(i,drop)
      }
      spray.instanceMatrix.needsUpdate=true
    }
    shaft.position.x=pan*.56
    const dip=ready ? -.055+.104*Math.sin(time*6.4) : .05+.028*Math.sin(time*3)
    float.position.set(x,dip,.57+reward*1.71)
    for(let i=0;i<points.count;i++) {
      const t=i/(points.count-1)
      points.setXYZ(i,(tip.x+shaft.position.x)*(1-t)+x*t,tip.y*(1-t)+(float.position.y+.335)*t-.55*t*(1-t),
        tip.z*(1-t)+float.position.z*t)
    }
    points.needsUpdate=true
    for(let i=0;i<rings.length;i++) {
      const age=(time*.68+i/3)%1
      const ring=rings[i]
      ring.position.set(fish,.045,0)
      ring.scale.setScalar(.24+age*.74)
      ring.material.opacity=.82*(1-age)
    }
  }}
}
