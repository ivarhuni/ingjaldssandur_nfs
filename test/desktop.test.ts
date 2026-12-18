import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { gameAssets } = require('../desktop/assets.cjs')
const { openJoysticks } = require('../desktop/joysticks.cjs')
const { title, configureIdentity } = require('../desktop/brand.cjs')

test('the browser and desktop use the same title without changing the executable name', () => {
  const read = (name:string) => readFileSync(join(import.meta.dirname,'..',name),'utf8')
  assert.equal(title,'Need For Speed: Ingjaldssandur')
  assert.equal(read('index.html').match(/<title>([^<]+)<\/title>/)?.[1],title)
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name,'need-for-sandur')
  assert.ok(pkg.description.includes(title))
})

test('the display name preserves existing desktop profiles and explicit user-data directories', t => {
  const root = mkdtempSync(join(tmpdir(),'sandur-profile-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for(const [packaged,override,folder] of [
    [true,false,'Need For Sandur'], [false,false,'need-for-sandur'],
    [true,true,'isolated-profile'], [false,true,'isolated-profile'],
  ] as const) {
    const expected = join(root,folder)
    const paths:Record<string,string>={appData:root,userData:packaged && !override ? join(root,'unused') : expected}
    let display = ''
    configureIdentity({
      isPackaged:packaged,
      commandLine:{hasSwitch:(name:string)=>name==='user-data-dir' && override},
      getPath:(name:string)=>paths[name],
      setPath:(name:string,value:string)=>{assert.ok(existsSync(value));paths[name]=value},
      setName:(name:string)=>{display=name},
    }, 'darwin', {})
    assert.equal(display,title)
    assert.equal(paths.userData,expected)
    assert.equal(paths.sessionData,expected)
  }
})

test('Mac npm start reuses installed saves and music without migrating the dev profile', t => {
  const root = mkdtempSync(join(tmpdir(), 'sandur-launch-'))
  t.after(() => rmSync(root, {recursive:true, force:true}))
  const installed = join(root, 'Need For Sandur')
  const dev = join(root, 'need-for-sandur')
  const custom = join(root, 'custom')
  const start = {npm_lifecycle_event:'start'}
  function launch(env:Record<string,string>, userData = dev, override = false, platform = 'darwin') {
    const paths:Record<string,string> = {appData:root, userData}
    configureIdentity({
      isPackaged:false,
      commandLine:{hasSwitch:(name:string) => name === 'user-data-dir' && override},
      getPath:(name:string) => paths[name],
      setPath:(name:string, value:string) => { paths[name] = value },
      setName:() => {},
    }, platform, env)
    assert.equal(paths.sessionData, paths.userData)
    return paths.userData
  }
  assert.equal(launch(start), dev)
  assert.equal(existsSync(installed), false)
  writeFileSync(join(dev, 'save'), 'development')
  mkdirSync(join(installed, 'IndexedDB'), {recursive:true})
  writeFileSync(join(installed, 'IndexedDB', 'library'), 'installed')
  assert.equal(launch(start), installed)
  assert.equal(launch(start, custom), custom)
  assert.equal(launch(start, dev, true), dev)
  assert.equal(launch(start, dev, false, 'win32'), dev)
  assert.equal(launch({}), dev)
  assert.equal(launch({...start, NODE_ENV:'test'}), dev)
  for (const mode of ['0', '1']) assert.equal(launch({...start, SANDUR_BACKGROUND_TEST:mode}), dev)
  assert.equal(readFileSync(join(dev, 'save'), 'utf8'), 'development')
  assert.equal(readFileSync(join(installed, 'IndexedDB', 'library'), 'utf8'), 'installed')
  assert.equal(existsSync(join(dev, 'IndexedDB')), false)
  assert.equal(existsSync(join(installed, 'save')), false)
})

