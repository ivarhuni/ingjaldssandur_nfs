import test from 'node:test'
import assert from 'node:assert/strict'
import { matchSong, songs } from '../src/music-catalog'

test('the catalog assigns six menu and twenty-one race tracks with distinct titles',()=>{
  assert.equal(songs.filter(s=>s.place==='menu').length,6)
  assert.equal(songs.filter(s=>s.place==='race').length,21)
  assert.equal(new Set(songs.map(s=>s.title)).size,27)
  for(const [i,song] of songs.entries()) {
    const safe=song.title.replace('/','-')
    assert.deepEqual(matchSong((i+1)+'. '+song.artist+' — '+safe+'.mp3'),song)
    assert.equal(matchSong(safe+'.flac')?.place,song.place)
  }
})
test('match common song ordering without calling a different mix the original game recording',()=>{
  assert.equal(matchSong('Snoop Dogg ft The Doors - Riders on the Storm.mp3')?.title,'Riders on the Storm')
  assert.equal(matchSong('03_Xzibit-L.A.X.mp3')?.place,'menu')
  assert.equal(matchSong('The Death and Resurrection Show (Killing Joke).ogg')?.place,'race')
  assert.equal(matchSong('02 Black Betty - Spiderbait.m4a')?.place,'race')
  assert.equal(matchSong('The Doors - Riders on the Storm.mp3'),undefined)
  assert.equal(matchSong('local band - i do that.mp3'),undefined)
})

test('title-first exports retain their edits, live versions and remix credits',()=>{
  const exported = [
    ["That'z My Name - Tha Clean - Sly Boogy","That'z My Name (Tha Clean)",'menu'],
    ['LAX - Clean Album Version - Xzibit','LAX (Clean Album Version)','menu'],
    ['Lean Back - Edit - Terror Squad, Fat Joe, remy','Lean Back (Edit)','menu'],
    ['Riders On The Storm - Fredwreck Remix - Snoop Dogg, The Doors','Riders on the Storm (Fredwreck Remix)','menu'],
    ['Scavenger - Clean Album Version - KillRadio','Scavenger (Clean Album Version)','race'],
    ['Black Betty - Single Edit - Spiderbait','Black Betty (Single Edit)','race'],
    ['Switch _ Twitch - Fluke','Switch/Twitch','race'],
    ['No W - Live - Ministry','No W (Live)','race'],
    ['Celebration Song - Unwritten Law','Celebration Song','race'],
  ]
  for(const [stem,title,place] of exported) {
    const track=matchSong(stem+'.mp3')
    assert.equal(track?.place,place,stem)
    assert.equal(track.title,title,stem)
  }
  assert.deepEqual(matchSong('Mind Killer - Adam Freeland.mp3'),{
    artist:'Adam Freeland',title:'Mind Killer',place:'race',
  })
  assert.deepEqual(matchSong('Nothing But You - Cirrus Mix (feat. Hemstock & Jennings) - Paul van Dyk, Cirrus.mp3'),{
    artist:'Paul van Dyk, Cirrus feat. Hemstock & Jennings',title:'Nothing but You (Cirrus Mix)',place:'race',
  })
  assert.equal(matchSong('Celebration Song - Another Band.mp3'),undefined)
})
