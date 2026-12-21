import { FlightSound } from './flight-sound'
import { EngineMemory, merlin } from './spitfire-sound'
import { RoadworksSound } from './roadworks-sound'
import { SceneSound, warmScene } from './scene-sound'
import type { SceneBed, SceneCue, SceneRoom } from './scene-cues'
import type { SceneAudio } from './cutscene-player'
import type { Race } from './race'
import type { Car, Track } from './types'
import { onGravel } from './road-kind'
import { Induction } from './induction'
import { rainBuffers, RainSound, roofOf } from './rain-audio'
import { MusicLibrary, type MusicTrack } from './music-library'
import { GameMusic } from './game-music'
import { MusicDirector } from './music-director'
import { MusicPlayer, localStream } from './music-player'
import type { StoryPlay } from './story-play'
import type { AtlasId } from './story-atlas'
import { hostCall, storyCall } from './handset'
import { StoryVoice } from './story-voice'
import { RadioSounds, radioSoundSeconds } from './radio-sound'
import type { RadioDeck } from './valley-radio'
import { playMenuCue, type MenuCue } from './menu-sound'
import { playNeonCue, type NeonCue } from './neon-sound'
import type { NeonPlace } from './neon-save'
import { defaultMusicFader, musicFaderGain, musicLiftDb } from './mix-bus'
import type { Footing } from './ground-sound'
import type { ImpactKind, ImpactMix, ImpactPosition } from './impact-kit'
import { ItemVoices, type ItemCue } from './item-sounds'
import { motors } from './motors'
import { packVoices } from './engine-core-worklet.js'
import { prepareLoops } from './engine-loops'
import { prepareCrowd } from './engine-pack'
import { voiceOf } from './engine-specs'
import { Road } from './road-sound'
import type { SceneCueName } from './scene-cues'
import { playCue, warmCue, type CueAt, type HeldCue } from './scene-sound'
import { Score } from './score'
import { clamp, hz, smooth, Studio, type Scene } from './sound-studio'
import { WorldSound } from './world-sound'
import type { SkyLight } from './sky'

export { engineSpec } from './motors'
export type { MenuStudio, StuntStudio } from './sound-studio'

const scoreLevel: Record<Scene, number> = {
  menu: 1, tour: .14, race: 1, pause: .32, photo: .08, finish: .74, silent: 0,
}
type UIEvent = 'move' | 'confirm' | 'back' | 'success'

// One pitch per open flower, in road order. The right pair plays G–B,
// the left A–D. A seek across multiple wheels never plays a chord.
const gardenNotes:Record<number,number> = {1:783.99, 2:880, 4:987.77, 8:1174.66}

export class Soundtrack {
  readonly library = new MusicLibrary()
  private readonly playlist = new GameMusic(this.library)
  private player?: MusicPlayer
  private director?: MusicDirector
  private songLevel?: GainNode
  private lastSong?: MusicTrack
  private readonly listeners = new Set<() => void>()
  private studio?: Studio
  private aircraft?: FlightSound
  private works?: RoadworksSound
  private voice?: StoryVoice
  private guide?: StoryVoice
  private radioVoice?: StoryVoice
  private beatVoice?: StoryVoice
  private readonly beatQueue:string[]=[]
  private radioSounds?: RadioSounds
  private radioPanel?: RadioDeck
  private talk = (_on: boolean) => {}
  private road?: Road
  private otherRoad?: Road
  private fieldPlace?: import('./field-session').FieldPlace
  private itemVoices?: ItemVoices
  private openedFlowers = 0
  // The rooms, the fell, the valley and its animals (src/world-sound.ts).
  private world?: WorldSound
  private raining = false
  private winter = false
  // The view sits on the bumper: closer to the engine, further from the exhaust.
  bumper = false
  private light: SkyLight = 'day'
  private inTown = false
  private drops?: ReturnType<typeof rainBuffers>
  private rain?: RainSound
  private score?: Score
  private scene: Scene = 'menu'
  private master = .8
  private music = defaultMusicFader
  private sfx = .85

