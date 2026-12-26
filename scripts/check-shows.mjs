// Run against dist/ or the offline HTML with --portable. The shows round a
// race, which every other check leaves out: the arrival and the button that
// skips it, the photo mode from a pause, the finish, the replay and a picture
// of it, and the results after all that. Takes a whole race.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {checkRenderer} from './check-renderer.mjs'

const kind=process.argv.includes('--portable')?'portable':'web'
await checkRenderer('shows/'+kind,async({page,out,screen,click,key,shot})=>{
  await page.setViewportSize({width:1280,height:720})
  await page.evaluate(()=>{
    sessionStorage.setItem('sandur.shows','1')
    localStorage.setItem('need-for-sandur.v1',JSON.stringify({car:'cx30',track:'brekka',quality:'high',light:'day',assist:true}))
  })
  await page.reload()
  await screen('home')
  await page.evaluate(()=>document.fonts.ready)
  const showing=(name,timeout=60000)=>page.waitForFunction(name=>document.body.dataset.show===name,name,{timeout})
  // The game reads a key on its next frame, and a frame on High takes its time.
  const tool=async(button,name)=>{
    if(button) await key(button)
    await page.waitForFunction(name=>document.querySelector('.photo-tools .on')?.dataset.photo===name,name,{timeout:10000})
  }
  const frames=n=>page.evaluate(async n=>{for(let i=0;i<n;i++) await new Promise(requestAnimationFrame)},n)
  const lit=()=>page.waitForFunction(()=>!document.querySelector('.photo-iris.shut'),null,{timeout:60000})
  async function picture(name) {
    const [download]=await Promise.all([page.waitForEvent('download'),key('Enter')])
    assert.match(download.suggestedFilename(),/^sandur-brekka-\d+-[a-z0-9]+\.jpg$/)
    await download.saveAs(out+'/'+name+'.jpg')
    const bytes=await readFile(out+'/'+name+'.jpg')
    assert.ok(bytes.length>50000 && bytes.readUInt16BE(0)===0xffd8)
    await page.waitForSelector('.photo-prints .kept')
  }

  await click('race')
  await showing('arrival')
  // The display clock runs eight times too fast here: a show is over soon.
  await shot('arrival')
  await key('Enter')
  await page.waitForFunction(()=>!document.body.dataset.show,null,{timeout:4000})
  await screen('race')
  console.log('Arrival and its skip passed')

  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>60)
  await page.keyboard.up('w')
  await key('Escape')
  await screen('pause')
  await click('photo')
  await screen('photo')
  assert.equal(await page.locator('.photo-tools .on').getAttribute('data-photo'),'light')
  await key('ArrowUp')
  await page.waitForSelector('.photo-iris.shut')
  await lit()
  // Another side of the car, another lens, and a frame round it.
  await key('e')
  await tool('ArrowRight','lens')
  await key('ArrowUp')
  await frames(3)
  await tool('ArrowLeft','light')
  await tool('ArrowLeft','paper')
  await key('ArrowUp')
  await page.waitForTimeout(900)
  await picture('sunset')
  await shot('photo')
  await key('Escape')
  await lit()
  await screen('pause')
  await click('resume')
  await screen('race')
  console.log('Photo mode in another light passed')

  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await showing('finale',420000)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await shot('finish')
  await screen('finish')
  await page.waitForFunction(()=>!document.body.dataset.show,null,{timeout:30000})
  await page.waitForTimeout(2500)
  await shot('results')
  await click('replay')
  await showing('replay')
  // Between two moments there is nothing to take a picture of.
  for(let i=0;i<60 && await page.evaluate(()=>document.body.dataset.show)!=='photo';i++) {
    await key('c')
    await page.waitForTimeout(150)
  }
  await showing('photo')
  await page.waitForTimeout(600)
  await picture('replay')
  await shot('replay-photo')
  await key('Escape')
  await showing('replay')
  await key('Escape')
  await page.waitForFunction(()=>!document.body.dataset.show,null,{timeout:10000})
  await screen('finish')
  await page.waitForTimeout(800)
  await shot('returned')
  await click('restart')
  await screen('race')
  console.log('Finish, replay, its photograph and the next race passed')
})
