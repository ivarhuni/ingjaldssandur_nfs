import * as T from 'three'
import { activeGraphics } from './graphics'
import { storyRoute } from './story-play'
import { meadowLight, sequence } from './wild-verge-plants'
import type { FieldContext } from './field'
import type { terrainFor } from './terrain-height'

// Short, grazed grass for the opening chapter. The cream flower echoes
// the daisies on the brook page. Only some of the plants are in bloom.
function tuft() {
  const vertices:number[]=[],tints:number[]=[],faces:number[]=[]
  const color=new T.Color()
  function vertex(x:number,y:number,z:number,hex:number) {
    color.setHex(hex)
    vertices.push(x,y,z)
    tints.push(color.r,color.g,color.b)
    return vertices.length/3-1
  }
  const random=sequence(721)
  for(let i=0;i<9;i++) {
    const angle=i*2.4,u=Math.cos(angle),v=Math.sin(angle)
    const r=random()*.26,h=.12+.13*random(),w=.024+.023*random()
    const lean=.055+.115*random()
    const k=vertex(r*u+w*v,-.025,r*v-w*u,0x25361d)
    vertex(r*u-w*v,-.025,r*v+w*u,0x344321)
    vertex((r+lean*.31)*u+w*v*.57,h*.72,(r+lean*.31)*v-w*u*.57,0x728b46)
    vertex((r+lean*.31)*u-w*v*.57,h*.72,(r+lean*.31)*v+w*u*.57,0x526c37)
    vertex((r+lean)*u,h,(r+lean)*v,i%3?0x8fa158:0xb3b268)
    faces.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4)
  }
  const stalk=vertices.length/3
  vertex(-.012,-.015,0,0x485530)
  vertex(.012,-.015,0,0x485530)
  vertex(.03,.235,0,0x9ca84f)
  vertex(.046,.235,0,0x9ca84f)
  faces.push(stalk,stalk+1,stalk+2,stalk+2,stalk+1,stalk+3)
  const heart=vertex(.038,.259,0,0xffcb32)
  function petal(index:number,radius:number,up:number,hex:number) {
    const a=index*Math.PI/3
    const z=Math.sin(a)*radius
    return vertex(.038+Math.cos(a)*radius,.235+up+z*.42,z,hex)
  }
  for(let i=0;i<6;i++) {
    const k=petal(i-.5,.027,0,0xe2a533)
    petal(i+.5,.027,0,0xfbb832)
    petal(i-.31,.076,.015,0xfff6da)
    petal(i+.31,.076,.022,0xe7dfc6)
    faces.push(heart,k,k+1,k,k+1,k+2,k+2,k+1,k+3)
  }
  const g=new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  const blossom=new Float32Array(vertices.length/3)
  blossom.fill(1,stalk)
  g.setAttribute('blossom',new T.BufferAttribute(blossom,1))
  return g
}

