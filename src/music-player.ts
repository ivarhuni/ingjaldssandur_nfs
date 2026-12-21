import { menuOpener } from './music-catalog'
import type { MusicLibrary, MusicTrack } from './music-library'
import { songTrim } from './music-loudness'

type Channel = 'menu' | 'race'
type Stream = { play(): Promise<void>, close(): number, time?(): number }
type OpenStream = (file: Blob, offset: number, ended: () => void, failed: () => void, track: MusicTrack) => Stream

// Stream a single local recording through the same gain and limiter as the score.
// A full-length song can be hundreds of MB when decoded to stereo floats.
// Each stream carries its own loudness trim, so a song never starts at the
// previous song's level.
export function localStream(ctx: AudioContext, output: GainNode): OpenStream {
  return (file, offset, ended, failed, track) => {
    const clip = new Audio()
    const source = ctx.createMediaElementSource(clip)
    const trim = new GainNode(ctx, {gain: songTrim(track)})
    const url = URL.createObjectURL(file)
    const close = () => {
      const time = clip.currentTime
      clip.onended = clip.onerror = null
      clip.pause()
      source.disconnect()
      trim.disconnect()
      clip.removeAttribute('src')
      clip.load()
      URL.revokeObjectURL(url)
      return time
    }
    try {
      source.connect(trim).connect(output)
      clip.onended = ended
      clip.onerror = failed
      clip.src = url
      if (offset > 0) clip.currentTime = offset
      return { play: () => clip.play(), close, time: () => clip.currentTime }
    } catch (error) {
      close()
      throw error
    }
  }
}

type PlaybackPosition = { id: string, offset: number }
type Selection = {
  track: MusicTrack
  offset: number
  state: 'loading' | 'playing' | 'blocked'
  request: AbortController
  stream?: Stream
  timeout?: ReturnType<typeof setTimeout>
}

export class MusicPlayer {
  private channel?: Channel
  private selection?: Selection
  private ready = false
  private resume?: PlaybackPosition
  private menuResume?: PlaybackPosition
  private readonly previous: Partial<Record<Channel,string>> = {}
  private readonly failed = new Set<string>()
  /** Útvarp Sandur (src/valley-radio.ts) may speak before a song starts from
      its beginning. The song waits for the returned promise. */
  interlude?: (signal: AbortSignal) => Promise<void> | undefined

  constructor(private readonly library: Pick<MusicLibrary,'tracks'|'ready'|'subscribe'> & {
                getFile(id: string, signal: AbortSignal): Promise<Blob | undefined>
              },
              private readonly open: OpenStream, private readonly changed: () => void) {
    library.subscribe(() => this.refresh())
    void library.ready.then(() => {
      this.ready = true
      this.refresh()
    }, () => { /* Storage unavailable. Keep the original score. */ })
  }

  get nowPlaying() {
    return this.selection?.state === 'playing' ? this.selection.track : undefined
  }

  get loading() { return this.selection?.state === 'loading' }

  /** The song that sounds and where it is, in seconds. */
  get playhead() {
    const current = this.selection, time = current?.state === 'playing' ? current.stream?.time?.() : undefined
    return time === undefined ? undefined : { id: current!.track.id, time }
  }

  mode(channel?: Channel) {
    if (this.channel === channel) return
    this.channel = channel
    this.select(false)
  }

  refresh() {
    this.failed.clear()
    if (!this.library.tracks.some(t => t.id === this.previous.menu && (t.place === 'menu' || t.place === 'both'))) {
      delete this.previous.menu
      this.menuResume = undefined
    }
    this.select(false)
  }

  next() {
    if (this.channel) {
      this.failed.clear()
      this.select(true)
    }
  }

  // A browser that requires a fresh user gesture can retry the same element.
  unlock() {
    const current = this.selection
    if (current?.state === 'blocked') void this.play(current)
  }

  private close() {
    const old = this.selection
    if (!old) return
    this.selection = undefined
    old.request.abort()
    clearTimeout(old.timeout)
    const offset = old.stream?.close() ?? old.offset
    const position = { id: old.track.id, offset }
    if (old.track.place === 'menu' && this.channel !== 'menu') this.menuResume = position
    else if (!this.channel) this.resume = position
  }

  private select(advance: boolean) {
    if (!this.ready) return
    const channel = this.channel
    if (!channel) {
      this.close()
      this.changed()
      return
    }
    const tracks = this.library.tracks.filter(t => t.place === channel || t.place === 'both')
    const current = this.selection
    const keep = tracks.find(t => t.id === current?.track.id)
    if (!advance && keep && current) {
      current.track = keep
      this.previous[channel] = keep.id
      if (channel === 'menu') this.menuResume = undefined
      this.changed()
      return
    }
    // A race interrupts the menu playlist. Keep its playhead even if the
    // racing song is muted before the player returns to the garage.
    this.close()
    const resume = !advance && tracks.some(t => t.id === this.resume?.id) ? this.resume :
      !advance && channel === 'menu' ? this.menuResume : undefined
    this.resume = undefined
    if (channel === 'menu') this.menuResume = undefined
    let opener: MusicTrack | undefined
    if (channel === 'menu' && !advance && !this.previous.menu) {
      const available = tracks.filter(t => t.artist === menuOpener.artist && !this.failed.has(t.id))
      opener = available.find(t => t.title === menuOpener.title) ??
        available.find(t => t.title === 'Riders on the Storm')
    }
    const last = keep?.id ?? this.previous[channel]
    const start = tracks.findIndex(t => t.id === last) + 1
    const track = tracks.find(t => t.id === resume?.id) ?? opener ??
      tracks.slice(start).concat(tracks.slice(0,start)).find(t => !this.failed.has(t.id))
    if (track) {
      const next: Selection = { track, request: new AbortController(), offset: resume?.id === track.id ? resume.offset : 0, state: 'loading' }
      this.selection = next
      this.previous[channel] = track.id
      // Give hosted downloads a separate budget from audio decoder startup.
      const web = typeof location !== 'undefined' && /^https?:$/.test(location.protocol)
      this.watch(next, web ? 120000 : 12000)
      void this.load(next)
    }
    this.changed()
  }

  private watch(item: Selection, timeout = 12000) {
    clearTimeout(item.timeout)
    // Some media backends leave play() pending forever on truncated files.
    item.timeout = setTimeout(() => this.fail(item), timeout)
  }

  private fail(item: Selection) {
    if (this.selection !== item) return
    this.failed.add(item.track.id)
    this.select(true)
  }

  private async load(item: Selection) {
    try {
      const file = await this.library.getFile(item.track.id, item.request.signal)
      if (this.selection !== item) return
      if (!file?.size) return this.fail(item)
      const gap = item.offset ? undefined : this.interlude?.(item.request.signal)
      if (gap) {
        clearTimeout(item.timeout)
        await gap.catch(() => {})
        if (this.selection !== item) return
      }
      this.watch(item)
      item.stream = this.open(file, item.offset,
        () => { if (this.selection === item) this.select(true) },
        () => this.fail(item), item.track)
      await this.play(item)
    } catch {
      this.fail(item)
    }
  }

  private async play(item: Selection) {
    if (item.state === 'blocked') {
      item.state = 'loading'
      this.watch(item)
    }
    try {
      await item.stream!.play()
    } catch (error) {
      if (this.selection !== item) return
      if ((error as Error)?.name !== 'NotAllowedError') return this.fail(item)
      clearTimeout(item.timeout)
      item.state = 'blocked'
      this.changed()
      return
    }
    if (this.selection !== item) return
    clearTimeout(item.timeout)
    item.state = 'playing'
    this.changed()
  }
}
