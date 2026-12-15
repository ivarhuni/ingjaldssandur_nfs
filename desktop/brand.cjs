'use strict'

const { mkdirSync, readFileSync, statSync } = require('node:fs')
const { join } = require('node:path')

const title = 'Need For Speed: Ingjaldssandur'

function profilePath(app, platform, env) {
  if (app.commandLine.hasSwitch('user-data-dir')) return app.getPath('userData')
  const root = app.getPath('appData')
  const installed = join(root, 'Need For Sandur')
  if (app.isPackaged) return installed

  // On Mac, npm start is also a player's launcher. Share an existing install
  // only from the default dev path. Never copy or merge either Chromium store.
  const dev = app.getPath('userData')
  if (platform === 'darwin' && env.npm_lifecycle_event === 'start' &&
      env.SANDUR_BACKGROUND_TEST === undefined && env.NODE_ENV !== 'test' &&
      dev === join(root, 'need-for-sandur') &&
      statSync(installed, { throwIfNoEntry:false })?.isDirectory()) return installed
  return dev
}

// Keep saves and the IndexedDB soundtrack on the same profile. Pin both paths
// before changing the display name, which includes a Windows-invalid colon.
function configureIdentity(app, platform = process.platform, env = process.env) {
  const profile = profilePath(app, platform, env)
  mkdirSync(profile, { recursive:true })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
  app.setName(title)
}

// The About panel shows the version with the commit from dist/build.json,
// written by scripts/build-info.mjs, for example "0.1.0 (448003b)".
function aboutOptions(app) {
  const options = { applicationName:title, applicationVersion:app.getVersion() }
  try {
    const build = JSON.parse(readFileSync(join(app.getAppPath(), 'dist', 'build.json'), 'utf8'))
    options.version = build.label.slice(build.label.indexOf('+') + 1)
  } catch { /* Builds without build.json show the version alone. */ }
  return options
}

module.exports = { title, configureIdentity, aboutOptions }
