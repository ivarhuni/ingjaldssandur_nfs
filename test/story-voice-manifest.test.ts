import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { mergeVoiceManifests, storyVoiceClips, voiceParts } from '../src/story-voices'

const dir = new URL('../src/story-voices/', import.meta.url)

test('a voice cue id in two mission files is rejected', () => {
  const clip = {speaker: 'betty', text: 'Hæ!', duration: 1, file: 'pin-heli.mp3'}
  assert.throws(() => mergeVoiceManifests({heli: {'pin-heli': clip}, manifest: {'pin-heli': clip}}),
    /pin-heli.*heli\.json.*manifest\.json/)
  assert.deepEqual(mergeVoiceManifests({heli: {'pin-heli': clip}, roadworks: {}}), {'pin-heli': clip})
})

test('every mission voice file is imported once, in alphabetical order', () => {
  const files = readdirSync(dir).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort()
  const source = readFileSync(new URL('index.ts', dir), 'utf8')
  const imports = [...source.matchAll(/^import (\w+) from '\.\/([\w-]+)\.json'$/gm)].map(m => m[2])
  assert.deepEqual(imports, files)
  assert.deepEqual(Object.keys(voiceParts), files)
  for (const name of ['heli', 'kappalisti', 'lummur', 'radio', 'roadworks']) assert(files.includes(name), name + '.json')
})

test('the combined voice count equals the sum of the parts and every cue owns a separate MP3', () => {
  for(let n=1;n<=7;n++)assert.ok(voiceParts['saga-a'+n])
  const parts = Object.values(voiceParts)
  assert.equal(Object.keys(storyVoiceClips).length, parts.reduce((n, part) => n + Object.keys(part).length, 0))
  assert.equal(Object.keys(voiceParts.kappalisti).length, 26)
  assert.equal(Object.keys(voiceParts.radio).length, 37, 'Útvarp Sandur has 37 items')
  for (const [id, clip] of Object.entries(storyVoiceClips)) {
    assert.equal(clip.file, id + '.mp3', id)
    assert(existsSync(new URL(clip.file, dir)), id)
  }
  const mp3s = readdirSync(dir).filter(name => name.endsWith('.mp3')).sort()
  assert.deepEqual(mp3s, Object.values(storyVoiceClips).map(c => c.file).sort())
})
