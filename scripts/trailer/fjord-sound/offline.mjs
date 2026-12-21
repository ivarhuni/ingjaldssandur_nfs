import {chromium} from 'playwright-core'
import {testBrowser} from '../../test-browser.mjs'
import {build} from 'esbuild'
import fs from 'node:fs'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const dir=import.meta.dirname, film=join(dir,'../fjord-film')
export const json=name=>JSON.parse(fs.readFileSync(name+'.json'))
export const sha=data=>createHash('sha256').update(data).digest('hex')
export const digest=name=>sha(fs.readFileSync(name))
export const write=(k,data)=>fs.writeFileSync(k+'.json',JSON.stringify(data,null,2))
export async function offline(file,callback){
 const bundle=await build({entryPoints:[join(dir,file)],write:false,platform:'browser',bundle:true,format:'iife',plugins:[
   {name:'offline-only',setup(b){
    b.onLoad({filter:/\/src\/audio\.ts$/},a=>({loader:'ts',resolveDir:dirname(a.path),contents:fs.readFileSync(a.path,'utf8')+'\nexport {Studio,motors}\nexport {exhaust} from "./motors"'}))
   }}
 ]})
 const browser=await chromium.launch(testBrowser([
  '--mute-audio','--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-background-networking',
  '--disable-software-rasterizer','--disable-accelerated-video-decode','--disable-features=Vulkan','--use-gl=disabled'
 ]))
 try{
  const chrome=await browser.newBrowserCDPSession()
  const {gpu}=await chrome.send('SystemInfo.getInfo')
  write('cpu',gpu.featureStatus)
  const page=await browser.newPage()
  await page.context().setOffline(true)
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await callback(page,sha(bundle.outputFiles[0].contents))
 }finally{await browser.close()}
}
export async function saveBuffers(page,key,{n,channels,db}){
 const step=Math.max(1,Math.floor(1750000/n))
 const tmp=key+'.part',fd=fs.openSync(tmp,'w')
 let bytes=0
 for(let c=0;c<channels;c+=step){
   const count=Math.min(channels-c,step)
   const buf=db&&db.slice(c,c+count).every(x=>x==null)?Buffer.alloc(count*n*4):
     Buffer.from(await page.evaluate(([f,k])=>window.pull(f,k),[c,count]),'base64')
   assert.equal(buf.byteLength,count*n*4)
   bytes+=fs.writeSync(fd,buf)
 }
 fs.closeSync(fd)
 assert.equal(bytes,n*channels*4)
 fs.renameSync(tmp,key+'.f32')
 await page.evaluate(()=>{window.audio=undefined})
}
