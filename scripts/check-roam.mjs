// Drive the built game through its real menus. Pass --portable for the offline HTML.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

for (const language of ['is','en']) await checkRenderer('free-drive',async({page,click,action,key,screen,shot,profile})=>{
  const winter = language==='en'
  const car = winter?'massey-max':'cx30'
  const model = winter?'135 Redline':'CX-30'
  const light = winter?'aurora':'rain'
  const best = {place:2,time:142.5,car:'cx30',wins:1}
  // An old, separate checkpoint must not choose a vehicle, alter the starting
  // location, replace the Explore button or affect an existing race record.
  const legacy = winter ? JSON.stringify({job:8,step:1}) : null
  await page.evaluate(({language,legacy,best})=>{
    localStorage.setItem('sandur.language',language)
    if (legacy) localStorage.setItem('need-for-sandur.farm.v1',legacy)
    localStorage.setItem('need-for-sandur.v1',JSON.stringify({
      courseVersion:4,car:'cx30',light:'sunset',roamLight:'day',results:{brekka:best},
      tunes:{cx30:{kit:'rally'}}
    }))
  },{language,legacy,best})
  await page.reload()
  await screen('home')
  await click('events')
  await click('roam')
  await screen('activity')
  assert.match(await action('play-field').textContent(),language==='en'?/Explore/:/Leggja af stað/)
  assert.equal(await page.locator('.job-progress,[data-act="new-day"]').count(),0)
  if (winter) {
    await click('season')
    await click('garage')
    await screen('garage')
    for(const id of ['toggi','lundi','motorbike',car]) {
      await action('car').locator('[data-delta="-1"]').click()
      assert.equal((await profile()).car,id)
    }
    await click('back')
    await screen('activity')
  }
  for(let i=0;i<4 && !(await action('light').evaluate((el,id)=>el.classList.contains('sky-'+id),light));i++)
    await action('light').locator('[data-delta="1"]').click()
  const saved = await profile()
  assert.equal(saved.car,car)
  assert.equal(saved.winter,winter)
  assert.equal(saved.roamLight,light)
  assert.equal(saved.light,'sunset')
  await shot(language+'-setup')

  const hud = page.locator('.roam-hud')
  async function start() {
    await click('play-field')
    await screen('field')
    await hud.waitFor()
    assert.equal(await hud.locator('[data-rig]').textContent(),model)
    assert.match(await hud.locator('[data-place]').textContent(),/Brekka/)
    assert.match(await hud.locator('[data-speed]').textContent(),/^0+$/)
    assert.equal(await hud.locator('[data-task],[data-radio],[data-caption]').count(),0)
  }
  await start()
  for (const [width,height] of [[1280,800],[760,440],[390,844]]) {
    await page.setViewportSize({width,height})
    await shot(language+'-brekka-'+width)
    const clips = await hud.evaluate(root=>[...root.children].filter(el=>{
      const r=el.getBoundingClientRect()
      return r.height && (r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight)
    }).map(el=>el.className))
    assert.deepEqual(clips,[])
  }
  await page.setViewportSize({width:760,height:440})
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(()=>Number(document.querySelector('.roam-hud [data-speed]')?.textContent)>25)
    await shot(language+'-driving')
  } finally { await page.keyboard.up('w') }
  await key('Escape')
  await screen('field-pause')
  await click('field-resume')
  await screen('field')
  assert.equal(await hud.locator('[data-rig]').textContent(),model)
  await key('r')
  await page.waitForFunction(()=>Number(document.querySelector('.roam-hud [data-speed]')?.textContent)===0)
  assert.equal(await page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError()),0)
  await key('Escape')
  await screen('field-pause')
  await start()
  await key('Escape')
  await screen('field-pause')
  await click('field-exit')
  await screen('activity')
  assert.equal(await hud.count(),0)
  await click('back')
  await screen('events')
  await click('back')
  await screen('home')
  await page.reload()
  await screen('home')
  assert.deepEqual((await profile()).results.brekka,best)
  assert.equal((await profile()).tunes.cx30.kit,'rally')
  assert.deepEqual(await profile(),saved)
  assert.equal(await page.evaluate(()=>localStorage.getItem('need-for-sandur.farm.v1')),legacy)
  console.log('Free Roam passed', {language,model,winter,light})
})
