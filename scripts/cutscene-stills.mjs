// Frames of a cutscene in the headless shell, for looking at them in order:
//   node scripts/cutscene-stills.mjs <scene> --out DIR [--rate 2] [--times 1,2.5] [--size 1280x720] [--language en] [--ring .6]
//   node scripts/cutscene-stills.mjs <scene> --poster 12.2
// Writes <scene>-<seconds>.jpg and contact sheets of twelve. --poster writes the
// one clean frame the film house shows, src/cutscenes/frames/<scene>.jpg. Takes
// the browser from scripts/test-browser.mjs, so it never opens the desktop Chrome.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { testBrowser } from './test-browser.mjs'

const root=join(import.meta.dirname,'..')
const [id='i-fyrra',...rest]=process.argv.slice(2)
const option=(name,fallback)=>{const i=rest.indexOf('--'+name);return i<0?fallback:rest[i+1]}
const out=option('out',join(root,'.studio/stills',id)), rate=Number(option('rate','2'))
const [width,height]=option('size','1280x720').split('x').map(Number)
const poster=option('poster','')
const language=option('language','is'), ring=Number(option('ring','0')), tag=option('tag','')
await mkdir(out,{recursive:true})
const server=await createServer({root,publicDir:join(root,'public'),configFile:false,cacheDir:join(root,'.studio/stills/.vite'),
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,fs:{strict:false}},logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:['three','three/addons/environments/RoomEnvironment.js','three/addons/utils/BufferGeometryUtils.js','three/addons/geometries/RoundedBoxGeometry.js']}})
await server.listen()
const browser=await chromium.launch(testBrowser(['--mute-audio']))
let faults=0
try {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  page.on('console',m=>{if(m.type()==='error'){faults++;console.error(m.text().slice(0,900))}})
  page.on('pageerror',e=>{faults++;console.error(e.stack??e.message)})
  await page.goto(server.resolvedUrls.local[0]+'scripts/cutscene-stills/index.html')
  await page.waitForFunction(()=>window.ready,undefined,{timeout:90000})
  const total=await page.evaluate(({id,language})=>{window.language(language);return window.open(id)},{id,language})
  await page.evaluate(()=>document.fonts.ready)
  const times=poster?[]:option('times','')?option('times','').split(',').map(Number)
    :Array.from({length:Math.round(total*rate)},(_,i)=>(i+.5)/rate)
  const shots=[]
  for(const t of times) {
    await page.evaluate(async ([t,ring])=>{window.at(t,ring);await new Promise(r=>requestAnimationFrame(()=>r()))},[t,ring])
    const picture=await page.screenshot({type:'jpeg',quality:86})
    const name=id+(tag&&'-'+tag)+'-'+t.toFixed(2).padStart(5,'0')+'.jpg'
    await writeFile(join(out,name),picture)
    shots.push({t,src:'data:image/jpeg;base64,'+picture.toString('base64')})
  }
  const sheet=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1})
  if(poster) {
    await page.evaluate(async t=>{
      window.at(t)
      document.querySelector('.cutscene').style.visibility='hidden'
      await new Promise(r=>requestAnimationFrame(()=>r()))
    },Number(poster))
    const tall=Math.round(width/2.39), clip={x:0,y:Math.round((height-tall)/2),width,height:tall}
    const full='data:image/png;base64,'+(await page.screenshot({type:'png',clip})).toString('base64')
    const small=await sheet.evaluate(async src=>{
      const image=Object.assign(new Image(),{src})
      await image.decode()
      const canvas=Object.assign(document.createElement('canvas'),{width:720,height:301})
      const pen=canvas.getContext('2d')
      pen.imageSmoothingQuality='high'
      pen.drawImage(image,0,0,720,301)
      return canvas.toDataURL('image/jpeg',.84)
    },full)
    const bytes=Buffer.from(small.split(',')[1],'base64'), to=join(root,'src/cutscenes/frames',id+'.jpg')
    assert.ok(bytes.length<120000,'a frame of the film house stays small')
    await mkdir(join(root,'src/cutscenes/frames'),{recursive:true})
    await writeFile(to,bytes)
    console.log(to,bytes.length,'bytes')
  }
  // Contact sheets of twelve, in order, with the second under each frame.
  for(let i=0;i<shots.length;i+=12) {
    await sheet.setContent('<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:6px;font:13px sans-serif;color:#ccc">'+
      shots.slice(i,i+12).map(s=>`<figure style="margin:0"><img style="width:100%;display:block" src="${s.src}">${s.t.toFixed(2)} s</figure>`).join(''))
    await sheet.waitForFunction(()=>[...document.images].every(i=>i.complete))
    await writeFile(join(out,id+(tag&&'-'+tag)+'-sheet-'+(i/12+1)+'.jpg'),await sheet.locator('body').screenshot({type:'jpeg',quality:84}))
  }
  console.log(`${id}: ${shots.length} frames, ${faults} page faults, ${out}`)
} finally {
  await browser.close()
  await server.close()
}
process.exitCode=faults?1:0
