import * as T from 'three'
import { Stage } from '../../src/stage'
import { loadStores } from '../../src/stores'
import { readProfile } from '../../src/profile'
import { terrainFor } from '../../src/terrain-height'
import { makeDriver } from './drive'
import { shoot,stock,emitter } from './camera'
import { sample } from './telemetry'
import * as titles from '../fjord-titles/titles'
import plan from './edl.json'
const W=innerWidth,H=innerHeight
const profile=readProfile(null)
profile.quality='high'
profile.motion=true
profile.level='club'
await loadStores('/public/')
const stage:any=new Stage(document.querySelector('#scene'),profile)
const canvas=stage.canvas.domElement,gl=stage.canvas.getContext(),view=stage.view
const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL)
const render=stage.canvas.render.bind(stage.canvas)
const film=document.querySelector<HTMLCanvasElement>('#film')!
film.width=W;film.height=H
const g=film.getContext('2d',{alpha:false})!
g.imageSmoothingEnabled=true
g.imageSmoothingQuality='high'
let d,race,track,player,land,current
function init(s){
 if(current===s.i)return
 stage.stop()
 current=s.i
 profile.light=s.sky
 profile.track=s.track
 profile.car=s.car
 profile.camera=s.camera==='wide'?1:0
 d=makeDriver(s.track,s.car)
 race=d.race;track=race.track;player=race.player
 land=terrainFor(track)
 profile.tunes[player.car.id]=d.tune
 if(s.scenic)stage.visit(track,s.sky)
 else stage.start(race,d.tune,undefined,s.sky)
 d.advance(Math.max(0,s.startTick-120))
 land.time.value=d.tick/120
}
function emit(s,i,draw){
 init(s)
 const next=s.startTick+i*2
 if(next<=d.tick)throw Error('Duplicate or reversed tick '+next)
 const shutter=stage.shutter,expose=shutter?.draw
 // Retain production updates at 60 Hz, including spray, vehicle motion,
 // springs, weather and lights. Render once at the requested lens.
 try{
   stage.canvas.render=()=>{}
   if(shutter)shutter.draw=()=>{}
   while(d.tick<next){
    d.advance(d.tick+2)
    if(draw && d.tick===next && stock(s)){
      stage.canvas.render=render
      if(shutter)shutter.draw=expose
    }
    if(s.scenic){
      const u=Math.max(0,(d.tick-s.startTick)/2)/(s.count-1)
      const target=shoot(view,s,u,race)
      stage.drawTour(view.position.clone(),target,view.fov,1/60)
      // LandscapeView looks straight at target. Restore any compositional
      // bias and bank after the standard scene updates.
    }else stage.drawRace(race,1/60)
   }
 }finally{
   stage.canvas.render=render
   if(shutter)shutter.draw=expose
 }
 if(!stock(s)){
   const target=shoot(view,s,i/(s.count-1),race)
   stage.shadows.follow(target,Math.min(112,Math.max(32,view.position.distanceTo(target)*.76)))
   stage.sky.update(0,view)
   stage.rain?.update(view,stage.vehicles,stage.rainTime,s.camera==='river'?16:player.speed,true,false)
   if(draw)render(stage.scene,view)
 }
 if(race.impact>.0001)throw Error('Contact at '+d.tick+' on '+s.track)
 if(draw){
   g.drawImage(canvas,0,0,W,H)
   g.save()
   titles.draw(g,s.firstFrame+i,s)
   g.restore()
 }
}
function pose(s,i){
 return {...sample(d,view,s,i),...(s.scenic?{}:coverage(s))}
}
function coverage(s){
 const cam=view
 const chase=stage.chase
 const metrics={exposure:!stock(s)?0:+(chase?.exposure||0),bank:chase?.bank||0,rigSide:chase?.side||0,rigHeight:chase?.height||0}

 const car=stage.vehicles[0].root
 const target=car.position.clone()
 target.y+=emitter(player)
 const line=target.clone().sub(cam.position)
 const ray=new T.Raycaster(cam.position,line.clone().normalize(),.1,line.length()-.9)
 ray.camera=cam
 const rival=stage.vehicles.slice(1).some(v=>v.root.visible && v.root.position.distanceTo(cam.position)<line.length()+4 && ray.intersectObject(v.root,true).some(h=>!h.object.material?.transparent))
 const vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
 const m=new T.Matrix4()
 let left=1,right=-1,bottom=1,top=-1
 car.traverseVisible(mesh=>{
   if(!mesh.isMesh||mesh.material?.transparent||!mesh.geometry?.attributes?.position)return
   const p=mesh.geometry.attributes.position
   const e=m.multiplyMatrices(vp,mesh.matrixWorld).elements
   for(let j=0;j<p.count;j++){
     const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
     const w=e[3]*x+e[7]*y+e[11]*z+e[15]
     const cx=(e[0]*x+e[4]*y+e[8]*z+e[12])/w
     const cy=(e[1]*x+e[5]*y+e[9]*z+e[13])/w
     left=Math.min(left,cx);right=Math.max(right,cx)
     bottom=Math.min(bottom,cy);top=Math.max(top,cy)
   }
 })
 return {...metrics,rival,box:[(1+left)*960,(1-top)*540,(1+right)*960,(1-bottom)*540].map(n=>+n.toFixed(2))}
}

