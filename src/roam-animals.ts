import { fastNormals } from './fast-normals'
import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { birdRow } from './creatures/coats'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { standIns } from './creatures/standin'
import { Bird, BirdRig, wings } from './creatures/wing'
import type { FieldContext } from './field'
import type { RoamDrive } from './roam-drive'
import { landAt } from './terrain-height'
import { trot } from './story-world-flock'

type Zone={ x:number,z:number,id:string }
const tau=2*Math.PI
const smooth=T.MathUtils.smoothstep

// White gull with a swept grey mantle, black-tipped primaries and a gold bill.
// Each wing has a shoulder and a folding wrist. Carry their rotations on
// the instance so the flock can alternate flapping and gliding in one draw.
function gulls(count:number) {
  const position:number[]=[],colors:number[]=[],indices:number[]=[]
  const color=new T.Color(), white=0xfff9e9, grey=0xb9cbdb, coal=0x273445
  function vertex(x:number,y:number,z:number,tint:number) {
    color.setHex(tint)
    colors.push(color.r,color.g,color.b)
    position.push(x,y,z)
  }
  const body=[
    [-.36,.056,.011,.007,white],[-.26,.039,.082,.025,white],
    [-.10,.012,.072,.079,white],[.043,.006,.082,.094,white],
    [.145,.043,.055,.067,white],[.218,.078,.067,.068,white],
    [.265,.076,.051,.045,white],[.28,.069,.031,.021,0xfeb326],
    [.364,.063,.007,.011,0xe97715],
  ]
  for(let j=0;j<body.length;j++) {
    const [z,y,w,h,tint]=body[j]
    for(let k=0;k<8;k++){
      const a=tau*k/8, i=j*8+k, next=j*8+(k+1)%8
      const eye=j===5 && k%4===0
      vertex(w*Math.cos(a),y+Math.sin(a)*h,z,eye?coal:j<4&&k>0&&k<4?grey:tint)
      if(j)indices.push(i-8,next-8,i,next-8,next,i)
    }
  }
  const nose=(body.length-1)*8
  for(let i=1;i<7;i++)indices.push(0,i+1,i,nose,nose+i,nose+i+1)
  for(const sign of [-1,1]) {
    const spans=[
      [.043,.058,.153,-.125,grey],[.196,.118,.106,-.126,grey],
      [.385,.144,.152,-.045,white],[.558,.119,.109,-.036,grey],
      [.69,.067,.051,-.059,grey],[.796,.045,-.025,-.089,coal],
      [.853,.047,-.084,-.108,white],
    ]
    for(let j=0;j<spans.length;j++){
      const [x,y,fore,aft,tint]=spans[j],i=position.length/3
      vertex(x*sign,y,fore,tint)
      vertex(x*sign,y+.022,(fore+aft)*.5,tint)
      vertex((x-.013)*sign,y-.018,aft,j<4?white:coal)
      if(j)for(let n=i;n<i+2;n++)indices.push(n-3,n,n+1,n-3,n+1,n-2)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  fastNormals(geometry)
  const flight=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('flight',flight)
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.userData.castShadow=false
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 flight;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float span = abs(position.x) - .09;
        vec2 hinge = span < .295 ? flight.xy : flight.zw;
        hinge.y *= sign(position.x);
        if (span > 0.) objectNormal.xy = mat2(hinge.x,hinge.y,-hinge.y,hinge.x)*objectNormal.xy;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if (span > 0.) {
          vec2 wing = min(span,.295)*flight.xy + max(0.,span-.295)*flight.zw;
          transformed.x = sign(position.x)*(.09+wing.x);
          transformed.y += wing.y;
        }
      `)
  }
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.name='Free Roam · coastal gulls'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return {mesh,flight}
}

// The three grazing circles are play placements on dry, gently sloping
// ground near the discoveries. Leave the spur beside Ástún and the brook
// east of Hraun empty. One travelling batch serves the whole valley.
const grazing:Record<string,readonly [number,number]>={
  brekka:[18,-15], hraun:[-8,28], astun:[-23,-27],
}
const family=[
  [-3.18,1.30,1.08],[-1.24,1.57,.72],[1.25,2.43,1.03],[3.3,.9,.78],
  [-2.48,-1.28,1.01],[.14,-.81,1.15],[2.33,-1.78,.71],
]

function pasture(ctx:FieldContext, homes:{x:number,z:number}[]) {
  const clock=new T.Uniform(0), attention=new T.Uniform(0)
  const kit=new FarmKit(ctx.ground,ctx.light,clock)
  const animals=family.map(([u,v,size],i)=>{
    const yaw=i*2.29, p=kit.world.ground(homes[0].x+u,homes[0].z+v,yaw)
    return {p,black:i===1,u,v,size,x:0,z:0,yaw,phase:i*1.53}
  })
  const sheep=makeSheep(animals,ctx.light,clock) as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>
  sheep.name='Free Roam · ewes and lambs'
  const stride=new T.InstancedBufferAttribute(new Float32Array(animals.length*2),2)
  sheep.geometry.setAttribute('stride',stride.setUsage(T.DynamicDrawUsage))
  trot(sheep.material,attention)
  trot(sheep.customDepthMaterial!,attention)
  sheep.castShadow=sheep.receiveShadow=true
  const pad=new T.CircleGeometry(1,14).rotateX(-Math.PI/2)
  const shade=new Float32Array(pad.getAttribute('position').count*4)
  shade[3]=.57
  pad.setAttribute('color',new T.BufferAttribute(shade,4))
  const shadows=new T.InstancedMesh(pad,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,
  }),animals.length)
  shadows.name='Free Roam · hoof shadows'
  const bounds=new T.Sphere(new T.Vector3(),21)
  for(const mesh of [sheep,shadows]) {
    mesh.boundingSphere=bounds
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.visible=false
    ctx.root.add(mesh)
  }

  const cast=standIns(sheep,ctx.ground,{coats:['white','black','clean','white','piedBrown','clean','grey'],night:ctx.light==='aurora'})
  if(cast)shadows.material.visible=false
  const pose=new T.Matrix4(), scale=new T.Vector3()
  let last=-1,cx=0,cz=0, escapeX=0,escapeZ=1, hold=0
  return (dt:number, run:RoamDrive)=>{
    let closest=-1, near=208**2
    for(let i=0;i<homes.length;i++) {
      const h=homes[i], d=(h.x-run.x)**2+(h.z-run.z)**2
      if(d<near){closest=i;near=d}
    }
    sheep.visible=shadows.visible=closest!==-1
    if(closest===-1){last=-1;return}
    const home=homes[closest], start=closest!==last || run.recovered
    if(start) {
      cx=cz=hold=0
      last=closest
      bounds.center.set(home.x,ctx.ground(home.x,home.z),home.z)
    }
    const t=clock.value+=dt
    const dx=run.x-home.x,dz=run.z-home.z
    const speed=Math.abs(run.speed)
    const vx=Math.sin(run.yaw)*run.speed, vz=-Math.cos(run.yaw)*run.speed
    // Watch the line of travel instead of waiting until the bumper is
    // close. When the driver passes, stay on the chosen side for a beat.
    const ahead=T.MathUtils.clamp(((cx-dx)*vx+(cz-dz)*vz)/Math.max(1,speed*speed),0,2.2)
    const px=dx-cx+vx*ahead,pz=dz-cz+vz*ahead
    const range=Math.hypot(px,pz)
    hold=Math.max(0,hold-dt)
    if(speed>2 && range<18 && (hold===0 || ahead>.15)) {
      const cross=(dx-cx)*vz-(dz-cz)*vx
      // Retain the chosen flank when the projected track runs through
      // the group. Tiny heading changes should never reverse the flock.
      const side=hold && Math.abs(cross)<6*speed ? escapeZ*vx-escapeX*vz : cross
      const lateral=side>=0 ? 1 : -1
      if(ahead>.15) {
        escapeX=-lateral*vz/speed
        escapeZ=lateral*vx/speed
      } else if(range>.001) {
        escapeX=-px/range
        escapeZ=-pz/range
      }
      hold=1.65
    }
    const alert=hold>0
    const step=(alert ? 7.6 : 1.16)*dt
    const tx=(alert ? escapeX*13.9 : 1.15*Math.sin(t*.21))-cx
    const tz=(alert ? escapeZ*13.9 : 1.43*Math.sin(t*.27))-cz
    const ratio=Math.min(1,step/Math.max(.001,Math.hypot(tx,tz)))
    cx+=tx*ratio
    cz+=tz*ratio

    // Even after a reset or a sudden reverse, the whole family must fit
    // inside its 14 m pasture and outside an 11 m circle around the car.
    // If projecting out of the latter crosses the former, slide to the
    // nearer intersection. Each animal stays within 4.2 m of the group.
    const gap=Math.hypot(cx-dx,cz-dz)
    if(gap<11) {
      cx=dx+11*(gap>.001 ? (cx-dx)/gap : escapeX)
      cz=dz+11*(gap>.001 ? (cz-dz)/gap : escapeZ)
      if(cx*cx+cz*cz>196) {
        const d=Math.sqrt(near), along=(75+near)/(2*d)
        const side=(cz*dx-cx*dz>=0?1:-1)*Math.sqrt(Math.max(0,196-along*along))
        cx=(dx*along-dz*side)/d
        cz=(dz*along+dx*side)/d
      }
    }
    attention.value=1-smooth(Math.hypot(cx-dx,cz-dz),14,32)
    for(let i=0;i<animals.length;i++) {
      const a=animals[i]
      let x=home.x+cx+a.u+.22*Math.sin(.54*t+i*2)
      let z=home.z+cz+a.v+.21*Math.sin(.46*t-i*3)
      // Unequal response times let the lambs catch up to the ewes.
      // Limit the lag so even a rapid change of direction stays clear.
      const lag=start ? 0 : Math.min(Math.exp(-dt*(a.size<.8 ? 11 : 24+i)),
        .32/Math.max(.001,Math.hypot(x-a.x,z-a.z)))
      x+=(a.x-x)*lag
      z+=(a.z-z)*lag
      const moved=start ? 0 : Math.hypot(x-a.x,z-a.z)
      const pace=Math.min(1,moved/Math.max(.001,dt*1.8))
      const aim=pace>.37 ? Math.atan2(x-a.x,z-a.z) : a.black && attention.value>.25 ?
        Math.atan2(run.x-x,run.z-z) : a.p.yaw+.46*Math.sin(t*.33+i)
      const turn=aim-a.yaw
      a.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(start?1:-Math.expm1(-dt*7))
      a.x=x
      a.z=z
      a.phase+=moved*4.2/a.size
      stride.setXY(i,a.phase,pace)
      const y=ctx.ground(x,z),c=.5*Math.cos(a.yaw),s=.5*Math.sin(a.yaw)
      const skip=a.size<.8 && ctx.motion!==false ? .23*pace*Math.max(0,Math.sin(a.phase*.45))**2 : 0
      pose.makeRotationY(a.yaw).setPosition(x,y+skip,z)
      pose.elements[1]=ctx.ground(x+c,z-s)-ctx.ground(x-c,z+s)
      pose.elements[9]=ctx.ground(x+s,z+c)-ctx.ground(x-s,z-c)
      pose.scale(scale.setScalar(a.size))
      sheep.setMatrixAt(i,pose)
      pose.scale(scale.set(.66,1,.91)).setPosition(x,y+.037,z)
      shadows.setMatrixAt(i,pose)
    }
    stride.needsUpdate=sheep.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true
    cast?.follow(dt,run.x,run.z)
  }
}

/** Five gulls far out over the bay and high above it. They take no notice of anybody. */
function shore(ctx:FieldContext, coast:Zone) {
  const {mesh,flight}=gulls(5)
  const pose=new T.Matrix4(), euler=new T.Euler(0,0,0,'YXZ')
  const x0=coast.x, z0=landAt(ctx.track).shoreline(coast.x)-170
  mesh.boundingSphere=new T.Sphere(new T.Vector3(x0,38,z0),32)
  mesh.visible=false
  ctx.root.add(mesh)
  // The modelled gulls of the coast fly the same rounds.
  const pack=packOf('gull')
  let flock:Herd<Bird>|undefined
  if(pack) {
    flock=new Herd<Bird>(pack,new BirdRig(pack,wings.gull),mesh.count,'roaming gulls',2.2)
    for(let i=0;i<mesh.count;i++)flock.beasts.push(new Bird(i*.37%1,birdRow('gull'),1.5))
    mesh.material.visible=false
    mesh.frustumCulled=false
    mesh.add(flock.root)
  }
  const lens=new T.Vector3()
  let t=0
  return (dt:number,run:RoamDrive)=>{
    mesh.visible=Math.hypot(run.x-x0,run.z-z0)<620
    if(!mesh.visible)return
    t+=dt
    for(let i=0;i<mesh.count;i++) {
      const side=i%2?1:-1
      const angle=.41*t-.16*i+side*.035
      const a=Math.sin(angle), b=Math.cos(angle)
      const rx=17+side*(2+i*.65), rz=13+side*(1+i*.63)
      const x=x0+rx*a,z=z0+rz*b
      const fly=t*1.52+i*2.3
      const y=36+.47*i+.46*Math.sin(fly)
      pose.makeRotationFromEuler(euler.set(.07*Math.cos(fly),Math.atan2(rx*b,-rz*a),-.32+.11*Math.sin(fly)))
      mesh.setMatrixAt(i,pose.setPosition(x,y,z))
      const beat=16.3*t+i*1.64
      const glide=smooth(Math.sin(fly*.67),-.3,.65)
      const arm=.11+.62*glide*Math.sin(beat)
      const tip=-.19+.95*glide*Math.sin(beat-.83)
      flight.setXYZW(i,Math.cos(arm),Math.sin(arm),Math.cos(tip),Math.sin(tip))
      const bird=flock?.beasts[i]
      if(bird) { if(bird.fresh) { bird.x=x; bird.y=y; bird.z=z }; bird.wing=1; bird.flap=.1+glide; if(dt>0)bird.fly(x,y,z,dt) }
    }
    flight.needsUpdate=mesh.instanceMatrix.needsUpdate=true
    flock?.update(dt,[lens.set(run.x,ctx.ground(run.x,run.z)+2,run.z)],ctx.ground)
  }
}

export function makeRoamAnimals(ctx:FieldContext,zones:readonly Zone[]) {
  const homes=zones.filter(zone=>Object.hasOwn(grazing,zone.id)).map(zone=>{
    const [x,z]=grazing[zone.id]
    return {x:zone.x+x,z:zone.z+z}
  })
  const coast=zones.find(zone=>zone.id==='saebol')
  const flock=homes.length ? pasture(ctx,homes) : undefined
  const birds=coast && shore(ctx,coast)
  return {update(dt:number,run:RoamDrive) {
    flock?.(dt,run)
    birds?.(dt,run)
  }}
}
