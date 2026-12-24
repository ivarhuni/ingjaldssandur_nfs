// From the project root, set SANDUR_GPU_LOCK to the shared absolute
// .studio/t3/gpu.lock path and SANDUR_SHELL_PATH to chrome-headless-shell.
// The Vite entry is virtual. The test straight never serves a page or starts a race.
import { on } from 'node:events'
import { watch } from 'node:fs'
import { mkdir, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { build, normalizePath } from 'vite'

const lock = process.env.SANDUR_GPU_LOCK
if (!lock || !isAbsolute(lock) || basename(lock)!=='gpu.lock') throw Error('Set SANDUR_GPU_LOCK')
const executablePath = await realpath(process.env.SANDUR_SHELL_PATH ?? '')
if (!/^chrome-headless-shell(\.exe)?$/.test(basename(executablePath))) throw Error('Use chrome-headless-shell')
const folder = resolve('.studio/item-models')
const entry = normalizePath(resolve('src/item-models-stills-entry.ts'))
const { output } = await build({
  configFile:false, logLevel:'error',
  plugins:[{
    name:'item-models-stills',
    resolveId:id=>id===entry ? entry : null,
    load:id=>id===entry ? `
      import * as T from 'three'
      import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
      import { cars, makeTune } from './cars'
      import { makeVehicle } from './vehicle'
      import { activateGraphics } from './graphics'
      import { setPlateSeed } from './plates'
      import { build, modelKinds, mountKinds, fit, panniers, createItemBatch } from './item-models'
      import { setGrade } from './grade'
      import { sceneToneMapping } from './hdr'
      import { Multisample } from './multisample'
      import { tracks } from './tracks'
      import { makeSky, applySkyLighting } from './sky'
      setPlateSeed(0)
      window.studio={T,RoomEnvironment,cars,makeTune,makeVehicle,activateGraphics,build,modelKinds,mountKinds,
        fit,panniers,createItemBatch,setGrade,Multisample,tracks,makeSky,applySkyLighting}
    ` : null,
  }],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})

function studio() {
  const { T, RoomEnvironment, cars, makeTune, makeVehicle, activateGraphics, build, modelKinds,
    mountKinds, fit, panniers, createItemBatch, setGrade, Multisample, tracks, makeSky, applySkyLighting }=window.studio
  activateGraphics({quality:'high'})
  const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true})
  renderer.setSize(1280,720)
  renderer.toneMapping=sceneToneMapping
  const resolve=new Multisample(renderer)
  const camera=new T.PerspectiveCamera(59,16/9,.04,6500)
  const scene=new T.Scene()
  const room=new RoomEnvironment(), pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(room,.03).texture
  room.dispose()
  pmrem.dispose()
  const report={multiDraw:renderer.extensions.has('WEBGL_multi_draw'),frames:{},clearance:{}}
  const submissions=object=>{
    renderer.render(object,camera)
    const { calls, triangles }=renderer.info.render
    return {draws:calls,triangles}
  }

  // This is a GPU assertion, run under the same lock as the captures.
  // Count actual submissions, including every separate moving part. No
  // backdrop, vehicle, shadow, post-process or hypothetical effect draws.
  function testBatch() {
    const pool=(count,kind)=>Array.from({length:count},()=>build(kind))
    const peak=pool(12,'gatling')
    for (const m of peak) fit(m,panniers)
    const glass=pool(8,'shield')
    for (const m of glass) {
      m.anchors.left.visible=false
      m.animate(0,1)
    }
    const mixed=mountKinds.map(k=>build(k))
    const models=[...peak,...pool(24,'fireworkRocket'),...pool(16,'mineDrop'),
      ...pool(96,'paintball'),...glass,...mixed]
    models.forEach((m,i)=>m.root.position.set(i%16-7.5,Math.floor(i/16)-5,0))
    camera.position.set(0,0,15)
    camera.lookAt(0,0,0)
    const batch=createItemBatch(models)
    const check=(name,calls)=>{
      batch.sync()
      const cost=report[name]=submissions(batch.root)
      let tris=0
      for (const m of models) m.root.traverseVisible(o=>{
        if (o.isMesh) tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      })
      if (cost.draws!==calls || cost.triangles!==tris) {
        throw Error(name+' expected '+calls+' draws, '+tris+' triangles, got '+JSON.stringify(cost)+', multiDraw='+report.multiDraw)
      }
    }
    for (const m of mixed) m.root.visible=false
    check('full',2)
    if (report.full.triangles+3536>30000) throw Error('Full pool exceeds 30k')
    for (const m of models) m.root.visible=false
    check('empty',0)
    for (const m of mixed) m.root.visible=true
    check('mixed',1)
    for (const m of mixed) m.animate(.32,1,1)
    check('active',2)
    batch.dispose()
    for (const m of models) m.dispose()
    return report
  }
  window.testBatch=testBatch

  // A flat 14 m test straight, with the game's real sky, light, fog and
  // High resolve (including optical glow and grade). No race simulation.
  const airport=tracks.find(t=>t.id==='airport')
  const ground=(width,y,x=0)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(width,2800),new T.MeshStandardMaterial())
    mesh.rotation.x=-Math.PI/2
    mesh.position.set(x,y,-900)
    scene.add(mesh)
    return mesh.material
  }
  const verge=ground(3200,-.02), road=ground(14,0)
  for (const s of [-1,1]) ground(.19,.005,6.8*s).color.setHex(0xebe6ce)
  const paint=new T.InstancedMesh(new T.PlaneGeometry(.18,4).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0xeee9d8}),52)
  for (let i=0;i<52;i++) paint.setMatrixAt(i,new T.Matrix4().makeTranslation(0,.006,-10-12*i))
  scene.add(paint)
  let sky
  window.light=(mode)=>{
    const winter=mode==='winter', light=mode==='aurora'?'aurora':'day'
    for (const o of [...scene.children]) if (o===sky?.root || o.isLight) scene.remove(o)
    sky=makeSky(airport,light,winter)
    scene.add(sky.root)
    scene.fog=new T.FogExp2(sky.fog,sky.density)
    setGrade(light,winter)
    applySkyLighting(scene,airport,light,winter)
    verge.color.setHex(winter?0xe6f0f7:0x587449)
    road.color.setHex(winter?0x8896a1:0x666467)
  }
  const fixtures={
    cx30:{height:1.467,z:.533,halfSpan:.64,tail:[0,.39,2.57],shell:[1.77,2.06,2.87]},
    massey:{height:2.61,z:.753,openSill:true,halfSpan:.675,tail:[0,.67,2.28],shell:[2.03,2.78,3.08]},
    motorbike:{...panniers,shell:[1.18,1.51,2.04]},
    toggi:{height:2.07,z:-.9,openSill:true,halfSpan:.759,tail:[0,.44,2.87],shell:[1.91,2.45,3.55]},
    lundi:{height:1.441,z:.257,halfSpan:.64,tail:[0,.427,2.48],shell:[1.73,1.96,2.72]},
  }
  const make=id=>{
    const car=cars.find(c=>c.id===id)
    const {root}=makeVehicle(car,makeTune(car))
    scene.add(root)
    return root
  }
  const fleet=Object.fromEntries(Object.keys(fixtures).map(id=>[id,make(id)]))
  const rival=make('cx30')
  rival.position.z=-20
  const models=Object.fromEntries(modelKinds.map(kind=>[kind,build(kind)]))
  const arena=Object.fromEntries(mountKinds.map(kind=>[kind,build(kind,'arena')]))
  const poses=[...Object.values(models),...Object.values(arena)]
  const batch=createItemBatch(poses)
  scene.add(batch.root)
  const sheet=document.createElement('canvas')
  const labels=['none',...mountKinds,'shield-active','turbo-active','ride-active']
  window.resetSheet=(columns,rows)=>{
    sheet.width=640*columns
    sheet.height=360*rows
  }
  window.getSheet=()=>sheet.toDataURL()
  const pose=(kind,placement,active,lift,deck=false)=>{
    for (const m of poses) m.root.visible=false
    const model=(deck?arena:models)[kind]
    if (model) {
      model.root.visible=true
      model.root.position.set(0,lift,0)
      fit(model,placement)
      const bubble=model.anchors.bubble
      if (bubble) {
        bubble.position.set(0,placement.height*.51,0)
        bubble.scale.set(...placement.shell)
      }
      model.animate(.146,+active)
    }
    batch.sync()
    return model
  }

  // The shell has a clear centre. Measure opaque silhouette overlap only.
  // Compare the two alpha masks in the same viewport, with no player's car.
  function mask(object) {
    renderer.render(object,camera)
    const gl=renderer.getContext()
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const pixels=new Uint8Array(192*192*4)
    gl.readPixels(w/2-96,h/2-96,192,192,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    return pixels
  }
  function coverage() {
    const car=mask(rival), item=mask(batch.batch)
    let total=0, hidden=0
    for (let i=3;i<car.length;i+=4) if (car[i]>240) {
      total++
      if (item[i]>240) hidden++
    }
    if (!total) throw Error('Rival mask is empty')
    return {rivalPixels:total,hidden}
  }
  function clearance(vehicle,id,kind,model) {
    const bike=id==='motorbike'
    const person=vehicle.getObjectByName(bike?'Rider helmet':'Driver and steering wheel')
    const head=bike ? person.getWorldPosition(new T.Vector3()) : new T.Vector3(0,2.073,.812)
    const socket=model.anchors.muzzle.getWorldPosition(new T.Vector3())
    // Include suit, gloves and arm pads on the bike. The tractor's animated
    // driver mesh includes the wheel as well. The axis stays level at the mark.
    vehicle.updateMatrixWorld(true)
    const p=new T.Vector3()
    let gap=Infinity
    const measure=o=>{
      if (!o.isMesh) return
      const a=o.geometry.attributes.position
      for (let i=0;i<a.count;i++) {
        p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
        gap=Math.min(gap,Math.hypot(socket.x-p.x,socket.y-p.y))
      }
    }
    person.traverse(measure)
    if (bike) vehicle.traverse(o=>{
      if (/leathers|armour|Vermilion panels|Reflective piping/i.test(o.material?.name)) measure(o)
    })
    report.clearance[id+'-'+kind]={head:head.toArray(),socket:socket.toArray(),axisGap:gap}
    if (gap<.35 || socket.z>=head.z) throw Error('Driver clearance '+id+' '+kind+': '+gap)
  }
  window.renderItem=([id,label,view,name,col,row])=>{
    const [kind,state]=label.split('-'), active=state==='active'
    const small=view==='seat', chase=small || view==='chase'
    if (renderer.domElement.width!==(small?640:1280)) renderer.setSize(small?640:1280,small?360:720)
    const tall=id==='massey'||id==='toggi', bike=id==='motorbike'
    const placement=fixtures[id], vehicle=fleet[id]
    for (const car of Object.values(fleet)) car.visible=car===vehicle
    const lift=active && kind==='ride' ? models.ride.anchors.saddle.position.y : 0
    vehicle.position.y=lift
    rival.visible=chase
    const model=pose(kind,placement,active,lift,state==='arena')
    if (view==='chase' && (bike || id==='massey') && ['bazooka','homing','gatling'].includes(kind)) {
      clearance(vehicle,id,kind,model)
    }
    if (chase) {
      // stage.ts + chase.ts, level, motion enabled and settled at 50 m/s.
      camera.fov=59+4.3*50/65
      camera.position.set(0,(tall?3.11:2.09)+lift,tall?7.51:5.78)
      camera.lookAt(0,(tall?.45:-.06)+lift,-12)
    } else if (view==='overhead') {
      camera.fov=36
      camera.position.set(0,bike?6.25:9.61,.001)
      camera.lookAt(0,0,0)
    } else if (view==='side') {
      const size=tall?10.7:bike?7.8:9.4
      const y=(tall?1.84:bike?1.075:1.38)+lift*.6
      camera.fov=29
      camera.position.set(-size,y+(bike?.065:.39),.36)
      camera.lookAt(0,y,0)
    } else if (!model) {
      camera.fov=31
      camera.position.set(-5.1,3.85,-6.42)
      camera.lookAt(0,tall?1.29:.81,0)
    } else {
      const box=new T.Box3(), p=new T.Vector3()
      model.root.traverseVisible(o=>{
        if (!o.isMesh) return
        const a=o.geometry.attributes.position
        for (let i=0;i<a.count;i++) box.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld))
      })
      const target=box.getCenter(new T.Vector3())
      const size=box.getSize(new T.Vector3())
      camera.fov=32
      camera.position.set(-.76,.45,kind==='mine'||kind==='turbo'?.85:-.96)
        .normalize().multiplyScalar(Math.max(2.7,size.y*2.4,Math.hypot(size.x,size.z)*1.42)).add(target)
      camera.lookAt(target)
    }
    camera.updateProjectionMatrix()
    sky.update(0,camera,false)
    const cost=report.frames[name]=submissions(batch.root)
    if (model && !cost.draws) throw Error('No visible model '+name)
    if (chase) Object.assign(cost,coverage())
    resolve.draw(scene,camera,4)
    if (!resolve.samples || !resolve.glow) throw Error('Missing High resolve')
    report.samples=resolve.samples
    if (col!==undefined) sheet.getContext('2d').drawImage(renderer.domElement,col*640,row*360,640,360)
    return renderer.domElement.toDataURL()
  }
  window.getReport=()=>report
  window.projectiles=()=>{
    for (const vehicle of Object.values(fleet)) vehicle.visible=false
    rival.visible=false
    renderer.setSize(1280,720)
    window.resetSheet(2,3)
    camera.fov=32
    camera.updateProjectionMatrix()
    const shots=modelKinds.filter(kind=>!mountKinds.includes(kind))
    for (const [i,kind] of shots.entries()) {
      const mine=kind==='mineDrop'
      pose(kind,fixtures.cx30,false,mine?0:1.6)
      const target=new T.Vector3(0,mine?.38:1.6,0)
      camera.position.set(-.96,.42,-.57).normalize()
        .multiplyScalar(kind.endsWith('ball')?.88:mine?2.45:2.76).add(target)
      camera.lookAt(target)
      sky.update(0,camera,false)
      resolve.draw(scene,camera,4)
      sheet.getContext('2d').drawImage(renderer.domElement,i%2*640,Math.floor(i/2)*360,640,360)
    }
    return sheet.toDataURL()
  }
  return {labels,vehicles:Object.keys(fixtures),mountKinds}
}

