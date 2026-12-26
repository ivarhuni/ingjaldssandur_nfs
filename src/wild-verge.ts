import { aheadSteps } from './ahead'
import * as T from 'three'
import { onAirfieldRoad } from './airfield-fields'
import { bridge, isDescent, runout } from './descent'
import { brekkaLane, descentDrives } from './descent-drives'
import { openScenery } from './open-scenery'
import { saebolVergeMask } from './saebol-lanes'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'
import { drain, type Steps } from './steps'
import { plants, rootShade, sequence, wildMaterial, wildSteps } from './wild-verge-plants'

// Roots are ordered along the course. Trim the tail when only the first
// part of a section reaches the camera, then restore it for other lenses.
// This does not assume the road only bends once inside a section.
function trimPlants(mesh:T.Mesh<T.InstancedBufferGeometry>) {
  const shape=mesh.geometry
  const roots=shape.getAttribute('root').array
  const count=shape.instanceCount
  const eye=new T.Vector3()
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    eye.setFromMatrixPosition(camera.matrixWorld)
    const view=camera.matrixWorldInverse.elements
    let n=count
    while(n) {
      const i=4*n-4
      const x=roots[i]-eye.x,y=roots[i+1]-eye.y,z=roots[i+2]-eye.z
      if(x*x+y*y+z*z<50*50 && view[2]*x+view[6]*y+view[10]*z<1.8)break
      n--
    }
    shape.instanceCount=n
  }
  mesh.onAfterRender=()=>{shape.instanceCount=count}
}

function onDrive(x:number,z:number) {
  for(const {points,bounds,halfWidth} of [...descentDrives,brekkaLane]) {
    if(x<bounds[0][0]||x>bounds[0][1]||z<bounds[1][0]||z>bounds[1][1])continue
    for(let j=1;j<points.length;j++) {
      const [px,pz]=points[j-1],dx=points[j][0]-px,dz=points[j][1]-pz
      const t=T.MathUtils.clamp(((x-px)*dx+(z-pz)*dz)/(dx*dx+dz*dz),0,1)
      if((x-px-dx*t)**2+(z-pz-dz*t)**2<(halfWidth+1.24)**2)return true
    }
  }
  return false
}

// Keep GPU buffers local to a short section of road. A single indexed
// tuft and flowering spray serve the entire lap, including both verges.
function patch(form:T.BufferGeometry,material:T.Material,shadow?:T.Material) {
  const roots:number[]=[],axes:number[]=[],tints:number[]=[]
  const box=new T.Box3(),pt=new T.Vector3()
  return {
    add(x:number,y:number,z:number,h:number,angle:number,width:number,
        dx:number,dz:number,tint:T.Color,value:number) {
      roots.push(x,y,z,h)
      axes.push(Math.cos(angle)*width,Math.sin(angle)*width,dx,dz)
      tints.push(tint.r,tint.g,tint.b,value)
      box.expandByPoint(pt.set(x,y,z))
    },
    finish(group:T.Group) {
      if(!roots.length)return
      const shape=new T.InstancedBufferGeometry()
      shape.setIndex(form.index)
      for(const name of ['position','uv','color'])shape.setAttribute(name,form.getAttribute(name))
      for(const [name,values] of [['root',roots],['axis',axes],['patchTint',tints]] as const) {
        shape.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4))
      }
      shape.instanceCount=roots.length/4
      const bounds=shape.boundingSphere=box.getBoundingSphere(new T.Sphere())
      bounds.radius+=1.58
      const mesh=new T.Mesh(shape,material)
      mesh.name='Wild verge · leaves and flowers'
      trimPlants(mesh)
      const lod=new T.LOD()
      if(shadow) {
        const ground=new T.InstancedBufferGeometry()
        ground.setIndex([0,1,2,2,3,0])
        ground.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3))
        for(const name of ['root','axis'])ground.setAttribute(name,shape.getAttribute(name))
        ground.instanceCount=shape.instanceCount
        ground.boundingSphere=bounds
        const contact=new T.Mesh(ground,shadow)
        contact.name='Wild verge · roots'
        contact.renderOrder=-1
        trimPlants(contact)
        mesh.add(contact)
      }
      lod.position.copy(bounds.center)
      mesh.position.copy(bounds.center).negate()
      lod.addLevel(mesh,0)
      lod.addLevel(new T.Object3D(),bounds.radius+50)
      group.add(lod)
    },
  }
}

