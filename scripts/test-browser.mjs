// Opt into Playwright's separate headless shell on a shared desktop.
// Keep CI compatible with hosts that have only Chrome installed.
export function testBrowser(args=[]) {
  if(process.env.SANDUR_HEADLESS_SHELL!=='1') return {channel:'chrome',args}
  const gpu=process.platform==='darwin'?['--enable-gpu','--use-gl=angle','--use-angle=metal','--ignore-gpu-blocklist']:[]
  return {headless:true,executablePath:process.env.SANDUR_SHELL_PATH,args:[...args,...gpu]}
}
