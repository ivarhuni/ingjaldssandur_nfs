import { AudioLines, ChevronLeft, ChevronRight, FolderPlus, SkipForward, Trash2, createElement, type IconNode } from 'lucide'
import type { Soundtrack } from './audio'
import { tr } from './i18n'
import type { MusicPlace, MusicTrack } from './music-library'
import './music-room.css'

const places: MusicPlace[] = ['menu','race','both','off']
const icon = (shape: IconNode) => createElement(shape, { 'aria-hidden': 'true' }).outerHTML

// Small cassette label for the menu player. The two hubs double as its
// playback indicator, so the car and farmhouse stay clear of extra overlays.
const tape = `<svg class="music-tape" viewBox="0 0 156 96" aria-hidden="true">
  <rect x="1" y="1" width="154" height="94" rx="6" fill="#0a1b2a" stroke="#80a1b3" stroke-width="2"/>
  <path fill="#e8f6fa" d="M11 8H145V69H11z"/>
  <path fill="#f44b24" d="M11 28H145V69H11z"/>
  <path fill="#122638" d="M60 14H137V16H60zM60 20H137V22H60zM22 69H31L44 28H35zM36 69H41L54 28H49z"/>
  <text x="17" y="24" fill="#071827" font-family="Barlow Condensed" font-style="italic" font-weight="800" font-size="19">624</text>
  <rect x="20" y="33" width="116" height="30" rx="15" fill="#071827"/>
  <path fill="#7096a6" d="M55 41H101V55H55z"/>
  <path fill="#1b3543" d="M55 41H78Q81 48 78 55H55zM101 41H89Q86 48 89 55H101z"/>
  ${[36,120].map(x=>`<circle cx="${x}" cy="48" r="9" fill="none" stroke="#d3e5eb" stroke-width="4" stroke-dasharray="6.4 3.025"/>`).join('')}
  <path d="M24 94L30 76H126L132 94" fill="#172e40" stroke="#476577" stroke-width="2"/>
  <path d="M40 88V86M116 88V86M58 86V84M98 86V84" stroke="#061222" stroke-linecap="round" stroke-width="6"/>
</svg>`

