import * as T from 'three'
import type { FieldContext } from './field'
import type { RoamDrive } from './roam-drive'
import { Parts, tau } from './story-machinery-parts'

const ink=0x182039, blue=0x185173, teal=0x138a9a, red=0xcc3e26, cream=0xfff1ae,
  gold=0xffc334, bronze=0xb4671a, ice=0x3cf4ff
const seam=1.39, back=-.96

// Painted staves, a recessed lining and a handful of brass coins. Keep
// the space below the rim hollow so there is something to see on opening.
function coffer() {
  const p=new Parts()
  p.box(ink,[3.12,.96,1.87],[0,.35,0])
  p.box(blue,[3.33,.19,2.07],[0,.12,0])
  p.box(bronze,[3.29,.075,2.05],[0,.245,0])
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const paint=i===1?0xee582b:red
      p.box(paint,[3.15,.325,.14],[0,.454+.349*i,.914*s])
      p.box(paint,[.14,.325,1.73],[1.51*s,.454+.349*i,0])
    }
    p.box(gold,[3.23,.098,.204],[0,seam-.065,.9*s])
    p.box(gold,[.165,.098,1.64],[1.53*s,seam-.065,0])
    p.box(ink,[.074,.31,.66],[1.59*s,.82,0])
    p.add(gold,new T.TorusGeometry(.244,.053,6,12).rotateY(Math.PI/2).translate(1.65*s,.68,0))
    p.bar(bronze,.085,[1.66*s,.89,-.3],[1.66*s,.89,.3],8)
    for(const x of [-1.15,1.15]){
      p.box(ink,[.35,1.17,.109],[x,.775,s*1.006])
      p.box(gold,[.228,1.17,.115],[x,.775,s*1.014])
      for(const y of [.38,1.13])p.bar(cream,.058,[x,y,1.06*s],[x,y,1.093*s],8,.044)
    }
  }
  for(const s of [-1,1])for(const x of [.67,.89]){
    p.add(cream,new T.BoxGeometry(.105,.105,.026).rotateZ(Math.PI/4).translate(x*s,.809,.991))
  }
  for(let i=0;i<19;i++){
    const a=i*2.4, r=Math.sqrt(i/19)
    const x=1.23*r*Math.cos(a),z=.6*r*Math.sin(a)
    const h=1.25-.27*r+.068*Math.sin(i*7)
    p.bar(bronze,.204,[x,.81,z],[x,h,z],10)
    p.bar(i%3?gold:cream,.217,[x,h,z],[x,h+.056,z],10,.189)
  }
  return p
}

// The local origin is the rear hinge, so the carved clasp lifts clear
// of the painted front when the lid opens.
function hoopedLid() {
  const p=new Parts()
  function arch(r:number){
    return Array.from({length:13},(_,i):[number,number]=>{
      const a=i*Math.PI/12
      return [-back+r*Math.cos(a),.91*r*Math.sin(a)]
    })
  }
  p.profile(ink,3.23,0,arch(.997),0)
  for(let i=0;i<10;i++){
    const a=(i+.5)*Math.PI/10
    p.box(i%2?blue:teal,[3.13,.067,.298],[0,.915*Math.sin(a),-back+Math.cos(a)],0,Math.PI/2-a)
  }
  for(const s of [-1,1]){
    p.profile(blue,.035,1.622*s,arch(.92),0)
    for(const x of [1.15,1.536]) {
      const rim=arch(1.078).concat(arch(.972).reverse())
      p.profile(gold,x===1.15?.245:.152,s*x,rim,0)
    }
    for(const angle of [.27,.77,1.27,1.87,2.37,2.87]){
      const y=.984*Math.sin(angle),z=1.078*Math.cos(angle)
      p.bar(cream,.055,[s*1.15,y*.95,-back+z*.95],[s*1.15,y*1.025,-back+z*1.025],7,.044)
    }
    p.bar(ink,.108,[s*.83,0,0],[s*1.39,0,0],10)
    p.bar(gold,.123,[s*.97,0,0],[s*1.25,0,0],10)
  }
  p.box(blue,[2.85,.047,1.63],[0,-.02,.96])
  for(const s of [-1,1]){
    p.box(gold,[2.65,.042,.052],[0,-.049,.96+s*.69])
    p.box(gold,[.052,.042,1.35],[s*1.303,-.049,.96])
    for(const z of [.68,.96,1.24])p.add(cream,new T.BoxGeometry(.143,.05,.143)
      .rotateY(Math.PI/4).translate(s*1.081,-.051,z))
  }
  p.box(gold,[3.25,.115,.12],[0,.03,1.984])
  p.box(gold,[.29,.59,.16],[0,-.083,2.017])
  // An eight-point knitted rosette surrounds the keyhole.
  for(let i=0;i<2;i++)p.add(ink,new T.BoxGeometry(.708,.708,.142)
    .rotateZ(i*Math.PI/4).translate(0,-.367,2.112))
  for(let i=0;i<2;i++)p.add(gold,new T.BoxGeometry(.574,.574,.078)
    .rotateZ(i*Math.PI/4).translate(0,-.367,2.209))
  p.bar(cream,.234,[0,-.367,2.23],[0,-.367,2.282],12,.207)
  p.bar(ink,.088,[0,-.306,2.28],[0,-.306,2.3],10)
  p.box(ink,[.092,.15,.039],[0,-.431,2.294])
  return p
}

