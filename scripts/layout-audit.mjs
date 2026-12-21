// The layout audit of decision 10.4 item 4, run in the page with
// page.evaluate(layoutAudit, name): a label is clipped when its text leaves the
// window or a box that clips it; a control, a heading, a hint or the Graphics
// lens sits on the car when it overlaps the bonnet or the plate. Used by
// scripts/check-settings-flow.mjs and scripts/check-room.mjs (Lane C).
export function layoutAudit(screenName) {
  const vw=innerWidth, vh=innerHeight, ui=document.getElementById('ui')
  // The car's bonnet and plate as parts of the box the world publishes for the
  // car where it stands (--car-x, -y, -w, -h; src/menu-world.ts), measured on
  // the painted car (public/art/blue-hour.png: car layer 596, 283, 1076 x 433;
  // bonnet 690-1110 x 395-490; plate 716-856 x 552-596).
  const root=getComputedStyle(document.documentElement)
  const [x,y,w,h]=['x','y','w','h'].map(k=>parseFloat(root.getPropertyValue('--car-'+k)))
  const part=(l,t,r,b)=>w>0?{left:x+l*w,top:y+t*h,right:x+r*w,bottom:y+b*h}:null
  const car={bonnet:part(.087,.259,.478,.478),plate:part(.112,.621,.242,.723)}
  const shown=e=>{for(let n=e;n&&n!==ui;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<.1)return false}return true}
  const label=e=>{const at=e.closest('[data-row],[data-act],[data-lan],[data-bind],h1,figcaption,footer,.inner-head')
    return (at?.dataset?.row||at?.dataset?.act||at?.dataset?.lan||at?.dataset?.bind||at?.tagName.toLowerCase()||e.tagName.toLowerCase())+': '+(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,32)}
  const clipped=[], range=document.createRange(), walk=document.createTreeWalker(ui,NodeFilter.SHOW_TEXT)
  for(let t;(t=walk.nextNode());) {
    const el=t.parentElement
    if(!t.textContent.trim()||!shown(el)||el.closest('.leaving'))continue
    if(getComputedStyle(el).textOverflow==='ellipsis'&&el.scrollWidth>el.clientWidth+1){clipped.push({label:label(el),by:'ellipsis'});continue}
    range.selectNodeContents(t)
    for(const r of range.getClientRects()) {
      if(r.width<1||r.height<1)continue
      const slack=r.height*.3
      if(r.left<-.5||r.right>vw+.5||r.top<-slack||r.bottom>vh+slack){clipped.push({label:label(el),by:'the window'});break}
      let cut
      for(let n=el;n&&n!==ui&&!cut;n=n.parentElement) {
        const s=getComputedStyle(n)
        if(s.overflowX==='visible'&&s.overflowY==='visible'&&s.clipPath==='none')continue
        const b=n.getBoundingClientRect()
        if(r.left<b.left-1||r.right>b.right+1||r.top<b.top-slack||r.bottom>b.bottom+slack)cut=n
      }
      if(cut){clipped.push({label:label(el),by:(cut.className||cut.tagName)+''});break}
    }
  }
  const parts=[...ui.querySelectorAll('button,[data-act],[tabindex],input,select,.graphics-preview,.lan-grid,.inner-head,footer .hints > *')]
    .filter(e=>shown(e)&&!e.closest('.leaving'))
  const over=[], groups=['graphics-panel','graphics-preview','lan-options','lan-grid','settings-book','io-screen','inner-head']
  for(const [part,c] of Object.entries(car)) if(c) for(const e of parts) {
    const r=e.getBoundingClientRect()
    const across=Math.min(r.right,c.right)-Math.max(r.left,c.left), down=Math.min(r.bottom,c.bottom)-Math.max(r.top,c.top)
    if(across>1&&down>1)over.push({part,label:label(e),share:Math.round(100*across*down/((c.right-c.left)*(c.bottom-c.top))),
      group:groups.find(g=>e.closest('.'+g))??(e.closest('footer')?'footer':'other')})
  }
  return {screen:screenName,world:document.body.dataset.world,size:vw+'x'+vh,
    car:Object.fromEntries(Object.entries(car).map(([k,c])=>[k,c&&[c.left,c.top,c.right,c.bottom].map(Math.round)])),clipped,over}
}
