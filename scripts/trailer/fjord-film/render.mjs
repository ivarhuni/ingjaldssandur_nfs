// From repo root: node .studio/fjord-film/render.mjs preview|audit|encode|join
// Optional SHOTS=3,12 or CHAPTERS=1,6 for a partial render. FORCE=1 redoes
// requested shots. A changed camera invalidates only the relevant segment
// when its CPU trajectory has been rebuilt.
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import {testBrowser} from '../../test-browser.mjs'
import {realpathSync,readFileSync,writeFileSync,mkdirSync,renameSync,existsSync,readdirSync} from 'node:fs'
import {resolve,join,relative} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const dir=import.meta.dirname,root=resolve(dir,'../..'),source=join(root,'src')
const html=relative(root,join(dir,'scene.html')).replaceAll('\\','/')
const [mode='preview']=process.argv.slice(2)
if(!['preview','audit','encode','join'].includes(mode))throw Error('Unknown command')
const final=join(dir,'final'),segments=join(dir,'segments'),preview=join(dir,'preview'),audit=join(dir,'audit')
for(const path of [final,segments,preview,audit])mkdirSync(path,{recursive:true})
const data=p=>JSON.parse(readFileSync(p,'utf8'))
const put=(file,v)=>{writeFileSync(file+'.part',v);renameSync(file+'.part',file)}
const json=(file,v)=>put(file,JSON.stringify(v))
const hash=v=>createHash('sha256').update(v).digest('hex')
const digest=file=>hash(readFileSync(file))
const plan=data(join(dir,'edl.json')),reference=data(join(dir,'cameras/poses.json'))
const ids=k=>(process.env[k]||'').split(',').filter(Boolean).map(Number)
const shots=ids('SHOTS'),chapters=ids('CHAPTERS')
const selected=plan.shots.filter(s=>(!shots.length||shots.includes(s.i))&&(!chapters.length||chapters.includes(s.chapter)))
if(!selected.length||plan.frames!==reference.length)throw Error('No shots, or incomplete camera prepass')
const fps=plan.fps,bitrate=32000000
const key=i=>String(i).padStart(2,'0')
const prefix=s=>join(segments,'cut-'+key(s.i))
const crew=['scene.ts','telemetry.ts','drive.ts','scene.html','../fjord-titles/titles.ts','../fjord-titles/chapters.json']
const fingerprints=()=>Object.fromEntries([...crew.map(f=>join(dir,f)),...readdirSync(source,{recursive:true}).filter(s=>/\.(ts|json)$/.test(s)).map(s=>join(source,s))].sort().map(f=>[relative(root,f),digest(f)]))
const base=fingerprints(),signature=hash(JSON.stringify(base)),lens=digest(join(dir,'camera.ts'))
const configuration=s=>hash(JSON.stringify([signature,fps,bitrate,s,reference.slice(s.firstFrame,s.firstFrame+s.count)]))
const valid=s=>{
 const p=prefix(s)
 if(!existsSync(p+'.json')||!existsSync(p+'.h264'))return false
 const r=data(p+'.json')
 return r.fingerprint===configuration(s)&&r.poses.length===s.count&&r.bytes===digest(p+'.h264')
}
function same(a,b){
 if(a===b)return true
 if(typeof a==='number')return Math.abs(a-b)<2e-6
 if(!a||!b||typeof a!=='object')return false
 return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>same(a[k],b[k]))
}
function check(s,rows) {
 const errors=[]
 for(const row of rows){
   const a=reference[row.frame]
   for(const k of Object.keys(a)){
     if(same(a[k],row[k]))continue
     throw Error('Pose mismatch '+s.i+' '+row.frame+' '+k+' '+JSON.stringify([a[k],row[k]]).slice(0,600))
   }
   if(row.rival || row.clearance<.28 || (row.box && (row.box[0]<=0||row.box[1]<=0||row.box[2]>=1920||row.box[3]>=1080)))errors.push(row.frame)
 }
 if(errors.length)console.warn('Inspect framing',s.i,errors.length,errors[0],errors.at(-1))
 return errors
}
const fractions=[.03,.25,.5,.75,.97]
function board(c){
 const paths=plan.shots.filter(s=>s.chapter===c).flatMap(s=>fractions.map((_,i)=>join(preview,'s'+key(s.i)+'-'+i+'.jpg')))
 if(!paths.every(p=>existsSync(p)))return
 const pack=Buffer.concat(paths.map(p=>readFileSync(p)))
 execFileSync('ffmpeg',['-nostdin','-y','-v','error','-threads','2','-filter_threads','2','-f','mjpeg','-i','-','-vf','scale=384:216,tile='+fractions.length+'x'+paths.length/fractions.length+':padding=4:margin=4','-frames:v','1','-q:v','2',join(preview,'board-'+key(c)+'.jpg')],{input:pack})
 console.log('BOARD',key(c))
}
async function capture(){
 const width=mode==='encode'?1920:960,height=width*9/16
 // Archived input trees share installed dependencies with the checkout.
 const allow=[root,realpathSync(join(root,'node_modules/@fontsource'))]
 const server=await createServer({configFile:false,publicDir:false,root,cacheDir:join(dir,'cache'),server:{fs:{allow},host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{include:['three','three/examples/jsm/environments/RoomEnvironment.js'],noDiscovery:true,entries:[html]},logLevel:'error'})
 await server.listen()
 let browser
 try{
  browser=await chromium.launch(testBrowser(['--use-angle=metal','--mute-audio','--disable-frame-rate-limit']))
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:mode==='encode'?1.5:1})
  const errors=[],modules={}
  page.on('request',r=>{
   const url=decodeURIComponent(new URL(r.url()).pathname)
   if(!url.startsWith('/src/'))return
   const file=url.slice(5)
   modules[file]=digest(join(source,file))
  })
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,600));errors.push(m.text())}})
  page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
  await page.goto(server.resolvedUrls.local[0]+html)
  await page.waitForFunction(()=>!!window.ready,undefined,{timeout:20000})
  const state=await page.evaluate(()=>window.ready)
  console.log(mode,state)
  if(state.buffer[0]!==width*(mode==='encode'?1.5:1))throw Error('Unexpected resolution')
  for(const f of ['stage.ts','race.ts','road.ts','vehicle.ts','guardrail.ts','tractor.ts','sky.ts','road-624.ts','bridge-parapet.ts'])if(!modules[f])throw Error('Missing module '+f)
  const snap={prefix:'/src/',modules,signature,lens,includes:base}
  json(join(mode==='encode'?final:mode==='audit'?audit:preview,'source.json'),snap)
  let completed=0
  for(const [j,s] of selected.entries()){
   const index=s.i
   if(mode==='encode'){
    if(!process.env.FORCE&&valid(s)){console.log('SKIP',index);continue}
    const {data,poses,count,seconds,width:w,height:h}=await page.evaluate(a=>window.encodeShot(a),{index,bitrate})
    if(errors.length)throw Error(errors[0])
    if(w!==2880||h!==1620||poses.length!==s.count||count!==s.count)throw Error('Incomplete segment')
    const framing=check(s,poses)
    const bytes=Buffer.from(data,'base64')
    const p=prefix(s)
    put(p+'.h264',bytes)
    json(p+'.json',{shot:s,fingerprint:configuration(s),bytes:hash(bytes),poses,framing,seconds,w,h})
    completed+=count
    console.log(new Date().toISOString(),index,s.camera,Math.round(count/seconds)+'fps',completed,'frames',framing.length,'alerts')
   }else if(mode==='preview'){
    const rows=await page.evaluate(a=>window.preview(a),{index,fractions})
    rows.forEach((r,i)=>{put(join(preview,'s'+key(index)+'-'+i+'.jpg'),Buffer.from(r.jpg,'base64'));delete r.jpg})
    check(s,rows)
    json(join(preview,'s'+key(index)+'.json'),rows)
    if(s.chapter!==selected[j+1]?.chapter)board(s.chapter)
   }else{
    const rows=await page.evaluate(a=>window.audit(a),{index})
    check(s,rows)
    json(join(audit,'s'+key(index)+'.json'),rows)
    console.log('CHECK',index,s.camera)
   }
   if(errors.length)throw Error(errors[0])
  }
  if(signature!==hash(JSON.stringify(fingerprints()))||lens!==digest(join(dir,'camera.ts')))throw Error('Changed input files during rendering')
 }finally{await browser?.close();await server.close()}
}
function assemble(){
 const absent=plan.shots.filter(s=>!valid(s)).map(s=>s.i)
 if(absent.length)throw Error('Missing or stale cuts '+absent.join(','))
 const rows=[],summary=[]
 for(const s of plan.shots){
  const p=prefix(s),r=data(p+'.json')
  const alerts=check(s,r.poses)
  if(r.poses[0].frame!==rows.length)throw Error('Sequence gap')
  rows.push(...r.poses)
  summary.push({i:s.i,camera:s.camera,track:s.track,frames:s.count,sha256:r.bytes,seconds:r.seconds,alerts})
 }
 if(rows.length!==plan.frames||rows.some((p,i)=>p.frame!==i))throw Error('Missing poses')
 json(join(final,'poses.json'),rows)
 json(join(final,'segments.json'),summary)
 const movie=join(final,'film.mp4')
 const input='concat:'+plan.shots.map(s=>prefix(s)+'.h264').join('|')
 execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-y','-framerate',String(fps),'-f','h264','-i',input,'-map','0:v','-c:v','copy','-bsf:v','setts=ts=N*'+(1200000/fps)+':duration='+(1200000/fps)+':time_base=1/1200000','-movflags','+faststart',movie])
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,profile,width,height,avg_frame_rate,nb_frames,duration,color_range,color_space,color_primaries,bit_rate,has_b_frames,pix_fmt','-of','json',movie],{encoding:'utf8'})).streams[0]
 console.log(probe)
 json(join(final,'probe.json'),probe)
 if(+probe.nb_frames!==rows.length||probe.avg_frame_rate!==fps+'/1'||Math.abs(+probe.duration-plan.seconds)>.00001||probe.width!==1920||probe.height!==1080||probe.has_b_frames)throw Error('Container verification failed')
}
if(mode!=='join')await capture()
if(mode==='join'||(mode==='encode'&&plan.shots.every(valid)))assemble()