// Five folded points. The deep rim and warm shadow on the lower facets
// keep the silhouette intact against both snow and the setting sun.
function star() {
  const position:number[]=[],rgb:number[]=[]
  const color=new T.Color()
  function vertex(i:number,r:number,z:number,paint:number) {
    const a=i*Math.PI/5
    const s=i%2?.5*r:r
    position.push(-Math.sin(a)*s,Math.cos(a)*s,z)
    color.setHex(paint)
    rgb.push(color.r,color.g,color.b)
  }
  for(let i=0;i<10;i++){
    const lip=i%2?0xffbc20:cream, face=i%2?0xff9413:gold
    vertex(i,1.09,0,0x8d370c);vertex(i+1,1.09,0,0x8d370c);vertex(i,.885,.153,lip)
    vertex(i,.885,.153,lip);vertex(i+1,1.09,0,0x8d370c);vertex(i+1,.885,.153,lip)
    vertex(i,.885,.153,face);vertex(i+1,.885,.153,face);vertex(i,0,.46,cream)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  return g
}

function bloom() {
  const g=new T.RingGeometry(0,1,24,6)
  const p=g.getAttribute('position')
  const colors=new T.BufferAttribute(new Float32Array(4*p.count),4)
  for(let i=0;i<p.count;i++){
    const d=p.getX(i)**2+p.getY(i)**2
    colors.setXYZW(i,1,1,1,.68*Math.max(0,1-d)**3)
  }
  g.setAttribute('color',colors)
  return g
}

// The seven named finds have a physical counterpart for children
// who cannot yet read the caption. Each is one small merged casting.
function keepsake(zone:string|undefined,root:T.Group,paint:T.Material) {
  const p=new Parts()
  function badge(color:number,outline:[number,number][],depth=.18,z=0){
    const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)))
    p.add(color,new T.ExtrudeGeometry(shape,{depth,bevelSegments:1,bevelThickness:.04,
      bevelSize:.04}).translate(0,0,z-depth/2))
  }
  const ring=(color:number,x:number,y:number,r:number)=>
    p.add(color,new T.TorusGeometry(r,.085,7,16).translate(x,y,0))
  switch(zone){
    case 'brekka': {
      ring(gold,0,.57,.173)
      p.bar(gold,.41,[0,-.22,0],[0,.43,0],14,.282)
      p.bar(red,.402,[0,.01,0],[0,.144,0],14,.373)
      p.bar(bronze,.553,[0,-.406,0],[0,-.213,0],14,.41)
      p.bar(cream,.57,[0,-.482,0],[0,-.397,0],14)
      p.oval(gold,[.157,.17,.157],[0,-.509,0])
      break
    }
    case 'hraun': {
      const heart:[number,number][]=[[0,-.59],[-.701,.123],[-.65,.422],[-.36,.58],[0,.34],
        [.36,.58],[.65,.422],[.701,.123]]
      badge(gold,heart,.19)
      badge(0xed2b32,heart.map(([x,y])=>[x*.87,y*.87]),.143,.137)
      p.oval(cream,[.129,.064,.02],[-.326,.34,.245])
      break
    }
    case 'alfadalur':
      for(const s of [-1,1])ring(gold,s*.189,.356,.166)
      ring(cream,0,.562,.156)
      p.oval(0x28d5a0,[.158,.158,.18],[0,.341,0])
      p.bar(gold,.087,[0,-.703,0],[0,.294,0],10)
      for(const y of [-.623,-.395])p.box(gold,[.331,.129,.174],[.156,y,0])
      break
    case 'vonarland':
      p.box(0xe69542,[.648,1.27,.618],[0,-.096,0],.037)
      p.box(cream,[.714,.132,.69],[0,-.607,0])
      p.box(gold,[.711,.135,.679],[0,.251,0])
      badge(red,[[-.343,.316],[-.367,.756],[-.148,.561],[0,.796],[.148,.561],[.367,.756],[.343,.316]],.56)
      p.add(gold,new T.BoxGeometry(.254,.254,.118).rotateZ(Math.PI/4).translate(0,-.148,.343))
      break
    case 'astun':
      p.box(gold,[.268,.866,.213],[0,-.089,0])
      p.box(bronze,[.087,.553,.061],[0,-.096,.105])
      ring(gold,0,-.594,.154)
      badge(gold,[[-.312,.276],[-.36,.533],[-.212,.744],[-.197,.477],[0,.372],
        [.197,.477],[.212,.744],[.36,.533],[.312,.276],[0,.122]])
      break
    case 'airport':
      p.oval(gold,[.141,.869,.147],[0,0,0])
      p.box(red,[1.63,.32,.13],[0,.132,-.03],.051)
      p.box(red,[.737,.195,.111],[0,-.601,-.05],.03)
      for(const s of [-1,1])p.box(cream,[.125,.327,.137],[s*.604,.132,-.03])
      p.oval(blue,[.129,.199,.086],[0,.212,.105])
      p.oval(ice,[.081,.049,.03],[0,.291,.179])
      break
    case 'saebol':
      for(let i=-4;i<=4;i++){
        const a=i*.279
        const r=1.145-.024*Math.abs(i)
        p.bar(i%2?0x9cdfff:0xf0fbff,.036,[0,-.475,0],[r*Math.sin(a),r*Math.cos(a)-.475,0],9,.176)
      }
      p.oval(cream,[.27,.268,.266],[0,-.268,.207])
      break
    default:return
  }
  const item=p.finish(root,'Keepsake · '+zone,paint)
  item.visible=false
  return item
}

