// Every engine of the game: src/engine-core-worklet.js with the machines of src/engine-specs.ts.
import { EngineCore } from '../../../src/engine-core-worklet.js'
import { engineSpecs, engineVoices, type EngineSpec } from '../../../src/engine-specs'
import type { EngineSubject } from '../subjects'

export const subjects: readonly EngineSubject[] = engineVoices.map(id => {
  const spec: EngineSpec = engineSpecs[id], cylinders = spec.fire.length
  return {
    kind: 'engine', id, take: 'next', cylinders, idle: spec.idle, red: spec.red,
    ...(spec.twoStroke ? {twoStroke: true as const} : {}),
    ...(id.startsWith('massey') ? {diesel: true as const} : {}),
    beat: id.startsWith('legacy') ? 'boxer' : id === 'motorbike' ? 'vee' : cylinders === 4 ? 'even-four' : 'other',
    create: rate => new EngineCore(rate, spec),
  }
})
