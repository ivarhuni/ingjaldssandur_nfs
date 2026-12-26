// Run after npm run build. --portable uses the same inputs offline.
// Opens everything a menu of the game can open, on High, Medium and Low, one
// after the other in the same page, as a player does who never closes the game:
// every mission, visit and page, the levers, the drives and duels of the story,
// the arcade races in every sky, summer and winter, the arena and Free Roam.
// Each is driven with the keys held, jumps through its own parts, and is left
// again through Pause. The list is the game's own (src/openings.ts).
//
// Asked for a few things (--only), it opens each in every way there is, on every
// quality, twice: alone, from its save, with two players, and both. Asked for all,
// it opens everything alone and from its save on every quality; the second player
// and the second round take turns over the three. The last lines say which.
// Each quality's list falls in stretches to browsers of their own. The last thing
// of one stretch and the first of the next stand side by side in the list and are
// not opened one after the other in one page.
//
//   node scripts/check-missions.mjs [--portable] [--out DIR] [--dist DIR]
//     [--quality high,low] [--only plough,race:brekka]
//
// It fails on a page or console error, a program that does not link, a lost
// picture, a picture of one flat colour, an opening that never leaves its
// loading page or holds the page still, on a jump without parts or parts without
// a jump, and on a mission that keeps more on the graphics card every time it is
// left. One small picture of each opening and all of them on one sheet,
// missions.jpg, stand in the output folder. Nothing else there is touched.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { testBrowser } from './test-browser.mjs'

const root=resolve(import.meta.dirname,'..')
const option=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i<0?fallback:process.argv[i+1]}
const portable=process.argv.includes('--portable')
const out=resolve(option('out',join(root,'.studio/missions')))
const presets=['high','medium','low']
const qualities=[...new Set(option('quality',presets.join())?.split(','))]
const only=process.argv.includes('--only')?[...new Set(option('only')?.split(','))]:undefined
const wrong=qualities.filter(q=>!presets.includes(q))
if(wrong.length||!qualities.length||only&&!only.filter(Boolean).length) {
  console.error(only&&!only.filter(Boolean).length?'--only wants names, as in --only plough,page:sheep':'No such quality: '+(wrong.join(', ')||'(none given)')+'. There are '+presets.join(', ')+'.')
  process.exit(2)
}
const began=Date.now()
mkdirSync(out,{recursive:true})

const server=portable?undefined:await preview({root,build:{outDir:resolve(option('dist',join(root,'dist')))},preview:{host:'127.0.0.1',port:0}})
const url=(portable?pathToFileURL(join(root,'release/need-for-sandur.html')).href:server.resolvedUrls.local[0])+'?films=0'

