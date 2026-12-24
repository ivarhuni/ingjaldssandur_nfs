// Headless stills of Aron Máni for art review, in the game's own light and lens:
//   node scripts/aron-stills.mjs <folder> [face] [expressions] [body] [kits] [shadow] [mission] [seats] [cards] [minis] [docs]
// No job names means all of them. It opens no window (scripts/test-browser.mjs). On the shared
// machine run it under the GPU lock. Every sheet is one PNG, and the missions are also saved
// whole at 1920 x 1080.
import {mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium} from 'playwright-core'
import {createServer, normalizePath} from 'vite'
import {testBrowser} from './test-browser.mjs'

const all=['face','expressions','body','kits','shadow','mission','seats','cards','minis','docs']
const [folder,...wanted]=process.argv.slice(2)
if(!folder||wanted.some(job=>!all.includes(job)))throw new Error('node scripts/aron-stills.mjs <folder> ['+all.join('] [')+']')
const jobs=wanted.length?wanted:all
const root=resolve(import.meta.dirname,'..'), out=resolve(folder)
await mkdir(out,{recursive:true})

// The page and its entry exist only here, so nothing of this ships with the game.
const entry=normalizePath(join(root,'src/aron-stills-entry.ts'))
const code=`
import './style.css'
import './story.css'
import './handset.css'
import './story-seats.css'
import * as T from 'three'
import {activateGraphics} from './graphics'
import {beginAdventure,adventure} from './saga'
import {cars,makeTune} from './cars'
import {driverScreen,mountDriverScreen} from './driver-select'
import {driverPortrait} from './driver-art'
import {drivers} from './drivers'
import {finishPair} from './finish-pair'
import './split-results.css'
import {festivalGame} from './story-games-festival'
import {flockGame} from './story-games-flock'
import {hayGame} from './story-games-hay'
import {logbook} from './story-cinema-props'
import {menuPicture} from './menu-pictures'
import {drivingSurface} from './field-session'
import {makeSky,applySkyLighting} from './sky'
import {makeStoryActors} from './story-actors'
import {Multisample} from './multisample'
import {readProfile} from './profile'
import {road624} from './road-624'
import {openingSeconds,firstHeroSeconds} from './roadworks-play'
import {setGrade} from './grade'
import {sceneToneMapping} from './hdr'
import {Stage} from './stage'
import {Story} from './story'
import {storyBook} from './story-book'
import {tracks} from './tracks'
Object.assign(window,{game:{T,activateGraphics,beginAdventure,adventure,cars,makeTune,drivingSurface,makeSky,applySkyLighting,
  makeStoryActors,Multisample,readProfile,road624,setGrade,Stage,Story,storyBook,tracks,
  driverScreen,mountDriverScreen,driverPortrait,drivers,finishPair,festivalGame,flockGame,hayGame,logbook,menuPicture,
  openingSeconds,firstHeroSeconds}})
`
const page='<!doctype html><html lang="is"><meta charset="utf-8"><title>Aron</title><link rel="icon" href="data:,">'+
  '<body style="margin:0;background:#061120" data-screen="field"><div id="scene"></div><div id="telemetry"></div><main id="ui"></main>'+
  '<script type="module" src="/src/aron-stills-entry.ts"></script>'

