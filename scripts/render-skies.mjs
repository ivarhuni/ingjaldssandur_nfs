// Generate the small Sky selector previews from the in-game shader at Brekka.
// Run from the repo root after changing sky art. No live renderer in the menu.
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'

const server = await createServer({
  configFile:false, server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{include:['three'],noDiscovery:true,entries:[]},logLevel:'error',
})
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--enable-unsafe-swiftshader']))
  const page = await browser.newPage()
  await page.route('**/sky-preview',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(server.resolvedUrls.local[0]+'sky-preview')
  const data = await page.evaluate(async()=>{
    const { makeSky, skyDirection } = await import('/src/sky.ts')
    const { tracks } = await import('/src/tracks.ts')
    const { skies } = await import('/src/profile.ts')
    const { Scene, PerspectiveCamera, WebGLRenderer } = await import('/node_modules/three/build/three.module.js')
    const renderer = new WebGLRenderer()
    const [width,height] = [512,96]
    renderer.setSize(width,height)
    const track = tracks.find(t=>t.id==='brekka')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height * skies.length
    const ctx = canvas.getContext('2d')
    const lens = {aurora:[16,.267],sunset:[14,.149],day:[18,.563],rain:[18,.215]}
    for (const [i,light] of skies.entries()) {
      const scene = new Scene()
      const sky = makeSky(track,light)
      const [fov,altitude] = lens[light]
      const view = new PerspectiveCamera(fov,width/height,.1,6500)
      const aim = skyDirection(track,light)
      aim.setY(0).normalize().y=altitude
      view.lookAt(aim)
      sky.update(0,view)
      scene.add(sky.root)
      renderer.render(scene,view)
      ctx.drawImage(renderer.domElement,0,i*height)
    }
    renderer.dispose()
    return canvas.toDataURL('image/webp',.9)
  })
  if(!data.startsWith('data:image/webp;base64,')) throw Error('WebP encoding unavailable')
  await writeFile('src/sky-preview.webp',Buffer.from(data.split(',')[1],'base64'))
} finally {
  await browser?.close()
  await server.close()
}
