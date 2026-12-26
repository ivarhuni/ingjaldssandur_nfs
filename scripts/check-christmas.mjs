// Run after npm run build. A family on one keyboard holds one pedal from the
// first picture to the result, and leaves and comes back on the way.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

await checkRenderer('christmas',async ({page,action,click,key,profile,screen,shot})=>{
  const version=process.argv.includes('--portable')?'portable':'web'
  const snap=name=>shot(version+'-'+name)
  const hud=page.locator('.christmas-hud')
  const journal=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')))
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.valley.v1'))?.records)
  const phase=name=>page.waitForFunction(name=>document.querySelector('.christmas-hud')?.dataset.phase===name,name)
  const language=async()=>{
    await Promise.all([page.waitForEvent('load'),click('language')])
    await screen('home')
  }
  const atlas=async(first=false)=>{
    await click('story',2)
    await screen('story-setup')
    if(first)await click('story-joi')
    assert.equal(await page.locator('.seat-role').count(),2)
    assert.equal(await action('story-joi').getAttribute('aria-pressed'),'true')
    await click('story-continue')
    await screen('shelf')
  }
  const pause=async()=>{
    await key('Escape')
    await screen('field-pause')
    // The wrapper has no size of its own: ask for what a child would see.
    assert.equal(await hud.locator('.glass-strip').isVisible(),false)
  }
  const reached=(name,max=180000)=>page.waitForFunction(name=>{
    const save=JSON.parse(localStorage.getItem('sandur.story.christmas.v1'))
    return save.active?.phase===name
  },name,{timeout:max})

  await page.setViewportSize({width:928,height:522})
  await language()
  await atlas(true)
  const saved=await profile()
  await click('atlas-christmas')
  await phase('intro')
  const gpu=await page.evaluate(()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
  })
  if(process.env.SANDUR_BROWSER!=='chrome' && process.platform==='darwin')assert.match(gpu,/Metal/)
  console.log('Christmas renderer',gpu)
  await snap('intro')
  assert.equal(await hud.locator('button').count(),0,'no line waits for a button')
  // Either seat's pedal drives.
  await page.keyboard.down('ArrowUp')
  await phase('drive')
  await reached('game')
  await page.keyboard.up('ArrowUp')
  await snap('house')
  await pause()
  const left=(await journal()).active
  assert.equal(left.leg,0)
  await click('story-menu')
  await screen('shelf')
  await page.reload()
  await screen('home')
  await language()
  await atlas()
  await click('atlas-christmas')
  await phase('game')
  assert.deepEqual((await journal()).active,left)
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')).active?.leg===1)
    await snap('next-leg')
    await screen('field-finish')
  } finally {await page.keyboard.up('w')}
  const finished=await journal()
  assert.equal(finished.active,null)
  assert.equal(finished.completed,1)
  assert.equal((await records()).christmas,finished.best)
  assert.deepEqual(await profile(),saved,'story changed a garage or race setting')
  await snap('result')
  console.log('Christmas pair, held pedal, leaving and coming back, and the end passed',version)
},{confirmDriver:true,uncapped:true})