// A photographer's corner of the valley: the day sky and sun of the game, short grass, and the story rig.
function studio() {
  const {T,activateGraphics,makeSky,applySkyLighting,makeStoryActors,Multisample,setGrade,tracks}=window.game
  activateGraphics({quality:'high'})
  const renderer=new T.WebGLRenderer({alpha:false,preserveDrawingBuffer:true})
  renderer.toneMapping=sceneToneMapping
  const resolve=new Multisample(renderer), scene=new T.Scene(), camera=new T.PerspectiveCamera(20,1,.04,6500)
  const place=tracks.find(t=>t.id==='airport'), sky=makeSky(place,'day',false)
  scene.add(sky.root)
  scene.fog=new T.FogExp2(sky.fog,sky.density)
  setGrade('day',false)
  applySkyLighting(scene,place,'day',false)
  const grass=new T.Mesh(new T.PlaneGeometry(3200,2800).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x587449}))
  grass.position.set(0,-.01,-900)
  scene.add(grass)
  const flat=new T.MeshBasicMaterial({color:0x05070a,side:T.DoubleSide,fog:false}), clear=new T.MeshBasicMaterial({visible:false})
  const casts=new Map()
  const cast=kit=>{
    if(!casts.has(kit)){const c=makeStoryActors(undefined,kit);scene.add(c.root);casts.set(kit,c)}
    for(const c of casts.values())c.root.visible=false
    const c=casts.get(kit)
    c.root.visible=true
    return c
  }
  // One still: the rig at rest facing the lens, or at a moment t of the outro or intro.
  const still=({kit='rake',at='face',yaw=0,lift=.02,range=1.25,fov=17.5,w=560,h=660,mouth,hero,blink=false,t,outro=true,joi=false,black=false,who='aron',aimY=13.5,back})=>{
    const {root,aron,joi:afi,pose}=cast(kit)
    pose(t??0,outro,true,0,undefined,{mouth,hero})
    afi.visible=joi||who==='joi'
    aron.visible=who==='aron'
    const one=who==='joi'?afi:aron, head=one.getObjectByName('Head'), body=one.getObjectByName('Body')
    if(t===undefined&&!hero) {
      head.rotation.set(0,0,0)
      body.rotation.set(0,0,0)
      body.position.x=0
      aron.traverse(n=>{if(n.name==='Iris')n.rotation.set(0,0,0)})
    }
    if(blink)aron.traverse(n=>{if(n.name==='Eye')n.visible=false;if(n.name==='Eye closed')n.visible=true})
    root.updateMatrixWorld(true)
    const aim=at==='face'?head.localToWorld(new T.Vector3(0,aimY,0)):new T.Vector3(joi?0:aron.position.x,joi?.9:.6,0)
    camera.position.set(aim.x+Math.sin(yaw)*range,aim.y+lift,aim.z+Math.cos(yaw)*range)
    camera.fov=fov
    camera.aspect=w/h
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    sky.update(0,camera,false)
    // A silhouette: the figure in black on plain grey, without its shadow on the ground.
    const painted=[]
    if(black) {
      root.traverse(n=>{
        if(!n.isMesh)return
        painted.push([n,n.material])
        n.material=n.name==='Contact'?clear:flat
      })
      sky.root.visible=grass.visible=false
      scene.background=new T.Color(0xaab4bd)
    }
    // Or a glow of two colours behind a portrait.
    if(back) {
      const c=document.createElement('canvas'), g=c.getContext('2d'), glow=g.createRadialGradient(w/2,h*.58,0,w/2,h*.58,h*.95)
      c.width=w
      c.height=h
      glow.addColorStop(0,back[0])
      glow.addColorStop(1,back[1])
      g.fillStyle=glow
      g.fillRect(0,0,w,h)
      scene.background=new T.CanvasTexture(c)
      scene.background.colorSpace=T.SRGBColorSpace
      sky.root.visible=grass.visible=false
    }
    resolve.draw(scene,camera,4)
    if(black) {
      for(const [n,m] of painted)n.material=m
    }
    sky.root.visible=grass.visible=true
    scene.background=null
    return renderer.domElement
  }
  window.portrait=cell=>still(cell).toDataURL()
  window.sheet=(rows)=>{
    // zoom shows a still of a few pixels enlarged, pixel for pixel.
    const wide=c=>(c.w??560)*(c.zoom??1), high=c=>(c.h??660)*(c.zoom??1)
    const pad=8, bar=26, width=Math.max(...rows.map(r=>r.reduce((s,c)=>s+wide(c)+pad,pad)))
    const heights=rows.map(r=>Math.max(...r.map(high))), canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=heights.reduce((s,h)=>s+h+bar+pad,pad)
    const g=canvas.getContext('2d')
    g.fillStyle='#0e1624'
    g.fillRect(0,0,canvas.width,canvas.height)
    let y=pad
    rows.forEach((row,i)=>{
      let x=pad
      for(const cell of row) {
        g.imageSmoothingEnabled=false
        g.drawImage(still(cell),x,y+bar,wide(cell),high(cell))
        g.fillStyle='#dce4f0'
        g.font='600 17px sans-serif'
        g.fillText(cell.name,x+2,y+18)
        x+=wide(cell)+pad
      }
      y+=heights[i]+bar+pad
    })
    return canvas.toDataURL()
  }
}

