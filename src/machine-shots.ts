import * as T from 'three'
import { DisplayTarget } from './multisample'
import { hasTallCab, isTractor } from './cars'
import type { SkyLight } from './sky'
import type { Car } from './types'

// Little pictures of the very machines on this grid, taken in the light they
// stand in: straight from above for the map and from the front corner for the
// running order. Paint, kit, plates and weather are therefore always right.
// The stage parks its machines here; the race picture asks for them once.

export interface MachineShots { readonly top:readonly HTMLCanvasElement[], readonly side:readonly HTMLCanvasElement[] }
interface Park {
  renderer:T.WebGLRenderer, scene:T.Scene, roots:readonly T.Object3D[], cars:readonly string[], light:SkyLight, winter:boolean
  /** Put every machine's near detail in the scene until the next frame. */
  near?:()=>void
  /** What the dash in front of a seated driver shows: nothing from outside, its dials, or dials and a map. */
  dash?:(seat:number)=>''|'dials'|'map'
}
let park:Park|undefined, taken:{cars:string,shots:Promise<MachineShots|undefined>}|undefined

export function parkMachines(next:Park) {
  park=next
  taken=undefined
}
/** The light the race stands in, for instruments that share it. */
export const parkedLight=()=>park && {light:park.light,winter:park.winter}
/** The glass gives way to the instruments of the car the driver sits in. */
export const dashOf=(seat:number)=>park?.dash?.(seat) ?? ''
/** The stage is empty again. Pictures already taken stay with whoever holds them. */
export function clearPark() {park=taken=undefined}

/** The pictures of this grid, or nothing when no stage holds these cars. */
export function machineShots(cars:readonly Pick<Car,'id'>[]):Promise<MachineShots|undefined> {
  const key=cars.map(car=>car.id).join()
  if(taken?.cars===key)return taken.shots
  if(!park || park.cars.join()!==key)return Promise.resolve(undefined)
  const {renderer,scene,roots,near}=park
  // A picture is decoration: whatever goes wrong, the drawn machines stay.
  const shots=(async()=>{
    near?.()
    return shoot(renderer,scene,roots,cars.map(car=>hasTallCab(car as Car)))
  })().catch(error=>{
    console.warn('No pictures of the machines',error)
    return undefined
  })
  taken={cars:key,shots}
  return shots
}

const top=96, wide=208, high=130, perRow=5, layer=30
// Cleared this far below zero, a texel's alpha tells how much of it the machine
// covers, whatever share of fill light its paint reports there (hdr.ts).
const empty=-64

async function shoot(renderer:T.WebGLRenderer, scene:T.Scene, roots:readonly T.Object3D[], tall:readonly boolean[]):Promise<MachineShots> {
  const count=roots.length, width=Math.max(count*top,perRow*wide), height=top+Math.ceil(count/perRow)*high
  const target=new DisplayTarget(width,height,{type:T.HalfFloatType,format:T.RGBAFormat,internalFormat:'RGBA16F',
    samples:4,depthBuffer:true,colorSpace:renderer.outputColorSpace as T.ColorSpace})
  const above=new T.OrthographicCamera(-2.9,2.9,2.9,-2.9,.1,40), corner=new T.PerspectiveCamera(18,wide/high,.1,60)
  const pose=new T.Matrix4(), look=new T.Matrix4(), up=new T.Vector3(0,1,0)
  const fromAbove=new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(0,16,.1)
  // The camera steps back for a tractor, so that each fills its rung.
  const fromCorner=(tall:boolean)=>{
    const eye=new T.Vector3(5.4,2.2,-8.2).multiplyScalar(tall ? 1.24 : 1), aim=new T.Vector3(0,tall ? 1.32 : .72,-.1)
    return look.lookAt(eye,aim,up).setPosition(eye).clone()
  }
  const near=fromCorner(false), far=fromCorner(true)
  // Only one machine and the lights stand in front of this lens.
  const lights:T.Object3D[]=[]
  scene.traverse(node=>{if((node as T.Light).isLight && !node.layers.isEnabled(layer)) {node.layers.enable(layer);lights.push(node)}})
  const was={target:renderer.getRenderTarget(),background:scene.background,auto:renderer.autoClear,shadows:renderer.shadowMap.autoUpdate,
    alpha:renderer.getClearAlpha(),color:renderer.getClearColor(new T.Color()),update:scene.matrixWorldAutoUpdate}
  const data=new Uint16Array(width*height*4)
  let read:Promise<unknown>
  try {
    scene.background=null
    renderer.shadowMap.autoUpdate=false
    renderer.setClearColor(0,empty)
    renderer.autoClear=false
    target.scissorTest=true
    const draw=(camera:T.Camera,local:T.Matrix4,root:T.Object3D,x:number,y:number,w:number,h:number)=>{
      camera.matrixAutoUpdate=false
      camera.matrix.multiplyMatrices(pose.compose(root.position,root.quaternion,new T.Vector3(1,1,1)),local)
      camera.matrixWorld.copy(camera.matrix)
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
      camera.layers.set(layer)
      target.viewport.set(x,y,w,h)
      target.scissor.set(x,y,w,h)
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene,camera)
    }
    above.updateProjectionMatrix()
    corner.updateProjectionMatrix()
    for(const [i,root] of roots.entries()) {
      const seen=root.visible, touched:T.Object3D[]=[]
      root.visible=true
      root.updateMatrixWorld(true)
      root.traverse(node=>{
        if((node as T.Light).isLight || node.layers.isEnabled(layer))return
        // The soft contact shadow and the glow on the ground belong to the road.
        if(/shadow|glow|sill light|beam|halo/i.test(node.name))return
        const paint=(node as T.Mesh).material as T.Material|T.Material[]|undefined
        if(paint && !Array.isArray(paint) && paint.blending===T.AdditiveBlending)return
        node.layers.enable(layer)
        touched.push(node)
      })
      draw(above,fromAbove,root,i*top,0,top,top)
      draw(corner,tall[i] ? far : near,root,i%perRow*wide,top+Math.floor(i/perRow)*high,wide,high)
      for(const node of touched)node.layers.disable(layer)
      root.visible=seen
    }
    read=renderer.readRenderTargetPixelsAsync(target,0,0,width,height,data)
  } finally {
    for(const light of lights)light.layers.disable(layer)
    scene.background=was.background
    renderer.shadowMap.autoUpdate=was.shadows
    renderer.setClearColor(was.color,was.alpha)
    renderer.autoClear=was.auto
    renderer.setRenderTarget(was.target)
  }
  try {await read} finally {target.dispose()}
  const pictures:MachineShots={top:[],side:[]}
  for(let i=0;i<count;i++) {
    ;(pictures.top as HTMLCanvasElement[]).push(develop(data,width,i*top,0,top,top))
    ;(pictures.side as HTMLCanvasElement[]).push(develop(data,width,i%perRow*wide,top+Math.floor(i/perRow)*high,wide,high))
    // Two machines a frame: the lights are already counting down.
    if(i%2)await new Promise(done=>setTimeout(done))
  }
  return pictures
}

