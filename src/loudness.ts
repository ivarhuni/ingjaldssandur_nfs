// Integrated loudness after ITU-R BS.1770 / EBU R128: K-weighting (a high
// shelf and a high-pass, derived for any sample rate as in libebur128),
// 400 ms blocks every 100 ms, an absolute gate at -70 LUFS and a relative
// gate 10 LU under the ungated level. Stereo channels weigh 1 each.

type Biquad = readonly [b0:number, b1:number, b2:number, a1:number, a2:number]

export function kWeighting(sampleRate:number):[Biquad, Biquad] {
  let f0 = 1681.974450955533, Q = .7071752369554196
  let K = Math.tan(Math.PI * f0 / sampleRate)
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** .4996667741545416
  let a0 = 1 + K / Q + K * K
  const shelf:Biquad = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0,
    2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
  f0 = 38.13547087602444; Q = .5003270373238773
  K = Math.tan(Math.PI * f0 / sampleRate)
  a0 = 1 + K / Q + K * K
  const highPass:Biquad = [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
  return [shelf, highPass]
}

// LUFS, or -Infinity when nothing passes the absolute gate.
export function integratedLoudness(channels:readonly Float32Array[], sampleRate:number) {
  const step = Math.round(sampleRate / 10), length = channels[0]?.length ?? 0
  const steps = Math.floor(length / step)
  if (steps < 4) return -Infinity
  // Mean square of the K-weighted signal per 100 ms step, summed over channels.
  const power = new Float64Array(steps)
  const [s, h] = kWeighting(sampleRate)
  for (const x of channels) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let k = 0; k < steps; k++) {
      let sum = 0
      for (let i = k * step, end = i + step; i < end; i++) {
        const v = x[i]
        const y = s[0] * v + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2
        x2 = x1; x1 = v
        const z = h[0] * y + h[1] * y1 + h[2] * y2 - h[3] * z1 - h[4] * z2
        y2 = y1; y1 = y
        z2 = z1; z1 = z
        sum += z * z
      }
      power[k] += sum / step
    }
  }
  const blocks:number[] = []
  for (let k = 0; k + 4 <= steps; k++) blocks.push((power[k] + power[k + 1] + power[k + 2] + power[k + 3]) / 4)
  const lufs = (z:number) => -.691 + 10 * Math.log10(z)
  const mean = (list:number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const loud = blocks.filter(z => lufs(z) > -70)
  if (!loud.length) return -Infinity
  const gate = lufs(mean(loud)) - 10
  return lufs(mean(loud.filter(z => lufs(z) > gate)))
}

// Decode once at a reduced rate and measure. A five-minute song decodes to
// about 38 MB of floats for a moment. Undefined where Web Audio is missing,
// the file is too large or will not decode.
const measureRate = 32000
export async function measureLoudness(file:Blob):Promise<number|undefined> {
  if (typeof OfflineAudioContext === 'undefined' || file.size > 80 * 1024 * 1024) return
  try {
    const ctx = new OfflineAudioContext(1, 1, measureRate)
    const audio = await ctx.decodeAudioData(await file.arrayBuffer())
    const channels = Array.from({length:Math.min(2, audio.numberOfChannels)}, (_, i) => audio.getChannelData(i))
    // A mono file plays on both speakers.
    if (channels.length === 1) channels.push(channels[0])
    const lufs = integratedLoudness(channels, audio.sampleRate)
    return Number.isFinite(lufs) ? Math.round(lufs * 10) / 10 : undefined
  } catch {
    return undefined
  }
}
