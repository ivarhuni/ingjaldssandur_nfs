// The silk game's paint and its award belong to one deck: the apron knots
// are painted only on the deck whose lip awards a colour, on every card.
// This file checks today's (v4) cards; test/piece-air-feel.test.ts runs the
// same check on the long cards.
import assert from 'node:assert/strict'
import test from 'node:test'
import { silkDecks } from './silk-decks'
import { racingTracks } from '../src/tracks'

test('on every v4 card only the deck that awards the silk colours wears the silk apron', () => {
  let painted = 0
  for (const track of racingTracks) {
    for (const deck of silkDecks(track)) {
      assert.equal(deck.apron > 0, deck.silk, track.id + ' deck at ' + deck.start + ' m: ' + deck.apron + ' apron vertices')
      assert.equal(deck.awards, deck.silk, track.id + ' deck at ' + deck.start + ' m awards a colour')
      if (deck.silk) painted++
    }
  }
  assert.ok(painted >= 10, painted + ' painted decks')
})