// The real chapters and cabs, drawn by the game's own director, stage and HUD.
function field() {
  const {T,Stage,Story,storyBook,adventure,beginAdventure,cars,makeTune,readProfile,road624,drivingSurface}=window.game
  const profile=readProfile(null), telemetry=document.querySelector('#telemetry')
  profile.motion=true
  const stage=new Stage(document.querySelector('#scene'),profile)
  let current, clock=0
  const context=(visit,world)=>({root:world,hud:telemetry,track:road624,light:visit.light,winter:visit.winter,
    car:cars.find(c=>c.id===visit.car),motion:true,tune:c=>profile.tunes[c.id]??makeTune(c),ground:drivingSurface(road624),
    driverHero:()=>'aron',itemHeld:()=>false,hint:()=>'Enter',prepareVehicle:m=>stage.prepareVehicle(m),
    draw:(...a)=>stage.drawField(...a),end:()=>{}})
  const start=(visit,begin)=>{
    current?.dispose()
    telemetry.replaceChildren()
    telemetry.style.visibility=''
    stage.stop()
    const world=stage.field(road624,visit.light,false,visit.winter)
    current=begin(context(visit,world))
    stage.prepareField(world)
    clock=0
  }
  window.chapter=(id,outro)=>{
    const index=storyBook.findIndex(c=>c.id===id)
    start(adventure('year',index),ctx=>{
      const story=new Story(ctx,storyBook[index],false)
      if(outro) {
        const goal=story.story.route.at(-1).at(-1)
        story.run.x=goal.x
        story.run.z=goal.z
        story.story.phase='outro'
        story.story.lineIndex=0
      }
      return story
    })
    current.draw(0)
  }
  // Step the director in frames, exactly like play.
  window.seek=t=>{
    while(clock<t-1e-9) {
      const dt=Math.min(1/60,t-clock)
      current.draw(dt)
      clock+=dt
    }
  }
  const idle={throttle:0,brake:0,steer:0,handbrake:false,boost:false,item:false,reset:false,shiftUp:false,shiftDown:false,
    pitch:0,yaw:0,roll:0,lift:0}
  window.ride=kind=>{
    start(adventure(kind,0),ctx=>beginAdventure(kind,0,ctx,false,()=>'Enter'))
    // Let the road crew finish the park flyover and the first machine's introduction.
    const intro=kind==='roadworks'?window.game.openingSeconds+window.game.firstHeroSeconds:0
    for(let i=0;i<intro*60+30;i++)current.update(1/60,idle)
  }
  // The lens a metre from his face, turned round him by an angle.
  window.seat=(angle=0,range=1.05,rise=.05)=>{
    telemetry.style.visibility='hidden'
    let head
    stage.scene.traverse(n=>{
      if(n.name==='Aron Máni'&&!head)head=n.getObjectByName('Pilot head')?.children[0]??n.getObjectByName('Helmet shell')??n.getObjectByName('Head')?.children[0]
    })
    head.updateWorldMatrix(true,false)
    head.geometry.computeBoundingBox()
    const centre=head.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(head.matrixWorld)
    const forward=new T.Vector3(0,0,head.name==='Helmet shell'?-1:1).transformDirection(head.matrixWorld)
    const eye=centre.clone().addScaledVector(forward.applyAxisAngle(new T.Vector3(0,1,0),angle),range)
    eye.y+=rise
    stage.drawField(eye,centre,30,0)
  }
}

