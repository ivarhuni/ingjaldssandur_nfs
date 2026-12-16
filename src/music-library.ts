import { matchSong } from './music-catalog'
import { measureLoudness } from './loudness'

export type MusicPlace = 'menu' | 'race' | 'both' | 'off'
// lufs: integrated loudness (EBU R128) where it is known.
export type MusicTrack = Readonly<{id:string, title:string, artist:string, place:MusicPlace, lufs?:number}>

const validPlace = (value: unknown): value is MusicPlace =>
  value === 'menu' || value === 'race' || value === 'both' || value === 'off'

const byName = new Intl.Collator('is', { numeric:true, sensitivity:'base' })
const order = (a:MusicTrack, b:MusicTrack) =>
  byName.compare(a.artist,b.artist) || byName.compare(a.title,b.title) || byName.compare(a.id,b.id)

type Measure = (file: Blob) => Promise<number | undefined>
const measured = (track: {lufs?: unknown}): track is {lufs: number} =>
  typeof track.lufs === 'number' && Number.isFinite(track.lufs)

function describe(filename: string, id: string, place: MusicPlace): MusicTrack {
  const song = matchSong(filename)
  if (song) return {id, artist:song.artist, title:song.title, place:song.place}
  const stem = filename.normalize('NFC').replace(/\.[^.]+$/, '').replace(/_+/g,' ')
    .replace(/\s+/g,' ').trim()
  const name = stem.replace(/^\d{1,3}(?:[.)]|\s*[-–—])\s+(?=\S)/,'')
  const parts = /^(.+?)\s+[-–—]\s+(.+)$/.exec(name)
  return {id, artist:parts?.[1] ?? '', title:parts?.[2] ?? (name || filename), place}
}

// The picker can supply an empty MIME type, or one inferred from a renamed
// extension. Only import recognizable media containers. Decoding belongs to
// the player's audio element, which can fall back if a codec is unavailable.
async function audioType(file: File): Promise<string | undefined> {
  if (file.size < 12 || !file.name.trim()) return
  if (!/^audio\//i.test(file.type) && !/\.(mp3|mp2|wav|wave|flac|og[ga]|opus|m4a|aac|web[ma]|aiff?)$/i.test(file.name)) return
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  if (/^(RIFF|RIFX|RF64)[\s\S]{4}WAVE/.test(header)) return 'audio/wav'
  if (/^FORM[\s\S]{4}AIF[FC]/.test(header)) return 'audio/aiff'
  if (header.startsWith('OggS')) return 'audio/ogg'
  if (header.startsWith('fLaC')) return 'audio/flac'
  if (header.startsWith('ftyp',4)) return 'audio/mp4'
  if (header.startsWith('\x1a\x45\xdf\xa3')) return 'audio/webm'
  if (header.startsWith('ID3')) return /\.aac$/i.test(file.name) ? 'audio/aac' : 'audio/mpeg'
  if (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0) {
    if ((bytes[1] & 0xf6) === 0xf0) return 'audio/aac'
    if ((bytes[1] & 6) && (bytes[2] & 0xf0) !== 0xf0) return 'audio/mpeg'
  }
}

// Hash fixed-size blocks in sequence, then hash the block digests. This keeps
// large WAV imports bounded and recognizes renamed copies in later sessions.
async function fingerprint(file: Blob) {
  const block = 4 * 1024 * 1024
  const hashes = new Uint8Array(32 * Math.ceil(file.size / block))
  for (let pos = 0; pos < file.size; pos += block) {
    const data = await file.slice(pos, pos + block).arrayBuffer()
    const hash = await crypto.subtle.digest('SHA-256', data)
    hashes.set(new Uint8Array(hash), 32 * (pos / block))
  }
  const hash = await crypto.subtle.digest('SHA-256', hashes)
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('')
}

function openLibrary() {
  return new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open('sandur.music', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('tracks', {keyPath:'id'})
      request.result.createObjectStore('files')
    }
    request.onerror = () => reject(request.error)
    let blocked = false
    request.onblocked = () => { blocked = true; reject() }
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result)
  })
}

function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve,reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Keep the metadata separate so a menu visit doesn't fetch every recording.
// Only session-only imports keep a Blob reference between songs.
export class MusicLibrary {
  private db?: IDBDatabase
  private saved = false
  private list: MusicTrack[] = []
  private temporary = new Map<string,Blob>()
  private listeners = new Set<() => void>()
  readonly ready = this.load()
  private pending = this.ready
  private measuring = Promise.resolve()
  private tried = new Set<string>()

  // Each import's loudness is measured once, in the background, and kept with
  // its record; the player trims it from there. Until then the player assumes
  // a loud master. Older imports are measured a few seconds after startup, so
  // the first song is never held up.
  constructor(private readonly measure: Measure | undefined =
                typeof OfflineAudioContext === 'undefined' ? undefined : measureLoudness) {
    void this.ready.then(() => {
      if (this.measure && this.list.some(t => !measured(t)))
        setTimeout(() => this.measureLater(this.list.map(t => t.id)), 4000)
    })
  }

