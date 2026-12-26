// Use only UI controls and the WebGL public API. On High the rain falls in
// shells of air (wet-air.ts), and its instanced draw is the drops that burst
// where they land. The other tiers draw every drop as a quad, and how many
// changes with the settings. No picture may hold both rains.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const prefix = process.argv.includes('--portable')?'portable':'web'
await checkRenderer('rain',async({page,click,screen,action,key,shot,profile})=>{
  const photo = name=>shot(prefix+'-'+name)
  await page.addInitScript(()=>{
    const proto=WebGL2RenderingContext.prototype
    const draw=proto.drawElementsInstanced
    window.drops=[]
    const rains=[4848,7168,5376,3584,1792,1280,640]
    proto.drawElementsInstanced=function(...args) {
      if(args[1]===6 && rains.includes(args[4])) window.drops.push(args[4])
      return draw.apply(this,args)
    }
  })
  const high=4848
  const check=async(label,n,photoAction)=>{
    // Photo mode draws only while the lens moves. Arm the counter while the
    // scene is still, and wait until the lens has come to rest again.
    if(photoAction) {
      await page.evaluate(()=>{window.drops=[]})
      await click(photoAction)
      await screen('photo')
    }
    const result=await page.evaluate(async still=>{
      if(!still)window.drops=[]
      let quiet=0
      for(let i=0,seen=0;i<(still?240:5) && quiet<8;i++) {
        await new Promise(requestAnimationFrame)
        quiet=still && seen && window.drops.length===seen ? quiet+1 : 0
        seen=window.drops.length
      }
      const gl=document.querySelector('#scene canvas').getContext('webgl2')
      return {quiet,error:gl.getError(),drops:window.drops.slice(),speed:document.querySelector('[data-speed]')?.textContent}
    },Boolean(photoAction))
    assert.equal(result.error,0)
    assert.deepEqual([...new Set(result.drops)],n?[n]:[],label)
    if(photoAction)assert.equal(result.quiet,8,'A photo that stands still is drawn again at '+label)
    console.log(label,n,result.speed)
    await photo(label)
  }
  const drive=async()=>{
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>100)
  }
  const pause=async()=>{
    await key('Escape')
    await screen('pause')
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }
  const leave=async()=>{
    await pause()
    await click('home')
    await screen('home')
  }
  const start=async()=>{
    await click('race')
    await screen('race')
  }
  await page.reload()
  await screen('home')
  await click('map')
  await screen('map')
  await page.evaluate(()=>document.fonts.ready)
  const sky=action('light')
  const previous=()=>sky.locator('[data-delta="-1"]').click()
  await photo('aurora')
  await previous()
  assert.equal((await profile()).light,'rain')
  await key('ArrowRight')
  await page.waitForFunction(()=>document.querySelector('.sky-aurora'))
  assert.equal((await profile()).light,'aurora')
  await key('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('.sky-rain'))
  assert.match(await sky.innerText(),/rain/i)
  await photo('map')
  await start()
  await check('grid',high)
  await drive()
  await check('race',high)
  await key('c')
  await check('wide',high)
  await key('c')
  await check('bumper',high)
  await key('c')
  await pause()
  await check('photo',high,'photo')
  await check('farm',high,'next-view')
  await key('Escape')
  await screen('pause')
  for(const [setting,n] of [['motion',high],['legacy',640],['motion',1792],['medium',3584]]) {
    if(setting==='legacy') {
      // Restore a saved Performance profile. The new Low preset retains
      // all the drops of the previous Auto setting.
      await page.evaluate(profile=>localStorage.setItem('need-for-sandur.v1',
        JSON.stringify({...profile,quality:'performance'})),await profile())
      await page.reload()
      await screen('home')
      await start()
    } else {
      await click('settings')
      if(setting==='medium') {
        await click('quality')
        await page.locator('.graphics-preset [data-tier="medium"]').click()
        await click('back')
      } else await click(setting)
      await click('back')
      await click('resume')
      await screen('race')
    }
    await check('drops-'+n,n)
    await pause()
  }
  await click('restart')
  await screen('race')
  // Retry keeps the old event's particle pool. The next launch uses Medium.
  await check('restart',3584)
  await leave()
  await page.setViewportSize({width:884,height:520})
  await click('trial')
  await screen('trial')
  await photo('sunset')
  await click('light')
  await photo('daylight')
  await click('light')
  await photo('descent')
  await start()
  await drive()
  await check('pass',5376)
  await leave()
  await click('map')
  await previous()
  assert.equal((await profile()).light,'day')
  assert.equal((await profile()).trialLight,'rain')
  await start()
  await check('clear',0)
  await leave()
  await page.reload()
  await screen('home')
  await click('trial')
  await screen('trial')
  assert.match(await sky.innerText(),/rain/i)
  await start()
  await check('reload',5376)
  await leave()
})
