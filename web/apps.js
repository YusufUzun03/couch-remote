// ============================================================ uygulamalar (başlatıcı)
// Telefon sadece PC'nin listesindeki bir kimliği seçer; adresleri ve dosya yollarını PC kurar.
import { t as tl, lang } from '/i18n.js';
import { $, haptic, toast, pressFeedback, settings, views } from '/util.js';
import { sendJson, onMsg } from '/net.js';
import { showView, onViewChange } from '/nav.js';
import { BRAND } from '/brand-icons.js';

const upper = (s) => s.toLocaleUpperCase(lang === 'tr' ? 'tr' : undefined);
let appsData = null;
let appsLoadedAt = 0;
let searchTarget = 'youtube';
let showAllApps = false;
const searchInput = $('searchInput');

function requestApps(force) {
  if (!force && appsData && performance.now() - appsLoadedAt < 60_000) return;
  appsBusy = true;
  syncBusy();
  clearTimeout(appsBusyTimer);
  appsBusyTimer = setTimeout(() => { appsBusy = false; syncBusy(); }, 8000); // yanıt gelmezse çubuk takılı kalmasın
  sendJson({ type: 'apps' });
}
let appsBusy = false;
let appsBusyTimer = 0;
function syncBusy() {
  $('topProgress').hidden = !(appsBusy || document.body.classList.contains('tv-busy'));
}

function trLower(s) {
  return s.toLocaleLowerCase('tr');
}

// ---- oyun kapakları: PC'den küçük JPEG olarak gelir, telefonda saklanır (yoksa renkli harf kartı)
const artCache = new Map();
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('art') || '{}'))) artCache.set(k, v);
} catch {
  // depolama kapalı
}
const artAsked = new Set();
const artQueue = [];
let artTimer = 0;
function saveArt() {
  try {
    localStorage.setItem('art', JSON.stringify(Object.fromEntries(artCache)));
  } catch {
    // dolu / kapalı
  }
}
function requestArt(id) {
  if (!id.startsWith('steam:') || artCache.has(id) || artAsked.has(id)) return;
  artAsked.add(id);
  artQueue.push(id);
  if (!artTimer) {
    artTimer = setInterval(() => {
      const next = artQueue.shift();
      if (!next) {
        clearInterval(artTimer);
        artTimer = 0;
        return;
      }
      sendJson({ type: 'game-art', id: next });
    }, 140); // sunucu hız sınırına takılmadan sırayla
  }
}
export function onGameArt(m) {
  artCache.set(m.id, m.art || 0); // 0 = kapak yok (bir daha sorma)
  saveArt();
  for (const card of document.querySelectorAll(`[data-art-id="${CSS.escape(m.id)}"] .cover-art`)) fillCover(card, m.id);
}
// ---- PC simgeleri (Explorer'daki gibi): uygulama, pencere ve Steam dışı oyunlar için küçük PNG, telefonda saklanır
const iconCache = new Map();
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('icons') || '{}'))) iconCache.set(k, v);
} catch {
  // depolama kapalı
}
const iconAsked = new Set();
const iconQueue = [];
let iconTimer = 0;
let iconSaveTimer = 0;
function requestIcon(id) {
  if (!id || iconCache.has(id) || iconAsked.has(id)) return;
  iconAsked.add(id);
  iconQueue.push(id);
  if (!iconTimer) {
    iconTimer = setInterval(() => {
      const next = iconQueue.shift();
      if (!next) {
        clearInterval(iconTimer);
        iconTimer = 0;
        return;
      }
      sendJson({ type: 'icon', id: next });
    }, 60);
  }
}
export function onIcon(m) {
  if (typeof m.id !== 'string') return;
  iconCache.set(m.id, typeof m.icon === 'string' && m.icon.startsWith('data:image/png') ? m.icon : 0); // 0 = simge yok (bir daha sorma)
  clearTimeout(iconSaveTimer);
  iconSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem('icons', JSON.stringify(Object.fromEntries(iconCache)));
    } catch {
      // dolu / kapalı
    }
  }, 1000);
  for (const el of document.querySelectorAll(`[data-icon-id="${CSS.escape(m.id)}"]`)) {
    if (el.classList.contains('cover-art')) fillCover(el, m.id);
    else fillIcon(el);
  }
}
function fillIcon(el) {
  const src = iconCache.get(el.dataset.iconId);
  el.querySelector('img')?.remove();
  el.classList.toggle('has-icon', !!src);
  if (src) el.append(Object.assign(document.createElement('img'), { alt: '', src }));
}
/** Kare simge: PC simgesi gelene kadar (veya hiç gelmezse) baş harf */
function appIcon(id, name, cls) {
  const el = document.createElement('span');
  el.className = 'app-icon ' + cls;
  if (id) el.dataset.iconId = id;
  el.append(Object.assign(document.createElement('b'), { textContent: upper(String(name).trim().charAt(0)) }));
  fillIcon(el);
  requestIcon(id);
  return el;
}

