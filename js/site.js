/* Need For Speed: Ingjaldssandur · site behaviour. No dependencies, no tracking. */
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const smooth = matchMedia('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto';
  const REPO = 'ivarhuni/ingjaldssandur_nfs';
  let lang = root.dataset.lang === 'en' ? 'en' : 'is';
  const say = (is, en) => (lang === 'en' ? en : is);

  /* ---------- Language: Icelandic in the markup, English beside it in data-en ---------- */
  const ATTRS = [['alt', 'enAlt', 'isAlt'], ['aria-label', 'enAriaLabel', 'isAriaLabel'], ['content', 'enContent', 'isContent']];
  function applyLang(to) {
    lang = to;
    $$('[data-en]').forEach(el => {
      if (el.dataset.is === undefined) el.dataset.is = el.textContent;
      el.textContent = to === 'en' ? el.dataset.en : el.dataset.is;
    });
    $$('[data-en-html]').forEach(el => {
      if (el.dataset.isHtml === undefined) el.dataset.isHtml = el.innerHTML;
      el.innerHTML = to === 'en' ? el.dataset.enHtml : el.dataset.isHtml;
    });
    for (const [attr, en, is] of ATTRS) {
      $$('[data-' + attr.replace(/^/, 'en-') + ']').forEach(el => {
        if (el.dataset[is] === undefined) el.dataset[is] = el.getAttribute(attr) || '';
        el.setAttribute(attr, to === 'en' ? el.dataset[en] : el.dataset[is]);
      });
    }
    root.lang = to;
    root.dataset.lang = to;
    try { localStorage.setItem('sandur.site.lang', to); } catch (e) { /* storage blocked: choice lasts this visit */ }
    refreshDynamic();
  }
  $$('[data-lang-toggle]').forEach(b => b.addEventListener('click', () => applyLang(lang === 'en' ? 'is' : 'en')));

  /* ---------- Which computer is this? ---------- */
  const ua = navigator.userAgent;
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  const phone = /Android|iPhone|iPod|iPad/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1);
  const os = phone ? null : /Win/i.test(plat) ? 'win' : /Mac/i.test(plat) ? 'mac' : null;
  if (phone) root.classList.add('is-phone');
  if (os === 'win') {
    $$('.menu').forEach(menu => {
      const mac = $('[data-dl=mac]', menu), win = $('[data-dl=win]', menu);
      if (!mac || !win) return;
      mac.classList.remove('primary');
      win.classList.add('primary');
      const a = mac.parentElement, b = win.parentElement, n = a.style.getPropertyValue('--n');
      b.style.setProperty('--n', n); a.style.setProperty('--n', String(Number(n) + 1));
      a.before(b);
    });
  }
  if (os) { const card = $('.os[data-os=' + os + ']'); if (card) card.classList.add('yours'); }

  /* ---------- Latest release: upgrade the buttons to direct downloads when GitHub answers ----------
     Asset names follow scripts/release/publish-public.zsh: need-for-sandur-<version>-darwin-arm64.dmg
     and need-for-sandur-<version>-win32-x64-setup.exe. This is the page's only external request. */
  let release = null;
  const mb = n => Math.round(n / 1e6) + ' MB';
  // The build bakes one release's files into the links (scripts/build-site.mjs --version). A cached
  // answer from an older page must never replace them, so the cache is keyed by that tag and a
  // cached release naming another tag is ignored.
  const baked = (($('[data-dl]') || {}).getAttribute?.('href') || '').match(/\/download\/(v\d+\.\d+\.\d+)\//);
  const bakedTag = baked ? baked[1] : '';
  const CACHE = 'sandur.site.release' + (bakedTag ? '.' + bakedTag : '');
  function paintRelease() {
    if (!release) return;
    const label = $('[data-release-label]');
    if (label && release.tag) { label.dataset.is = 'Útgáfa ' + release.tag + ' á GitHub'; label.dataset.en = 'Release ' + release.tag + ' on GitHub'; label.textContent = say(label.dataset.is, label.dataset.en); }
    for (const k of ['mac', 'win']) {
      const asset = release[k];
      if (!asset) continue;
      if (!bakedTag) $$('[data-dl=' + k + ']').forEach(a => { a.href = asset.url; });
      const info = $('[data-dl-info=' + k + ']');
      if (info) info.textContent = release.tag + ' · ' + (k === 'mac' ? '.dmg' : 'setup .exe') + ' · ' + mb(asset.size);
    }
    if (release.mac && release.win) root.dataset.direct = '';
  }
  function fetchRelease() {
    try { const c = JSON.parse(sessionStorage.getItem(CACHE) || 'null'); if (c && c.tag && (!bakedTag || c.tag === bakedTag)) { release = c; paintRelease(); return; } } catch (e) { /* no cache */ }
    const endpoint = bakedTag ? 'tags/' + bakedTag : 'latest';
    fetch('https://api.github.com/repos/' + REPO + '/releases/' + endpoint, { headers: { Accept: 'application/vnd.github+json' } })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(rel => {
        if (bakedTag && rel.tag_name !== bakedTag) return;
        const find = re => { const a = (rel.assets || []).find(x => re.test(x.name)); return a ? { url: a.browser_download_url, size: a.size } : null; };
        release = {
          tag: rel.tag_name || '',
          mac: find(/^need-for-sandur-[\d.]+-darwin-arm64\.dmg$/),
          win: find(/^need-for-sandur-[\d.]+-win32-x64-setup\.exe$/),
        };
        try { sessionStorage.setItem(CACHE, JSON.stringify(release)); } catch (e) { /* storage blocked */ }
        paintRelease();
      })
      .catch(() => { /* keep the release-page links and the file helper */ });
  }
  if ('requestIdleCallback' in window) requestIdleCallback(fetchRelease, { timeout: 4000 });
  else setTimeout(fetchRelease, 1200);

  /* ---------- Phones: copy the page link to send to a computer ---------- */
  $$('[data-copy-link]').forEach(b => b.addEventListener('click', () => {
    const url = location.href.split('#')[0];
    const done = () => {
      b.textContent = say('Hlekkur afritaður', 'Link copied');
      clearTimeout(b._t);
      b._t = setTimeout(() => { b.textContent = say(b.dataset.is || 'Afrita hlekk', b.dataset.en); }, 2500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => window.prompt('', url));
    else window.prompt('', url);
  }));

  /* ---------- Trailers: nothing loads until play. A slot without a film (data-state="pending") has no href. ---------- */
  function playTrailer(id) {
    const li = $('.trailer[data-slot="' + id + '"]');
    if (!li) return false;
    let video = $('video', li);
    if (!video) {
      const host = $('a[data-video][href]', li);
      if (!host) return false;
      const box = document.createElement('div');
      box.className = 'tile player';
      video = document.createElement('video');
      video.src = host.getAttribute('href');
      video.poster = $('img', host).currentSrc || $('img', host).src;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.setAttribute('aria-label', host.dataset.title || id);
      if (host.dataset.vtt) {
        const track = document.createElement('track');
        Object.assign(track, { kind: 'subtitles', srclang: 'is', label: 'Íslenska', src: host.dataset.vtt, default: true });
        video.append(track);
      }
      box.append(video);
      host.replaceWith(box);
      li.classList.add('playing');
    }
    $$('.trailer video').forEach(v => { if (v !== video) v.pause(); });
    video.play().catch(() => {});
    video.focus({ preventScroll: true });
    li.scrollIntoView({ block: 'center', behavior: smooth });
    return true;
  }
  $$('a[data-video][href]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); playTrailer(a.dataset.video); }));
  $$('[data-play]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (!playTrailer(a.dataset.play)) goSection(0); }));

  /* ---------- Photo mode ---------- */
  const viewer = $('[data-viewer]');
  const thumbs = $$('.thumb');
  let shot = 0;
  if (viewer) {
    for (const el of [$('img', viewer), $('[data-vt]', viewer), $('[data-vm]', viewer)]) {
      delete el.dataset.en; delete el.dataset.enAlt;
      el.removeAttribute('data-en'); el.removeAttribute('data-en-alt');
    }
  }
  function showShot(i) {
    if (!viewer) return;
    shot = (i + thumbs.length) % thumbs.length;
    const t = thumbs[shot], img = $('img', viewer);
    thumbs.forEach(x => x.removeAttribute('aria-current'));
    t.setAttribute('aria-current', 'true');
    if (img.getAttribute('src') !== t.getAttribute('href')) {
      viewer.classList.add('swap');
      img.onload = () => viewer.classList.remove('swap');
      img.src = t.getAttribute('href');
    }
    img.alt = $('img', t).alt;
    $('[data-vt]', viewer).textContent = $('[data-t]', t).textContent;
    $('[data-vm]', viewer).textContent = $('[data-m]', t).textContent;
    $('[data-vc]', viewer).textContent = String(shot + 1).padStart(2, '0');
  }
  thumbs.forEach((t, i) => {
    t.addEventListener('click', e => { e.preventDefault(); showShot(i); });
    t.addEventListener('focus', () => { if (t.matches(':focus-visible')) showShot(i); });
  });
  $$('[data-step]').forEach(b => b.addEventListener('click', () => showShot(shot + Number(b.dataset.step))));
  $$('[data-show]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const i = thumbs.findIndex(t => t.dataset.shot === a.dataset.show);
    if (i >= 0) showShot(i);
    viewer.scrollIntoView({ block: 'center', behavior: smooth });
    $('.next', viewer).focus({ preventScroll: true });
  }));

  /* ---------- Button guide ---------- */
  const tabs = $$('.pad-tab');
  $$('[data-status]').forEach(p => { if (p.dataset.is === undefined) p.dataset.is = p.textContent; });
  function selectPad(id) {
    tabs.forEach(t => {
      const on = t.dataset.pad === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $('#pad-' + t.dataset.pad).hidden = !on;
    });
  }
  tabs.forEach(t => {
    t.addEventListener('click', () => selectPad(t.dataset.pad));
    t.addEventListener('focus', () => { if (t.matches(':focus-visible')) selectPad(t.dataset.pad); });
  });
  $$('.binds li[data-a]').forEach(li => {
    const panel = li.closest('.pad-panel');
    li.addEventListener('mouseenter', () => { panel.dataset.focus = li.dataset.a; });
    li.addEventListener('mouseleave', () => { panel.dataset.focus = 'gjof'; });
  });
  // keyboard drawing lights the keys you press
  const keyPanel = $('#pad-keys');
  const keyLight = (code, on) => { if (keyPanel && !keyPanel.hidden) $$('[data-k="' + code + '"]', keyPanel).forEach(g => g.classList.toggle('pressed', on)); };
  addEventListener('keydown', e => keyLight(e.code, true));
  addEventListener('keyup', e => keyLight(e.code, false));
  addEventListener('blur', () => $$('g.pressed').forEach(g => g.classList.remove('pressed')));

  /* ---------- Sections and the main menu ---------- */
  const sections = ['stiklur', 'nytt', 'leikleidir', 'myndir', 'fjarstyringar', 'saekja'].map(id => document.getElementById(id));
  const tabLinks = $$('.tabs a');
  let current = -1;
  function markSection(i) {
    current = i;
    tabLinks.forEach((a, n) => (n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    const cur = $('[data-current]');
    if (cur) cur.textContent = i >= 0 ? tabLinks[i].textContent : '';
  }
  // The current section is the last one whose top has passed 45% of the viewport;
  // measured on scroll so a jump (link, Home key, restore) never leaves it stale.
  const hero = $('#valmynd');
  function trackSection() {
    const line = innerHeight * 0.45;
    let i = -1;
    sections.forEach((s, n) => { if (s.getBoundingClientRect().top <= line) i = n; });
    if (hero.getBoundingClientRect().bottom > innerHeight * 0.4) i = -1;
    if (i !== current) markSection(i);
  }
  let trackFrame = 0;
  addEventListener('scroll', () => { if (!trackFrame) trackFrame = requestAnimationFrame(() => { trackFrame = 0; trackSection(); }); }, { passive: true });
  addEventListener('resize', trackSection);
  trackSection();
  function goSection(i) {
    const s = sections[Math.max(0, Math.min(sections.length - 1, i))];
    s.scrollIntoView({ behavior: smooth });
    $('h2', s).focus({ preventScroll: true });
    history.replaceState(null, '', '#' + s.id);
  }
  function toMenu() {
    $$('.trailer video').forEach(v => v.pause());
    const id = current >= 0 ? sections[current].id : '';
    const target = (id && $('#menu a[href="#' + id + '"]')) || $('#menu a');
    scrollTo({ top: 0, behavior: smooth });
    target.focus({ preventScroll: true });
    history.replaceState(null, '', location.pathname + location.search);
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href').slice(1);
    if (a.dataset.video || a.dataset.play || a.dataset.show) return;
    if (id === 'valmynd') { e.preventDefault(); toMenu(); return; }
    const i = sections.findIndex(s => s.id === id);
    if (i >= 0) { e.preventDefault(); goSection(i); }
  }));

  /* ---------- Spatial focus: arrows and D-pad move between things you can select ---------- */
  const SEL = 'a[href], button:not([disabled]), video[controls]';
  const bar = $('.screenbar');
  const shown = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]'); };
  function move(dir) {
    const a = document.activeElement;
    const inBar = a && bar.contains(a);
    let list = $$(SEL).filter(el => !el.classList.contains('skip') && !el.closest('.site-foot') && shown(el));
    list = inBar && (dir === 'left' || dir === 'right') ? list.filter(el => bar.contains(el)) : list.filter(el => !bar.contains(el));
    if (!a || a === document.body || !a.matches(SEL) || (inBar && (dir === 'up' || dir === 'down'))) {
      const br = bar.getBoundingClientRect(), top = br.top <= 1 ? br.bottom : 0;
      const first = (scrollY < innerHeight * 0.4 && $('#menu a')) || list.find(el => { const r = el.getBoundingClientRect(); return r.top >= top && r.bottom <= innerHeight; }) || list[0];
      if (first && first !== a) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: 'nearest', behavior: smooth }); return true; }
      return false;
    }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, score = Infinity;
    for (const el of list) {
      if (el === a) continue;
      const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const gapX = Math.max(0, b.left - r.right, r.left - b.right), gapY = Math.max(0, b.top - r.bottom, r.top - b.bottom);
      let main, cross;
      if (dir === 'down') { if (by <= cy + 4 || b.top < r.top + 4) continue; main = gapY; cross = gapX; }
      else if (dir === 'up') { if (by >= cy - 4 || b.bottom > r.bottom - 4) continue; main = gapY; cross = gapX; }
      else if (dir === 'right') { if (bx <= cx + 4 || b.left < r.left + 4) continue; main = gapX; cross = gapY; }
      else { if (bx >= cx - 4 || b.right > r.right - 4) continue; main = gapX; cross = gapY; }
      const s = main + cross * 3 + Math.abs(dir === 'up' || dir === 'down' ? bx - cx : by - cy) * 0.05;
      if (s < score) { score = s; best = el; }
    }
    if (!best) return false;
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: smooth });
    return true;
  }
  const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const a = document.activeElement;
    if (ARROWS[e.key]) {
      if (a && a.tagName === 'VIDEO') return;
      const onItem = a && a !== document.body && (a.matches(SEL) || a.matches('.screen h2'));
      const atMenu = scrollY < innerHeight * 0.4;
      if (onItem || (atMenu && (!a || a === document.body))) { useDevice('keyboard'); if (move(ARROWS[e.key])) e.preventDefault(); }
      return;
    }
    if (e.key === 'Escape' && !document.fullscreenElement) { useDevice('keyboard'); toMenu(); }
    if (e.key === 'Enter') useDevice('keyboard');
  });

  /* ---------- Button legend: docked to the bottom edge while a keyboard or pad drives the page ---------- */
  const legend = $('[data-hints]');
  function pinLegend() {
    root.classList.add('legend-pinned');
    requestAnimationFrame(() => root.style.setProperty('--legend-h', (legend ? legend.offsetHeight : 0) + 'px'));
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.pointerType === 'touch' || e.pointerType === 'pen') { root.classList.remove('nav-keys', 'legend-pinned'); } }, { passive: true });
  addEventListener('resize', () => { if (root.classList.contains('legend-pinned')) pinLegend(); });

  /* ---------- Controllers ---------- */
  const NAMES = { ps5: 'DualSense', ps4: 'DualShock 4', pro: 'Switch Pro', joycon: 'Joy-Con', xbox: 'Xbox' };
  const kindOf = id => {
    const s = id.toLowerCase();
    if (/dualsense|054c.{0,24}0ce6|0ce6.{0,24}054c/.test(s)) return 'ps5';
    if (/054c|dualshock|wireless controller/.test(s)) return 'ps4';
    if (/joy-?con|057e.{0,24}200[67e]/.test(s)) return 'joycon';
    if (/pro controller|057e|nintendo/.test(s)) return 'pro';
    return 'xbox';
  };
  // Select and Back follow the game: right face button on PS4 and Switch, bottom on PS5 and Xbox
  const OK = { ps4: 1, pro: 1, joycon: 1, ps5: 0, xbox: 0 }, BACK = { ps4: 0, pro: 0, joycon: 0, ps5: 1, xbox: 1 };
  const ring = inner => '<svg class="glyph" viewBox="0 0 22 22" aria-hidden="true"><circle class="ring" cx="11" cy="11" r="10"/>' + inner + '</svg>';
  const G = {
    cross: ring('<path d="M7.6 7.6l6.8 6.8M14.4 7.6l-6.8 6.8"/>'),
    circle: ring('<circle class="s" cx="11" cy="11" r="4.6"/>'),
    letter: t => ring('<text x="11" y="11.6">' + t + '</text>'),
    dpad: '<svg class="glyph" viewBox="0 0 22 22" aria-hidden="true"><path d="M8 1.5h6v6.5h6.5v6H14v6.5H8V14H1.5V8H8z" style="fill:#14223180;stroke:#c7d7e0b0;stroke-width:1.4"/><path d="M11 4.5l-1.6 2h3.2z" style="fill:#f2fcff;stroke:none"/></svg>',
    key: t => '<span class="k">' + t + '</span>',
  };
  const GLYPHS = {
    keyboard: { nav: G.key('↑↓←→'), ok: G.key('Enter'), back: G.key('Esc') },
    ps5: { nav: G.dpad, ok: G.cross, back: G.circle, tabs: G.key('L1') + G.key('R1'), bump: ['L1', 'R1'] },
    ps4: { nav: G.dpad, ok: G.circle, back: G.cross, tabs: G.key('L1') + G.key('R1'), bump: ['L1', 'R1'] },
    pro: { nav: G.dpad, ok: G.letter('A'), back: G.letter('B'), tabs: G.key('L') + G.key('R'), bump: ['L', 'R'] },
    joycon: { nav: G.dpad, ok: G.letter('A'), back: G.letter('B'), tabs: G.key('L') + G.key('R'), bump: ['L', 'R'] },
    xbox: { nav: G.dpad, ok: G.letter('A'), back: G.letter('B'), tabs: G.key('LB') + G.key('RB'), bump: ['LB', 'RB'] },
  };
  let device = 'keyboard', padKind = null, activePad = null, looping = false;
  function useDevice(d) {
    root.classList.add('nav-keys');
    pinLegend();
    if (d === device) return;
    device = d;
    const set = GLYPHS[d];
    for (const slot of ['nav', 'ok', 'back', 'tabs']) { const el = $('[data-glyph="' + slot + '"]'); if (el && set[slot]) el.innerHTML = set[slot]; }
    const padOnly = $('[data-pad-only]');
    if (padOnly) padOnly.hidden = d === 'keyboard';
    if (set.bump) { $('[data-glyph="prev"]').textContent = set.bump[0]; $('[data-glyph="next"]').textContent = set.bump[1]; }
  }
  function refreshDynamic() {
    $$('[data-copy-link]').forEach(b => { clearTimeout(b._t); b.textContent = say(b.dataset.is || b.textContent, b.dataset.en); });
    if (current >= 0) markSection(current);
    showShot(shot);
    paintRelease();
    if (padKind) announcePad(padKind);
  }
  function announcePad(k) {
    const name = NAMES[k];
    const chip = $('[data-pad-chip]');
    if (chip) chip.textContent = say(name + ' tengd', name + ' connected');
    tabs.forEach(t => t.classList.toggle('connected', t.dataset.pad === k));
    $$('[data-status]').forEach(p => p.classList.remove('live'));
    const panel = $('#pad-' + k);
    const st = panel && $('[data-status]', panel);
    if (st) { st.textContent = say(name + ' tengd. Prófaðu takkana!', name + ' connected. Try the buttons!'); st.classList.add('live'); }
  }
  function adopt(gp) {
    activePad = gp.index;
    const k = kindOf(gp.id);
    root.classList.add('has-pad');
    useDevice(k);
    if (k !== padKind) { padKind = k; if ($('#pad-' + k)) selectPad(k); announcePad(k); }
  }
  const held = {}, prevBtn = {};
  function repeat(key, on, t, fire) {
    const h = held[key];
    if (!on) { delete held[key]; return; }
    if (!h) { held[key] = t + 380; fire(); }
    else if (t >= h) { held[key] = t + 110; fire(); }
  }
  function activate() {
    const a = document.activeElement;
    if (!a || a === document.body) { move('down'); return; }
    if (a.tagName === 'VIDEO') { a.paused ? a.play() : a.pause(); return; }
    a.click();
  }
  function light(k, gp) {
    const panel = $('#pad-' + k);
    if (!panel || panel.hidden) return;
    $$('g[data-b]', panel).forEach(g => {
      const btn = gp.buttons[Number(g.dataset.b)];
      g.classList.toggle('pressed', !!btn && (btn.pressed || btn.value > 0.35));
    });
    const ax = gp.axes;
    const l = $('[data-stick="l"]', panel), r = $('[data-stick="r"]', panel);
    if (l) l.setAttribute('transform', 'translate(' + (ax[0] || 0) * 7 + ' ' + (ax[1] || 0) * 7 + ')');
    if (r) r.setAttribute('transform', 'translate(' + (ax[2] || 0) * 7 + ' ' + (ax[3] || 0) * 7 + ')');
  }
  function loop(t) {
    const gps = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    if (!gps.length) { looping = false; return; }
    for (const gp of gps) {
      const used = gp.buttons.some(b => b.pressed) || gp.axes.some(v => Math.abs(v) > 0.6);
      if (used && (gp.index !== activePad || device === 'keyboard')) adopt(gp);
      if (gp.index !== activePad) continue;
      const k = kindOf(gp.id), p = i => !!(gp.buttons[i] && gp.buttons[i].pressed), ax = gp.axes;
      const edge = i => { const now = p(i), was = prevBtn[gp.index + ':' + i]; prevBtn[gp.index + ':' + i] = now; return now && !was; };
      repeat('up', p(12) || ax[1] < -0.55, t, () => move('up'));
      repeat('down', p(13) || ax[1] > 0.55, t, () => move('down'));
      repeat('left', p(14) || ax[0] < -0.55, t, () => move('left'));
      repeat('right', p(15) || ax[0] > 0.55, t, () => move('right'));
      if (edge(OK[k])) activate();
      if (edge(BACK[k])) toMenu();
      if (edge(9)) toMenu();
      if (edge(4)) goSection(current <= 0 ? 0 : current - 1);
      if (edge(5)) goSection(current + 1);
      if (Math.abs(ax[3] || 0) > 0.2) scrollBy(0, ax[3] * 22);
      light(k, gp);
    }
    requestAnimationFrame(loop);
  }
  function startLoop() { if (!looping) { looping = true; requestAnimationFrame(loop); } }
  addEventListener('gamepadconnected', startLoop);
  addEventListener('gamepaddisconnected', () => {
    const gps = [...navigator.getGamepads()].filter(Boolean);
    if (gps.length) return;
    activePad = null; padKind = null;
    root.classList.remove('has-pad');
    useDevice('keyboard');
    tabs.forEach(t => t.classList.remove('connected'));
    $$('[data-status]').forEach(p => { p.classList.remove('live'); p.textContent = lang === 'en' ? p.dataset.en : p.dataset.is; });
  });
  if (navigator.getGamepads && [...navigator.getGamepads()].some(Boolean)) startLoop();

  /* ---------- Start ---------- */
  if (lang === 'en') applyLang('en');
  if (location.hash === '#valmynd') history.replaceState(null, '', location.pathname);
})();
