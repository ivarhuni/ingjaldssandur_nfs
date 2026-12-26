import type { Soundtrack } from '../audio'
import { tr } from '../i18n'
import type { MusicPlace, MusicTrack } from '../music-library'
import type { Page, Room, Row } from './page'
import { question } from './pages'

const places:readonly MusicPlace[] = ['menu','race','both','off']
const placeName = (place:MusicPlace) => ({menu:tr('Menu','Valmynd'), race:tr('Race','Keppni'), both:tr('Both','Bæði'), off:tr('Off','Slökkt')})[place]
const full = (t:MusicTrack) => [t.artist, t.title].filter(Boolean).join(' · ')

/** How songs come in from the machine: a window to choose files in, and a drop anywhere on the page. */
export type FileDesk = {choose():void, dispose():void}
export function fileDesk(take:(files:File[]) => void, over:(on:boolean) => void):FileDesk {
  const picker = document.createElement('input'), off = new AbortController(), {signal} = off
  picker.type = 'file'
  picker.multiple = true
  picker.hidden = true
  picker.id = 'music-files'
  picker.accept = 'audio/*,.mp3,.mp2,.wav,.wave,.flac,.ogg,.oga,.opus,.m4a,.aac,.webm,.weba,.aif,.aiff'
  document.body.append(picker)
  picker.addEventListener('change', () => {
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    take(files)
  }, {signal})
  document.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    over(true)
  }, {signal})
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) over(false) }, {signal})
  document.addEventListener('drop', e => {
    e.preventDefault()
    over(false)
    take(Array.from(e.dataTransfer?.files ?? []))
  }, {signal})
  return {
    choose() { if (picker.showPicker) picker.showPicker();else picker.click() },
    dispose() { off.abort();picker.remove() },
  }
}

/** My music: the player's own songs, and where each of them is played. */
export class MusicRoom implements Room {
  focus?:string = 'music-import'
  private readonly desk:FileDesk
  private readonly stops:(() => void)[]
  private status = this.prompt
  private removing?:string
  private importing = false
  private loaded = false
  private gone = false
  private hover = false
  /** The song that began last, until there is something else to say. */
  private heard = ''

  constructor(private readonly audio:Soundtrack, private readonly changed:() => void, desk = fileDesk) {
    this.desk = desk(files => void this.take(files), on => {
      // The marker shows where the songs will go.
      if (on !== this.hover) { this.hover = on;if (on) this.focus = 'music-import';this.tell() }
    })
    this.stops = [audio.library.subscribe(() => this.tell()), audio.onSongChange(() => {
      const {nowPlaying} = audio
      this.heard = nowPlaying ? tr('Now playing','Í spilun') + ' · ' + full(nowPlaying) : ''
      this.tell()
    })]
    void audio.library.ready.then(() => { this.loaded = true;this.tell() })
  }

  private get prompt() { return tr('Drop songs here or select files from this device.','Dragðu lög hingað eða veldu skrár úr tækinu.') }
  private tell() { if (!this.gone) this.changed() }

