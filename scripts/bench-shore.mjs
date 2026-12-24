// node scripts/bench-shore.mjs baseline --source=.studio/breakers/base/src --masks
// node scripts/bench-shore.mjs revised --compare=baseline [--sky=day] [--masks]
// Real Stage pictures, plus depth-tested coverage of the sea and nearshore
// strip. Submissions include the shutter. No timing or GPU speed claims.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},compare:{type:'string'},sky:{type:'string'},masks:{type:'boolean'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'ref'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
const skies=['day','sunset','aurora','rain'].filter(light=>!values.sky||values.sky===light)
if(!skies.length) throw Error('Unknown sky')
const root=resolve(import.meta.dirname,'..')
const parent=join(root,'.studio','breakers-probe')
const folder=join(parent,label)
const source=resolve(root,values.source)
// Use the same module URLs as Vite's relative imports. Loading a second
// copy through /@fs/ would disconnect the world's WeakMap of active clocks.
const modulePath='/'+normalizePath(relative(root,source))
const settings={track:'saebol',driver:'cx30',width:1280,height:720,hz:60,nearMetres:66}
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
  throw Error('The reference failed or used different inputs')
const server=await createServer({
  root,configFile:false,cacheDir:join(parent,'cache'),publicDir:false,logLevel:'error',
  server:{host:'127.0.0.1',port:17676,watch:null},optimizeDeps:{noDiscovery:true,include:[]},
  plugins:[{name:'shore-probe',configureServer(vite) {
    vite.middlewares.use('/shore.html',(_,res)=>{
      res.setHeader('Content-Type','text/html')
      res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style><body>')
    })
  }}],
})

