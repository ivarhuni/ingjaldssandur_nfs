import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { carStrip, layStrip, pressPicture } from '../src/garage'
import { MiniElement } from './mini-dom'

const strip = () => new MiniElement('div'), lay = (on: MiniElement, html: string) => layStrip(on as unknown as Element, html)

test('a press on the vehicle that stands there lights its row again', () => {
  const shelf = strip(), log: string[] = []
  lay(shelf, carStrip(cars, cars[0], { [cars[0].id]: makeTune(cars[0]) }))
  const press = (el: MiniElement) => pressPicture(el as unknown as Element, (slot, delta) => log.push(slot + ' ' + delta), slot => log.push('light ' + slot))
  const pictures = shelf.querySelectorAll('[data-fit]')
  assert.ok(press(pictures[3].querySelector('img')!))
  assert.ok(press(pictures[5]))
  assert.ok(!press(shelf), 'beside the pictures')
  assert.deepEqual(log, ['light car', 'car 2'])
})

test('the same choices stay as they lie while the workshop is built, so a finger on one is not lost', () => {
  const shelf = strip(), row = (car: number) => carStrip(cars, cars[car], {})
  lay(shelf, row(1))
  const pressed = shelf.querySelectorAll('[data-fit]')[5]
  lay(shelf, row(1))
  assert.ok(shelf.contains(pressed))
  lay(shelf, row(2))
  assert.ok(!shelf.contains(pressed))
  lay(shelf, '')
  lay(shelf, row(2))
  assert.equal(shelf.children.length, 7)
})
