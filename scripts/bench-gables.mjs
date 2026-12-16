// node scripts/bench-gables.mjs baseline --source=.studio/gables/base/src
// node scripts/bench-gables.mjs revised --compare=baseline [--sky=day] [--track=saebol]
// Fixed Sæból race and Photo views. Draws include shadows and the race shutter.
// The parcel markers are projections of reference points, not an occlusion test.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},compare:{type:'string'},sky:{type:'string'},track:{type:'string'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'ref'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
const race=(...stations)=>stations.map(metres=>({id:'chase-'+metres,metres}))
const plans={
  saebol:[{id:'grid'},...race(20,55,72,180,2050,2180,2230,2270),
    {id:'house',photo:1,title:'Sæból'},{id:'church',photo:2,title:'Sæbólskirkja'},
    {id:'farms',photo:4,title:'The three farms'}],
  'saebol-1':[...race(32,125),{id:'house',photo:1,title:'Sæból 1'}],
  'saebol-3':[...race(1940,1995),{id:'house',photo:1,title:'Sæból 3'}],
  'road-624':race(8510,8630,8730),
}
const tracks=Object.keys(plans).filter(id=>!values.track||values.track===id)
const skies=['day','sunset','rain','aurora'].filter(light=>!values.sky||values.sky===light)
if(!skies.length || !tracks.length) throw Error('Unknown sky or track')
const root=resolve(import.meta.dirname,'..')
const parent=join(root,'.studio','gables-probe')
const folder=join(parent,label)
const source=resolve(root,values.source)
const modulePath='/'+normalizePath(relative(root,source))
const settings={width:1280,height:720,hz:60,car:'cx30',difficulty:'club',assisted:true}
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
  throw Error('The reference failed or used different inputs')

// Check that no source module changes during the run, including imported data.
async function fingerprint() {
  const hash=createHash('sha256')
  const files=await readdir(source,{recursive:true,withFileTypes:true})
  for(const file of files.filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name)).sort()) {
    hash.update(normalizePath(relative(source,file))+'\0').update(await readFile(file))
  }
  return hash.digest('hex')
}
const report={source:relative(root,source),sha256:await fingerprint(),settings,compare:values.compare,runs:[],errors:[]}
const server=await createServer({
  root,configFile:false,cacheDir:join(parent,'cache'),publicDir:false,logLevel:'error',
  server:{host:'127.0.0.1',port:17677,watch:null},optimizeDeps:{noDiscovery:true,include:[]},
  plugins:[{name:'gables-probe',configureServer(vite) {
    vite.middlewares.use('/gables.html',(_,res)=>{
      res.setHeader('Content-Type','text/html')
      res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style><body>')
    })
  }}],
})

