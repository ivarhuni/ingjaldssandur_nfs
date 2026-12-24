'use strict'

const { contextBridge, ipcRenderer } = require('electron')

// An immutable copy crosses the context bridge. Never block rendering on IPC
// and never expose Electron, the IPC event or native handles to the page.
let devices = []
ipcRenderer.on('sandur:joysticks', (_event, snapshot) => { devices = snapshot })
// The main process reloads the game after a lost renderer. Keep that news
// until the menu listens, so a fast reload cannot drop the notice.
let recovered = false
let onRecovered
ipcRenderer.on('sandur:recovered', () => {
  if (onRecovered) onRecovered()
  else recovered = true
})
contextBridge.exposeInMainWorld('sandur', {
  getJoysticks: () => devices,
  onRecovered: listener => {
    if (typeof listener !== 'function') return
    onRecovered = listener
    if (!recovered) return
    recovered = false
    listener()
  },
  // Fire and forget. The main process checks the request and the focus.
  rumble: (index, effect) => ipcRenderer.send('sandur:rumble', index, effect),
  // A photograph for the pictures folder. The main process decides where and checks what it is.
  picture: (name, bytes) => ipcRenderer.invoke('sandur:picture', name, bytes),
})
contextBridge.exposeInMainWorld('sandurLan', {
  addresses: () => ipcRenderer.invoke('sandur:lan-addresses'),
  invite: action => {
    if ((action !== 'copy' && action !== 'paste') || window.top !== window ||
        !document.hasFocus() || !navigator.userActivation.isActive ||
        document.body?.dataset.screen !== 'lan' || !document.activeElement?.matches(
          '.lan-menu button[data-lan="' + action + '"]:enabled')) return Promise.resolve(false)
    return ipcRenderer.invoke('sandur:lan-invite', action)
  },
  command: message => ipcRenderer.send('sandur:lan-command', message),
  listen: listener => {
    const onMessage = (_event, data) => listener(data)
    ipcRenderer.on('sandur:lan-event', onMessage)
    return () => { ipcRenderer.off('sandur:lan-event', onMessage) }
  },
})