async function setup({source,light,settings,masks}) {
  const {Stage,Race,Chase,Photo,readProfile,cars,makeTune,tracks,terrainFor,updateWorld,updateRoad,
    tourStops,cameraPath,seconds}=Object.assign({},...await Promise.all([
      'stage','race','chase','photo','profile','cars','tracks','terrain-height','world','road','tour',
    ].map(file=>import(source+'/'+file+'.ts'))))
  const {width,height,hz,nearMetres}=settings
  const dt=1/hz
  const track=tracks.find(t=>t.id===settings.track)
  const driver=cars.find(c=>c.id===settings.driver)
  const tune=makeTune(driver)
  const profile=Object.assign(readProfile(null),{light,car:driver.id,track:track.id,motion:true})
  const race=new Race(track,driver,tune,false,'club',0,true)
  const stage=new Stage(document.body,profile)
  stage.start(race,tune)
  const land=terrainFor(track)
  const {canvas,view}=stage
  const {info,shadowMap,domElement}=canvas
  if(domElement.width!==width || domElement.height!==height) throw Error('Unexpected backing size')
  const gl=canvas.getContext()
  function read() {
    const data=new Uint8Array(width*height*4)
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
    return data
  }

  // Use the shipped vertex shader, discard rules and depth test. Compare
  // two otherwise identical frames. Rivers retain their normal colour in
  // both. Red marks the sea, green the 66-m strip subject to breakers.
  let water,mask
  function prepareMask() {
    mask?.dispose()
    water=stage.world.getObjectByName('Áin, tributaries and Önundarfjörður')
    const original=water.material
    if(original.uniforms.time!==land.time) throw Error('World and water clocks differ')
    mask=original.clone()
    mask.uniforms={...original.uniforms,probe:{value:0}}
    mask.fragmentShader='uniform float probe;\n'+original.fragmentShader.replace(/}\s*$/,
      'if(coord.x>2.) gl_FragColor=vec4(probe,coord.y<'+nearMetres+'.?probe:0.,0.,1.);}')
    if(!mask.fragmentShader.includes('vec4(probe,')) throw Error('Unexpected water shader')
  }
  prepareMask()
  function coverage() {
    const original=water.material
    water.material=mask
    try {
      const [on,off]=[1,0].map(value=>{
        mask.uniforms.probe.value=value
        canvas.render(stage.scene,view)
        return read()
      })
      const pixels=new Uint8Array(width*height)
      for(let i=0;i<pixels.length;i++) {
        if(on[4*i]-off[4*i]>64) pixels[i]=on[4*i+1]-off[4*i+1]>64?2:1
      }
      return pixels
    } finally { water.material=original }
  }
  function maskImage(pixels) {
    const panel=document.createElement('canvas')
    panel.width=width
    panel.height=height
    const ctx=panel.getContext('2d'),rgba=ctx.createImageData(width,height)
    for(let i=0;i<pixels.length;i++) {
      const j=4*((height-1-Math.floor(i/width))*width+i%width)
      rgba.data[j]=pixels[i]===2?255:0
      rgba.data[j+1]=pixels[i]===2?255:0
      rgba.data[j+2]=pixels[i]?255:0
      rgba.data[j+3]=255
    }
    ctx.putImageData(rgba,0,0)
    return panel.toDataURL()
  }
  function measure(frame,pixels,zone) {
    let count=0,sum=0,sum2=0
    for(let i=0;i<pixels.length;i++) if(pixels[i]>=zone) {
      const y=.2126*frame[i*4]+.7152*frame[i*4+1]+.0722*frame[i*4+2]
      count++
      sum+=y
      sum2+=y*y
    }
    const mean=sum/(count||1)
    return {count,mean,stdDev:Math.sqrt(Math.max(0,sum2/(count||1)-mean*mean))}
  }
  let anchor
  function motion(frame,pixels) {
    let allChanged=0,overlap=0,changed=0,sum=0,peak=0
    for(let i=0;i<pixels.length;i++) {
      const k=4*i
      const delta=Math.max(Math.abs(frame[k]-anchor.frame[k]),Math.abs(frame[k+1]-anchor.frame[k+1]),
        Math.abs(frame[k+2]-anchor.frame[k+2]))
      if(delta) allChanged++
      if(pixels[i]!==2 || anchor.pixels[i]!==2) continue
      overlap++
      if(delta>8) changed++
      peak=Math.max(peak,delta)
      sum+=delta
    }
    return {allChanged,overlap,changed,mean:sum/(overlap||1),peak}
  }

  // Run the actual assisted race and all three camera springs at 60 Hz.
  // Skip rendering intervening ticks. Keep a three-second-plus history
  // of suspension and spray on approach to the first station.
  const cameras=[new Chase(),new Chase(),new Chase()]
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  function tick() {
    updateWorld(stage.world,dt)
    updateRoad(stage.road,dt)
    stage.sky.update(dt,view)
  }
  function drive(distance,camera) {
    while(race.player.distance<distance) {
      race.step(dt,input)
      if(race.time>100) throw Error('Could not reach station')
      tick()
      const d=race.player.distance
      if(d<1700) continue
      const frame=track.at(d),look=track.at(d+14)
      cameras.forEach((c,i)=>c.update(race,frame,look,dt,true,false,i===1,i===2))
      race.racers.forEach((r,i)=>stage.vehicles[i].update(dt,r.speed,r.steer,r.brake,r.boost))
      stage.spray.update(dt,race)
    }
    profile.camera=camera
    stage.chase=cameras[camera]
  }
  const panel=document.createElement('section')
  panel.innerHTML='<span data-view></span><span data-shot></span>'
  const stop=tourStops.find(s=>s.track===track)
  let path,elapsed=0
  function prepare(shot) {
    if(shot.distance) {
      drive(shot.distance,shot.camera)
      return ()=>stage.drawRace(race,0)
    }
    if(shot.id==='cape') {
      // Keep the extra preset comparable with earlier builds where
      // it was not yet on the Photo mode carousel.
      const photo=new Photo(stage,race,panel)
      const eye=view.position.clone().set(0,land.height(0,-208)+2.12,-208)
      const focus=eye.clone().set(91,0,-386)
      if (!photo.shots.some(s=>s.name==='Sauðanes')) {
        photo.shots.splice(6,0,{name:'Sauðanes',eye,aim:focus,lens:12/Math.tan(31*Math.PI/360),stop:16,shutter:0})
      }
      photo.select(7)
      if(panel.firstChild.textContent!=='Sauðanes') throw Error('Unexpected beach camera order')
      return ()=>{photo.draw(0);photo.dispose()}
    }
    if(shot.photo) {
      // Isolate the water clock for the fixed-lens motion control.
      for(let i=0;i<(shot.advance||0);i++) updateWorld(stage.world,dt)
      const photo=new Photo(stage,race,panel)
      photo.select(shot.photo)
      if(panel.firstChild.textContent!==shot.title) throw Error('Unexpected Photo stop '+panel.firstChild.textContent)
      return ()=>{photo.draw(0);photo.dispose()}
    }
    if(!path) {
      stage.visit(track,light)
      prepareMask()
      path=cameraPath(stop)
    }
    const target=Math.round(shot.tour*hz)
    while(elapsed<target) { tick();elapsed++ }
    const t=elapsed/(seconds*hz)
    const eye=path.from.clone().lerp(path.to,t*t*(3-2*t))
    return ()=>stage.drawTour(eye,path.focus,path.fov,0)
  }

  info.autoReset=false
  const shadows=shadowMap.render.bind(shadowMap)
  let shadow={calls:0,triangles:0}
  shadowMap.render=(...args)=>{
    const {calls,triangles}=info.render
    shadows(...args)
    shadow.calls+=info.render.calls-calls
    shadow.triangles+=info.render.triangles-triangles
  }
  window.capture=shot=>{
    const draw=prepare(shot)
    info.reset()
    shadow={calls:0,triangles:0}
    draw()
    const frame=read()
    const {calls,triangles}=info.render
    if(!calls || !triangles || !!shadow.calls!==shadowMap.enabled) throw Error('Invalid draw '+shot.id)
    const sample={id:shot.id,phase:land.time.value,
      pose:{eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov},
      grid:shot.tour?null:race.racers.map(r=>[r.distance,r.lateral,r.speed,r.yaw]),
      camera:{calls:calls-shadow.calls,triangles:triangles-shadow.triangles},shadow:{...shadow},total:{calls,triangles}}
    const image=domElement.toDataURL('image/jpeg',.96)
    const pixels=coverage()
    sample.sea=measure(frame,pixels,1)
    sample.surf=measure(frame,pixels,2)
    if(!(sample.phase>0)) throw Error('World clock stalled')
    if(!sample.sea.count || !sample.surf.count) throw Error('Sea or surf absent at '+shot.id)
    if(shot.anchor) anchor={frame,pixels,pose:sample.pose}
    if(shot.repeat) {
      if(JSON.stringify(sample.pose)!==JSON.stringify(anchor.pose)) throw Error('Lens moved at '+shot.id)
      sample.motion=motion(frame,pixels)
    }
    if(gl.getError() || gl.isContextLost()) throw Error('GL failed at '+shot.id)
    return {sample,image,mask:masks?maskImage(pixels):null}
  }
  return {seed:track.seed,racers:race.racers.map(r=>r.car.id)}
}

