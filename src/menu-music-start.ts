// When the menu song may start without waiting for the player.

type Launch = {
  protocol: string
  muted: boolean
  master: number
  music: number
  screen: string
  hidden: boolean
}
type Audio = {
  readonly hasMenuSong: boolean
  mode(scene: 'silent'): void
  unlock(): void
}

// The packaged game (sandur:) allows autoplay with sound, see the window's
// autoplayPolicy in desktop/main.cjs. It opens the menu song at launch unless
// the player muted the game, turned the master or music fader to zero, turned
// every menu song off, or already left the main menu.
export function startsAtLaunch(launch: Omit<Launch,'hidden'> & {menuSong: boolean}) {
  return launch.protocol === 'sandur:' && !launch.muted && launch.master > 0 && launch.music > 0 &&
    launch.screen === 'home' && launch.menuSong
}

// Call once the music library is ready. A hidden window gets the audio graph
// but stays silent. Showing it switches the scene to the menu, which starts
// the song. The check ignores the current scene, so a window hidden before
// this call still starts its song when shown.
export function startMenuMusic(audio: Audio, launch: Launch) {
  if (!startsAtLaunch({...launch, menuSong: audio.hasMenuSong})) return false
  if (launch.hidden) audio.mode('silent')
  audio.unlock()
  return true
}

// Browsers allow sound only after one of these inputs (the HTML activation-
// triggering events). A touch grants activation on release, not on press.
export const activationEvents = ['keydown', 'pointerdown', 'pointerup', 'touchend', 'click'] as const