const turn=Math.PI/2
const body={at:'body',range:4.2,lift:.15,w:420,h:800}
const far={at:'body',range:4.2,lift:0}
const pair={at:'body',joi:true,range:5.2,lift:.1,fov:22,w:820,h:800}
const sheets={
  face:[[
    {name:'Front'},{name:'Three-quarter, the wave side',yaw:.61},{name:'Three-quarter, the part side',yaw:-.61},
  ],[
    {name:'His left',yaw:turn},{name:'His right',yaw:-turn},{name:'Back',yaw:2*turn},
  ],[
    {name:'Close, 0.55 m',range:.55,fov:26,w:850},{name:'Eyes',range:.6,fov:12,w:850,lift:0},
  ],[
    {name:'Close, the wave side',range:.55,fov:26,w:850,yaw:.61},{name:'Close, the part side',range:.55,fov:26,w:850,yaw:-.61},
  ]],
  expressions:[[
    ...['closed','smile','grin'].map(mouth=>({name:mouth,mouth})),
  ],[
    {name:'grin, three-quarter',mouth:'grin',yaw:.61},{name:'blink',blink:true},{name:'looking up at afi, t 0',t:0,yaw:-.5},
  ],[
    {name:'set',mouth:'set'},{name:'oh',mouth:'oh'},{name:'oh, three-quarter',mouth:'oh',yaw:.61},
  ],[
    {name:'grin, close',mouth:'grin',range:.55,fov:22,w:850},{name:'smile, close',mouth:'smile',range:.55,fov:22,w:850},
  ]],
  body:[[
    {name:'Front',...body},{name:'Three-quarter',...body,yaw:.6},{name:'Side',...body,yaw:turn},{name:'Back',...body,yaw:2*turn},
  ],[
    {name:'Hero stance',...body,hero:1},{name:'Hero stance, three-quarter',...body,hero:1,yaw:.6},
    {name:'Hero stance, side',...body,hero:1,yaw:turn},{name:'Hero stance, rally',...body,hero:1,yaw:.3,kit:'rally'},
  ],[
    {name:'Beside Jói afi',...pair},{name:'Beside Jói afi, looking up, t 0',...pair,t:0,outro:false},
  ]],
  kits:[
    ['sheep','mow','rake','bale','wrap','rubbish'],['feed','bonfire','snowmobile','rally','kubb'],
  ].map(row=>row.map(kit=>({name:kit,kit,...body,yaw:.3,w:300,h:580}))).concat([
    // On grass, where he stands 21 pixels tall on the screen.
    ['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally','kubb']
      .map(kit=>({name:kit,kit,...far,lift:2.6,w:14,h:24,zoom:12})),
  ]),
  // Silhouettes 64 and 21 pixels tall, from the front, the side and three quarters.
  shadow:[[64,6],[21,18]].map(([tall,zoom])=>[0,turn,-.6].map((yaw,i)=>({name:tall+' px, '+['front','side','three-quarter'][i],...far,yaw,
    black:true,w:Math.round(tall*.62),h:Math.round(tall*1.105),zoom}))),
}
// Opening, pointing and reaction lens of chapters on foot by the CX-30, by the Massey and with the flag.
const missions=[['sheep',false,[1.1,1.72,4.57]],['mow',false,[1.72,4.57]],['rally',false,[4.57]],['bonfire',true,[4.57]]]

const server=await createServer({root,configFile:false,cacheDir:join(root,'.studio/aron-stills-cache'),logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true,include:['three']},
  plugins:[{
    name:'aron-stills',
    resolveId:id=>id===entry||id==='/src/aron-stills-entry.ts'?entry:null,
    load:id=>id===entry?code:null,
    configureServer(s) {
      s.middlewares.use((request,response,next)=>{
        if(request.url!=='/aron-stills')return next()
        response.setHeader('content-type','text/html')
        response.end(page)
      })
    },
  }]})