  get tracks(): readonly MusicTrack[] { return this.list }
  get persisted() { return this.saved }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private changed() {
    for (const notify of this.listeners) notify()
  }

  private async load() {
    try {
      const db = this.db = await openLibrary()
      db.onversionchange = db.onclose = () => {
        db.close()
        this.db = undefined
        this.saved = false
      }
      const rows = await read(db.transaction('tracks').objectStore('tracks').getAll())
      this.list = rows.filter(row => row && typeof row.id === 'string' && /^[0-9a-f]{64}$/.test(row.id)
        && typeof row.title === 'string' && row.title.trim() && typeof row.artist === 'string' && validPlace(row.place))
        .map(row => {
          const {lufs, ...track} = row
          return measured(row) ? {...track, lufs} : track
        }).sort(order)
      this.saved = true
    } catch {
      this.db?.close()
      this.db = undefined
    }
    if (this.list.length) this.changed()
  }

  // A second picker, delete or clear may arrive while the first import is
  // still hashing. Apply changes in submission order, even during startup.
  private enqueue<T>(action: () => Promise<T>) {
    const task = this.pending.then(action)
    this.pending = task.then(() => {}, () => {})
    return task
  }

  private async write(update: (tracks: IDBObjectStore, files: IDBObjectStore) => void) {
    const db = this.db
    if (!db) return false
    try {
      await new Promise<void>((resolve,reject) => {
        const tx = db.transaction(['tracks','files'], 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        try { update(tx.objectStore('tracks'), tx.objectStore('files')) }
        catch (error) { tx.abort(); reject(error) }
      })
      return true
    } catch {
      this.saved = false
      return false
    }
  }

  add(files: File[], fallback: MusicPlace = 'both') {
    return this.enqueue(async () => {
      let count = 0
      const ids = new Set(this.list.map(t => t.id))
      for (const file of files) {
        try {
          const type = await audioType(file)
          if (!type) continue
          const id = await fingerprint(file)
          if (ids.has(id)) continue
          const track = describe(file.name, id, validPlace(fallback) ? fallback : 'both')
          const blob = file.slice(0, file.size, type)
          const stored = await this.write((tracks, data) => {
            tracks.put(track)
            data.put(blob, id)
          })
          if (!stored) this.temporary.set(id, blob)
          ids.add(id)
          this.list.push(track)
          count++
        } catch { /* A moved or unreadable file must not cancel the rest. */ }
      }
      if (count) {
        this.list.sort(order)
        this.changed()
        this.measureLater([...ids].filter(id => this.list.some(t => t.id === id && !measured(t))))
      }
      return count
    })
  }

  // One song at a time, behind any import or delete already queued.
  private measureLater(ids: string[]) {
    const measure = this.measure
    if (!measure) return
    for (const id of ids) this.measuring = this.measuring.then(async () => {
      const track = this.list.find(t => t.id === id)
      // A file that cannot be decoded is tried once a session.
      if (!track || measured(track) || this.tried.has(id)) return
      this.tried.add(id)
      const file = await this.getFile(id)
      const lufs = file && await measure(file)
      if (typeof lufs !== 'number' || !Number.isFinite(lufs)) return
      await this.enqueue(async () => {
        const index = this.list.findIndex(t => t.id === id)
        if (index < 0) return
        const updated = {...this.list[index], lufs}
        if (!this.temporary.has(id)) await this.write(tracks => tracks.put(updated))
        this.list[index] = updated
        this.changed()
      })
    }).catch(() => {})
  }

  async getFile(id: string): Promise<Blob | undefined> {
    await this.ready
    if (this.temporary.has(id)) return this.temporary.get(id)
    if (!this.db || !this.list.some(t => t.id === id)) return
    try {
      const blob = await read(this.db.transaction('files').objectStore('files').get(id))
      if (blob instanceof Blob && blob.size) return blob
    } catch { this.saved = false }
  }

  assign(id: string, place: MusicPlace) {
    return this.enqueue(async () => {
      const index = this.list.findIndex(t => t.id === id)
      if (index < 0 || !validPlace(place) || this.list[index].place === place) return
      const updated = {...this.list[index], place}
      if (!this.temporary.has(id)) await this.write(tracks => tracks.put(updated))
      this.list[index] = updated
      this.changed()
    })
  }

  remove(id: string) {
    return this.enqueue(async () => {
      if (!this.list.some(t => t.id === id)) return
      if (!this.temporary.delete(id)) await this.write((tracks,files) => { tracks.delete(id); files.delete(id) })
      this.list = this.list.filter(t => t.id !== id)
      this.changed()
    })
  }

  clear() {
    return this.enqueue(async () => {
      this.saved = await this.write((tracks,files) => { tracks.clear(); files.clear() })
      this.temporary.clear()
      this.list = []
      this.changed()
    })
  }
}
