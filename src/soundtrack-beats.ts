// Written by scripts/sound-lab/beats.ts: seconds of one beat, and the time of a
// beat near the start. Songs that wander from a steady tempo are left out.
export const soundtrackBeats: Readonly<Record<string, readonly [beat: number, first: number]>> = {
  'back-on-a-mission': [0.57142, 0.273],
  'mind-killer': [0.33333, 0.232],
  'rush-hour': [0.44163, 0.040],
  'nothing-but-you': [0.46202, 0.288],
}