const nameHue = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
function fillCover(el, id) {
  const art = artCache.get(id);
  const icon = !art && iconCache.get(id);
  el.querySelector('img')?.remove();
  el.classList.toggle('has-art', !!art);
  el.classList.toggle('has-icon', !!icon);
  if (art || icon) el.append(Object.assign(document.createElement('img'), { alt: '', src: art || icon }));
}
// Servis simgesi: marka işareti varsa o (beyaz, düz renkli kare üstünde), yoksa kısa monogram
function brandMark(icon, a) {
  const d = BRAND[a.id];
  if (d) {
    icon.classList.add('has-logo');
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  } else {
    icon.textContent = a.mark;
  }
}

function coverArt(g) {
  const el = document.createElement('div');
  el.className = 'cover-art ' + g.store;
  el.style.setProperty('--h', String(nameHue(g.name)));
  const ini = document.createElement('b');
  ini.textContent = upper(g.name.trim().charAt(0));
  el.append(ini);
  if (g.icon && g.store !== 'steam') { // kapak resmi olmayan oyun: PC'deki simgesi
    el.dataset.iconId = g.id;
    requestIcon(g.id);
  }
  fillCover(el, g.id);
  return el;
}

// ---- son kullanılanlar (telefonda tutulur; sadece kimlik, açarken yine PC'deki listeden seçilir)
function recordRecent(id) {
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem('recent') || '[]');
  } catch {
    // bozuk kayıt
  }
  list = [id, ...list.filter((x) => x !== id)].slice(0, 8);
  try {
    localStorage.setItem('recent', JSON.stringify(list));
  } catch {
    // depolama kapalı
  }
}
function renderRecent() {
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem('recent') || '[]');
  } catch {
    // bozuk kayıt
  }
  const items = [];
  for (const id of list) {
    const cat = appsData.catalog.find((a) => a.id === id);
    if (cat) items.push({ id, name: cat.name, kind: 'cat', color: cat.color, mark: cat.mark });
    const game = (appsData.games ?? []).find((a) => a.id === id);
    if (game) items.push({ id, name: game.name, kind: 'game', game });
    const app = appsData.installed.find((a) => a.id === id);
    if (app && !hidden.includes(id)) items.push({ id, name: app.name, kind: 'app' });
  }
  $('recentBox').hidden = !items.length || !!searchInput.value.trim();
  $('recentRow').replaceChildren(
    ...items.map((it) => {
      const b = document.createElement('button');
      b.className = 'recent-chip';
      let icon;
      if (it.kind === 'cat') {
        icon = document.createElement('div');
        icon.className = 'tile-icon mini';
        icon.style.setProperty('--c', it.color);
        brandMark(icon, it);
      } else if (it.kind === 'game') {
        icon = coverArt(it.game);
        icon.classList.add('mini');
      } else {
        icon = appIcon(it.id, it.name, 'recent');
      }
      b.append(icon, Object.assign(document.createElement('span'), { textContent: it.name }));
      pressFeedback(b);
      b.onclick = () => launchApp(it.id, b);
      return b;
    }),
  );
}