type Site=Pick<FieldContext,'root'|'ground'|'motion'|'light'>&Partial<Pick<FieldContext,'lens'>>
type Find={x:number,z:number,kind:string,zone?:string}
type Traveller=Pick<RoamDrive,'x'|'z'|'yaw'|'recovered'>
/** A greeting on the way is worth a quarter of a bottle. */
export function courtesyStar(run:Pick<RoamDrive,'nitro'>) {run.nitro=Math.min(1,run.nitro+.25)}

const smooth=T.MathUtils.smoothstep

// Discoveries owns rewards, cooldowns and persistence. Only react to a
// change in availability. A resumed game must not replay old celebrations.
// slot: where in the picture, -1 to 1, the keepsake goes when it is out of its chest.
export function makeRoamTreasures<F extends Find>(ctx:Site,finds:readonly F[],discoveries:{available(find:F):boolean},
  reward?:(find:F)=>T.Object3D|undefined,slot?:(find:F)=>{x:number,y:number}|undefined) {
  const animated=ctx.motion!==false
  const root=new T.Group()
  root.name='Free Roam · finds'
  ctx.root.add(root)

  // The whole valley shares five batches. Fill only the visible prefix.
  const paint=new T.MeshLambertMaterial({vertexColors:true,emissive:0xffffff,
    emissiveIntensity:ctx.light==='aurora'?.65:.19})
  paint.userData.castShadow=false
  paint.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance*=diffuseColor.rgb;')
  }
  const props=finds.filter(f=>f.kind==='treasure')
    .map(find=>{
      const {x,z}=find
      const prize=reward?.(find)
      if(prize){prize.visible=false;root.add(prize)}
      return {find,y:ctx.ground(x,z),angle:NaN,age:discoveries.available(find)?-1:Infinity,remaining:1,
        slopeX:(ctx.ground(x+1,z)-ctx.ground(x-1,z))*.5,
        slopeZ:(ctx.ground(x,z+1)-ctx.ground(x,z-1))*.5,
        gift:prize??keepsake(find.zone,root,paint)}
    })
  const batches:T.InstancedMesh[]=[]
  function batch(name:string,geometry:T.BufferGeometry,material:T.Material,capacity=props.length){
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.name=name
    mesh.visible=false
    mesh.count=0
    batches.push(mesh)
    root.add(mesh)
    return mesh
  }
  const shell=(parts:Parts)=>parts.finish(new T.Group(),'Casting',paint).geometry
  const base=batch('Painted coffer',shell(coffer()),paint)
  const lid=batch('Hooped lid',shell(hoopedLid()),paint)
  const stars=batch('Folded stars',star(),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),11*props.length)
  const falloff=bloom()
  const shade=batch('Coffer shade',falloff,new T.MeshBasicMaterial({vertexColors:true,
    transparent:true,color:0x120c22,depthWrite:false,toneMapped:false}))
  const halo=batch('Lantern glow',falloff,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),3*props.length)
  halo.setColorAt(0,new T.Color(gold))
  // The prefix is rewritten every draw, including after a hidden frame.
  // Reuse its ranges rather than uploading every possible burst at once.
  const uploads=batches.flatMap(mesh=>{
    const buffers=[mesh.instanceMatrix]
    if(mesh.instanceColor)buffers.push(mesh.instanceColor)
    return buffers.map(buffer=>{
      buffer.setUsage(T.DynamicDrawUsage)
      buffer.onUpload(()=>buffer.clearUpdateRanges())
      return {mesh,buffer,range:{start:0,count:0}}
    })
  })
  const matrix=new T.Matrix4(), scale=new T.Vector3(), angles=new T.Euler(0,0,0,'YXZ')
  const warm=new T.Color(0xffac15), eye=new T.Vector3(), away=new T.Vector3()
  function put(mesh:T.InstancedMesh,x:number,y:number,z:number,yaw:number,r:number,pitch=0,roll=0) {
    matrix.makeRotationFromEuler(angles.set(pitch,yaw,roll))
    matrix.scale(scale.setScalar(r))
    mesh.setMatrixAt(mesh.count++,matrix.setPosition(x,y,z))
  }
  let time=0
  return {update(dt:number,run:Traveller){
    if(animated)time+=dt
    const camera=ctx.lens?.()
    if(camera)eye.setFromMatrixPosition(camera.matrixWorld)
    for(const mesh of batches)mesh.count=0
    for(let i=0;i<props.length;i++){
      const prop=props[i],{find,y,gift}=prop,{x,z}=find
      const dx=run.x-x,dz=run.z-z,d2=dx*dx+dz*dz
      const available=discoveries.available(find)
      if(gift)gift.visible=false
      if(available){prop.age=-1;prop.remaining=1}
      else if(!animated||run.recovered||d2>120*120)prop.age=Infinity
      else prop.age=Math.max(0,prop.age)+dt
      const age=prop.age, last=reward?1.65:1.5
      if(d2>265*265 || age>=last)continue
      const d=Math.sqrt(d2)
      const facing=Math.atan2(dx,dz)
      if(d<145){
        // Let the child approach from either side. The coffer settles
        // facing them before they arrive and stays put while it opens.
        if(Number.isNaN(prop.angle) || (available && d>18))prop.angle=facing
        const a=prop.angle
        if(!available)prop.remaining=Math.min(prop.remaining,smooth(d,.85,3.6))
        // An open chest never fills the picture: it goes before the lens comes to it.
        const clear=available||!camera?1:smooth(Math.hypot(eye.x-x,eye.z-z),6.5,11)
        const r=prop.remaining*clear*(1-smooth(age,.85,1.38))*(1-smooth(d,116,145))
        // Custom story prizes are already staged on the fence, bridge or
        // in the cabinet. Keep the same reward burst and discovery clock.
        if(r>0&&!reward){
          // A soft contact patch follows the meadow grade without another
          // shadow caster or a fresh sample of the terrain each frame.
          const footprint=3.24*r
          matrix.set(footprint,0,0,x, footprint*prop.slopeX,-footprint*prop.slopeZ,1,y+.062,
            0,-footprint,0,z, 0,0,0,1)
          shade.setMatrixAt(shade.count++,matrix)
          put(base,x,y,z,a,r)
          put(lid,x+back*r*Math.sin(a),y+seam*r,z+back*r*Math.cos(a),a,r,-1.92*smooth(age,0,.38))
          if(age>0){
            halo.setColorAt(halo.count,warm)
            put(halo,x,y+1.68*r,z,facing,3.6*r*smooth(age,.05,.39))
          }
        }
      }
      if(reward){
        const wave=animated?Math.sin(time*2.3+i*1.618):0
        const radius=(.85+.014*d)*(1-smooth(d,215,265))*(1-smooth(age,0,.47))
        if(radius>0){
          const h=y+3.83+.043*d+.15*wave+Math.max(0,age)*2
          put(stars,x,h,z,facing+.24*wave,radius,0,.13*wave)
          halo.setColorAt(halo.count,warm)
          put(halo,x,h,z,facing,2.41*radius)
        }
      }
      if(age>0){
        // Keep in front of the bonnet, so that it is seen at any speed.
        const t=age/last, drift=smooth(t,0,.53)
        const sx=Math.sin(run.yaw),cz=Math.cos(run.yaw)
        const lead=Math.max(0,2+dx*sx-dz*cz)*(1-drift)
        const fx=x+(run.x+3*sx-x)*drift+sx*lead,fz=z+(run.z-3*cz-z)*drift-cz*lead
        const fy=y+(ctx.ground(run.x,run.z)-y)*drift
        if(gift && age>.13){
          const tilt=find.zone==='airport'?-.56:find.zone==='astun'||find.zone==='alfadalur'?.46:0
          gift.visible=true
          if(reward){
            const rise=smooth(age,.13,.62)
            gift.position.set(fx,fy+1.34+rise*(2.7+.174*Math.sin(age*4)),fz)
            gift.rotation.set(-.12,-run.yaw+.49*Math.sin(t*tau),tilt,'YXZ')
            gift.scale.setScalar(1.31*rise*(1-smooth(t,.77,1)))
          }else{
            // Out of the chest, 1.2 m up, once round, and into its slot in the corner.
            const rise=smooth(age,.13,.5), home=smooth(age,.85,last)
            let size=1.31*rise
            gift.position.set(fx,fy+1.34+1.2*rise,fz)
            gift.rotation.set(-.12,-run.yaw+tau*smooth(age,.2,1),tilt,'YXZ')
            const corner=home>0?slot?.(find):undefined
            if(camera&&corner){
              away.set(corner.x,corner.y,.5).unproject(camera).sub(eye).normalize().multiplyScalar(5).add(eye)
              gift.position.lerp(away,home)
              size+=(.2-size)*home
            } else size*=1-home
            gift.scale.setScalar(size)
          }
          halo.setColorAt(halo.count,warm)
          put(halo,gift.position.x,gift.position.y,gift.position.z,-run.yaw,1.92*gift.scale.x)
        }
        if(reward)for(let j=0;j<10;j++){
          // Scatter to either side of the bonnet, leaving the centre of the lane easy to see.
          const side=j%2?-1:1, arc=.32+Math.floor(j/2)*.316
          const offset=side*4.08*Math.sin(arc)*smooth(t,0,.37)
          const h=fy+1.94+4*t*(1-t)*(.84+3*Math.cos(arc))
          const r=.35*smooth(t,0,.19)*(1-smooth(t,.56,1))
          put(stars,fx+cz*offset,h,fz+sx*offset,-run.yaw,r,0,side*(j+t*tau))
        }
      }
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.computeBoundingSphere()
    }
    for(const {mesh,buffer,range} of uploads){
      if(!mesh.visible)continue
      range.count=mesh.count*buffer.itemSize
      buffer.updateRanges[0]=range
      buffer.needsUpdate=true
    }
  }}
}
