// node scripts/bench-gullies.mjs baseline --source=.studio/gullies-probe/base/src
// node scripts/bench-gullies.mjs revised --compare=baseline [--shot=chase]
// Lossless same-frame counterfactual at fixed Ástún lenses. No performance sampling.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const { positionals, values } = parseArgs({ allowPositionals:true, options:{
  source:{type:'string',default:'src'}, sky:{type:'string'}, shot:{type:'string'}, compare:{type:'string'},
}})
const [label='latest'] = positionals
if(positionals.length>1 || ![label,values.compare??'base'].every(s=>/^[a-z0-9-]{1,40}$/i.test(s))
    || label===values.compare) throw Error('Use distinct short labels')
// Freeze the sunset lens from astun-gable.jpg in world space. The other
// two fixed lenses look at ray hits from the daylight chase near y=102,172.
const shots=[
  {id:'gable',light:'sunset',eye:[33,28.839730262756348,25],target:[-1.2,28.645608520507814,1.2],fov:34,
    size:[1920,1082],roi:[240,0,630,380]},
  {id:'chase',light:'day',metres:0,size:[1280,720],roi:[680,20,889,258]},
  {id:'upper',light:'day',eye:[-554,228,-87],target:[-618,260,-112],fov:39,
    size:[1280,720],roi:[0,0,1280,720]},
  {id:'bend',light:'day',eye:[-395,134,-96],target:[-421,132,-122.75],fov:40,
    size:[1280,720],roi:[0,0,1280,720]},
].filter(s=>!values.shot || s.id===values.shot)
if(!shots.length || values.sky && !['day','sunset','aurora','rain'].includes(values.sky)) throw Error('Unknown shot or sky')
const root = resolve(import.meta.dirname,'..')
const source = resolve(root,values.source)
const entry = normalizePath(join(source,'bench-gullies-entry.ts'))
const { output } = await build({
  root,configFile:false,logLevel:'error',
  plugins:[{
    name:'bench-gullies',
    resolveId:id=>id===entry ? entry : null,
    load:id=>id===entry ? `
      import { Vector2, Raycaster, Vector3 } from 'three'
      import { Stage } from './stage'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      import { tracks } from './tracks'
      import { terrainFor } from './terrain-height'
      import { updateRoad } from './road'
      window.bench={Vector2,Raycaster,Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad}
    ` : null,
  }],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})
const content = output.find(item=>item.isEntry).code

