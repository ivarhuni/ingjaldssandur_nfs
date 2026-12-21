// Tap the mix before the limiter at the master fader. Duplicate its rumble
// filter so a phase shift at 20 Hz cannot be mistaken for attenuation.
export function limiterTap(master: AudioNode, meter: ChannelMergerNode, first: number) {
  const ctx = master.context
  const guard = new BiquadFilterNode(ctx, {type: 'highpass', frequency: 20, Q: Math.SQRT1_2})
  const pair = new ChannelSplitterNode(ctx, {numberOfOutputs: 2})
  master.connect(guard).connect(pair)
  pair.connect(meter, 0, first)
  pair.connect(meter, 1, first + 1)
}

// First pair = output, last pair = input. Report the percentage of the
// non-silent mix attenuated by more than 3 dB, compensating for lookahead.
export function over3dB(channels: Float32Array[], rate: number) {
  const latency = Math.round(.0015 * rate), [left, right] = channels, [a, b] = channels.slice(-2)
  let reduced = 0, measured = 0
  for (let i = 0; i < left.length - latency; i++) {
    const peak = Math.max(Math.abs(a[i]), Math.abs(b[i]))
    if (peak < 1e-5) continue
    const passed = Math.max(Math.abs(left[i + latency]), Math.abs(right[i + latency]))
    if (!Number.isFinite(passed + peak)) throw Error('Invalid sample at the limiter')
    if (passed < .70794578 * peak) reduced++
    measured++
  }
  if (!measured) throw Error('No input to the limiter')
  return 100 * reduced / measured
}
