// Filename metadata only. Music files enter the library through the local picker.
// The 2004 PC/console playlist and sources are documented in docs/music.md.
type Song = Readonly<{artist:string,title:string,place:'menu'|'race'}>
const menu = (artist:string,title:string):Song => ({artist,title,place:'menu'})
const race = (artist:string,title:string):Song => ({artist,title,place:'race'})

export const menuOpener = menu('Snoop Dogg feat. The Doors','Riders on the Storm (Fredwreck Remix)')

export const songs = [
  menu('Capone','I Need Speed'),
  menu('Chingy','I Do'),
  menu('Sly Boogy',"That'z My Name"),
  menuOpener,
  menu('Terror Squad','Lean Back'),
  menu('Xzibit','LAX'),
  race('The Bronx','Notice of Eviction'),
  race('Christopher Lawrence','Rush Hour'),
  race('Cirrus','Back on a Mission'),
  race('Felix da Housecat','Rocket Ride (Soulwax Remix)'),
  race('Fluke','Switch/Twitch'),
  race('Freeland','Mind Killer (Jagz Kooner Remix)'),
  race('Helmet','Crashing Foreign Cars'),
  race('Killing Joke','The Death & Resurrection Show'),
  race('Killradio','Scavenger'),
  race('Ministry','No W'),
  race('Mudvayne','Determined'),
  race('Paul van Dyk','Nothing but You (Cirrus Remix)'),
  race('Queens of the Stone Age','In My Head'),
  race('Rise Against','Give It All'),
  race('Septembre','I Am Weightless'),
  race('Sin','Hard EBM'),
  race('Skindred','Nobody'),
  race('Snapcase','Skeptic'),
  race('Sonic Animation','E-Ville'),
  race('Spiderbait','Black Betty'),
  race('Unwritten Law','The Celebration Song'),
] as const

function tidy(s:string) {
  return s.normalize('NFKD').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'')
}
const lookup=songs.map(song=>{
  const name=song.title.split(' (')[0]
  return {song,artist:tidy(song.artist.split(' feat.')[0]),title:tidy(song.title),name,base:tidy(name)}
})
const cuts=['Clean Album Version','Tha Clean','Single Edit','Edit','Live','Cirrus Mix']
  .map(label=>({label,key:tidy(label)}))

export function matchSong(filename:string):Song|undefined {
  const stem=filename.replace(/\.[a-z0-9]{2,5}$/i,'').replace(/^\s*\d{1,3}[\s_.()–—-]+/,'')
  const key=tidy(stem)
  // Recognize both artist-first and title-first exports. An edit or a live
  // recording follows the same route, but must keep its own version label.
  for(const row of lookup) {
    const {artist,title,base,song}=row
    if(key===title) return song
    const short=base==='thecelebrationsong' && !key.includes(base)
    const name=short?'Celebration Song':row.name
    const stemKey=short?'celebrationsong':base
    if(key!==stemKey && (!key.includes(artist) || !key.replace(artist,'').includes(stemKey))) continue
    const cut=cuts.find(c=>key.includes(stemKey+c.key))
    let credit=song.artist
    if(artist==='freeland' && key.includes('adamfreeland')) credit='Adam Freeland'
    if(artist==='terrorsquad' && key.includes('terrorsquadfatjoeremy')) credit='Terror Squad, Fat Joe, remy'
    if(artist==='paulvandyk' && key.includes('paulvandykcirrus')) credit='Paul van Dyk, Cirrus'
    if(artist==='paulvandyk' && key.includes('feathemstockandjennings')) credit+=' feat. Hemstock & Jennings'
    return {artist:credit, place:song.place, title:cut ? name+' ('+cut.label+')' : key.includes(title)?song.title:name}
  }
}
