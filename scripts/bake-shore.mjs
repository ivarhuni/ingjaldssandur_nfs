import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'

// Bakes the land of the shoreline menu: src/art/shore/land.webp, and src/shore/coast.ts with where its coast runs.
//   node scripts/bake-shore.mjs
// scripts/shore-land.ts draws it from the survey of the valley (docs/elevation.md, docs/geography.md). No GPU is used.
const root = resolve(import.meta.dirname, '..'), density = 1.5
const html = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:none}svg{display:block}</style><body><script type="module" src="/scripts/shore-land.ts"></script>'
const server = await createServer({root, configFile:false, logLevel:'warn', cacheDir:resolve(root, '.studio/check-shore/vite-bake'), server:{host:'127.0.0.1', port:0, hmr:false, watch:null}, plugins:[{name:'shore-land', configureServer(s) {
  s.middlewares.use('/shore-land.html', (_, res) => { res.setHeader('content-type', 'text/html');res.end(html) })
}}]})
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--disable-gpu']))
  const page = await browser.newPage({viewport:{width:900, height:1680}, deviceScaleFactor:density})
  page.on('pageerror', e => { throw e })
  await page.goto(server.resolvedUrls.local[0] + 'shore-land.html')
  await page.waitForFunction(() => window.coast, null, {timeout:120000})
  await page.evaluate(() => document.fonts.ready)
  const png = await page.locator('svg').screenshot({omitBackground:true}), coast = await page.evaluate(() => window.coast)
  const [webp, wide, tall] = await page.evaluate(async data => {
    const picture = new Image(), canvas = document.createElement('canvas')
    picture.src = 'data:image/png;base64,' + data
    await picture.decode()
    canvas.width = picture.width;canvas.height = picture.height
    canvas.getContext('2d').drawImage(picture, 0, 0)
    return [canvas.toDataURL('image/webp', .9).split(',')[1], canvas.width, canvas.height]
  }, png.toString('base64'))
  await mkdir(resolve(root, 'src/art/shore'), {recursive:true})
  await writeFile(resolve(root, 'src/art/shore/land.webp'), Buffer.from(webp, 'base64'))
  await writeFile(resolve(root, 'src/shore/coast.ts'), '// Written by scripts/bake-shore.mjs with the picture: how far out the coast is, from the top of the picture down (src/shore/land.ts).\n'
    + 'export const coast:readonly number[] = [' + coast.join(',') + ']\n')
  console.log('land.webp ' + wide + ' x ' + tall + ', ' + Math.round(webp.length * .75 / 1024) + ' KB, ' + (wide * tall * 4 / 2 ** 20).toFixed(1) + ' MB on the graphics card')
  console.log(coast.join(' '))
} finally {
  await browser?.close()
  await server.close()
}
