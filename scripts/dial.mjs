// What the round speedometer at the foot of the picture shows (src/speedo.ts): whose face it has and
// the figures on it, NaN while it shows none. For page.evaluate and page.waitForFunction: it runs in the page.
export const dialReads=()=>{
  const dial=document.querySelector('#telemetry .speedo:not([hidden])')
  if(!dial)return null
  const figures=[...dial.querySelectorAll('.speedo-digits b')].map(b=>b.textContent).join('')
  return {kind:dial.dataset.kind,kmh:figures?Number(figures):NaN}
}
