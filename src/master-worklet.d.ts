export class PeakLimiter {
  constructor(rate: number)
  readonly delay: number
  readonly gain: number
  readonly reduced: number
  process(left: Float32Array, right: Float32Array, outLeft: Float32Array, outRight: Float32Array): void
}
