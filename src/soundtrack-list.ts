// The release playlist. Local imports can replace either channel.
// lufs: integrated loudness of the whole file (EBU R128, ffmpeg ebur128). The
// player trims each song to one reference level from it; the MP3s stay as shipped.
export const soundtrack = [
  {"id": "riders-on-the-storm", "artist": "Snoop Dogg feat. The Doors", "place": "menu", "title": "Riders on the Storm (Fredwreck Remix)", "file": "riders-on-the-storm.mp3", "lufs": -9.9},
  {"id": "i-do", "artist": "Chingy", "place": "menu", "title": "I Do", "file": "i-do.mp3", "lufs": -9.3},
  {"id": "that-z-my-name", "artist": "Sly Boogy", "place": "menu", "title": "That'z My Name (Tha Clean)", "file": "that-z-my-name.mp3", "lufs": -8.5},
  {"id": "lean-back", "artist": "Terror Squad, Fat Joe, remy", "place": "menu", "title": "Lean Back (Edit)", "file": "lean-back.mp3", "lufs": -8.7},
  {"id": "lax", "artist": "Xzibit", "place": "menu", "title": "LAX (Clean Album Version)", "file": "lax.mp3", "lufs": -8.2},
  {"id": "back-on-a-mission", "artist": "Cirrus", "place": "race", "title": "Back on a Mission", "file": "back-on-a-mission.mp3", "lufs": -7.8},
  {"id": "mind-killer", "artist": "Adam Freeland", "place": "race", "title": "Mind Killer", "file": "mind-killer.mp3", "lufs": -9},
  {"id": "rush-hour", "artist": "Christopher Lawrence", "place": "race", "title": "Rush Hour", "file": "rush-hour.mp3", "lufs": -9.2},
  {"id": "switch-twitch", "artist": "Fluke", "place": "race", "title": "Switch/Twitch", "file": "switch-twitch.mp3", "lufs": -11.4},
  {"id": "crashing-foreign-cars", "artist": "Helmet", "place": "race", "title": "Crashing Foreign Cars", "file": "crashing-foreign-cars.mp3", "lufs": -7.3},
  {"id": "the-death-resurrection-show", "artist": "Killing Joke", "place": "race", "title": "The Death & Resurrection Show", "file": "the-death-resurrection-show.mp3", "lufs": -8.5},
  {"id": "scavenger", "artist": "Killradio", "place": "race", "title": "Scavenger (Clean Album Version)", "file": "scavenger.mp3", "lufs": -6.1},
  {"id": "no-w", "artist": "Ministry", "place": "race", "title": "No W (Live)", "file": "no-w.mp3", "lufs": -9.1},
  {"id": "determined", "artist": "Mudvayne", "place": "race", "title": "Determined", "file": "determined.mp3", "lufs": -4.7},
  {"id": "nothing-but-you", "artist": "Paul van Dyk, Cirrus feat. Hemstock & Jennings", "place": "race", "title": "Nothing but You (Cirrus Mix)", "file": "nothing-but-you.mp3", "lufs": -11.6},
  {"id": "in-my-head", "artist": "Queens of the Stone Age", "place": "race", "title": "In My Head", "file": "in-my-head.mp3", "lufs": -6.8},
  {"id": "give-it-all", "artist": "Rise Against", "place": "race", "title": "Give It All", "file": "give-it-all.mp3", "lufs": -16.1},
  {"id": "i-am-weightless", "artist": "Septembre", "place": "race", "title": "I Am Weightless", "file": "i-am-weightless.mp3", "lufs": -6.6},
  {"id": "hard-ebm", "artist": "Sin", "place": "race", "title": "Hard EBM", "file": "hard-ebm.mp3", "lufs": -10.2},
  {"id": "nobody", "artist": "Skindred", "place": "race", "title": "Nobody", "file": "nobody.mp3", "lufs": -7.6},
  {"id": "skeptic", "artist": "Snapcase", "place": "race", "title": "Skeptic", "file": "skeptic.mp3", "lufs": -6.8},
  {"id": "black-betty", "artist": "Spiderbait", "place": "race", "title": "Black Betty (Single Edit)", "file": "black-betty.mp3", "lufs": -8.5},
  {"id": "notice-of-eviction", "artist": "The Bronx", "place": "race", "title": "Notice of Eviction", "file": "notice-of-eviction.mp3", "lufs": -8.2},
  {"id": "celebration-song", "artist": "Unwritten Law", "place": "race", "title": "Celebration Song", "file": "celebration-song.mp3", "lufs": -7.2},
] as const
