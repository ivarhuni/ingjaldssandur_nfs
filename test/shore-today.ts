// What the menus of the game say today, and what the shoreline says in their place. Both are asked of src/main.ts
// itself: the functions that build the pages are taken out of it as they stand and run with a race, a mission or
// a pair of players that the test makes up. So a row that somebody adds to the old page alone is missed here.
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import ts from 'typescript'
import type { Page, Room, Row } from '../src/shore/page'
import { MiniElement, parse, shownText } from './mini-dom'

registerHooks({
  resolve:(specifier, context, next) => specifier.endsWith('.css') ? {url:new URL(specifier, context.parentURL).href, shortCircuit:true} : next(specifier, context),
  load:(url, context, next) => url.endsWith('.css') ? {format:'module', source:'', shortCircuit:true} : next(url, context),
})

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
const tree = ts.createSourceFile('main.ts', source, ts.ScriptTarget.ES2022, true)
const wanted = ['settings','graphicsSettings','credits','pause','seatGuide','seatsAt','pauseField','confirmStoryReset','confirmDeparture','confirmCupDeparture',
  'confirmRoomExit','confirmLanguage','cupExitMessage','cupKm','control','back','head','sharedSetting','cover','footer','adjust','assistControl','assistLabel','row','icon',
  'levelName','cupLevel','cameras','cameraChoice','valueDelta','act','save','persist','shoreTold','crewSeats','nobodysCar','refreshHints','overDrive','waitHere','seatTold'] as const
type Name = typeof wanted[number]

const pieces = new Map<string, string>()
/** The names of the drawings beside the rows. */
export const drawings:string[] = []
for (const statement of tree.statements) {
  if (ts.isImportDeclaration(statement) && (statement.moduleSpecifier as ts.StringLiteral).text === 'lucide') {
    const names = statement.importClause?.namedBindings
    if (names && ts.isNamedImports(names)) drawings.push(...names.elements.filter(e => !e.isTypeOnly).map(e => e.name.text))
  }
  if (ts.isFunctionDeclaration(statement) && statement.name) pieces.set(statement.name.text, statement.getText(tree))
  if (ts.isVariableStatement(statement)) for (const d of statement.declarationList.declarations)
    if (ts.isIdentifier(d.name)) pieces.set(d.name.text, 'var ' + d.getText(tree))
}
for (const name of wanted) if (!pieces.has(name)) throw Error('src/main.ts has no ' + name + ' any more: tell test/shore-today.ts where its rows went')
const code = ts.transpileModule([...pieces].filter(([name]) => (wanted as readonly string[]).includes(name)).map(([,text]) => text).join('\n'), {compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.None}}).outputText

/** The functions of main.ts with this world around them. A name nobody gave them is an error and not a silent nothing. */
export function mainOf(world:Record<string, unknown>) {
  const env = new Proxy(world, {
    has:(_, name) => typeof name === 'string' && !(name in globalThis && !(name in world)),
    get:(_, name) => {
      if (name === Symbol.unscopables) return
      if (!(name in world)) throw Error('src/main.ts asks for ' + String(name) + ', which test/shore-today.ts does not know')
      return world[name as string]
    },
  })
  return new Function('world', 'with(world){' + code + ';return {' + wanted.join(',') + '}}')(env) as Record<Name, (...a:unknown[]) => unknown>
}

export type Seen = {id:string, name:string, value:string}
export type Told = {title:string, texts:string[], rows:Seen[]}
const tidy = (words:string) => words.replace(/\s+/g, ' ').trim()

/** The old page as a player reads it. */
export function readOld(html:string):Told {
  const root = new MiniElement('main'), of = (el:MiniElement) => tidy(shownText(el).join(' '))
  root.replaceChildren(...parse(html))
  const rows = [...root.querySelectorAll('button[data-act]'), ...root.querySelectorAll('.locked')].map(el => {
    const strong = el.querySelector('strong') ?? el.querySelector('b'), value = strong ? of(strong) : ''
    const all = of(el), name = value && all.endsWith(value) ? tidy(all.slice(0, -value.length)) : all
    return {id:el.getAttribute('data-act') ?? el.getAttribute('data-row') ?? '', name, value}
  }).filter(r => r.id !== 'back' || r.name)
  const title = root.querySelector('h2') ?? root.querySelector('h1')
  return {title:title ? of(title) : '', rows,
    texts:[...root.querySelectorAll('p'), ...root.querySelectorAll('.overline'), ...root.querySelectorAll('h3')].map(of).filter(Boolean)}
}

export const isRoom = (what:Page|Room):what is Room => 'page' in what
/** The same of a new page. A lock says why, as the old row did after its value. */
export const readNew = (page:Page):Told => ({title:page.title, texts:[...page.over ?? [], ...page.say ?? [], ...page.notes ?? [],
  ...page.groups.map(g => [g.note, g.noted].filter(Boolean).join(' ')), ...(page.text ?? []).flatMap(t => [t.head ?? '', ...t.lines])].filter(Boolean),
  rows:page.groups.flatMap(g => g.rows).map((r:Row) => ({id:r.id, name:tidy(r.name + ' ' + (r.say ?? '')), value:r.value ?? ''}))})
export const plain = (words:string) => words.replace(/&nbsp;/g, ' ').normalize('NFC').toLocaleLowerCase('is').replace(/[\s·/|]+/g, ' ').trim()
