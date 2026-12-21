// Composite the real home menu over each title still: node scripts/title-stills/overlay.mjs <url> <out-dir> <name=png> ...
// The cover image request is answered with the still, so the list, title,
// header and footer are the game's own DOM at 1440x900. The painted plate
// overlay (.cover .grille) belongs to the old painting and is hidden.
import {chromium} from 'playwright-core'
import {testBrowser} from '../test-browser.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const [url,out,...pairs]=process.argv.slice(2)
const browser=await chromium.launch(testBrowser(['--mute-audio']))
try{
  for(const pair of pairs){
    const [name,png]=pair.split('=')
    for(const [w,h] of [[1440,900],[1280,720]]){
      const ctx=await browser.newContext({viewport:{width:w,height:h}})
      const page=await ctx.newPage()
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/art/blue-hour.png',r=>r.fulfill({status:200,contentType:'image/png',body:readFileSync(png)}))
      await page.addInitScript(()=>{sessionStorage.setItem('sandur.driver-ready','1');localStorage.setItem('sandur.language','is')})
      await page.goto(url)
      await page.waitForSelector('body[data-screen="home"]',{timeout:30000})
      await page.addStyleTag({content:'.cover .grille{display:none!important}'})
      await page.evaluate(()=>document.fonts.ready)
      await page.mouse.move(Math.round(w*.62),3)
      await page.waitForTimeout(1200)
      await page.screenshot({path:join(out,name+'-menu-'+w+'x'+h+'.png')})
      if(errors.length)console.error(name,errors)
      await ctx.close()
    }
    console.log(name)
  }
}finally{await browser.close()}
