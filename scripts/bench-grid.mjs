// node scripts/bench-grid.mjs baseline --source=.studio/gridline/base/src
// node scripts/bench-grid.mjs revised --compare=baseline [--track=brekka]
// node scripts/bench-grid.mjs gantry --clearance
// Headless Stage and HUD from the requested source tree. Serve modules in
// memory, with the Vite dependency cache in the private probe directory.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer, normalizePath } from 'vite'

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  source:{type:'string',default:'src'},clearance:{type:'boolean'},compare:{type:'string'},track:{type:'string'},
}})
const [label='latest']=positionals
if(positionals.length>1 || ![label,values.compare??'ref'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
if(values.clearance && (values.compare || values.track))
  throw Error('Clearance measures every course in one source tree')
const plans=[
  ['brekka','day','cx30'],['road-624','sunset','cx30'],
  ['vonarland','rain','volvo'],['airport','aurora','massey-rally'],
].map(([id,light,car])=>({id,light,car})).filter(p=>!values.track||values.track===p.id)
if(!plans.length) throw Error('No matching course')
const settings={width:1280,height:720,phase:1.5}
const root=resolve(import.meta.dirname,'..')
const source=resolve(root,values.source)
const parent=join(root,'.studio','gridline-probe')
const folder=join(parent,label)
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'submissions.json'),'utf8'))
if(baseline && (baseline.errors.length || JSON.stringify(settings)!==JSON.stringify(baseline.settings)))
  throw Error('Baseline failed or its inputs differ')
