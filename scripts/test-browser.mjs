import {existsSync, readdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {chromium} from 'playwright-core'

// Browser checks run in Playwright's chrome-headless-shell by default, so no
// check opens the installed Google Chrome of whoever shares this machine.
// SANDUR_BROWSER=chrome opts back into installed Chrome. SANDUR_HEADLESS_SHELL=1
// names the default and changes nothing. SANDUR_SHELL_PATH picks the shell.
export function testBrowser(args=[]) {
  if(process.env.SANDUR_BROWSER==='chrome') return {channel:'chrome',headless:true,args}
  // The shell disables the GPU unless asked. A caller that disables it keeps it off.
  const gpu=process.platform==='darwin' && !args.includes('--disable-gpu')
    ?['--enable-gpu','--use-gl=angle','--use-angle=metal','--ignore-gpu-blocklist']:[]
  return {headless:true,executablePath:headlessShell(),args:[...args,...gpu]}
}

// Playwright installs the shell beside its Chromium, in <cache>/chromium_headless_shell-<revision>.
// Prefer the revision this Playwright expects, else the newest installed one.
export function headlessShell() {
  if(process.env.SANDUR_SHELL_PATH) return process.env.SANDUR_SHELL_PATH
  let full=chromium.executablePath(), revision
  while(!(revision=/^chromium-(\d+)$/.exec(full.split(/[\\/]/).at(-1))?.[1])) {
    if(dirname(full)===full) throw new Error('Cannot find the Playwright browser cache from '+chromium.executablePath())
    full=dirname(full)
  }
  const cache=dirname(full)
  const installed=existsSync(cache)?readdirSync(cache).flatMap(name=>{
    const found=/^chromium_headless_shell-(\d+)$/.exec(name)
    return found?[{name,revision:+found[1]}]:[]
  }):[]
  installed.sort((a,b)=>(b.revision===+revision)-(a.revision===+revision) || b.revision-a.revision)
  const binary=process.platform==='win32'?'chrome-headless-shell.exe':'chrome-headless-shell'
  for(const {name} of installed) {
    for(const platform of readdirSync(join(cache,name))) {
      const path=join(cache,name,platform,binary)
      if(platform.startsWith('chrome-headless-shell-') && existsSync(path)) return path
    }
  }
  throw new Error('No Playwright chrome-headless-shell in '+cache+'. Run npx playwright-core install chromium-headless-shell, '
    +'set SANDUR_SHELL_PATH to a shell executable, or set SANDUR_BROWSER=chrome to use installed Chrome.')
}
