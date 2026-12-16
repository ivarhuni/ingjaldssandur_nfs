// node scripts/bench-lights.mjs baseline --source=.studio/lamplight/base/src
// node scripts/bench-lights.mjs revised --compare=baseline [--car=cx30] [--sky=rain] [--track=airport]
// Same-pose road-light attribution. The hidden passes never hide the vehicle,
// its flame, its sprites or the airborne mist. Timings are outside this probe.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},compare:{type:'string'},track:{type:'string'},
  sky:{type:'string'},car:{type:'string'},quality:{type:'string',default:'auto'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'ref'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
if(!['auto','high','performance'].includes(values.quality)) throw Error('Invalid quality')
const plans=[
  ['airport','rain','cx30',340],
  ['airport','aurora','massey-super',340],
  ['vonarland','rain','volvo',65],
  ['vonarland','aurora','cx30',65],
  ['vonarland','rain','cx30',65,true], // same road, pool and lens as Volvo
].map(([id,light,car,d,frontOnly=false])=>({id,light,car,d,frontOnly}))
  .filter(({id,light,car})=>(!values.track||values.track===id) && (!values.sky||values.sky===light)
    && (!values.car||values.car===car))
if(!plans.length) throw Error('No matching cases')
const settings={
  quality:values.quality,width:1280,height:720,phase:1.5,speed:34,
  // Vehicle time in 60 Hz ticks. Keep road station, texture phase and sky
  // locked to separate energy changes from passing over a different puddle.
  brake:[1,12],boost:[37,54],
  keys:{0:'idle',1:'brake-on',3:'brake-rise',12:'brake-held',13:'brake-off',15:'brake-fade',20:'brake-tail',
    36:'coast',37:'boost-on',42:'boost-surge',54:'boost-held',55:'boost-off',57:'afterfire',62:'decay',78:'cold'},
}
const root=resolve(import.meta.dirname,'..')
const source=resolve(root,values.source)
const parent=join(root,'.studio','lamplight-probe')
const folder=join(parent,label)
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
  throw Error('Baseline failed or its inputs differ')
const entry=normalizePath(join(source,'bench-lights-entry.ts'))
const {output}=await build({
  root,configFile:false,logLevel:'error',
  plugins:[{name:'bench-lights',resolveId:id=>id===entry?entry:null,load:id=>id===entry?`
    import { Vector3 } from 'three'
    import { Stage } from './stage'
    import { Race } from './race'
    import { readProfile } from './profile'
    import { cars, makeTune } from './cars'
    import { tracks } from './tracks'
    import { terrainFor } from './terrain-height'
    import { updateRoad } from './road'
    window.bench={Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad}
  `:null}],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content=output.find(item=>item.isEntry).code

function render({plan,settings}) {
  const {Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad}=window.bench
  const {id,light,car,d,frontOnly}=plan
  const {width,height,phase,quality,speed,brake,boost,keys}=settings
  const track=tracks.find(t=>t.id===id)
  const driver=cars.find(c=>c.id===car)
  const tune=makeTune(driver)
  const race=new Race(track,driver,tune,false,'rookie')
  const stage=new Stage(document.body,Object.assign(readProfile(null),{light,quality}))
  stage.start(race,tune)
  const {canvas,view,roadLights:lights,vehicles}=stage
  const {info,shadowMap,domElement}=canvas
  const gl=canvas.getContext()
  if(domElement.width!==width || domElement.height!==height) throw Error('Unexpected backing size')
  const surface=stage.road.children.find(o=>o.geometry?.attributes.road)
  if(!surface || lights.rear.length!==4) throw Error('Missing road or lamp bank')
  race.countdown=0
  race.time=phase
  terrainFor(track).time.value=phase
  updateRoad(stage.road,phase)
  stage.sky.update(phase,view)

  // Mutate the live uniform vectors only for the main road draw, restoring
  // them before any other material (including the headlight mist) sees them.
  // "slot" includes the wet paint/silhouette term. "signal" retains it and
  // removes just braking and exhaust. Preserve emission.y (lamp warmth).
  const counts=()=>({calls:0,triangles:0})
  const submit=canvas.renderBufferDirect.bind(canvas)
  const shadows=shadowMap.render.bind(shadowMap)
  info.autoReset=false
  let pass='camera',mode,frame
  shadowMap.render=(...args)=>{
    pass='shadow'
    try {shadows(...args)} finally {pass='camera'}
  }
  canvas.renderBufferDirect=(...args)=>{
    if(!frame) return submit(...args)
    const isRoad=pass==='camera' && args[4]===surface
    const saved=[]
    if(isRoad && mode!=='on') {
      for(const i of mode==='rivals'?[1,2,3]:[0]) {
        const rear=lights.rear[i], jet=lights.jet[i], emission=lights.emission?.[i]
        if(mode==='cool') {
          if(emission) {saved.push([emission,emission.clone()]);emission.y=0}
          continue
        }
        saved.push([rear,rear.clone()],[jet,jet.clone()])
        if(emission) {
          saved.push([emission,emission.clone()])
          emission.set(0,emission.y,0,0)
        }
        rear.w=mode==='signal'?Math.abs(rear.w):0
        jet.w=0
      }
    }
    const {calls,triangles}=info.render
    try {submit(...args)} finally {for(const [v,old] of saved) v.copy(old)}
    const add=b=>{b.calls+=info.render.calls-calls;b.triangles+=info.render.triangles-triangles}
    add(frame[pass])
    if(isRoad) add(frame.road)
  }

  const samples=[],files={}
  const axis=track.at(d)
  const up=new Vector3().crossVectors(axis.right,axis.forward).normalize()
  function lens(end) {
    if(end==='grid') { stage.drawRace(race,0);return }
    const sign=end==='front'?1:-1
    const point=(z,y)=>axis.position.clone().addScaledVector(axis.forward,z*sign).addScaledVector(up,y)
    stage.drawPhoto(point(10,2.62),point(3.36,.14),40)
  }
  function expose(end,control,name) {
    info.reset()
    mode=control
    frame={camera:counts(),shadow:counts(),road:counts()}
    lens(end)
    const {calls,triangles}=info.render
    const {camera,shadow,road}=frame
    if(!road.calls || !road.triangles || camera.calls+shadow.calls!==calls ||
       camera.triangles+shadow.triangles!==triangles || !!shadow.calls!==shadowMap.enabled)
      throw Error('Mismatched renderer submissions')
    frame.total={calls,triangles}
    const pose={eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov}
    const pixels=new Uint8Array(width*height*4)
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(name) files[name]=domElement.toDataURL('image/jpeg',.96).split(',')[1]
    if(gl.getError() || gl.isContextLost()) throw Error('WebGL failed')
    const result={pose,counts:frame,pixels}
    frame=undefined
    return result
  }

  // Project a fixed patch into the image. The 3.8 m-wide strip is wholly
  // outside the bumper. The grid control instead measures the entire image.
  function region(end) {
    if(end==='grid') return [[0,0],[width,0],[width,height],[0,height]]
    const sign=end==='front'?1:-1
    const near=end==='front'?3.55:2.65
    return [[-1,near],[1,near],[1,5.5],[-1,5.5]].map(([side,run])=>{
      const p=track.at(d+run*sign)
      const v=p.position.clone().addScaledVector(p.right,side*1.9).project(view)
      return [(1+v.x)*width/2,(1-v.y)*height/2]
    })
  }
  function difference(a,b,polygon) {
    if(JSON.stringify(a.pose)!==JSON.stringify(b.pose) || JSON.stringify(a.counts)!==JSON.stringify(b.counts))
      throw Error('Control changed camera or submissions')
    const on=[0,0,0],off=[0,0,0],delta=[0,0,0]
    let n=0,changed=0,peak=0
    for(let y=0;y<height;y++) {
      const edges=[]
      for(let j=0;j<4;j++) {
        const [x0,y0]=polygon[j],[x1,y1]=polygon[(j+1)%4]
        if((y0>y+.5)!==(y1>y+.5)) edges.push(x0+(x1-x0)*(y+.5-y0)/(y1-y0))
      }
      if(edges.length!==2) continue
      const left=Math.max(0,Math.ceil(Math.min(...edges)-.5)),right=Math.min(width,Math.ceil(Math.max(...edges)-.5))
      for(let x=left;x<right;x++) {
        const i=4*((height-y-1)*width+x)
        let largest=0
        for(let k=0;k<3;k++) {
          on[k]+=a.pixels[i+k];off[k]+=b.pixels[i+k]
          largest=Math.max(largest,Math.abs(a.pixels[i+k]-b.pixels[i+k]))
        }
        if(largest>3) changed++
        peak=Math.max(largest,peak)
        n++
      }
    }
    if(!n || polygon.some(([x,y])=>x<0 || x>width || y<0 || y>height))
      throw Error('Road patch outside view')
    for(let k=0;k<3;k++) {on[k]/=n;off[k]/=n;delta[k]=on[k]-off[k]}
    const luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2]
    return {n,changed,peak,on,off,delta,luma:luma(delta)}
  }
  function measure(end,tick,key) {
    const name=end+'-'+key
    const image=expose(end,'on',name)
    const polygon=region(end)
    const {pose,counts}=image
    const sample={name,tick,pose,counts,polygon}
    if(end==='grid') {
      sample.rivals=difference(image,expose(end,'rivals',name+'-muted'),polygon)
    } else {
      const banks=['front','rear','body','jet','emission'].filter(k=>lights[k])
      sample.lights=Object.fromEntries(banks.map(k=>[k,lights[k][0].toArray()]))
      const keep=tick===0 || key==='brake-held' || key==='boost-held' || key==='afterfire'
      sample.slot=difference(image,expose(end,'slot',keep?name+'-muted':null),polygon)
      if(end==='front') {
        // Compare the very same headlight to its cool variant without
        // changing the position, sky, body tint or reflections of the car.
        sample.warmth=difference(image,expose(end,'cool'),polygon)
      } else {
        sample.signal=difference(image,expose(end,'signal',keep?name+'-neutral':null),polygon)
        const root=vehicles[0].root
        sample.flow=root.getObjectByName('Boost exhaust')?.material.uniforms.flow.value.toArray()
        sample.glow=root.getObjectByName('Taillight glow')?.material.opacity ??
          root.getObjectByName('Brake glow')?.material.opacity
      }
    }
    if(tick===0 || key==='brake-held' || key==='boost-held') {
      sample.control=difference(image,expose(end,'on'),polygon).peak
      if(sample.control>1) throw Error('Unstable repeat at '+name)
    }
    samples.push(sample)
  }

  measure('grid',0,'start')
  // Retain the seeded four-racer grid for the start, then move the rivals
  // farther along the same road so they cannot occlude the target lamps.
  race.racers.forEach((r,i)=>{r.distance=d+36*i;r.lateral=0;r.speed=speed})
  for(let tick=-59;tick<=Math.max(...Object.keys(keys));tick++) {
    const r=race.player
    r.brake=tick>=brake[0] && tick<=brake[1]
    r.boost=tick>=boost[0] && tick<=boost[1]
    vehicles[0].update(1/60,speed,r.steer,r.brake,r.boost,true)
    if(!keys[tick]) continue
    stage.drawRace(race,0)
    if(tick===0) measure('front',tick,'steady')
    if(frontOnly) break
    measure('rear',tick,keys[tick])
  }
  stage.stop()
  return {files,samples,surface:surface.name,racers:race.racers.map(r=>r.car.id)}
}

const report={source:relative(root,source),compare:values.compare,settings,runs:[],errors:[]}
function compare(run) {
  const previous=baseline.runs.find(r=>r.key===run.key)
  const inputs=r=>JSON.stringify([r.d,r.surface,r.racers,r.frontOnly])
  if(!previous || inputs(run)!==inputs(previous)) throw Error('No matching baseline race for '+run.key)
  for(const frame of run.samples) {
    const before=previous.samples.find(s=>s.name===frame.name)
    const pose=s=>JSON.stringify([s.tick,s.pose,s.polygon])
    if(!before || pose(frame)!==pose(before)) throw Error('Pose mismatch at '+run.key+' '+frame.name)
    const delta=frame.delta={}
    for(const pass of ['camera','shadow','road','total']) {
      const a=frame.counts[pass],b=before.counts[pass]
      delta[pass]={calls:a.calls-b.calls,triangles:a.triangles-b.triangles}
    }
    for(const key of ['slot','signal','warmth','rivals']) if(frame[key]) {
      const a=frame[key],b=before[key]
      if(!b || a.n!==b.n) throw Error('Region mismatch at '+run.key+' '+frame.name)
      delta[key]={rgb:a.delta.map((v,i)=>v-b.delta[i]),luma:a.luma-b.luma,changed:a.changed-b.changed}
    }
  }
}
await mkdir(folder,{recursive:true})
const browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  for(const plan of plans) {
    const {width,height}=settings
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',err=>report.errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.addScriptTag({content})
    const {files,...result}=await page.evaluate(render,{plan,settings})
    await page.close()
    const key=[plan.id,plan.light,plan.car].join('-')
    for(const [name,data] of Object.entries(files))
      await writeFile(join(folder,key+'-'+name+'.jpg'),Buffer.from(data,'base64'))
    const run={key,...plan,...result}
    report.runs.push(run)
    if(report.errors.length) throw Error(report.errors[0])
    if(baseline) compare(run)
    for(const s of result.samples) {
      const metric=s.signal?'signal':s.slot?'slot':'rivals'
      const effect=s[metric]
      console.log(key,s.name,'RGB',effect.delta.map(v=>v.toFixed(2)).join('/'),'luma',effect.luma.toFixed(2),
        'changed',effect.changed,'draws',s.counts.total.calls,'tris',s.counts.total.triangles,
        ...(baseline?['delta luma',s.delta[metric].luma.toFixed(2),'draws',s.delta.total.calls,'tris',s.delta.total.triangles]:[]))
    }
  }
} catch(error) {
  if(!report.errors.length) report.errors.push(error.message)
  throw error
} finally {
  await browser.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
