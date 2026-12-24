import * as T from 'three'
import { blastGuard } from './item-blasts'
import type { ShowLayer } from './item-show'

// The two glow pools the I6 shows share (decision §2.7: draw calls). One
// ground pool draws the mine's hazard rings and Hvellur's shock ring and
// dust wall; one shell pool draws Hvellur's wind-up and Vörn's telegraph
// and flash. Built once at attach, nothing allocated per frame. Both fade
// near the lens over the kit's depths, as the kit's sprites do.

// What each pool drew this frame, by use, for the tests.
export interface DefenceDrawn {hazard:number; shock:number; dust:number; windUp:number; telegraph:number; flash:number}
type Use = keyof DefenceDrawn

const nearFade=blastGuard.nearFade
// No lit wall column taller than 35 % of the view (§2.7).
export const tallFade=[.2,.3] as const
const smooth=(a:number,b:number,v:number)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}

// A flat band from 0.87 to 1 on the ground and a wall of height 1 at its
// outer edge. rise is -1 on the band and runs 0 to 1 up the wall. An
// instance scaled flat (y 0) is just the band: a mine's hazard ring.
export const bandInner=.87
const segments=48
function crown() {
  const position:number[]=[], rise:number[]=[], index:number[]=[]
  for(let i=0;i<=segments;i++){
    const a=i/segments*Math.PI*2, c=Math.cos(a), s=Math.sin(a)
    position.push(c*bandInner,0,s*bandInner, c,0,s, c,0,s, c,1,s)
    rise.push(-1,-1,0,1)
  }
  for(let i=0;i<segments;i++){
    const a=i*4, b=a+4
    index.push(a,b,a+1, a+1,b,b+1, a+2,b+2,a+3, a+3,b+2,b+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('rise',new T.Float32BufferAttribute(rise,1))
  g.setIndex(index)
  return g
}

const fade=/* glsl */`smoothstep(${nearFade[0].toFixed(2)},${nearFade[1].toFixed(2)},-view.z)`
function groundMaterial() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:/* glsl */`
      attribute float rise;
      varying float vRise, vFade, vAngle;
      varying vec3 vTint;
      void main(){
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        // The kit's tall guard, stricter: a wall column fades out between
        // ${tallFade[0]*100} % and ${tallFade[1]*100} % of the view height.
        float tall=length(instanceMatrix[1].xyz)*projectionMatrix[1][1]/(2.*max(-view.z,.01));
        vFade=${fade}*(1.-smoothstep(${tallFade[0].toFixed(2)},${tallFade[1].toFixed(2)},tall));
        vRise=rise; vTint=instanceColor; vAngle=atan(position.z,position.x);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying float vRise, vFade, vAngle;
      varying vec3 vTint;
      void main(){
        // The wall thins upwards in puffs round the ring.
        // An antialiased edge can carry vRise a little past the rim.
        float a=vRise<0.?1.:pow(max(0.,1.-vRise),.6)*(.75+.25*sin(vAngle*24.));
        gl_FragColor=vec4(vTint,a*vFade);
        #include <colorspace_fragment>
      }`,
  })
}
// A rim of light, or filled as far as the instance's fill.
function shellMaterial() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:/* glsl */`
      attribute float fill;
      varying vec3 vNormal, vEye, vTint;
      varying float vFill, vFade;
      void main(){
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        vNormal=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);
        vEye=-view.xyz; vTint=instanceColor; vFill=fill;
        vFade=${fade};
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 vNormal, vEye, vTint;
      varying float vFill, vFade;
      void main(){
        float rim=pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(vEye)))),2.2);
        gl_FragColor=vec4(vTint,mix(rim,1.,vFill)*vFade);
        #include <colorspace_fragment>
      }`,
  })
}

class GlowPool {
  readonly mesh:T.InstancedMesh
  readonly fill?:T.InstancedBufferAttribute
  private readonly tint=new T.Color()
  constructor(geometry:T.BufferGeometry, material:T.Material, capacity:number, name:string, parent:T.Object3D, fill:boolean) {
    if(fill){
      this.fill=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('fill',this.fill)
    }
    this.mesh=new T.InstancedMesh(geometry,material,capacity)
    this.mesh.name=name
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // Made here, not on first use: a new attribute would change the program.
    this.mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage)
    this.mesh.count=0
    this.mesh.visible=false
    this.mesh.userData.defence=true
    parent.add(this.mesh)
  }
  reset() {
    this.mesh.count=0
    this.mesh.visible=false
  }
  add(at:T.Matrix4, color:number, brightness:number, fill=0) {
    const mesh=this.mesh, i=mesh.count
    if(i>=mesh.instanceMatrix.count || !(brightness>.002))return false
    mesh.setMatrixAt(i,at)
    mesh.setColorAt(i,this.tint.setHex(color).multiplyScalar(brightness))
    if(this.fill){
      this.fill.setX(i,fill)
      this.fill.needsUpdate=true
    }
    mesh.count=i+1
    mesh.visible=true
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor!.needsUpdate=true
    return true
  }
}