await server.listen()
let browser
const errors=[]
try {
  browser=await chromium.launch(testBrowser(['--mute-audio']))
  const view=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  view.on('pageerror',e=>errors.push(e.message))
  view.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await view.goto(server.resolvedUrls.local[0]+'aron-stills')
  await view.waitForFunction(()=>window.game,undefined,{timeout:90000})
  await view.evaluate(()=>document.fonts.ready)
  const save=(name,data)=>writeFile(join(out,name+'.png'),data)
  const flats=jobs.filter(job=>sheets[job])
  if(flats.length||jobs.includes('docs')||jobs.includes('cards'))await view.evaluate(studio)
  for(const job of flats) {
    const data=await view.evaluate(rows=>window.sheet(rows),sheets[job])
    await save(job,Buffer.from(data.split(',')[1],'base64'))
    console.log(job)
  }
  const shot=async name=>{
    await view.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done())))
    await save(name,await view.screenshot({type:'png'}))
    console.log(name)
  }
  if(jobs.includes('mission')||jobs.includes('seats'))await view.evaluate(field)
  if(jobs.includes('mission'))for(const [id,outro,times] of missions) {
    await view.evaluate(([id,outro])=>window.chapter(id,outro),[id,outro])
    for(const t of times) {
      await view.evaluate(t=>window.seek(t),t)
      await shot('mission-'+id+'-'+t.toFixed(2))
    }
  }
  if(jobs.includes('seats'))for(const kind of ['plane','heli','haywing','sled','quad','six','roadworks']) {
    await view.evaluate(kind=>window.ride(kind),kind)
    await shot('seat-'+kind+'-chase')
    await view.evaluate(rise=>window.seat(0,1.05,rise),kind==='plane'?.32:.05)
    await shot('seat-'+kind+'-close')
    // Afi sits behind him everywhere but in the helicopter, so look from the side there.
    if(kind==='heli') {
      await view.evaluate(()=>window.seat(Math.PI,1.9,.35))
      await shot('seat-heli-behind')
    } else if(kind!=='haywing') {
      await view.evaluate(angle=>window.seat(angle,1.5,.2),kind==='roadworks'?.55:.85)
      await shot('seat-'+kind+'-side')
      if(kind==='roadworks') {
        await view.evaluate(()=>window.seat(-.55,1.5,.2))
        await shot('seat-roadworks-other-side')
      }
    }
  }
  if(jobs.includes('cards')||jobs.includes('minis'))await view.evaluate(()=>{
    document.querySelector('#telemetry').replaceChildren()
    document.querySelector('#scene').style.display='none'
  })
  if(jobs.includes('cards')) {
    await view.evaluate(()=>{
      const {driverScreen,mountDriverScreen,cars}=window.game, ui=document.querySelector('#ui')
      document.body.dataset.screen='driver'
      ui.innerHTML=driverScreen('aron','ARON MÁNI',cars[0],false,false,['ARON MÁNI'])
      mountDriverScreen(ui,cars[0],()=>{},()=>{})
    })
    await shot('card-room')
    await view.setViewportSize({width:720,height:390})
    await shot('card-room-small')
    await view.setViewportSize({width:1920,height:1080})
    await view.evaluate(async()=>{
      const {driverPortrait,drivers,menuPicture,finishPair}=window.game, ui=document.querySelector('#ui')
      const face=(id,size)=>'<span style="display:inline-block;width:'+size+'px;height:'+size+'px;margin:6px;background:#26546e;vertical-align:top">'+driverPortrait(id)+'</span>'
      ui.innerHTML='<div style="position:fixed;inset:0;background:#0e1624;overflow:hidden;padding:12px">'+
        '<div>'+[700,240,120,64,48].map(size=>face('aron',size)).join('')+
        '<span style="display:inline-block;width:420px;height:300px;font-size:8rem;margin:6px;background:#26546e">'+menuPicture('story')+'</span></div>'+
        // The story's own head from the front, to hold the card against.
        '<img style="position:absolute;left:730px;top:290px" src="'+window.portrait({w:500,h:590})+'">'+
        '<div class="split-results" style="position:absolute;right:38px;bottom:35px"><header class="split-heading"><h2>'+
          finishPair(['aron','joi'].map(id=>drivers.find(d=>d.id===id)))+'</h2></header></div>'+
        [64,48].map(size=>'<div>'+drivers.map(d=>face(d.id,size)).join('')+'</div>').join('')+'</div>'
      await ui.querySelector('img').decode()
    })
    await shot('card-sizes')
  }
  if(jobs.includes('minis')) {
    await view.evaluate(()=>{
      const {hayGame,flockGame,festivalGame,logbook}=window.game, ui=document.querySelector('#ui')
      ui.innerHTML='<div style="position:fixed;inset:0;background:#0e1624"></div>'
      const add=(source,[x,y,w,h],[left,top,zoom])=>{
        const c=document.createElement('canvas')
        c.width=w*zoom
        c.height=h*zoom
        c.style.cssText='position:absolute;left:'+left+'px;top:'+top+'px'
        c.getContext('2d').drawImage(source,x,y,w,h,0,0,w*zoom,h*zoom)
        ui.firstChild.append(c)
      }
      [hayGame('mow'),flockGame('snowmobile')].forEach((game,i)=>{
        const c=document.createElement('canvas')
        c.width=960
        c.height=540
        game.draw(c.getContext('2d'),0,true)
        add(c,[0,0,960,540],[i*960,0,1])
      })
      const page=logbook(true).root.getObjectByName('Last page')
      add(page.material.map.image,[560,30,460,300],[0,560,1])
      add(page.material.map.image,[770,80,170,230],[480,560,2])
      // The pair in the tractor cab and on the sled, drawn four times as large, and his hand on the rally flag.
      for(const [game,x,y,w,h,left,top,zoom] of [[hayGame('mow'),30,160,110,105,840,560,4],[flockGame('snowmobile'),95,180,145,120,1310,560,4],[festivalGame('rally'),760,325,228,168,0,870,1.25]]) {
        const c=document.createElement('canvas'), g=c.getContext('2d')
        c.width=w*zoom
        c.height=h*zoom
        c.style.cssText='position:absolute;top:'+top+'px;left:'+left+'px'
        g.scale(zoom,zoom)
        g.translate(-x,-y)
        game.draw(g,0,true)
        ui.firstChild.append(c)
      }
    })
    await shot('minis')
  }
  // The two wide pictures in docs/images/next: the driver cards, and the same two in 3D.
  if(jobs.includes('docs')) {
    const sun=['#ffefbd','#ffbd54'], blue=['#c6f8fd','#4cc8ee']
    await view.setViewportSize({width:2240,height:896})
    await view.evaluate(([sun,blue])=>{
      window.duo=(left,right)=>{
        const half=(edge,[a,b],x,art)=>'<div style="position:absolute;inset:0;clip-path:polygon('+edge+');background:radial-gradient(circle at '+x+'px 58%,'+a+','+b+' 850px)">'+art+'</div>'
        document.querySelector('#ui').innerHTML='<div style="position:fixed;inset:0;overflow:hidden;background:white">'+
          half('0 0,1203px 0,1026px 100%,0 100%',sun,570,left)+half('1215px 0,100% 0,100% 100%,1038px 100%',blue,1680,right)+'</div>'
      }
      const {driverPortrait}=window.game, card=(id,left,top,size)=>'<span style="position:absolute;width:'+size+'px;height:'+size+'px;left:'+left+'px;top:'+top+'px">'+driverPortrait(id)+'</span>'
      document.querySelector('#scene').style.display='none'
      document.querySelector('#telemetry').replaceChildren()
      window.duo(card('joi',110,30,900),card('aron',1230,40,900))
    },[sun,blue])
    await shot('portraits')
    await view.evaluate(async([sun,blue])=>{
      const {portrait}=window, cell={w:1300,h:896,range:1.25}
      const picture=(src,left)=>'<img style="position:absolute;top:0;left:'+left+'px" src="'+src+'">'
      window.duo(picture(portrait({...cell,who:'joi',aimY:12,fov:23.5,back:sun}),-80),
        picture(portrait({...cell,aimY:11.5,fov:18.3,yaw:-.12,back:blue}),1030))
      await Promise.all([...document.images].map(i=>i.decode()))
    },[sun,blue])
    await shot('duo')
  }
} finally {
  await browser?.close()
  await server.close()
}
if(errors.length)throw new Error([...new Set(errors)].join('\n'))
console.log('Stills in '+out)