function grassMaterial(driver:T.Vector3,light:FieldContext['light']) {
  const m=new T.MeshBasicMaterial({color:meadowLight[light],side:T.DoubleSide,vertexColors:true,toneMapped:false})
  m.userData.castShadow=false
  m.customProgramCacheKey=()=> 'grazing-meadow'
  m.onBeforeCompile=shader=>{
    shader.uniforms.driver={value:driver}
    shader.vertexShader=`
      attribute float blossom, inBloom;
      uniform vec3 driver;
    `+shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      vec3 root=instanceMatrix[3].xyz;
      float range=length(root-cameraPosition);
      float growth=1.-smoothstep(24.,43.,range);
      vec2 away=root.xz-driver.xz;
      float clear=smoothstep(1.55,2.95,length(away));
      float tip=max(0.,position.y);
      float wave=.12*sin(driver.y*1.86+root.z*.9+root.x*.4)+.05*sin(driver.y*2.7+root.x*.39);
      vec3 transformed=position;
      // Roots have independent yaw but share a downwind direction. Undo
      // the root's horizontal rotation and scale before applying the bend.
      vec2 push=wave*vec2(.92,.39)+.4*(1.-clear)*away/max(1.,length(away));
      mat2 axes=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
      transformed.xz+=tip*(push*axes)/dot(axes[0],axes[0]);
      transformed.y*=mix(.045,1.,clear);
      // Contract the whole flower into its root instead of alpha testing
      // little white petals or leaving coloured pixels under the tyres.
      transformed*=growth*mix(1.,inBloom*clear,blossom);
    `)
  }
  return m
}

export function makePasture(ctx:Pick<FieldContext,'root'|'winter'|'motion'|'light'>,land:ReturnType<typeof terrainFor>) {
  if(ctx.winter || activeGraphics().model!=='high')return
  const driver=new T.Vector3()
  const random=sequence(271102)
  const [calls,[pen]]=storyRoute('sheep')
  const markers=[...calls,pen]
  const last=calls.at(-1)!
  const door=Math.atan2(pen.x-last.x,pen.z-last.z)
  const u=Math.sin(door),v=Math.cos(door)
  const eligible=(x:number,z:number)=>{
    const dx=x-pen.x,dz=z-pen.z
    // Leave the fold and its open approach clear, including the flared rails.
    if(Math.abs(dx*v-dz*u)<7.3 && Math.abs(dx*u+dz*v-3)<10)return false
    for(const mark of markers) {
      if(Math.abs(Math.hypot(x-mark.x,z-mark.z)-mark.radius)<.86)return false
    }
    return land.roadEdge(x,z)>1.55 && land.stripOffset(x,z)>2 && !land.inYard(x,z,.75) &&
      land.nearbyRiver(x,z)>12 && !land.wet(x,z)
  }

  const count=2800
  const shape=tuft()
  const grass=new T.InstancedMesh(shape,grassMaterial(driver,ctx.light),count)
  grass.name='Heim · grazing meadow'
  const bloom=new T.InstancedBufferAttribute(new Float32Array(count),1)
  shape.setAttribute('inBloom',bloom)
  const matrix=new T.Matrix4(),scale=new T.Vector3(),tone=new T.Color()
  let n=0
  // Stretched, broken drifts across the hillside. Each little group shares
  // a colour and a chance of flowering. No evenly spaced rows or dots.
  for(let group=0;group<230 && n<count;group++) {
    const cx=13+95*random(),cz=-10+90*random()
    const warmth=random(),flowers=random()<.30
    const length=2+6*random(),amount=9+Math.floor(8*random())
    for(let i=0;i<amount && n<count;i++){
      const along=(random()-.5)*length
      const x=cx+along,z=cz+.39*along+(random()-.5)*2.9
      if(!eligible(x,z))continue
      const y=land.height(x,z)
      const dx=(land.height(x+.35,z)-land.height(x-.35,z))/.7
      const dz=(land.height(x,z+.35)-land.height(x,z-.35))/.7
      if(dx*dx+dz*dz>.2)continue
      const angle=random()*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle)
      matrix.makeRotationY(angle).setPosition(x,y,z)
      matrix.elements[1]=dx*c-dz*s
      matrix.elements[9]=dx*s+dz*c
      const size=.84+random()*.45
      matrix.scale(scale.set(size,.63+random()*.49,size))
      grass.setMatrixAt(n,matrix)
      grass.setColorAt(n,tone.setRGB(.75+.37*warmth,.92+.1*random(),1.07-.29*warmth))
      bloom.setX(n,flowers && random()<.46?1:0)
      n++
    }
  }
  grass.count=n
  grass.computeBoundingSphere()
  const {center,radius}=grass.boundingSphere!
  // Allow for the follow camera behind the driver and the 43 m wind field.
  const reach=(radius+65)**2
  ctx.root.add(grass)
  return (dt:number,x:number,z:number)=>{
    grass.visible=(x-center.x)**2+(z-center.z)**2<reach
    driver.x=x
    driver.z=z
    if(ctx.motion!==false)driver.y+=dt
  }
}