export class DefenceFx {
  readonly ground:GlowPool
  readonly shells:GlowPool
  readonly drawn:DefenceDrawn={hazard:0,shock:0,dust:0,windUp:0,telegraph:0,flash:0}
  constructor(parent:T.Object3D) {
    this.ground=new GlowPool(crown(),groundMaterial(),40,'Defence ground rings',parent,false)
    this.shells=new GlowPool(new T.SphereGeometry(1,24,12),shellMaterial(),16,'Defence shells',parent,true)
    this.ground.mesh.userData.drawn=this.shells.mesh.userData.drawn=this.drawn
  }
  // Every I6 show calls this from frame(). All frame hooks run before any
  // projectile or car hook, so each view starts empty.
  begin() {
    this.ground.reset()
    this.shells.reset()
    for(const key in this.drawn)this.drawn[key as Use]=0
  }
  ring(use:'hazard'|'shock'|'dust', at:T.Matrix4, color:number, brightness:number) {
    if(this.ground.add(at,color,brightness))this.drawn[use]++
  }
  shell(use:'windUp'|'telegraph'|'flash', at:T.Matrix4, color:number, brightness:number, fill=0) {
    if(this.shells.add(at,color,brightness,fill))this.drawn[use]++
  }
}

const scenes=new WeakMap<object,DefenceFx>()
// The layer's pools, made by whichever I6 show attaches first.
export function defenceFx(layer:Pick<ShowLayer,'root'>) {
  let fx=scenes.get(layer)
  if(!fx)scenes.set(layer,fx=new DefenceFx(layer.root))
  return fx
}

// What the pools under a root drew in the last view, for the tests.
export function defenceDrawn(root:T.Object3D):DefenceDrawn|undefined {
  let found:DefenceDrawn|undefined
  root.traverse(node=>{if(node.userData.defence)found??=node.userData.drawn as DefenceDrawn})
  return found
}

const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), mid=new T.Vector3(), out=new T.Vector3(), eye=new T.Vector3()
const centre=new T.Vector3(), radial=new T.Vector3(), height=new T.Vector3()
const m=new T.Matrix4(), tint=new T.Color()
const onScreen=(v:T.Vector3)=>v.set(Math.max(-1,Math.min(1,v.x)),Math.max(-1,Math.min(1,v.y)),0)
/**
 * The kit's cover counter (§2.7) for these pools: projected triangle area
 * times its opacity, in screens, with the shader's near fade. area is the
 * lit front-facing area, and tallest the on-screen height of the tallest
 * lit shell or wall column, as a share of the view height. For the tests.
 */
export function defenceCover(root:T.Object3D, camera:T.PerspectiveCamera) {
  camera.updateMatrixWorld()
  const view=camera.matrixWorldInverse, py=camera.projectionMatrix.elements[5]
  eye.setFromMatrixPosition(camera.matrixWorld)
  let cover=0, area=0, tallest=0
  root.traverse(node=>{
    const mesh=node as T.InstancedMesh
    if(!mesh.userData.defence || !mesh.visible)return
    const geometry=mesh.geometry, index=geometry.index!
    const position=geometry.getAttribute('position')
    const rise=geometry.getAttribute('rise'), fill=geometry.getAttribute('fill')
    for(let k=0;k<mesh.count;k++){
      mesh.getMatrixAt(k,m)
      mesh.getColorAt(k,tint)
      centre.setFromMatrixPosition(m)
      const wall=height.setFromMatrixColumn(m,1).length()
      const bright=Math.max(tint.r,tint.g,tint.b)
      let top=-Infinity, bottom=Infinity
      for(let t=0;t<index.count;t+=3){
        const i=index.getX(t), j=index.getX(t+1), l=index.getX(t+2)
        a.fromBufferAttribute(position,i).applyMatrix4(m)
        b.fromBufferAttribute(position,j).applyMatrix4(m)
        c.fromBufferAttribute(position,l).applyMatrix4(m)
        mid.copy(a).add(b).add(c).multiplyScalar(1/3)
        // Opacity at the centroid, as the shader draws it.
        let alpha:number, front:boolean
        out.subVectors(eye,mid).normalize()
        if(fill){
          // A sphere's outward normal, near enough for a scaled one.
          const facing=out.dot(radial.subVectors(mid,centre).normalize())
          const f=fill.getX(k)
          alpha=f+(1-f)*(1-Math.abs(facing))**2.2
          front=facing>0
        } else {
          const r=(rise.getX(i)+rise.getX(j)+rise.getX(l))/3
          alpha=r<0 ? 1 : (1-r)**.6*.75
          front=true
        }
        mid.applyMatrix4(view)
        const depth=-mid.z
        a.applyMatrix4(view);b.applyMatrix4(view);c.applyMatrix4(view)
        if(-a.z<=.05 || -b.z<=.05 || -c.z<=.05)continue
        alpha*=bright*smooth(nearFade[0],nearFade[1],depth)
        if(!fill)alpha*=1-smooth(tallFade[0],tallFade[1],wall*py/(2*depth))
        if(alpha<=.002)continue
        onScreen(a.applyMatrix4(camera.projectionMatrix))
        onScreen(b.applyMatrix4(camera.projectionMatrix))
        onScreen(c.applyMatrix4(camera.projectionMatrix))
        const share=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/8
        cover+=share*Math.min(1,alpha)
        if(front && alpha>.05)area+=share
        if(alpha<=.1)continue
        if(fill){
          top=Math.max(top,a.y,b.y,c.y)
          bottom=Math.min(bottom,a.y,b.y,c.y)
        } else if(rise.getX(i)>=0 && rise.getX(j)>=0 && rise.getX(l)>=0)
          // A wall by its columns; the band lies flat on the road.
          tallest=Math.max(tallest,(Math.max(a.y,b.y,c.y)-Math.min(a.y,b.y,c.y))/2)
      }
      if(top>bottom)tallest=Math.max(tallest,(top-bottom)/2)
    }
  })
  return {cover,area,tallest}
}
