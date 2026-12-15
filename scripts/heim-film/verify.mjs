// Ensure every chapter decodes offline. A high, stable correlation on both
// channels catches a splice, tempo change or scene restart in the AAC encode.
import { chromium } from 'playwright-core'
import { shellExecutable } from './shell.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const score=process.argv[2]
assert(score,'Supply the local stereo recording used for the film')
const dir=resolve(process.argv[3]??resolve(import.meta.dirname,'../../.studio/heim/film'))
const chapters=JSON.parse(readFileSync(new URL('chapters.json',import.meta.url)))
const duration=5510/60
function pcm(file){
  const raw=execFileSync('ffmpeg',['-v','error','-nostdin','-xerror','-t',String(duration),'-i',file,'-map','0:a:0','-vn','-af','aresample=48000:filter_size=64:cutoff=0.97','-f','f32le','-'],{maxBuffer:40*1024*1024})
  return new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
}
const recording=pcm(score)
const browser=await chromium.launch({executablePath:shellExecutable(),headless:true,args:['--mute-audio']})
try{
  for(const label of ['heim-git.mp4','heim.mp4']){
    const path=resolve(dir,label),data=pcm(path)
    let worst=1,music=0,film=0,cross=0
    for(let i=0;i<90*48000*2;i++){
      music+=recording[i]**2
      film+=data[i]**2
      cross+=recording[i]*data[i]
      if((i+1)%96000===0){
        const corr=cross/Math.sqrt(film*music)
        assert(Number.isFinite(corr)&&corr>.78,'Check recording alignment at second '+Math.floor(i/96000)+', correlation '+corr)
        worst=Math.min(worst,corr)
        music=film=cross=0
      }
    }
    const page=await browser.newPage({offline:true,viewport:{width:640,height:360}})
    await page.goto(pathToFileURL(path).href)
    const info=await page.evaluate(async marks=>{
      const v=document.querySelector('video')
      if(!v)throw Error('No video in local media document')
      v.muted=true
      v.pause()
      for(const [s,title] of marks){
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Seek failed for '+title)),6000)
          v.addEventListener('seeked',()=>{clearTimeout(timer);resolve()},{once:true})
          v.currentTime=s+.24
        })
        if(Math.abs(v.currentTime-s-.24)>.025||v.error)throw Error('Invalid seek for '+title)
      }
      return [v.videoWidth,v.videoHeight,v.duration]
    },chapters)
    assert.deepEqual(info.slice(0,2),[1920,1080])
    assert(Math.abs(info[2]-duration)<.003)
    console.log(label,chapters.length,'offline chapter seeks. Lowest one-second music correlation',worst.toFixed(4))
    await page.close()
  }
}finally{await browser.close()}
