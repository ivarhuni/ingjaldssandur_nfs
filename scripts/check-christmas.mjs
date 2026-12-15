// Run after npm run build. Play the four stops through the same menu, seats,
// save slots, controls and animation clock as a family sharing a keyboard.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

await checkRenderer('christmas',async ({page,action,click,key,profile,screen,shot})=>{
  const version=process.argv.includes('--portable')?'portable':'web'
  const snap=name=>shot(version+'-'+name)
  const hud=page.locator('.christmas-hud')
  const game=page.locator('.christmas-game')
  const journal=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')))
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.valley.v1'))?.records)
  const phase=name=>page.waitForFunction(name=>document.querySelector('.christmas-hud')?.dataset.phase===name,name)
  const language=async()=>{
    await Promise.all([page.waitForEvent('load'),click('language')])
    await screen('home')
  }
  const atlas=async(first=false)=>{
    await click('story')
    await screen('story-setup')
    if(first) {
      await click('story-pair')
      await click('story-joi')
    }
    assert.equal(await action('story-pair').getAttribute('aria-pressed'),'true')
    assert.equal(await action('story-joi').getAttribute('aria-pressed'),'true')
    await click('story-continue')
    await screen('story-atlas')
  }
  const pause=async()=>{
    await key('Escape')
    await screen('field-pause')
    assert.equal(await hud.isVisible(),false)
    assert.equal(await game.isVisible(),false)
  }
  async function dialogue(name) {
    await phase(name)
    for(let i=0;await hud.getAttribute('data-phase')===name;i++) {
      assert.ok(i<20,'too many lines')
      const words=await hud.locator('[data-words]').textContent()
      assert.ok(words)
      assert.doesNotMatch(await hud.locator('[data-name]').textContent(),/Aron Máni|Jói Afi/)
      if(!i)await click('christmas-advance')
      else await key('Enter')
      await page.waitForFunction(({words,name})=>{
        const h=document.querySelector('.christmas-hud')
        return document.body.dataset.screen!=='field' || h?.dataset.phase!==name ||
          h.querySelector('[data-words]').textContent!==words
      },{words,name})
      if(await page.locator('body').getAttribute('data-screen')!=='field')break
    }
    if(name==='intro')await phase('drive')
    else await screen('field-finish')
  }
  async function drive(firstStar=false,swapped=false) {
    await phase('drive')
    const throttle=swapped?'ArrowUp':'w'
    const boost=swapped?'ShiftLeft':'ShiftRight'
    await page.keyboard.down(throttle)
    await page.keyboard.down(boost)
    try {
      if(firstStar) {
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')).active.bonus>0)
      } else await game.waitFor({timeout:120000})
    } finally {
      await page.keyboard.up(boost)
      await page.keyboard.up(throttle)
    }
  }
  async function play(leg,round) {
    await page.waitForFunction(({leg,round})=>{
      const g=document.querySelector('.christmas-game')
      return g?.dataset.stop===String(leg) && ['wait','ready'].includes(g.dataset.cue) &&
        g.querySelectorAll('.christmas-count .lit').length===round
    },{leg,round})
    if(round===0)await game.locator('.christmas-tap').click()
    else await key('Enter')
    await page.waitForFunction(({leg,round})=>{
      const save=JSON.parse(localStorage.getItem('sandur.story.christmas.v1'))
      return save.active?.leg!==leg || save.active.earned===round+1
    },{leg,round})
  }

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
  if(process.env.SANDUR_HEADLESS_SHELL==='1' && process.platform==='darwin')assert.match(gpu,/Metal/)
  console.log('Christmas renderer',gpu)
  await snap('intro')
  await dialogue('intro')
  await pause()
  await click('story-retry')
  await dialogue('intro')
  await pause()
  await click('story-swap')
  await screen('field')
  await drive(true,true)
  await pause()
  const first=(await journal()).active
  assert.equal(first.leg,0)
  assert.equal(first.phase,'drive')
  assert.ok(first.target>0 && first.bonus>0)
  await click('story-swap')
  await screen('field')
  await pause()
  await click('story-menu')
  await screen('story-atlas')
  await click('atlas-christmas')
  await phase('drive')
  assert.deepEqual((await journal()).active,first)
  await key('r')
  await snap('resume')
  for(let leg=0;leg<4;leg++) {
    await drive()
    await phase('game')
    const arrived=(await journal()).active
    assert.equal(arrived.leg,leg)
    assert.equal(arrived.earned,0)
    assert.equal(arrived.seed,first.seed)
    assert.equal(await game.getAttribute('data-stop'),String(leg))
    await snap('game-'+leg)
    for(let round=0;round<8;round++) {
      await play(leg,round)
      if(leg===1 && round===2) {
        await pause()
        await click('field-resume')
        await screen('field')
        await game.waitFor()
        await pause()
        const halfway=(await journal()).active
        assert.equal(halfway.earned,3)
        await click('story-menu')
        await screen('story-atlas')
        assert.equal(await game.count(),0)
        await page.reload()
        await screen('home')
        await language()
        await atlas()
        await click('atlas-christmas')
        await game.waitFor()
        assert.deepEqual((await journal()).active,halfway)
        assert.equal(await game.locator('.christmas-count .lit').count(),3)
        await snap('game-resumed')
      }
    }
    await game.waitFor({state:'detached'})
    console.log('Christmas stop',leg+1,'complete, stars',arrived.bonus)
  }
  await phase('finale')
  await page.waitForFunction(()=>document.querySelectorAll('.christmas-light.lit').length===4)
  await snap('festival')
  const finished=await journal()
  assert.equal(finished.active,null)
  assert.equal(finished.completed,1)
  assert.ok(finished.best>400)
  await dialogue('finale')
  await page.locator('.christmas-result').waitFor()
  const [score,stars]=(await page.locator('.christmas-score b').allTextContents()).map(Number)
  assert.equal(score,400+10*stars)
  assert.equal(score,finished.best)
  assert.equal((await records()).christmas,score)
  assert.deepEqual(await profile(),saved,'story changed a garage or race setting')
  await snap('result')
  await click('christmas-again')
  await dialogue('intro')
  const again=(await journal()).active
  assert.equal(again.leg,0)
  assert.equal(again.target,0)
  assert.equal(again.bonus,0)
  assert.equal((await journal()).best,score)
  await pause()
  await click('story-menu')
  await screen('story-atlas')
  assert.equal(await hud.count(),0)
  assert.equal(await game.count(),0)
  console.log('Christmas pair, role swap, retry, road and minigame checkpoints, language switch, festival and replay passed',version)
},{confirmDriver:true,uncapped:true})
