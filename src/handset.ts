import { storyVoiceId } from './story-voice'
import { tr } from './i18n'
import { roadworksRadio } from './roadworks-voice'
import type { AtlasId } from './story-atlas'
import type { StoryPlay } from './story-play'
import { heliRadio } from './flight-heli-cues'

// Use the recording IDs, independent of caption language and car position.
// A minigame can hold the preceding line even after the drive step changes.
// At the bridge Bettý calls from Sæból. Gauja starts the race in person.
// Mummi hands over the guitar and Árelía greets the crew at the lookout in person.
const calls=new Set([
  'sheep-drive-1','sheep-drive-2','mow-drive-1','mow-drive-2',
  'rake-drive-1','rake-drive-2','bale-drive-1','bale-drive-2',
  'wrap-drive-1','wrap-drive-2','feed-drive-1','feed-drive-2',
  'rubbish-drive-1','rubbish-drive-2','bonfire-drive-1',
  'snowmobile-drive-1','snowmobile-drive-2','rally-intro-1','rally-drive-1','rally-drive-2',
])
export function storyCall(play: Pick<StoryPlay,'chapter'|'cue'>) {
  const id=storyVoiceId(play)
  return !!id && calls.has(id)
}

export function hostCall(id: AtlasId, phase: string | undefined, index: number) {
  if (id==='sled') return phase==='intro' // Kristján at Brekka
  if (id==='heli') return phase==='drive' && heliRadio(index) // past the two intro rows
  if (id==='plough') return phase==='drive' // Bettý at Sæból
  if (id==='christmas') return (phase==='intro' && index===2) || phase==='drive' ||
    (phase==='finale' && index===1)
  return id==='roadworks' && roadworksRadio(index)
}

export function handset(remote: boolean) {
  if (!remote) return ''
  return `<span class="handset" role="img" aria-label="${tr('Walkie-talkie','Talstöð')}">
    <svg aria-hidden="true" viewBox="0 0 56 72" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g transform="rotate(-10 26 44)" stroke="#0a2135" stroke-width="3">
        <path d="M16 29V7" stroke="white" stroke-width="10"/>
        <path d="M16 29V7" stroke-width="6"/>
        <path d="M32 30v-9h8v9" fill="#394c60"/>
        <rect x="8" y="25" width="36" height="44" rx="8" fill="#ffc442" stroke="white" stroke-width="5"/>
        <rect x="8" y="25" width="36" height="44" rx="8" fill="#ffa419"/>
        <rect x="12" y="28" width="28" height="36" rx="5" stroke="none" fill="#ffdf58"/>
        <rect x="5" y="35" width="6" height="15" rx="2" fill="#ff633d"/>
        <rect x="15" y="31" width="22" height="13" rx="3" fill="#102d43" stroke="none"/>
        <circle class="handset-led" cx="21.5" cy="37.5" r="4.7" stroke="none"/>
        <path d="M28 38h4" stroke="white"/>
        <path d="M18 49h16m-16 5h16m-14 5h12"/>
      </g>
      <g class="handset-signal" stroke="#73f8ff" stroke-width="3.5">
        <path d="M18 15q5-3 8 2"/><path d="M17 9q10-5 16 5"/><path d="M17 3q15-5 22 8"/>
      </g>
    </svg>
  </span>`
}