// ---- hızlı başlata sabitlenen ve gizlenen uygulamalar (telefonda tutulur; kimlik listesi)
const loadIds = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const saveIds = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // depolama kapalı
  }
};
let pins = loadIds('appPins');
let hidden = loadIds('appHidden');
let editApps = false;
function togglePin(id) {
  pins = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id];
  saveIds('appPins', pins);
}
function toggleHide(id) {
  hidden = hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id];
  pins = pins.filter((x) => !hidden.includes(x)); // a hidden app leaves Quick launch too
  saveIds('appHidden', hidden);
  saveIds('appPins', pins);
}
/** Edit mode: drag a pinned Quick launch tile onto another pinned tile to reorder (drop = nearest pinned tile) */
function sortable(b, id) {
  b.classList.add('sortable');
  b.dataset.pin = id;
  b.addEventListener('pointerdown', (e) => {
    const sx = e.clientX;
    const sy = e.clientY;
    let moving = false;
    b.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moving && Math.hypot(dx, dy) < 8) return;
      if (!moving) haptic();
      moving = true;
      b.classList.add('dragging');
      b.style.transform = `translate(${dx}px,${dy}px) scale(1.08)`;
    };
    const end = (ev) => {
      b.removeEventListener('pointermove', move);
      b.removeEventListener('pointerup', end);
      b.removeEventListener('pointercancel', end);
      if (!moving || ev.type === 'pointercancel') return renderApps();
      let best = id;
      let bestD = Infinity;
      for (const t of document.querySelectorAll('#tiles [data-pin]')) {
        const r = t.getBoundingClientRect();
        const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
        if (d < bestD) { bestD = d; best = t.dataset.pin; }
      }
      if (best !== id) {
        const rest = pins.filter((x) => x !== id);
        rest.splice(pins.indexOf(best), 0, id);
        pins = rest;
        saveIds('appPins', pins);
        haptic();
      }
      renderApps();
    };
    b.addEventListener('pointermove', move);
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
  });
}
$('appsEdit').onclick = () => {
  haptic();
  editApps = !editApps;
  showAllApps = false;
  renderApps();
};