const entry=normalizePath(join(source,'bench-grid-entry.ts'))
const server=await createServer({
  root,configFile:false,cacheDir:join(parent,'cache'),publicDir:false,logLevel:'error',
  server:{host:'127.0.0.1',port:17675,watch:null},optimizeDeps:{noDiscovery:true,include:[]},
  plugins:[{name:'grid-probe',
    configureServer(vite) {
      vite.middlewares.use('/gridline.html',(_,res)=>{
        res.setHeader('Content-Type','text/html')
        res.end(`<!doctype html><link rel="icon" href="data:,">
      <style>body{margin:0}*{transition:none!important;animation:none!important}</style>
      <body data-screen="race"><div id="scene"></div><div id="telemetry"></div>
      <script type="module" src="/bench-grid-entry.ts"></script>`)
      })
    },
    resolveId:id=>id==='/bench-grid-entry.ts'?entry:null,load:id=>id===entry?`
    import { Vector3, Matrix4 } from 'three'
    import { Stage } from './stage'
    import { Race } from './race'
    import { readProfile } from './profile'
    import { cars, makeTune } from './cars'
    import { racingTracks as tracks } from './tracks'
    import { road624 } from './road-624'
    import { terrainFor } from './terrain-height'
    import { updateRoad, setStartLights } from './road'
    import { gateHalfSpan } from './road-surface'
    import '@fontsource/barlow/latin-500.css'
    import '@fontsource/barlow/latin-600.css'
    import '@fontsource/barlow/latin-700.css'
    import '@fontsource/barlow-condensed/latin-600.css'
    import '@fontsource/barlow-condensed/latin-700.css'
    import '@fontsource/barlow-condensed/latin-800.css'
    import '@fontsource/barlow-condensed/latin-900.css'
    import '@fontsource/barlow-condensed/latin-800-italic.css'
    import './style.css'
    import { Hud } from './hud'
    window.bench={Vector3,Matrix4,Stage,Race,readProfile,cars,makeTune,tracks:[...tracks,road624],
      terrainFor,updateRoad,setStartLights,gateHalfSpan,Hud}
  `:null}],
})
function setup({plan,settings}) {
  const {Vector3,Matrix4,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,
    updateRoad,setStartLights,gateHalfSpan,Hud}=window.bench
  const {id,light,car}=plan
  const {width,height,phase}=settings
  const track=tracks.find(t=>t.id===id)
  const driver=cars.find(c=>c.id===car)
  const tune=makeTune(driver)
  const race=new Race(track,driver,tune,false,'rookie')
  const profile=Object.assign(readProfile(null),{light,car,track:id})
  const stage=new Stage(document.querySelector('#scene'),profile)
  stage.start(race,tune)
  const {canvas,view,road}=stage
  const {info,shadowMap,domElement}=canvas
  const gl=canvas.getContext()
  if(domElement.width!==width||domElement.height!==height) throw Error('Unexpected backing size')
  const panel=document.querySelector('#telemetry')
  const hud=new Hud(panel,race,profile,view)
  const descent=id==='road-624', station=descent?2.5:0, span=gateHalfSpan(track)
  const {position,right,forward}=track.at(station)
  const point=(x,y,z)=>new Vector3(position.x+right.x*x-right.z*z,position.y+y,position.z+right.z*x+right.x*z)
  // The custom mesh orders the five top lenses first, then each upright
  // from the bottom up, and optionally a pilot farther down the road.
  const bank=road.getObjectByName('Start signals')
  const lenses=bank??road.getObjectByName('lenses')
  const centres=[]
  setStartLights(road,1)
  const before=bank?null:lenses.instanceColor.array.slice()
  setStartLights(road,0)
  for(let i=0;i<lenses.count;i++) {
    if(!bank && [0,1,2].every(c=>before[3*i+c]===lenses.instanceColor.array[3*i+c])) continue
    const matrix=new Matrix4()
    lenses.getMatrixAt(i,matrix)
    matrix.premultiply(lenses.matrixWorld)
    const origin=new Vector3().setFromMatrixPosition(matrix)
    const p=origin.clone().sub(position)
    if(bank) {
      // grid-signals.ts maps local plane coordinates to lens radii at 2.58.
      const x=new Vector3().setFromMatrixColumn(matrix,0).divideScalar(2.58)
      const y=new Vector3().setFromMatrixColumn(matrix,1).divideScalar(2.58)
      centres.push({origin,x,y})
    } else if(Math.abs(p.dot(right))<3 && p.y>3.5 && Math.abs(p.dot(forward))<2.5) {
      origin.addScaledVector(new Vector3().setFromMatrixColumn(matrix,2),.5)
      centres.push({origin,x:new Vector3().setFromMatrixColumn(matrix,0).multiplyScalar(.5),
        y:new Vector3().setFromMatrixColumn(matrix,1).multiplyScalar(.5),order:p.dot(right)})
    }
  }
  if(!bank) centres.sort((a,b)=>a.order-b.order)
  if(!(bank?[11,14]:[5]).includes(centres.length)) throw Error('Unexpected signal layout: '+centres.length)
  const terrain=terrainFor(track)
  terrain.time.value=phase
  stage.sky.update(phase,view)
  updateRoad(road,phase)
  const shadows=shadowMap.render.bind(shadowMap)
  info.autoReset=false
  let shadow
  shadowMap.render=(...args)=>{
    const {calls,triangles}=info.render
    shadows(...args)
    shadow.calls+=info.render.calls-calls
    shadow.triangles+=info.render.triangles-triangles
  }
  const project=p=>{
    const {x,y,z}=p.project(view)
    return [(1+x)*width/2,(1-y)*height/2,z]
  }
  const pose=()=>({eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov})
  // A physical aperture at each lens, excluding the neighbouring bloom.
  // Project the two radius vectors to account for off-axis foreshortening.
  function probe({origin,x,y},j,states,alpha) {
    const [cx,cy,cz]=project(origin.clone())
    const [ux,uy]=project(origin.clone().add(x)),[vx,vy]=project(origin.clone().add(y))
    const a=ux-cx,b=uy-cy,c=vx-cx,e=vy-cy,det=a*e-b*c
    const extent=bank?Math.hypot:(a,b)=>Math.abs(a)+Math.abs(b)
    const w=2*extent(a,c),h=2*extent(b,e)
    const l=cx-w/2,t=cy-h/2,r=cx+w/2,d=cy+h/2
    const clip=cz<-1||cz>1||d<0||t>=height||r<0||l>=width
    const output={bank:j<5?'top':j<8?'left':j<11?'right':'pilot',centre:[cx,cy],w,h,
      inView:!clip&&l>=0&&t>=0&&r<=width&&d<=height,inside:0,visible:0,afterHud:0,
      steps:[0,0,0],colors:Array.from({length:4},()=>[0,0,0])}
    if(clip || Math.abs(det)<.01) return output
    for(let py=Math.max(0,Math.floor(t));py<Math.min(height,d);py++) {
      for(let px=Math.max(0,Math.floor(l));px<Math.min(width,r);px++) {
        const dx=px+.5-cx,dy=py+.5-cy,u=(e*dx-c*dy)/det,v=(a*dy-b*dx)/det
        if(bank ? u*u+v*v>1 : Math.max(Math.abs(u),Math.abs(v))>1) continue
        const i=4*((height-1-py)*width+px)
        const transmission=alpha?1-alpha[4*(py*width+px)+3]/255:1
        output.inside++
        for(let s=0;s<4;s++) {
          let change=0
          for(let k=0;k<3;k++) {
            output.colors[s][k]+=states[s][i+k]
            if(s<3) change=Math.max(change,Math.abs(states[s+1][i+k]-states[s][i+k]))
          }
          if(s===2 && change>48) output.visible++
          if(change*transmission>48) output.steps[s]++
        }
      }
    }
    output.afterHud=output.steps[2]
    if(output.inside) for(const rgb of output.colors) for(let c=0;c<3;c++) rgb[c]=Math.round(rgb[c]/output.inside)
    return output
  }
  // The mask comes from the real HUD rasterized over transparent pixels.
  // Keep the same camera, weather, vehicles, HUD and phase for each beat.
  async function read(mask) {
    let alpha
    if(mask) {
      const image=new Image()
      image.src='data:image/png;base64,'+mask
      await image.decode()
      const ctx=new OffscreenCanvas(width,height).getContext('2d')
      ctx.drawImage(image,0,0)
      alpha=ctx.getImageData(0,0,width,height).data
      if(alpha[4*((height/2)*width+width/2)+3]>245) throw Error('Opaque HUD background')
    }
    domElement.style.visibility=''
    const fixed=JSON.stringify(pose())
    const states=[3,2,1,0].map(seconds=>{
      setStartLights(road,seconds)
      canvas.render(stage.scene,view)
      const data=new Uint8Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
      return data
    })
    setStartLights(road,race.countdown)
    if(fixed!==JSON.stringify(pose()) || gl.getError()) throw Error('State comparison moved the camera or failed')
    return centres.map((lens,j)=>probe(lens,j,states,alpha))
  }
  function advance(distance) {
    setStartLights(road,0)
    const start=race.time
    const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
    while(race.player.distance<distance && race.time<6) {
      race.step(1/60,input)
      race.racers.forEach((r,i)=>stage.vehicles[i].update(1/60,r.speed,r.steer,r.brake,r.boost))
      const d=race.player.distance
      stage.chase.update(race,track.at(d),track.at(d+14),1/60,true,car.startsWith('massey'),false,false)
      stage.spray.update(1/60,race)
    }
    const dt=race.time-start
    updateRoad(road,dt)
    terrain.time.value+=dt
    stage.sky.update(dt,view)
    if(race.player.distance<distance) throw Error('Did not pass gate')
  }
  function capture({camera=0,seconds=0,name}) {
    profile.camera=camera
    race.countdown=seconds
    const photo=name==='front'||name==='rear'
    panel.hidden=photo
    if(name==='through') advance(station)
    else if(name==='rear') advance(station+8)
    else setStartLights(road,seconds?0:1)
    if(photo) stage.drawRace(race,0)
    info.reset();shadow={calls:0,triangles:0}
    if(photo) {
      const side=name==='front'?1:-1
      stage.drawPhoto(point(0,3.6,side*Math.max(22,span*1.6)),point(0,3.35,0),37)
    } else {
      stage.drawRace(race,0)
      hud.update(race)
    }
    const {calls,triangles}=info.render
    const error=gl.getError()
    if(error || gl.isContextLost() || !calls || !triangles || !!shadow.calls!==shadowMap.enabled)
      throw Error('Inconsistent frame '+name+' GL '+error)
    return {name,seconds,pose:pose(),photo,distance:race.player.distance,speed:race.player.speed,time:race.time,
      phase:terrain.time.value,grid:race.racers.map(r=>[r.distance,r.lateral,r.speed,r.yaw]),
      total:{calls,triangles},shadow:{...shadow},camera:{calls:calls-shadow.calls,triangles:triangles-shadow.triangles}}
  }
  window.grid={capture,read}
  return {layout:bank?'discs':'boxes',seed:track.seed,racers:race.racers.map(r=>r.car.id),
    centres:centres.map(l=>l.origin.toArray())}
}

