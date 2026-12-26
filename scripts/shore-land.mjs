// The land as it stands in the game: which page, which rows, which one is in hand, and what each says.
export const land = () => {
  const root = document.getElementById('shore'), page = root?.querySelector('.sl-page:not([inert])')
  return {open:!!root && !root.hidden && document.body.dataset.shore === 'open', page:page?.dataset.page, title:page?.querySelector('h1').textContent,
    rows:page ? [...page.querySelectorAll('[data-row]')].map(r => r.dataset.row) : [], focus:document.activeElement?.closest('#shore [data-row]')?.dataset.row,
    value:document.activeElement?.closest('#shore [data-row]')?.querySelector('.sl-value')?.innerText, old:document.querySelector('#ui')?.innerText.trim()}
}