function render({shot,light,phase,chase}) {
  const {Vector2,Raycaster,Vector3,Stage,Race,readProfile,cars,makeTune,tracks,terrainFor,updateRoad} = window.bench
  const track = tracks.find(t=>t.id==='astun')
  const quality='auto'
  const driver = cars.find(c=>c.id==='cx30')
  const tune = makeTune(driver)
  const race = new Race(track,driver,tune,false,'rookie')
  const stage = new Stage(document.body,Object.assign(readProfile(null),{light,quality}))
  stage.start(race,tune)
  const land = terrainFor(track)
  land.time.value=phase
  stage.sky.update(phase,stage.view)
  updateRoad(stage.road,phase)
  stage.rainTime=phase
  race.countdown=0

  function chasePose(metres) {
    stage.restart(race)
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
  const water=stage.scene.getObjectByName('Áin, tributaries and Önundarfjörður')
  const {transparent,opacity,depthWrite}=water.material
  if(shot.metres===0) chasePose(0)
  const source=stage.canvas.domElement
  const {width:w,height:h}=source
  const copy=document.createElement('canvas')
  copy.width=w; copy.height=h
  const ctx=copy.getContext('2d',{willReadFrequently:true})
  const files={}
  const save=name=>files[name]=copy.toDataURL('image/png').split(',')[1]
  function frame(name) {
    if(shot.metres===0) stage.drawRace(race,0)
    else stage.drawPhoto(new Vector3(...shot.eye),new Vector3(...shot.target),shot.fov)
    ctx.drawImage(source,0,0)
    if(name) save(name)
    return ctx.getImageData(0,0,w,h).data
  }
  frame()
  const a=frame('on')
  water.visible=false
  const b=frame('off')
  water.visible=true
  const c=frame()
  const [x0,y0,x1,y1]=shot.roi
  const mask=ctx.createImageData(w,h)
  const diff=(a,b,i)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
  const luma=(a,i)=>a[i]*.2126+a[i+1]*.7152+a[i+2]*.0722
  const rows=[],samples=[]
  // White mask = at least one displayed channel changes by >5/255.
  // The ROI is in physical pixels, left/top inclusive and right/bottom exclusive.
  let changed=0,inside=0,on=0,off=0,noise=0,bright=0
  for(let y=0;y<h;y++) {
    let span=0,sumX=0
    for(let x=0;x<w;x++) {
      const i=(y*w+x)*4
      const d=diff(a,b,i)>5
      mask.data[i]=mask.data[i+1]=mask.data[i+2]=d?255:0
      mask.data[i+3]=255
      if(diff(a,c,i)>5) noise++
      if(!d) continue
      changed++
      if(x<x0 || x>=x1 || y<y0 || y>=y1) continue
      inside++;span++;sumX+=x
      on+=luma(a,i);off+=luma(b,i)
      if(luma(a,i)-luma(b,i)>50) bright++
    }
    if(span) rows.push({y,x:sumX/span,span})
  }
  ctx.putImageData(mask,0,0)
  save('mask')
  const view=stage.view
  const ray=new Raycaster()
  // Approximate apparent thickness from covered pixels per row and the
  // local centreline slope. The raycast samples the undisplaced CPU mesh.
  for(let j=0;j<rows.length;j++) {
    const {x,y,span}=rows[j]
    const lo=rows[Math.max(0,j-4)],hi=rows[Math.min(rows.length-1,j+4)]
    rows[j].across=span/Math.hypot(1,(hi.x-lo.x)/(hi.y-lo.y||1))
    if(j%Math.ceil(rows.length/10)!==0) continue
    const px=Math.round(x)
    const i=(y*w+px)*4
    ray.setFromCamera(new Vector2((px+.5)*2/w-1,1-(y+.5)*2/h),view)
    const hit=ray.intersectObject(water,true)[0]
    const mpp=hit && -hit.point.clone().applyMatrix4(view.matrixWorldInverse).z * 2*Math.tan(Math.PI*view.fov/360)/h
    samples.push({px,y,span,across:rows[j].across,world:hit?.point.toArray(),uv:hit?.uv.toArray(),mpp,
      on:Array.from(a.slice(i,i+3)),off:Array.from(b.slice(i,i+3))})
  }
  const pose={eye:view.position.toArray(),rotation:view.quaternion.toArray(),fov:view.fov}
  const stats=k=>{
    const sorted=rows.map(r=>r[k]).sort((a,b)=>a-b)
    return [.5,.9,1].map(p=>sorted[Math.floor((sorted.length-1)*p)]??0)
  }
  const statsOut={changed,inside,bright,noise,rows:rows.length,span:stats('span'),across:stats('across'),
    on:inside?on/inside:null,off:inside?off/inside:null,contrast:inside?(on-off)/inside:null}
  if(stage.canvas.getContext().getError() || land.time.value!==phase) throw Error('GL error or moving clock')
  stage.stop()
  return {files,pose,stats:statsOut,samples,material:{transparent,opacity,depthWrite},size:[w,h]}
}

const parent=join(root,'.studio','gullies-probe')
const folder=join(parent,label)
const baseline=values.compare && JSON.parse(await readFile(join(parent,values.compare,'summary.json'),'utf8'))
await mkdir(folder,{recursive:true})
const chase={speed:43,lead:[0,10,17,30],lateral:[.35,-2.65,2.55,-1.1]}
const phase=1.5
const report={source:relative(root,source),phase,chase,compare:values.compare,
  percentiles:[50,90,100],runs:[],errors:[]}
const browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  for(const shot of shots) {
    const light=values.sky || shot.light
    const [width,height]=shot.size
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error') report.errors.push(m.text())})
    await page.addScriptTag({content})
    const {files,...result}=await page.evaluate(render,{shot,light,phase,chase})
    await page.close()
    for(const [suffix,data] of Object.entries(files)) {
      await writeFile(join(folder,shot.id+'-'+light+'-'+suffix+'.png'),Buffer.from(data,'base64'))
    }
    const run={shot,light,...result}
    report.runs.push(run)
    if(result.stats.noise || result.size[0]!==width || result.size[1]!==height)
      throw Error('A repeated water-on frame changed or the renderer scaled the image at '+shot.id)
    if(baseline) {
      const previous=baseline.runs.find(r=>r.shot.id===shot.id && r.light===light)
      const inputs=(report,run)=>JSON.stringify([report.phase,report.chase,run.shot,run.pose,run.size])
      if(!previous || inputs(baseline,previous)!==inputs(report,run))
        throw Error('No matching baseline pose for '+shot.id+' '+light)
      const a=previous.stats,b=result.stats
      run.delta={inside:b.inside-a.inside,bright:b.bright-a.bright,
        medianAcross:b.across[0]-a.across[0],p90Across:b.across[1]-a.across[1],
        contrast:b.contrast===null || a.contrast===null ? null : b.contrast-a.contrast}
    }
    console.log(shot.id,light,run.stats,run.delta??'')
  }
  if(report.errors.length) throw Error(report.errors[0])
} catch(error) {
  if(!report.errors.length) report.errors.push(error.message)
  else console.error(report.errors[0])
  throw error
} finally {
  await browser.close()
  await writeFile(join(folder,'summary.json'),JSON.stringify(report,null,2)+'\n')
}
