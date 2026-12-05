// PC remote: key and media buttons, now playing, volume and output device, per-app mixer, buttons for the foreground app.
import { t as tl } from '/i18n.js';
import { $, haptic, toast, pressFeedback, settings, views, bindClickpad } from '/util.js';
import { sendJson, onMsg } from '/net.js';
import { showView, onViewChange } from '/nav.js';
import { openSheet, closeSheets } from '/sheets.js';
import { onGames } from '/game.js';

for (const el of document.querySelectorAll('[data-key]')) {
  pressFeedback(el);
  el.addEventListener('click', () => {
    const inRemote = !!el.closest('#v-remote');
    sendJson({ type: 'key', key: el.dataset.key, mods: [], ...(inRemote ? { target: 'media' } : {}) });
  });
}
for (const el of document.querySelectorAll('[data-combo]')) {
  pressFeedback(el);
  el.addEventListener('click', () => sendJson({ type: 'combo', char: el.dataset.combo, mods: [], target: 'media' }));
}
for (const el of document.querySelectorAll('[data-media]')) {
  pressFeedback(el);
  el.addEventListener('click', () => sendJson({ type: 'media', action: el.dataset.media, session: media.id }));
}
for (const el of document.querySelectorAll('[data-seekby]')) {
  pressFeedback(el);
  el.addEventListener('click', () => seekBy(Number(el.dataset.seekby)));
}

// ============================================================ şu an çalıyor
let media = { active: false };
let mediaAt = 0;
let seeking = false;
const seek = $('npSeek');

function fmt(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = String(Math.floor(sec % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// Kapak görselinden baskın renk: kumandanın ortam ışığı ve kart gölgesi o renge boyanır (yatak modunda CSS bastırır)
const tintCanvas = document.createElement('canvas');
tintCanvas.width = tintCanvas.height = 24;
function applyTint(src) {
  const main = $('main');
  if (!src) {
    main.style.removeProperty('--tint');
    return;
  }
  const img = new Image();
  img.onload = () => {
    try {
      const ctx = tintCanvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0, wsum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]);
        const mn = Math.min(d[i], d[i + 1], d[i + 2]);
        const sat = mx ? (mx - mn) / mx : 0;
        const lum = (mx + mn) / 510;
        // Canlı (doygun) ve ne çok koyu ne çok açık pikseller baskın sayılır
        const w = 0.04 + sat * sat * Math.max(0.1, 1 - Math.abs(lum - 0.5) * 1.4);
        r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; wsum += w;
      }
      r /= wsum * 255; g /= wsum * 255; b /= wsum * 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      let h = 0;
      if (mx !== mn) {
        const dd = mx - mn;
        h = mx === r ? ((g - b) / dd + (g < b ? 6 : 0)) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
        h *= 60;
      }
      let l = (mx + mn) / 2;
      let s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
      s = Math.min(1, Math.max(s, 0.55));
      l = Math.min(0.58, Math.max(l, 0.42));
      main.style.setProperty('--tint', `hsla(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%, 0.4)`);
    } catch {
      main.style.removeProperty('--tint');
    }
  };
  img.src = src;
}

// Several players can be open at once: the main card shows one (pinned by tapping a row, else Windows' pick),
// the rest are compact rows underneath. Covers are cached per session id because broadcasts omit unchanged ones.
const thumbs = new Map();
let sessions = [];
let pinned = null;
let shownThumbId = null;

export function onMedia(m) {
  const { others = [], ...cur } = m;
  if ('thumb' in cur) thumbs.set(cur.id, cur.thumb);
  for (const o of others) if ('thumb' in o) thumbs.set(o.id, o.thumb);
  sessions = cur.active ? [cur, ...others] : [];
  for (const id of thumbs.keys()) if (!sessions.some((s) => s.id === id)) thumbs.delete(id);
  if (!sessions.some((s) => s.id === pinned)) pinned = null;
  media = sessions.find((s) => s.id === pinned) || sessions[0] || cur;
  if (sessions.length) media = { ...media, active: true };
  const src = thumbs.get(media.id) || '';
  const key = `${media.id}|${src.length}`;
  if (key !== shownThumbId) {
    shownThumbId = key;
    if (src) $('npThumb').src = src;
    else $('npThumb').removeAttribute('src');
    applyTint(src);
  }
  mediaAt = performance.now();
  renderMore();
  renderMedia();
  syncMediaTimer();
}

