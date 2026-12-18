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
    await click('story',2)
    await screen('story-setup')
    if(first)await click('story-joi')
    assert.equal(await page.locator('.seat-role').count(),2)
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
  // carry keeps both seats' pedals down into the stop: the driver's, as a
  // parent who never lets go, and the helper's, as the child holding go.
  async function drive(firstStar=false,swapped=false,carry=false) {
    await phase('drive')
    const throttle=swapped?'ArrowUp':'w'
    const boost=swapped?'ShiftLeft':'ShiftRight'
    const helperPedal=swapped?'w':'ArrowUp'
    await page.keyboard.down(throttle)
    await page.keyboard.down(boost)
    if(carry)await page.keyboard.down(helperPedal)
    let arrived=false
    try {
      if(firstStar) {
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')).active.bonus>0)
      } else await game.waitFor({timeout:120000})
      arrived=true
    } finally {
      await page.keyboard.up(boost)
      if(!carry || !arrived) {
        await page.keyboard.up(throttle)
        if(carry)await page.keyboard.up(helperPedal)
      }
    }
  }
  // Frames of the patched display clock: each one is a tenth of a second of play.
  const frames=n=>page.evaluate(n=>new Promise(done=>{
    let left=n
    const next=()=>--left>0?requestAnimationFrame(next):done()
    requestAnimationFrame(next)
  }),n)
  // The keys the cue shows, its words, and the look of the bar, the main
  // key and the finger.
  const cueShown=()=>page.evaluate(()=>{
    const g=document.querySelector('.christmas-game')
    const pad=g.querySelector('.christmas-pad:not([data-other])')
    return {cue:g.dataset.cue,text:g.querySelector('.christmas-action').textContent,
      keys:[...g.querySelectorAll('.christmas-pad:not([hidden]) kbd')].map(k=>k.textContent),
      bar:getComputedStyle(g.querySelector('.christmas-tap'),'::before').backgroundColor,
      key:getComputedStyle(pad).backgroundColor+' '+getComputedStyle(pad).translate,
      finger:getComputedStyle(g.querySelector('.christmas-finger')).rotate}
  })
  // Two seats, go only. Both pedals carried in from the road play nothing
  // and the picture asks each to be let go, naming the keys still held: the
  // grown-up lets go of W first, then the child of ↑. Then both seats press
  // go and hold it, and held go alone fills every round. No other key.
  async function pairHold(leg) {
    let asking
    try {
      await page.waitForFunction(()=>document.querySelector('.christmas-game')?.dataset.cue==='release')
      await frames(30)
      asking=await cueShown()
      assert.equal(asking.cue,'release','the carried pedals still ask for a release')
      assert.deepEqual(asking.keys,['W','↑'],'the cue names both carried keys')
      assert.match(asking.text,/both|báðum/)
      assert.equal(await game.getAttribute('data-slot'),'0','a carried pedal plays nothing')
      assert.equal((await journal()).active.earned,0)
      await snap('pair-release')
      await page.keyboard.up('w')
      await frames(5)
      const child=await cueShown()
      assert.equal(child.cue,'release','the child still carries go')
      assert.deepEqual(child.keys,['↑'],'the cue names the key still held, never the driver\'s')
      assert.match(child.text,/↑/)
      await snap('pair-release-helper')
    } finally {
      await page.keyboard.up('w')
      await page.keyboard.up('ArrowUp')
    }
    await page.waitForFunction(()=>document.querySelector('.christmas-game')?.dataset.cue!=='release')
    // Without its words the release still looks unlike the job prompt.
    const prompt=await cueShown()
    assert.notEqual(asking.bar,prompt.bar,'the release bar has its own colour')
    assert.notEqual(asking.key,prompt.key,'the released key is raised and outlined')
    assert.notEqual(asking.finger,prompt.finger,'the finger is off the key')
    assert.notDeepEqual(prompt.keys,['W','↑'])
    await page.keyboard.down('w')
    await page.keyboard.down('ArrowUp')
    try {
      // Let go once the last round is won: the finished picture then waits
      // for an encore press that held go never gives, and the stop ends.
      await page.waitForFunction(leg=>{
        const active=JSON.parse(localStorage.getItem('sandur.story.christmas.v1')).active
        return active?.leg!==leg || active.earned===3
      },leg,{timeout:120000})
    } finally {
      await page.keyboard.up('ArrowUp')
      await page.keyboard.up('w')
    }
    console.log('Christmas pair hold stop',leg+1,'won by two held pedals')
  }
  // A light and a voice take a press each, one press on the swing drops a run
  // of presents and three presses fill the lantern. The slot mark carries the
  // lantern's fill, so every press shows up there. The choir is conducted
  // with the horn (Kvitta: R on the WASD seat).
  async function play(leg,round) {
    await page.waitForFunction(({leg,round})=>{
      const g=document.querySelector('.christmas-game')
      return g?.dataset.stop===String(leg) && ['wait','ready'].includes(g.dataset.cue) &&
        g.querySelectorAll('.christmas-count .lit').length===round
    },{leg,round})
    // The display clock runs fast, so a whole celebration can pass inside one
    // frame: wait on the filled slot count and the save, never on the cue.
    const state=()=>page.evaluate(({leg,round})=>{
      const save=JSON.parse(localStorage.getItem('sandur.story.christmas.v1'))
      const g=document.querySelector('.christmas-game')
      return {done:save.active?.leg!==leg || save.active.earned===round+1,slot:g?.dataset.slot,cue:g?.dataset.cue}
    },{leg,round})
    for(let press=0;!(await state()).done;press++) {
      assert.ok(press<6,'a round takes at most three presses')
      const {slot}=await state()
      if(round===0 && press===0)await game.locator('.christmas-tap').click()
      else await key(leg===2?'r':'Enter')
      await page.waitForFunction(({leg,round,slot})=>{
        const save=JSON.parse(localStorage.getItem('sandur.story.christmas.v1'))
        const g=document.querySelector('.christmas-game')
        return save.active?.leg!==leg || save.active.earned===round+1 ||
          g?.dataset.slot!==slot && ['wait','ready'].includes(g?.dataset.cue)
      },{leg,round,slot})
    }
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
  if(process.env.SANDUR_BROWSER!=='chrome' && process.platform==='darwin')assert.match(gpu,/Metal/)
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
  // The car still rolls on from the star run between the resume and this
  // pause, a few frames or many under load, and can pass the next road
  // checkpoint. The swap keeps the drive (same leg, seed and phase, never
  // behind the first pause); the menu round trip restores this pause's save.
  const left=(await journal()).active
  assert.equal(left.leg,first.leg)
  assert.equal(left.seed,first.seed)
  assert.equal(left.phase,'drive')
  assert.equal(left.earned,0)
  assert.ok(left.target>=first.target && left.bonus>=first.bonus,'the swap kept the drive')
  if(left.target!==first.target)console.log('Christmas car rolled on through the swap, target',first.target,'to',left.target)
  await click('story-menu')
  await screen('story-atlas')
  await click('atlas-christmas')
  await phase('drive')
  assert.deepEqual((await journal()).active,left)
  await key('r')
  await snap('resume')
  for(let leg=0;leg<4;leg++) {
    await drive(false,false,leg===0)
    await phase('game')
    const arrived=(await journal()).active
    assert.equal(arrived.leg,leg)
    assert.equal(arrived.earned,0)
    assert.equal(arrived.seed,first.seed)
    assert.equal(await game.getAttribute('data-stop'),String(leg))
    await snap('game-'+leg)
    if(leg===0)await pairHold(leg)
    else for(let round=0;round<3;round++) {
      await play(leg,round)
      if(leg===1 && round===1) {
        await pause()
        await click('field-resume')
        await screen('field')
        await game.waitFor()
        await pause()
        const halfway=(await journal()).active
        assert.equal(halfway.earned,2)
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
        assert.equal(await game.locator('.christmas-count .lit').count(),2)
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
  // Solo, go held from the road and never released: the floor plays the
  // whole first stop and the family drives on, with no other key pressed.
  await key('Escape')
  await screen('story-setup')
  await key('Escape')
  await screen('players')
  await action('players-1').click()
  await screen('story-setup')
  await click('story-continue')
  await screen('story-atlas')
  await click('atlas-christmas')
  await phase('drive')
  assert.equal((await journal()).active.leg,0)
  // The fast display clock can run on past a stop between two polls, so
  // wait on the saved leg: it moves on only once the stop's game is won.
  await page.keyboard.down('ArrowUp')
  try {
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('sandur.story.christmas.v1')).active?.leg>=1,null,{timeout:180000})
  } finally {
    await page.keyboard.up('ArrowUp')
  }
  await snap('solo-hold-next-leg')
  assert.ok((await journal()).active.leg>=1,'holding go alone finished the first stop')
  await pause()
  await click('story-menu')
  await screen('story-atlas')
  console.log('Christmas pair, pair hold, role swap, retry, road and minigame checkpoints, language switch, festival, replay and solo hold passed',version)
},{confirmDriver:true,uncapped:true})
