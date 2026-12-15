'use strict'

// The privileged sandur: scheme that serves the built game.
function sandurScheme(platform, env, argv) {
  // Allow Chromium to stream locally stored media.
  const privileges = { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
  // V8 code cache for the game's scripts, in the profile's Code Cache folder.
  // It needs standard: true. Off by default until a packaged build shows that
  // the cache is written and used: SANDUR_CODE_CACHE=1 or --sandur-code-cache.
  if (platform === 'win32' && (env.SANDUR_CODE_CACHE === '1' || argv.includes('--sandur-code-cache'))) {
    privileges.codeCache = true
  }
  return { scheme: 'sandur', privileges }
}

module.exports = { sandurScheme }
