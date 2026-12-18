// How tall the raced cards' set-piece art stands where the director hides
// it. A tagged node is cut at its kind's distance or at fifty times its
// height, so no piece pops into a 720-line view taller than 15 px. Built
// from the real art of every raced card, so the heights are the art's own.
// The switch races the v5 cards in this test's own process, so the game is
// imported after it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, type Object3D, type Vector3 } from 'three'
process.env.SANDUR_COURSES = '5'
const { coursePieces, PieceCulling } = await import('../src/set-piece-director')
const { stuntCourse } = await import('../src/stunt-course')
const { racingTracks } = await import('../src/tracks')

// Pixels per metre per metre of distance in a 720-line view through the
// race lens's 59 degrees.
const focal = 360 / Math.tan(59 / 2 * Math.PI / 180)
const tallest = 15

test('no raced set-piece art pops into view taller than ' + tallest + ' px', () => {
  let nodes = 0, highest = 0
  for (const track of racingTracks) {
    const pieces = new Map(coursePieces(track).map(spec => [spec.id, spec]))
    const course = stuntCourse(track, 'day', false, 'all')
    course.root.updateMatrixWorld(true)
    const tagged: { node: Object3D, id: string, points: Vector3[], height: number }[] = []
    course.root.traverse(node => {
      const spec = typeof node.userData.piece === 'string' ? pieces.get(node.userData.piece) : undefined
      if (!spec) return
      const points = [0, .25, .5, .75, 1].map(u => track.at(spec.start + u * spec.span).position.clone())
      const height = Math.max(0, new Box3().setFromObject(node).max.y - Math.max(...points.map(q => q.y)))
      tagged.push({node, id: spec.id, points, height})
      highest = Math.max(highest, height)
    })
    nodes += tagged.length
    const culling = new PieceCulling(track, [course.root])
    for (let s = 0; s < track.length; s += 5) {
      culling.update(s)
      const {x, z} = track.at(s).position
      for (const {node, id, points, height} of tagged) {
        if (node.visible) continue
        const away = Math.min(...points.map(q => Math.hypot(q.x - x, q.z - z)))
        const px = height / away * focal
        assert.ok(px <= tallest, id + ' (' + height.toFixed(1) + ' m) is hidden ' + Math.round(away) + ' m away at lap ' + s + ' m, ' + px.toFixed(1) + ' px tall')
      }
    }
  }
  // The raced art is measured, not assumed: some of it stands taller than
  // the kind's distance alone would hide unseen.
  assert.ok(nodes > 20, nodes + ' tagged nodes')
  assert.ok(highest > 400 * tallest / focal, 'the tallest tagged art stands ' + highest.toFixed(1) + ' m')
})
