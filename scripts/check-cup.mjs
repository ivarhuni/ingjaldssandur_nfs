// Drive all nine laps. Only the display clock is accelerated by
// checkRenderer. Scores and results come from the visible HUD and scoreboard.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

await checkRenderer('cup', async ({page, action, click, key, profile, screen, shot}) => {
  const version = process.argv.includes('--portable') ? 'portable' : 'web'
  const photo = name => shot(version + '-' + name)
  const setup = {width:1280, height:800}
  const drive = {width:720, height:432}
  const checkpoint = () => page.evaluate(() => JSON.parse(localStorage.getItem('need-for-sandur.cup.v1')))
  const driver = () => page.evaluate(() => JSON.parse(localStorage.getItem('sandur.driver.v1')))
  const focused = () => page.evaluate(() => document.activeElement?.dataset.act)
  // The race clock advances even while the car waits on the grid.
  // The minimap trail starts growing once the car crosses the timing line.
  const pastStart = () => page.waitForFunction(() =>
    Number.parseFloat(document.querySelector('[data-trail]')?.getAttribute('stroke-dasharray') ?? '0') > 0)
  const preview = track => page.waitForFunction(name =>
    document.querySelector('.map-space canvas')?.getAttribute('aria-label')?.endsWith(' · '+name),track)
  const distance = async () => (await action('cup-start').textContent()).match(/\d+[,.]\d km/)?.[0]
  const checkPanel = async () => {
    assert.ok(await distance())
    assert.match(await page.locator('.cup-info').textContent(),/3( .+)? × 3 .+/)
    assert.match(await page.locator('.cup-info').textContent(),/Saves between rounds|Vistast milli umferða/)
    const fits=await page.evaluate(()=>{
      const box=selector=>document.querySelector(selector).getBoundingClientRect()
      const first=document.querySelector('.side-panel').firstElementChild.getBoundingClientRect()
      const start=document.querySelector('[data-act="cup-start"] span')
      const warning=start.querySelector('small')
      const lines=parseFloat(getComputedStyle(start).lineHeight)+(warning?parseFloat(getComputedStyle(warning).lineHeight):0)
      return first.top>=box('.inner-head').bottom && box('[data-act="preset"]').bottom<=box('footer').top &&
        start.clientHeight<=Math.ceil(lines)+1 && start.clientHeight<=start.parentElement.clientHeight
    })
    assert.ok(fits,'The route and save summary should fit between the heading and button hints')
  }
  const resume = async name => {
    await screen('home')
    await click('cup')
    await screen('cup')
    assert.equal(await action('cup-resume').count(), 1)
    assert.equal(await focused(),'cup-resume')
    await click('cup-edit')
    await preview('Sæból')
    await checkPanel()
    const summary=await page.locator('#cup-saved').textContent()
    assert.match(summary,/Ástún → Sæból → Flugvöllur/)
    assert.match(summary,/\d+\/12 · \d+ (pts|stig) · (rookie|Byrjandi) · \d+:\d\d\.\d{3}/)
    assert.match(summary,/Lead|Behind|Forskot|Á eftir/)
    assert.match(await action('cup-start').textContent(),/replaces your saved cup|Fyrri keppni glatast/)
    await photo('resume-' + name)
    if(name==='after-reload') {
      // The short portrait map must still leave the attribution unobscured.
      await page.setViewportSize({width:390,height:844})
      await photo('resume-portrait')
      await page.setViewportSize(drive)
    }
    await key('ArrowDown')
    await preview('Ástún') // reloading now opens the route of the latest checkpoint
    await key('ArrowUp')
    await preview('Sæból')
    await click('cup-resume')
  }
  const checkGrid = async name => {
    await screen('race')
    assert.equal(await page.locator('[data-farm]').textContent(), name)
    assert.equal(await page.locator('.hud-rival').count(), 11)
    assert.match(await page.locator('[data-position]').evaluate(el => el.parentElement.textContent), /\/12$/)
    assert.equal(await page.locator('[data-assist]').count(), 1)
    const lap = await page.locator('[data-lap]').evaluate(el => el.parentElement.textContent)
    assert.equal(lap.replace(/\s/g,''), '1/3')
  }

  await click('cup')
  await screen('cup')
  assert.equal(await action('cup-resume').count(), 0)
  const defaults = ['Brekka','Sæból','Flugvöllur']
  const selector = i => action('round-' + (i+1))
  const pick = (i, d) => selector(i).locator('[data-delta="' + d + '"]').click()
  const checkRoute = async names => {
    for (const [i,name] of names.entries()) {
      assert.ok((await selector(i).textContent()).includes(name), 'Round ' + (i+1) + ' should show ' + name)
    }
  }
  await checkRoute(defaults)
  // Three confirms start a round: the Cup door opens on Start (decision 3.5).
  assert.equal(await focused(),'cup-start')
  await action('choose-takeoff').focus()
  assert.equal(await focused(),'choose-takeoff')
  const move = async (button,target) => {
    await key(button)
    await page.waitForFunction(name=>document.activeElement?.dataset.act===name,target)
  }
  await move('ArrowDown','choose-posts')
  await move('ArrowLeft','choose-bridge')
  assert.equal(await focused(),'choose-bridge')
  await checkRoute(['Brekka','Hraun','Háls'])
  await move('ArrowDown','choose-peaks')
  await checkRoute(['Villingadalur','Háls','Sæból 3'])
  await move('Enter','cup-start')
  await click('choose-takeoff')
  await checkRoute(defaults)
  await photo('cup-grid')
  await click('cup-edit')
  await checkPanel()
  const defaultDistance=await distance()
  await photo('default')
  // Both end slots wrap over an already selected circuit.
  await pick(0,-1)
  await checkRoute(['Háls','Sæból','Flugvöllur'])
  await pick(0,1)
  await pick(1,-1)
  await checkRoute(['Brekka','Ástún','Flugvöllur'])
  await pick(1,1)
  await pick(2,1)
  await checkRoute(['Brekka','Sæból','Ástún'])
  await pick(2,-1)
  await checkRoute(defaults)
  const custom = ['Ástún','Sæból','Flugvöllur']
  await pick(0,1)
  await click('assist')
  await click('season')
  await click('light')
  const saved = await profile()
  assert.equal(saved.assist, true)
  assert.equal(saved.winter, true)
  assert.equal(saved.light, 'sunset')
  await checkRoute(custom)
  await page.setViewportSize({width:900,height:560})
  await checkPanel()
  assert.notEqual(await distance(),defaultDistance)
  await photo('custom')
  await click('cup-start')
  await screen('driver')
  const original = await action('driver-plate').getAttribute('data-lettering')
  await click('driver-plate')
  const plate = await action('driver-plate').getAttribute('data-lettering')
  assert.ok(plate && plate !== original)
  await click('driver-confirm')

  let grid
  for (const [index,name] of custom.entries()) {
    const round = index+1
    await checkGrid(name)
    assert.equal((await driver()).plate,plate)
    await photo('grid-'+round)
    await page.setViewportSize(drive)
    if (round === 2) {
      await page.keyboard.down('w')
      await pastStart()
      await key('Escape')
      await screen('pause')
      await page.keyboard.up('w')
      await click('restart')
      assert.equal(await focused(),'keep')
      assert.equal((await checkpoint()).retries, 0)
      await photo('restart-confirm')
      await click('abandon')
      await checkGrid(name)
      await photo('retry')
      assert.equal((await checkpoint()).retries, 1)
      await page.keyboard.down('w')
      await page.waitForFunction(() => document.querySelector('[data-lap]')?.textContent==='2',null,{timeout:180000})
      await key('Escape')
      await screen('pause')
      await page.keyboard.up('w')
      await click('home')
      assert.equal(await focused(),'keep')
      assert.match(await page.locator('#cup-loss').textContent(),/Stigin þín eru vistuð/)
      assert.match(await page.locator('#cup-progress').textContent(),/Hringur 2\/3/)
      await photo('quit-confirm')
      await key('Escape')
      await screen('race')
      assert.equal(await page.locator('[data-lap]').textContent(),'2')
      await key('Escape')
      await screen('pause')
      await click('home')
      await click('abandon')
      await screen('home')
      await Promise.all([page.waitForEvent('load'),click('language')])
      await page.setViewportSize(setup)
      // Another cup leaves this checkpoint resumable until it scores a round,
      // including a retry of its first grid. Start it from the menu and the garage.
      const kept = await checkpoint()
      for (const from of ['cup','garage']) {
        await screen('home')
        await click('cup')
        await screen('cup')
        assert.equal(await action('cup-resume').count(), 1)
        if (from === 'garage') {
          await click('garage')
          await screen('garage')
          await photo('protect-save-garage')
        } else {
          // A new series can have a different difficulty. Resuming keeps the
          // original level without changing the profile's next race.
          await click('cup-edit')
          await click('level')
          assert.equal((await profile()).level,'club')
        }
        assert.match(await action('cup-start').textContent(),/replaces your saved cup/)
        await click('cup-start')
        await checkGrid(custom[0])
        await key('Escape')
        await screen('pause')
        await click('restart')
        await checkGrid(custom[0])
        if(from==='cup') {
          await page.keyboard.down('w')
          await pastStart()
          await page.keyboard.up('w')
        }
        await key('Escape')
        await screen('pause')
        await click('home')
        if(from==='cup') {
          assert.match(await page.locator('#cup-loss').textContent(),/earlier cup is still saved/)
          await photo('protect-save')
          await click('abandon')
        }
        assert.deepEqual(await checkpoint(), kept, 'Start cup from ' + from + ' replaced the saved cup')
      }
      await page.setViewportSize(drive)
      await resume('from-home')
      await checkGrid(name)
      assert.equal((await profile()).level,'club')
      await page.setViewportSize(drive)
    }
    const before = await checkpoint()
    await page.keyboard.down('w')
    try {
      for (const lap of [2,3]) {
        await page.waitForFunction(n => document.body.dataset.screen !== 'race' ||
          Number(document.querySelector('[data-lap]')?.textContent) >= n, lap, {timeout:180000})
        assert.equal(await page.locator('body').getAttribute('data-screen'),'race')
        assert.equal(await page.locator('[data-lap]').textContent(),String(lap))
        assert.deepEqual(await checkpoint(),before,'Driving a lap must not score a round')
      }
      await page.waitForSelector('body[data-screen="finish"]',{timeout:180000})
    } finally {
      await page.keyboard.up('w')
    }
    if(round===2) await photo('standings-small')
    await page.setViewportSize(setup)
    await photo('standings-'+round)
    assert.match(await page.locator('.cup-results .retries').textContent(),/rookie · \d+:\d\d\.\d{3} · (Lead|Behind)/)
    const nearby = await page.locator('.standings').textContent()
    assert.equal(await page.locator('.standings .me').count(),1)
    // The first page pins the leader and the driver's immediate neighbours.
    // Walk every page with the same controls as a controller user.
    await key('ArrowUp')
    await page.waitForFunction(()=>document.activeElement.dataset.act==='standings-page')
    const totals = new Map()
    for (let n=0;n<=6;n++) {
      const rows = await page.locator('.standings [data-seat]').evaluateAll(rows=>rows.map(row=>({
        place:Number(row.querySelector('b').textContent),
        seat:Number(row.dataset.seat),
        points:parseInt(row.querySelector('strong').textContent),
      })))
      assert.equal(rows.length,4)
      for (const row of rows) totals.set(row.place,row)
      await key('ArrowRight')
      await page.waitForFunction(previous=>Number(document.querySelector('.race-board').dataset.page)!==previous,n)
      if (await page.locator('.race-board').getAttribute('data-page')==='0') break
    }
    assert.equal(await page.locator('.standings').textContent(),nearby)
    assert.equal(totals.size,12)
    const standings = [...totals.values()].sort((a,b)=>a.place-b.place)
    assert.equal(new Set(standings.map(row=>row.seat)).size,12)
    const points = standings.map(row=>row.points)
    assert.equal(points.reduce((sum,n)=>sum+n,0),234*round)
    assert.deepEqual(points,[...points].sort((a,b)=>b-a))
    if (round === 1) assert.deepEqual(points,[30,26,24,22,...Array.from({length:8},(_,i)=>20-i)])
    console.log('Cup round',round,name,points)
    assert.equal(await action('cup-next').count(), Number(round<3))
    const progress = await checkpoint()
    if (round < 3) {
      assert.deepEqual(progress.route, ['astun','saebol','airport'])
      assert.equal(progress.level,'rookie')
      assert.equal(progress.times.length,round)
      assert.ok(progress.times.every(t=>t.time>0 && t.margin>=0 && ['s','m'].includes(t.unit)))
      assert.equal(progress.results.length, round)
      assert.equal(progress.retries, round - 1)
      grid ??= progress.field
      assert.deepEqual(progress.field, grid)
      assert.equal(progress.version,3)
      assert.equal(grid.length,12)
      assert.equal(new Set(grid).size,12)
      for (const places of progress.results) assert.deepEqual([...places].sort((a,b)=>a-b), [...grid.keys()])
      await click('cup-next')
      if (round === 1) {
        await checkGrid(custom[1])
        // A fresh session must offer driver and plate selection before it
        // resumes a saved round. Its vehicle and original field stay fixed.
        await page.evaluate(()=>{
          sessionStorage.removeItem('sandur.driver-ready')
          localStorage.setItem('sandur.language','is')
        })
        await page.reload()
        await page.setViewportSize(drive)
        await resume('after-reload')
        await screen('driver')
        assert.equal(await action('driver-plate').getAttribute('data-lettering'),plate)
        await photo('resume-driver')
        await click('driver-confirm')
      }
    } else {
      assert.equal(progress, null)
    }
  }
  await click('cup-again')
  await checkGrid(custom[0])
  assert.equal((await driver()).plate,plate)
  await page.keyboard.down('w')
  await pastStart()
  await page.keyboard.up('w')
  await key('Escape')
  await screen('pause')
  await click('home')
  assert.match(await page.locator('#cup-loss').textContent(),/cup saves after you finish/)
  await click('abandon')
  await screen('home')
  console.log('Cup selectors, winter sunset, nine assisted laps, reload, retry, resume, kept save on a new start, standings, rematch and exit passed')
}, {confirmDriver:true, uncapped:true})
