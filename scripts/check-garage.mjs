import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { inHand } from './menu-rows.mjs'

await checkRenderer('garage', async ({ page, click, screen, shot, key:press, profile, action }) => {
  const key = async name => {
    await press(name)
    await page.evaluate(() => new Promise(requestAnimationFrame))
  }
  const focused = () => page.evaluate(inHand)
  const pose = async name => {
    // Wait for the inspection camera in simulation time.
    await page.evaluate(async () => {
      for (let i=0;i<9;i++) await new Promise(requestAnimationFrame)
    })
    await shot(name)
  }
  const checkLayout = async () => {
    // The last screen slides off beside this one for a moment.
    await page.waitForFunction(()=>!document.querySelector('.ui-ghost') && !document.getAnimations().some(a=>a.effect?.target?.closest?.('#ui') && a.playState==='running' && a.effect.getTiming().iterations===1))
    const defects = await page.evaluate(() => {
      const problems = []
      for (const b of document.querySelectorAll('.side-panel button, .part-info, .part-strip button, .menu button, .go-back')) {
        const box = b.getBoundingClientRect()
        if(!box.height) continue
        if(box.left<0 || box.top<0 || box.bottom>innerHeight || box.right>innerWidth ||
          (b.matches('.adjust,.garage-part,.part-info') && (b.scrollWidth > b.clientWidth+2 || b.scrollHeight > b.clientHeight+3)) ||
          // The arrows of the selector stand beside the vehicle, not in its name.
          (b.matches('.selector') && b.querySelector('span').getBoundingClientRect().right > box.right) ||
          (b.matches('.action') && b.querySelector('span').getBoundingClientRect().height > box.height + 1) ||
          (b.matches('button') && !b.contains(document.elementFromPoint(box.x+box.width/2, box.y+box.height/2))))
          problems.push([b.dataset.act || b.className,b.scrollWidth,b.clientWidth,b.scrollHeight,b.clientHeight,box.y])
      }
      return problems
    })
    assert.deepEqual(defects,[],JSON.stringify([page.viewportSize(),defects]))
  }
  await click('garage')
  await checkLayout()
  await shot('cx-stock')
  assert.equal(await action('customize').count(),0)
  assert.equal(await page.locator('.garage-part').count(),5)
  assert.ok(await page.locator('.selector .brand-badge').evaluate(b=>b.getBoundingClientRect().width>=48))
  await action('paint').focus()
  const chip=page.locator('[data-fit="paint"]').nth(1)
  await chip.click()
  assert.notEqual((await profile()).tunes.cx30.paint,'#ac0922')
  await key('ArrowLeft')
  assert.equal((await profile()).tunes.cx30.paint,'#ac0922')
  await key('ArrowDown')
  await key('ArrowDown')
  // The lightning: off at first, on at one press, kept, and drawn in the strip at once.
  assert.equal(await focused(),'bolt')
  assert.equal((await profile()).tunes.cx30.bolt,false)
  await pose('cx-bolt-off')
  await key('ArrowRight')
  assert.equal((await profile()).tunes.cx30.bolt,true)
  assert.equal(await page.locator('[data-fit="bolt"][aria-pressed="true"]').getAttribute('data-delta'),'0')
  await checkLayout()
  await pose('cx-bolt-on')
  await key('ArrowDown')
  await key('ArrowDown')
  assert.equal(await focused(),'spoiler')
  assert.equal(await action('cab').count(),0)
  await key('ArrowRight')
  assert.equal((await profile()).tunes.cx30.spoiler,'gt')
  await pose('cx-gt')
  await key('ArrowDown')
  assert.equal(await focused(),'rim')
  const {width,height}=page.viewportSize()
  await page.mouse.move(width*.6,height*.4)
  await page.mouse.down()
  await page.mouse.move(width*.73,height*.5,{steps:5})
  await page.mouse.up()
  assert.equal(await focused(),'rim','A drag must not move confirm to Back')
  await key('Enter')
  await screen('garage')
  assert.equal(await focused(),'rim')
  await key('ArrowLeft')
  const roadRims = page.locator('[data-fit="rim"]')
  assert.equal(await roadRims.count(),8)
  await roadRims.filter({hasText:/Turbine 5|Túrbína 5/i}).click()
  assert.equal((await profile()).tunes.cx30.rim,'turbine')
  await pose('cx-turbine')
  await key('ArrowRight')
  assert.equal((await profile()).tunes.cx30.rim,'stock')
  await key('ArrowRight')
  await pose('cx-mesh')
  await click('finish')
  await click('tyres')
  await pose('cx-gravel')
  await click('nitrous')
  await shot('cx-twin')
  await key('ArrowRight')
  await shot('cx-shot')
  const tune = (await profile()).tunes.cx30
  assert.deepEqual([tune.rim,tune.finish,tune.tyres,tune.nitrous],['mesh','bronze','gravel','shot'])
  await key('Escape')
  await screen('home')
  await click('garage')
  await click('stock')
  assert.equal((await profile()).tunes.cx30.rim,'stock')
  await click('undo')
  assert.deepEqual((await profile()).tunes.cx30,tune)
  await page.reload()
  await screen('home')
  await click('garage')
  assert.deepEqual((await profile()).tunes.cx30,tune)
  for(const id of ['toggi','lundi','motorbike']) {
    await action('car').locator('[data-delta="-1"]').click()
    assert.equal((await profile()).car,id)
  }
  await pose('motorbike')
  await action('car').locator('[data-delta="-1"]').click()
  assert.equal((await profile()).car,'massey-max')
  assert.equal(await action('paint').count(),0)
  assert.equal(await page.locator('.garage-part').count(),6)
  await click('spoiler')
  await pose('redline-gt')
  await click('rim')
  await click('tyres')
  await click('tyres')
  await click('finish')
  await click('finish')
  await pose('redline-slicks')
  await click('nitrous')
  await click('nitrous')
  await click('nitrous')
  await pose('redline-drift')
  const save=await profile()
  assert.deepEqual(save.tunes.cx30,tune)
  assert.equal(save.tunes['massey-max'].paint,'#e91815')
  assert.equal(save.tunes['massey-max'].nitrous,'drift')
  assert.match(await action('nitrous').textContent(),/drift feed/i)
  // Exercise the same menu edge detection as an attached standard gamepad.
  await page.evaluate(()=>{
    const pad={id:'Standard controller',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
    return new Promise(requestAnimationFrame)
  })
  const tap=index=>page.evaluate(async index=>{
    const button=navigator.getGamepads()[0].buttons[index]
    button.value=1
    await new Promise(requestAnimationFrame)
    button.value=0
    await new Promise(requestAnimationFrame)
  },index)
  await tap(13)
  assert.equal(await focused(),'cab')
  assert.equal(save.tunes['massey-max'].cab,'glazed')
  await pose('redline-glazed')
  await tap(15)
  assert.equal((await profile()).tunes['massey-max'].cab,'retro')
  assert.match(await page.locator('[data-fit="cab"][aria-pressed="true"]').textContent(),/Retro/)
  await pose('redline-retro')
  await page.locator('[data-fit="cab"]').first().click()
  assert.equal((await profile()).tunes['massey-max'].cab,'glazed')
  await key('ArrowLeft')
  await click('stock')
  assert.equal((await profile()).tunes['massey-max'].cab,'glazed')
  await click('undo')
  assert.equal((await profile()).tunes['massey-max'].cab,'retro')
  await page.reload()
  await screen('home')
  await click('garage')
  assert.equal((await profile()).tunes['massey-max'].cab,'retro')
  for(const [width,height] of [[1440,900],[900,560],[884,520],[768,432],[720,390],[390,844]]) {
    await page.setViewportSize({width,height})
    await action('cab').focus()
    await checkLayout()
    await shot('parts-'+width)
    await action('car').focus()
    await checkLayout()
    await shot('garage-'+width)
  }
  await page.setViewportSize({width:1280,height:800})
  await click('race')
  await screen('race')
  await shot('redline-grid')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>85)
  await shot('redline-drive')
  await key('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  for(const [width,height] of [[900,560],[768,432],[720,390],[390,844]]) {
    await page.setViewportSize({width,height})
    await checkLayout()
    await shot('home-'+width)
  }
  await page.evaluate(()=>localStorage.setItem('sandur.language','is'))
  await page.reload()
  await screen('home')
  await click('garage')
  assert.match(await page.locator('.inner-head h1').textContent(),/Hlaða/i)
  await action('cab').focus()
  assert.match(await action('cab').textContent(),/Hús\s*Gamaldags/)
  for(const [width,height] of [[1280,800],[720,390],[390,844]]) {
    await page.setViewportSize({width,height})
    await checkLayout()
    await pose('hus-'+width)
  }
  await key('ArrowRight')
  assert.match(await action('cab').textContent(),/Með gleri/)
  console.log('Tuned Mazda and Redline, bilingual cabs, virtual gamepad, keyboard, pointer, restore, undo, reload, layout and race passed')
})