function renderApps() {
  if (!appsData) return;
  $('appsEdit').textContent = editApps ? tl('Bitti') : tl('Düzenle');
  // Arama hedefleri (servis içi arama destekleyenler)
  const searchable = appsData.catalog.filter((a) => a.search);
  if (!searchable.some((a) => a.id === searchTarget) && searchable.length) searchTarget = searchable[0].id;
  $('searchChips').replaceChildren(
    ...searchable.map((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn' + (a.id === searchTarget ? ' on' : '');
      b.textContent = a.name;
      b.onclick = () => {
        haptic();
        searchTarget = a.id;
        renderApps();
      };
      return b;
    }),
  );
  $('searchChips').hidden = !searchInput.value.trim();
  const target = searchable.find((a) => a.id === searchTarget);
  if (appsMode !== 'windows') searchInput.placeholder = target ? tl('{name} içinde ara · uygulama bul', { name: target.name }) : tl('Uygulama bul');

  // Hızlı başlat
  $('tiles').replaceChildren(
    ...appsData.catalog.map((a) => {
      const b = document.createElement('button');
      b.className = 'tile';
      b.dataset.id = a.id;
      const icon = document.createElement('div');
      icon.className = 'tile-icon';
      icon.style.setProperty('--c', a.color);
      brandMark(icon, a);
      const name = document.createElement('span');
      name.textContent = a.name;
      b.append(icon, name);
      pressFeedback(b);
      b.onclick = () => launchApp(a.id, b);
      return b;
    }),
    ...pins.flatMap((id) => appsData.installed.find((a) => a.id === id) ?? []).map((a) => {
      const b = document.createElement('button');
      b.className = 'tile';
      b.append(appIcon(a.id, a.name, 'tile'), Object.assign(document.createElement('span'), { textContent: a.name }));
      if (editApps) sortable(b, a.id);
      else {
        pressFeedback(b);
        b.onclick = () => launchApp(a.id, b);
      }
      return b;
    }),
  );

  // Oyunlar (Steam, Epic): yatay kapak kartları; arama kutusuna göre süzülür
  const gfilter = trLower(searchInput.value.trim());
  const games = (appsData.games ?? []).filter((g) => !gfilter || trLower(g.name).includes(gfilter));
  $('gamesBox').hidden = games.length === 0;
  $('gamesNote').textContent = `· ${(appsData.games ?? []).length}`;
  $('gameList').replaceChildren(
    ...games.map((g) => {
      const b = document.createElement('button');
      b.className = 'cover';
      b.dataset.artId = g.id;
      b.append(coverArt(g), Object.assign(document.createElement('span'), { className: 'cover-name', textContent: g.name }));
      pressFeedback(b);
      b.onclick = () => launchApp(g.id, b);
      requestArt(g.id);
      return b;
    }),
  );
  renderRecent();

  // Bu bilgisayardaki uygulamalar (arama kutusuna göre süzülür)
  $('browserNote').textContent = appsData.chrome === false ? tl('· web siteleri varsayılan tarayıcıda açılır') : tl("· web siteleri Chrome'da açılır");
  const filter = trLower(searchInput.value.trim());
  const items = appsData.installed.filter((a) => (editApps || !hidden.includes(a.id)) && (!filter || trLower(a.name).includes(filter)));
  const list = $('appList');
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'muted-row';
    p.textContent = filter ? tl('Eşleşen uygulama yok. "Ara"ya basarsan seçili serviste aranır.') : tl('Başlat menüsünde uygulama bulunamadı.');
    list.replaceChildren(p);
    return;
  }
  const COLLAPSED = 8; // two rows of four
  const canFold = !filter && !editApps && items.length > COLLAPSED + 2;
  const collapsed = canFold && !showAllApps;
  const tile = (a) => {
    const b = document.createElement('button');
    b.className = 'app-tile';
    b.append(appIcon(a.id, a.name, 'tile'), Object.assign(document.createElement('span'), { className: 'app-name', textContent: a.name }));
    pressFeedback(b);
    b.onclick = () => launchApp(a.id, b);
    return b;
  };
  // Edit mode: tap = pin / unpin (a hidden app: show again), corner button = hide / show
  const editTile = (a) => {
    const isHidden = hidden.includes(a.id);
    const w = Object.assign(document.createElement('div'), { className: 'app-tile edit' + (pins.includes(a.id) ? ' pinned' : '') + (isHidden ? ' off' : '') });
    const main = Object.assign(document.createElement('button'), { className: 'app-edit-main' });
    const pinned = pins.includes(a.id);
    main.setAttribute('aria-label', `${a.name}: ${pinned ? tl('Hızlı başlattan çıkar') : tl('Hızlı başlata ekle')}`);
    main.append(appIcon(a.id, a.name, 'tile'), Object.assign(document.createElement('span'), { className: 'app-name', textContent: a.name }));
    pressFeedback(main);
    main.onclick = () => {
      haptic();
      if (isHidden) toggleHide(a.id);
      else togglePin(a.id);
      renderApps();
    };
    const x = Object.assign(document.createElement('button'), { className: 'app-edit-x' });
    x.setAttribute('aria-label', `${a.name}: ${isHidden ? tl('Göster') : tl('Gizle')}`);
    x.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${isHidden ? 'add' : 'close'}"/></svg>`;
    x.onclick = () => {
      haptic();
      toggleHide(a.id);
      renderApps();
    };
    const mark = Object.assign(document.createElement('span'), { className: 'pin-mark' });
    mark.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>';
    w.append(main, x, mark);
    return w;
  };
  const grid = Object.assign(document.createElement('div'), { className: 'app-grid' });
  grid.append(...(collapsed ? items.slice(0, COLLAPSED) : items).map(editApps ? editTile : tile));
  const nodes = [grid];
  if (editApps) nodes.unshift(Object.assign(document.createElement('p'), { className: 'muted-row', textContent: tl('Hızlı başlata eklemek için uygulamaya dokun, gizlemek için ×. Hızlı başlattakileri sürükleyip sıralayabilirsin.') }));
  if (canFold) {
    const b = document.createElement('button');
    b.className = 'more-row';
    b.textContent = collapsed ? tl('Tümünü göster ({n})', { n: items.length }) : tl('Daha az göster');
    b.onclick = () => {
      showAllApps = !showAllApps;
      renderApps();
    };
    nodes.push(b);
  }
  list.replaceChildren(...nodes);
}

function launchApp(id, el) {
  if (!sendJson({ type: 'launch', id, fullscreen: settings.autoFullscreen })) {
    toast(tl('Bilgisayara bağlı değil'));
    return;
  }
  recordRecent(id);
  el?.classList.add('busy');
  setTimeout(() => el?.classList.remove('busy'), 1500);
}

export function onApps(m) {
  appsBusy = false;
  clearTimeout(appsBusyTimer);
  syncBusy();
  appsData = m;
  appsLoadedAt = performance.now();
  renderApps();
}

function onLaunched(m) {
  toast(m.search ? tl('{name} içinde aranıyor…', { name: m.name }) : tl('{name} açılıyor…', { name: m.name }));
  // Video/müzik servisi açıldıysa kumandaya geç: bir sonraki iş muhtemelen oynat/duraklat
  if (m.media) setTimeout(() => showView('remote'), 700);
}

searchInput.addEventListener('input', () => {
  renderApps();
  renderWindows();
});

