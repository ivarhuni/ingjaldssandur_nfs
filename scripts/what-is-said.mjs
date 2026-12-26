// Who speaks now, as the child sees it: the plate on the glass, or the page's own
// portrait and words while a drawn page is open. The markup of the page stays in the
// document on the road and is written to there too, so reading it proves nothing.
/** window.said() in the page: {line,remote}, or nothing while nobody stands there. */
export async function watchSpeech(page) {
  const put=()=>{
    window.said=()=>{
      const shown=node=>node.checkVisibility({visibilityProperty:true})&&node.getBoundingClientRect().width>0
      const plate=[...document.querySelectorAll('#telemetry .glass-plate,#telemetry .story-hud[data-game] .story-voice')].find(shown)
      if(!plate)return
      const words=plate.querySelector('.story-words p,:scope > p > span'), line=words&&shown(words)?words.textContent.trim():''
      if(!line)throw Error('an empty plate')
      return {line,remote:[...plate.querySelectorAll('.handset')].some(shown)}
    }
  }
  await page.addInitScript(put)
  await page.evaluate(put)
}
