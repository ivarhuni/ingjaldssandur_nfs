// The silk game's award belongs to one deck, and nobody paints a game that
// nobody explains: no deck wears the apron of three colours, on any card.
// This file checks today's (v4) cards; test/piece-air-feel.test.ts runs the
// same check on the long cards.
import assert from 'node:assert/strict'
import test from 'node:test'
import { silkDecks } from './silk-decks'
import { racingTracks } from '../src/tracks'

test('on every v4 card the deck that awards the silk colours still counts, and no deck wears an apron of three colours', () => {
  let counting = 0
  for (const track of racingTracks) {
    for (const deck of silkDecks(track)) {
      assert.equal(deck.apron, 0, track.id + ' deck at ' + deck.start + ' m')
      assert.equal(deck.awards, deck.silk, track.id + ' deck at ' + deck.start + ' m awards a colour')
      if (deck.silk) counting++
    }
  }
  assert.ok(counting >= 10, counting + ' decks count')
})
