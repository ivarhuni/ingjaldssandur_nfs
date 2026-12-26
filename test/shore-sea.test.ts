import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import './shore-today'
import { MiniElement, miniDocument } from './mini-dom'
import type { Page } from '../src/shore/page'
import type { Picture } from '../src/shore/open-sea'
import type { Race } from '../src/race'
import { SplitViews } from '../src/split-views'
import { seam, shifted } from '../src/split-layout'

const {OpenSea} = await import('../src/shore/open-sea')
const {Motion} = await import('../src/shore/motion')
const {coastAt, land} = await import('../src/shore/land')
const {column, growth, kindOf, lay} = await import('../src/shore/lay')
const {View} = await import('../src/shore/view')

/** A race that stands still, the land over it, and what was asked of the picture. */
function sea(t:TestContext, paired?:Picture['paired'], subject?:Picture['subject']) {
  const body = miniDocument(t), g = globalThis as unknown as Record<string, unknown>, had = ['HTMLElement','innerWidth','innerHeight'].map(k => [k, g[k]] as const)
  Object.assign(g, {HTMLElement:MiniElement, innerWidth:1920, innerHeight:1080})
  Object.defineProperties(MiniElement.prototype, Object.fromEntries(['offsetTop','offsetHeight','offsetLeft','clientHeight'].map(k => [k, {configurable:true, get:() => 0}])))
  Object.assign(MiniElement.prototype, {offsetParent:null, blur() {}})
  t.after(() => { for (const [k, v] of had) g[k] = v })
  const ui = new MiniElement('main'), scene = new MiniElement('div')
  body.append(scene, ui)
  const motion = new Motion(), view = new View(motion, ui as unknown as Element), water = new OpenSea(motion, view, scene as unknown as HTMLElement)
  const insets:number[] = [], drawn:number[] = [], looked:T.Vector3[] = [], eye = new T.PerspectiveCamera(59)
  eye.position.set(0, 2.7, -8)
  eye.lookAt(0, 1, 5)
  let now = 0, inset = 0, stale = false
  const picture:Picture = {get stale() { return stale }, get paired() { return paired },
    setInset(left) { if (left !== inset) { inset = left;stale = !!paired;insets.push(left) } }, repaint(_, dt) { stale = false;drawn.push(dt) },
    subject, eye, look(aim) { stale = false;looked.push(aim.eye) }}
  const page = (id = 'pause'):Page => ({id, title:'Pause', groups:[{id:'go', rows:[{id:'resume', kind:'action', name:'Resume'}]}], seats:paired && [{name:'WASD', keys:''},{name:'Arrows', keys:''}]})
  return {view, water, scene, marks:() => Number((view.el as unknown as MiniElement).querySelector('.sl-sea')!.style.opacity), insets, drawn, looked, names:() => (view.el as unknown as MiniElement).querySelectorAll('.sl-who'), open() { view.page(page(), 'in');view.at('resume', 0) }, inset:() => inset, time:() => now,
    x:() => Number(/translate3d\(([-.\d]+)px/.exec(scene.style.transform ?? '')?.[1] ?? 0),
    /** One picture that takes this long. */
    hitch(ms:number) { view.frame(now += ms);water.frame(picture, true, now, .125) },
    run(ms:number, each?:() => void, underway = true) { for (const end = now + ms; now < end;) { view.frame(now += 1000 / 60);water.frame(picture, underway, now, 1 / 60);each?.() } }}
}

test('one picture is moved into the open water as it is, never leaves an empty edge, and goes back', t => {
  const s = sea(t)
  s.open()
  s.run(900, () => assert.ok(s.x() <= s.view.clear, 'the land covers what the picture left'))
  assert.equal(s.x(), 380)
  assert.deepEqual([s.drawn, s.insets], [[], []], 'and nothing was drawn for it')
  s.view.close()
  s.run(500, () => assert.ok(s.x() <= s.view.clear))
  assert.equal(s.x(), 0)
  // Photo mode is slow to open: the whole way home falls into one picture.
  s.open();s.run(900)
  s.view.close();s.hitch(1500);s.run(50)
  assert.equal(s.x(), 0)
})

test('two pictures are cut beside the land, follow the tide and get the whole screen back', t => {
  const s = sea(t, {choice:'side', state:'split', w:1, angle:0, anchors:[{x:25,y:50},{x:75,y:50}]})
  s.open()
  // The first car has its whole picture from the start: it begins where the land ends, and never under it.
  s.run(900, () => assert.ok(s.inset() <= s.view.clear && s.inset() >= Math.min(626, s.view.clear) - .5))
  const rest = s.inset()
  assert.ok(rest > 600 && rest < 640)
  assert.equal(s.x(), 0)
  assert.deepEqual(s.names().map(n => [n.textContent, !!n.hidden]), [['P1', false], ['P2', false]])
  const at = s.names().map(n => Number(/translate3d\((\d+)/.exec(n.style.transform)![1]))
  assert.ok(at[0] > 760 && at[0] < 800 && at[1] > rest + (1920 - rest) / 2 && at[1] < rest + (1920 - rest) / 2 + 60)
  const before = s.drawn.length
  s.run(200)
  assert.equal(s.drawn.length, before, 'at rest nothing is drawn')
  s.view.ebb(true);s.run(400)
  assert.ok(s.inset() < rest - 190, 'the sea is wider while a value is held')
  s.view.ebb(false);s.run(900)
  assert.equal(s.inset(), rest)
  s.view.close();s.run(500, () => assert.ok(s.inset() >= Math.min(626, s.view.clear) - .5))
  assert.equal(s.inset(), 0)
})

test('another camera is seen from the pause: the lens moves for a moment and then all is still', t => {
  const s = sea(t)
  s.open();s.run(600)
  s.water.turn(600);s.run(1200)
  assert.ok(s.drawn.length > 30 && s.drawn.length < 50 && s.drawn.every(dt => dt > 0))
})

test('a graphics row shows the thing that it changes: one movement there, straight to the next, and back to the race', t => {
  const root = new T.Group(), s = sea(t, undefined, {root, long:2.23, wide:.95}), row = (part:'all'|'model'|'filter') => s.water.show({show:'graphics', part, at:{} as never})
  s.open();row('all');s.run(600)
  assert.deepEqual([s.looked.length, s.drawn.length], [0, 0])
  row('model');s.run(700)
  const there = s.looked.length, plate = s.looked.at(-1)!
  assert.ok(there > 30 && there < 45 && plate.distanceTo(new T.Vector3(0, .5, -2.23)) < 3, 'close to the number plate, and then it is still')
  s.run(300)
  assert.equal(s.looked.length, there)
  row('filter');s.run(200)
  const half = s.looked.at(-1)!
  assert.ok(half.distanceTo(plate) > .2 && half.distanceTo(plate) < 7)
  s.water.show(undefined);s.run(17)
  assert.ok(s.looked.at(-1)!.distanceTo(half) < 4 && s.looked.at(-1)!.distanceTo(new T.Vector3(0, 2.7, -8)) > 4, 'it turns where it is')
  s.run(700)
  assert.ok(s.looked.at(-1)!.distanceTo(new T.Vector3(0, 2.7, -8)) < .001)
  assert.deepEqual(s.drawn, [0], 'and the race draws itself again, once')
})

test('from inside the car the lens is there at once, and what it shows is drawn', t => {
  const root = new T.Group();root.position.set(0, 1, -8)
  const s = sea(t, undefined, {root, long:2.23, wide:.95})
  s.open();s.run(600)
  s.water.show({show:'graphics', part:'msaa', at:{} as never});s.run(100)
  assert.equal(s.looked.length, 1)
  s.run(300)
  assert.equal(s.looked.length, 1, 'once')
  s.water.show(undefined);s.run(900)
  assert.equal(s.drawn.at(-1), 0, 'and the race again')
})

test('a page takes over from another: something new at once, and no two words where one was', t => {
  const s = sea(t), {view} = s, page = (id:string):Page => ({id, title:id, groups:[{id:'g', rows:[1, 2, 3, 4, 5].map(n => ({id:id + n, kind:'action', name:id + n}))}]})
  const seen = (id:string) => {
    const el = (view.el as unknown as MiniElement).querySelector('[data-page=' + id + ']'), of = (e:MiniElement) => Number(e.style.opacity || 1)
    return el ? el.querySelectorAll('.sl-row').map(row => of(el) * of(row)) : []
  }
  view.page(page('settings'), 'in');view.at('settings2', 0);s.run(700)
  view.page(page('graphics'), 'in');view.at('graphics1', 0)
  let whole = 0, frames = 0
  s.run(400, () => {
    const now = seen('graphics'), then = seen('settings')
    frames++
    assert.equal(now[0], 1, 'the row in hand stands in the first picture')
    assert.ok(!then[0], 'and nothing under it')
    if (now.some((share, i) => i && share > .3)) assert.ok(then.every(share => !share), 'the old rows are gone before the new ones can be read')
    if (!whole && now.every(share => share === 1)) whole = frames
  })
  assert.ok(whole && whole <= 12, 'whole after ' + whole + ' pictures')
  // Turned back at once: what was on its way out is found where it was.
  view.page(page('settings'), 'back');view.at('settings2', 0);s.run(34)
  view.page(page('graphics'), 'in');view.at('graphics1', 0)
  s.run(300)
  assert.ok(seen('graphics').every(share => share === 1) && seen('settings').every(share => !share))
})

test('a race that goes on waits until its picture is home, and no longer than a fifth of a second', t => {
  const s = sea(t), {water} = s
  s.view.raced = true
  s.open();s.run(900)
  assert.equal(water.homing(900), false, 'the menu is open')
  s.view.close()
  const begun = s.time()
  let waited = 0
  s.run(400, () => {
    if (water.homing(s.time())) waited = s.time() - begun
    else assert.ok(s.x() < 1 && !s.view.clear, 'nothing of the menu is over a race that runs: ' + s.x())
  })
  assert.ok(waited > 100 && waited <= 217, String(waited))
})

test('nothing of the menu is left over a race that goes on, whatever was changed in the moment it was shut', t => {
  const pair = {choice:'side', state:'split', w:1, angle:0, anchors:[{x:25,y:50},{x:75,y:50}]} as Picture['paired']
  // Changed so many pictures before the menu is shut: 0 is in the same moment, and the others are in the middle of the change.
  for (const before of [0, 1, 5, 12]) {
    const s = sea(t, pair), canvas = new MiniElement('canvas'), body = s.scene.parentElement!, covers = () => body.children.filter(el => el.className.includes('sl-cover')).length
    Object.assign(canvas, {width:1920, height:1080})
    s.scene.append(canvas)
    s.view.raced = true
    s.open();s.run(900)
    s.water.change()
    assert.equal(covers(), 1)
    if (before) s.run(before * 1000 / 60)
    s.view.close()
    s.run(400, () => { if (!s.water.homing(s.time())) assert.equal(covers(), 0, 'a still picture lies over the race, changed ' + before + ' pictures before') })
    assert.deepEqual([s.x(), s.inset(), s.names().every(n => !s.marks())], [0, 0, true])
  }
})

test('the lens goes round the car and never through it', async () => {
  const {aimAt, round} = await import('../src/shore/sea-lens'), root = new T.Group(), long = 2.23, wide = .95
  root.position.set(40, 3, -7);root.rotation.y = .7;root.updateMatrixWorld()
  const chase = root.localToWorld(new T.Vector3(0, 2.7, 7)), all = [chase, ...(['msaa','model','shader','particles','filter'] as const).map(d => aimAt(d, {root, long, wide}).eye)]
  for (const from of all) for (const to of all) for (let k = 0; k <= 1; k += .05) {
    const eye = round(from, to, root.position, k), {x, z} = root.worldToLocal(eye.clone())
    assert.ok(Math.abs(x) > wide + .5 || Math.abs(z) > long + .3, 'in the car: ' + [x, z])
    if (k === 0) assert.ok(eye.distanceTo(from) < 1e-6)
  }
})

test('without a race behind it the sea is left alone', t => {
  const s = sea(t)
  s.open();s.run(600, undefined, false)
  assert.equal(s.x(), 0)
  assert.deepEqual(s.drawn, [])
})

test('the two pictures share the open water evenly, to the pixel, in every layout', () => {
  const views = new SplitViews({} as Race), width = 1920, height = 1080, left = 620
  let viewport:number[] = []
  const renderer = {domElement:{width, height}, getPixelRatio:() => 1, setScissorTest() {}, setScissor() {}, setViewport:(...box:number[]) => { viewport = box }} as unknown as T.WebGLRenderer
  const lens = new T.PerspectiveCamera()
  for (const choice of ['side','stack'] as const) {
    views.choice = choice
    const [one, two] = ([0, 1] as const).map(seat => { views.left = left;views.frame(renderer, lens, seat);assert.ok(Math.abs(lens.aspect - viewport[2] / viewport[3]) < .001);return viewport })
    for (const [x, , w] of [one, two]) assert.ok(x >= left && x + w <= width)
    assert.ok(choice === 'side' ? one[0] === left && two[0] + two[2] === width && Math.abs(one[2] - two[2]) <= 4 : one[2] === width - left && two[2] === width - left)
  }
  const line = shifted(seam('side', width - left, height), left), middle = left + (width - left) / 2
  assert.ok(Math.abs(line.x * middle + line.y * 300 + line.z) < 1.01, 'and the line between them is in the middle of it')
})

test('the coast is never past two fifths of the screen, and the picture of the land reaches past it', () => {
  for (let y = 0; y <= 1080; y += 10) assert.ok(coastAt(y) > 600 && coastAt(y) <= 770 && coastAt(y) < land.wide, y + ': ' + coastAt(y))
})

test('every row of a page has its own place above the line with the keys, and the one in hand touches no value beside it', () => {
  const rows = (n:number) => Array.from({length:n}, (_, i) => ({id:'r' + i, kind:'action' as const, name:'Row'}))
  const words = {say:0, notes:0, guide:60, text:0}
  for (const [id, n] of [['settings', 12], ['pause', 11], ['graphics', 6], ['controls', 18], ['controls', 24]] as const) {
    const page:Page = {id, title:id, groups:[{id:'one', rows:rows(n)}]}, {rows:places, over, floor} = lay(page, words), all = [...places.values()]
    assert.equal(all.length, n)
    all.forEach((p, i) => { if (i) assert.ok(p.y >= all[i - 1].y + all[i - 1].h) })
    assert.ok(all.at(-1)!.y + all.at(-1)!.h <= floor && !over, id + ' ' + n)
    assert.ok(growth[kindOf(page)] >= 1.1)
    // In a window that is lower than the page the rows stay as they are, and what has no room is counted.
    const low = lay(page, words, 300)
    assert.deepEqual([...low.rows], [...places])
    assert.ok(Math.abs(low.over - Math.max(0, all.at(-1)!.y + all.at(-1)!.h - low.floor)) < 1e-6 && low.floor === floor - 300)
  }
  assert.ok(column.name < column.value && column.value < column.key)
})
