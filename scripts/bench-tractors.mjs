// node scripts/bench-tractors.mjs baseline --source=.studio/tractors-probe/base/src
// node scripts/bench-tractors.mjs revised --compare=baseline [--car=massey-super] [--track=road-624]
// node scripts/bench-tractors.mjs baseline --roadcars --source=.studio/roadcars/base/src
// node scripts/bench-tractors.mjs revised --roadcars --compare=baseline [--sky=day] [--car=cx30]
// Count rendered submissions at identical staged driving poses.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const { positionals, values } = parseArgs({ allowPositionals:true, options:{
  source:{type:'string',default:'src'}, compare:{type:'string'}, car:{type:'string'}, track:{type:'string'},
  sky:{type:'string'}, quality:{type:'string',default:'auto'}, roadcars:{type:'boolean'},
}})
const [label='latest'] = positionals
if(positionals.length>1 || ![label,values.compare??'base'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
if(!['auto','high','performance'].includes(values.quality)) throw Error('Use --quality=auto, high or performance')
const fleet=values.roadcars ? ['cx30','volvo','lancer','legacy01','legacy03','corolla','cx3'] :
  ['massey-super','massey','massey-rally','massey-rod','massey-max']
const plans=values.roadcars ? [
  {id:'airport',metres:340,light:'day',lenses:['chase','rear','front','side']},
  ...['sunset','rain','aurora'].map(light=>({id:'airport',metres:340,light,lenses:['chase','lamps'],brakes:true})),
] : [
  {id:'brekka',metres:0,light:'day',lenses:['chase','rear','front']},
  ...['day','rain','aurora'].map(light=>({id:'road-624',metres:3861.5,light,lenses:['chase','side']})),
  {id:'airport',metres:470,light:'sunset',lenses:['chase']},
  {id:'astun',metres:70,light:'rain',lenses:['chase']},
]
const grid=plan=>plan.brakes?['cx30','volvo','massey-super']:plan.id==='road-624'?['massey-super']:fleet
const runs=plans.flatMap(plan=>grid(plan).map(car=>({...plan,car})))
  .filter(({id,light,car})=>(!values.car || car===values.car) && (!values.track || id===values.track) &&
      (!values.sky || values.sky===light))
if(!runs.length) throw Error('No samples selected')

// Right, up and forward offsets in metres from the road surface, independent
// of vehicle geometry, suspension settings and chassis position corrections.
const lenses=values.roadcars ? {
  rear:{eye:[-4.1,1.72,-5.31],target:[0,.74,-.28],fov:30},
  front:{eye:[4.34,1.23,5.14],target:[0,.70,.23],fov:30},
  side:{eye:[-6.74,.97,.45],target:[0,.73,0],fov:31},
  lamps:{eye:[0,1.09,-5.31],target:[0,.77,-2],fov:27},
  tractor:{eye:[0,1.86,-6.3],target:[0,1.49,-2],fov:32},
} : {
  rear:{eye:[-4.25,2.64,-5.06],target:[0,1.18,-.3],fov:36},
  front:{eye:[4.5,1.79,5.29],target:[0,1.2,.12],fov:35},
  side:{eye:[-4.72,.36,.15],target:[0,1.26,.15],fov:48},
}
const root = resolve(import.meta.dirname,'..')
const source = resolve(root,values.source)
const entry = normalizePath(join(source,'bench-tractors-entry.ts'))
const { output } = await build({
  root,configFile:false,logLevel:'error',
  plugins:[{
    name:'bench-tractors',
    resolveId:id=>id===entry ? entry : null,
    load:id=>id===entry ? `
      import { Vector3 } from 'three'
      import { Stage } from './stage'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      import { tracks } from './tracks'
      import { road624 } from './road-624'
      import { terrainFor } from './terrain-height'
      import { updateRoad } from './road'
      window.bench={Vector3,Stage,Race,readProfile,cars,makeTune,tracks:[...tracks,road624],terrainFor,updateRoad}
    ` : null,
  }],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content = output.find(item=>item.isEntry).code

function render({plan,quality,phase,chase,lenses,sequence}) {
  const {id,light,metres,car}=plan
  const {Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad} = window.bench
  const track = tracks.find(t=>t.id===id)
  const driver = cars.find(c=>c.id===car)
  const tune = makeTune(driver)
  const race = new Race(track,driver,tune,false,'rookie')
  const stage = new Stage(document.body,Object.assign(readProfile(null),{light,quality}))
  stage.start(race,tune)
  if(race.racers.length!==(id==='road-624'?1:4)) throw Error('Unexpected grid size')
  const player=new Set(),rivals=new Set()
  stage.vehicles.forEach(({root},i)=>root.traverse(node=>(i?rivals:player).add(node)))
  const land = terrainFor(track)
  land.time.value=phase
  stage.sky.update(phase,stage.view)
  updateRoad(stage.road,phase)
  stage.rainTime=phase
  race.countdown=0

  // Three normally resets info between shadow and main passes. Count actual
  // submissions, including instancing, inside both passes and the shutter.
  const renderer = stage.canvas
  const {info,shadowMap,domElement} = renderer
  const gl = renderer.getContext()
  info.autoReset=false
  const counts = ()=>({calls:0,triangles:0})
  const passes = ()=>({camera:counts(),shadow:counts()})
  const shadowRender = shadowMap.render.bind(shadowMap)
  const submit = renderer.renderBufferDirect.bind(renderer)
  let pass='camera', frame
  shadowMap.render=(...args)=>{
    pass='shadow'
    try { shadowRender(...args) } finally { pass='camera' }
  }
  renderer.renderBufferDirect=(...args)=>{
    const {calls,triangles}=info.render
    submit(...args)
    if(!frame || calls===info.render.calls) return
    function add(bucket) {
      bucket.calls+=info.render.calls-calls
      bucket.triangles+=info.render.triangles-triangles
    }
    add(frame[pass])
    const object=args[4]
    if(player.has(object)) add(frame.player[pass])
    if(rivals.has(object)) add(frame.rivals[pass])
  }

  // One second of wheel spin, suspension, tyre spray and camera dynamics.
  // A slower centreline pass keeps the Superstock on the tight switchback.
  const descent=id==='road-624', tractor=car.startsWith('massey')
  const speed=descent?chase.crestSpeed:chase.speed
  for(let step=-59;step<=0;step++) {
    race.time=phase+step/60
    race.racers.forEach((r,i)=>{
      r.speed=speed
      r.distance=metres+step*speed/60+chase.lead[i]
      r.lateral=descent?0:chase.lateral[i]
      r.brake=i===2
      stage.vehicles[i].update(1/60,speed,r.steer,r.brake,r.boost)
    })
    const d=race.player.distance
    stage.spray.update(1/60,race)
    stage.chase.update(race,track.at(d),track.at(d+14),1/60,true,tractor,false,false)
  }

  // Use the centre of each outboard stop cluster, avoiding the middle brake
  // strip. Project through the actual suspension and lens for every exposure.
  function lampReadings() {
    const {root,lamps}=stage.vehicles[0]
    const stop=root.getObjectByName(tractor?'Brake lights':'Stop lamps')
    const glow=root.getObjectByName(tractor?'Brake glow':'Taillight glow')
    const vertices=stop?.geometry?.attributes.position
    const {width,height}=domElement
    function centre(side) {
      const lo=new Vector3(Infinity,Infinity,Infinity),hi=lo.clone().negate()
      const v=new Vector3()
      for(let i=0;i<(vertices?.count??0);i++) {
        v.fromBufferAttribute(vertices,i)
        if(side*v.x<.35 || v.z<1.5) continue
        lo.min(v);hi.max(v)
      }
      const fromMesh=Number.isFinite(lo.x)
      const projected=fromMesh
        ? stop.localToWorld(lo.lerp(hi,.5))
        : lamps.frame.localToWorld(new Vector3(...lamps.rear).multiply(new Vector3(side,1,1)))
      projected.project(stage.view)
      const x=Math.floor(width*(1+projected.x)*.5), y=Math.floor(height*(1-projected.y)*.5)
      // A 3 x 3 region can land on a different prism when the suspension
      // pitches one pixel. Average a patch across multiple moulded ribs.
      const radius=4, size=radius*2+1
      if(x<radius || x>=width-radius || y<radius || y>=height-radius) throw Error('Brake lamp off screen')
      const pixels=new Uint8Array(size*size*4)
      gl.readPixels(x-radius,height-y-radius-1,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const rgb=[0,0,0]
      for(let i=0;i<pixels.length;i+=4) for(let c=0;c<3;c++) rgb[c]+=pixels[i+c]/(size*size)
      return {x,y,size,fromMesh,rgb,luma:.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
    }
    const left=centre(-1),right=centre(1)
    return {left,right,mean:(left.luma+right.luma)/2,glow:glow?.material?.opacity,
      color:stop?.material?.color?.getHexString()}
  }

  const samples=[]
  function capture(lens,step,dt) {
    info.reset()
    frame={lens,...passes(),player:passes(),rivals:passes()}
    if(lens==='chase') stage.drawRace(race,dt)
    else {
      const {position,right,forward}=track.at(race.player.distance)
      const up=new Vector3().crossVectors(right,forward).normalize()
      const point=([x,y,z])=>position.clone().addScaledVector(right,race.player.lateral+x)
        .addScaledVector(up,y).addScaledVector(forward,z)
      const settings=lenses[lens==='lamps' && tractor?'tractor':lens]
      stage.drawPhoto(point(settings.eye),point(settings.target),settings.fov)
    }
    if(step) Object.assign(frame,{step:step.name,seconds:step.tick/120,brake:race.player.brake,
      distance:race.player.distance,speed:race.player.speed,lamps:lampReadings()})
    const {camera,shadow}=frame
    const {calls,triangles}=info.render
    frame.total={calls,triangles}
    frame.pose={eye:stage.view.position.toArray(),rotation:stage.view.quaternion.toArray(),fov:stage.view.fov}
    const error=gl.getError()
    if(error || gl.isContextLost() || Math.abs(land.time.value-race.time)>1e-6 ||
      !camera.calls || !camera.triangles || !!shadow.calls!==shadowMap.enabled ||
      camera.calls+shadow.calls!==calls || camera.triangles+shadow.triangles!==triangles)
      throw Error('Inconsistent frame '+lens+', GL error '+error)
    for(const pass of ['camera','shadow']) for(const metric of ['calls','triangles']) {
      if(frame.player[pass][metric]+frame.rivals[pass][metric]>frame[pass][metric])
        throw Error('Inconsistent vehicle submissions')
    }
    if(!frame.player.camera.calls) throw Error('Player missing in '+lens)
    frame.jpeg=domElement.toDataURL('image/jpeg',.97).split(',')[1]
    samples.push(frame)
    frame=undefined
  }
  if(!plan.brakes) {
    for(const lens of plan.lenses) capture(lens,null,0)
  } else {
    // Stage the same deceleration for every car. Use 60 Hz steps and a final
    // half-step to hit exactly 125 ms after release. Draw the chase before
    // the paired still so the body, shutter and light response advance once.
    let tick=0
    for(const step of sequence) {
      let dt=0
      while(tick<step.tick) {
        const next=Math.min(tick+2,step.tick)
        dt=(next-tick)/120
        race.time=phase+next/120
        race.player.brake=step.brake
        if(step.brake) race.player.speed-=15.5*dt
        for(const r of race.racers) r.distance+=r.speed*dt
        tick=next
        if(tick<step.tick) stage.drawRace(race,dt)
      }
      for(const lens of plan.lenses) capture(lens,step,dt)
    }
  }
  stage.stop()
  return {speed,seed:track.seed,racers:race.racers.map(r=>r.car.id),paint:tune.paint,samples}
}

const parent=join(root,'.studio',values.roadcars?'roadcars-probe':'tractors-probe')
const folder=join(parent,label)
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
await mkdir(folder,{recursive:true})
const chase={speed:43,crestSpeed:12.5,lead:[0,10,17,30],lateral:[.35,-2.65,2.55,-1.1]}
const viewport={width:1600,height:900}
const phase=1.5
const {quality}=values
const sequence=values.roadcars ? [
  {name:'0-straight',tick:0,brake:false},{name:'1-attack',tick:2,brake:true},
  {name:'2-lit',tick:24,brake:true},{name:'3-release',tick:26,brake:false},
  {name:'4-coast',tick:39,brake:false},
] : undefined
const report={source:relative(root,source),compare:values.compare,phase,quality,chase,viewport,lenses,sequence,runs:[],errors:[]}
if (sequence) report.sampling = 'outer-stop-9x9'
const inputs=r=>JSON.stringify([r.phase,r.quality,r.chase,r.viewport,r.lenses,r.sequence,r.sampling])
if(baseline && (baseline.errors.length || inputs(report)!==inputs(baseline)))
  throw Error('Baseline failed or its inputs differ')

function compare(run,sample) {
  const {id,car,light,metres}=run
  const original=baseline.runs.find(r=>r.id===id && r.car===car && r.light===light && r.metres===metres)
  const before=original?.samples.find(s=>s.lens===sample.lens && s.step===sample.step)
  if(!before || original.seed!==run.seed || original.speed!==run.speed ||
      before.distance!==sample.distance || before.speed!==sample.speed || before.seconds!==sample.seconds ||
      before.brake!==sample.brake ||
      JSON.stringify(original.racers)!==JSON.stringify(run.racers))
    throw Error('No equivalent baseline race for '+[id,car,light,sample.lens].join(' '))
  const delta=(a,b)=>({calls:a.calls-b.calls,triangles:a.triangles-b.triangles})
  const passes=(a,b)=>({camera:delta(a.camera,b.camera),shadow:delta(a.shadow,b.shadow)})
  sample.matchedPose=JSON.stringify(before.pose)===JSON.stringify(sample.pose)
  if(!sample.matchedPose) console.warn('Camera changed for',id,car,light,sample.lens)
  sample.delta={...passes(sample,before),total:delta(sample.total,before.total),
    player:passes(sample.player,before.player),rivals:passes(sample.rivals,before.rivals)}
  if(sample.lamps) sample.delta.meanLuma=sample.lamps.mean-before.lamps.mean
}

const browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  for(const plan of runs) {
    const {id,car,light}=plan
    const page=await browser.newPage({viewport})
    const fail=message=>report.errors.push({id,car,light,message})
    page.on('pageerror',e=>fail(e.message))
    page.on('console',m=>{if(m.type()==='error') fail(m.text())})
    await page.addScriptTag({content})
    const result=await page.evaluate(render,{plan,quality,phase,chase,lenses,sequence})
    await page.close()
    const run={...plan,...result}
    report.runs.push(run)
    for(const sample of run.samples) {
      const file=[id,car,light,sample.lens,sample.step].filter(Boolean).join('-')+'.jpg'
      await writeFile(join(folder,file),Buffer.from(sample.jpeg,'base64'))
      delete sample.jpeg
      if(baseline) compare(run,sample)
      const {calls,triangles}=sample.player.camera
      console.log(file,'player',calls,triangles,'total',sample.total.calls,sample.total.triangles,
        ...(sample.lamps ? ['luma',sample.lamps.mean.toFixed(1)] : []),
        baseline ? 'player delta '+sample.delta.player.camera.calls+' / '+sample.delta.player.camera.triangles : '')
    }
  }
  if(report.errors.length) throw Error(report.errors[0].message)
} catch(error) {
  if(!report.errors.length) report.errors.push({message:error.message})
  throw error
} finally {
  await browser.close()
  const file=join(folder,'submissions.json')
  await writeFile(file,JSON.stringify(report,null,2)+'\n')
  console.log(file)
}
