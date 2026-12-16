import assert from 'node:assert/strict'
import test from 'node:test'
import { songs } from '../src/music-catalog'
import { MusicLibrary, type MusicPlace } from '../src/music-library'

// A short mono PCM clip made for the tests, with one variable sample.
function recording(name:string, sample = 0, size = 48) {
  const buffer = new ArrayBuffer(size)
  const view = new DataView(buffer)
  const text = (offset:number, value:string) => new Uint8Array(buffer, offset, 4).set(new TextEncoder().encode(value))
  text(0,'RIFF')
  view.setUint32(4,size-8,true)
  text(8,'WAVE')
  text(12,'fmt ')
  view.setUint32(16,16,true)
  view.setUint16(20,1,true)
  view.setUint16(22,1,true)
  view.setUint32(24,8000,true)
  view.setUint32(28,16000,true)
  view.setUint16(32,2,true)
  view.setUint16(34,16,true)
  text(36,'data')
  view.setUint32(40,size-44,true)
  view.setInt16(size-2,sample,true)
  return new File([buffer],name)
}

test('session library survives denied storage and skips unsupported, invalid and unreadable selections', async () => {
  const library = new MusicLibrary()
  const lost = recording('unplugged.wav',3)
  lost.slice = () => { throw new Error('file is no longer accessible') }
  const file = recording('02. Blær - Áin í maí.WAV',5)
  assert.equal(await library.add([
    new File([], 'empty.mp3'), new File(['not an audio stream'],'bad.flac',{type:'audio/flac'}),
    new File(['https://example.invalid/song.mp3'],'radio.m3u'), recording('image.png'), lost, file,
  ],'race'),1)
  assert.equal(library.persisted,false)
  const [track] = library.tracks
  assert.equal(track.place,'race')
  assert.equal(track.artist,'Blær')
  assert.equal(track.title,'Áin í maí')
  const blob = await library.getFile(track.id)
  assert.equal(blob?.type,'audio/wav')
  assert.deepEqual(await blob?.arrayBuffer(),await file.arrayBuffer())
  assert.equal(await library.getFile('not present'),undefined)
})

test('the picker recognizes common audio headers even when the operating system omits MIME types', async () => {
  const library = new MusicLibrary()
  // Header fixtures check import dispatch only. The player checks codec support.
  const signatures = [
    ['mp3','ID3','audio/mpeg'], ['mp2','\xff\xfd\x80','audio/mpeg'],
    ['ogg','OggS','audio/ogg'], ['flac','fLaC','audio/flac'],
    ['aiff','FORM....AIFF','audio/aiff'], ['m4a','....ftypM4A ','audio/mp4'],
    ['aac','\xff\xf1','audio/aac'], ['webm','\x1a\x45\xdf\xa3','audio/webm'],
  ]
  for (const [ext,header,type] of signatures) {
    const bytes = Uint8Array.from(header.padEnd(24,'\0'), ch => ch.charCodeAt(0))
    assert.equal(await library.add([new File([bytes],ext + '.' + ext)]),1)
    const track = library.tracks.find(t => t.title === ext)!
    assert.equal((await library.getFile(track.id))?.type,type)
  }
})

test('content deduplication considers the last block, ignores renames and preserves the first routing', async () => {
  const library = new MusicLibrary()
  const size = 4 * 1024 * 1024 + 2
  const a = recording('Demo 2.wav',1,size)
  const b = recording('Demo 10.wav',2,size)
  const copy = new File([a], 'Different name.wav')
  assert.equal(await library.add([b,a,copy],'menu'),2)
  assert.deepEqual(library.tracks.map(t => t.title),['Demo 2','Demo 10'])
  const [first,second] = library.tracks
  assert.notEqual(first.id,second.id)
  assert.equal(await library.add([copy],'race'),0)
  assert.equal(library.tracks[0].place,'menu')
  const other = new MusicLibrary()
  await other.add([a,b])
  assert.deepEqual(other.tracks.map(t => t.id),library.tracks.map(t => t.id))
})

test('the catalog takes priority over the fallback and manual assignment survives reimport', async () => {
  const library = new MusicLibrary()
  const files = songs.map((song,i) => recording((song.artist + ' - ' + song.title).replaceAll('/','_') + '.wav', i))
  assert.equal(await library.add(files,'off'),songs.length)
  for (const song of songs) {
    const track = library.tracks.find(t => t.artist === song.artist && t.title === song.title)
    assert.equal(track?.place,song.place,song.title)
  }
  const {id} = library.tracks[0]
  await library.assign(id,'off')
  assert.equal(await library.add(files),0)
  assert.equal(library.tracks[0].place,'off')
})

test('each import is measured once in the background and keeps its loudness', async () => {
  const measured:number[] = []
  const library = new MusicLibrary(async file => { measured.push(file.size); return file.size > 60 ? -6.2 : NaN })
  assert.equal(await library.add([recording('Loud.wav', 1, 64), recording('Broken.wav', 2, 48)]), 2)
  assert.ok(library.tracks.every(t => t.lufs === undefined), 'unmeasured until the measurer answers')
  for (let i = 0; i < 20 && measured.length < 2; i++) await new Promise(done => setTimeout(done, 5))
  await new Promise(done => setTimeout(done, 5))
  assert.equal(library.tracks.find(t => t.title === 'Loud')?.lufs, -6.2)
  assert.equal(library.tracks.find(t => t.title === 'Broken')?.lufs, undefined, 'a failed measurement stores nothing')
  await library.add([recording('Again.wav', 3, 64)])
  for (let i = 0; i < 20 && measured.length < 3; i++) await new Promise(done => setTimeout(done, 5))
  assert.equal(measured.length, 3, 'measured songs are not measured again')
})

test('assignments, removal and clear notify once, including changes queued with an import', async () => {
  const library = new MusicLibrary()
  let updates = 0
  const unsubscribe = library.subscribe(() => updates++)
  const song = recording('Sample Track.wav')
  const [first,duplicate] = await Promise.all([library.add([song]),library.add([song],'race')])
  assert.deepEqual([first,duplicate,updates],[1,0,1])
  const {id} = library.tracks[0]
  assert.equal(library.tracks[0].place,'both')
  for (const place of ['race','off','menu'] as const) {
    await library.assign(id,place)
    assert.equal(library.tracks[0].place,place)
  }
  await library.assign(id,'menu')
  await library.assign(id,'unknown' as MusicPlace)
  await library.assign('missing','off')
  assert.equal(updates,4)
  assert.equal(library.tracks[0].place,'menu')
  assert.ok(await library.getFile(id))
  await library.remove(id)
  assert.equal(updates,5)
  assert.equal(await library.getFile(id),undefined)
  unsubscribe()
  await Promise.all([library.add([song]),library.clear()])
  assert.equal(library.tracks.length,0)
  assert.equal(await library.getFile(id),undefined)
  assert.equal(updates,5)
})