// In the page: a clock of its own, so that a second of play takes as long as
// the machine needs for it, and the few steps of one opening.
function prepare(quality) {
  sessionStorage.setItem('sandur.driver-ready','1')
  sessionStorage.setItem('sandur.arrived','1')
  sessionStorage.setItem('sandur.sweep','1')
  localStorage.setItem('sandur.language','is')
  localStorage.setItem('need-for-sandur.v1',JSON.stringify({assist:true,quality}))
  const raf=requestAnimationFrame.bind(window), tick=1000/30
  let now=performance.now(), queue=[], ids=0, auto=true
  performance.now=()=>now
  window.requestAnimationFrame=fn=>{queue.push([++ids,fn]);return ids}
  window.cancelAnimationFrame=id=>{queue=queue.filter(([known])=>known!==id)}
  const turn=()=>{
    now+=tick
    const due=queue
    queue=[]
    for(const [,fn] of due)try {fn(now)} catch(e) {reportError(e)}
  }
  const loop=()=>{if(auto)turn();setTimeout(loop,4)}
  loop()
  addEventListener('webglcontextlost',()=>console.error('The picture was lost (webglcontextlost)'),true)
  const wait=ms=>new Promise(done=>setTimeout(done,ms))
  const keys=(codes,down)=>{for(const code of codes)window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code.startsWith('Key')?code.slice(3).toLowerCase():code,bubbles:true}))}
  // A turn without a drawing: nothing waits for the graphics card.
  const blind=()=>{
    const {stage}=sandurDoors, own=Object.entries({renderView:()=>{}}).map(([name,fn])=>{
      const had=Object.hasOwn(stage,name), old=stage[name]
      stage[name]=fn
      return ()=>{if(had)stage[name]=old;else delete stage[name]}
    })
    for(const name of ['drawSplit','drawFieldPair']) {
      const had=Object.hasOwn(stage,name), old=stage[name]
      stage[name]=function(...args) {
        const gl=this.canvas, render=gl.render
        gl.render=()=>{}
        try {return old.apply(this,args)} finally {gl.render=render}
      }
      own.push(()=>{if(had)stage[name]=old;else delete stage[name]})
    }
    try {turn()} finally {for(const back of own)back()}
  }
  const playing=()=>sandurDoors.screen==='field'||sandurDoors.screen==='race'
  const small=document.createElement('canvas')
  small.width=64;small.height=36
  const pen=small.getContext('2d',{willReadFrequently:true})
  // How far apart the dark and the bright of this picture are, of 255. Read in the turn that drew it.
  const spread=()=>{
    pen.drawImage(sandurDoors.stage.canvas.domElement,0,0,64,36)
    const {data}=pen.getImageData(0,0,64,36), light=[]
    let hue=0
    for(let i=0;i<data.length;i+=4) {
      light.push(data[i]*.3+data[i+1]*.59+data[i+2]*.11)
      hue=Math.max(hue,Math.abs(data[i]-data[0]),Math.abs(data[i+2]-data[2]))
    }
    light.sort((a,b)=>a-b)
    return Math.max(light[Math.floor(light.length*.98)]-light[Math.floor(light.length*.02)],hue>24?hue/8:0)
  }
  const linked=new WeakSet()
  const programs=()=>{
    const {canvas}=sandurDoors.stage, gl=canvas.getContext()
    for(const {program,name,type} of canvas.info.programs) {
      if(!program||linked.has(program))continue
      linked.add(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)&&!gl.isContextLost())
        console.error('A program does not link: '+(name||type)+'\n'+gl.getProgramInfoLog(program)+
          gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)??'').join('\n'))
    }
  }
  const hands=['KeyW','ArrowUp']
  window.sweep={
    async home() {
      while(!window.sandurDoors||sandurDoors.screen!=='home')await wait(20)
      window.dispatchEvent(new PointerEvent('pointerdown'))
      return {things:sandurDoors.list.map(o=>({...o,saved:!!sandurDoors.lastStop(o)})),waiting:sandurDoors.waiting}
    },
    // The part a mission would go on from, now that somebody has been there and left.
    reached(name) {return JSON.parse(localStorage.getItem('sandur.missions.v1')??'null')?.rows?.[name]?.part??0},
    // From the press in the menu to the first picture, and three seconds on.
    async open(opening,two,saved) {
      const since=Date.now(), stop=saved&&sandurDoors.lastStop(opening)
      if(stop)localStorage.setItem(...stop)
      sandurDoors.open(opening,two,saved)
      while(!playing()) {
        if(sandurDoors.screen!=='loading')throw Error('went to the screen "'+sandurDoors.screen+'" and never began')
        await wait(8)
      }
      auto=false
      const loaded=Date.now()-since, {quality:drawn}=sandurDoors.stage.p
      if(drawn!==quality)throw Error('is drawn on "'+drawn+'", not on "'+quality+'"')
      document.querySelector('.show-ghost')?.remove()
      document.body.removeAttribute('data-titled')
      keys(hands,true)
      return {loaded,...await sweep.play(3,'the opening'),parts:sandurDoors.parts()}
    },
    // So many seconds of it, a picture every fifth of a second. A picture may be
    // one colour while a scene changes, but not for eight seconds more.
    async play(seconds,where) {
      let seen=0
      for(let i=1, last=Math.round(seconds*5)*6;i<=last||seen<4&&i<=last+240;i++) {
        if(!playing())throw Error(where+' ended on the screen "'+sandurDoors.screen+'"')
        if(i%6)blind()
        else {turn();if(i>=last)seen=spread()}
        // A finished picture is wiped as soon as the page lets go of the thread.
        if(i%6===0&&(i<last||seen<4))await wait(0)
      }
      if(seen<4)throw Error(where+' is one flat colour')
      programs()
      return {seen:Math.round(seen)}
    },
    async part(part) {
      sandurDoors.field.skipTo(part)
      const side=sweep.side=sweep.side==='KeyD'?'KeyA':'KeyD'
      keys([side,'Enter','KeyV'],true)
      turn()
      keys(['Enter','KeyV'],false)
      try {return await sweep.play(1.4,'part '+part)} finally {keys([side],false)}
    },
    async on() {
      const tap=async()=>{keys(['Enter','KeyV'],true);turn();keys(['Enter','KeyV'],false)}
      await tap()
      await sweep.play(1.6,'the drive')
      keys(['KeyD'],true)
      await tap()
      try {await sweep.play(1.6,'the drive')} finally {keys(['KeyD'],false)}
    },
    // What is still on the graphics card when the menu stands again.
    async leave() {
      keys(hands,false)
      if(playing())sandurDoors.leave()
      await wait(60)
      const {canvas:{info},programs:kept}=sandurDoors.stage
      // Three counts at each program how many materials stand on it. One that nobody gave back stays counted.
      // A program that is only kept for the next scene (src/kept-programs.ts) counts one more.
      const materials=info.programs.reduce((n,p)=>n+p.usedTimes,0)-(kept?.held.length??0)
      const held={geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs.length,materials}
      auto=true
      return held
    },
  }
}

