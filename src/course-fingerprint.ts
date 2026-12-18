import { courseCard, type CourseCard } from './course-cards'
import { racingTracks } from './tracks'
import type { Track } from './types'

// Keys sorted at every depth, so only values decide the text.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().filter(k => (value as Record<string, unknown>)[k] !== undefined)
      .map(k => JSON.stringify(k) + ':' + canonical((value as Record<string, unknown>)[k])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}

// The language-independent layout of a card: everything a race or its
// drawing reads, never prose (descriptions and notes follow the language).
// A piece's lap-two dress and costume are art only.
function layout(card: CourseCard | undefined) {
  if (!card) return null
  const { plan, width, grade, difficulty, rows, forks, anchors, links, badge, silk, quiet } = card
  const pieces = card.pieces.map(({ lap2: _lap2, costume: _costume, ...piece }) => piece)
  return { plan, width, grade, difficulty, pieces, rows, forks, anchors, links, badge, silk, quiet }
}

// Hosts and guests compare this in the LAN hand-shake. It changes with any
// circuit's id or order, its lap length to the millimetre, or anything in its
// card's layout, so a layout change that misses the protocol bump still
// refuses the join.
export function courseFingerprint(circuits: readonly Track[] = racingTracks,
    card: (track: Track) => CourseCard | undefined = courseCard): string {
  const text = canonical(circuits.map(track => [track.id, Math.round(track.length * 1000), layout(card(track))]))
  // 32-bit FNV-1a over UTF-16 code units: the same in the renderer and tests.
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}