function renderMore() {
  const rest = sessions.filter((s) => s.id !== media.id);
  const box = $('npMore');
  box.hidden = !rest.length;
  box.replaceChildren(
    ...rest.map((s) => {
      const row = document.createElement('div');
      row.className = 'np-row';
      row.tabIndex = 0;
      const img = document.createElement('img');
      img.alt = '';
      const src = thumbs.get(s.id);
      if (src) img.src = src;
      const text = document.createElement('div');
      text.className = 'np-row-text';
      const b = document.createElement('b');
      b.textContent = s.title || tl('Başlıksız');
      const small = document.createElement('small');
      small.textContent = `${s.app || ''} · ${tl(s.playing ? 'çalıyor' : 'duraklatıldı')}`;
      text.append(b, small);
      const btn = document.createElement('button');
      btn.setAttribute('aria-label', tl(s.playing ? 'Duraklat' : 'Oynat'));
      btn.innerHTML = `<svg class="ic"><use href="#i-${s.playing ? 'pause' : 'play'}"/></svg>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        haptic();
        sendJson({ type: 'media', action: 'playpause', session: s.id });
      });
      const swap = () => {
        pinned = s.id;
        haptic();
        onMedia({ ...sessions[0], others: sessions.slice(1) });
      };
      row.addEventListener('click', swap);
      row.addEventListener('keydown', (e) => e.key === 'Enter' && swap());
      row.append(img, text, btn);
      return row;
    }),
  );
}

// PC her saniye konum gönderir; arada çalıyorsa geçen süre eklenerek akıcı gösterilir
function currentPosition() {
  const elapsed = media.playing ? (performance.now() - mediaAt) / 1000 : 0;
  const pos = (media.position ?? 0) + elapsed;
  return media.duration > 0 ? Math.min(pos, media.duration) : pos;
}

function renderMedia() {
  if (views.remote.hidden) return;
  const active = !!media.active;
  // The card stays visible when nothing plays: its transport buttons still drive the PC
  $('np').classList.toggle('empty', !active || !$('npThumb').getAttribute('src'));
  $('npTitle').textContent = active ? media.title || tl('Başlıksız') : tl('Çalan bir şey yok');
  $('npArtist').textContent = active ? media.artist || '' : tl('Bilgisayarda bir şey oynatınca burada görünür');
  $('npApp').textContent = active ? media.app || '' : '';
  $('ppBtn').classList.toggle('playing', active && !!media.playing);
  $('ppBtn').setAttribute('aria-label', active && media.playing ? tl('Duraklat') : tl('Oynat'));
  const dur = media.duration || 0;
  $('npBar').hidden = !(active && dur > 0);
  if (!seeking) {
    seek.max = String(Math.max(1, Math.round(dur)));
    seek.value = String(Math.round(currentPosition()));
    $('npPos').textContent = fmt(currentPosition());
  }
  seek.style.setProperty('--p', `${dur > 0 ? (Number(seek.value) / Number(seek.max)) * 100 : 0}%`);
  $('npDur').textContent = `−${fmt(dur - Number(seek.value))}`; // time left, as in the prototype
}
// Çalan kart konumu: yalnızca Kumanda ekranı görünürken ve sayfa öndeyken güncellenir
let mediaTimer = 0;
function syncMediaTimer() {
  const want = !views.remote.hidden && !document.hidden && !!media.playing; // duraklatılmışken konum değişmez
  if (want && !mediaTimer) mediaTimer = setInterval(renderMedia, 1000);
  else if (!want && mediaTimer) {
    clearInterval(mediaTimer);
    mediaTimer = 0;
  }
}
document.addEventListener('visibilitychange', syncMediaTimer);

seek.addEventListener('pointerdown', () => (seeking = true));
seek.addEventListener('input', () => {
  $('npPos').textContent = fmt(Number(seek.value));
  $('npDur').textContent = `−${fmt(Number(seek.max) - Number(seek.value))}`;
  seek.style.setProperty('--p', `${(Number(seek.value) / Number(seek.max)) * 100}%`);
});
seek.addEventListener('change', () => {
  sendJson({ type: 'media', action: 'seek', value: Number(seek.value), session: media.id });
  media.position = Number(seek.value);
  mediaAt = performance.now();
  seeking = false;
  haptic();
});

// ============================================================ ses kaydırıcısı
const volSlider = $('volSlider');
let volDragging = false;
let volSendTimer = 0;
let lastVolume = null;
function paintVolume(pct) {
  volSlider.style.setProperty('--p', `${pct}%`);
  $('volPct').textContent = `${Math.round(pct)}%`;
}
export function onVolume(m) {
  lastVolume = m;
  $('muteBtn').classList.toggle('muted', !!m.muted);
  if (!volDragging) {
    volSlider.value = String(Math.round(m.level * 100));
    paintVolume(volSlider.value);
  }
}
volSlider.addEventListener('pointerdown', () => (volDragging = true));
volSlider.addEventListener('pointercancel', () => (volDragging = false));
volSlider.addEventListener('input', () => {
  paintVolume(volSlider.value);
  if (Number(volSlider.value) % 5 === 0) haptic(); // her %5'te bir tık: kaydırıcı dişli hissi verir
  // Sürüklerken saniyede ~16 güncelleme yeterli
  if (!volSendTimer) {
    volSendTimer = setTimeout(() => {
      volSendTimer = 0;
      sendJson({ type: 'volume', level: Number(volSlider.value) / 100 });
    }, 60);
  }
});
volSlider.addEventListener('change', () => {
  volDragging = false;
  sendJson({ type: 'volume', level: Number(volSlider.value) / 100 });
  haptic();
});
pressFeedback($('muteBtn'));
$('muteBtn').onclick = () => sendJson({ type: 'volume', mute: !lastVolume?.muted });
pressFeedback($('deskBtn'));
$('deskBtn').onclick = () => sendJson({ type: 'combo', char: 'd', mods: ['win'] }); // Win+D: show desktop

// The volume bar's right button opens the mixer sheet, which also holds the output picker
let outDevices = [];
let mixApps = [];
const syncMixBtn = () => ($('mixBtn').hidden = mixApps.length === 0 && outDevices.length < 2);
pressFeedback($('mixBtn'));

// ---- ses çıkış cihazı: PC'deki varsayılan hoparlörü telefondan değiştir
// "Kulaklıklar (HyperX Cloud III)" → ana ad + parantez içi ayrıntı
const splitName = (n) => {
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(n);
  return m ? { main: m[1] || n, sub: m[2] } : { main: n, sub: '' };
};
export function onAudioDevices(m) {
  outDevices = m.devices ?? [];
  const cur = outDevices.find((d) => d.default);
  $('outBtn').hidden = outDevices.length < 2; // tek cihaz varsa seçecek bir şey yok
  syncMixBtn();
  $('outName').textContent = cur ? splitName(cur.name).main : '–';
  renderOutList();
}
function renderOutList() {
  const box = $('outList');
  box.textContent = '';
  for (const d of outDevices) {
    const { main, sub } = splitName(d.name);
    const row = document.createElement('button');
    row.className = 'set-row link' + (d.default ? ' on' : '');
    const label = document.createElement('span');
    label.textContent = main;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      label.append(small);
    }
    row.append(label);
    if (d.default) row.insertAdjacentHTML('beforeend', '<svg class="ic sm check"><use href="#i-check"/></svg>');
    row.onclick = () => {
      if (d.default) return closeSheets();
      haptic();
      sendJson({ type: 'audio-device', id: d.id });
      closeSheets();
      toast(tl('Ses çıkışı: {name}', { name: main }));
    };
    box.append(row);
  }
}

// ---- uygulama başına ses (karıştırıcı)
const mixDragging = new Set(); // parmak altındaki kaydırıcılar: PC'den gelen değer onları zıplatmasın
const mixRows = new Map(); // id → { row, range, pct, mute }
const mixLastSend = {};

function sendMixer(id, patch) {
  sendJson({ type: 'mixer', id, ...patch });
}
function mixKey(apps) {
  return apps.map((a) => a.id).join('|');
}
function buildMixRow(a) {
  const row = document.createElement('div');
  row.className = 'mix-row';
  const top = document.createElement('div');
  top.className = 'mix-top';
  const name = document.createElement('span');
  name.className = 'mix-name';
  name.textContent = tl(a.name);
  const pct = document.createElement('span');
  pct.className = 'mix-pct';
  const mute = document.createElement('button');
  mute.className = 'mix-mute';
  mute.setAttribute('aria-label', tl('{name} sesini aç/kapat', { name: tl(a.name) }));
  mute.innerHTML = '<svg class="ic sm on-icon"><use href="#i-vol-down"/></svg><svg class="ic sm off-icon"><use href="#i-mute"/></svg>';
  top.append(mute, name, pct);
  const range = document.createElement('input');
  range.type = 'range';
  range.min = 0;
  range.max = 100;
  range.step = 1;
  range.setAttribute('aria-label', tl('{name} ses seviyesi', { name: tl(a.name) }));
  row.append(top, range);

  range.addEventListener('pointerdown', () => mixDragging.add(a.id));
  const stop = () => mixDragging.delete(a.id);
  range.addEventListener('pointerup', stop);
  range.addEventListener('pointercancel', stop);
  range.addEventListener('input', () => {
    pct.textContent = `${range.value}%`;
    const t = performance.now();
    if (t - (mixLastSend[a.id] || 0) > 70) {
      mixLastSend[a.id] = t;
      sendMixer(a.id, { level: Number(range.value) / 100 });
    }
  });
  range.addEventListener('change', () => {
    mixDragging.delete(a.id);
    sendMixer(a.id, { level: Number(range.value) / 100 });
    haptic();
  });
  mute.addEventListener('click', () => {
    haptic();
    const cur = mixApps.find((x) => x.id === a.id);
    sendMixer(a.id, { mute: !cur?.muted });
  });
  const refs = { row, range, pct, mute, name };
  mixRows.set(a.id, refs);
  return refs;
}
function updateMixRow(refs, a) {
  refs.row.classList.toggle('muted', a.muted);
  refs.row.classList.toggle('idle', !a.active);
  refs.mute.classList.toggle('off', a.muted);
  if (!mixDragging.has(a.id)) {
    refs.range.value = Math.round(a.level * 100);
    refs.pct.textContent = a.muted ? tl('Sessiz') : `${Math.round(a.level * 100)}%`;
  }
}
function renderMixer(rebuild) {
  const list = $('mixList');
  $('mixEmpty').hidden = mixApps.length > 0;
  if (rebuild) {
    mixRows.clear();
    list.replaceChildren(
      ...mixApps.map((a) => {
        const refs = buildMixRow(a);
        updateMixRow(refs, a);
        return refs.row;
      }),
    );
    return;
  }
  for (const a of mixApps) {
    const refs = mixRows.get(a.id);
    if (refs) updateMixRow(refs, a);
  }
}
export function onMixer(m) {
  const next = m.apps ?? [];
  const rebuild = mixKey(next) !== mixKey(mixApps);
  mixApps = next;
  syncMixBtn();
  if (!$('mixerSheet').hidden) renderMixer(rebuild);
}
$('mixBtn').onclick = () => {
  renderMixer(true);
  openSheet('mixerSheet');
};

$('outBtn').onclick = () => {
  renderOutList();
  openSheet('audioSheet');
};

// ============================================================ öndeki uygulamaya özel düğmeler
// Tuşlar karakter olarak gönderilir; PC öndeki pencerenin klavye düzenine göre doğru tuşa çevirir.
// Her profil: buton listesi + (varsa) o uygulamanın kendi ±10 sn sarma tuşları.
// Tuşlar karakter olarak gönderilir; PC öndeki pencerenin klavye düzenine göre doğru tuşa çevirir.
// "Tam ekran" ve ses düğmeleri Kumanda ekranında hep var; burada sadece uygulamaya özel olanlar.
const ARROWS = { back: { key: 'left' }, fwd: { key: 'right' } }; // Netflix, Prime, Disney+, tabii, Exxen: ok tuşları 10 sn
const PROFILES = {
  netflix: { name: 'Netflix', seek: ARROWS, buttons: [{ label: tl('İntroyu atla'), char: 's', accent: true }, { label: tl('Sonraki bölüm'), char: 'N' }, { label: tl('Sessiz'), char: 'm' }] },
  youtube: { name: 'YouTube', seek: { back: { char: 'j' }, fwd: { char: 'l' } }, buttons: [{ label: tl('Altyazı'), char: 'c' }, { label: tl('Yavaşlat'), key: 'comma', mods: ['shift'] }, { label: tl('Hızlandır'), key: 'period', mods: ['shift'] }, { label: tl('Sinema modu'), char: 't' }, { label: tl('Mini oynatıcı'), char: 'i' }, { label: tl('Önceki video'), char: 'P' }, { label: tl('Sonraki video'), char: 'N', accent: true }] },
  ytmusic: { name: 'YouTube Music', buttons: [{ label: tl('Karışık'), char: 's' }, { label: tl('Tekrar'), char: 'r' }, { label: tl('Sessiz'), char: 'm' }] },
  primevideo: { name: 'Prime Video', seek: ARROWS, buttons: [{ label: tl('Altyazı'), char: 'c' }, { label: tl('Sessiz'), char: 'm' }] },
  disneyplus: { name: 'Disney+', seek: ARROWS, buttons: [{ label: tl('Sessiz'), char: 'm' }] },
  tabii: { name: 'tabii', seek: ARROWS, buttons: [{ label: tl('Sessiz'), char: 'm' }] },
  exxen: { name: 'Exxen', seek: ARROWS, buttons: [{ label: tl('Sessiz'), char: 'm' }] },
  twitch: { name: 'Twitch', buttons: [{ label: tl('Sinema modu'), char: 't', mods: ['alt'] }, { label: tl('Sessiz'), char: 'm' }] },
  spotify: { name: 'Spotify', buttons: [{ label: tl('Karışık'), char: 's', mods: ['ctrl'] }, { label: tl('Tekrar'), char: 'r', mods: ['ctrl'] }] },
  vlc: { name: 'VLC', seek: { back: { key: 'left', mods: ['alt'] }, fwd: { key: 'right', mods: ['alt'] } }, buttons: [{ label: tl('Altyazı'), char: 'v' }, { label: tl('Ses kanalı'), char: 'b' }, { label: tl('Yavaşlat'), char: '[' }, { label: tl('Hızlandır'), char: ']' }, { label: tl('Normal hız'), char: '=' }, { label: tl('Önceki'), char: 'p' }, { label: tl('Sonraki'), char: 'n' }, { label: tl('En-boy oranı'), char: 'a' }] },
};
let currentProfile = null;
let currentFullscreen = false;
let contextSeen = false;

export function onContext(m) {
  const profile = m.profile ?? 'none';
  const fullscreen = !!m.fullscreen;
  onGames(m.games || [], m.gameOn);
  const first = !contextSeen;
  contextSeen = true;
  if (fullscreen !== currentFullscreen) {
    currentFullscreen = fullscreen;
    renderFullscreenPill();
  }
  if (profile === currentProfile) return;
  const was = currentProfile;
  currentProfile = profile;
  const p = PROFILES[profile];
  $('ctx').hidden = !p;
  // Bir servis öne geldiğinde (bağlanırken gelen ilk durum hariç) kumandaya geç
  if (p && !first && was === 'none' && settings.autoRemote && views.kbd.hidden) showView('remote'); // yazarken sekme değişmesin
  if (!p) return;
  $('ctxTitle').textContent = tl('{name} için', { name: p.name });
  $('ctxBtns').replaceChildren(
    ...p.buttons.map((b) => {
      const el = document.createElement('button');
      el.className = 'ctx-btn' + (b.accent ? ' accent' : '');
      el.textContent = b.label;
      pressFeedback(el);
      // Sadece o uygulamanın penceresine gider; pencere yoksa PC hata döner, tuş başka yere yazılmaz
      el.onclick = () => sendJson(b.key ? { type: 'key', key: b.key, mods: b.mods || [], profile: currentProfile } : { type: 'combo', char: b.char, mods: b.mods || [], profile: currentProfile });
      return el;
    }),
  );
}

function renderFullscreenPill() {
  const label = $('fsLabel');
  if (label) label.textContent = currentFullscreen ? tl('Küçült') : tl('Tam ekran');
}

// ±10 sn: uygulamanın kendi tuşu varsa (ör. YouTube j / l) ona gider, yoksa genel medya kontrolüne
function seekBy(sec) {
  const k = PROFILES[currentProfile]?.seek?.[sec < 0 ? 'back' : 'fwd'];
  if (!k) return sendJson({ type: 'media', action: 'seekby', session: media.id, value: sec });
  return sendJson(
    k.key
      ? { type: 'key', key: k.key, mods: k.mods || [], profile: currentProfile }
      : { type: 'combo', char: k.char, mods: k.mods || [], profile: currentProfile },
  );
}

bindClickpad($('dpad'), (d) => { haptic(); sendJson({ type: 'key', key: d, mods: [], target: 'media' }); });

onMsg('media', onMedia);
onMsg('volume', onVolume);
onMsg('context', onContext);
onMsg('mixer', onMixer);
onMsg('audio-devices', onAudioDevices);
onViewChange((name) => {
  syncMediaTimer();
  if (name === 'remote') renderMedia();
});
