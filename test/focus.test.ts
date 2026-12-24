import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { filmFocus, focusNext, takeFocus } from '../src/focus'

// How wide the disc of a point is, in heights of the picture, as picture.ts has it.
const disc = ({ at, deep, lens }: ReturnType<typeof filmFocus>, z: number) =>
  lens * Math.max(0, 1 / (at + deep) - 1 / z, 1 / z - 1 / Math.max(.05, at - deep))

test('a film keeps its subject sharp, softens what is behind it and leaves a wide view alone', () => {
  const eye = new Vector3(0, 1.5, 0), talk = filmFocus(eye, new Vector3(0, 1.5, -2.5), 37)
  for (const z of [2.1, 2.5, 2.9]) assert.equal(disc(talk, z), 0)
  assert.ok(disc(talk, 40) > .008 && disc(talk, 40) < .03)
  // The whole valley, from a hill: nothing is a pixel out of focus at 1080 lines.
  assert.ok(disc(filmFocus(eye, new Vector3(0, 0, -120), 50), 5000) * 1080 < 1)
  // A longer lens has a shallower picture.
  assert.ok(disc(filmFocus(eye, new Vector3(0, 1.5, -2.5), 24), 40) > 2 * disc(talk, 40))
})

test('one picture takes what a film asked for, and the next one is sharp again', () => {
  const focus = filmFocus(new Vector3(), new Vector3(0, 0, -3), 40)
  focusNext(focus)
  assert.equal(takeFocus(), focus)
  assert.equal(takeFocus(), undefined)
})