const lenses=['chase','wide','bumper']
const shots=[
  ...lenses.map((name,camera)=>({id:name+'-1850',camera,distance:1850})),
  {id:'wide-2025',camera:1,distance:2025},{id:'chase-2050',camera:0,distance:2050},
  {id:'bumper-2075',camera:2,distance:2075},
  {id:'bay',photo:3,title:'Sæbólsvík'},{id:'mouth',photo:6,title:'Áin meets the sea'}, {id:'cape'},
  ...['waterline','paused','one-tick','half-second'].map((id,i)=>({
    id,photo:5,title:'At the waterline',anchor:i===0,repeat:i>0,advance:[0,0,1,29][i],
  })),
]
const tour=[{id:'tour-open',tour:.5},{id:'tour-mid',tour:4.5,anchor:true},
  {id:'tour-paused',tour:4.5,repeat:true},{id:'tour-end',tour:8.5}]
function compare(run,sample) {
  const old=baseline.runs.find(r=>r.light===run.light)
  const before=old?.samples.find(z=>z.id===sample.id)
  const state=(r,s)=>JSON.stringify([r.seed,r.racers,s.phase,s.grid])
  if(!before || state(old,before)!==state(run,sample)) throw Error('Unmatched inputs at '+sample.id)
  sample.matchedPose=JSON.stringify(sample.pose)===JSON.stringify(before.pose)
  const delta=sample.delta={}
  for(const key of ['camera','shadow','total']) delta[key]={
    calls:sample[key].calls-before[key].calls,triangles:sample[key].triangles-before[key].triangles,
  }
  if(!sample.matchedPose) return console.warn('Camera changed at',run.light,sample.id)
  for(const key of ['sea','surf']) delta[key]={
    count:sample[key].count-before[key].count,mean:sample[key].mean-before[key].mean,
    stdDev:sample[key].stdDev-before[key].stdDev,
  }
}
const report={source:relative(root,source),compare:values.compare,settings,runs:[],errors:[]}
await mkdir(folder,{recursive:true})
let browser
try {
  await server.listen()
  browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
  for(const light of skies) {
    const page=await browser.newPage({viewport:{width:settings.width,height:settings.height}})
    page.on('pageerror',err=>report.errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'shore.html')
    const result=await page.evaluate(setup,{source:modulePath,light,settings,masks:values.masks})
    const run={light,...result,samples:[]}
    report.runs.push(run)
    for(const shot of light==='day'?[...shots,...tour]:shots) {
      const {sample,image,mask}=await page.evaluate(shot=>window.capture(shot),shot)
      const base=join(folder,light+'-'+shot.id)
      await writeFile(base+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      if(mask) await writeFile(base+'-mask.png',Buffer.from(mask.split(',')[1],'base64'))
      if(baseline) compare(run,sample)
      run.samples.push(sample)
      console.log(light,shot.id,sample.total.calls,sample.total.triangles,sample.sea.count,sample.surf.count,
        ...(sample.motion?['changed',sample.motion.changed,'all',sample.motion.allChanged]:[]),
        ...(baseline?['delta',sample.delta.total.calls,sample.delta.total.triangles]:[]))
      if(report.errors.length) throw Error(report.errors.join('\n'))
    }
    await page.close()
  }
} catch(error) {
  if(!report.errors.length) report.errors.push(error.message)
  throw error
} finally {
  await browser?.close()
  await server.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
