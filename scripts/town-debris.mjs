// Enter Kassaborgin through the menu as a player does, drive into the
// crates until something breaks, retry once and return to the main menu.
// The town marks which debris engine it built on <body data-debris>.
import assert from 'node:assert/strict'

export async function playTown(page,{click,screen,shot,expect='rapier',name='town'}) {
  const engine=()=>page.evaluate(()=>document.body.dataset.debris)
  const score=()=>page.evaluate(()=>Number(document.querySelector('[data-ring="score"]')?.textContent.replace(/\D/g,'')||0))
  await click('events')
  await screen('events')
  await click('arena')
  // Karmageddon takes one or two players, so it asks for the count first.
  if(await page.evaluate(()=>document.body.dataset.screen==='players')) await click('players-1')
  await screen('activity')
  await click('play-field')
  await screen('field')
  assert.equal(await engine(),expect,'the town debris runs on '+expect)
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('[data-ring="score"]')?.textContent.replace(/\D/g,'')||0)>0,undefined,{timeout:60000})
  // Let the first pieces fly and land.
  await page.waitForTimeout(1500)
  await shot?.(name+'-'+expect)
  await page.keyboard.up('w')
  const scored=await score()
  await click('field-pause')
  await screen('field-pause')
  // Retry frees the round's world and builds a fresh town.
  await click('play-field')
  await screen('field')
  assert.equal(await engine(),expect,'the retried town debris runs on '+expect)
  await click('field-pause')
  await screen('field-pause')
  await click('home')
  await screen('home')
  return {engine:expect,scored}
}
