import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { applySkyLighting, makeSky, skyDirection } from '../src/sky'
import { tracks } from '../src/tracks'

const skies = ['day', 'sunset', 'rain', 'aurora'] as const

test('High casts shadows from the course moon or the same key as the terrain', () => {
  try {
    activateGraphics({ quality: 'high' })
    for (const track of [...tracks, road624]) for (const light of skies) {
      const scene = new T.Scene()
      applySkyLighting(scene, track, light)
      const lamps = scene.children.filter(node => node instanceof T.DirectionalLight)
      assert.equal(lamps.length, 2)
      assert.ok(lamps[0].position.equals(skyDirection(track, light)), track.id)
      assert.ok(lamps[0].position.dot(lamps[1].position) < 0)
      if (light === 'sunset') {
        const { color: key } = lamps[0]
        const fill = scene.children.find(node => node instanceof T.HemisphereLight)!
        assert.ok(key.r > key.g && key.g > key.b)
        assert.ok(fill.color.b > fill.color.r)
      }
    }
  } finally { activateGraphics({ quality: 'low' }) }
})

test('snow reflects light back into the cars and sky only at High shader detail', () => {
  try {
    for (const shader of ['medium', 'high'] as const) for (const light of skies) {
      activateGraphics({ quality: shader === 'high' ? 'low' : 'high', graphics: { shader } })
      const results = [false, true].map(winter => {
        const scene = new T.Scene()
        applySkyLighting(scene, road624, light, winter)
        const fill = scene.children.find(node => node instanceof T.HemisphereLight)!
        const sky = makeSky(road624, light, winter)
        const { material, geometry } = sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>
        const { horizon, tile, winter: snow } = material.uniforms
        assert.equal(snow?.value, shader === 'high' ? undefined : 0)
        const said = new T.Color(sky.fog).convertLinearToSRGB().toArray(), meant = horizon.value.toArray() as number[]
        assert.ok(said.every((c, i) => Math.abs(c - Math.min(1, meant[i])) < .004))
        const data = tile.value.image.data
        material.dispose()
        geometry.dispose()
        return { fog: sky.fog, bounce: fill.groundColor.b, data }
      })
      const [summer, winter] = results
      assert.deepEqual(winter.data, summer.data)
      assert.equal(winter.fog !== summer.fog, shader === 'high')
      assert.equal(winter.bounce > summer.bounce, shader === 'high')
    }
  } finally { activateGraphics({ quality: 'low' }) }
})
