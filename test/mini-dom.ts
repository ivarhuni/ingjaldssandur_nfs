// A small document for rendering a HUD in Node: enough of the DOM for the
// field panels (innerHTML parsing, simple selectors, attributes, dataset,
// classList, text) so a test can read the text a player actually sees.
import type { TestContext } from 'node:test'

const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'])
const tagPattern=/<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|<!--[\s\S]*?-->/g
const attrPattern=/([^\s=/]+)(?:=("[^"]*"|'[^']*'|[^\s>]+))?/g
const decode=(s:string)=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')

export class MiniText {
  parent?:MiniElement
  constructor(public data:string) {}
  get textContent() {return this.data}
}

type Part={tag?:string,id?:string,classes:string[],attrs:[string,string|undefined][],not:Part[]}

function parseCompound(text:string):Part {
  const part:Part={classes:[],attrs:[],not:[]}
  const re=/^([a-zA-Z][\w-]*|\*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:=("[^"]*"|'[^']*'|[^\]]+))?\]|:not\(([^)]*)\)/g
  let at=0
  for(const m of text.matchAll(re)) {
    if(m.index!==at)throw Error('Unsupported selector '+text)
    at=m.index+m[0].length
    if(m[1] && m[1]!=='*')part.tag=m[1].toLowerCase()
    else if(m[2])part.id=m[2]
    else if(m[3])part.classes.push(m[3])
    else if(m[4])part.attrs.push([m[4],m[5]?.replace(/^["']|["']$/g,'')])
    else if(m[6]!==undefined)part.not.push(parseCompound(m[6]))
  }
  if(at!==text.length)throw Error('Unsupported selector '+text)
  return part
}

function matches(el:MiniElement,part:Part):boolean {
  if(part.tag && el.tagName!==part.tag)return false
  if(part.id && el.getAttribute('id')!==part.id)return false
  for(const c of part.classes)if(!el.classList.contains(c))return false
  for(const [name,value] of part.attrs) {
    if(!el.hasAttribute(name))return false
    if(value!==undefined && el.getAttribute(name)!==value)return false
  }
  return part.not.every(n=>!matches(el,n))
}

// Descendant and child combinators over compound selectors, comma lists.
function select(root:MiniElement,selector:string) {
  const lists=selector.split(',').map(s=>s.trim().replace(/\s*>\s*/g,' > ').split(/\s+/))
  const found:MiniElement[]=[]
  for(const el of root.descendants()) {
    for(const tokens of lists) {
      if(matchChain(el,tokens,root)) {found.push(el);break}
    }
  }
  return found
}
function matchChain(el:MiniElement,tokens:string[],root:MiniElement):boolean {
  const last=tokens.at(-1)!
  if(!matches(el,parseCompound(last)))return false
  if(tokens.length===1)return true
  const rest=tokens.slice(0,-1)
  if(rest.at(-1)==='>') {
    const up=el.parent
    return !!up && up!==root.parent && matchChain(up,rest.slice(0,-1),root)
  }
  for(let up=el.parent;up && up!==root.parent;up=up.parent)if(matchChain(up,rest,root))return true
  return false
}

export class MiniElement extends EventTarget {
  parent?:MiniElement
  childNodes:(MiniElement|MiniText)[]=[]
  readonly attributes=new Map<string,string>()
  readonly style:Record<string,string>&{setProperty(k:string,v:string):void}=
    Object.assign(Object.create(null),{setProperty(this:Record<string,string>,k:string,v:string){this[k]=v}})
  onclick:unknown=null
  disabled=false
  readonly dataset:Record<string,string|undefined>
  constructor(readonly tagName:string) {
    super()
    const key=(name:string)=>'data-'+name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())
    this.dataset=new Proxy({},{
      get:(_,name:string)=>this.attributes.get(key(name)),
      set:(_,name:string,value)=>{this.attributes.set(key(name),String(value));return true},
      deleteProperty:(_,name:string)=>{this.attributes.delete(key(name));return true},
      has:(_,name:string)=>this.attributes.has(key(name)),
    })
  }
  get children() {return this.childNodes.filter((n):n is MiniElement=>n instanceof MiniElement)}
  get firstElementChild() {return this.children[0]??null}
  get firstChild() {return this.childNodes[0]??null}
  *descendants():Generator<MiniElement> {
    for(const child of this.children) {yield child;yield* child.descendants()}
  }
  get textContent():string {return this.childNodes.map(n=>n.textContent).join('')}
  set textContent(value:string) {this.replaceChildren(...(value===''?[]:[new MiniText(String(value))]))}
  get innerHTML() {return this.childNodes.map(serialize).join('')}
  set innerHTML(html:string) {this.replaceChildren(...parse(String(html)))}
  get hidden() {return this.attributes.has('hidden')}
  set hidden(value:boolean) {this.toggleAttribute('hidden',!!value)}
  get className() {return this.attributes.get('class')??''}
  set className(value:string) {this.attributes.set('class',value)}
  get width() {return Number(this.attributes.get('width')??0)}
  set width(value:number) {this.attributes.set('width',String(value))}
  get height() {return Number(this.attributes.get('height')??0)}
  set height(value:number) {this.attributes.set('height',String(value))}
  readonly clientWidth=0
  get classList() {
    const list=()=>this.className.split(/\s+/).filter(Boolean)
    const save=(names:string[])=>{this.className=names.join(' ')}
    return {
      contains:(name:string)=>list().includes(name),
      add:(...names:string[])=>save([...new Set([...list(),...names])]),
      remove:(...names:string[])=>save(list().filter(n=>!names.includes(n))),
      toggle:(name:string,force?:boolean)=>{
        const on=force??!list().includes(name)
        save(on?[...new Set([...list(),name])]:list().filter(n=>n!==name))
        return on
      },
    }
  }
  getAttribute(name:string) {return this.attributes.get(name)??null}
  setAttribute(name:string,value:string) {this.attributes.set(name,String(value))}
  removeAttribute(name:string) {this.attributes.delete(name)}
  hasAttribute(name:string) {return this.attributes.has(name)}
  toggleAttribute(name:string,force?:boolean) {
    const on=force??!this.attributes.has(name)
    if(on)this.attributes.set(name,this.attributes.get(name)??'')
    else this.attributes.delete(name)
    return on
  }
  querySelector(selector:string) {return select(this,selector)[0]??null}
  querySelectorAll(selector:string) {return select(this,selector)}
  append(...nodes:(MiniElement|MiniText|string)[]) {
    for(const node of nodes) {
      const child=typeof node==='string'?new MiniText(node):node
      child.parent?.childNodes.splice(child.parent.childNodes.indexOf(child),1)
      child.parent=this
      this.childNodes.push(child)
    }
  }
  prepend(node:MiniElement) {
    this.append(node)
    this.childNodes.unshift(this.childNodes.pop()!)
  }
  appendChild<T extends MiniElement|MiniText>(node:T) {this.append(node);return node}
  replaceChildren(...nodes:(MiniElement|MiniText)[]) {
    for(const old of this.childNodes)old.parent=undefined
    this.childNodes=[]
    this.append(...nodes)
  }
  insertBefore<T extends MiniElement|MiniText>(node:T,next:MiniElement|MiniText|null) {
    if((node as unknown)===next)return node
    this.append(node)
    if(next) {this.childNodes.pop();this.childNodes.splice(this.childNodes.indexOf(next),0,node)}
    return node
  }
  after(...nodes:MiniElement[]) {
    const all=this.parent?.childNodes??[],next=all[all.indexOf(this)+1]??null
    for(const node of nodes)this.parent?.insertBefore(node,next)
  }
  remove() {
    if(!this.parent)return
    this.parent.childNodes.splice(this.parent.childNodes.indexOf(this),1)
    this.parent=undefined
  }
  insertAdjacentHTML(where:string,html:string) {
    const nodes=parse(html)
    if(where==='afterbegin')this.replaceChildren(...nodes,...this.childNodes)
    else if(where==='beforeend')this.append(...nodes)
    else throw Error('Unsupported place '+where)
  }
  matches(selector:string) {return selector.split(',').some(s=>matches(this,parseCompound(s.trim())))}
  closest(selector:string):MiniElement|null {return this.matches(selector)?this:this.parent?.closest(selector)??null}
  contains(node:unknown):boolean {return node===this || [...this.descendants()].some(el=>el===node)}
  get isConnected():boolean {return typeof document!=='undefined' && ((document.body as unknown)===this || !!this.parent?.isConnected)}
  get parentElement() {return this.parent??null}
  get childElementCount() {return this.children.length}
  get lastElementChild() {return this.children.at(-1)??null}
  readonly offsetWidth=0
  /** A press, or anything else that rises through the page to its listeners. */
  send(type:string,more:object={}) {
    const event=Object.assign(new Event(type,{cancelable:true}),more)
    let on=true
    Object.defineProperty(event,'target',{value:this})
    event.stopPropagation=()=>{on=false}
    for(let el:MiniElement|undefined=this;el && on;el=el.parent)EventTarget.prototype.dispatchEvent.call(el,event)
    return event
  }
  click() {this.send('click',{detail:0})}
  setPointerCapture() {}
  getContext() {return null}
  getBoundingClientRect() {return {left:0,top:0,width:0,height:0}}
  // Nothing hidden or taken away can hold the focus: see activeElement in miniDocument.
  focus() {if(typeof document!=='undefined')(document as unknown as {held?:MiniElement}).held=this}
  toDataURL() {return 'data:,'}
}

function serialize(node:MiniElement|MiniText):string {
  if(node instanceof MiniText)return node.data
  const attrs=[...node.attributes].map(([k,v])=>v===''?' '+k:' '+k+'="'+v.replace(/"/g,'&quot;')+'"').join('')
  if(voids.has(node.tagName))return '<'+node.tagName+attrs+'>'
  return '<'+node.tagName+attrs+'>'+node.childNodes.map(serialize).join('')+'</'+node.tagName+'>'
}

export function parse(html:string) {
  const top=new MiniElement('#fragment')
  let open=top,at=0
  for(const m of html.matchAll(tagPattern)) {
    const text=html.slice(at,m.index)
    if(text)open.append(new MiniText(decode(text)))
    at=m.index!+m[0].length
    if(!m[2])continue
    const [,closing,rawName,attrs,self]=m
    const name=rawName.toLowerCase()
    if(closing) {
      let up:MiniElement|undefined=open
      while(up && up!==top && up.tagName!==name)up=up.parent
      if(!up || up===top)throw Error('Unbalanced </'+name+'>')
      open=up.parent!
      continue
    }
    const el=new MiniElement(name)
    for(const a of attrs.matchAll(attrPattern))el.attributes.set(a[1],a[2]===undefined?'':decode(a[2].replace(/^["']|["']$/g,'')))
    open.append(el)
    if(!self && !voids.has(name))open=el
  }
  const tail=html.slice(at)
  if(tail)open.append(new MiniText(decode(tail)))
  const nodes=[...top.childNodes]
  top.replaceChildren()
  return nodes
}

// The text a sighted player reads: text nodes outside the hidden attribute
// and the visually hidden assistive class.
export function shownText(root:MiniElement) {
  const texts:string[]=[]
  const walk=(node:MiniElement)=>{
    if(node.hidden || node.classList.contains('hud-assistive'))return
    for(const child of node.childNodes) {
      if(child instanceof MiniText) {
        const text=child.data.trim()
        if(text)texts.push(text)
      } else walk(child)
    }
  }
  walk(root)
  return texts
}

// Install the document (and a window for blur listeners) for one test.
// Returns the host every panel appends to.
export function miniDocument(t:TestContext) {
  const saved=['document','window'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)] as const)
  t.after(()=>{
    for(const [name,original] of saved) {
      if(original)Object.defineProperty(globalThis,name,original)
      else Reflect.deleteProperty(globalThis,name)
    }
  })
  const body=new MiniElement('body')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:(tag:string)=>new MiniElement(tag.toLowerCase()),body,documentElement:new MiniElement('html'),
    held:undefined as MiniElement|undefined,
    get activeElement() {return this.held?.isConnected ? this.held : body},
  }})
  if(!('window' in globalThis))Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()})
  return body
}