async function setup({source,id,light,settings}) {
  const {Stage,Race,Photo,readProfile,cars,makeTune,tracks,road624,terrainFor,updateWorld,updateRoad,setStartLights,parcels}
    =Object.assign({},...await Promise.all(['stage','race','photo','profile','cars','tracks','road-624',
      'terrain-height','world','road','farm-parcels'].map(file=>import(source+'/'+file+'.ts'))))
  const {width,height,hz}=settings
  const dt=1/hz
  const track=[...tracks,road624].find(t=>t.id===id)
  const driver=cars.find(c=>c.id===settings.car)
  const tune=makeTune(driver)
  const profile=Object.assign(readProfile(null),{light,car:driver.id,track:id,camera:0,motion:true})
  const race=new Race(track,driver,tune,false,settings.difficulty,0,settings.assisted)
  const stage=new Stage(document.body,profile)
  stage.start(race,tune)
  const {canvas,view}=stage
  const {info,shadowMap,domElement}=canvas
  const gl=canvas.getContext()
  const land=terrainFor(track)
  if(domElement.width!==width || domElement.height!==height) throw Error('Unexpected backing size')
  const field=stage.scene.getObjectByName('Ingjaldssandur · farmsteads')
  const farms=new Set()
  field.traverse(o=>farms.add(o))

  // Project a point 3 m above each parcel's graded ground, including the
  // footprint offsets used in makeScenery. The scale is a vertical metre.
  const pins={}
  for(const [key,lat,lon,bearing,,,,dx=0,dz=0] of parcels) {
    if(!['west','south','saebol','church'].includes(key)) continue
    const yaw=(180-bearing)*Math.PI/180
    const x=(lon-track.lon)*45400+Math.cos(yaw)*dx+Math.sin(yaw)*dz
    const z=(track.lat-lat)*111500-Math.sin(yaw)*dx+Math.cos(yaw)*dz
    pins[key]=[x,land.height(x,z)+3,z]
  }
  function project([x,y,z]) {
    const point=view.position.clone().set(x,y,z)
    const range=point.distanceTo(view.position)
    const q=point.clone().project(view)
    point.y++
    const top=point.project(view)
    return {range,x:(1+q.x)*width/2,y:(1-q.y)*height/2,pxPerMetre:(top.y-q.y)*height/2,
      inFrame:Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<=1}
  }

  // Skip intermediate renders but advance the assisted race, chase,
  // environment and tyre effects at their regular simulation cadence.
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  function drive(metres) {
    while(race.player.distance<metres) {
      race.step(dt,input)
      if(race.time>300 || race.player.finished) throw Error('Cannot reach station '+metres)
      updateWorld(stage.world,dt)
      setStartLights(stage.road,race.countdown)
      updateRoad(stage.road,dt)
      stage.sky.update(dt,view)
      const d=race.player.distance
      if(d<metres-240) continue
      stage.chase.update(race,track.at(d),track.at(d+14),dt,true,false,false,false)
      race.racers.forEach((r,i)=>stage.vehicles[i].update(dt,r.speed,r.steer,r.brake,r.boost))
      stage.spray.update(dt,race)
    }
  }
  const panel=document.createElement('section')
  panel.innerHTML='<span data-view></span><span data-shot></span>'
  const pair=()=>({calls:0,triangles:0})
  const buckets=()=>({camera:pair(),shadow:pair(),total:pair()})
  info.autoReset=false
  let frame,pass='camera'
  const shadows=shadowMap.render.bind(shadowMap)
  const direct=canvas.renderBufferDirect.bind(canvas)
  shadowMap.render=(...args)=>{
    pass='shadow'
    try { shadows(...args) } finally { pass='camera' }
  }
  canvas.renderBufferDirect=(...args)=>{
    const {calls,triangles}=info.render
    direct(...args)
    if(!frame || info.render.calls===calls) return
    function add(bucket) {
      for(const key of [pass,'total']) {
        bucket[key].calls+=info.render.calls-calls
        bucket[key].triangles+=info.render.triangles-triangles
      }
    }
    add(frame)
    if(farms.has(args[4])) add(frame.farms)
  }
  window.capture=shot=>{
    if(shot.metres!==undefined) drive(shot.metres)
    frame={id:shot.id,...buckets(),farms:buckets()}
    info.reset()
    if(shot.photo) {
      const photo=new Photo(stage,race,panel)
      photo.select(shot.photo)
      frame.title=panel.firstChild.textContent
      if(frame.title!==shot.title) throw Error('Unexpected Photo stop '+frame.title)
      photo.draw(0)
      photo.dispose()
    } else stage.drawRace(race,0)
    const {calls,triangles}=info.render
    if(!calls || !triangles || calls!==frame.total.calls || triangles!==frame.total.triangles ||
      !!frame.shadow.calls!==shadowMap.enabled || gl.getError() || gl.isContextLost()) throw Error('Invalid frame '+shot.id)
    frame.pose={eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov}
    frame.markers=Object.fromEntries(Object.entries(pins).map(([name,pin])=>[name,project(pin)]))
    frame.state={time:race.time,phase:land.time.value,countdown:race.countdown,
      grid:race.racers.map(r=>[r.distance,r.lateral,r.speed,r.yaw])}
    if(shot.metres && (!frame.state.phase || race.player.distance-shot.metres>2)) throw Error('Station drift')
    if(track===road624) {
      const levels=frame.sectors={near:0,distant:0,culled:0}
      for(const sector of field.children) if(sector.isLOD) {
        const level=sector.getCurrentLevel()
        levels[level===0?'near':level===sector.levels.length-1?'culled':'distant']++
      }
    }
    return {sample:frame,image:domElement.toDataURL('image/jpeg',.96)}
  }
  return {seed:track.seed,length:track.length,racers:race.racers.map(r=>r.car.id),pins}
}

function compare(run,s) {
  const old=baseline.runs.find(r=>r.track===run.track && r.light===run.light)
  const before=old?.samples.find(b=>b.id===s.id)
  const inputs=(r,z)=>JSON.stringify([r.seed,r.length,r.racers,z.title,z.state])
  if(!before || inputs(old,before)!==inputs(run,s)) throw Error('Unmatched inputs at '+run.track+' '+s.id)
  s.matchedPose=JSON.stringify(s.pose)===JSON.stringify(before.pose)
  if(!s.matchedPose) console.warn('Camera changed at',run.track,run.light,s.id)
  function difference(a,b) {
    return Object.fromEntries(['camera','shadow','total'].map(key=>[key,{
      calls:b[key].calls-a[key].calls,triangles:b[key].triangles-a[key].triangles,
    }]))
  }
  s.delta={...difference(before,s),farms:difference(before.farms,s.farms)}
}

await mkdir(folder,{recursive:true})
let browser
try {
  await server.listen()
  browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
  for(const light of skies) for(const track of tracks) {
    const page=await browser.newPage({viewport:{width:settings.width,height:settings.height}})
    page.on('pageerror',err=>report.errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'gables.html')
    const result=await page.evaluate(setup,{source:modulePath,id:track,light,settings})
    const run={track,light,...result,samples:[]}
    report.runs.push(run)
    for(const shot of plans[track]) {
      const {sample,image}=await page.evaluate(shot=>window.capture(shot),shot)
      const base=join(folder,track+'-'+shot.id+'-'+light)
      await writeFile(base+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      if(baseline) compare(run,sample)
      run.samples.push(sample)
      console.log(track,light,shot.id,sample.total.calls,sample.total.triangles,
        ...(baseline?['delta',sample.delta.total.calls,sample.delta.total.triangles]:[]))
      if(report.errors.length) throw Error(report.errors.join('\n'))
    }
    await page.close()
  }
  if(await fingerprint()!==report.sha256) throw Error('Source changed during capture')
} catch(error) {
  if(!report.errors.length) report.errors.push(error.message)
  throw error
} finally {
  await browser?.close()
  await server.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
