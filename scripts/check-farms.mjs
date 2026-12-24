// Run against dist/ or the offline HTML with --portable. Exercise real
// photo downloads all the way from the starting grid, then return to racing.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {checkRenderer} from './check-renderer.mjs'

const kind=process.argv.includes('--portable')?'portable':'web'
await checkRenderer('farm-photos/'+kind,async({page,out,screen,click,key,shot,profile})=>{
  await page.setViewportSize({width:1536,height:864})
  for(const [track,light,caption,prefix] of [
    ['alfadalur','sunset','Álfadalur cellar','cellar'],
    ['brekka','day','Brekka','home'],
    ['vonarland','aurora','Samkomuhúsið','hall'],
    ['brekka','rain','Brekka','rain'],
    ['astun','sunset','Ástún','astun'],
    ['hraun','rain','Hraun','hraun'],
  ]) {
    await page.evaluate(data=>localStorage.setItem('need-for-sandur.v1',JSON.stringify(data)),
      {car:'cx30',track,quality:'high',light})
    await page.reload()
    await screen('home')
    await page.evaluate(()=>document.fonts.ready)
    await click('map')
    await screen('map')
    if(track==='alfadalur') {
      await key('ArrowRight')
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')).track==='saebol-3')
      await key('ArrowLeft')
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')).track==='alfadalur')
    }
    await click('race')
    await screen('race')
    assert.equal((await profile()).track,track)
    assert.equal((await profile()).light,light)
    await key('Escape')
    await screen('pause')
    await click('photo')
    await screen('photo')
    async function save(name,number,slug) {
      await page.waitForFunction(text=>document.querySelector('[data-view]').textContent===text,name)
      const [download]=await Promise.all([page.waitForEvent('download'),click('save-photo')])
      const file=out+'/'+slug+'.jpg'
      assert.ok(download.suggestedFilename().startsWith('sandur-'+track+'-'+number+'-'))
      await download.saveAs(file)
      const bytes=await readFile(file)
      assert.ok(bytes.length>10000 && bytes.readUInt16BE(0)===0xffd8)
      console.log(light,name,bytes.length,'bytes')
    }
    await click('next-view')
    await save(caption,1,prefix)
    if(track==='astun' || track==='hraun') {
      for (let i=0;i<3;i++) await click('next-view')
      if(track==='astun') await save('The south gable',4,'astun-gable')
      else {
        await save('By the lane',4,'hraun-lane')
        await click('next-view')
        await save('The cross-wing',5,'hraun-barn')
      }
    }
    if(track==='brekka') {
      await click('prev-view')
      await click('prev-view')
      await click('prev-view')
      await save('The flock',6,prefix+'-flock')
      await key('h')
      // The flash of the last picture has to be gone.
      await page.waitForTimeout(900)
      await shot(prefix+'-still')
      await page.waitForTimeout(180)
      await shot(prefix+'-hold')
      assert.deepEqual(await readFile(out+'/'+prefix+'-still.jpg'),await readFile(out+'/'+prefix+'-hold.jpg'))
    }
    await key('Escape')
    await screen('pause')
    await click('resume')
    await screen('race')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>92)
    await page.keyboard.up('w')
    await shot(prefix+'-drive')
    assert.equal(await page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError()),0)
    await key('Escape')
    await screen('pause')
    await click('home')
    await screen('home')
  }
})
