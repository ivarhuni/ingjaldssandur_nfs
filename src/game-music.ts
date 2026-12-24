import type { MusicLibrary, MusicTrack } from './music-library'
import { soundtrack } from './soundtrack-list'

const preference = 'sandur.game-playlist'
type Library = Pick<MusicLibrary,'tracks'|'ready'|'subscribe'|'getFile'>
type Page = {
  location: Pick<Location,'protocol'>
  getElementById(id: string): Pick<Element,'textContent'> | null
}

// The catalogue recognizes e.g. both LAX and LAX (Clean Album Version).
// Hide alternate cuts of the same song when a user turns their copy off.
function songKey(track: MusicTrack) {
  const title = track.title.split(' (')[0].toLowerCase().replace(/^the /, '')
  const artist = track.artist.split(/ feat\. |, /i)[0].toLowerCase()
  return (artist === 'adam freeland' ? 'freeland' : artist) + '/' + title
}

function preferences() {
  try { return window.localStorage } catch { return undefined }
}

// This is a playback view. Only the player's own files belong in IndexedDB.
export class GameMusic {
  /** The menu songs as listed, the race songs shuffled once a launch: the first
      race does not always open with the same song, and each song is heard once
      before any comes again. */
  private readonly shipped: readonly (typeof soundtrack[number])[]
  private included = true
  saved = true

  constructor(private readonly library: Library,
              private readonly page: Page | undefined = typeof document === 'undefined' ? undefined : document,
              private readonly storage: Pick<Storage,'getItem'|'setItem'> | undefined = preferences(),
              random: () => number = Math.random) {
    const race = soundtrack.filter(song => song.place === 'race')
    for (let i = race.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[race[i], race[j]] = [race[j], race[i]]
    }
    this.shipped = [...soundtrack.filter(song => song.place === 'menu'), ...race]
    try { this.included = storage?.getItem(preference) !== 'off' } catch { this.saved = false }
  }

  get enabled() { return this.included }

  set enabled(value: boolean) {
    this.included = value
    try {
      this.storage?.setItem(preference, value ? 'on' : 'off')
      this.saved = !!this.storage
    } catch { this.saved = false }
  }

  get ready() { return this.library.ready }
  subscribe(listener: () => void) { return this.library.subscribe(listener) }

  get tracks(): readonly MusicTrack[] {
    const custom = this.library.tracks
    if (!this.included || !this.page) return custom
    const menu = custom.some(t => t.place === 'menu' || t.place === 'both')
    const race = custom.some(t => t.place === 'race' || t.place === 'both')
    if (menu && race) return custom
    // Turning off the last imported copy must not bring back the same recording.
    const off = new Set(custom.filter(t => t.place === 'off').map(songKey))
    const defaults = this.shipped.filter(song => !(song.place === 'menu' ? menu : race) &&
      !off.has(songKey(song)))
    return [...custom, ...defaults]
  }

  async getFile(id: string, signal: AbortSignal): Promise<Blob | undefined> {
    const song = soundtrack.find(t => t.id === id)
    if (!song) return this.library.getFile(id)
    if (!this.page || !this.included || signal.aborted) return
    // The portable HTML embeds compressed songs separately. Decode only the
    // selected one and never request a sibling file on file://.
    const embedded = this.page.getElementById('song-' + id)
    if (embedded) {
      const data = embedded.textContent?.trim()
      if (!data) return
      const native = (Uint8Array as typeof Uint8Array & {
        fromBase64?(data: string): Uint8Array<ArrayBuffer>
      }).fromBase64
      if (native) return new Blob([native(data)], {type:'audio/mpeg'})
      const binary = atob(data)
      const bytes = new Uint8Array(binary.length)
      for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i)
      return new Blob([bytes], {type:'audio/mpeg'})
    }
    if (this.page.location.protocol === 'file:') return
    const response = await fetch('./soundtrack/' + song.file, {signal})
    if (response.ok) return response.blob()
  }
}
