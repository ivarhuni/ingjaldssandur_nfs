// Every story voice cue, merged from one JSON file per mission. A mission
// adds its own file and one import line here, in alphabetical order.
// manifest.json holds the cues recorded before the split.
import bakery from './bakery.json'
import heli from './heli.json'
import manifest from './manifest.json'
import roadworks from './roadworks.json'

export type VoiceClip = {speaker: string, text: string, duration: number, file: string}
export type VoiceManifest = Record<string, VoiceClip>

// A cue id names its MP3, so the same id in two files is a mistake.
export function mergeVoiceManifests(parts: Record<string, VoiceManifest>): VoiceManifest {
  const merged: VoiceManifest = {}
  const owner: Record<string, string> = {}
  for (const [name, part] of Object.entries(parts)) {
    for (const [id, clip] of Object.entries(part)) {
      if (Object.hasOwn(merged, id)) throw new Error(`Story voice ${id} is in both ${owner[id]}.json and ${name}.json`)
      merged[id] = clip
      owner[id] = name
    }
  }
  return merged
}

export const voiceParts: Record<string, VoiceManifest> = {bakery, heli, manifest, roadworks}
export const storyVoiceClips = mergeVoiceManifests(voiceParts)
