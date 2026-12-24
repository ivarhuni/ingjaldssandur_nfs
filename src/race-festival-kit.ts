import { fastNormals } from './fast-normals'
import * as T from 'three'
import { activeGraphics } from './graphics'
import { Parts, pivot, type Point } from './story-machinery-parts'
import type { SkyLight } from './sky'
import type { Track } from './types'
import type { RunwayFormation } from './runway-formation'
import { HallLanterns } from './hall-lanterns'
import type { GardenPose } from './pinwheel-garden'
import type { FarmParade } from './farm-parade'
import { FordMitten } from './ford-mitten'
import { WhaleBreach } from './whale-breach'

export { pivot, tau, type Point } from './story-machinery-parts'
export const ink=0x172038, snow=0xfff8e2, coral=0xff3c20, gold=0xffbf1c, sea=0x11cbd1,
  blue=0x2468c6, rose=0xff4078, mint=0x8ce762, plum=0x743abb, wood=0x8b492c

// A single indexed batch for each moving part. Round fabric, cut plywood
// and folded paper share the painted vertex colours of the farm machinery.
export class Craft extends Parts {
  private readonly light=new T.Color(0)
  // Bake transmitted light in linear space alongside the paint. Opaque
  // timber and metal stay dark. The fourth channel is free cloth or flame.
  shine(hex=0,strength=1) {
    this.light.setHex(hex).multiplyScalar(strength)
  }
  override add(hex:number,g:T.BufferGeometry) {
    super.add(hex,g)
    const n=g.getAttribute('position').count
    const silk=new T.BufferAttribute(new Float32Array(n*4),4)
    const {r,g:green,b}=this.light
    if(r||green||b)for(let i=0;i<n;i++)silk.setXYZ(i,r,green,b)
    g.setAttribute('silk',silk)
    return silk
  }
  puff(hex:number,at:Point,radii:Point,angle=0,sides=10) {
    const n=activeGraphics().model==='low'?sides:Math.round(sides*1.6)
    const g=new T.SphereGeometry(1,n,Math.ceil(n*.6)).scale(...radii).rotateZ(angle).translate(...at)
    // What is large enough is sewn from gores and blown up: the cloth knows
    // it by where its u starts.
    if(Math.max(...radii)>1.15){
      const uv=g.getAttribute('uv')
      for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+8)
    }
    return this.add(hex,g)
  }
  cut(hex:number,points:[number,number][],z:number,depth=.12,bevel=0) {
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:!!bevel,bevelSegments:2,
      bevelSize:bevel,bevelThickness:bevel}).translate(0,0,z-depth*.5)
    this.add(hex,g)
  }
  // Give a strip of cloth its own crease. The camber catches light even
  // when driving straight into the wind with the streamer nearly edge-on.
  cloth(hex:number,steps:number,section:(t:number,side:number)=>Point,flutter=0) {
    const g=new T.PlaneGeometry(1,1,2,steps)
    const pos=g.getAttribute('position')
    for(let i=0;i<=steps;i++)for(let j=-1;j<=1;j++)pos.setXYZ(i*3+j+1,...section(i/steps,j))
    fastNormals(g)
    const silk=this.add(hex,g)
    const paint=g.getAttribute('color')
    for(let i=0;i<pos.count;i++){
      // The two hems double the fabric. Leave a highlight on the spine.
      const fold=i%3===1?1.1:.71
      paint.setXYZ(i,paint.getX(i)*fold,paint.getY(i)*fold,paint.getZ(i)*fold)
      silk.setW(i,flutter*Math.floor(i/3)/steps)
    }
    return g
  }
  facet(hex:number,a:Point,b:Point,c:Point) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c],3))
    g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1],2))
    fastNormals(g)
    this.add(hex,g)
  }
}

