// Render the Brekka title stills: node scripts/title-stills/render.mjs <shots.json> <out-dir> [id ...]
// Each shot is a Request from scene.ts plus an id; a shot with `frames` runs
// scene.ts's bench (build and frame cost) instead and writes only <id>.json. Hold the GPU lock first
// (.studio/t3/briefs/common.md); this script never takes it itself.
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import {shellExecutable} from '../heim-film/shell.mjs'
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'

const root=resolve(import.meta.dirname,'../..')
const html='scripts/title-stills/scene.html'
const [plan,out,...select]=process.argv.slice(2)
assert.ok(plan && out,'usage: render.mjs <shots.json> <out-dir> [id ...]')
const shots=JSON.parse(readFileSync(plan,'utf8')).filter(s=>!select.length||select.includes(s.id))
assert.ok(shots.length,'No shot selected')
mkdirSync(out,{recursive:true})
const server=await createServer({root,publicDir:false,configFile:false,cacheDir:join(root,'.studio/title-stills/cache'),
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,fs:{allow:[root,realpathSync(join(root,'node_modules/@fontsource'))]}},
  optimizeDeps:{noDiscovery:true,include:['three','three/examples/jsm/environments/RoomEnvironment.js'],entries:[html]},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({executablePath:shellExecutable(),headless:true,
  args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio','--disable-frame-rate-limit']})
try{
  // One page per size, so the stage canvas matches the still.
  let page, size=''
  const errors=[]
  for(const shot of shots){
    const key=shot.width+'x'+shot.height
    if(key!==size){
      await page?.close()
      page=await browser.newPage({viewport:{width:shot.width,height:shot.height},deviceScaleFactor:1})
      page.on('console',x=>{if(x.type()==='error'){errors.push(x.text());console.error(x.text().slice(0,580))}})
      page.on('pageerror',x=>{errors.push(x.message);console.error(x.message)})
      await page.goto(server.resolvedUrls.local[0]+html)
      await page.waitForFunction(()=>window.ready,undefined,{timeout:60000})
      console.log(JSON.stringify(await page.evaluate(()=>window.ready)))
      size=key
    }
    const t=Date.now()
    const {id,...request}=shot
    if(request.frames){
      const cost=await page.evaluate(r=>window.bench(r),request)
      assert.deepEqual(errors,[])
      writeFileSync(join(out,id+'.json'),JSON.stringify({id,request,...cost},null,1))
      console.log(id,JSON.stringify(cost))
      continue
    }
    const result=await page.evaluate(r=>window.still(r),request)
    assert.deepEqual(errors,[])
    for(const [layer,data] of Object.entries(result.shots)){
      const bytes=Buffer.from(data.split(',')[1],'base64')
      assert.ok(bytes.length>5000)
      writeFileSync(join(out,id+'-'+layer+'.png'),bytes)
    }
    delete result.shots
    writeFileSync(join(out,id+'.json'),JSON.stringify({id,request,...result},null,1))
    console.log(id,JSON.stringify(result.screen),result.buffer.join('x'),Date.now()-t,'ms')
  }
}finally{await browser.close();await server.close()}
