import * as T from 'three'
import type { ChristmasDrive, ChristmasStar } from './christmas-drive'
import { FarmKit, type Frame } from './farm-kit'
import type { RoamDrive } from './roam-drive'
import { Lights, berry, cream, gold, ice, leaf, night, star, starShape, type Point } from './christmas-world-lights'
import { houses, lantern, treeLocation, type ChristmasSite } from './christmas-world-sites'

type Car=Pick<RoamDrive,'x'|'z'>
const turn=Math.PI*2
const honey=0xffca48,cyan=0x78eaff

function arch(p:Frame,lights:Lights) {
  const r=5.8
  for(const side of [-1,1]) {
    const pier=p.ground(r*side,0)
    const h=4.19+p.origin.y-pier.origin.y
    pier.box(night,0,h*.5,0,.29,h+.37,.29)
    pier.box(0xb11d3c,0,.31,0,.63,.69,.63)
    pier.box(0xe9eadf,0,.68,0,.713,.11,.713)
    pier.pool(4.2,4.2,.54)
    const count=Math.max(1,Math.floor((h-.72)/.46))
    for(let j=0;j<count;j++){
      const y=.91+j*.46
      pier.box(j%2?0xe8ecda:0xd0213c,0,y,0,.337,.23,.337)
      lights.bulb(pier.point(-side*.19,y,.148),j%2?cream:berry,.55)
    }
  }
  const point=(i:number):Point=>[r*Math.cos(i*turn/36),4.19+2.16*Math.sin(i*turn/36),0]
  const wire=p.at(0,0,.132)
  for(let i=0;i<18;i++) {
    const a=point(i),b=point(i+1)
    p.beam(0x226354,a,b,.175)
    lights.strand(wire,a,b,i%3?[cream,gold]:[berry,leaf],0,.34,.64)
  }
  for(const side of [-1,1]){
    const x=2.92*side
    p.beam(night,[x,6.06,0],[x,5.34,0],.03)
    for(let i=0;i<6;i++) {
      const a=i*turn/6
      lights.bulb(p.point(x+.297*Math.sin(a),5.13+.297*Math.cos(a),0),cream,.55)
    }
    lights.bulb(p.point(x,5.13,0),gold,.91)
  }
  p.box(0xe9b743,0,6.04,0,.025,.59,.025)
}

function ring(p:Frame,r:number,tint:number) {
  const xyz:number[]=[],indices:number[]=[]
  for(let i=0;i<72;i++) {
    const a=turn*i/72
    for(const radius of [r,r+.113]){
      const v=p.ground(Math.cos(a)*radius,Math.sin(a)*radius).origin
      xyz.push(v.x,v.y+.07,v.z)
    }
    if(i%6===5)continue
    const k=i*2
    indices.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  shape.setIndex(indices)
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({color:tint,toneMapped:false,side:T.DoubleSide}))
  mesh.name='Jólaljós · target'
  p.kit.add(mesh)
}

function marker(ctx:ChristmasSite,goal:ChristmasStar,i:number,stop:boolean) {
  const {x,z,yaw,bonus}=goal
  const kit=new FarmKit(ctx.ground,ctx.light),lights=new Lights()
  const p=kit.world.ground(x,z,-yaw)
  const gate=!bonus&&!stop&&i%3===0
  const size=gate?1.14:stop?1.4:bonus?.947:.82
  const height=gate?4.96:stop?3.66:bonus?1.38:2.84
  const token=star(bonus?cyan:honey)
  token.scale.setScalar(size)
  token.position.copy(p.point(0,height,0))
  token.rotation.y=-yaw
  if(gate)arch(p,lights)
  else if(!bonus) {
    for(const side of [-1,1])lantern(p.ground(side*(stop?6:5.42),0),lights,cream,stop?2.19:1.36)
  }
  if(stop||bonus) {
    ring(p,goal.radius,bonus?cyan:honey)
    const n=stop?40:14
    for(let j=0;j<n;j++) {
      const a=turn*j/n,r=goal.radius
      const point=p.ground(Math.sin(a)*r,Math.cos(a)*r)
      lights.bulb(point.point(0,.143,0),bonus?ice:gold,stop?.68:.36)
    }
  }
  for(const s of [-1,1])lights.bulb(p.point(0,height,s*size*.355),bonus?ice:cream,size*1.51)
  const group=kit.finish()
  group.name='Jólaljós · '+(stop?'arrival':gate?'arch':bonus?'blue':'gold')
  group.add(token,lights.mesh())
  group.visible=false
  const y=token.position.y
  return {group,tick(time:number,called:boolean) {
    lights.time.value=time
    if(gate)return
    if(bonus)token.scale.setScalar(size*(called?1.48:1))
    token.rotation.y=-yaw+(bonus?.54:.23)*Math.sin(time*1.81)
    token.position.y=y+.082*Math.sin(time*2.34)
  }}
}

