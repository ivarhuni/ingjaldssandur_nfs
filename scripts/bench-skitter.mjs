// node scripts/bench-skitter.mjs original --source=.studio/skitter/original/src
// node scripts/bench-skitter.mjs ship --compare=original [--case=arc] [--lens=side]
// For shadowless comparisons use --quality=performance on a separate pair.
// Each take starts from the real grid. The odometer and spray are never staged.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},compare:{type:'string'},quality:{type:'string',default:'auto'},
  car:{type:'string'},track:{type:'string'},sky:{type:'string'},case:{type:'string'},lens:{type:'string'},
  quick:{type:'boolean'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'base'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
if(!['auto','performance','high'].includes(values.quality)) throw Error('Unknown quality')
const plans=[
  // Case, route, stock car, sky, first physics tick, handbrake arc, camera motion.
  ['launch','airport','massey','day',478],
  ['fast','airport','cx30','day',1724],
  ['arc','airport','massey-max','sunset',1138,true],
  ['slide','airport','volvo','day',1138,true],
  ['crest','road-624','cx30','sunset',3610],
  ['hairpin','road-624','massey-rally','day',12902],
  ['braking','brekka','volvo','sunset',1102],
  ['night','brekka','massey-super','aurora',1196],
  ['rain','airport','cx30','rain',1724],
  ['splash','airport','massey-max','rain',1138,true],
  ['still','airport','cx30','day',1724,false,false],
  ['sealed','saebol-1','volvo','day',1150],
].map(([name,id,car,light,tick,arc=false,motion=true])=>({name,id,car,light,tick,arc,motion}))
  .filter(p=>(!values.quick||['launch','fast','arc','rain','sealed'].includes(p.name)) &&
    (!values.case||values.case===p.name) && (!values.track||values.track===p.id) &&
    (!values.car||values.car===p.car) && (!values.sky||values.sky===p.light))

// Eye and target in metres relative to the travelling chassis, [right, up,
// forward]. Keep the tyre at one side of the frame to show the trailing plume.
const settings={
  quality:values.quality,viewport:{width:1440,height:810},hz:120,warmup:120,
  lenses:{
    rear:[[-2.24,.47,-6.1],[-.74,.51,-1.98],35],
    side:[[3.39,.32,-2.87],[.85,.35,-3.14],36],
    rim:[[-3.03,.24,-2.37],[-.84,.28,-2.28],27],
    flight:[[1.49,.26,-6.12],[.96,.28,-1.91],21],
    wake:[[-2.95,.63,-5.39],[-.96,.49,-1.27],43],
    tractorWake:[[-3.6,.84,-6.73],[-.55,1.17,-1.35],43],
  },
  frames:[['chase',0],['rear',0],['side',0],['rim',0],['flight',0],['flight',1],['flight',2],['wake',6]],
}
const selected=settings.frames.filter(([lens])=>!values.lens||lens===values.lens)
if(!plans.length||!selected.length)throw Error('No samples selected')
const root=resolve(import.meta.dirname,'..'),source=resolve(root,values.source)
const parent=join(root,'.studio/skitter-probe'),folder=join(parent,label)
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
const entry=normalizePath(join(source,'bench-skitter-entry.ts'))
const {output}=await build({
  root,configFile:false,logLevel:'error',plugins:[{
    name:'bench-skitter',resolveId:id=>id===entry?entry:null,
    load:id=>id===entry?`
      import { Vector3 } from 'three'
      import { Stage } from './stage'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      import { tracks } from './tracks'
      import { road624 } from './road-624'
      import { terrainFor } from './terrain-height'
      import { onGravel } from './road-surface'
      window.bench={Vector3,Stage,Race,readProfile,cars,makeTune,tracks:[...tracks,road624],terrainFor,onGravel}
    `:null,
  }],build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content=output.find(item=>item.isEntry).code

function capture({plan,settings,selected}) {
  const {Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,onGravel}=window.bench
  const {id,light,car,tick,arc,motion}=plan
  const {quality,viewport,hz,warmup}=settings
  const course=tracks.find(t=>t.id===id),driver=cars.find(c=>c.id===car)
  const tune=makeTune(driver)
  // Solo turn prevents unrelated traffic from obscuring a low lens.
  const race=new Race(course,driver,tune,false,'club',1,true)
  const {track,player}=race
  const stage=new Stage(document.body,Object.assign(readProfile(null),{light,quality,track:id,car,motion}))
  stage.start(race,tune)
  const {canvas,view,spray}=stage
  const {info,shadowMap,domElement}=canvas,gl=canvas.getContext()
  const chip=spray.root.getObjectByName('Wheel effect CHIP')
  const land=terrainFor(track)
  if(!chip || race.racers.length!==1 || domElement.width!==viewport.width || domElement.height!==viewport.height)
    throw Error('Unexpected scene')
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  let clock=0
  function advance(until) {
    while(clock<until) {
      input.handbrake=arc && clock>=1080 && clock<1165
      input.steer=input.handbrake?-.88:0
      race.step(1/hz,input)
      clock++
    }
  }
  // The oldest airborne chip lives less than half a second. Fill all live
  // spray from a full second of continuous driving at 60 Hz before the take.
  const render=canvas.render,shutter=stage.shutter,draw=shutter?.draw
  canvas.render=()=>{}
  if(shutter) shutter.draw=()=>{}
  try {
    advance(tick-warmup)
    while(clock<tick-2) {
      advance(clock+2)
      stage.drawRace(race,2/hz)
    }
  } finally {
    canvas.render=render
    if(shutter) shutter.draw=draw
  }

  const counts=()=>({calls:0,triangles:0})
  const shadow=shadowMap.render.bind(shadowMap),submit=canvas.renderBufferDirect.bind(canvas)
  let frame,pass='camera'
  info.autoReset=false
  shadowMap.render=(...args)=>{
    pass='shadow'
    try { shadow(...args) } finally { pass='camera' }
  }
  canvas.renderBufferDirect=(...args)=>{
    const {calls,triangles}=info.render
    submit(...args)
    if(!frame || calls===info.render.calls)return
    const add=bucket=>{
      bucket.calls+=info.render.calls-calls
      bucket.triangles+=info.render.triangles-triangles
    }
    add(frame[pass])
    if(args[4]===chip) add(frame.chip)
    else add(frame.other)
  }
  const samples=[]
  function expose(lens,offset) {
    info.reset()
    frame={lens,offset,camera:counts(),shadow:counts(),chip:counts(),other:counts()}
    if(lens==='chase')stage.drawRace(race,2/hz)
    else {
      const wide=lens==='wake' && car.startsWith('massey')
      const [eye,target,fov]=settings.lenses[wide?'tractorWake':lens]
      const body=stage.vehicles[0].root
      const point=([x,y,z])=>new Vector3(x,y,-z).applyQuaternion(body.quaternion).add(body.position)
      stage.drawPhoto(point(eye),point(target),fov)
    }
    if(!selected.some(([l,o])=>l===lens && o===offset))return
    const {calls,triangles}=info.render
    frame.total={calls,triangles}
    frame.pose={eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov}
    const {x,y,z}=view.position
    frame.clearance=y-land.height(x,z)
    frame.state={tick:clock,time:race.time,phase:land.time.value,drifting:race.drifting,
      distance:player.distance,speed:player.speed,lateral:player.lateral,sideSpeed:player.sideSpeed,
      steer:player.steer,yaw:player.yaw,brake:player.brake,boost:player.boost,impact:race.impact,
      body:stage.vehicles[0].root.matrixWorld.toArray(),exposure:stage.chase.exposure}
    const {geometry,material}=chip
    const {birth,motion:velocity}=geometry.attributes
    const now=material.uniforms.seconds.value
    let alive=0
    for(let i=0;i<geometry.instanceCount;i++) {
      const age=now-birth.getW(i)
      if(age>=0 && age<velocity.getW(i))alive++
    }
    frame.pool={submitted:geometry.instanceCount,alive,seconds:now}
    for(const key of ['calls','triangles']) {
      if(frame.camera[key]+frame.shadow[key]!==frame.total[key] || frame.chip[key]+frame.other[key]!==frame.total[key])
        throw Error('Inconsistent counts')
    }
    if(frame.chip.calls!==1 || !alive || race.drifting!==arc || race.impact>.0001 || clock!==tick+2*offset ||
        frame.clearance<.1 || !!frame.shadow.calls!==(quality!=='performance') || gl.getError() || gl.isContextLost())
      throw Error('Unexpected '+plan.name+' '+lens+' '+JSON.stringify(frame))
    frame.jpeg=domElement.toDataURL('image/jpeg',.98).split(',')[1]
    samples.push(frame)
  }
  // Retain the same update and render order even for filtered comparisons.
  for(let i=0;i<=selected.at(-1)[1];i++) {
    advance(tick+2*i)
    frame=undefined
    if(i)stage.drawRace(race,2/hz)
    for(const [lens,offset] of settings.frames)if(offset===i)expose(lens,offset)
  }
  stage.stop()
  return {seed:track.seed,length:track.length,gravel:onGravel(track),tune,samples}
}

function compare(run,sample) {
  const before=baseline.runs.find(r=>r.name===run.name)
  const ref=before?.samples.find(s=>s.file===sample.file)
  const inputs=({samples,...rest})=>JSON.stringify(rest)
  if(!ref || inputs(run)!==inputs(before) || JSON.stringify(ref.state)!==JSON.stringify(sample.state))
    throw Error('Race state mismatch '+sample.file)
  sample.matchedPose=JSON.stringify(ref.pose)===JSON.stringify(sample.pose)
  if(!sample.matchedPose)throw Error('Camera mismatch '+sample.file)
  sample.imageChanged=ref.sha256!==sample.sha256
  sample.delta={}
  const dry=run.gravel && run.light!=='rain'
  for(const pass of ['camera','shadow','chip','other','total']){
    const calls=sample[pass].calls-ref[pass].calls
    const triangles=sample[pass].triangles-ref[pass].triangles
    sample.delta[pass]={calls,triangles}
    if(calls || (triangles && (!dry || pass==='shadow'||pass==='other')))
      throw Error('Unexpected '+pass+' delta at '+sample.file+' '+JSON.stringify(sample.delta[pass]))
  }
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
    const result=await page.evaluate(capture,{plan,settings,selected})
    await page.close()
    if(report.errors.length)throw Error(report.errors[0].message)
    const run={...plan,...result}
    report.runs.push(run)
    for(const sample of run.samples) {
      sample.file=[plan.name,plan.car,plan.light,sample.lens,sample.offset].join('-')+'.jpg'
      const jpeg=Buffer.from(sample.jpeg,'base64')
      sample.sha256=createHash('sha256').update(jpeg).digest('hex')
      await writeFile(join(folder,sample.file),jpeg)
      delete sample.jpeg
      if(baseline)compare(run,sample)
      console.log(sample.file,'live',sample.pool.alive,'chip',sample.chip.triangles,'total',sample.total.calls,sample.total.triangles,
        ...(baseline?['delta',sample.delta.total.calls,sample.delta.total.triangles,'image',sample.imageChanged?'changed':'same']:[]))
    }
  }
  if(await fingerprint()!==report.sha256) throw Error('Source changed during capture')
} catch(error) {
  if(!report.errors.length)report.errors.push({message:error.message})
  throw error
} finally {
  await browser.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
