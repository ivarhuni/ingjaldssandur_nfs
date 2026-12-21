import type { Door } from './menu-world'

// The family voice a door plays once focus rests on it (decision 4.4). Step 0
// knows only Saga, with its existing clip; Lane D adds the other doors' lines.
let spoke = -Infinity
export function menuVoice(door: Door, now: number): string | undefined {
  if (door !== 'story' || now - spoke < 60000) return
  spoke = now
  return 'pin-year'
}
