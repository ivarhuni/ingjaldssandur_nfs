// node scripts/bench-silt.mjs original --source=.studio/silt/original/src
// node scripts/bench-silt.mjs ship --compare=original [--quick] [--car=cx30] [--track=road-624]
// Use --quality=performance on a separate pair of labels for shadowless counts.
// Staged at fixed odometer readings, with stock paints, kits and race cameras.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},compare:{type:'string'},quality:{type:'string',default:'auto'},
  car:{type:'string'},track:{type:'string'},sky:{type:'string'},lens:{type:'string'},case:{type:'string'},
  quick:{type:'boolean'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'base'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
if(!['auto','performance','high'].includes(values.quality)) throw Error('Unknown quality')
const fleet=['cx30','volvo','lancer','legacy01','legacy03','corolla','cx3',
  'massey','massey-rally','massey-rod','massey-super','massey-max']
const lenses=['chase','rear','side','detail']
// Same stretch on successive laps isolates accumulated distance from lighting,
// traffic, wheel spin, road grade and framing. A grid retains actual start slots.
const cases=[
  ['grid','airport','day',0,0,fleet],
  ['late','road-624','day',7330,0,fleet],
  ['early','brekka','day',68,0,['cx30','massey-super']],
  ['return','brekka','day',68,1,['cx30','massey-super']],
  ['runway','airport','sunset',330,1,['cx30','massey-max']],
  ['wet','astun','rain',780,1,['cx30','legacy01','massey']],
  ['sealed','saebol-1','rain',940,1,['cx30']],
  ['night','hals','aurora',910,0,['volvo','massey-rod']],
]
const quick={grid:['cx30'],late:['cx30','massey-super'],early:['cx30'],return:['cx30'],wet:['cx30'],sealed:['cx30']}
const plans=cases.flatMap(([name,id,light,station,lap,cars])=>cars.map(car=>({name,id,light,station,lap,car,
  lenses:lenses.filter(lens=>!(name==='grid'&&lens==='detail') && (!values.lens||values.lens===lens)),
}))).filter(p=>p.lenses.length && (!values.quick||quick[p.name]?.includes(p.car)) &&
    (!values.car||p.car===values.car) && (!values.track||p.id===values.track) &&
    (!values.sky||p.light===values.sky) && (!values.case||p.name===values.case))
if(!plans.length) throw Error('No samples selected')

// Road-relative offsets in metres, right, up and forward. Centre and fit the
// visible opaque chassis separately for each body style, including the wheels.
const settings={
  quality:values.quality,viewport:values.quality==='performance'?{width:1440,height:810}:{width:1600,height:900},hz:60,steps:30,speed:33,
  lead:[0,13,23,36],lateral:[0,-2.9,2.9,-1.8],fill:.88,
  car:{rear:[-4.25,1.42,-5.25],side:[5.85,.51,-.35],detail:[.54,1.04,-5.28]},
  tractor:{rear:[-4.55,2.08,-5.57],side:[6.4,.73,-.5],detail:[.61,1.49,-6.02]},
}
const root=resolve(import.meta.dirname,'..'),source=resolve(root,values.source)
const parent=join(root,'.studio/silt-probe'),folder=join(parent,label)
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
  throw Error('Reference settings differ or capture failed')
async function fingerprint() {
  const hash=createHash('sha256')
  const files=await readdir(source,{recursive:true,withFileTypes:true})
  for(const f of files.filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name)).sort())
    hash.update(normalizePath(relative(source,f))+'\0').update(await readFile(f))
  return hash.digest('hex')
}
const report={source:relative(root,source),sha256:await fingerprint(),settings,compare:values.compare,runs:[],errors:[]}
const entry=normalizePath(join(source,'bench-silt-entry.ts'))
const {output}=await build({
  root,configFile:false,logLevel:'error',plugins:[{
    name:'bench-silt',resolveId:id=>id===entry?entry:null,
    load:id=>id===entry?`
      import { Vector3, Matrix4 } from 'three'
      import { Stage } from './stage'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune, isTractor } from './cars'
      import { tracks } from './tracks'
      import { road624 } from './road-624'
      import { terrainFor } from './terrain-height'
      import { onGravel } from './road-surface'
      window.bench={Vector3,Matrix4,Stage,Race,readProfile,cars,makeTune,isTractor,tracks:[...tracks,road624],terrainFor,onGravel}
    `:null,
  }],build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content=output.find(item=>item.isEntry).code

function capture({plan,settings}) {
  const {Vector3,Matrix4,Stage,Race,readProfile,cars,makeTune,isTractor,tracks,terrainFor,onGravel}=window.bench
  const {id,light,station,lap,car,name}=plan
  const {quality,viewport,steps,hz}=settings
  const track=tracks.find(t=>t.id===id),driver=cars.find(c=>c.id===car)
  const tractor=isTractor(driver),tune=makeTune(driver),grid=name==='grid'
  const race=new Race(track,driver,tune,false,'rookie')
  const stage=new Stage(document.body,Object.assign(readProfile(null),{light,quality,track:id,car}))
  stage.start(race,tune)
  const land=terrainFor(track)
  const {canvas,view,vehicles}=stage
  const {info,shadowMap,domElement}=canvas,gl=canvas.getContext()
  if(domElement.width!==viewport.width || domElement.height!==viewport.height ||
     race.racers.length!==(id==='road-624'?1:4) || lap>=track.laps) throw Error('Unexpected scene')
  const metres=grid?race.player.distance:station+lap*track.length
  const dt=1/hz
  // Advance the production graphics, contact, wheel spin, suspension, spray
  // and chase springs together. Skip the GPU draws for intermediate poses.
  const render=canvas.render,shutter=stage.shutter,draw=shutter?.draw
  canvas.render=()=>{}
  if(shutter) shutter.draw=()=>{}
  try {
    for(let k=1;k<=steps;k++) {
      if(grid) race.countdown=3-k*dt
      else {
        race.time=k*dt
        race.countdown=0
        race.racers.forEach((r,i)=>{
          r.distance=metres+(k-steps)*dt*settings.speed+settings.lead[i]
          r.speed=settings.speed
          r.lateral=settings.lateral[i]
        })
      }
      stage.drawRace(race,dt)
    }
  } finally {
    canvas.render=render
    if(shutter) shutter.draw=draw
  }
  const player=vehicles[0].root
  player.updateMatrixWorld(true)
  const owners=new Map()
  vehicles.forEach(({root},i)=>root.traverse(node=>owners.set(node,i?'rivals':'player')))
  const counters=()=>({calls:0,triangles:0})
  const passes=()=>({camera:counters(),shadow:counters()})
  const shadow=shadowMap.render.bind(shadowMap),submit=canvas.renderBufferDirect.bind(canvas)
  let pass='camera',frame
  info.autoReset=false
  shadowMap.render=(...args)=>{
    pass='shadow'
    try { shadow(...args) } finally { pass='camera' }
  }
  canvas.renderBufferDirect=(...args)=>{
    const {calls,triangles}=info.render
    submit(...args)
    if(!frame || calls===info.render.calls) return
    const add=target=>{
      target.calls+=info.render.calls-calls
      target.triangles+=info.render.triangles-triangles
    }
    add(frame[pass])
    const owner=owners.get(args[4])
    if(owner) add(frame[owner][pass])
  }

  // Bounds in tangent space, before projection. Exclude transparent halos,
  // tyre shadows and the wake. An opaque vertex behind the eye fails closed.
  function bounds() {
    view.updateMatrixWorld()
    const m=new Matrix4()
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    player.traverseVisible(node=>{
      if(!node.isMesh || node.material.transparent || !node.geometry.attributes.position) return
      const e=m.multiplyMatrices(view.matrixWorldInverse,node.matrixWorld).elements
      const p=node.geometry.attributes.position
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        const w=-(e[2]*x+e[6]*y+e[10]*z+e[14])
        if(w<view.near) throw Error('Camera crossed chassis')
        const u=(e[0]*x+e[4]*y+e[8]*z+e[12])/w
        const v=(e[1]*x+e[5]*y+e[9]*z+e[13])/w
        x0=Math.min(x0,u);x1=Math.max(x1,u)
        y0=Math.min(y0,v);y1=Math.max(y1,v)
      }
    })
    return {x0,x1,y0,y1}
  }
  function photo(lens) {
    const {position,right,forward}=track.at(metres)
    const up=new Vector3().crossVectors(right,forward).normalize()
    const [x,y,z]=(tractor?settings.tractor:settings.car)[lens]
    const centre=position.clone().addScaledVector(right,race.player.lateral)
    const eye=centre.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(forward,z)
    const aim=centre.clone().addScaledVector(up,tractor?1.15:.78)
    view.position.copy(eye)
    for(let k=0;k<3;k++) {
      view.lookAt(aim)
      const {x0,x1,y0,y1}=bounds()
      const mid=new Vector3((x0+x1)/2,(y0+y1)/2,0).applyQuaternion(view.quaternion)
      aim.addScaledVector(mid,eye.distanceTo(aim))
    }
    view.lookAt(aim)
    const {x0,x1,y0,y1}=bounds()
    const radius=Math.max(-x0/view.aspect,x1/view.aspect,-y0,y1)
    stage.drawPhoto(eye,aim,360/Math.PI*Math.atan(radius/settings.fill))
  }
  const samples=[]
  // A chase draw always places the full pack, even for a single-lens filter.
  for(const lens of new Set(['chase',...plan.lenses])) {
    frame={lens,...passes(),player:passes(),rivals:passes()}
    info.reset()
    if(lens==='chase') stage.drawRace(race,0)
    else photo(lens)
    if(!plan.lenses.includes(lens)) continue
    const {x0,x1,y0,y1}=bounds()
    const h=Math.tan(view.fov*Math.PI/360),w=h*view.aspect
    const {width,height}=viewport
    frame.box=[(1+x0/w)*width/2,(1-y1/h)*height/2,(1+x1/w)*width/2,(1-y0/h)*height/2].map(x=>+x.toFixed(2))
    const [l,t,r,b]=frame.box
    if(!(0<l && l<r && r<width && 0<t && t<b && b<height)) throw Error('Cropped '+lens+' '+frame.box)
    frame.pose={eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov}
    const {x,y,z}=view.position
    frame.clearance=y-land.height(x,z)
    const {calls,triangles}=info.render
    frame.total={calls,triangles}
    for(const key of ['calls','triangles']) {
      if(frame.camera[key]+frame.shadow[key]!==frame.total[key]) throw Error('Pass mismatch')
      for(const p of ['camera','shadow'])
        if(frame.player[p][key]+frame.rivals[p][key]>frame[p][key]) throw Error('Vehicle count mismatch')
    }
    if(frame.clearance<.17 || !frame.player.camera.calls || !frame.player.camera.triangles ||
       !!frame.shadow.calls!==(quality!=='performance') || gl.getError() || gl.isContextLost())
      throw Error('Invalid '+lens+' at clearance '+frame.clearance)
    frame.jpeg=domElement.toDataURL('image/jpeg',.97).split(',')[1]
    samples.push(frame)
  }
  const state={seed:track.seed,length:track.length,gravel:onGravel(track),metres,tune,time:race.time,
    phase:land.time.value,countdown:race.countdown,exposure:stage.chase.exposure,
    racers:race.racers.map((r,i)=>({car:r.car.id,distance:r.distance,lateral:r.lateral,speed:r.speed,
      yaw:r.yaw,steer:r.steer,brake:r.brake,body:vehicles[i].root.matrixWorld.toArray()}))}
  stage.stop()
  return {state,samples}
}

function compare(run,sample) {
  const before=baseline.runs.find(r=>r.name===run.name && r.id===run.id && r.light===run.light && r.car===run.car)
  const ref=before?.samples.find(s=>s.lens===sample.lens)
  if(!ref || JSON.stringify(before.state)!==JSON.stringify(run.state)) throw Error('Race state mismatch '+sample.file)
  sample.matchedPose=JSON.stringify(ref.pose)===JSON.stringify(sample.pose)
  if(!sample.matchedPose) throw Error('Camera mismatch '+sample.file)
  const delta=(a,b)=>({calls:a.calls-b.calls,triangles:a.triangles-b.triangles})
  const passes=(a,b)=>({camera:delta(a.camera,b.camera),shadow:delta(a.shadow,b.shadow)})
  sample.delta={...passes(sample,ref),total:delta(sample.total,ref.total),
    player:passes(sample.player,ref.player),rivals:passes(sample.rivals,ref.rivals)}
}
await mkdir(folder,{recursive:true})
const browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  for(const plan of plans) {
    const page=await browser.newPage({viewport:settings.viewport})
    const fail=message=>report.errors.push({plan,message})
    page.on('pageerror',e=>fail(e.message))
    page.on('console',m=>{if(m.type()==='error') fail(m.text())})
    await page.addScriptTag({content})
    const result=await page.evaluate(capture,{plan,settings})
    await page.close()
    if(report.errors.length) throw Error(report.errors[0].message)
    const run={...plan,...result}
    report.runs.push(run)
    for(const sample of run.samples) {
      sample.file=[plan.id,plan.car,plan.light,plan.name,sample.lens].join('-')+'.jpg'
      await writeFile(join(folder,sample.file),Buffer.from(sample.jpeg,'base64'))
      delete sample.jpeg
      if(baseline) compare(run,sample)
      console.log(sample.file,'player',sample.player.camera.calls,sample.player.camera.triangles,
        'total',sample.total.calls,sample.total.triangles,...(baseline?['delta',sample.delta.total.calls,sample.delta.total.triangles]:[]))
    }
  }
  if(await fingerprint()!==report.sha256) throw Error('Source changed during capture')
} catch(error) {
  if(!report.errors.length) report.errors.push({message:error.message})
  throw error
} finally {
  await browser.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