// Beats, not the clock: a machine that is held still for a while is not slow.
const within=(seconds,what,job)=>{
  let timer, left=seconds
  return Promise.race([job,new Promise((_,no)=>{timer=setInterval(()=>{if(--left<0)no(Object.assign(Error(what+' took longer than '+seconds+' s'),{late:true}))},1000)})])
    .finally(()=>clearInterval(timer))
}
const faults=[], sheet=[], notes=[], paired=Object.fromEntries(qualities.map(q=>[q,[]]))
let count=0, waiting=[]
// The grids of the races, the drift and the arena are the longest to load, and keep the valley for the next one on purpose.
const twice=['mission','visit','page','lever','drive']
const suffix=({saved,two})=>(saved?' · saved':'')+(two?' · 2':'')

// What nobody has opened yet, by quality, in stretches: one for each browser. A quarter of all loading is the
// first build of a shader program, and every browser builds its own, on many cores at once. So the same browser
// opens what lies side by side in the menu, High is shared by three, Medium by two, and nobody changes to another
// quality for a few openings. Seven browsers were slower than six and the Mac ran short of memory. All that is asked of one thing is asked in one page, or its visits could not be compared.
const share=quality=>only?1:{high:3,medium:2,low:1}[quality]
const todo=new Map()
const next=(quality,nth)=>{
  const own=todo.get(quality)
  if(own?.[nth]?.length)return {quality,...own[nth].shift()}
  const longest=stretches=>stretches.reduce((most,s)=>s.length>most.length?s:most,[])
  const beside=longest(own??[])
  if(beside.length>1)return {quality,...beside.pop()}
  const [other,rest]=[...todo].map(([q,stretches])=>[q,longest(stretches)]).sort((a,b)=>b[1].length-a[1].length)[0]??[]
  return rest?.length>8?{quality:other,...rest.pop()}:undefined
}
async function sweepFrom(first,nth) {
  let quality=first, browser, context, page, tab, list, at={label:quality+' menu'}
  const fault=text=>{
    const line=at.label+': '+text
    if(!faults.includes(line)) {faults.push(line);console.error('FAULT '+line)}
  }
  const close=async()=>{
    const old=browser
    browser=page=undefined
    if(old)await within(15,'closing the browser',old.close()).catch(e=>console.log(quality+': '+e.message))
  }
  // The driver's own words stand far down in a message with a whole shader in it.
  const short=text=>{
    const told=text.split('\n').filter(l=>/ERROR: |error:/i.test(l))
    return text.slice(0,300)+(text.length>300&&told.length?'\n'+told.slice(0,6).join('\n'):'')
  }
  const fresh=async()=>{
    const old=page
    page=undefined
    // A page that does not even close takes its browser with it.
    if(old)await within(10,'closing the page',old.close()).catch(close)
    if(!browser) {
      browser=await chromium.launch(testBrowser(['--mute-audio','--autoplay-policy=no-user-gesture-required']))
      context=await browser.newContext({viewport:{width:1280,height:720}})
      if(portable)await context.setOffline(true)
      await context.addInitScript(prepare,quality)
    }
    const mine=page=await context.newPage(), told=text=>{if(page===mine)fault(text)}
    page.setDefaultTimeout(0)
    page.on('pageerror',e=>told((e.stack??e.message).slice(0,700)))
    page.on('crash',()=>told('the page crashed'))
    page.on('console',m=>{
      if(m.type()==='error')told(short(m.text()))
      else if(m.type()==='warning'&&!notes.includes(m.text()))notes.push(at.label+': '+m.text().slice(0,300))
    })
    at={label:quality+' menu'}
    await within(90,'loading the page',page.goto(url))
    ;({things:list,waiting}=await within(90,'the menu',page.evaluate(()=>sweep.home())))
    tab=await context.newCDPSession(page)
  }
  // What is still held when it is left again. Nothing after a fault, and 'stuck' when the page itself stood still.
  const visit=async(opening,{two=false,saved=false,rest=true,picture=true}={})=>{
    const label=quality+' '+opening.id+(saved?' (from its save)':'')+(two?' (two players)':'')
    const name=(quality+'-'+opening.id+(saved?'-saved':'')+(two?'-two':'')).replace(/[^\w-]+/g,'-')
    at={label}
    const since=Date.now(), before=faults.length
    count++
    try {
      const {loaded,seen,parts}=await within(120,'opening it',page.evaluate(([o,two,saved])=>sweep.open(o,two,saved),[opening,two,saved]))
      if(picture) {
        const {data}=await within(20,'its picture',tab.send('Page.captureScreenshot',{format:'jpeg',quality:82,clip:{x:0,y:0,width:1280,height:720,scale:.375}}))
        writeFileSync(join(out,name+'.jpg'),Buffer.from(data,'base64'))
        sheet.push({id:opening.id+suffix({saved,two}),quality,data})
      }
      const walked=rest||!parts.length?parts:[]
      for(const part of walked)await within(60,'part '+part,page.evaluate(p=>sweep.part(p),part))
      if(!walked.length)await within(60,'the drive',page.evaluate(()=>sweep.on()))
      const held=await within(30,'leaving it',page.evaluate(()=>sweep.leave()))
      console.log(label+' · '+(Date.now()-since)+' ms, loaded in '+loaded+' ms'+(walked.length?', parts '+walked.join(' '):'')+', spread '+seen+', kept '+Object.values(held).join('/')+(faults.length>before?' · FAULT':''))
      return held
    } catch(e) {
      fault(e.message.split('\n')[0].replace(/^page\.evaluate: (Error: )?/,''))
      const stuck=!!e.late&&await within(5,'an answer',page.evaluate(()=>1)).then(()=>false,()=>true)
      if(stuck) {
        console.log(label+': the page itself stands still, so there is no picture of it. A new browser goes on.')
        await close()
      } else {
        const path=join(out,name+'-fault.jpg')
        await within(15,'its picture',page.screenshot({path,type:'jpeg'})).then(()=>console.log(label+': '+path),()=>{})
      }
      await fresh()
      return stuck?'stuck':undefined
    }
  }
  // Every opening of one thing. Only visits of the same way are compared with one another: a shape or a
  // picture made on the first may stay for good, but the second and the third bring no more.
  const open=async(opening,turn)=>{
    const held=new Map(), all=!!only
    const one=async(way,more)=>{
      const kept=await visit(opening,{...way,...more})
      if(typeof kept==='object') {
        const key=suffix(way)
        held.set(key,[...held.get(key)??[],kept])
      }
      return kept!=='stuck'
    }
    const alone={}
    if(!await one(alone))return
    // A mission writes its own save as its parts go by.
    const saved=opening.saved||opening.kind==='mission'&&await page.evaluate(name=>sweep.reached(name),opening.name)>0
    const ways=saved?[{saved}]:[]
    if(opening.two&&all)ways.push({two:true},...saved?[{saved,two:true}]:[])
    else if(opening.two&&turn) {ways.push({saved,two:true});paired[quality].push(opening.id)}
    // Whoever only goes on from the save has walked through the parts already, except when all is asked.
    const round=async more=>{for(const way of ways)if(!await one(way,{rest:all||!!way.two,...more}))return false;return true}
    if(!await round()||!all&&!(turn&&twice.includes(opening.kind)))return
    if(!await one(alone,{picture:false})||all&&!await round({picture:false}))return
    // How many programs are kept (src/kept-programs.ts) differs a little.
    const grew=(a,b)=>['geometries','textures','programs','materials'].filter(what=>b[what]-a[what]>(what==='programs'?2:0))
    if(![...held.values()].some(([a,b])=>b&&grew(a,b).length))return
    if(!await round({picture:false})||!await one(alone,{picture:false}))return
    const steady=()=>[...held].flatMap(([way,all])=>all.length>2?grew(all[0],all[1]).filter(what=>all.every((h,i)=>i<2||grew(all[i-1],h).includes(what))).map(what=>[way,what,all]):[])
    // In a new page the menu fetches a few things late, once each, and two of them can look like a habit. A third time cannot.
    if(!steady().length||!await round({picture:false})||!await one(alone,{picture:false}))return
    for(const [way,what,all] of steady()) {
      at={label:quality+' '+opening.id+way}
      fault('keeps '+what+' every time it is left: '+all.map(h=>h[what]).join(', '))
    }
  }
  try {
    await fresh()
    if(!list.some(o=>o.kind==='mission'))fault('no mission in the list')
    const wanted=only?list.filter(o=>only.includes(o.id)):list
    if(only&&wanted.length<only.length)fault('nothing called '+only.filter(id=>!list.some(o=>o.id===id)).join(', '))
    if(!todo.has(first)) {
      const jobs=wanted.map((opening,i)=>({opening,turn:i%qualities.length===qualities.indexOf(first)})), size=Math.ceil(jobs.length/share(first))
      todo.set(first,Array.from({length:share(first)},(_,i)=>jobs.slice(i*size,(i+1)*size)))
    }
    for(let job;job=next(quality,nth);) {
      if(job.quality!==quality) {
        await close()
        quality=job.quality
        console.log(first+' is done and helps with '+quality)
        await fresh()
      }
      await open(job.opening,job.turn)
    }
  } catch(e) {
    // Not even a new page came up again.
    fault(e.message.split('\n')[0]+'. This browser opened nothing more.')
  } finally {await close()}
  return list??[]
}