export function musicRoom(ui: HTMLElement, audio: Soundtrack) {
  const host = ui.querySelector<HTMLElement>('#music-room')!
  const library = audio.library
  const labels: Record<MusicPlace,string> = {
    menu:tr('Menu','Valmynd'), race:tr('Race','Keppni'), both:tr('Both','Bæði'), off:tr('Off','Slökkt'),
  }
  const prompt = tr('Drop songs here or select files from this device.',
    'Dragðu lög hingað eða veldu skrár úr tækinu.')
  const unavailable = tr('Storage unavailable. Changes may only last this session.',
    'Ekki tókst að vista. Breytingar gætu tapast þegar þú lokar leiknum.')
  host.innerHTML = `
    <div class="music-add">
      <button data-act="music-import" class="music-btn">${icon(FolderPlus)}${tr('Add songs','Bæta við lögum')}</button>
      <input hidden type="file" multiple id="music-files" accept="audio/*,.mp3,.mp2,.wav,.wave,.flac,.ogg,.oga,.opus,.m4a,.aac,.webm,.weba,.aif,.aiff">
      <span data-music-status role="status"></span>
    </div>
    <aside class="music-deck">
      ${tape}
      <div class="music-current" aria-live="polite" aria-atomic="true">
        <span data-music-channel></span>
        <strong data-music-now dir="auto"></strong>
        <span data-music-artist dir="auto"></span>
      </div>
      <button data-act="music-next" class="music-btn">${icon(SkipForward)}${tr('Next song','Næsta lag')}</button>
      <div class="game-playlist">
        <button data-act="music-built-in" aria-describedby="game-playlist-note">
          ${tr('Game playlist','Lagalisti leiksins')}<span aria-hidden="true"></span>
        </button>
        <p id="game-playlist-note">${tr('Some songs have explicit lyrics. Switch off for instrumental music. Your own songs take priority.',
          'Sum lög eru með grófum texta. Slökktu til að fá tónlist án söngs. Þín lög hafa forgang.')}</p>
      </div>
    </aside>
    <div class="music-help">
      <p>${tr('The game sorts songs by filename into Menu or Race. Unmatched songs play in both.',
        'Leikurinn velur valmynd eða keppni eftir skráarheiti. Óþekkt lög spilast á báðum stöðum.')}</p>
      <p data-music-storage role="status"></p>
    </div>
    <div class="music-library">
      <div class="music-columns">
        <span data-music-count></span>
        <span>${tr('Play in','Spila í')}</span>
      </div>
      <div class="music-list" role="list" aria-label="${tr('Imported songs','Innflutt lög')}"></div>
    </div>`
  const find = <T extends HTMLElement = HTMLElement>(selector:string) => host.querySelector<T>(selector)!
  const picker = find<HTMLInputElement>('#music-files')
  const add = find<HTMLButtonElement>('[data-act="music-import"]')
  const skip = find<HTMLButtonElement>('[data-act="music-next"]')
  const builtIn = find<HTMLButtonElement>('[data-act="music-built-in"]')
  const list = find('.music-list')
  const status = find('[data-music-status]')
  const storage = find('[data-music-storage]')
  const now = find('[data-music-now]')
  const artist = find('[data-music-artist]')
  let confirming: string | undefined
  let disposed = false
  let loaded = false
  let importing = false
  const listeners = new AbortController()
  const {signal} = listeners

  function updateSong() {
    builtIn.setAttribute('aria-pressed',String(audio.gamePlaylist))
    builtIn.querySelector('span')!.textContent = audio.gamePlaylist ? tr('On','Kveikt') : tr('Off','Slökkt')
    skip.disabled = !audio.canSkipSong
    const track = audio.nowPlaying
    find('[data-music-channel]').textContent = track ? tr('Now playing','Í spilun') : tr('Music','Tónlist')
    now.textContent = track?.title ?? tr('Game soundtrack','Tónlist leiksins')
    artist.textContent = track?.artist ?? ''
    now.title = [track?.artist,track?.title].filter(Boolean).join(' · ')
    host.classList.toggle('has-song',!!track)
    for (const row of list.children) {
      const current = row.getAttribute('data-music-track')===track?.id
      if (current) row.setAttribute('aria-current','true')
      else row.removeAttribute('aria-current')
    }
    storage.textContent = (loaded && !library.persisted) || !audio.gamePlaylistSaved ? unavailable : ''
  }

  function rowFor(track: MusicTrack, index: number) {
    const row = document.createElement('div')
    row.dataset.musicTrack = track.id
    row.setAttribute('role','listitem')
    const confirm = confirming===track.id
    row.className = confirm ? 'music-row confirming' : 'music-row'
    // Filenames, artists and stored metadata stay out of HTML and selectors.
    row.innerHTML = `
      <div class="music-track">
        <span class="music-index" aria-hidden="true"><span>${String(index+1).padStart(2,'0')}</span>${icon(AudioLines)}</span>
        <div><strong dir="auto"></strong><span dir="auto"></span></div>
      </div>
      ${confirm ? `
        <button data-act="music-cancel">${tr('Keep','Halda')}</button>
        <button data-act="music-confirm">${tr('Remove','Fjarlægja')}</button>` : `
        <button class="music-place" data-cycle="1">
          <i data-delta="-1">${icon(ChevronLeft)}</i>${labels[track.place]}<i data-delta="1">${icon(ChevronRight)}</i>
        </button>
        <button class="music-remove">${icon(Trash2)}</button>`}`
    const song = row.querySelector<HTMLElement>('.music-track div')!
    const full = [track.artist,track.title].filter(Boolean).join(' · ')
    song.title = full
    song.querySelector('strong')!.textContent = track.title
    song.querySelector('span')!.textContent = confirm ? tr('Remove from game?','Fjarlægja úr leiknum?') : track.artist
    const [choice,remove] = row.querySelectorAll('button')
    if (!confirm) {
      choice.dataset.act = 'music-place-'+track.id
      choice.dataset.place = track.place
      choice.setAttribute('aria-label',full+' · '+tr('Play in','Spila í')+' · '+labels[track.place])
      remove.dataset.act = 'music-remove-'+track.id
    }
    remove.title = tr('Remove from game','Fjarlægja úr leiknum')+' · '+full
    remove.setAttribute('aria-label',remove.title)
    return row
  }

  function refresh(focus?: string) {
    if (disposed) return
    const active = document.activeElement
    const focused = focus ?? (active instanceof HTMLElement && list.contains(active) ? active.dataset.act : undefined)
    const count = library.tracks.length
    find('[data-music-count]').textContent = tr('Songs','Lög')+' · '+count
    host.classList.toggle('has-tracks',count>0)
    find('.music-library').hidden = !count
    const scroll = list.scrollTop
    list.replaceChildren(...library.tracks.map(rowFor))
    list.scrollTop = scroll
    updateSong()
    if (focused || (active===skip && skip.disabled)) {
      const target = [...list.querySelectorAll('button')].find(b=>b.dataset.act===focused) ?? add
      target.focus({preventScroll:true})
      if (target!==add) target.scrollIntoView({block:'nearest'})
    }
  }

  async function importFiles(files: File[]) {
    if (disposed || importing || !files.length) return
    if (confirming) { confirming=undefined; refresh() }
    importing = true
    add.setAttribute('aria-busy','true')
    status.textContent = tr('Adding songs…','Bæti við lögum…')
    try {
      const count = await library.add(files)
      if (disposed) return
      status.textContent = count===0
        ? tr('No new songs. Check the format or duplicates.','Engin ný lög. Athugaðu skráarsnið og tvítekin lög.')
        : tr('Added ','Bætti við ')+count+' / '+files.length
          +(count<files.length ? tr(' · Skipped duplicates or unreadable files',' · Sleppti tvíteknum eða ólæsilegum skrám') : '')
    } catch {
      if (!disposed) status.textContent=tr('Could not add the files.','Ekki tókst að bæta skránum við.')
    } finally {
      importing=false
      add.removeAttribute('aria-busy')
    }
  }

  picker.addEventListener('change',()=>{
    const files = Array.from(picker.files ?? [])
    picker.value=''
    void importFiles(files)
  },{signal})
  ui.addEventListener('dragover',e=>{
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = importing ? 'none' : 'copy'
    host.classList.toggle('accept-drop',!importing)
  },{signal})
  ui.addEventListener('dragleave',e=>{
    if (!(e.relatedTarget instanceof Node) || !ui.contains(e.relatedTarget)) host.classList.remove('accept-drop')
  },{signal})
  ui.addEventListener('drop',e=>{
    e.preventDefault()
    host.classList.remove('accept-drop')
    void importFiles(Array.from(e.dataTransfer?.files ?? []))
  },{signal})
  const unsubscribe = library.subscribe(refresh)
  const stopSong = audio.onSongChange(updateSong)
  void library.ready.then(()=>{
    if (!disposed) { loaded=true; refresh() }
  })
  status.textContent=prompt
  refresh()
  add.focus({preventScroll:true})

  function act(name: string, d: number) {
    if (disposed) return
    audio.ui('confirm')
    if (name==='music-confirm' || name==='music-cancel') {
      const id=confirming
      confirming=undefined
      if (!id) return
      if (name==='music-cancel') { refresh('music-place-'+id); return }
      const index=library.tracks.findIndex(t=>t.id===id)
      const neighbor=library.tracks[index+1] ?? library.tracks[index-1]
      refresh(neighbor ? 'music-place-'+neighbor.id : 'music-import')
      void library.remove(id)
      status.textContent=prompt
      return
    }
    if (name==='music-import') {
      if (confirming) { confirming=undefined; refresh('music-import') }
      if (!importing) {
        try {
          if (picker.showPicker) picker.showPicker()
          else picker.click()
        } catch {
          // Some browsers require a direct key or pointer gesture for files.
          status.textContent = tr('Click Add songs or press Enter to choose files.',
            'Smelltu á Bæta við lögum eða ýttu á Enter til að velja skrár.')
        }
      }
    } else if (name==='music-built-in') {
      audio.toggleGamePlaylist()
      updateSong()
    } else if (name==='music-next') {
      audio.nextSong()
    } else if (name.startsWith('music-remove-')) {
      confirming=name.slice('music-remove-'.length)
      refresh('music-cancel')
    } else if (name.startsWith('music-place-')) {
      const id=name.slice('music-place-'.length)
      const track=library.tracks.find(t=>t.id===id)
      if (!track) return
      const next=(places.indexOf(track.place)+d+places.length)%places.length
      confirming=undefined
      void library.assign(id,places[next])
    }
  }

  return {act,dispose() {
    disposed=true
    listeners.abort()
    unsubscribe()
    stopSong()
  }}
}
