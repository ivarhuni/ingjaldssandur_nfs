import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import {shellExecutable} from './shell.mjs'
import {mkdirSync,existsSync,readFileSync,writeFileSync,realpathSync,renameSync,closeSync,openSync,writeSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root=resolve(import.meta.dirname,'../..'), project='heim-film'
const out=join(root,'.studio/heim/film')
const html='scripts/heim-film/scene.html'
const plan=JSON.parse(readFileSync(join(root,'scripts',project,'cuts.json')))
const mode=process.argv[2]??'encode'
assert.ok(['encode','preview','join'].includes(mode))
const select=process.argv.slice(3)
const seconds=plan.at(-1)[0]
assert.ok(select.every(id=>plan.slice(0,-1).some(row=>row[1]===id)),'Unknown shot')
assert.ok(plan.slice(1).every(([at],index)=>at>plan[index][0] && Math.abs(60*at-Math.round(60*at))<1e-7))
assert.equal(new Set(plan.map(row=>row[1])).size,plan.length)
for(const dir of ['shots','frames','preview','build'])mkdirSync(join(out,dir),{recursive:true})
const hash=b=>createHash('sha256').update(b).digest('hex')
const stamp=i=>String(i).padStart(2,'0')+'-'+plan[i][1]
const parts=plan.slice(0,-1).map(([start,name],i)=>({i,start,name,count:Math.round(plan[i+1][0]*60)-Math.round(start*60),base:join(out,'shots',stamp(i))}))
if(mode!=='join') {
 const server=await createServer({root,publicDir:false,configFile:false,cacheDir:join(out,'cache'),
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,fs:{allow:[root,realpathSync(join(root,'node_modules/@fontsource'))]}},
  optimizeDeps:{noDiscovery:true,include:['three','three/examples/jsm/environments/RoomEnvironment.js'],entries:[html]},logLevel:'error'})
 await server.listen()
 const browser=await chromium.launch({executablePath:shellExecutable(),headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio','--disable-frame-rate-limit']})
 try{
  const page=await browser.newPage({viewport:mode==='preview'?{width:800,height:450}:{width:1920,height:1080},deviceScaleFactor:mode==='preview'?1:1.5})
  const errors=[]
  page.on('console',x=>{if(x.type()==='error'){errors.push(x.text());console.error(x.text().slice(0,580))}})
  page.on('pageerror',x=>{errors.push(x.message);console.error(x.message)})
  await page.goto(server.resolvedUrls.local[0]+html)
  await page.waitForFunction(()=>window.ready,undefined,{timeout:20000})
  const gpu=await page.evaluate(()=>window.ready)
  console.log(JSON.stringify(gpu))
  if(mode==='encode')assert.ok(gpu.buffer[0]>=1920 && gpu.buffer[1]>=1080)
  for(const shot of parts){
   const {i,base,name,count}=shot
   if(select.length && !select.includes(name))continue
   const t=Date.now()
   const result=await page.evaluate(([index,quick])=>window.renderShot(index,quick),[i,mode==='preview'])
   assert.equal(result.name,name)
   assert.deepEqual(errors,[])
   const image=Buffer.from(result.jpeg,'base64')
   assert.ok(image.length>5000)
   writeFileSync(join(out,mode==='preview'?'preview':'frames',stamp(i)+'.jpg'),image)
   if(mode==='preview')result.samples.forEach((img,j)=>writeFileSync(join(out,'preview',stamp(i)+'-'+j+'.jpg'),Buffer.from(img,'base64')))
   if(mode==='preview'&&!existsSync(base+'.h264'))writeFileSync(base+'.json',JSON.stringify({name,count,mic:result.mic}))
   if(mode==='encode'){
    assert.equal(result.count,count)
    const data=Buffer.from(result.data,'base64')
    writeFileSync(base+'.h264',data)
    writeFileSync(base+'.json',JSON.stringify({name,count,sha:hash(data),mic:result.mic}))
   }
   console.log(i,name,result.count,Date.now()-t,'ms')
  }
 }finally{await browser.close();await server.close()}
}
if(mode==='join'||(mode==='encode'&&!select.length)){
 const raw=join(out,'picture.h264'), tmp=join(out,'picture-new.mp4')
 const fd=openSync(raw,'w')
 try{
  for(const {name,count,base} of parts){
   const data=readFileSync(base+'.h264')
   const {mic,...stamp}=JSON.parse(readFileSync(base+'.json'))
   assert.deepEqual(stamp,{name,count,sha:hash(data)})
   if(name==='wrap') {
     // The next simulation step loads fresh straw. Never show that reset in the cut.
     assert.equal(mic.length,count)
     assert.ok(mic.at(-1).progress>.98 && mic.at(-1).streak===0,'retime the wrapper before the next bale')
   }
   if(name==='combo') {
     assert.equal(mic.length,count)
     assert.ok(mic.some(frame=>frame.turbo>0 && frame.magnet>0 && !frame.held),
       'the turbo should be visible while the earlier magnet is still active')
   }
   assert.equal(writeSync(fd,data),data.length)
  }
 }finally{closeSync(fd)}
 execFileSync('ffmpeg',['-v','error','-xerror','-y','-framerate','60','-f','h264','-i',raw,'-map','0:v','-c:v','copy','-bsf:v','setts=ts=N*20000:duration=20000:time_base=1/1200000','-movflags','+faststart',tmp])
 const [v]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',tmp])).streams
 assert.equal(+v.nb_frames,seconds*60);assert.equal(v.avg_frame_rate,'60/1');assert.ok(Math.abs(+v.duration-seconds)<.00001)
 assert.equal(v.width,1920);assert.equal(v.height,1080);assert.equal(v.has_b_frames,0)
 renameSync(tmp,join(out,'picture.mp4'))
 console.log(parts.length,'shots,',v.nb_frames,'frames at',v.avg_frame_rate)
}
