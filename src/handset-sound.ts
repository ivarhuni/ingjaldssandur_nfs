// The local recordings are mono. Put the radio sounds in a private copy so a
// pause, skip or replay has exactly one transport, and the dry cache stays dry.
export function handsetClip(ctx: BaseAudioContext, speech: AudioBuffer) {
  if (!ctx.createBuffer || !speech.getChannelData) return speech
  const { sampleRate: rate, length, duration } = speech
  const clip = ctx.createBuffer(1, length, rate)
  const pcm = clip.getChannelData(0)
  pcm.set(speech.getChannelData(0))

  let seed = length
  const draw = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  function burst(at: number, span: number, grit: number, level = 0, hz = 0, sweep = 0) {
    const start = Math.round(at * rate)
    const count = Math.round(span * rate)
    let phase = 0, next = 0, noise = 0
    for (let i = 0; i < count && start + i < length; i++) {
      // Keep the crackle in the same band on 44.1, 48 and 96 kHz devices.
      if (i >= next) {
        noise = 2 * draw() - 1
        next += rate / 12000
      }
      const u = i / count
      const envelope = Math.min(1, i / (.001 * rate), (1 - u) * 1.35) * (1 - .55 * u)
      phase += 2 * Math.PI * (hz + sweep * u) / rate
      pcm[start+i] += envelope * (grit * noise + (level ? level * Math.sin(phase) : 0))
    }
  }

  // Key down, receiver chirp, then short patches of interference separated
  // by real quiet. Leave hard consonants clear of any continuous noise.
  burst(0, .076, .125)
  burst(.012, .017, .071, .096, 650, -330)
  burst(.037, .052, .013, .059, 1090, 310)
  for (let t = .24 + draw() * .28; t < duration - .28; t += .29 + draw() * .55) {
    burst(t, .035 + draw() * .095, .021 + draw() * .018)
    for (let i = 0; i < 3; i++) burst(t + draw() * .048, .003 + draw() * .006, .04 + draw() * .03)
  }
  // Close the squelch and release the switch inside the recorded tail.
  if (duration > .25) {
    burst(duration - .115, .095, .116)
    burst(duration - .073, .034, .084)
    burst(duration - .027, .023, .04, .113, 740, -475)
  }
  return clip
}

// A small speaker loses bass and air, but retains Icelandic consonants.
export function connectHandset(ctx: BaseAudioContext, source: AudioNode, out: AudioNode) {
  if (!ctx.createBiquadFilter) {
    source.connect(out)
    return
  }
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 235
  high.Q.value = -3
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 3950
  low.Q.value = -3
  source.connect(high)
  high.connect(low)
  low.connect(out)
  return () => {
    high.disconnect()
    low.disconnect()
  }
}
