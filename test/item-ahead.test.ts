import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

// Whoever makes a weapon keeps its shape for all that follow, so each preset
// starts in a process of its own, as a page does.
const cold = (quality: string, script: string) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '--eval', `
    const { activateGraphics } = await import('./src/graphics.ts')
    const { itemSteps } = await import('./src/item-ahead.ts')
    const { drain } = await import('./src/steps.ts')
    activateGraphics({ quality: '${quality}' })
    ${script}`], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' })
  assert.equal(status, 0, stderr.slice(0, 900))
  return stdout.trim()
}

for (const quality of ['low', 'medium', 'high']) test('the first race of a visit gets every weapon it can deal, on ' + quality, () => {
  assert.equal(cold(quality, `
    drain(itemSteps('brekka'))
    const { baleFlight } = await import('./src/item-home-models.ts'), { roll, shadow } = baleFlight()
    console.log(Object.keys(roll.attributes).sort().join(), Object.keys(shadow.attributes).sort().join())`),
  quality === 'high' ? 'coat,color,grain,normal,position coat,color,grain,normal,position' : 'color,position color,position')
})
