import assert from 'node:assert/strict'
import test from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import * as T from 'three'
import { CameraTrauma } from '../src/camera-trauma'

// Its own file, so the measurement runs in a fresh process with no other
// test's shapes or garbage in the heap.
test('camera trauma update and apply do not allocate', () => {
  setFlagsFromString('--expose_gc')
  const gc = runInNewContext('gc') as () => void
  const trauma = new CameraTrauma()
  const cam = new T.PerspectiveCamera(59, 1.6, .11, 6500)
  cam.position.set(3, 2.7, -8)
  cam.lookAt(0, 1, 4)
  const frame = (i:number) => {
    if (i % 50 === 0) {
      trauma.add(.5)
      trauma.kick(.2)
      trauma.punch(2)
    }
    trauma.rumble = .5
    trauma.update(1 / 120, true)
    trauma.apply(cam, i & 1, .5)
  }
  // Warm up into optimized code first: the interpreter boxes every double.
  for (let i = 0; i < 300000; i++) frame(i)
  // On a loaded machine a background compile or an inline-cache update can
  // land inside one window and add a few hundred kilobytes once. An
  // allocation in the frame repeats in every window, so the quietest of
  // several windows is the measure. Each window starts from a full collection
  // and allocates far less than the young generation holds, so no collection
  // inside a window can hide its garbage.
  let quietest = Infinity
  for (let window = 0; window < 5; window++) {
    gc()
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < 20000; i++) frame(i)
    quietest = Math.min(quietest, process.memoryUsage().heapUsed - before)
  }
  // One Vector3 per frame would add about two megabytes to every window, and
  // one every fourth frame about half a megabyte.
  assert.ok(quietest < 256 * 1024, String(quietest))
})