// ============================================================ Açık pencereler (Alt+Tab'ın telefondaki hâli)
let appsMode = 'windows';
try { appsMode = localStorage.getItem('appsMode') === 'start' ? 'start' : 'windows'; } catch {}
let winData = [];
let monitors = 0; // screens on the PC; the move-to-other-screen button needs two
let winTimer = 0;
function requestWindows() {
  if (appsMode === 'windows' && !views.apps.hidden) sendJson({ type: 'windows' });
}
function syncWinTimer() {
  const want = appsMode === 'windows' && !views.apps.hidden && !document.hidden;
  if (want && !winTimer) {
    winTimer = setInterval(requestWindows, 3000);
    requestWindows();
  } else if (!want && winTimer) {
    clearInterval(winTimer);
    winTimer = 0;
  }
}
document.addEventListener('visibilitychange', syncWinTimer);
function setAppsMode(m) {
  appsMode = m;
  try { localStorage.setItem('appsMode', m); } catch {}
  $('v-apps').classList.toggle('mode-windows', m === 'windows');
  for (const b of document.querySelectorAll('#appsMode [data-v]')) {
    b.classList.toggle('on', b.dataset.v === m);
    b.setAttribute('aria-pressed', String(b.dataset.v === m));
  }
  if (m === 'windows') searchInput.placeholder = tl('Pencere ara');
  else renderApps();
  renderWindows();
  syncWinTimer();
}
for (const b of document.querySelectorAll('#appsMode [data-v]')) b.onclick = () => { haptic(); setAppsMode(b.dataset.v); };
export function onWindows(m) {
  winData = Array.isArray(m.windows) ? m.windows : [];
  monitors = m.monitors | 0;
  renderWindows();
}
function winAction(id, action) {
  haptic();
  if (!sendJson({ type: 'window', id, action })) return toast(tl('Bilgisayara bağlı değil'));
  if (action === 'focus') toast(tl('Pencere öne getirildi'));
  setTimeout(requestWindows, action === 'close' ? 900 : 450);
}
function renderWindows() {
  const list = $('winList');
  if (!list) return;
  const q = trLower(searchInput.value.trim());
  const rows = winData.filter((w) => !q || trLower(w.app).includes(q) || trLower(w.title).includes(q));
  $('winEmpty').hidden = rows.length > 0;
  list.hidden = rows.length === 0;
  list.replaceChildren(
    ...rows.map((w) => {
      const li = document.createElement('li');
      li.className = 'win-row' + (w.active ? ' active' : '') + (w.minimized ? ' min' : '');
      const main = document.createElement('button');
      main.className = 'win-main';
      const initial = appIcon(w.key ? 'exe:' + w.key : '', w.app, 'win');
      const text = document.createElement('span');
      text.className = 'win-text';
      text.append(Object.assign(document.createElement('b'), { textContent: w.app }), Object.assign(document.createElement('small'), { textContent: w.title }));
      main.append(initial, text);
      main.onclick = () => winAction(w.id, 'focus');
      const mini = document.createElement('button');
      mini.className = 'win-btn';
      mini.setAttribute('aria-label', tl('Pencereyi küçült'));
      mini.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-minus"/></svg>';
      mini.onclick = () => winAction(w.id, 'minimize');
      const close = document.createElement('button');
      close.className = 'win-btn';
      close.setAttribute('aria-label', tl('Pencereyi kapat'));
      close.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-close"/></svg>';
      close.onclick = () => winAction(w.id, 'close');
      if (monitors > 1) {
        const mon = document.createElement('button');
        mon.className = 'win-btn';
        mon.setAttribute('aria-label', tl('Diğer ekrana taşı'));
        mon.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-monitors"/></svg>';
        mon.onclick = () => winAction(w.id, 'monitor');
        li.append(main, mon, mini, close);
      } else li.append(main, mini, close);
      return li;
    }),
  );
}
$('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;
  if (!sendJson({ type: 'search', id: searchTarget, q })) {
    toast(tl('Bilgisayara bağlı değil'));
    return;
  }
  haptic();
  searchInput.blur(); // klavyeyi kapat
});

setAppsMode(appsMode);

document.addEventListener('busychange', syncBusy);

onMsg('apps', onApps);
onMsg('launched', onLaunched);
onMsg('launch-error', (m) => toast(m.message || tl('Açılamadı')));
onMsg('game-art', onGameArt);
onMsg('icon', onIcon);
onMsg('windows', onWindows);
onMsg('ok', () => { if (!views.apps.hidden) requestApps(true); });
onViewChange((name) => {
  syncWinTimer();
  if (name === 'apps') requestApps(false);
});
