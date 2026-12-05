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
const nameHue = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
function fillCover(el, id) {
  const art = artCache.get(id);
  el.querySelector('img')?.remove();
  if (art) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = art;
    el.append(img);
    el.classList.add('has-art');
  }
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
    if (app) items.push({ id, name: app.name, kind: 'app' });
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
        icon = document.createElement('div');
        icon.className = 'initial';
        icon.textContent = upper(it.name.trim().charAt(0));
      }
      b.append(icon, Object.assign(document.createElement('span'), { textContent: it.name }));
      pressFeedback(b);
      b.onclick = () => launchApp(it.id, b);
      return b;
    }),
  );
}

function renderApps() {
  if (!appsData) return;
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
  const items = appsData.installed.filter((a) => !filter || trLower(a.name).includes(filter));
  const list = $('appList');
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'muted-row';
    li.textContent = filter ? tl('Eşleşen uygulama yok. "Ara"ya basarsan seçili serviste aranır.') : tl('Başlat menüsünde uygulama bulunamadı.');
    list.replaceChildren(li);
    return;
  }
  const COLLAPSED = 6;
  const collapsed = !filter && !showAllApps && items.length > COLLAPSED + 2;
  const shown = collapsed ? items.slice(0, COLLAPSED) : items;
  list.replaceChildren(
    ...shown.map((a) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const initial = document.createElement('span');
      initial.className = 'initial';
      initial.textContent = upper(a.name.trim().charAt(0));
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = a.name;
      b.append(initial, name);
      b.insertAdjacentHTML('beforeend', '<svg class="ic"><use href="#i-chevron"/></svg>');
      pressFeedback(b);
      b.onclick = () => launchApp(a.id, b);
      li.append(b);
      return li;
    }),
  );
  if (collapsed || (showAllApps && !filter && items.length > COLLAPSED + 2)) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'more-row';
    b.textContent = collapsed ? tl('Tümünü göster ({n})', { n: items.length }) : tl('Daha az göster');
    b.onclick = () => {
      showAllApps = !showAllApps;
      renderApps();
    };
    li.append(b);
    list.append(li);
  }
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
      const initial = document.createElement('span');
      initial.className = 'initial';
      initial.textContent = upper(String(w.app).trim().charAt(0));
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
      li.append(main, mini, close);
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
onMsg('windows', onWindows);
onMsg('ok', () => { if (!views.apps.hidden) requestApps(true); });
onViewChange((name) => {
  syncWinTimer();
  if (name === 'apps') requestApps(false);
});
