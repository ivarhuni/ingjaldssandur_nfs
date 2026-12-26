import type { Graphics } from '../graphics'
import type { SplitChoice } from '../split-layout'
import type { Profile } from '../profile'

// A page of the shoreline menu, told and not drawn: what stands on it, what each row is called and what it says now.
// src/shore/shore.ts walks it, src/shore/view.ts draws it and keeps what is drawn when the page is told again.
// The words are plain text. Nothing in here is markup.

/** What the sea shows while a row has the focus. */
export type Sea =
  | {show:'volume', of:'master'|'music'|'sfx', at:number}
  | {show:'split', at:SplitChoice}
  | {show:'camera', at:number}
  | {show:'season', at:Profile['titleSeason']}
  | {show:'opponents', at:Profile['level']}
  | {show:'assist'|'gearbox'|'motion', on:boolean}
  | {show:'graphics', part:'all'|keyof Graphics, at:Graphics}

/**
 * amount: a share from 0 to 1 that a hand can hold and glide through. choice: one of a few, round and round.
 * page: opens another page. action: does something at once.
 */
export type Kind = 'amount'|'choice'|'page'|'action'

export type Row = {
  /** The action of main.ts, or of the page's own room (io-, music-). */
  id:string
  kind:Kind
  name:string
  value?:string
  /** A sentence about the row: on Graphics under the one in hand, elsewhere for a screen reader. */
  say?:string
  /** amount: from 0 to 1. */
  level?:number
  /** choice: which one of how many, for a screen reader. */
  at?:number
  of?:number
  /** Why it cannot be changed now. The row stays and can be walked to. */
  locked?:string
  /** Nothing to press at the moment and nothing to say about it. It is passed over. */
  idle?:boolean
  /** The song that is heard now. */
  current?:boolean
  /** A second thing this row can do, for whoever confirms. word: the same in one word, for the line at the foot. */
  also?:{id:string, name:string, word:string}
  /** What a screen reader calls it, when the name alone is not enough. */
  spoken?:string
  sea?:Sea
}

/** name: for a screen reader. note: a line under the group, with what it says now after it. */
export type Group = {id:string, name?:string, rows:readonly Row[], note?:string, noted?:string}
export type Passage = {head?:string, lines:readonly string[]}
/** Each seat's own colour: ice, gold, pink and violet. */
export const seatColours:readonly string[] = ['#7ef2ee','#ffd471','#ff7ad9','#b28cff']
/** keys: those of the car, for the lines beside a pause. Empty: there is only a plate. colour: this person's own in this game. Without it the first is ice and the second gold. */
export type Seat = {name:string, keys:string, colour?:string}
export type KeyWord = {key:string, word:string
  /** It says nothing to the row in hand. Its place is kept, so that the others stand still. */
  idle?:boolean}
/** What the wheel and the pedals say at this moment, from -1 or 0 to 1. */
export type Live = {source:string, steer:number, throttle:number, brake:number, clutch:number, down:readonly string[]}
/** The keyboard, the pad or the wheel, drawn beside the list. keys: what of it belongs to a row. words: what is printed on it. */
export type Rig = {board:'keyboard'|'controller'|'wheel'|'none', keys:Readonly<Record<string, readonly string[]>>, words:Readonly<Record<string, string>>}

export type Page = {
  /** The same id told again is the same page: its rows change where they stand. */
  id:string
  title:string
  /** Where Back leads. Without it nothing above the title is pressed. */
  up?:string
  /** Small parts above the title: the track, the clock. */
  over?:readonly string[]
  /** What there is to do, or what the question means. */
  say?:readonly string[]
  /** A question that waits for an answer. */
  asks?:boolean
  groups:readonly Group[]
  text?:readonly Passage[]
  notes?:readonly string[]
  /** What a screen reader says while the page is open, and what of it everybody must see. */
  status?:string
  news?:string
  /** Two or more people at one screen, the first one first. */
  seats?:readonly Seat[]
  /**
   * These seats, counted from 0, wait for a controller. tag: whose it is, when there are more than one. enter: what Enter does
   * on the row go. It stands after the last line of say, and only while that row is in hand.
   */
  waits?:{seats:readonly number[], go:string, enter?:string, tag?:string, colour?:string}
  /** The keys of the car, beside a pause. */
  guide?:readonly KeyWord[]
  rig?:Rig
}

/** A page with a memory of its own, for as long as it is open: Controls and My music. */
export interface Room {
  page():Page
  /** The row to stand on, once, when the room has moved it. */
  focus?:string
  act(id:string, d:1|-1):void
  /** One step back inside the room. False: there is none left. */
  back():boolean
  /** Once a frame. True when the page says something else than before. */
  frame?():boolean
  live?():Live|undefined
  dispose():void
}

export const rowsOf = (page:Page):Row[] => page.groups.flatMap(g => g.rows)
export const rowOf = (page:Page, id:string|undefined) => id === undefined ? undefined : rowsOf(page).find(r => r.id === id)
/** The word above the title that leads back. It is walked to like a row, with Tab, and is all there is to press on a page of text. */
export const upId = '‹'
/** Whether left and right change it. */
export const turns = (row:Row|undefined) => row?.kind === 'amount' || row?.kind === 'choice'
