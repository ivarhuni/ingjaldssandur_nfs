// Every story voice cue, merged from one JSON file per mission. A mission
// adds its own file and one import line here, in alphabetical order.
// manifest.json holds the cues recorded before the split.
import dilkar from './dilkar.json'
import endings from './endings.json'
import fishing from './fishing.json'
import fjallaskutl from './fjallaskutl.json'
import gongur from './gongur.json'
import heli from './heli.json'
import jol from './jol.json'
import jolakafbatur from './jolakafbatur.json'
import kappalisti from './kappalisti.json'
import kassabill from './kassabill.json'
import kassabillParts from './kassabill-parts.json'
import kastalinn from './kastalinn.json'
import lopapeysan from './lopapeysan.json'
import lummur from './lummur.json'
import manifest from './manifest.json'
import moka from './moka.json'
import motokross from './motokross.json'
import party from './party.json'
import plough from './plough.json'
import radio from './radio.json'
import rescue from './rescue.json'
import roadworks from './roadworks.json'
import sagaA1 from './saga-a1.json'
import sagaA2 from './saga-a2.json'
import sagaA3 from './saga-a3.json'
import sagaA4 from './saga-a4.json'
import sagaA5 from './saga-a5.json'
import sagaA6 from './saga-a6.json'
import sagaA7 from './saga-a7.json'
import story from './story.json'
import tasks from './tasks.json'
import thvottur from './thvottur.json'
import vindkarlinn from './vindkarlinn.json'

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

export const voiceParts: Record<string, VoiceManifest> = {dilkar, endings, fishing, fjallaskutl, gongur, heli, jol, jolakafbatur, kappalisti, kassabill,
  'kassabill-parts':kassabillParts, kastalinn, lopapeysan, lummur, manifest, moka, motokross, party, plough,
  radio, rescue, roadworks, 'saga-a1':sagaA1, 'saga-a2':sagaA2, 'saga-a3':sagaA3, 'saga-a4':sagaA4,
  'saga-a5':sagaA5, 'saga-a6':sagaA6, 'saga-a7':sagaA7, story, tasks, thvottur, vindkarlinn}
export const storyVoiceClips = mergeVoiceManifests(voiceParts)
