'use strict'

const { mkdir, writeFile } = require('node:fs/promises')
const path = require('node:path')

// A photograph from the game, onto the disk of whoever plays. The page says
// only what is in the picture and gives it a short name: where it goes and
// what kind of file it is are decided here. Nothing leaves the computer.

const folder = 'Ingjaldssandur'
const largest = 48 * 1024 * 1024
const shape = /^sandur-[a-z0-9-]{1,80}\.jpg$/

function photograph(name, bytes) {
  if (typeof name !== 'string' || !shape.test(name)) return
  if (!(bytes instanceof Uint8Array) || bytes.length < 1024 || bytes.length > largest) return
  // It begins and ends like a JPEG.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length)
}

/** home: the pictures folder of this account. Resolves true when the photograph is there. */
function pictureKeeper(home) {
  let writing = false
  return async (name, bytes) => {
    const picture = photograph(name, bytes)
    // One at a time: a page that has gone wrong cannot fill the disk with a loop.
    if (!picture || writing) return false
    writing = true
    try {
      const into = path.join(home(), folder)
      await mkdir(into, { recursive: true })
      const bare = name.slice(0, -4)
      for (let n = 1; n < 20; n++) {
        try {
          await writeFile(path.join(into, n > 1 ? bare + '-' + n + '.jpg' : name), picture, { flag: 'wx' })
          return true
        } catch (error) { if (error.code !== 'EEXIST') throw error }
      }
      return false
    } catch (error) {
      console.warn('The photograph was not kept.', error.message)
      return false
    } finally { writing = false }
  }
}

module.exports = { pictureKeeper, folder }