// The highest steady chase eye belongs to the wide tractor view.
// Sample across the box, including the grade on either side of the gate.
function measureClearance() {
  const {Vector3,Matrix4,Stage,Race,readProfile,cars,makeTune,tracks}=window.bench
  const profile=Object.assign(readProfile(null),{light:'day',quality:'auto',camera:1,motion:false})
  const stage=new Stage(document.querySelector('#scene'),profile)
  const car=cars.find(c=>c.id==='massey-max'),tune=makeTune(car)
  const canvas=stage.canvas,draw=canvas.render.bind(canvas)
  const matrix=new Matrix4(),xyz=new Vector3(),noop=()=>{}
  const scenes={},results=[]
  for(const track of tracks){
    const race=new Race(track,car,tune,false,'club',1)
    profile.light=track.id==='vonarland'?'rain':track.id==='airport'?'aurora':'day'
    stage.start(race,tune)
    race.countdown=0;race.time=22
    race.player.speed=14
    const descent=track.id==='road-624'
    const origin=descent?2.5:0
    const {position:p,right:r}=track.at(origin)
    // Find the actual underside of the central hanging box from the live instance transforms.
    let under=Infinity
    stage.road.traverse(m=>{
      if(m.name!=='steel')return
      for(let j=0;j<m.count;j++){
        m.getMatrixAt(j,matrix)
        xyz.setFromMatrixPosition(matrix).sub(p)
        const size=new Vector3().setFromMatrixScale(matrix)
        if(Math.abs(xyz.dot(r))<.1 && xyz.length()<7 && size.x>2.8 && size.x<3.5 && xyz.y>4)under=Math.min(under,xyz.y-size.y/2)
      }
    })
    if(!Number.isFinite(under))throw Error('No housing '+track.id)
    let lowest=20,intruded=0,nearest=0,depth=10,samples=0
    // Sweep the live camera at 6 cm intervals. Only draw the frames
    // nearest the crossing so this test can cover all tracks quickly.
    canvas.render=noop
    for(let i=0;i<100;i++){
      const d=origin+7+i*.06
      race.player.distance=d
      race.player.lateral=0
      stage.drawRace(race,0)
      const eye=stage.view.position.clone().sub(p)
      // Signed longitudinal offset from the truss in its local frame.
      const back=eye.z*r.x-eye.x*r.z
      if(back<-.8||back>1.4)continue
      const gap=under-eye.y
      lowest=Math.min(lowest,gap)
      if(back>=0&&back<=.55&&gap<=0)intruded++
      if(Math.abs(back-.76)<depth){nearest=d;depth=Math.abs(back-.76)}
      samples++
    }
    canvas.render=draw
    if(['brekka','vonarland','airport','saebol-3','road-624'].includes(track.id))for(const [j,offset] of [-.68,-.32,-.12,0,.18,.37,.58,.74,.91].entries()){
      race.player.distance=nearest+offset
      stage.drawRace(race,0)
      scenes[track.id+'-'+j]=canvas.domElement.toDataURL('image/jpeg',.96).split(',')[1]
    }
    results.push({id:track.id,under,nearest,lowest,intruded,samples})
    stage.stop()
  }
  return {scenes,results}
}

