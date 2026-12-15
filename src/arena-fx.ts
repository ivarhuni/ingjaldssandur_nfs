import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { baleRadius, foamRadius, reentry, tedderRadius, trickDelay, type ArenaRound, type Burst } from './arena-sim'
import { particleDetail } from './particle-detail'

const tau = Math.PI * 2
const aqua = 0x2feeff, honey = 0xffc035, poppy = 0xff5328
const straw = [0xffee92, honey, 0xc77525, 0xfffae2]
const cinders = [0xfffbcc, poppy, honey, 0xff922f]
const ash = [new T.Color(0x394458),new T.Color(0x69788b)]
const clamp = (n:number) => Math.max(0,Math.min(1,n))
const ease = (t:number) => 1 - (1-t)**3

// Each prop is a single mesh. Bake a little contrast into the enamel so
// the tools remain legible in the blue hour and under the northern lights.
function paint(g:T.BufferGeometry, hex:number) {
  const rgb = new T.Color(hex), n = g.getAttribute('normal')
  const colors = new T.BufferAttribute(new Float32Array(n.count*3),3)
  for(let i=0;i<n.count;i++) {
    const v = .72 + .22*n.getY(i) - .1*n.getX(i) - .08*n.getZ(i)
    colors.setXYZ(i,rgb.r*v,rgb.g*v,rgb.b*v)
  }
  return g.setAttribute('color',colors)
}

function baleShape() {
  const parts = [paint(new T.CylinderGeometry(.86,.86,1.86,24).rotateZ(Math.PI/2),honey)]
  for(const sign of [-1,1]) {
    // Coiled ends, binding twine and stalks along the rolling face.
    for(const r of [.18,.42,.66,.84]) parts.push(paint(
      new T.TorusGeometry(r,.042,5,24).rotateY(Math.PI/2).translate(sign*.93,0,0),0xb66519))
    parts.push(paint(new T.TorusGeometry(.87,.055,6,24).rotateY(Math.PI/2).translate(sign*.51,0,0),0x72372a))
  }
  for(let i=0;i<32;i++) {
    parts.push(paint(new T.BoxGeometry(1.7,.052,.075).translate(0,.854,0).rotateX(i*tau/32),straw[i%4]))
  }
  return mergeGeometries(parts)
}

function tedderShape() {
  const parts = [paint(new T.TorusGeometry(1.68,.11,6,40).rotateX(-Math.PI/2),0x224257)]
  for(let i=0;i<8;i++) {
    const turn=i*tau/8
    parts.push(paint(new T.BoxGeometry(.23,.15,2).translate(0,0,1.96).rotateY(turn),poppy))
    parts.push(paint(new T.BoxGeometry(.78,.25,.39).translate(-.22,0,2.94).rotateY(turn),0xffb228))
    for (const dx of [-.44,0]) {
      parts.push(paint(new T.BoxGeometry(.09,.56,.09).rotateZ(-.4).translate(dx,-.29,2.94).rotateY(turn),0xffedbe))
    }
  }
  return mergeGeometries(parts)
}

function soap() {
  // Iridescent edges and two curved reflections on a transparent shell.
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec3 n,v;
      void main() {
        n=normalMatrix*mat3(instanceMatrix)*normal;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        v=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,v;
      void main() {
        vec3 m=normalize(n);
        float rim=1.-clamp(dot(m,normalize(v)),0.,1.);
        float gleam=smoothstep(.93,.98,dot(m,vec3(-.46,.60,.65)));
        float band=smoothstep(.82,1.,dot(m,vec3(.29,-.81,.5)));
        vec3 tint=mix(vec3(.02,.78,.93),vec3(.67,.38,1.),band);
        gl_FragColor=vec4(mix(tint,vec3(1.),max(gleam,rim*rim)),min(1.,.17+.92*rim+gleam+.33*band));
        #include <colorspace_fragment>
      }`
  })
}

function ripple() {
  // A broken inner rim and a feathered outer contour. The geometry is
  // flat, so the unused vertical scale carries each ring's own opacity.
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 point;
      varying vec4 tint;
      void main() {
        tint=vec4(instanceColor,instanceMatrix[1].y);
        point=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      varying vec4 tint;
      void main() {
        float r=length(point);
        float arc=smoothstep(.68,.83,r)*(1.-smoothstep(.83,.88,r));
        arc*=smoothstep(-.55,-.15,sin(14.*atan(point.y,point.x)));
        float edge=smoothstep(.72,.97,r)*(1.-smoothstep(.97,1.,r));
        gl_FragColor=vec4(mix(tint.rgb,vec3(1.),.34*edge*edge),tint.a*max(.53*arc,edge));
        #include <colorspace_fragment>
      }`
  })
}

