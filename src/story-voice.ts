import type { StoryPlay } from './story-play'
import type { AtlasId } from './story-atlas'
import { connectHandset, handsetClip } from './handset-sound'
import { storyVoiceClips as clips } from './story-voices'
import { heliVoiceId } from './flight-heli-cues'

// A line carried onto the road is shown for its clip's length even when
// nothing can be heard; a missing clip gets three seconds.
export function clipSeconds(id: string) {
  return clips[id]?.duration ?? 3
}
/** The longest an opening or ending line stands before the story moves on by itself. */
export function lineSeconds(id: string|undefined) {
  const clip = id && clips[id]
  return clip ? clip.duration + 1.5 : 6
}

// Vite supplies local asset URLs on desktop and data URLs in the standalone
// build. Node can exercise the transport with an injected decoder.
const urls = import.meta.env?.MODE
  ? import.meta.glob<string>('./story-voices/*.mp3', { query: '?url', import: 'default', eager: true })
  : {}

async function decode(ctx: AudioContext, id: string, signal: AbortSignal) {
  const url = urls[`./story-voices/${id}.mp3`]
  if (!url) return
  const response = await fetch(url, {signal})
  if (!response.ok || signal.aborted) return
  const bytes = await response.arrayBuffer()
  if (!signal.aborted) return ctx.decodeAudioData(bytes)
}

export function storyVoiceId(play: Pick<StoryPlay,'chapter'|'cue'>) {
  const {phase,index}=play.cue
  if (phase === 'done') return
  const own = phase === 'outro' && play.chapter.outro[index]?.cue
  if (own) return own
  return `${play.chapter.id}-${phase}-${index + 1}`
}

// After the introduction, only some captions have a voice. Match the phase
// as well as the index so a closing line never repeats the welcome.
const farewells = new Set<AtlasId>(['plane', 'haywing', 'birds', 'heli', 'quad', 'six', 'sled'])
export function activityVoiceId(id: AtlasId, phase: string, index: number) {
  if (id === 'heli' && phase === 'drive') return heliVoiceId(index)
  // Gummi speaks through the mission's own kit there.
  if (id === 'bakery') return
  // The three captains of kubb each have their own ending.
  if (phase === 'outro' && id === 'kubb') return `host-kubb-outro-${index + 1}`
  if (phase === 'outro' && id === 'quad' && index === 1) return 'host-quad-outro-2'
  if (phase === 'outro' && index === 0 && farewells.has(id)) return `host-${id}-outro-1`
  if (id === 'christmas') {
    if (phase === 'drive' && index > 0) return `host-christmas-drive-${index + 1}`
    if (phase === 'finale') return `host-christmas-finale-${index + 1}`
  }
}

type Cue = {
  play?: StoryPlay
  id: string
  request: AbortController
  timer?: ReturnType<typeof setTimeout>
  caption?: ReturnType<typeof setTimeout>
  ended?: boolean
  unavailable?:boolean
  onEnd?: () => void
  buffer?: AudioBuffer
  offset: number
  radio: boolean
  handset?: AudioBuffer
  /** By the clock of the sound: whoever has not begun by then says nothing at all. */
  by?: number
}

// Keep only the current line. Changing targets within a step or switching the
// caption language must not replay a line that has already finished.
export class StoryVoice {
  private cue?: Cue
  private source?: AudioBufferSourceNode
  private disconnectHandset?: () => void
  // Map pins and the latest exchange are revisited often. Bound decoded
  // samples independently from the compressed offline collection.
  private readonly recent=new Map<string, AudioBuffer>()
  private started = 0
  private enabled = false

  constructor(
    private readonly ctx: AudioContext,
    private readonly output: AudioNode,
    private readonly duck: (speaking: boolean) => void,
    private readonly load = decode,
  ) {}

  /** Includes the time spent waiting for the local recording. */
  get pending() {return !!this.cue && !this.cue.ended && !this.cue.unavailable && !this.missed(this.cue)}
  /** It was only to be said at once, and the moment has gone by. */
  private missed({by,offset}:Cue) {return by !== undefined && !offset && !this.source && this.ctx.currentTime > by}

  get transmitting(): boolean {
    return !!this.source?.buffer && !!this.cue?.radio && (!this.ctx.state || this.ctx.state === 'running')
      && this.ctx.currentTime - this.started < this.source.buffer.duration
  }

  line(play?: StoryPlay, onEnd?: () => void, radio = false) {
    if (play || this.cue?.play) this.select(play && storyVoiceId(play), play, onEnd, 0, radio || !!play?.overRadio)
  }

  host(id?: AtlasId, index = 0, onEnd?: () => void, radio = false) {
    if (id && id !== 'year') this.select(`host-${id}-${index + 1}`, undefined, onEnd, 0, radio)
    else if (this.cue && !this.cue.play) this.clear()
  }

  activity(id: AtlasId, phase: string, index: number, radio: boolean) {
    const key = activityVoiceId(id, phase, index)
    // These begin by themselves while the host still speaks. The sentence is finished.
    if (!key && phase === 'drive' && ['kubb','birds','quad','six','sled'].includes(id) && this.greeting(id)) return
    // A driving call must never advance the trip or dismiss the last caption.
    if (key) this.select(key, undefined, undefined, 0, radio)
    else if (radio) this.signal(id, phase, index)
    else this.clear()
  }

  private greeting(id: AtlasId) { return this.pending && !!this.cue?.id.match(`^host-${id}-\\d`) }

  /** The road without a caller: a welcome that still speaks is finished, then nobody does. */
  quiet(id: AtlasId) { if (!this.greeting(id)) this.host() }