test('desktop serves only the built game on its private origin', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'sandur-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const build = join(dir, 'dist')
  mkdirSync(join(build, 'assets'), { recursive: true })
  writeFileSync(join(dir, 'private.txt'), 'must stay private')
  writeFileSync(join(build, 'index.html'), '<title>Sandur</title>')
  writeFileSync(join(build, 'assets', 'ís.js'), 'export const test = true')
  if (process.platform !== 'win32') symlinkSync(dir, join(build, 'link'))
  const serve = gameAssets(build)
  const load = (url: string, method = 'GET'): Promise<Response> => serve({ url, method })

  const home = await load('sandur://game/index.html')
  assert.equal(home.status, 200)
  // WebAssembly physics for the town's debris (K8) needs 'wasm-unsafe-eval';
  // 'unsafe-eval' (string eval) is never allowed.
  const policy = home.headers.get('content-security-policy')!
  assert.match(policy, /script-src 'self' 'wasm-unsafe-eval';/)
  assert.doesNotMatch(policy, /'unsafe-eval'/)
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff')
  const module = await load('sandur://game/assets/%C3%ADs.js?v=1')
  assert.equal(module.headers.get('content-type'), 'text/javascript')
  assert.equal(await module.text(), 'export const test = true')
  assert.equal((await load('sandur://game/index.html', 'POST')).status, 403)
  for (const url of [
    'https://game/index.html', 'sandur://game.example/index.html', 'sandur://user@game/index.html',
    'sandur://game/../private.txt', 'sandur://game/..%2Fprivate.txt', 'sandur://game/..%5Cprivate.txt',
    'sandur://game/link/private.txt', 'sandur://game/%FE%FF', 'sandur://game/index.html%00',
  ]) assert.equal((await load(url)).ok, false, url)
})

const library = join(import.meta.dirname, '../node_modules/.cache/sandur', process.platform,
  process.platform === 'win32' ? 'SDL3.dll' : 'libSDL3.dylib')
type Device = { id: string, index: number, axes: number[], buttons: number[] }

test('native wheel and independent pedals keep raw axis ranges, buttons and hotplug state', {
  skip: existsSync(library) ? false : 'Prepare SDL with node scripts/package-desktop.mjs --prepare',
}, t => {
  const input = openJoysticks(library)
  t.after(() => input.stop())
  const sdl = require('koffi').load(library)
  const attach = sdl.func('uint32_t SDL_AttachVirtualJoystick(void *desc)')
  const detach = sdl.func('bool SDL_DetachVirtualJoystick(uint32_t id)')
  const get = sdl.func('void *SDL_GetJoystickFromID(uint32_t id)')
  const setAxis = sdl.func('bool SDL_SetJoystickVirtualAxis(void *stick, int axis, int16_t value)')
  const setButton = sdl.func('bool SDL_SetJoystickVirtualButton(void *stick, int button, bool value)')
  const setHat = sdl.func('bool SDL_SetJoystickVirtualHat(void *stick, int hat, uint8_t value)')
  const frame = (ms: number): Device[] => input.poll(ms)

  function connect(type: number, axes: number, buttons: number, hats: number) {
    // SDL_VirtualJoystickDesc for SDL 3.4 on both supported 64-bit targets.
    // Keep optional pointers and callback fields zeroed.
    const desc = Buffer.alloc(136)
    desc.writeUInt32LE(desc.length)
    desc.writeUInt16LE(type, 4)
    desc.writeUInt16LE(axes, 12)
    desc.writeUInt16LE(buttons, 14)
    desc.writeUInt16LE(hats, 18)
    const id = attach(desc)
    assert.ok(id)
    return id
  }

  const wheel = connect(2, 1, 2, 1)
  const pedals = connect(0, 3, 0, 0)
  frame(0)
  assert.ok(setAxis(get(wheel), 0, 16384))
  assert.ok(setAxis(get(pedals), 0, -32768))
  assert.ok(setAxis(get(pedals), 2, 32767))
  assert.ok(setButton(get(wheel), 1, true))
  assert.ok(setHat(get(wheel), 0, 9))
  const active = frame(10)
  const steering = active.find(d => d.id === 'Virtual Wheel')!
  const feet = active.find(d => d.id.startsWith('Virtual') && d.axes.length === 3)!
  assert.ok(steering.index >= 100)
  assert.notEqual(steering.index, feet.index)
  assert.deepEqual(steering.axes, [16384 / 32767])
  assert.deepEqual(steering.buttons, [0, 1, 1, 0, 0, 1])
  assert.deepEqual(feet.axes, [-1, 0, 1])
  assert.ok(detach(wheel))
  const after = frame(20)
  assert.equal(after.some(d => d.index === steering.index), false)
  assert.deepEqual(after.find(d => d.index === feet.index), feet)
  assert.ok(detach(pedals))
  assert.equal(frame(30).some(d => d.index === feet.index), false)
  input.stop()
  assert.deepEqual(frame(500), [])
})