// Keep the valley lights, shadows, fog and tone mapping. One shader handles
// every moving assembly, with no texture fetches, local lights or new passes.
function fabric(light:SkyLight,clock:T.Uniform<number>,pulse=new T.Uniform(1),sweep?:T.Vector2) {
  // Coated cloth under pressure has a sheen of sky, seams and puckers.
  const full=activeGraphics().shader!=='low'
  const paint=full ? new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,emissive:0xffffff,metalness:0})
    : new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0xffffff})
  paint.color.multiplyScalar(light==='day'?1.06:light==='aurora'?1.23:1.31)
  paint.emissiveIntensity=light==='aurora'?1:light==='day'?.21:light==='rain'?.57:.66
  paint.userData.castShadow=false
  paint.customProgramCacheKey=()=>(sweep?'harvest-festival-wing':'harvest-festival')+(full?'-blown':'')
  paint.onBeforeCompile=shader=>{
    shader.uniforms.fairClock=clock
    shader.uniforms.fairPulse=pulse
    if(sweep) shader.uniforms.wingSweep={value:sweep}
    shader.vertexShader=/* glsl */`
      uniform float fairClock, fairPulse;
      ${sweep?'uniform vec2 wingSweep;':''}
      attribute vec4 silk;
      varying vec3 vLantern;
      varying vec2 vGore;
    `+shader.vertexShader.replace('#include <begin_vertex>',/* glsl */`
      #include <begin_vertex>
      vLantern=silk.rgb*fairPulse;
      vGore=uv;
      ${sweep?/* glsl */`
      if(wingSweep.x!=0.){
        float span=wingSweep.x*position.z;
        float glint=smoothstep(1.,2.5,span)*(1.-smoothstep(0.,4.,abs(span+4.-.91*wingSweep.y)));
        float streak=silk.w>0. ? 1.-smoothstep(0.,.38,abs(silk.w+1.-.08*wingSweep.y)) : 0.;
        vLantern+=vec3(9.,8.3,6.)*max(glint,streak);
      }`:''}
      if(silk.w>0.){
        float phase=3.1*fairClock-8.5*silk.w+.42*position.z;
        transformed.yz+=silk.w*vec2(.53*sin(phase),.92*cos(.87*phase));
      }else if(silk.w<0.){
        transformed.y-=silk.w*(fairPulse+.065*sin(fairClock*14.));
      }
    `)
    shader.fragmentShader='varying vec3 vLantern; varying vec2 vGore;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vGore.x>4. ? .34 : .74;')
      .replace('#include <normal_fragment_maps>',full?/* glsl */`
        if(vGore.x>4.){
          // Eight gores. The seam sits in a groove and draws the cloth into short pleats.
          float strip=vGore.x*8., wide=fwidth(strip), away=.5-abs(fract(strip)-.5), body=sin(3.1416*vGore.y);
          float close=1.-smoothstep(.04,.22,wide);
          float pleat=sin(vGore.y*88.)*exp(-away*9.)*smoothstep(.15,.6,body);
          float height=close*(-.055*exp(-away*away*420.)+.014*pleat);
          vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px);
          float det=dot(px,r1);
          normal=normalize(abs(det)*normal-sign(det)*(dFdx(height)*r1+dFdy(height)*r2)+1e-12);
          diffuseColor.rgb*=1.-.38*close*exp(-away*away*2600.);
        }
      `:'#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>',/* glsl */`
        // Tangent rays pass through more dyed paper. Keep a cool highlight
        // along the rim, including on the shadow side of the sculpture.
        float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float edge=1.-facing;
        totalEmissiveRadiance*=vLantern*(.23+.77*facing);
        totalEmissiveRadiance+=edge*edge*(vec3(.021,.034,.051)+.085*diffuseColor.rgb)*${full?'.4':'1.'};
      `)
  }
  return paint
}

