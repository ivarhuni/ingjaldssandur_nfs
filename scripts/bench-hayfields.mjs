// node scripts/bench-hayfields.mjs original --source=.studio/hayfields/base/src
// node scripts/bench-hayfields.mjs ship --compare=original [--track=astun] [--sky=day]
// Add --quality=performance to both commands with distinct labels for shadowless comparisons.
// Real race and Photo frames plus low diagnostic lenses. Counts include the race shutter.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer, normalizePath } from 'vite'

const chase=metres=>({id:'chase-'+metres,metres})
const photo=(id,index,title)=>({id,photo:index,title})
// Low lenses follow the track in metres. The signed offset is measured from
// the centre line. Keep both verge and tarmac in frame, looking into the bend.
const low=(station,offset)=>({id:'verge',station,offset})
const plans={
  brekka:[chase(62),chase(205),photo('flock',6,'The flock'),
    ...['verge','paused','one-tick','half-second'].map((id,i)=>({
      ...low(133,11.4),id,ticks:[0,0,1,29][i],anchor:i===0,
    }))],
  saebol:[chase(72),chase(1275),photo('farms',4,'The three farms'),low(1460,11)],
  'saebol-1':[chase(95),photo('bay',3,'Bay circuit'),low(140,-10.7)],
  'saebol-3':[chase(430),chase(1930),photo('fields',2,'The south fields'),low(65,10.8)],
  airport:[chase(675),photo('approach',2,'Final approach'),low(355,-17)],
  hraun:[chase(30),photo('banks',2,'Both banks'),low(145,11)],
  astun:[chase(45),photo('hayfields',2,'The hayfields'),low(94,11.3)],
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)) await benchmark('hayfields',plans,17678)

async function setup({source,id,light,settings}) {
  const {Stage,Race,Photo,readProfile,cars,makeTune,tracks,terrainFor,updateWorld}
    =Object.assign({},...await Promise.all(['stage','race','photo','profile','cars','tracks','terrain-height','world']
      .map(file=>import(source+'/'+file+'.ts'))))
  const {width,height,hz,quality}=settings
  const dt=1/hz
  const track=id==='road-624'?(await import(source+'/road-624.ts')).road624:tracks.find(t=>t.id===id)
  const driver=cars.find(c=>c.id===settings.car)
  const tune=makeTune(driver)
  const profile=Object.assign(readProfile(null),{light,quality,car:driver.id,track:id,camera:0,motion:true})
  const race=new Race(track,driver,tune,false,settings.difficulty,0,settings.assisted)
  const stage=new Stage(document.body,profile)
  stage.start(race,tune)
  const land=terrainFor(track)
  const {canvas,view}=stage
  const {info,shadowMap,domElement}=canvas
  const gl=canvas.getContext()
  if(domElement.width!==width || domElement.height!==height) throw Error('Unexpected backing size')

  // Run the production chase springs, chassis and weather every tick. Skip
  // only the WebGL draw and framebuffer copy between requested stations.
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  function drive(metres) {
    const {render}=canvas
    const shutter=stage.shutter
    const draw=shutter?.draw
    canvas.render=()=>{}
    if(shutter) shutter.draw=()=>{}
    try {
      while(race.player.distance<metres) {
        race.step(dt,input)
        if(race.time>300 || race.player.finished) throw Error('Cannot reach station '+metres)
        if(race.player.distance<metres) stage.drawRace(race,dt)
      }
    } finally {
      canvas.render=render
      if(shutter) shutter.draw=draw
    }
    if(race.player.distance-metres>2) throw Error('Station drift')
  }
  const panel=document.createElement('section')
  panel.innerHTML='<span data-view></span><span data-shot></span>'
  function draw(shot) {
    if(shot.metres) return stage.drawRace(race,dt)
    if(shot.photo) {
      const photo=new Photo(stage,race,panel)
      photo.select(shot.photo)
      if(panel.firstChild.textContent!==shot.title) throw Error('Unexpected Photo stop '+panel.firstChild.textContent)
      photo.draw(0)
      photo.dispose()
      return
    }
    // Optional close-up cameras use local track coordinates, including
    // height from the road surface on spans above a river.
    if(shot.eye) {
      const point=([station,offset,height])=>{
        const {position,right}=track.at(station)
        position.y+=height
        return position.addScaledVector(right,offset)
      }
      return stage.drawPhoto(point(shot.eye),point(shot.target),shot.fov)
    }
    const {position,right,forward}=track.at(shot.station)
    const eye=position.clone().addScaledVector(right,shot.offset)
    eye.y=land.height(eye.x,eye.z)+1.07
    const target=eye.clone().addScaledVector(forward,18)
    target.y-=1.4
    stage.drawPhoto(eye,target,48)
  }

  // Raw, pre-JPEG maximum RGB channel difference to the first low shot.
  // Lower-half counts emphasise the verge, but include other scenery too.
  let anchor
  function motion(shot,sample) {
    const pixels=new Uint8Array(width*height*4)
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const pose=JSON.stringify(sample.pose)
    if(shot.anchor) {
      anchor={pixels,pose,phase:sample.state.phase}
      return
    }
    if(pose!==anchor.pose) throw Error('Lens moved during wind check')
    let changed=0,lowerChanged=0,lowerOver8=0,sum=0
    for(let i=0;i<pixels.length;i+=4) {
      const d=Math.max(Math.abs(pixels[i]-anchor.pixels[i]),Math.abs(pixels[i+1]-anchor.pixels[i+1]),
        Math.abs(pixels[i+2]-anchor.pixels[i+2]))
      if(d) changed++
      if(i>=pixels.length/2) continue // readPixels starts at the bottom.
      if(d) lowerChanged++
      if(d>8) lowerOver8++
      sum+=d
    }
    const seconds=sample.state.phase-anchor.phase
    sample.motion={seconds,changed,lowerChanged,lowerOver8,lowerMean:sum/(width*height/2)}
    if(shot.ticks===0 ? seconds || changed : !(seconds>0 && lowerChanged)) throw Error('Unexpected motion at '+shot.id)
  }

  info.autoReset=false
  const shadows=shadowMap.render.bind(shadowMap)
  let shadow
  shadowMap.render=(...args)=>{
    const {calls,triangles}=info.render
    shadows(...args)
    shadow.calls+=info.render.calls-calls
    shadow.triangles+=info.render.triangles-triangles
  }
  window.capture=shot=>{
    if(shot.metres) drive(shot.metres)
    // Isolate the world clock. The race, rain, road and sky remain paused.
    for(let i=0;i<shot.ticks;i++) updateWorld(stage.world,dt)
    info.reset()
    shadow={calls:0,triangles:0}
    draw(shot)
    const {calls,triangles}=info.render
    if(!calls || !triangles || !!shadow.calls!==(quality!=='performance') || !(land.time.value>0))
      throw Error('Invalid frame '+shot.id)
    const sample={...shot,pose:{eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov},
      state:{time:race.time,phase:land.time.value,countdown:race.countdown,
        grid:race.racers.map(r=>[r.distance,r.lateral,r.speed,r.yaw])},
      camera:{calls:calls-shadow.calls,triangles:triangles-shadow.triangles},shadow,total:{calls,triangles}}
    if(shot.ticks!==undefined) motion(shot,sample)
    const image=domElement.toDataURL('image/jpeg',.96)
    if(gl.getError() || gl.isContextLost()) throw Error('GL failed at '+shot.id)
    return {sample,image}
  }
  return {seed:track.seed,length:track.length,racers:race.racers.map(r=>r.car.id)}
}