// All effects are sampled from the same host clock as the hit. Snapshot
// repeats never spawn a second burst. Leaving the field disposes the pools.
export function arenaFx(root:T.Group, game:ArenaRound) {
  const {density,width}=particleDetail()
  const pools:T.InstancedMesh[]=[]
  const pose=new T.Object3D(), tint=new T.Color()
  const enamel=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const bright=new T.MeshBasicMaterial({toneMapped:false})
  function pool(name:string,g:T.BufferGeometry,m:T.Material,n:number,colors=false) {
    const mesh=new T.InstancedMesh(g,m,n*game.field.length)
    mesh.name=name
    mesh.frustumCulled=false
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if(colors) {
      mesh.setColorAt(0,tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    }
    pools.push(mesh)
    root.add(mesh)
    return mesh
  }
  // A driver can ring out during their own trick. Budget for both.
  const bales=pool('Twine-bound bales',baleShape(),enamel,1)
  const tedders=pool('Hay tedder wheels',tedderShape(),enamel,1)
  const wand=pool('Bubble wand',new T.TorusGeometry(.62,.105,8,28),bright,2,true)
  const bubbles=pool('Soap film',new T.SphereGeometry(1,12,8),soap(),1+22*density)
  const rings=pool('Ripple',new T.RingGeometry(.66,1,72).rotateX(-Math.PI/2),ripple(),2,true)
  const clouds=pool('Knockout bloom',paint(new T.IcosahedronGeometry(1,1),0xffffff),enamel,12,true)
  const flecks=pool('Stalks and streamers',new T.OctahedronGeometry(),bright,42*density,true)
  function place(mesh:T.InstancedMesh, x:number,y:number,z:number, w:number,h=w,d=w,
    pitch=0, yaw=0, roll=0, color?:number|T.Color) {
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    if(color!==undefined) mesh.setColorAt(mesh.count,typeof color==='number'?tint.setHex(color):color)
    mesh.count++
  }
  function spray(x:number,z:number,age:number,seed:number,radius:number,out:boolean) {
    const palette=out?cinders:straw
    for(let i=0;i<(out?24:18)*density;i++) {
      const t=age/(.42+(i%7)*.043)
      if(t>=1) continue
      const a=i*2.39996+seed, reach=(.42+.12*(i%6))*radius*t*(2-t)
      const y=(1-t)*(.9+t*(6+i%9)*(out?1.6:1))
      const w=width*(out?.16:.1)*(1-t*t)
      const length=out?1.1*(1-t):.4
      place(flecks,x+Math.sin(a)*reach,y,z+Math.cos(a)*reach,w,w,length,
        out?t*1.8-1.1:13*t+i,a,0,palette[i%4])
    }
  }
  function foam(b:Burst,age:number,travel:number,yaw:number) {
    const dx=b.tx-b.x, dz=b.tz-b.z
    const start=Math.min(.8,2.55/Math.max(.1,Math.hypot(dx,dz)))
    if(age<.34) {
      const s=1-clamp((age-.1)/.24)**2
      const x=b.x+dx*start, z=b.z+dz*start
      place(wand,x,1.59,z,s,s,s,0,yaw,0,aqua)
      place(wand,x,1.59,z,.7*s,.7*s,.7*s,0,yaw,0,0xfff5e0)
    }
    const n=10*density
    for(let i=0;i<=n;i++) {
      const t=(age-i*.014/density)/travel
      if(t<0 || t>=1) continue
      const f=start+(1-start)*t, a=i*2.4
      const r=i===0?.72:(.13+.065*(i%4))*width
      const drift=i===0?0:.38*Math.sin(a)
      place(bubbles,b.x+dx*f+drift*Math.cos(yaw),1.56+.64*Math.sin(t*Math.PI)+drift,
        b.z+dz*f-drift*Math.sin(yaw),r)
    }
    if(age<travel) return
    for(let i=0;i<12*density;i++) {
      const t=(age-travel)/(.42+.06*(i%6))
      if(t>=1) continue
      const a=i*2.4+b.id, r=(1.7+i%4)*ease(t)
      place(bubbles,b.tx+Math.sin(a)*r,1.14+t*(2+i%5)-t*t*2,b.tz+Math.cos(a)*r,
        width*(.21+.11*(i%5))*(1-t*t))
    }
  }
  function trick(b:Burst,age:number,motion:boolean) {
    const delay=trickDelay[b.kind], impact=age-delay
    const radius=b.kind===0 ? foamRadius : b.kind===1 ? baleRadius : tedderRadius
    const color=b.kind===0 ? aqua : b.kind===1 ? honey : poppy
    if(impact>=0 && impact<.62) {
      const r=radius*(motion?.22+.78*ease(clamp(impact/.39)):1)
      const fade=(motion?.86:.46)*(1-clamp(impact/.62)**2)
      place(rings,b.tx,.055,b.tz,r,fade,r,0,motion?impact*1.7:0,0,color)
    }
    if(!motion) return
    if(impact>=0 && b.kind!==0) spray(b.tx,b.tz,impact,b.id,radius,false)
    const dx=b.tx-b.x, dz=b.tz-b.z, yaw=Math.atan2(dx,dz)
    if(b.kind===0) foam(b,age,delay,yaw)
    else if(b.kind===1 && impact<.12) {
      const t=clamp(age/delay), s=1-clamp(impact/.12)
      const start=Math.min(.8,2.85/Math.max(.1,Math.hypot(dx,dz))), f=start+(1-start)*t
      const bounce=Math.abs(Math.sin(t*Math.PI*2))*(2.2-1.4*t)
      place(bales,b.x+dx*f,.91+bounce,b.z+dz*f,s,s,s,t*tau*1.6,yaw)
      // A few escaping stalks trace both hops even at low frame rates.
      if(impact<0) for(let i=0;i<10*density;i++) {
        const u=t-i*.043/density
        if(u<0) break
        const p=start+(1-start)*u, drift=Math.sin(i*5)*1.1
        const y=.67+Math.abs(Math.sin(u*tau))*(2.2-1.4*u)
        place(flecks,b.x+dx*p+drift*Math.cos(yaw),y,b.z+dz*p-drift*Math.sin(yaw),
          .07*width,.07*width,.32,t*8+i,yaw,0,straw[i%4])
      }
    } else if(b.kind===2 && age<.56) {
      const s=(.78+.36*ease(clamp(age/.18)))*(1-clamp((age-.4)/.16)**2)
      place(tedders,b.x,.74,b.z,s,s,s,0,age*7,0)
    }
  }
  let now=game.time
  return (dt:number,motion:boolean)=>{
    // Smooth the 24 Hz guest clock between packets, but stop immediately
    // after a missed update instead of running ahead through a disconnect.
    now=Math.max(game.time,Math.min(game.time+.045,now+dt))
    for(const mesh of pools) mesh.count=0
    for(const b of game.bursts) trick(b,Math.max(0,now-b.at),motion)
    if(motion) for(const d of game.field) if(d.outUntil) {
      const age=Math.max(0,now+reentry-d.outUntil), t=age/.92
      if(t>=1) continue
      const x=d.x,z=d.z
      place(rings,x,.06,z,1+6*ease(t),.81*(1-t),1+6*ease(t),0,t,0,honey)
      spray(x,z,age,d.slot,6,true)
      for(let i=0;i<12;i++) {
        const a=i*2.4, r=(.75+i%4)*ease(t)
        const y=.55+t*(3+(i%5)*.78)
        const s=(.72+.24*(i%3))*Math.sin(Math.PI*Math.sqrt(t))
        const color=tint.setHex(cinders[i%4]).lerp(ash[i%2],clamp((t-.2-i%4*.09)*4.8))
        place(clouds,x+Math.sin(a)*r,y,z+Math.cos(a)*r,s,s,s,0,a+t,0,color)
      }
    }
    for(const mesh of pools) {
      mesh.visible=mesh.count>0
      if(mesh.visible) {
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
  }
}