// Keep the real terrain beneath each post and light pool. Only the
// nearest route markers submit draws, including the arch just crossed.
function trail(ctx:ChristmasSite,root:T.Group,play:ChristmasDrive) {
  function leg() {
    const group=new T.Group()
    group.name='Jólaljós · '+play.stop.name
    const marks=play.stars.map((goal,i)=>marker(ctx,goal,i,i===play.stars.length-1))
    group.add(...marks.map(m=>m.group))
    root.add(group)
    return {group,marks,stars:play.stars}
  }
  let route=leg()
  return (time:number,run:Car)=>{
    if(play.stars!==route.stars) {
      route.group.visible=false
      route=leg()
    }
    route.group.visible=(play.phase==='drive'||play.phase==='intro')&&play.arrival===0
    if(!route.group.visible)return
    for(let i=0;i<route.marks.length;i++){
      const mark=route.marks[i],g=route.stars[i]
      const behind=i<play.target
      mark.group.visible=i>=play.target-1&&i<=play.target+4&&(!behind||!g.bonus)
        &&(run.x-g.x)**2+(run.z-g.z)**2<(behind?34:171)**2
      if(mark.group.visible)mark.tick(time,play.called&&i<=play.target+1)
    }
  }
}

// Wrap a sparse volume in world space around the lens, with feathered
// edges. Individual crystals stay put as the camera swings around a turn.
function snowfall() {
  const geometry=new T.BufferGeometry()
  const positions:number[]=[]
  for(let i=1;i<=1350;i++)positions.push((i*.293713)%1,(i*.129131)%1,(i*.8175123)%1)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const clock=new T.Uniform(0)
  const material=new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`
      uniform float clock;
      varying float level;
      void main(){
        float n=fract(position.z*73.951);
        vec3 box=vec3(41.,22.,41.);
        vec3 p=position*box+vec3(.652*clock+.41*sin(clock+46.*n),
          -clock*(.84+n*.63),.45*cos(clock*.81+86.*n));
        vec3 offset=mod(p-cameraPosition+.5*box,box)-.5*box;
        vec4 eye=viewMatrix*vec4(cameraPosition+offset,1.);
        float r=length(offset/box);
        level=.68*smoothstep(1.,3.,-eye.z)*(1.-smoothstep(.34,.5,r));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((12.+n*15.)/max(1.,-eye.z),1.,5.);
      }`,
    fragmentShader:`
      varying float level;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.79,.95,1.,level*(1.-smoothstep(.12,.50,r)));
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,toneMapped:false,
  })
  const snow=new T.Points(geometry,material)
  snow.name='Jólaljós · snow'
  snow.frustumCulled=false
  snow.renderOrder=5
  return {snow,clock}
}

// A short scatter of blue stars for the optional pickups. At Sæból a
// rising spiral carries gold to the crown, then glitters over the tree.
function stars(ctx:ChristmasSite,root:T.Group,play:ChristmasDrive) {
  const count=108
  const pieces=new T.InstancedMesh(starShape(),new T.MeshBasicMaterial({
    side:T.DoubleSide,vertexColors:true,toneMapped:false,
  }),count)
  pieces.frustumCulled=false
  pieces.visible=false
  pieces.name='Jólaljós · stardust'
  const pose=new T.Matrix4(),spin=new T.Euler(),color=new T.Color(),scale=new T.Vector3()
  const {x,z}=treeLocation
  const y=ctx.ground(x,z)
  let elapsed=0,wasFinal:boolean|undefined,lastSpark=0
  const origin=new T.Vector3()
  let yaw=0
  root.add(pieces)
  return (dt:number,run:Car)=>{
    const final=play.lit===4
    pieces.visible=final||play.spark>0
    if(!final&&play.spark>lastSpark) {
      // A passenger can call the star from the edge of the road. Let it
      // travel from the pickup to the car before it breaks into sparks.
      const pickup=play.stars[Math.max(0,play.target-1)]
      origin.set(pickup.x,ctx.ground(pickup.x,pickup.z)+1.38,pickup.z)
      yaw=-pickup.yaw
    }
    lastSpark=play.spark
    if(!pieces.visible)return
    if(wasFinal!==final) {
      pieces.count=final?count:28
      const colors=final?[gold,cream,ice,cream,berry]:[ice,cyan,0xf7fefe]
      for(let i=0;i<pieces.count;i++)pieces.setColorAt(i,color.setHex(colors[i%colors.length]))
      pieces.instanceColor!.needsUpdate=true
      wasFinal=final
    }
    if(final)elapsed+=dt
    const base=final?y:ctx.ground(run.x,run.z)
    pieces.position.set(final?x:run.x,base,final?z:run.z)
    for(let i=0;i<pieces.count;i++) {
      const n=(i*.618034)%1
      if(!final&&play.spark>.76) {
        const u=(1-play.spark)/.24
        const r=i===0?.947*(1-u*u):.061*Math.sin(u*Math.PI)
        const a=n*turn
        const swirl=i===0?0:1.13*Math.sin(u*Math.PI)
        pose.makeRotationY(yaw+swirl).scale(scale.setScalar(r))
        pose.setPosition((origin.x-run.x)*(1-u)+swirl*Math.cos(a),
          (origin.y-base)*(1-u)+2*u+swirl*Math.sin(a)+.73*Math.sin(Math.PI*u),
          (origin.z-run.z)*(1-u))
        pieces.setMatrixAt(i,pose)
        continue
      }
      const t=final?Math.min(1,(elapsed-1.65*n)*.37):1-play.spark/.76
      const drift=elapsed*(.31+.09*n)+i*1.84
      const angle=final?drift+t*3.9:i*2.39+t*.4
      const r=final?(1-t)*3.85+Math.max(0,t-.47)*(8+14*n):(1.83+2.12*t)*T.MathUtils.smoothstep(t,0,.215)
      const h=final?1.17+9.42*t+Math.sin(drift*2.42)*(1.14+4.1*t):2+(6+n*4-7*t)*t
      const size=final?.133*T.MathUtils.smoothstep(t,0,.21)*(.64+.36*Math.cos(drift*5))
        :.123*Math.min(t*13,1,play.spark*3)
      pose.makeRotationFromEuler(spin.set(.46*Math.sin(angle),angle,angle*1.3)).scale(scale.setScalar(size))
      pose.setPosition(Math.sin(angle)*r,h,Math.cos(angle)*r)
      pieces.setMatrixAt(i,pose)
    }
    pieces.instanceMatrix.needsUpdate=true
  }
}

export class ChristmasWorld {
  private readonly root=new T.Group()
  private readonly animate:(dt:number,run:Car)=>void
  constructor(ctx:ChristmasSite,play:ChristmasDrive) {
    ctx.root.add(this.root)
    this.root.name='Jólaljós'
    const lightUp=houses(ctx,this.root,play.lit)
    const guide=trail(ctx,this.root,play)
    const motion=ctx.motion!==false
    const flakes=motion?snowfall():null
    const sparkle=motion?stars(ctx,this.root,play):null
    if(flakes)this.root.add(flakes.snow)
    let time=0
    this.animate=(dt,run)=>{
      if(motion)time+=dt
      lightUp(dt,time,run.x,run.z,play.lit)
      guide(time,run)
      if(flakes)flakes.clock.value=time
      sparkle?.(dt,run)
    }
  }
  update(dt:number,run:Car) {this.animate(dt,run)}
  // Stage releases every field geometry and material at teardown.
  dispose() {this.root.visible=false}
}