/** One cell as a cut-out, brought to a readable brightness whatever the hour. */
function develop(data:Uint16Array, stride:number, x0:number, y0:number, w:number, h:number) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d')!, image=ctx.createImageData(w,h), out=image.data, half=T.DataUtils.fromHalfFloat
  let sum=0, seen=0
  const light=new Float32Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const from=((y0+h-1-y)*stride+x0+x)*4, to=(y*w+x)*4
    const cover=Math.min(1,Math.max(0,(half(data[from+3])-empty)/(.7-empty)))
    if(cover<.02)continue
    const r=half(data[from])/cover, g=half(data[from+1])/cover, b=half(data[from+2])/cover
    light[to]=r; light[to+1]=g; light[to+2]=b; light[to+3]=cover
    const l=.3*r+.55*g+.15*b
    sum+=Math.min(1,l)*cover
    seen+=cover
  }
  const gain=seen ? Math.min(3.4,Math.max(1,.4/Math.max(.02,sum/seen))) : 1
  const roll=(v:number)=>v<.75 ? v : .75+.25*(1-Math.exp(-(v-.75)/.35))
  for(let i=0;i<out.length;i+=4) {
    out[i]=255*roll(light[i]*gain)
    out[i+1]=255*roll(light[i+1]*gain)
    out[i+2]=255*roll(light[i+2]*gain)
    out[i+3]=255*light[i+3]
  }
  ctx.putImageData(image,0,0)
  return canvas
}

/** A machine drawn from above in its own paint, for a grid that no stage holds and until the pictures are ready. */
export function drawnMachine(car:Pick<Car,'id'|'paint'|'accent'>, size=top) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext?.('2d')
  if(!c)return canvas
  c.scale(size/100,size/100)
  const box=(x:number,y:number,w:number,h:number,r:number,color:string)=>{
    c.beginPath()
    c.roundRect(x-w/2,y-h/2,w,h,r)
    c.fillStyle=color
    c.fill()
  }
  const tractor=isTractor(car as Car), bike=car.id==='motorbike'
  if(tractor) {
    for(const s of [-1,1]) {
      box(50+s*20,66,15,38,5,'#11161d')
      box(50+s*16,27,8,19,3,'#11161d')
    }
    box(50,36,16,44,4,car.paint)
    box(50,66,30,30,5,car.paint)
    box(50,64,21,18,3,'#0d2436')
  } else if(bike) {
    box(50,50,8,62,4,'#11161d')
    box(50,46,17,30,8,car.paint)
    box(50,55,12,14,6,'#f2ede0')
    box(50,31,30,4,2,'#11161d')
  } else {
    for(const s of [-1,1])for(const y of [30,71])box(50+s*16,y,8,16,3,'#11161d')
    box(50,50,34,78,12,car.paint)
    box(50,41,27,13,5,'#0d2436')
    box(50,74,25,8,4,'#0d2436')
    box(50,57,25,20,4,car.paint)
  }
  return canvas
}
