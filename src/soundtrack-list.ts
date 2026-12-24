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
  {"id": "nothing-but-you", "artist": "Paul van Dyk, Cirrus feat. Hemstock & Jennings", "place": "race", "title": "Nothing but You (Cirrus Mix)", "file": "nothing-but-you.mp3", "lufs": -11.6},
  {"id": "hard-ebm", "artist": "Sin", "place": "race", "title": "Hard EBM", "file": "hard-ebm.mp3", "lufs": -10.2},
  {"id": "black-betty", "artist": "Spiderbait", "place": "race", "title": "Black Betty (Single Edit)", "file": "black-betty.mp3", "lufs": -8.5},
] as const
