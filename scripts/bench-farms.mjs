// node scripts/bench-farms.mjs baseline --source=.studio/pastures/base/src --pictures
// node scripts/bench-farms.mjs revised --pictures [--track=brekka] [--sky=day] [--phase=1.5]
// node scripts/bench-farms.mjs revised --homes --pictures [--track=astun]
// node scripts/bench-farms.mjs revised --landscape --pictures [--track=hals]
// Fixed poses and actual Three submissions for art comparisons. No frame-time claims.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const { positionals, values } = parseArgs({ allowPositionals:true, options:{
  source:{type:'string',default:'src'}, pictures:{type:'boolean'}, track:{type:'string'}, sky:{type:'string'},
  phase:{type:'string',default:'1.5'}, quality:{type:'string',default:'auto'}, homes:{type:'boolean'}, landscape:{type:'boolean'},
}})
const [label='latest'] = positionals
const phase = Number(values.phase)
if(values.homes && values.landscape) throw Error('Select one shot list')
if(positionals.length>1 || !/^[a-z0-9-]{1,40}$/i.test(label)) throw Error('Use one short label, e.g. baseline')
if(!Number.isFinite(phase) || phase<0) throw Error('Use a nonnegative phase in seconds')
if(!['auto','low','medium','high','performance'].includes(values.quality)) throw Error('Use --quality=low, medium, high, auto or performance')

// Photo numbers skip the vehicle portrait. Fixed detail lenses use world XYZ
// from actual seeded props. Never recenter them on the revised mesh bounds.
const approaches = [0,35,70,110].map(metres=>({id:'chase-'+metres,metres}))
const shots = values.landscape ? {
  astun:[{id:'grid',metres:0},{id:'bend',metres:70},{id:'gable',photo:4,name:'The south gable'},{id:'meadow',photo:2}],
  airport:[{id:'grid',metres:0},{id:'edge',metres:470},{id:'apron',photo:1}],
  hals:[{id:'grid',metres:0},{id:'peak',photo:2,name:'Þverá'},{id:'horn',photo:3,name:'Þorsteinshorn'},{id:'climb',metres:480}],
  brekka:[{id:'home',photo:1},{id:'grid',metres:0},{id:'bend',metres:190}],
  hraun:[{id:'banks',photo:2},{id:'grid',metres:0}],
  villingadalur:[{id:'grid',metres:0},{id:'bend',metres:340}],
  vonarland:[{id:'astun',photo:3},{id:'grid',metres:0}],
  saebol:[{id:'house',photo:1},{id:'grid',metres:0}],
  'road-624':[{id:'summit',metres:175},{id:'valley',metres:4310},{id:'bridge',metres:6070},{id:'runway',metres:8290}],
} : values.homes ? {
  astun:[{id:'house',photo:1,name:'Ástún'}, {id:'hayfields',photo:2,name:'The hayfields'}, ...approaches],
  hraun:[{id:'house',photo:1,name:'Hraun'}, {id:'banks',photo:2,name:'Both banks'}, ...approaches],
  brekka:[{id:'house',photo:1,name:'Brekka'}, {id:'yard',photo:2,name:'The farmyard'}],
  vonarland:[{id:'hall',photo:1,name:'Samkomuhúsið'}, {id:'road',photo:3,name:'Road to Ástún'}],
  saebol:[{id:'house',photo:1,name:'Sæból'}, {id:'church',photo:2,name:'Sæbólskirkja'}],
} : {
  alfadalur:[
    {id:'cellar',photo:1},
    {id:'black-sheep',eye:[360.42,38.3,572.7],target:[357.53,37.61,571.16],fov:35},
    {id:'cellar-far',metres:1}, {id:'cellar-near',metres:19},
  ],
  brekka:[
    {id:'house',photo:1},
    {id:'sheep',eye:[-173.4,31.64,1.1],target:[-176.25,30.98,-.35],fov:35},
    {id:'bale',eye:[35.4,41.45,6.25],target:[37.25,40.7,1.8],fov:35},
    {id:'fence',eye:[97.1,40.04,12.9],target:[92.6,38.9,6.83],fov:35},
    {id:'house-far',metres:26}, {id:'house-near',metres:71},
  ],
  vonarland:[
    {id:'hall',photo:1}, {id:'flag',eye:[15.4,46.15,17.4],target:[9.34,45.86,15.06],fov:29},
  ],
  'road-624':[
    {id:'summit',metres:175}, {id:'valley',metres:4300}, {id:'meadow',metres:5500},
    {id:'bridge',metres:6070}, {id:'flock',metres:6390}, {id:'hall-road',metres:7250},
    {id:'runway',metres:8290},
  ],
}
const tracks = values.track ? [values.track] : Object.keys(shots)
const skies = ['day','sunset','aurora','rain'].filter(s=>!values.sky || values.sky===s)
if(!skies.length || tracks.some(id=>!Object.hasOwn(shots,id))) throw Error('Unknown sky or track')