const owner=join(lock,'owner.txt')
await mkdir(folder,{recursive:true})
async function acquire() {
  try {
    await mkdir(lock)
    return true
  } catch (error) {
    if (error.code!=='EEXIST') throw error
    return false
  }
}
if (!await acquire()) {
  console.log('Waiting for GPU held by '+await readFile(owner,'utf8').catch(()=>'(owner pending)'))
  // Subscribe before retrying to cover a release between mkdir and watch.
  const watcher=watch(dirname(lock))
  try {
    const changes=on(watcher,'change')
    if (!await acquire()) for await (const [,file] of changes) {
      if ((!file || file===basename(lock)) && await acquire()) break
    }
  } finally {
    watcher.close()
  }
}
const token='items-models '+new Date().toISOString()+' pid '+process.pid
let browser
try {
  await writeFile(owner,token,{flag:'wx'})
  browser=await chromium.launch({executablePath,headless:true,
    args:process.platform==='darwin'?['--enable-gpu','--use-gl=angle','--use-angle=metal','--ignore-gpu-blocklist']:[]})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()) })
  await page.addScriptTag({content:output.find(file=>file.isEntry).code})
  const { labels,vehicles,mountKinds }=await page.evaluate(studio)
  console.log('WebGL pool test',await page.evaluate(()=>window.testBatch()))
  const save=(name,data)=>writeFile(join(folder,name+'.png'),Buffer.from(data.split(',')[1],'base64'))
  const capture=async(id,label,view,name,col,row)=>{
    const data=await page.evaluate(args=>window.renderItem(args),[id,label,view,name,col,row])
    await save(name,data)
  }
  await page.evaluate(()=>window.light('day'))
  for (const id of vehicles) {
    await page.evaluate(rows=>window.resetSheet(3,rows),labels.length)
    for (const [i,label] of labels.entries()) {
      await capture(id,label,'chase',id+'-'+label+'-chase',0,i)
      await capture(id,label,'side',id+'-'+label+'-side',1,i)
      await capture(id,label,'close',id+'-'+label+'-close',2,i)
    }
    await save(id+'-sheet',await page.evaluate(()=>window.getSheet()))
    await page.evaluate(()=>window.resetSheet(2,7))
    for (const [i,label] of labels.entries()) {
      await capture(id,label,'seat',id+'-'+label+'-seat',i%2,Math.floor(i/2))
    }
    await capture(id,'bazooka-arena','seat',id+'-bazooka-arena-seat',1,6)
    await save(id+'-seat-sheet',await page.evaluate(()=>window.getSheet()))
    console.log(id+' complete')
  }
  await page.evaluate(()=>window.resetSheet(3,3))
  for (const [i,kind] of mountKinds.entries()) {
    await capture('cx30',kind+'-arena','close','arena-'+kind,i%3,Math.floor(i/3))
  }
  await save('arena-sheet',await page.evaluate(()=>window.getSheet()))
  await page.evaluate(()=>window.resetSheet(3,2))
  for (const [i,id] of ['motorbike','massey'].entries()) {
    for (const [j,kind] of ['bazooka','homing','gatling'].entries()) {
      await capture(id,kind,'overhead',id+'-'+kind+'-overhead',j,i)
    }
  }
  await save('clearance-sheet',await page.evaluate(()=>window.getSheet()))
  await save('projectiles-sheet',await page.evaluate(()=>window.projectiles()))
  await page.evaluate(()=>window.resetSheet(2,3))
  for (const [i,light] of ['aurora','winter'].entries()) {
    await page.evaluate(mode=>window.light(mode),light)
    for (const [j,kind] of ['bazooka','homing','gatling'].entries()) {
      await capture('cx30',kind,'chase',light+'-'+kind,i,j)
    }
  }
  await save('light-sheet',await page.evaluate(()=>window.getSheet()))
  if (errors.length) throw Error(errors.join('\n'))
  const report=await page.evaluate(()=>window.getReport())
  await writeFile(join(folder,'counts.json'),JSON.stringify(report,null,2)+'\n')
  const overlaps=Object.entries(report.frames).filter(([,cost])=>cost.hidden>0)
  if (overlaps.length) throw Error('Rival occluded: '+JSON.stringify(overlaps))
  console.log(Object.keys(report.frames).length+' frames, sheets and submission counts in '+folder)
} finally {
  try {
    await browser?.close()
  } finally {
    if (await readFile(owner,'utf8').catch(()=>null)===token) {
      await unlink(owner)
      await rmdir(lock)
    }
  }
}
