export type Language = 'is' | 'en'
export const languageKey = 'sandur.language'
function readLanguage(): Language {
  if(typeof window==='undefined') return 'en'
  const override=window.history?.state?.[languageKey]
  if(override==='en' || override==='is') return override
  try { return window.localStorage.getItem(languageKey)==='en' ? 'en' : 'is' }
  catch { return 'is' }
}
let current = readLanguage()
export const isIcelandic = () => current==='is'
export const tr = (english:string, icelandic:string) => isIcelandic() ? icelandic : english
// Icelandic writes a decimal comma, English a decimal point.
export const decimal = (value:number, digits:number) => {
  const text=value.toFixed(digits)
  return isIcelandic() ? text.replace('.',',') : text
}
function labelDocument() {
  if(typeof document!=='undefined') document.documentElement.lang=current
}
export function setLanguage(language:Language) {
  current=language
  labelDocument()
  if(typeof window==='undefined') return
  // The menu reloads to rebuild translated labels. The current history entry
  // survives that reload even when both browser storage APIs are blocked.
  const history=window.history
  try { window.localStorage.setItem(languageKey,language) } catch {
    history?.replaceState({...history.state,[languageKey]:language},'')
    return
  }
  if(history?.state?.[languageKey]!==undefined) {
    const state={...history.state}
    delete state[languageKey]
    history.replaceState(state,'')
  }
}
labelDocument()
