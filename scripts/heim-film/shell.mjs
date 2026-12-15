import {isAbsolute} from 'node:path'

// Heim always runs headless. The project flag can be "1" in a test shell.
// Early film scripts instead passed the full executable path in that flag.
export function shellExecutable(env=process.env) {
  if(env.SANDUR_SHELL_PATH)return env.SANDUR_SHELL_PATH
  const legacy=env.SANDUR_HEADLESS_SHELL
  return legacy && isAbsolute(legacy) ? legacy : undefined
}
