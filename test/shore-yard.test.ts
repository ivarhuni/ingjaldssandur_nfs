import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import './shore-today'
import { MiniElement, miniDocument } from './mini-dom'

const {Yard, forget, kept, most} = await import('../src/shore/yard')
const {Motion} = await import('../src/shore/motion')

/** The painting over the game's picture, thirty pictures to a second. */
function title(t:TestContext) {
  const body = miniDocument(t), scene = new MiniElement('div'), world = new MiniElement('div'), motion = new Motion(), rests:boolean[] = []
  body.append(scene, world)
  let shown = true, now = 0, open = false, raced = false, whole = false
  const yard = new Yard(motion, scene as unknown as HTMLElement, {el:world as unknown as HTMLElement, rest:on => rests.push(on), shown:() => shown})
  const last = () => {
    const copy = new MiniElement('canvas')
    copy.className = 'sl-cover'
    scene.after(copy)
    return copy as unknown as HTMLCanvasElement
  }
  return {yard, scene, rests, last, over:() => Number(world.style.opacity || 1), covers:() => body.children.filter(el => el.className === 'sl-cover'),
    set(next:{open?:boolean, raced?:boolean, whole?:boolean, shown?:boolean}) { ({open, raced, whole, shown} = {open, raced, whole, shown, ...next}) },
    run(ms:number, each?:(over:number) => void) { for (const end = now + ms; now < end;) { motion.tick(now += 1000 / 30);yard.frame(open, raced, whole);each?.(Number(world.style.opacity || 1)) } }}
}

test('the title’s picture is the sea until the next grid is whole, and then they change places once, slowly and evenly', t => {
  const y = title(t)
  y.set({open:true})
  y.run(3000, over => assert.equal(over, 1))
  assert.deepEqual(y.rests, [], 'and it lives on meanwhile')
  y.set({whole:true})
  const seen:number[] = []
  y.run(1000, over => seen.push(over))
  assert.ok(seen.every((over, i) => !i || over <= seen[i - 1] && seen[i - 1] - over < .05), 'no step that can be seen')
  assert.ok(seen.findIndex(over => !over) >= 26, 'nine tenths of a second')
  assert.equal(y.over(), 0)
  assert.deepEqual(y.rests, [true], 'nobody sees it: it is parked')
  // Another season is built under the old picture: the painting does not come back for it.
  y.set({whole:true});y.run(300, over => assert.equal(over, 0))
})

test('on the way home the last picture lies under the painting until that is all there', t => {
  const y = title(t)
  y.set({open:true, whole:true});y.run(1000)
  y.scene.style.transform = 'translate3d(380px,0,0)'
  y.yard.part(true, false, y.last)
  y.set({open:false, whole:false})
  let whole = false
  y.run(700, over => {
    if (over < 1) assert.equal(y.covers().length, 1, 'a painting that can be seen through has a picture under it')
    if (over < 1 && over > 0) assert.equal(y.covers()[0].style.transform, y.scene.style.transform, 'which goes home with the scene')
    whole ||= over === 1
  })
  assert.ok(whole)
  assert.deepEqual([y.covers().length, y.rests.at(-1)], [0, false])
})

test('whoever leaves in the middle of the change, or comes back in the middle, goes on from what is seen', t => {
  const y = title(t)
  y.set({open:true, whole:true});y.run(500)
  const half = y.over()
  assert.ok(half > .3 && half < .7)
  y.yard.part(true, false, y.last)
  y.set({open:false, whole:false});y.run(34)
  assert.ok(Math.abs(y.over() - half) < .1)
  const then = y.over();y.run(34)
  assert.ok(y.over() > then, 'and it has turned')
  // In again at once, and the grid stands already: first the painting, then the grid.
  y.set({open:true, whole:true})
  let top = 0
  y.run(2000, over => { top = Math.max(top, over);if (over < top) assert.equal(y.covers().length, 0) })
  assert.deepEqual([top, y.over()], [1, 0])
})

test('a race that is left fades into the painting, and one that goes on never meets it', t => {
  const y = title(t)
  y.set({shown:false, open:true, raced:true});y.run(100, over => assert.equal(over, 0))
  y.set({open:false});y.run(34)
  assert.equal(y.over(), 1, 'ready for the next time it is shown')
  y.set({open:true});y.run(100)
  y.yard.part(true, true, y.last)
  y.set({shown:true, open:false, raced:false})
  const seen:number[] = []
  y.run(700, over => seen.push(over))
  assert.ok(seen[0] < .1 && seen.at(-1) === 1 && !y.covers().length)
  // To a screen without the painting: the old picture is gone at once.
  y.set({shown:false, open:true, raced:true});y.run(100)
  y.yard.part(true, true, y.last)
  y.set({open:false, raced:false});y.run(34)
  assert.equal(y.covers().length, 0)
})

test('without a picture to keep the painting is there at once, and nobody is asked for one that nobody sees', t => {
  const y = title(t)
  y.set({open:true, whole:true});y.run(1000)
  y.yard.part(true, false, () => undefined)
  assert.equal(y.over(), 1)
  y.yard.part(false, false, () => assert.fail())
  y.yard.part(true, false, () => assert.fail('the painting covers it still'))
  miniDocument(t)
  assert.equal(kept(new MiniElement('div') as unknown as HTMLElement, 0), undefined)
})

test('a picture that is kept is never larger than the menu may be, and gives its memory back', t => {
  const body = miniDocument(t), g = globalThis as unknown as {innerWidth?:number}, had = g.innerWidth, scene = new MiniElement('div'), canvas = new MiniElement('canvas')
  g.innerWidth = 3840
  t.after(() => { g.innerWidth = had })
  body.append(scene);scene.append(canvas)
  const size = (copy?:HTMLCanvasElement) => copy!.width * copy!.height
  for (const [width, height] of [[4647,1936], [1920,1080], [900,560]]) {
    Object.assign(canvas, {width, height})
    const copy = kept(scene as unknown as HTMLElement, 600)
    assert.ok(size(copy) <= most && size(copy) > Math.min(most, width * height) * .99)
    assert.ok(Math.abs(copy!.width / copy!.height - width / height) < .01)
    // A second one while the first still fades: together they are not much more.
    const two = kept(scene as unknown as HTMLElement, 0)
    assert.ok(size(copy) + size(two) <= most * 4 / 3 + 1)
    forget(copy);forget(two)
    assert.deepEqual([size(copy), size(two), body.children.length], [0, 0, 1])
  }
})
