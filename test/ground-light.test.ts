import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import { landLook } from '../src/ground/land-glsl'
import { evenLightGLSL, openSky } from '../src/ground/means'
import { groundGLSL, grounds } from '../src/material-glsl'
import { bodyOf, sum } from './glsl-sums'

const groundShade = sum(bodyOf(groundGLSL, 'groundShade'))
const known = Object.fromEntries([...evenLightGLSL.matchAll(/(ground\w+)\[\d+\] = (float\[\]\([^)]*\))/g)].map(([, name, list]) => [name, sum(list)({})]))
const production = sum(bodyOf(evenLightGLSL, 'evenLight'), { ...known, groundShade: (g: object, high: number) => groundShade({ g, high }) })
/** The function of the shader itself, worked out in numbers: how much sun and how much sky. */
const evenLight = (id: string, open: number, high: number): number[] => production({ id: grounds.indexOf(id as never), g: { open }, high })

const tools = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error === undefined
/** The plane of the sheet that says how much sky a point sees: the third of the four small ones (material-upload.ts). */
function sky(id: string) {
  const file = join(import.meta.dirname, '../public/materials', id + '-n.webp')
  const run = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'crop=iw/4:ih/3:iw/2:ih*2/3', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 26 })
  assert.equal(run.status, 0, String(run.stderr))
  return run.stdout
}

test('the pictures of plants that the land lays near the lens let as much light through as the table says', { skip: !tools && 'needs ffmpeg' }, () => {
  for (const [id, [open, gap]] of Object.entries(openSky)) {
    const seen = sky(id), mean = (of: (v: number) => number) => seen.reduce((sum, v) => sum + of(v / 255), 0) / seen.length
    assert.ok(Math.abs(mean(v => v) - open) < .02, id + ' sees ' + mean(v => v).toFixed(3) + ' of the sky')
    assert.ok(Math.abs(mean(v => v ** 1.5) - gap) < .02, id + ' keeps ' + mean(v => v ** 1.5).toFixed(3) + ' of a low sun')
    // What the shader's own function makes of it is the light of the place itself, at noon, in the evening and under the moon.
    for (const high of [.51, .26, .16]) {
      const light = Array.from({ length: 256 }, (_, v) => evenLight(id, v / 255, high)), sun = mean(v => light[Math.round(255 * v)][0]), day = mean(v => light[Math.round(255 * v)][1])
      assert.ok(sun > .9 && sun < 1.05, id + ' under a sun at ' + high + ': ' + sun.toFixed(2))
      assert.ok(day > .93 && day < 1.05, id + ' under the sky: ' + day.toFixed(2))
    }
  }
})

test('what the shader works out near the lens is light, whichever picture lies there', () => {
  for (const [name, wanted] of [['groundSky', 0], ['groundGap', 1]] as const) {
    const list = JSON.parse('[' + evenLightGLSL.match(new RegExp(name + '\\[\\d+\\] = float\\[\\]\\(([^)]*)\\)'))![1].replace(/\b0+(?=\d)/g, '') + ']') as number[]
    assert.deepEqual(list, grounds.map(id => openSky[id as keyof typeof openSky]?.[wanted] ?? 1), name)
  }
  for (const [id, [open, gap]] of Object.entries(openSky)) {
    // A point that sees as much as the mean of its picture has all the sky; under a low sun one with the mean gap has all the sun.
    assert.ok(Math.abs(evenLight(id, open, .5)[1] - 1) < .01, id)
    assert.ok(Math.abs(evenLight(id, gap ** (2 / 3), .2)[0] - 1) < .01, id)
    // The gaps between the stems stay darker than the tips, and nothing glares.
    const [deep, tip] = [.1, 1].map(seen => evenLight(id, seen, .51))
    assert.ok(deep[0] < .7 && deep[1] < .3 && tip[0] > 1.3 && tip[1] > 1.5 && Math.max(...tip) <= 2.2, id + ' ' + [deep, tip].join(' | '))
  }
})

test('the ground near the lens is as light as the ground far off: both shares of its light are even', () => {
  assert.match(landLook.surface, /vec2 even = evenLight\(id, near, max\(0\., dot\(up, sunWay\)\)\);\s*sunlit = mix\(1\., even\.x, close\);/)
  assert.match(landLook.surface, /g\.open = mix\(1\., even\.y, close\);/)
  // Every picture the land can choose there is in the table.
  const chosen = [...landLook.surface.matchAll(/int id = ([^;]*);/g)][0][1].match(/GROUND_\w+/g)!
  for (const name of new Set(chosen)) assert.ok(name.slice(7).toLowerCase() in openSky, name)
  assert.equal(evenLightGLSL.match(/groundSky\[\d+\] = float\[\]\(([^)]*)\)/)![1].split(',').length, grounds.length)
})
