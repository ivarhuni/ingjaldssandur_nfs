// Offline regression check for the local player and the compact Git copy.
// Use the optional argument to check another capture before publishing it.
import assert from 'node:assert/strict'
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { testBrowser } from '../test-browser.mjs'

const root = resolve(import.meta.dirname, '../..')
const film = resolve(process.argv[2] ?? root)
const chapters = JSON.parse(readFileSync(new URL('chapters.json',import.meta.url)))
const duration = 100.8
assert.equal(chapters.length, 12)
const marks = chapters.map(([t]) => Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0').replace('.',','))
const hasMaster = existsSync(resolve(film,'release/sandur.mp4'))
mkdirSync(resolve(root,'.studio'),{recursive:true})
const scratch = mkdtempSync(resolve(root,'.studio/sandur-player-'))
function copy(base,file) {
  const dest = resolve(scratch,file)
  mkdirSync(dirname(dest),{recursive:true})
  copyFileSync(resolve(base,file),dest,constants.COPYFILE_FICLONE)
}
let browser
try {
  copy(root,'production/sandur.html')
  copy(root,'docs/images/promo/sunset.jpg')
  copy(film,'media/sandur.mp4')
  browser = await chromium.launch(testBrowser(['--mute-audio']))
  for (const width of [320,1420]) {
    const full = hasMaster && width===1420
    if (full) copy(film,'release/sandur.mp4')
    const page = await browser.newPage({viewport:{width,height:820},offline:true})
    const errors = []
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(pathToFileURL(resolve(scratch,'production/sandur.html')).href+'#43.2')
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
    const state = await page.evaluate(()=>{
      const v=document.querySelector('video')
      return {
        duration:v.duration, start:v.currentTime, full:v.src.includes('/release/'),
        hidden:document.querySelector('a[href^="../release/"]').hidden,
        overflow:document.documentElement.scrollWidth>innerWidth,
        overlapping:[...document.querySelectorAll('button span')].filter(el=>{
          const b=el.parentElement.getBoundingClientRect(), e=el.getBoundingClientRect()
          return e.top < b.top || e.bottom > b.bottom
        }).map(el=>el.textContent),
        marks:[...document.querySelectorAll('time')].map(el=>el.textContent),
        clipped:[...document.querySelectorAll('time,strong,small')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent),
      }
    })
    assert(Math.abs(state.duration-duration)<=1/60,'Unexpected film duration: '+state.duration)
    assert(Math.abs(state.start-43.2)<1/60)
    assert.equal(state.full,full)
    assert.equal(state.hidden,!full)
    assert.equal(state.overflow,false)
    assert.deepEqual(state.marks,marks)
    assert.deepEqual(state.clipped,[])
    assert.deepEqual(state.overlapping,[])
    for (const [i,[sec,title]] of chapters.entries()) {
      await page.locator('nav button').nth(i).press('Enter')
      await page.waitForFunction(([time,label])=>{
        const v=document.querySelector('video')
        return !v.paused && !v.seeking && v.currentTime>=time+.05 && v.currentTime<time+1.5 &&
          document.querySelector('button[aria-current] strong')?.textContent===label
      },[sec,title],{timeout:6000})
      await page.locator('video').evaluate(v=>v.pause())
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log(width,full?'master':'compact','passed all 12 chapter seeks offline')
  }
} finally {
  await browser?.close()
  rmSync(scratch,{recursive:true,force:true})
}