const shots=['normal','wide','bumper'].flatMap((lens,camera)=>[3,1,0].map(seconds=>
  ({camera,seconds,name:lens+'-'+(seconds||'go')})))
shots.push({name:'front',seconds:1},{name:'through'},{name:'rear'})
function summarise(sample) {
  sample.banks={}
  for(const bank of new Set(sample.lamps.map(l=>l.bank))) {
    const lamps=sample.lamps.filter(l=>l.bank===bank)
    const sum=key=>lamps.reduce((a,l)=>a+l[key],0)
    const full=lamps.filter(l=>l.inView)
    // Count a lens as clear if at least half its aperture changes through
    // the HUD. Dark red glass can be redder than its surroundings even
    // while off, so compare against that lens's fully powered red frame.
    const clear=full.filter(l=>l.inside>0 && l.afterHud>=l.inside*.5)
    const lit=[0,1,2,3].map(s=>clear.filter(l=>{
      const [r,g,b]=l.colors[s]
      return s===3?g>r+24:r>Math.max(g,b)+24 && r>=.75*l.colors[2][0]
    }).length)
    sample.banks[bank]={count:lamps.length,inView:full.length,clear:clear.length,
      minHeight:full.length?Math.min(...full.map(l=>l.h)):null,
      visible:lamps.filter(l=>l.visible>0).length,afterHud:lamps.filter(l=>l.afterHud>0).length,
      aperturePx:sum('inside'),scenePx:sum('visible'),hudPx:sum('afterHud'),lit,
      changes:[0,1,2].map(i=>lamps.map(l=>l.steps[i]))}
  }
}
function compare(run,s) {
  const previous=baseline.runs.find(r=>r.id===run.id)
  const before=previous?.samples.find(z=>z.name===s.name)
  const inputs=r=>JSON.stringify([r.car,r.light,r.seed,r.racers])
  const motion=z=>JSON.stringify([z.seconds,z.time,z.phase,z.grid])
  if(!before || inputs(previous)!==inputs(run) || motion(before)!==motion(s))
    throw Error('No matching baseline for '+run.id+' '+s.name)
  s.matchedPose=JSON.stringify(s.pose)===JSON.stringify(before.pose)
  if(!s.matchedPose) console.warn('Camera changed at',run.id,s.name)
  const delta=s.delta={}
  for(const key of ['camera','shadow','total']) {
    delta[key]={calls:s[key].calls-before[key].calls,triangles:s[key].triangles-before[key].triangles}
  }
  if(s.matchedPose) {
    delta.topPixels=s.banks.top.hudPx-before.banks.top.hudPx
    delta.topHeight=s.banks.top.minHeight!==null && before.banks.top.minHeight!==null
      ? s.banks.top.minHeight-before.banks.top.minHeight : null
  }
}
const report={source:relative(root,source),compare:values.compare,settings,runs:[],errors:[]}
await mkdir(folder,{recursive:true})
let browser
try {
  await server.listen()
  browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
  if(values.clearance) {
    const page=await browser.newPage({viewport:{width:1024,height:576}})
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'gridline.html')
    const {scenes,results}=await page.evaluate(measureClearance)
    await page.close()
    for(const [id,data] of Object.entries(scenes))
      await writeFile(join(folder,id+'.jpg'),Buffer.from(data,'base64'))
    report.clearance=results
    for(const r of results) console.log(r.id,r.under.toFixed(3),r.lowest.toFixed(3),r.intruded)
    if(report.errors.length) throw Error(report.errors.join('\n'))
    if(results.some(r=>!r.samples)) throw Error('Sweep missed a gate')
    if(source===resolve(root,'src') && results.some(r=>r.lowest<.35 || r.intruded))
      throw Error('Wide tractor camera has less than 35 cm of clearance')
  } else for(const plan of plans) {
    const page=await browser.newPage({viewport:{width:settings.width,height:settings.height}})
    page.on('pageerror',err=>report.errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'gridline.html')
    if(report.errors.length) throw Error(report.errors.join('\n'))
    const result=await page.evaluate(setup,{plan,settings})
    await page.evaluate(()=>document.fonts.ready)
    const run={...plan,...result,samples:[]}
    report.runs.push(run)
    for(const shot of shots) {
      const s=await page.evaluate(shot=>window.grid.capture(shot),shot)
      await page.screenshot({path:join(folder,plan.id+'-'+s.name+'.jpg'),quality:96})
      let mask
      if(!s.photo) {
        await page.evaluate(()=>{
          document.querySelector('canvas').style.visibility='hidden'
          document.documentElement.style.colorScheme='normal'
        })
        mask=(await page.screenshot({omitBackground:true})).toString('base64')
      }
      s.lamps=await page.evaluate(mask=>window.grid.read(mask),mask)
      summarise(s)
      if(baseline) compare(run,s)
      if(source===resolve(root,'src') && /^(normal|wide|bumper)-/.test(s.name)) {
        const clear=Object.values(s.banks).some(b=>b.clear===b.count &&
          b.lit.join(',')===(b.count===5?'1,3,5,5':'1,2,3,3'))
        if(!clear) report.errors.push('Countdown obscured at '+plan.id+' '+s.name)
      }
      run.samples.push(s)
      console.log(plan.id,s.name,s.lamps.map(l=>l.afterHud).join('/'),s.total.calls,s.total.triangles,
        ...(baseline?['delta',s.delta.total.calls,s.delta.total.triangles]:[]))
    }
    await page.close()
    if(report.errors.length) throw Error(report.errors.join('\n'))
  }
} catch(error) {
  if(!report.errors.length) report.errors.push(error.message)
  throw error
} finally {
  await browser?.close()
  await server.close()
  await writeFile(join(folder,'submissions.json'),JSON.stringify(report,null,2)+'\n')
}