export class Festival {
  readonly root=new T.Group()
  lanterns?:HallLanterns
  whales?:WhaleBreach
  mitten?:FordMitten
  puppets?:(act:FarmParade['act'],seconds?:number)=>void
  garden?:GardenPose
  gustLap=0
  private readonly poses:Array<(seconds:number,distance:number,formation?:RunwayFormation)=>void>=[]
  private readonly clock=new T.Uniform(0)
  private readonly paint:T.Material
  constructor(readonly track:Track, readonly light:SkyLight, private ground:(x:number,z:number)=>number) {
    this.root.name='Harvest festival'
    this.paint=fabric(light,this.clock)
  }
  // Local +X is the driver's right, +Z faces the approach. Only the poles
  // and straw figures use the verge height. Flying items clear the crown.
  place(name:string,station:number,offset:number,altitude=0,scale=1) {
    const {position:p,right}=this.track.at(station)
    p.addScaledVector(right,offset)
    const y=altitude?p.y+altitude:this.ground(p.x,p.z)
    const group=pivot(this.root,name,p.x,y,p.z)
    group.rotation.y=Math.atan2(-right.z,right.x)-Math.atan2(offset,66)
    group.scale.setScalar(scale)
    return group
  }
  // Bury the two ends of a span in the actual meadow on either side.
  foot(group:T.Group,offset:number) {
    const edge=group.localToWorld(new T.Vector3(offset,0,0))
    return (this.ground(edge.x,edge.z)-edge.y)/group.scale.y
  }
  mount(group:T.Group,parts:Craft,name:string,pulse?:T.Uniform<number>,sweep?:T.Vector2) {
    const mesh=parts.finish(group,name,pulse||sweep?fabric(this.light,this.clock,pulse,sweep):this.paint)
    // Account for the moving ribbon tips when Three tests the frustum.
    // The flame grows into its own envelope, well inside the same sphere.
    mesh.geometry.computeBoundingSphere()
    mesh.geometry.boundingSphere!.radius+=1.2
    return mesh
  }
  // A bridle reaches into the inflatable even at the top of its bob. Route
  // the line to an actual peg in the meadow, never to the raised road grade.
  anchor(group:T.Group) {
    const {x,y,z}=group.position
    const base=(this.ground(x,z)-y)/group.scale.y
    const p=new Craft()
    p.bar(wood,.22,[0,base-.8,0],[0,base+1.5,0],6)
    p.bar(gold,.27,[0,base+1,0],[0,base+1.45,0],6)
    for(const side of [-1,1])p.bar(ink,.052,[0,base+1.32,0],[side*2,0,0],5)
    return this.mount(group,p,'Mooring')
  }
  // A passing car stirs the display. Fade the reaction in on approach, let
  // it settle after the car passes and leave the ambient wind running.
  animate(station:number,pose:(seconds:number,approach:number,distance:number,formation?:RunwayFormation)=>void) {
    this.poses.push((seconds,distance,formation)=>{
      const gap=station-distance
      pose(seconds,T.MathUtils.smootherstep(gap,-80,24)*(1-T.MathUtils.smootherstep(gap,24,164)),distance,formation)
    })
  }
  update(seconds:number,distance=0,response?:RunwayFormation|HallLanterns|WhaleBreach|FordMitten,pinwheelGust=false,
    parade?:FarmParade,motion=true,garden?:GardenPose) {
    this.garden=garden
    this.puppets?.(parade?.act??0,motion?parade?.elapsed:undefined)
    this.clock.value=seconds
    this.lanterns=response instanceof HallLanterns ? response : undefined
    this.whales=response instanceof WhaleBreach ? response : undefined
    this.mitten=response instanceof FordMitten ? response : undefined
    const formation=response instanceof HallLanterns || response instanceof WhaleBreach || response instanceof FordMitten
      ? undefined : response
    // Use the same interpolated station as the car, including on a lap seam.
    this.gustLap=pinwheelGust ? Math.floor(distance/this.track.length)+1 : 0
    const station=distance%this.track.length
    for(const pose of this.poses)pose(seconds,station,formation)
  }
}