export async function benchmark(suite,plans,port) {
  const {positionals,values}=parseArgs({allowPositionals:true,options:{
    source:{type:'string',default:'src'},compare:{type:'string'},sky:{type:'string'},track:{type:'string'},
    quality:{type:'string',default:'auto'},
  }})
  const [label='latest']=positionals
  if(positionals.length>1 || ![label,values.compare??'ref'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
      || label===values.compare) throw Error('Use distinct short labels')
  if(!['auto','performance','high'].includes(values.quality)) throw Error('Unknown quality')
  const tracks=Object.keys(plans).filter(id=>!values.track||values.track===id)
  const skies=['day','sunset','rain','aurora'].filter(sky=>!values.sky||values.sky===sky)
  if(!tracks.length || !skies.length) throw Error('Unknown track or sky')
  const root=resolve(import.meta.dirname,'..')
  const parent=join(root,'.studio',suite+'-probe')
  const folder=join(parent,label)
  const source=resolve(root,values.source)
  const modulePath='/'+normalizePath(relative(root,source))
  const settings={width:1280,height:720,hz:60,car:'cx30',difficulty:'club',assisted:true,quality:values.quality}
  const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
  if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
    throw Error('The reference failed or used different settings')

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
    server:{host:'127.0.0.1',port,watch:null},optimizeDeps:{noDiscovery:true,include:[]},
    plugins:[{name:suite+'-probe',configureServer(vite) {
      vite.middlewares.use('/'+suite+'.html',(_,res)=>{
        res.setHeader('Content-Type','text/html')
        res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style><body>')
      })
    }}],
  })

  function compare(run,sample) {
    const old=baseline.runs.find(r=>r.track===run.track && r.light===run.light)
    const before=old?.samples.find(s=>s.id===sample.id)
    const inputs=(r,s)=>JSON.stringify([r.seed,r.length,r.racers,s.title,s.state])
    const name=[run.track,run.light,sample.id].join(' ')
    if(!before || inputs(old,before)!==inputs(run,sample)) throw Error('Unmatched inputs at '+name)
    sample.matchedPose=JSON.stringify(sample.pose)===JSON.stringify(before.pose)
    if(!sample.matchedPose) throw Error('Camera changed at '+name)
    sample.delta={}
    for(const key of ['camera','shadow','total']) sample.delta[key]={
      calls:sample[key].calls-before[key].calls,triangles:sample[key].triangles-before[key].triangles,
    }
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
      await page.goto(server.resolvedUrls.local[0]+suite+'.html')
      const result=await page.evaluate(setup,{source:modulePath,id:track,light,settings})
      const run={track,light,...result,samples:[]}
      report.runs.push(run)
      for(const shot of plans[track]) {
        const {sample,image}=await page.evaluate(shot=>window.capture(shot),shot)
        await writeFile(join(folder,track+'-'+shot.id+'-'+light+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
        if(baseline) compare(run,sample)
        run.samples.push(sample)
        console.log(track,light,shot.id,sample.total.calls,sample.total.triangles,
          ...(sample.motion?['changed',sample.motion.changed,'lower',sample.motion.lowerOver8]:[]),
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
}
