// node scripts/bench-road-motion.mjs original --source=.studio/scree/original/src
// node scripts/bench-road-motion.mjs ship --compare=original
// A fixed clock makes the steering, camera and traffic repeatable. This
// records temporal image quality, not the elapsed time of a live drive.
import {chromium} from 'playwright-core'
import {testBrowser} from './test-browser.mjs'
import {createServer,normalizePath} from 'vite'
import {mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join,relative,resolve} from 'node:path'
import {deepStrictEqual} from 'node:assert'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'

const root=resolve(import.meta.dirname,'..'),dir=join(root,'.studio','road-motion-probe')
const {positionals,values:{source,compare}}=parseArgs({allowPositionals:true,options:{source:{type:'string',default:'src'},compare:{type:'string'}}})
const [label]=positionals
if(positionals.length!==1||label===compare||![label,compare??'original'].every(n=>/^[a-z0-9-]{1,40}$/.test(n)))throw Error('Use distinct labels')
const out=join(dir,label)
const src=resolve(root,source)
const modulePath=normalizePath(relative(root,src))
if(!modulePath||modulePath.startsWith('../')||modulePath==='..')throw Error('Use a source tree inside the project')
const hash=()=>{
 const h=createHash('sha256')
 for(const f of readdirSync(src,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name)).sort())h.update(normalizePath(relative(src,f))+'\0').update(readFileSync(f))
 return h.digest('hex')
}
const sha=hash(),suites=[
 {id:'bridge',track:'road-624',car:'cx30',light:'sunset',station:6064,steer:0},
 {id:'turn',track:'brekka',car:'massey-super',light:'day',station:128,steer:-.18},
 {id:'wet',track:'road-624',car:'massey',light:'rain',station:5690,steer:.12},
]
const width=1280,height=720,hz=60,count=96
async function setup({s,base,width,height,hz,count}){
 const {Stage,Race,cars,makeTune,tracks,readProfile,road624,roadStations}=Object.assign({},...await Promise.all(['stage','race','cars','tracks','profile','road-624','road-surface'].map(n=>import(base+'/'+n+'.ts'))))
 const track=s.track==='road-624'?road624:tracks.find(t=>t.id===s.track)
 const driver=cars.find(c=>c.id===s.car),tune=makeTune(driver)
 const profile=Object.assign(readProfile(null),{quality:'auto',track:s.track,car:s.car,light:s.light,camera:0,motion:true})
 const race=new Race(track,driver,tune,false,'club',0,true)
 const stage=new Stage(document.body,profile)
 stage.start(race,tune)
 const {canvas,view}=stage,{info,shadowMap,domElement}=canvas,gl=canvas.getContext()
 if(domElement.width!==width || domElement.height!==height)throw Error('Resolution')
 const dt=1/hz,player=race.player,input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
 // Update chase and particle history up to the first frame without
 // submitting thousands of off-camera frames to the GPU.
 const {render}=canvas,{draw}=stage.shutter
 canvas.render=stage.shutter.draw=()=>{}
 while(player.distance<s.station){
  race.step(dt,input)
  if(player.finished||race.time>300)throw Error('Never reached '+s.station)
  if(player.distance<s.station)stage.drawRace(race,dt)
 }
 canvas.render=render;stage.shutter.draw=draw
 const {start,segments,span}=roadStations(track)
 const geometry=stage.scene.getObjectByName('Compacted gravel').geometry
 const pos=geometry.getAttribute('position'),uv=geometry.getAttribute('uv'),cols=pos.count/(segments+1)
 if(!Number.isInteger(cols))throw Error('Unexpected road mesh')
 const ribbon=[]
 for(let row=0;row<=segments;row++){
   const d=start+span*row/segments
   if(d<s.station-10||d>s.station+145)continue
   const vertices=[]
   for(let j=0;j<cols;j++){
    const n=row*cols+j
    vertices.push([pos.getX(n),pos.getY(n),pos.getZ(n),uv.getX(n)])
   }
   ribbon.push({d,vertices})
 }
 const shadows=shadowMap.render.bind(shadowMap)
 let shadow
 info.autoReset=false
 shadowMap.render=(...args)=>{
  const {calls,triangles}=info.render
  shadows(...args)
  shadow.calls+=info.render.calls-calls
  shadow.triangles+=info.render.triangles-triangles
 }
 const raw=new Uint8Array(width*height*4),luma=new Uint8Array(width*height)
 window.step=i=>{
  if(i){input.steer=s.steer*Math.sin(2*Math.PI*i/(count-1));race.step(dt,input)}
  info.reset()
  shadow={calls:0,triangles:0}
  stage.drawRace(race,dt)
  const {calls,triangles}=info.render
  if(!shadow.calls||!calls||race.impact>.0001)throw Error('Draw or impact check failed')
  const camera={calls:calls-shadow.calls,triangles:triangles-shadow.triangles}
  const clips=view.projectionMatrix.clone().multiply(view.matrixWorldInverse)
  const state={i,clock:race.time,steer:input.steer,impact:race.impact,grid:race.racers.map(r=>[r.distance,r.lateral,r.speed,r.steer,r.yaw]),
    eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov,exposure:stage.chase.exposure,vp:clips.toArray()}
  // Exclude opaque vehicle bounds in each view. ReadPixels and the
  // projection use the same bottom-left origin.
  const masks=[]
  for(const v of stage.vehicles){
   const p=v.root.position.clone()
   if(p.distanceTo(view.position)>45)continue
   let x0=width,y0=height,x1=0,y1=0
   v.root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material.transparent||!mesh.geometry?.attributes?.position)return
    const pos=mesh.geometry.attributes.position
    const m=clips.clone().multiply(mesh.matrixWorld).elements
    for(let j=0;j<pos.count;j++){
     const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j)
     const w=m[3]*x+m[7]*y+m[11]*z+m[15]
     if(w<.1)continue
     const cx=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w)*width/2
     const cy=(1+(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*height/2
     x0=Math.min(cx,x0);y0=Math.min(cy,y0);x1=Math.max(cx,x1);y1=Math.max(cy,y1)
    }
   })
   if(x0<x1 && y0<y1)masks.push([x0-5,y0-5,x1+5,y1+5])
  }
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,raw)
  for(let n=0;n<luma.length;n++){
   const j=n*4
   luma[n]=(54*raw[j]+183*raw[j+1]+19*raw[j+2]+128)>>8
  }
  let buf=''
  for(let j=0;j<luma.length;j+=32768)buf+=String.fromCharCode(...luma.subarray(j,j+32768))
  const jpg=domElement.toDataURL('image/jpeg',.96).split(',')[1]
  if(gl.getError()||gl.isContextLost())throw Error('GL error')
  return {jpg,y:btoa(buf),sample:{state,masks,camera,shadow,total:{calls,triangles}}}
 }
 return {ribbon,seed:track.seed,cars:race.racers.map(r=>r.car.id)}
}
mkdirSync(out,{recursive:true})
const server=await createServer({
 root,configFile:false,publicDir:false,cacheDir:join(dir,'cache'),logLevel:'error',
 server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]},
 plugins:[{name:'motion',configureServer(vite){
  vite.middlewares.use('/motion.html',(_,res)=>{
   res.setHeader('Content-Type','text/html')
   res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style><body>')
  })
 }}],
})
let browser
try{
 await server.listen()
 browser=await chromium.launch(testBrowser(process.platform==='darwin'?['--mute-audio','--use-angle=metal']:['--mute-audio']))
 for(const s of suites){
  const folder=join(out,s.id)
  mkdirSync(folder,{recursive:true})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0]+'motion.html')
  const base='/'+modulePath
  const schema=await page.evaluate(setup,{s,base,width,height,hz,count})
  const report={s,width,height,hz,count,source,sha,...schema,frames:[]}
  const old=compare&&JSON.parse(readFileSync(join(dir,compare,s.id,'frames.json')))
  if(old)for(const k of ['s','width','height','hz','count','seed','cars'])deepStrictEqual(report[k],old[k])
  for(let i=0;i<count;i++){
   const {y,jpg,sample}=await page.evaluate(i=>window.step(i),i)
   if(errors.length)throw Error(errors.join('\n'))
   const path=join(folder,String(i).padStart(3,'0'))
   writeFileSync(path+'.y',Buffer.from(y,'base64'))
   writeFileSync(path+'.jpg',Buffer.from(jpg,'base64'))
   if(old){
    const ref=old.frames[i]
    deepStrictEqual(JSON.parse(JSON.stringify(sample.state)),ref.state)
    deepStrictEqual(JSON.parse(JSON.stringify(sample.masks)),ref.masks)
    sample.delta={}
    for(const key of ['camera','shadow','total'])sample.delta[key]={calls:sample[key].calls-ref[key].calls,triangles:sample[key].triangles-ref[key].triangles}
   }
   report.frames.push(sample)
  }
  await page.close()
  writeFileSync(join(folder,'frames.json'),JSON.stringify(report))
  const {frames}=report
  console.log(s.id,s.car,s.light,frames[0].state.grid[0][0],frames.at(-1).state.grid[0][0],'peak impact',Math.max(...frames.map(f=>f.state.impact)),'peak steer',Math.max(...frames.map(f=>Math.abs(f.state.grid[0][3]))))
 }
 if(sha!==hash())throw Error('Source changed')
} finally {await browser?.close();await server.close()}
