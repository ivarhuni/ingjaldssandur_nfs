// The text a sighted player can read in an HTML fragment: every text node
// outside elements with the hidden attribute or the assistive class (visually
// hidden, read by screen readers). aria-hidden text is still on screen.
// Attribute values (aria-label and friends) are not text nodes.
const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'])

export function visibleText(html:string) {
  const texts:string[]=[]
  const stack:{name:string,hidden:boolean}[]=[]
  const hidden=()=>stack.some(e=>e.hidden)
  const tag=/<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|<!--[\s\S]*?-->/g
  let at=0
  for(const m of html.matchAll(tag)) {
    const text=html.slice(at,m.index).replace(/&nbsp;/g,' ').trim()
    if(text && !hidden())texts.push(text)
    at=m.index!+m[0].length
    if(!m[2])continue
    const [,closing,name,attrs,self]=m
    const lower=name.toLowerCase()
    if(closing) {
      const open=stack.map(e=>e.name).lastIndexOf(lower)
      if(open<0)throw Error('Unbalanced </'+name+'> in '+html.slice(Math.max(0,m.index!-80),m.index!+20))
      stack.length=open
      continue
    }
    if(self || voids.has(lower))continue
    const quiet=/(^|\s)hidden(\s|=|$)/.test(attrs) ||
      /\bclass="[^"]*\bhud-assistive\b/.test(attrs) || lower==='style' || lower==='script'
    stack.push({name:lower,hidden:quiet})
  }
  const tail=html.slice(at).trim()
  if(tail && !hidden())texts.push(tail)
  return texts
}

// The one proper name with digits a child may see: route 624, the valley's
// road (DESIGN.md names it part of the local identity). Any numeric
// character counts, not only 0-9 (½, ², ①).
const names=/\b624\b/g
export function digitsIn(texts:readonly string[]) {
  return texts.filter(text=>/\p{N}/u.test(text.replace(names,'')))
}