  private get driving() {
    return this.scene === 'race' || this.scene === 'pause' || this.scene === 'photo'
  }
  private get musicChannel() {
    if (this.scene === 'silent' || !this.master || !this.music) return
    return this.driving ? 'race' : 'menu'
  }
  get canSkipSong() {
    const channel = this.musicChannel
    return channel !== undefined && this.playlist.tracks.some(t => t.place === channel || t.place === 'both')
  }
  // Whatever the current scene, so a window hidden at launch still knows.
  get hasMenuSong() {
    return this.playlist.tracks.some(t => t.place === 'menu' || t.place === 'both')
  }
  get gamePlaylist() { return this.playlist.enabled }
  get gamePlaylistSaved() { return this.playlist.saved }
  toggleGamePlaylist() {
    this.playlist.enabled = !this.playlist.enabled
    this.player?.refresh()
  }
  get nowPlaying() { return this.player?.nowPlaying }
  nextSong() { this.player?.next() }
  refreshMusic() { this.player?.refresh() }
  onSongChange(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!this.studio) {
      const s = this.studio = new Studio(new AudioContext({latencyHint: 'interactive'}))
      // Each voice holds the speech dip while it speaks. It lifts when the last one stops.
      let speaking = 0
      this.talk = on => s.dialogue((speaking = Math.max(0, speaking + (on ? 1 : -1))) > 0)
      const speech = () => { let on = false; return new StoryVoice(s.ctx, s.speech, now => { if (now !== on) this.talk(on = now) }) }
      this.voice = speech()
      this.guide = speech()
      this.radioVoice = speech()
      this.beatVoice = speech()
      s.items.warm()
      this.director = new MusicDirector(s.ctx, s.music, () => this.player?.playhead)
      this.songLevel = s.bus(this.director.input, 0)
      this.player = new MusicPlayer(this.playlist, localStream(s.ctx, this.songLevel), () => this.mixScore())
      this.mix()
    }
    const ctx = this.studio.ctx
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (typeof navigator === 'undefined' || !navigator.userActivation || navigator.userActivation.isActive)
      this.player?.unlock()
  }

  settings(master: number, music: number, sfx: number) {
    this.master = clamp(master)
    this.music = clamp(music)
    this.sfx = clamp(sfx)
    this.mix()
  }

  flightMotor(kind:'heli'|'plane'|'haywing') {
    // A new mission: the Merlin stays silent until the rig's start cue.
    this.flightEngine.reset()
    const voice=kind==='plane'?merlin:undefined
    return (dt:number,speed:number,power:number,_slide:boolean,_impact:number,boost:boolean)=>{
      const s=this.studio
      if(!s || this.scene!=='race' || !this.master || !this.sfx)return
      if(!this.aircraft){
        this.aircraft=new FlightSound(s.ctx,s.roadLevel,kind,voice)
        if(voice && this.flightEngine.running)this.aircraft.cue('run')
      }
      this.aircraft.update(dt,speed,power,boost)
      this.rain?.fly(speed,this.world?.seed)
    }
  }
  private readonly flightEngine=new EngineMemory()
  flightCue(name:string) {
    this.flightEngine.note(name)
    this.aircraft?.cue(name)
  }

  // A film brings its own music, sounds and lines. The score and the playlist
  // wait, silent, until stop() (src/cutscene-player.ts drives the rest).
  private film?: SceneSound
  prepareScene(cues: readonly SceneCue[], bed: SceneBed | undefined, seconds:number, room?:SceneRoom) {
    if(this.studio)return warmScene(this.studio.ctx,cues,bed,seconds,room)
  }
  playScene(cues: readonly SceneCue[], bed: SceneBed | undefined, seconds: number, room?:SceneRoom): SceneAudio | undefined {
    const s=this.studio, voice=this.voice
    if(!s || !voice)return
    const film=new SceneSound(s.ctx,s.roadLevel,s.music,cues,bed,seconds,room)
    this.film=film
    this.mixScore()
    return {voice,frame:(t,eye,rightX,rightZ)=>film.frame(t,{eye,rightX,rightZ}),stop:()=>{
      film.skip()
      if(this.film!==film)return
      this.film=undefined
      this.mixScore()
    }}
  }

  worksKit() {
    const s=this.studio
    if(!s || this.scene!=='race' || !this.master || !this.sfx)return
    return this.works??=new RoadworksSound(s.ctx,s.roadLevel)
  }

  storyLine(play?: StoryPlay, onEnd?: () => void) {
    this.voice?.line(play, onEnd, play && storyCall(play))
  }

  storyHost(id?: AtlasId, index = 0, onEnd?: () => void) {
    this.voice?.host(id, index, onEnd, id && hostCall(id,'intro',index))
  }

  storyActivity(id: AtlasId, phase: string, index: number) {
    this.voice?.activity(id, phase, index, hostCall(id,phase,index))
  }

  // Short lines between mission calls. A call owns the radio even while its
  // recording loads. Waiting voices pause with the field and leave with it.
  sagaCue(id:string) {this.beatQueue.push(id)}
  sagaFrame() {
    const voice=this.beatVoice
    if(!voice)return
    const play=(this.scene==='race'||this.scene==='finish'||this.scene==='menu')&&!!this.master&&!!this.sfx
      &&!this.film&&!this.voice?.pending&&!this.guide?.pending
    voice.enable(play)
    if(play&&!voice.pending&&this.beatQueue.length) {
      voice.clear()
      voice.play(this.beatQueue.shift()!,undefined,true)
    }
  }
  clearSagaCues() {
    this.beatQueue.length=0
    this.beatVoice?.clear()
  }
  get transmitting() { return !!(this.voice?.transmitting||this.beatVoice?.transmitting) }

  storyPin(id?: AtlasId) {
    if (!id || this.scene === 'menu') this.guide?.pin(id)
  }

  // Meðbyr: one glass note per lit star, so a fuller row climbs higher.
  stars(count:number) {
    const s=this.studio
    if(!s || this.scene==='silent' || !this.master || !this.sfx) return
    for(const [i,note] of [74,78,81,86,90].slice(0,count).entries())
      s.note(s.sfx,s.ctx.currentTime+.04+i*.075,s.glass,hz(note),.5,.13,i%2?.2:-.2)
  }

  chime(frequency:number, voice:'bell'|'flute'='bell') {
    const s=this.studio
    if(!s || !this.master || !this.sfx || this.scene!=='race' || !Number.isFinite(frequency)) return
    const t=s.ctx.currentTime, hz=Math.max(90,Math.min(1800,frequency))
    if (voice==='flute') {
      if (!this.road) return
      // A soft breath into the same three partials. The race fader
      // takes the tail with it on pause, photo mode or a restart.
      const out=this.road.bus
      s.note(out,t,'sine',hz*.986,.39,.17,0,.023,hz,.031)
      s.note(out,t,'sine',hz*2.005,.21,.031,0,.018,hz*2)
      s.note(out,t,'sine',hz*3.01,.17,.044,0,.012,hz*3)
      return
    }
    s.note(s.cues,t,'sine',hz,.54,.25,0,.008,hz)
    s.note(s.cues,t,'sine',hz*2.005,.28,.08,.08,.004,hz*2)
    s.note(s.cues,t,'sine',hz*3.01,.12,.045,-.08,.003,hz*3)
  }

  // The Saga's Kvitta: each vehicle's horn, the radio's double-beep over a
  // call, and a ewe answering. Held notes on the effects bus, each about as
  // loud as the chime (momentary loudness), so a honk is heard over the score.
  horn(voice:import('./story-horn').HornVoice) {
    const s=this.studio
    if(!s || !this.master || !this.sfx || this.scene!=='race') return
    // The radio sits in the cab. A horn goes out into the valley, and after
    // 1.75 s the fell answers it.
    const t=s.ctx.currentTime, out=voice==='radio' ? s.sfx : this.world?.calls ?? s.sfx
    if(voice!=='radio') this.world?.honked()
    if(voice==='radio') {
      for(const at of [0,.15])s.hold(out,t+at,'sine',1175,.09,.122,.005,.02)
      return
    }
    if(voice==='bleat') {
      if(this.world?.bleat(t+.22))return
      // Her voice is still being made. Meh-eh-eh: three falling syllables a
      // moment after the horn.
      for(const [i,at] of [.22,.34,.46].entries())
        s.hold(out,t+at,'triangle',520-i*28,.09,.14,.012,.025,470-i*30)
      return
    }
    // Two tones a third apart, like a real horn. Bike and aircraft beep twice.
    const [low,high,length,wave,gain,attack,release,beeps]=({
      car:[392,494,.35,'square',.06,.015,.06,[0]], tractor:[196,247,.42,'sawtooth',.104,.03,.08,[0]],
      rover:[311,392,.38,'square',.06,.015,.06,[0]], bike:[587,740,.16,'square',.06,.01,.04,[0,.23]],
      aircraft:[659,880,.15,'triangle',.097,.01,.04,[0,.22]],
    } as const)[voice]
    for(const at of beeps) {
      s.hold(out,t+at,wave,low,length,gain,attack,release)
      s.hold(out,t+at,wave,high,length,gain*.85,attack,release)
    }
  }

  // Reuse the effects bus and its mute, pause and master controls. A short
  // envelope per hit keeps the voices independent of render frame timing.
  trick(kind:import('./field').Trick | 'out', level:number, pan:number) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race') return
    const t=s.ctx.currentTime, out=s.sfx
    if(kind===0) {
      s.hits.play(out,t,'cog',level*.36,pan)
      for(let i=0;i<3;i++) s.note(out,t+i*.052,'sine',245+i*67,.14,.13*level,pan,.007,925-i*95)
      s.burst(out,t+.15,2700,.75,.24,.17*level,pan)
    } else if(kind===1) {
      s.hits.play(out,t,'tyre',level*.58,pan)
      s.hits.play(out,t+.164,'tyre',level*.25,pan,.8)
      s.burst(out,t,840,.6,.31,.36*level,pan)
      for(const delay of [0,.17,.32]) s.note(out,t+delay,'triangle',132-delay*110,.2,.27*level,pan,.005,51)
    } else if(kind===2) {
      s.hits.play(out,t,'lever',level*.37,pan,.7)
      s.hits.play(out,t+.09,'rail',level*.22,pan,.68)
      for(let i=0;i<4;i++) s.burst(out,t+i*.061,620+i*280,1.1,.29,.28*level,pan)
      s.note(out,t,'sine',80,.32,.2*level,pan,.012,290)
    } else {
      s.hits.play(out,t,'panel',level*.65,pan,.72)
      s.hits.play(out,t+.058,'rail',level*.14,pan,.54)
      s.burst(out,t,320,.45,.66,.48*level,pan)
      s.note(out,t,'sine',135,.56,.46*level,pan,.005,38)
      s.burst(out,t+.032,1900,.7,.29,.19*level,pan)
      s.impact(this.road?.booms ?? s.booms,t,'boom',level,{pan})
    }
  }

  // Kassaveisla's material accents beside its shared impacts (arena-audio.ts):
  // dry wood on a break, a falling rattle on a topple, a rubber bonk on the
  // tyre wall and a hollow thud on a painted solid. The weight, booms
  // included, comes from playImpact.
  town(kind:import('./field').TownSound, level:number, pan:number) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race' || !(level>0)) return
    const t=s.ctx.currentTime, out=s.sfx
    if(kind==='break') {
      s.hits.play(out,t,'timber',.46*level,pan,1.08)
      s.hits.play(out,t+.016,'lever',.1*level,pan,1.4)
    } else if(kind==='topple') {
      for(let i=0;i<3;i++) s.hits.play(out,t+i*.075,'timber',(.56-i*.13)*level,pan,.92-i*.09)
      s.hits.play(out,t+.04,'panel',.3*level,pan,.82)
    } else if(kind==='tyre') s.hits.play(out,t,'tyre',.5*level,pan,.92)
    else s.hits.play(out,t,'panel',.42*level,pan,1.06)
  }

  // The hook for item and weapon sounds: one layered impact at the player's
  // race, scaled by intensity (0-1) and placed by pan and distance in metres.
  // Returns false when nothing could play (no race, muted, no intensity, or
  // still baking). Split screen has one listener, seat one's race: a caller
  // for the other seat passes the nearer seat's pan and distance itself.
  playImpact(kind:ImpactKind, intensity:number, position:ImpactPosition = {}, mix?:ImpactMix) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race') return false
    return s.impact(this.road?.booms ?? s.booms, s.ctx.currentTime, kind, intensity, position,
      this.road?.surface, mix)
  }

  // One item sound outside the circuits: Karmageddon's prizes and a menu's
  // handicap click. A circuit race hears its own through Road (RaceFoley).
  // Returns false when nothing could play, as playImpact does.
  itemCue(cue:ItemCue) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene==='silent' || this.scene==='pause') return false
    this.itemVoices ??= new ItemVoices(s)
    return this.itemVoices.play(cue.phase === 'warning' ? s.cues : s.prizes, s.ctx.currentTime, cue)
  }

  weather(isRaining: boolean, winter=false, light: SkyLight = 'day', town = false) {
    this.winter=winter
    this.light=light
    this.inTown=town
    this.world?.setting(light, isRaining, winter, town)
    if (this.raining === isRaining) return
    this.raining = isRaining
    if (isRaining && this.studio) this.drops ??= rainBuffers(this.studio.ctx)
    this.mixRain()
    if (!isRaining) this.drops = undefined
  }

  private mixRain() {
    const {studio: s, scene} = this
    if (s && this.raining && this.master && this.sfx &&
        (scene === 'race' || scene === 'photo' || scene === 'finish')) {
      this.drops ??= rainBuffers(s.ctx)
      this.rain ??= new RainSound(s.ctx, s.ambience, s.noise, this.drops)
      this.rain.mode(scene)
    } else {
      this.rain?.stop()
      this.rain = undefined
    }
  }

  mode(scene: Scene) {
    if (this.scene === scene) return
    this.scene = scene
    this.mix()
  }

  private mix() {
    const s = this.studio
    if (!s) return
    const t = s.ctx.currentTime
    const driving = this.driving
    const silent = this.scene === 'silent'
    const audible = this.master > 0 && this.sfx > 0
    if(this.scene!=='race' || !audible) {
      this.aircraft?.dispose()
      this.aircraft=undefined
      this.works?.dispose()
      this.works=undefined
    }
    if (!driving && !silent) this.voice?.clear()
    if (this.scene !== 'menu') this.guide?.clear()
    this.voice?.enable(this.scene === 'race' && audible)
    this.guide?.enable(this.scene === 'menu' && audible)
    if (!driving && !silent) this.radioVoice?.clear()
    this.beatVoice?.enable(false)
    this.radioVoice?.enable(this.scene === 'race' && audible)
    if (this.scene !== 'race') this.radioSounds?.stop()
    smooth(s.master.gain, silent ? 0 : this.master, t)
    smooth(s.music.gain, musicFaderGain(this.music), t)
    s.musicLift = musicLiftDb(this.music)
    s.audibleFX=this.sfx>0
    smooth(s.sfx.gain, this.sfx, t)
    if (this.raining) this.mixRain()
    if (!this.world) {
      this.world = new WorldSound(s)
      this.world.setting(this.light, this.raining, this.winter, this.inTown)
    }
    this.world.mode(this.scene, audible)
    if (!driving) {
      this.road?.stop()
      this.road = undefined
      this.otherRoad?.stop()
      this.otherRoad = undefined
      this.fieldPlace = undefined
    } else this.syncRoads()
    this.player?.mode(this.musicChannel)
    this.director?.mode(this.scene)
    this.mixScore()
  }

  private mixScore() {
    const s = this.studio
    if (!s) return
    const driving = this.driving
    const level = this.master && this.music && !this.film ? scoreLevel[this.scene] : 0
    const track = this.nowPlaying
    if (this.songLevel) smooth(this.songLevel.gain, track ? level : 0, s.ctx.currentTime, .09)
    if (this.score && (!level || track || this.score.driving !== driving)) {
      this.score.stop(!!track)
      this.score = undefined
    }
    // Keep an existing score until playback succeeds, without creating a
    // few notes of a new score on every gap between consecutive songs.
    if (level && !track && (this.score || !this.player?.loading)) {
      this.score ??= new Score(s, driving, this.director?.input)
      this.score.level(level)
    }
    if (this.lastSong !== track) {
      this.lastSong = track
      for (const listener of this.listeners) listener()
    }
  }

  ui(event: UIEvent) {
    const s = this.studio
    if (!s || this.scene === 'silent' || !this.sfx || !this.master) return
    const t = s.ctx.currentTime, out = s.sfx
    // A detent on navigation, a firmer latch on selection, two lighter
    // releases on back. Avoid a repeating melody when holding a D-pad.
    if(event==='move') {
      s.hits.play(out,t,'lever',.135,-.08,1.15)
    } else if(event==='back') {
      s.hits.play(out,t,'lever',.19,.1,.95)
      s.hits.play(out,t+.046,'lever',.115,-.15,.63)
    } else if(event==='confirm') {
      s.hits.play(out,t,'lever',.28,0,.72)
      s.hits.play(out,t+.029,'cog',.105,0,.84)
      s.burst(out,t+.01,1320,1.18,.143,.11,.13,.016)
    } else {
      s.hits.play(out,t,'cog',.23,-.26)
      s.hits.play(out,t+.348,'cog',.18,.26,1.26)
      for(const [i,note] of [62,69,74,78,81].entries()) {
        const when=t+i*.081
        s.note(out,when,s.glass,hz(note),.72,.132,i%2?.24:-.24)
        s.note(out,when,s.reed,hz(note-12)*1.004,.46,.072,i%2?-.15:.15)
      }
      s.burst(out,t+.126,3700,.6,.86,.14,.08,.22)
      s.note(out,t,'sine',hz(38),.88,.23)
    }
  }

  // Every menu cue (src/menu-sound.ts): under the effects fader, muted with
  // the rest, silent in the silent scene, never ducking the music.
  cue(name: MenuCue, value = 1, delaySeconds = 0) {
    const s = this.studio
    if (!s || this.scene === 'silent' || !this.sfx || !this.master) return
    playMenuCue({studio: s, out: s.sfx, exhaust: s.engineWave(motors.cx30)}, s.ctx.currentTime + Math.max(0, delaySeconds), name, value)
  }

  // The neon lever (src/neon-sound.ts). The thunk and what follows it are
  // the scene, so the music steps back for them.
  neonCue(name: NeonCue, place: NeonPlace) {
    const s = this.studio
    if (!s || this.scene !== 'race' || !this.sfx || !this.master) return
    const t = s.ctx.currentTime
    if (name === 'thunk') s.duckMusic(t, 10, 2.4, .9)
    playNeonCue(s, s.sfx, t, name, place)
  }

  // Útvarp Sandur (src/valley-radio.ts): its own voice and sounds on the
  // effects bus, the songs it speaks between, and the speech dip.
  radioDeck(): RadioDeck | undefined {
    const s = this.studio, voice = this.radioVoice, story = this.voice, player = this.player
    if (!s || !voice || !story || !player) return
    if (this.radioPanel) return this.radioPanel
    const sounds = this.radioSounds = new RadioSounds(s.ctx, s.sfx), soundtrack = this
    let ducked = false
    return this.radioPanel = {
      speak: (id, onEnd) => voice.play(id, onEnd, true),
      hush: () => voice.clear(),
      get position() { return voice.position },
      get busy() { return story.pending || !!soundtrack.beatVoice?.pending },
      get playhead() { return player.playhead },
      get songs() { return soundtrack.canSkipSong },
      sound: name => this.scene === 'race' ? sounds.play(name) : radioSoundSeconds[name],
      stopSounds: () => sounds.stop(),
      duck: on => { if (on !== ducked) this.talk(ducked = on) },
      gate: ask => { player.interlude = ask },
    }
  }
  // One sound of the scene table while driving (src/scene-cues.ts): the ghost
  // in the wind, a pipe by the road, a sting. Make it ahead of its moment with
  // prepareCue. It dips under speech and stops with the returned handle.
  sceneCue(name: SceneCueName, at: CueAt = {}): HeldCue | undefined {
    const s = this.studio
    if (!s || !this.master || !this.sfx || this.scene !== 'race') return
    return playCue(s.ctx, s.roadLevel, name, at)
  }
  prepareCue(name: SceneCueName, at: CueAt = {}) { if (this.studio) warmCue(this.studio.ctx, name, at) }

  // A recorded family line on the menu (src/menu-voice.ts picks the clip).
  say(clip: string, delayMs = 300) {
    if (this.scene === 'menu') this.guide?.say(clip, delayMs)
  }

  tour(track: Track, x: number, z: number, rightZ = 0, light: SkyLight = 'day') {
    if (!this.world || this.scene !== 'tour' || !this.master || !this.sfx) return
    if (this.light !== light || this.raining || this.winter || this.inTown) this.weather(false, false, light)
    this.world.tour(track, x, z, rightZ)
  }

  // Every frame of a field mode, so the valley is there in an introduction, a
  // conversation and the air, where no road motor runs. The camera has said
  // where the listener is (src/ear.ts).
  outdoors() {
    if (!this.world || !this.home || (this.scene !== 'race' && this.scene !== 'photo') || !this.master || !this.sfx) return
    this.world.around(this.home, {rain: this.rain, at:this.fieldPlace})
    if (!this.road && !this.aircraft) this.rain?.still(this.home.seed)
  }
  private home?: Track

  // Build only cached samples here. Starting Road or its sources early
  // would advance the soundscape while the loading screen is visible.
  prepareRace(race: Race) {
    const s=this.studio
    if(!s) return
    const [player,...rivals]=race.racers.map(r=>r.car)
    this.prepareDrive(race.track,player,rivals)
    this.director?.expect(race)
    if(race.items.enabled) {
      for(const kind of ['cog','hay','tyre','rail','lever'] as const) s.hits.prepare(kind)
      s.items.finish()
    }
  }

  // The same cached samples for any drive, before its first audio update.
  prepareDrive(track: Track, driven: Car, rivals: readonly Car[] = []) {
    const s=this.studio
    if(!s) return
    if(onGravel(track)) s.gravelLoop()
    if(rivals.length>packVoices) prepareCrowd(s.ctx)
    void s.combustion.then(ready=>{ if(!ready) prepareLoops(s.ctx,voiceOf(driven),rivals.map(voiceOf)) })
    if(Induction.fits(driven)) s.hits.prepare('panel')
    this.prepareWorld(track, driven)
  }

  // The rooms, beds and animals of a place, made in small slices.
  prepareWorld(track: Track, driven?: Car) {
    this.home = track
    this.world?.prepare(track, !!driven && roofOf(driven.id) !== 'hood')
  }

  // New roads start silent. A restart can replace them without ever leaving
  // race mode, so mode('race') alone would miss the new buses entirely.
  private syncRoads() {
    if (!this.driving) return
    const audible = this.master > 0 && this.sfx > 0
    this.road?.mode(this.scene, audible)
    this.otherRoad?.mode(this.scene, audible)
  }

  // The loading card primes both seats. Outside a drive their gates stay shut.
  primeRace(race: Race, other?: Race) {
    const s = this.studio
    if (!s) return
    this.road?.stop()
    this.otherRoad?.stop()
    this.openedFlowers = race.garden?.opened ?? 0
    this.road = new Road(s, race, true, this.raining, this.winter, other ? -1 : 0)
    this.otherRoad = other ? new Road(s, other, true, this.raining, this.winter, 1,
      other.player.car.id === race.player.car.id) : undefined
    if (this.otherRoad) this.road.pairWith(this.otherRoad)
    if (this.otherRoad && this.world) {
      this.otherRoad.motors.connect(this.world.space.input)
      this.otherRoad.prizes.connect(this.world.space.input)
    }
    this.syncRoads()
  }

  primeField(race: Race, opponents = 0) {
    if (!this.studio) return
    this.road?.stop()
    this.otherRoad?.stop()
    this.otherRoad = undefined
    this.road = new Road(this.studio, race, false, this.raining, this.winter, 0, false, opponents)
    this.syncRoads()
  }

  update(dt: number, race: Race, onCourse = true, footing?: Footing, other?: Race, at?: import('./field-session').FieldPlace) {
    if (!this.studio || (this.scene !== 'race' && this.scene !== 'photo')) return
    this.fieldPlace = at
    if (this.road?.race !== race || this.otherRoad?.race !== other) {
      if (onCourse) this.primeRace(race, other)
      else this.primeField(race, at?.pack?.length)
    }
    if (!this.road) return
    const garden=race.garden
    if (garden && garden.opened!==this.openedFlowers) {
      const hz=gardenNotes[garden.opened & ~this.openedFlowers]
      // Consume muted and stale events too. Resuming cannot replay them.
      this.openedFlowers=garden.opened
      if (hz && garden.since<.15 && dt>0 && dt<=.15) this.chime(hz,'flute')
    }
    if (this.master && this.sfx) {
      if (onCourse) this.world?.drive(race, this.road, this.rain)
      else this.world?.around(race.track, {speed: race.player.speed, covered: roofOf(race.player.car.id) !== 'hood', road: this.road, rain: this.rain, at})
    }
    this.road.update(dt, this.scene === 'photo', Number(this.bumper), footing, at)
    if (this.otherRoad) {
      this.otherRoad.ground.shelter = this.road.ground.shelter
      this.otherRoad.update(dt, this.scene === 'photo', Number(this.bumper))
    }
    if (onCourse) this.director?.update(dt, race, other)
    this.rain?.update(race)
  }
}