// Seasonal meadow accents are an interpretation, distributed in irregular
// ribbons of fertile growth on the landward side of the gravel shoulder.
export function wildVerge(land:ReturnType<typeof terrainFor>,time:T.Uniform<number>,light:SkyLight) {
  return drain(wildVergeSteps(land,time,light))
}

export function* wildVergeSteps(land:ReturnType<typeof terrainFor>,time:T.Uniform<number>,light:SkyLight):Steps<T.Group> {
  const {track}=land,descent=isDescent(track)
  const random=sequence(track.seed^0x65a849)
  const group=new T.Group()
  group.name='Wild verge'
  yield* aheadSteps('prints', wildSteps(), 'print of the verge')
  const grass=plants(false),flower=plants(true),material=wildMaterial(track,time,light),shade=rootShade()
  const lane=saebolVergeMask(track)
  const field=openScenery(track)
  const frame=track.at(0)
  const half=track.width/2
  const end=track.length+(descent?runout:0)
  const green=new T.Color(),warm=new T.Color(1.34,.93,.74),cool=new T.Color(.64,.91,1.03)
  const ivory=new T.Color(0xfffbe7),buttercup=new T.Color(0xffc800),pink=new T.Color(0xff669e)
  const patchLength=40
  for(let start=0;start<end;start+=patchLength) {
    yield
    const turf=patch(grass,material,shade),sprays=patch(flower,material)
    for(let d=start+random()*.55;d<Math.min(end,start+patchLength);d+=.61+.53*random()) {
      if(descent&&Math.abs(d-bridge)<64)continue
      const {position:p,right:r,forward:f}=track.at(d,frame)
      if(p.y<2.5||p.y>327)continue
      const shelter=1-T.MathUtils.smoothstep(p.y,94,327)
      for(const side of [-1,1]) {
        const vigour=.55+.22*Math.sin(.29*d+side*3.71)+.18*Math.sin(d*.69-side)+.11*Math.cos(d*.066+side)
        const flowers=Math.sin(.184*d+side*2.81)+.72*Math.cos(.317*d-side*.59)
        for(let row=0;row<4;row++) {
          if(random()>[.61,.58,.35,.13][row]*shelter+.62*vigour*shelter)continue
          const offset=half+[2.71,3.34,4.54,6.77][row]+[.61,1.18,2.25,4.44][row]*random()
          const along=(random()-.5)*1.25
          const x=p.x+side*offset*r.x+along*f.x,z=p.z+side*offset*r.z+along*f.z
          if(land.roadEdge(x,z)<2.65||land.stripOffset(x,z)<3.44||land.inYard(x,z)||
              lane?.(x,z)||onAirfieldRoad(land.runway,x,z)||descent&&onDrive(x,z))continue
          const y=land.height(x,z)
          if(y<3||y>325||land.wet(x,z,y))continue
          const dx=(land.height(x+.37,z)-land.height(x-.37,z))/.74
          const dz=(land.height(x,z+.37)-land.height(x,z-.37))/.74
          if(dx*dx+dz*dz>.221)continue
          // Reject sharp folds that could lift the outside roots into the
          // air. The rest of each tuft follows its sampled tangent plane.
          if(Math.abs(land.height(x+.33,z+.33)-y-.33*(dx+dz))>.096)continue
          const angle=random()*6.283
          const level=.77+.46*random()
          const width=(row===0?.92:1.27)+.21*random()
          const height=(.378+.32*random()+vigour*.23)*(row===0?.81:1)*(.51+.49*shelter)
            *(field?.occupied(x,z,.25)?.22:1)
          // Warm and cool islands spanning several roots. The blooms
          // within a stand keep one dominant colour as the road bends.
          const heat=.47+.39*Math.sin(x*.49+z*.31)+.21*(random()-.5)
          green.copy(cool).lerp(warm,T.MathUtils.clamp(heat,0,1))
          turf.add(x,y,z,height,angle,width,dx,dz,green,level)
          if(y>139||row===3||random()>Math.max(.035,.135+.35*flowers)*shelter)continue
          const hue=Math.sin(.124*d+side*2.1)+.29*Math.cos(.42*d)+random()*.23
          const petals=hue<-.37?pink:hue<.51?ivory:buttercup
          sprays.add(x,y,z,-Math.min(.96,height*(1.23+.28*random())),angle+2.41,1.07,dx,dz,petals,level)
        }
      }
    }
    turf.finish(group)
    sprays.finish(group)
  }
  return group
}