window.preview=async({index,fractions})=>{
 const s=plan.shots[index],rows=[]
 for(const fraction of fractions){
   const i=Math.round(fraction*(s.count-1))
   emit(s,i,true)
   rows.push({i,...pose(s,i),jpg:film.toDataURL('image/jpeg',.95).split(',')[1]})
 }
 return rows
}
window.audit=({index})=>{
 const s=plan.shots[index],rows=[]
 for(let i=0;i<s.count;i++){
   emit(s,i,false)
   stage.scene.updateMatrixWorld()
   rows.push(pose(s,i))
 }
 return rows
}
window.encodeShot=async({index,bitrate})=>{
 const t0=performance.now()
 const shot=plan.shots[index],fps=plan.fps
 if(gl.drawingBufferWidth< W ||gl.drawingBufferHeight<H)throw Error('Unexpected undersampling')
 const buffers:Uint8Array[]=[]
 const marks:number[]=[]
 const poses=[]
 const ts=(i:number)=>Math.round(i*1e6/fps)
 let fail
 const codec=new VideoEncoder({
   output(chunk){
     const b=new Uint8Array(chunk.byteLength)
     chunk.copyTo(b)
     buffers.push(b)
     marks.push(chunk.timestamp)
   },
   error(reason){fail=reason;console.error(reason)}
 })
 codec.configure({codec:'avc1.64002a',width:W,height:H,framerate:fps,bitrate,
   hardwareAcceleration:'prefer-hardware',bitrateMode:'variable',latencyMode:'realtime',
   avc:{format:'annexb'}})
 const count=shot.count
 for(let i=0;i<shot.count;i++){
   emit(shot,i,true)
   poses.push(pose(shot,i))
   const n=i
   const frame=new VideoFrame(film,{timestamp:ts(n),duration:ts(n+1)-ts(n)})
   codec.encode(frame,{keyFrame:n%(fps*2)===0})
   frame.close()
   if(codec.encodeQueueSize>3) await new Promise(resolve=>codec.addEventListener('dequeue',resolve,{once:true}))
   if(fail)throw fail
 }
 await codec.flush()
 codec.close()
 const code=gl.getError()
 if(code!==gl.NO_ERROR || gl.isContextLost())throw Error('GL error '+code)
 if(marks.length!==count||marks.some((n,i)=>n!==ts(i)))throw Error('Dropped or reordered frames in shot '+index)
 const data=await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(String(reader.result).split(',')[1])
   reader.onerror=reject
   reader.readAsDataURL(new Blob(buffers))
 })
 return {data,poses,count:marks.length,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,seconds:(performance.now()-t0)/1000}
}

await titles.init(g,plan)
window.ready={W,H,gpu,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