const root = resolve(import.meta.dirname,'..')
const source = resolve(root,values.source)
const entry = normalizePath(join(source,'bench-farms-entry.ts'))
const { output } = await build({
  root,configFile:false,logLevel:'error',
  plugins:[{
    name:'bench-farms',
    resolveId:id=>id===entry ? entry : null,
    load:id=>id===entry ? `
      import { Vector3 } from 'three'
      import { Stage } from './stage'
      import { Photo } from './photo'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      import { tracks } from './tracks'
      import { road624 } from './road-624'
      import { terrainFor } from './terrain-height'
      import { updateRoad } from './road'
      window.bench={Vector3,Stage,Photo,Race,readProfile,cars,makeTune,tracks:[...tracks,road624],terrainFor,updateRoad}
    ` : null,
  }],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content = output.find(item=>item.isEntry).code

function render({id,light,shots,quality,phase,pictures,chase}) {
  const {Vector3,Stage,Photo,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad} = window.bench
  const track = tracks.find(t=>t.id===id)
  const driver = cars.find(c=>c.id==='cx30')
  const tune = makeTune(driver)
  const race = new Race(track,driver,tune,false,'rookie')
  const stage = new Stage(document.body,Object.assign(readProfile(null),{light,quality}))
  stage.start(race,tune)
  if(race.racers.length!==(id==='road-624'?1:4)) throw Error('Unexpected grid size')
  const field = stage.scene.getObjectByName('Ingjaldssandur · farmsteads')
  const farms = new Set()
  field.traverse(o=>farms.add(o))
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
    if(farms.has(object)) {
      add(frame.farms[pass])
      add((frame.meshes[object.name || '(unnamed)'] ??= passes())[pass])
    }
  }

  function chasePose(metres) {
    stage.restart(race)
    // A sunset retry rewinds the shared water clock and sun direction.
    if (light==='sunset') {
      land.time.value=phase
      stage.sky.update(phase,stage.view)
    }
    // Pre-roll the real suspension camera and tyre particles for one second.
    // Render at dt=0 to keep the same world, flag and rain phase for every shot.
    for(let step=-59;step<=0;step++) {
      race.time=phase+step/60
      race.racers.forEach((r,i)=>{
        r.speed=chase.speed
        r.distance=metres+step*r.speed/60+chase.lead[i]
        r.lateral=chase.lateral[i]
        r.brake=i===2
      })
      const d=race.player.distance
      stage.spray.update(1/60,race)
      stage.chase.update(race,track.at(d),track.at(d+14),1/60,true,false,false,false)
    }
  }
  const samples=[]
  for(const shot of shots) {
    const driving=shot.metres!==undefined
    if(driving) chasePose(shot.metres)
    info.reset()
    frame={id:shot.id,metres:shot.metres,...passes(),farms:passes(),meshes:{}}
    if(driving) stage.drawRace(race,0)
    else if(shot.photo) {
      const ui=document.createElement('section')
      ui.innerHTML='<span data-view></span><span data-shot></span>'
      const photo=new Photo(stage,race,ui)
      photo.select(shot.photo)
      photo.draw(0)
      frame.photo=ui.firstChild.textContent
      photo.dispose()
      if(shot.name && frame.photo!==shot.name) throw Error('Expected '+shot.name+', got '+frame.photo)
    } else stage.drawPhoto(new Vector3(...shot.eye),new Vector3(...shot.target),shot.fov)

    const {camera,shadow}=frame
    const {calls,triangles}=info.render
    frame.total={calls,triangles}
    frame.pose={eye:stage.view.position.toArray(),rotation:stage.view.quaternion.toArray(),fov:stage.view.fov}
    if(id==='road-624') {
      const levels=frame.sectors={near:0,distant:0,culled:0}
      for(const sector of field.children) if(sector.isLOD) {
        const level=sector.getCurrentLevel()
        levels[level===0?'near':level===sector.levels.length-1?'culled':'distant']++
      }
    }
    const error=gl.getError()
    if(error || gl.isContextLost() || land.time.value!==phase ||
      !camera.calls || !camera.triangles || !!shadow.calls!==shadowMap.enabled ||
      camera.calls+shadow.calls!==calls || camera.triangles+shadow.triangles!==triangles)
      throw Error('Inconsistent frame '+shot.id+', GL error '+error)
    for(const pass of ['camera','shadow']) for(const metric of ['calls','triangles']) {
      const sum=Object.values(frame.meshes).reduce((n,m)=>n+m[pass][metric],0)
      if(sum!==frame.farms[pass][metric] || sum>frame[pass][metric])
        throw Error('Inconsistent farm '+pass+' '+metric+' at '+shot.id)
    }
    if(pictures) frame.jpeg=domElement.toDataURL('image/jpeg',.96).split(',')[1]
    samples.push(frame)
    frame=undefined
  }
  stage.stop()
  return {seed:track.seed,racers:race.racers.map(r=>r.car.id),samples}
}

const folder=join(root,'.studio',values.landscape?'landscape-bench':values.homes?'homestead-bench':'pasture-bench',label)
await mkdir(folder,{recursive:true})
const chase={speed:43,lead:[0,10,17,30],lateral:[.35,-2.65,2.55,-1.1]}
const viewport={width:1280,height:720}
const {pictures,quality}=values
const report={source:relative(root,source),phase,quality,chase,viewport,runs:[],errors:[]}
const browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  for(const id of tracks) for(const light of skies) {
    const page=await browser.newPage({viewport})
    const fail=message=>report.errors.push({id,light,message})
    page.on('pageerror',e=>fail(e.message))
    page.on('console',m=>{if(m.type()==='error') fail(m.text())})
    await page.addScriptTag({content})
    const run=await page.evaluate(render,{id,light,shots:shots[id],quality,phase,pictures,chase})
    await page.close()
    for(const sample of run.samples) if(pictures) {
      await writeFile(join(folder,id+'-'+sample.id+'-'+light+'.jpg'),Buffer.from(sample.jpeg,'base64'))
      delete sample.jpeg
    }
    report.runs.push({track:id,light,...run})
    const peaks=run.samples.map(s=>s.total.triangles)
    console.log(id,light,run.samples.length,'shots, peak',Math.max(...peaks),'triangles')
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
