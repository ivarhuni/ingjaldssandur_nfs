// The town's debris in the built game (vite preview) or the single-file
// build (--portable): Rapier with no console error, then a forced failed
// physics start that falls back to the arcs, also with no console error.
import { checkRenderer } from './check-renderer.mjs'
import { playTown } from './town-debris.mjs'

await checkRenderer('town-debris',async({page,click,screen,shot})=>{
  console.log('Town debris',await playTown(page,{click,screen,shot,expect:'rapier'}))
  await page.evaluate(()=>sessionStorage.setItem('sandur.debris','fail'))
  await page.reload()
  await screen('home')
  console.log('Town debris after a failed start',await playTown(page,{click,screen,shot,expect:'arcs'}))
  await page.evaluate(()=>sessionStorage.removeItem('sandur.debris'))
})