// Three pictures side by side for each opening, one a quality, three openings in a row.
async function contact(list) {
  const browser=await chromium.launch(testBrowser())
  try {
    const page=await browser.newPage({viewport:{width:2190,height:1000}})
    const ids=[...new Set(sheet.map(s=>s.id))].sort((a,b)=>list.indexOf(a.split(' · ')[0])-list.indexOf(b.split(' · ')[0])||a.length-b.length)
    await page.setContent('<style>body{margin:6px;background:#111;color:#eee;font:15px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:6px}'+
      'div{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}b{grid-column:1/-1}img,i{width:100%;aspect-ratio:16/9;background:#333}</style>'+
      ids.map(id=>'<div><b>'+id+'</b>'+qualities.map(q=>{
        const found=sheet.find(s=>s.id===id&&s.quality===q)
        return found?'<img src="data:image/jpeg;base64,'+found.data+'">':'<i></i>'
      }).join('')+'</div>').join(''))
    await page.screenshot({path:join(out,'missions.jpg'),type:'jpeg',quality:80,fullPage:true})
  } finally {await browser.close()}
}

try {
  const lists=await Promise.all(qualities.flatMap(quality=>Array.from({length:share(quality)},(_,nth)=>sweepFrom(quality,nth))))
  // Whoever breaks off leaves its list to the others, and they leave the last few. Nothing goes unsaid.
  for(const [quality,stretches] of todo)for(const {opening} of stretches.flat())faults.push(quality+' '+opening.id+': nobody opened it')
  const ids=(lists.find(l=>l.length)??[]).map(o=>o.id)
  // A folder with a card is a mission: in the menu, or taken out of it by name (src/missions/index.ts).
  for(const {name} of readdirSync(join(root,'src/missions'),{withFileTypes:true}).filter(d=>d.isDirectory()&&existsSync(join(root,'src/missions',d.name,'card.ts')))) {
    if(ids.includes(name))continue
    if(waiting.includes(name))console.log('Waits outside the menu, so not opened: '+name)
    else faults.push('src/missions/'+name+' has a card, but the menu does not show it and nobody opened it')
  }
  if(sheet.length)await within(90,'the sheet of all pictures',contact(ids))
  if(notes.length)console.log(notes.length+' warnings, none of them a fault:\n'+notes.slice(0,40).join('\n'))
  console.log(count+' openings of '+(only??ids).length+' things on '+qualities.join(', ')+' in '+Math.round((Date.now()-began)/1000)+' s, '+faults.length+' faults. '+join(out,'missions.jpg'))
  if(only)console.log('Every way of each on every quality, twice.')
  else console.log('Everything alone and from its save on every quality. With two players on one of them each, and there also twice, except races, rivals, drift and arena:\n'+qualities.map(q=>'  '+q+': '+paired[q].join(', ')).join('\n'))
  if(faults.length)console.error('\n'+faults.join('\n\n'))
  assert.equal(faults.length,0,faults.length+' faults, see above')
} finally {server?.httpServer.close()}
// A browser that never closed must not hold the check.
setTimeout(()=>process.exit(),5000).unref()