  page():Page {
    const {audio} = this, {library, nowPlaying} = audio
    const leaving = library.tracks.find(t => t.id === this.removing)
    if (leaving) return question('music-remove', tr('Remove from game?','Fjarlægja úr leiknum?'), [full(leaving)],
      {id:'music-cancel', kind:'action', name:tr('Keep','Halda')}, {id:'music-confirm', kind:'action', name:tr('Remove','Fjarlægja')})
    const songs = library.tracks.map((t):Row => ({id:'music-place-' + t.id, kind:'choice', name:t.title, value:placeName(t.place), at:places.indexOf(t.place), of:places.length,
      spoken:full(t) + ' · ' + tr('Play in','Spila í'), current:t.id === nowPlaying?.id, also:{id:'music-remove-' + t.id, name:tr('Remove from game','Fjarlægja úr leiknum'), word:tr('Remove','Fjarlægja')}}))
    const about = tr('Some songs have explicit lyrics. Switch off for instrumental music. Your own songs take priority.','Sum lög eru með grófum texta. Slökktu til að fá tónlist án söngs. Þín lög hafa forgang.')
    const lost = this.loaded && !library.persisted || !audio.gamePlaylistSaved
    return {id:'playlist', title:tr('My music','Tónlistin mín'), up:tr('Settings','Stillingar'), status:this.heard || this.status, news:this.status === this.prompt ? undefined : this.status, groups:[
      {id:'add', note:nowPlaying ? tr('Now playing','Í spilun') : tr('Music','Tónlist'), noted:nowPlaying ? full(nowPlaying) : tr('Game soundtrack','Tónlist leiksins'), rows:[
        {id:'music-import', kind:'action', name:tr('Add songs','Bæta við lögum')},
        {id:'music-next', kind:'action', name:tr('Next song','Næsta lag'), idle:!audio.canSkipSong}]},
      {id:'songs', name:[tr('Songs','Lög'), songs.length, tr('Play in','Spila í')].join(' · '), rows:songs},
      {id:'game', rows:[{id:'music-built-in', kind:'choice', name:tr('Game playlist','Lagalisti leiksins'), value:audio.gamePlaylist ? tr('On','Kveikt') : tr('Off','Slökkt'), say:about,
        at:Number(audio.gamePlaylist), of:2}]},
    ], notes:[...lost ? [tr('Storage unavailable. Changes may only last this session.','Ekki tókst að vista. Breytingar gætu tapast þegar þú lokar leiknum.')] : [],
      tr('The game sorts songs by filename into Menu or Race. Unmatched songs play in both.','Leikurinn velur valmynd eða keppni eftir skráarheiti. Óþekkt lög spilast á báðum stöðum.'),
      about]}
  }

  private async take(files:File[]) {
    if (this.gone || this.importing || !files.length) return
    this.removing = undefined
    this.importing = true
    this.status = tr('Adding songs…','Bæti við lögum…')
    this.tell()
    try {
      const count = await this.audio.library.add(files)
      this.status = count === 0 ? tr('No new songs. Check the format or duplicates.','Engin ný lög. Athugaðu skráarsnið og tvítekin lög.')
        : tr('Added ','Bætti við ') + count + ' / ' + files.length + (count < files.length
          ? tr(' · Skipped duplicates or unreadable files',' · Sleppti tvíteknum eða ólæsilegum skrám') : '')
    } catch {
      this.status = tr('Could not add the files.','Ekki tókst að bæta skránum við.')
    } finally {
      this.importing = false
      this.tell()
    }
  }

  act(id:string, d:1|-1) {
    if (this.gone) return
    this.heard = ''
    const {audio} = this, {library} = audio
    if (id === 'music-confirm' || id === 'music-cancel') {
      const at = library.tracks.findIndex(t => t.id === this.removing), song = library.tracks[at]
      this.removing = undefined
      if (!song) return
      if (id === 'music-cancel') { this.focus = 'music-place-' + song.id;return }
      const next = library.tracks[at + 1] ?? library.tracks[at - 1]
      this.focus = next ? 'music-place-' + next.id : 'music-import'
      this.status = this.prompt
      void library.remove(song.id)
    } else if (id === 'music-import') {
      if (this.importing) return
      try { this.desk.choose() } catch {
        // Some browsers open the window for a key or the mouse only, not for a pad.
        this.status = tr('Click Add songs or press Enter to choose files.','Smelltu á Bæta við lögum eða ýttu á Enter til að velja skrár.')
      }
    } else if (id === 'music-built-in') audio.toggleGamePlaylist()
    else if (id === 'music-next') audio.nextSong()
    else if (id.startsWith('music-remove-')) {
      this.removing = id.slice('music-remove-'.length)
      this.focus = 'music-cancel'
    } else if (id.startsWith('music-place-')) {
      const track = library.tracks.find(t => 'music-place-' + t.id === id)
      if (track) void library.assign(track.id, places[(places.indexOf(track.place) + d + places.length) % places.length])
    }
  }

  back() {
    if (!this.removing) return false
    this.act('music-cancel', 1)
    return true
  }

  dispose() {
    this.gone = true
    for (const stop of this.stops) stop()
    this.desk.dispose()
  }
}