  // Calls without a recorded line get just a quick radio acknowledgement.
  // Use the speech transport so pause, skip and exit also stop the squelch.
  signal(id: AtlasId, phase: string, index: number) {
    const key = `signal-${id}-${phase}-${index}`
    if (this.cue?.id === key) return
    this.clear()
    this.cue = {id:key, request:new AbortController(), offset:0, radio:true}
    this.acknowledge(this.cue)
  }

  private acknowledge(cue: Cue) {
    if (!this.ctx.createBuffer) return
    const rate = this.ctx.sampleRate
    cue.buffer = this.ctx.createBuffer(1, Math.round(.35 * rate), rate)
    this.start()
  }

  // A scene's line by id, at once. onEnd fires only when a recording was
  // heard to its end; a scene's own clock moves it on without one. A radio
  // line that has no recording still gets the squelch of the handset.
  // late: seconds it may take to be read, for what is only said at once.
  play(id: string, onEnd?: () => void, radio = false, late?: number) {
    this.select(id, undefined, onEnd, 0, radio)
    if (this.cue && late !== undefined) this.cue.by = this.ctx.currentTime + late
  }

  // Seconds into the recording that sounds now.
  get position(): number | undefined {
    const length = this.source?.buffer?.duration
    if (!length || (this.ctx.state && this.ctx.state !== 'running')) return
    const at = this.ctx.currentTime - this.started
    return at < length ? at : undefined
  }

  // Any recorded clip by id, after focus has rested on its owner.
  say(id?: string, delay = 280) {
    this.select(id, undefined, undefined, delay)
  }

  pin(id?: AtlasId) {
    // Holding an arrow may move across several stops in one second.
    this.select(id && 'pin-' + id, undefined, undefined, 280)
  }

  clear() {
    if (!this.cue) return
    this.stop()
    this.cue.request.abort()
    clearTimeout(this.cue.timer)
    clearTimeout(this.cue.caption)
    this.cue = undefined
  }

  private select(id?: string, play?: StoryPlay, onEnd?: () => void, delay = 0, radio = false) {
    // Moving in or out of earshot only changes the next transmission.
    if (this.cue?.play === play && this.cue?.id === id) {
      if (!this.cue) return
      this.cue.onEnd = onEnd
      // The line already showing when the pedal departs is carried from here.
      if (play?.carried && !this.cue.caption && !this.cue.ended) this.caption(this.cue, clipSeconds(id!) * 1000)
      return
    }
    this.clear()
    if (!id) return
    const cue: Cue = {play, id, onEnd, radio, request: new AbortController(), offset: 0}
    this.cue = cue
    if (play?.carried) this.caption(cue, clipSeconds(id) * 1000)
    if (delay) cue.timer = setTimeout(() => this.read(cue), delay)
    else this.read(cue)
  }

  // With the voice off, silent or its clip missing, a caption timer ends a
  // line carried on the road. A clip that is audibly playing ends it itself.
  // Until the line moves on (the game may be paused), look again shortly.
  private caption(cue: Cue, ms: number) {
    cue.caption = setTimeout(() => {
      if (this.cue !== cue || cue.ended) return
      const playing = !!this.source && (!this.ctx.state || this.ctx.state === 'running')
      if (!playing) cue.onEnd?.()
      if (this.cue === cue && !cue.ended) this.caption(cue, 500)
    }, ms)
  }

  private read(cue: Cue) {
    const cached=this.recent.get(cue.id)
    const pending=cached?Promise.resolve(cached):this.load(this.ctx,cue.id,cue.request.signal)
    void pending.catch(() => undefined).then(buffer => {
      if (this.cue !== cue) return
      if (!buffer) {
        // Retain an unvoiced radio cue on the road if decoding failed. Never
        // trigger a conversation's natural-end callback with a radio burst.
        if (cue.radio && !cue.play && !cue.onEnd) this.acknowledge(cue)
        else cue.unavailable=true
        return
      }
      if(cached)this.recent.delete(cue.id)
      this.recent.set(cue.id,buffer)
      if(this.recent.size>6)this.recent.delete(this.recent.keys().next().value!)
      cue.buffer = buffer
      this.start()
    })
  }

  enable(enabled: boolean) {
    if (this.enabled === enabled) return
    this.enabled = enabled
    if (enabled) this.start()
    else this.stop()
  }

  private start() {
    const cue = this.cue
    if (!this.enabled || !cue?.buffer || this.source || cue.offset >= cue.buffer.duration) return
    // A count that comes after the throw is no count.
    if (this.missed(cue)) return this.clear()
    const buffer = cue.buffer
    const source = this.ctx.createBufferSource()
    if (cue.radio) {
      cue.handset ??= handsetClip(this.ctx, buffer)
      source.buffer = cue.handset
      this.disconnectHandset = connectHandset(this.ctx, source, this.output)
    } else {
      source.buffer = buffer
      source.connect(this.output)
    }
    source.onended = () => {
      if (this.source !== source) return
      cue.offset = buffer.duration
      cue.handset = undefined
      this.release(source)
      if (cue.ended) return
      if (!cue.play || storyVoiceId(cue.play) === cue.id) {
        cue.ended = true
        cue.onEnd?.()
      }
    }
    this.started = this.ctx.currentTime - cue.offset
    source.start(0, cue.offset)
    this.source = source
    this.duck(true)
  }

  private stop() {
    if (!this.source) return
    if (this.cue) this.cue.offset = Math.max(0, this.ctx.currentTime - this.started)
    this.source.onended = null
    this.source.stop()
    this.release(this.source)
  }

  private release(source: AudioBufferSourceNode) {
    source.disconnect()
    this.disconnectHandset?.()
    this.disconnectHandset = undefined
    this.source = undefined
    this.duck(false)
  }
}
