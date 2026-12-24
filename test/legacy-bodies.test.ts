import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Color, MeshPhysicalMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { Coach } from '../src/coachwork'
import { lacquer } from '../src/lacquer'

const measure = (id: string) => {
  const b = readFileSync(new URL('../public/cars/' + id + '.car', import.meta.url))
  return new Coach(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer).measure
}

test('grandfather’s wagon is solid enamel with warm bulbs, the saloon metallic with nothing to wipe', () => {
  const wagon = measure('legacy01'), saloon = measure('legacy03')
  assert.ok(wagon.enamel && wagon.halogen && !wagon.saloon)
  assert.ok(saloon.saloon && !saloon.enamel && !saloon.halogen)
  assert.ok(saloon.height < wagon.height && saloon.deck < wagon.deck, 'three boxes, and lower')
})

test('enamel and metallic are two different paints', () => {
  const made = (solid: boolean) => {
    const material = lacquer(new MeshPhysicalMaterial({ color: '#cd192e' }), new Color('#cd192e'), solid)
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: ['common', 'clearcoat_normal_fragment_maps', 'aomap_fragment'].map(n => '#include <' + n + '>').join('\n') }
    material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, undefined as unknown as WebGLRenderer)
    return { material, code: shader.fragmentShader }
  }
  const solid = made(true), metal = made(false)
  assert.ok(solid.material.metalness === 0 && metal.material.metalness > .5)
  assert.notEqual(solid.code, metal.code)
  // Without a key of its own one of them would be drawn with the other's program.
  assert.notEqual(solid.material.customProgramCacheKey(), metal.material.customProgramCacheKey())
})
