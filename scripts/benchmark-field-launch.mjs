// One fresh desktop process and profile per sample. Measure from the actual
// Play click to the first animation callback after the field setup runs.
// OS and driver caches can persist across launches, so alternate build order.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron } from 'playwright-core'
import { rowOf } from './menu-rows.mjs'

const option=name=>process.argv.find(arg=>arg.startsWith('--'+name+'='))?.slice(name.length+3)
const count=Number(option('runs')??2)
assert.ok(Number.isSafeInteger(count)&&count>0,'Expected a positive number of runs')
const current=resolve(process.platform==='darwin'
  ? 'release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur'
  : 'release/need-for-sandur-win32-x64/need-for-sandur.exe')
const baseline=option('baseline')
const builds=baseline?[['baseline',resolve(baseline)],['current',current]]:[['current',current]]
const cases=[
  ['day','cx30',false],['rain','cx30',false],
  ['sunset','massey',true],['rain','cx30',true]
]

async function launch(executablePath,light,car,winter){
  const profile=await mkdtemp(join(tmpdir(),'sandur-launch-'))
  let app
  try {
    app=await _electron.launch({executablePath,args:['--user-data-dir='+profile,'--mute-audio'],
      env:{...process.env,SANDUR_BACKGROUND_TEST:'1'}})
    const page=await app.firstWindow()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const home=()=>page.waitForSelector('body[data-screen="home"]')
    const click=id=>page.locator(rowOf(id)).first().click()
    await home()
    await page.evaluate(settings=>{
      localStorage.setItem('need-for-sandur.v1',JSON.stringify(settings))
      sessionStorage.setItem('sandur.plate-seed','624')
      sessionStorage.setItem('sandur.driver-ready','1')
      sessionStorage.setItem('sandur.arrived','1')
    },{light,roamLight:light,car,winter,quality:'auto'})
    await page.reload()
    await home()
    await page.evaluate(()=>document.fonts.ready)
    await click('roam')
    await page.evaluate(()=>{
      window.fieldLaunch=new Promise(resolve=>{
        document.querySelector('[data-act="play-field"]').addEventListener('click',()=>{
          const start=performance.now()
          let opening,previous
          const intervals=[]
          function sample(t){
            if(document.body.dataset.screen==='field'){
              if(opening===undefined) opening=Math.round(performance.now()-start)
              else intervals.push(t-previous)
              previous=t
              if(intervals.length===120){
                const canvas=document.querySelector('#scene canvas')
                resolve({openingMs:opening,viewport:[canvas.width,canvas.height],
                  first120MaxMs:+Math.max(...intervals).toFixed(1),over20:intervals.filter(x=>x>20).length})
                return
              }
            }
            requestAnimationFrame(sample)
          }
          requestAnimationFrame(sample)
        },{capture:true,once:true})
      })
    })
    await click('play-field')
    await page.waitForSelector('body[data-screen="field"]')
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    const result=await page.evaluate(()=>Promise.race([
      window.fieldLaunch,new Promise((_,reject)=>setTimeout(()=>reject(Error('Field stopped drawing')),15000))
    ]))
    assert.deepEqual(errors,[])
    return result
  } finally {
    await app?.close()
    await rm(profile,{recursive:true,force:true})
  }
}

for(let run=1;run<=count;run++) {
  for(const [light,car,winter] of cases) {
    for(const [build,file] of run%2?builds:[...builds].reverse()){
      const sample=await launch(file,light,car,winter)
      console.log(JSON.stringify({run,build,light,car,winter,...sample}))
    }
  }
}
