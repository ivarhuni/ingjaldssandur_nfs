import assert from 'node:assert/strict'
import test from 'node:test'
import { runFilm, stopFilm } from '../src/course-films'

const wait = (ms: number) => new Promise(done => setTimeout(done, ms))

test('the cup rests on its first picture, the still under it, before it turns', async () => {
  const marks = new Set<string>(), log: string[] = [], classes = new Set<string>()
  let picture = () => {}
  const video = {
    dataset: {} as Record<string, string>, isConnected: false, currentTime: 0, loop: false, src: '',
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) },
    requestVideoFrameCallback: (fn: () => void) => { picture = fn },
    play: async () => { log.push('play') }, pause: () => { log.push('pause') }, remove() { video.isConnected = false }, removeAttribute() {},
  }
  const frame = {
    dataset: { film: 'trophy-gold' }, append: () => { video.isConnected = true },
    querySelector: () => null, querySelectorAll: () => [video],
    setAttribute: (name: string) => marks.add(name), removeAttribute: (name: string) => marks.delete(name),
    toggleAttribute: (name: string, on: boolean) => { if (on) marks.add(name); else marks.delete(name) },
  }
  const before = { document: globalThis.document, fetch: globalThis.fetch }
  Object.assign(globalThis, { document: { baseURI: 'http://localhost/', createElement: () => video }, fetch: async () => new Response(new Uint8Array(4)) })
  try {
    runFilm(frame as unknown as HTMLElement, true, 60)
    await wait(20)
    assert.deepEqual(log, ['play'])
    video.currentTime = .1
    picture()
    // On the page, at rest, and the still has not gone.
    assert.ok(classes.has('on') && video.currentTime === 0 && !marks.has('data-moves'))
    assert.deepEqual(log, ['play', 'pause'])
    await wait(90)
    assert.ok(marks.has('data-moves'))
    assert.deepEqual(log, ['play', 'pause', 'play'])
    stopFilm(frame as unknown as HTMLElement)
    assert.ok(!marks.has('data-moves'), 'the still is back')
    // Whoever leaves the page while it rests starts nothing afterwards.
    log.length = 0
    runFilm(frame as unknown as HTMLElement, true, 40)
    await wait(20)
    picture()
    stopFilm(frame as unknown as HTMLElement)
    await wait(60)
    assert.ok(!marks.has('data-moves') && log.filter(l => l === 'play').length === 1)
  } finally { Object.assign(globalThis, before) }
})
