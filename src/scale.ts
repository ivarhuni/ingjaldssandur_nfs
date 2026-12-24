const major = [0, 2, 4, 5, 7, 9, 11]
/** The nth step of a major scale as a playback rate, 0 the first. */
export const step = (n:number) => 2 ** ((12 * Math.floor(n / 7) + major[n % 7]) / 12)
