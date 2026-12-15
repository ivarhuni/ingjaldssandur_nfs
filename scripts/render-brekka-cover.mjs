// Recreate the More modes background with node scripts/render-brekka-cover.mjs.
// The left 39% and lower 12% stay clear of the car for menu and footer controls.
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const root = resolve(import.meta.dirname, '..')
const entry = normalizePath(join(root, 'src/brekka-cover-entry.ts'))
// Bundle just the photo shoot in memory. No app shell, local server or saved profile.
const {output} = await build({
  root, configFile:false, logLevel:'error',
  plugins:[{
    name:'brekka-cover', resolveId:id => id===entry ? entry : null,
    load:id => id===entry ? `
      import { Vector3 } from 'three'
      import { Stage } from './stage'
      import { Race } from './race'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      import { applyDriverPlate, grandpaName, setPlateSeed } from './plates'
      import { tracks } from './tracks'
      setPlateSeed(0) // The menu portrait always shows Jói's CX-30.
      applyDriverPlate('cx30',grandpaName)
      window.cover = {Vector3,Stage,Race,readProfile,cars,makeTune,tracks}
    ` : null,
  }],
  build:{write:false,target:'es2022',rollupOptions:{input:entry,output:{format:'iife'}}},
})

const browser = await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
try {
  const page = await browser.newPage({viewport:{width:2560,height:1440}})
  const errors = []
  page.on('pageerror',e => errors.push(e.message))
  page.on('console',m => { if(m.type()==='error') errors.push(m.text()) })
  // This shoot bypasses main.ts and its font imports. Load the same upright
  // lettering before the vehicle painter bakes it into the texture.
  const font = await readFile(join(root,'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2'),'base64')
  await page.evaluate(async data => {
    const face = new FontFace('Barlow Condensed',`url(data:font/woff2;base64,${data})`,{weight:'800'})
    document.fonts.add(await face.load())
  },font)
  await page.addScriptTag({content:output.find(item=>item.isEntry).code})
  const data = await page.evaluate(() => {
    const {Vector3,Stage,Race,readProfile,cars,makeTune,tracks} = window.cover
    const driver = cars.find(c=>c.id==='cx30')
    const course = tracks.find(t=>t.id==='brekka')
    const tune = makeTune(driver)
    const race = new Race(course,driver,tune,false,'club',1,true)
    const profile = Object.assign(readProfile(null),{
      track:course.id,car:driver.id,light:'sunset',winter:false,quality:'high',motion:false,
    })
    const stage = new Stage(document.body,profile)
    stage.start(race,tune)
    // Park across the camber on the uphill side of the straight. Let the
    // race renderer place the tyres, headlamps and valley reflections.
    race.countdown = 0
    Object.assign(race.player,{distance:129,lateral:2.3,yaw:-36.5*Math.PI/180,steer:-.23})
    stage.drawRace(race,0)

    // Supersample the full photo frame before encoding the menu texture.
    const {canvas} = stage
    canvas.setPixelRatio(2)
    const eye = new Vector3(-28.67084,41.28545,14.98689)
    const target = new Vector3(-23.92481,40.66441,.42885)
    stage.drawPhoto(eye,target,36)
    const gl = canvas.getContext()
    if (gl.drawingBufferWidth!==5120 || gl.drawingBufferHeight!==2880 ||
        gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error('Cover render failed')
    const image = document.createElement('canvas')
    image.width = 2560
    image.height = 1440
    const ctx = image.getContext('2d',{alpha:false})
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas.domElement,0,0,image.width,image.height)
    return image.toDataURL('image/webp',.95)
  })
  if (errors.length) throw Error(errors.join('\n'))
  if (!data.startsWith('data:image/webp;base64,')) throw Error('WebP encoding unavailable')
  const file = join(root,'src/brekka-cover.webp')
  const bytes = Buffer.from(data.split(',')[1],'base64')
  await writeFile(file,bytes)
  console.log(file,bytes.length,'bytes')
} finally {
  await browser.close()
}
