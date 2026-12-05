// ============================================================ klavye
// Touchpad'in altında açılan çekmece (aç/kapa: nav.js showView('kbd')).
// İki kullanım: "Tuşlar" = ekranda tam Türkçe Q klavye, "Yazı" = iPhone'un
// kendi klavyesi (otomatik düzeltme, dikte, emoji). Üstteki PC tuş şeridi ikisinde de var.
import { t as tl, lang } from '/i18n.js';
import { $, haptic, settings, saveSettings, withRepeat, stopRepeat } from '/util.js';
import { sendJson } from '/net.js';

export const typer = $('typer');
export const kbEl = $('kb');
const SENTINEL = '​'; // görünmez karakter: kutu "boş"ken de silme tuşu algılansın
let typed = SENTINEL;

// ---- değiştirici tuşlar: bir dokunuş = sadece sonraki tuş için, çift dokunuş = kilitli.
// Shift kilidi = büyük harf kilidi (Caps Lock gibi; enter/oklara shift eklemez)
const modState = new Map(); // 'ctrl' | 'alt' | 'win' | 'shift' → 'on' | 'lock'
const modTapAt = {};
const MOD_ORDER = ['ctrl', 'alt', 'shift', 'win'];
const modList = () => MOD_ORDER.filter((m) => modState.get(m) === 'on' || (m !== 'shift' && modState.get(m) === 'lock'));
const shiftOn = () => modState.has('shift');
function renderMods() {
  for (const b of document.querySelectorAll('#v-kbd [data-mod]')) {
    const st = modState.get(b.dataset.mod);
    b.classList.toggle('on', !!st);
    b.classList.toggle('lock', st === 'lock');
  }
  const sh = modState.get('shift');
  kbEl.classList.toggle('upper', !!sh);
  const use = kbEl.querySelector('.shift use');
  if (use) use.setAttribute('href', sh === 'lock' ? '#i-caps' : sh ? '#i-shift-on' : '#i-shift');
  kbEl.querySelector('.shift')?.classList.toggle('on', !!sh);
  kbEl.querySelector('.shift')?.classList.toggle('lock', sh === 'lock');
}
function toggleMod(m) {
  const st = modState.get(m);
  const t = performance.now();
  if (st === 'on' && t - (modTapAt[m] || 0) < 350) modState.set(m, 'lock');
  else if (st) modState.delete(m);
  else modState.set(m, 'on');
  modTapAt[m] = t;
  renderMods();
}
function clearMods() {
  let changed = false;
  for (const [m, st] of modState) {
    if (st === 'on') {
      modState.delete(m);
      changed = true;
    }
  }
  if (changed) renderMods();
}

// ---- gönderme
function sendChar(ch) {
  const mods = modList().filter((m) => m !== 'shift');
  if (mods.length) {
    // Ctrl/Alt/Win + harf: kısayol (ör. ctrl+c). Shift de açıksa değiştirici olarak eklenir (ctrl+shift+t).
    sendJson({ type: 'combo', char: ch, mods: shiftOn() && /\p{L}/u.test(ch) ? [...mods, 'shift'] : mods });
  } else {
    sendJson({ type: 'text', text: shiftOn() ? ch.toLocaleUpperCase(kbLocale()) : ch });
  }
  clearMods();
}
function sendNamedKey(key) {
  sendJson({ type: 'key', key, mods: modList() });
  clearMods();
}

// ---- tuş düzenleri (Türkçe Q). Metin = karakter tuşu; nesne = özel tuş
const K = {
  shift: { t: 'shift', cls: 'fn wide shift', icon: 'i-shift', label: tl('Shift') },
  bksp: { t: 'key', key: 'backspace', cls: 'fn wide', icon: 'i-backspace', label: tl('Sil'), repeat: true },
  enter: { t: 'key', key: 'enter', cls: 'fn enter', icon: 'i-return', label: tl('Enter') },
  space: { t: 'key', key: 'space', cls: 'space', text: tl('boşluk'), repeat: true },
  n123: { t: 'layer', to: 'num', cls: 'fn', text: '123' },
  abc: { t: 'layer', to: 'abc', cls: 'fn', text: 'ABC' },
  sym: { t: 'layer', to: 'sym', cls: 'fn wide', text: '#+=' },
  num: { t: 'layer', to: 'num', cls: 'fn wide', text: '123' },
  fn: { t: 'layer', to: 'fn', cls: 'fn', text: tl('Fn') },
};
const named = (key, text) => ({ t: 'key', key, cls: 'fn small', text, repeat: key === 'delete' });
const combo = (char, text) => ({ t: 'combo', char, cls: 'fn small', text });
const bottom = (first) => [first, K.fn, ',', K.space, '.', K.enter];
// Ekran klavyesi düzeni: 'tr' = Türkçe Q, 'us' = İngilizce QWERTY. Ayarlar henüz yüklenmediği için doğrudan depodan okunur.
function kbKind() {
  try {
    const v = JSON.parse(localStorage.getItem('settings') || '{}').kbLayout;
    if (v === 'tr' || v === 'us') return v;
  } catch {
    // bozuk kayıt
  }
  return lang === 'tr' ? 'tr' : 'us';
}
// Büyük harf dönüşümü düzene göre: Türkçede i → İ, ı → I
const kbLocale = () => (kbKind() === 'tr' ? 'tr' : 'en');
const LAYOUTS = {
  get abc() {
    return kbKind() === 'tr'
      ? [[...'qwertyuıopğü'], [...'asdfghjklşi'], [K.shift, ...'zxcvbnmöç', K.bksp], bottom(K.n123)]
      : [[...'qwertyuiop'], [...'asdfghjkl'], [K.shift, ...'zxcvbnm', K.bksp], bottom(K.n123)];
  },
  get num() {
    return [[...'1234567890'], [...(kbKind() === 'tr' ? '-/:;()₺&@"' : '-/:;()$&@"')], [K.sym, ...".,?!'", K.bksp], bottom(K.abc)];
  },
  get sym() {
    return [[...'[]{}#%^*+='], [...(kbKind() === 'tr' ? '_\\|~<>€$£`' : '_\\|~<>€£¥•')], [K.num, ...".,?!'", K.bksp], bottom(K.abc)];
  },
  fn: [
    Array.from({ length: 12 }, (_, i) => named('f' + (i + 1), 'F' + (i + 1))),
    [named('home', 'home'), named('end', 'end'), named('pageup', 'pg up'), named('pagedown', 'pg dn'), named('insert', 'ins'), named('delete', 'del'), named('printscreen', 'prt sc')],
    [combo('z', tl('Geri al')), combo('x', tl('Kes')), combo('c', tl('Kopyala')), combo('v', tl('Yapıştır')), combo('a', tl('Tümü')), K.bksp],
    bottom(K.abc),
  ],
};
let layer = 'abc';

export function renderKb() {
  kbEl.textContent = '';
  kbEl.dataset.layer = layer;
  kbEl.dataset.kb = kbKind();
  for (const row of LAYOUTS[layer]) {
    const r = document.createElement('div');
    r.className = 'kb-row';
    for (const k of row) {
      const b = document.createElement('button');
      b.type = 'button';
      if (typeof k === 'string') {
        b.className = 'kk ch';
        b.textContent = k;
        // Harfler shift'e göre büyük görünür (Türkçe: i → İ, ı → I)
        b.dataset.up = k.toLocaleUpperCase(kbLocale());
        b._k = { t: 'char', ch: k };
      } else {
        b.className = 'kk ' + (k.cls || '');
        if (k.icon) b.innerHTML = `<svg class="ic"><use href="#${k.icon}"/></svg>`;
        else b.textContent = k.text;
        if (k.label) b.setAttribute('aria-label', k.label);
        if (k.t === 'layer' && k.to === layer) b.classList.add('on');
        b._k = k;
      }
      r.append(b);
    }
    kbEl.append(r);
  }
  renderMods();
}

// ---- iOS'taki gibi büyüyen harf balonu
const pop = document.createElement('div');
pop.id = 'keyPop';
pop.hidden = true;
document.body.append(pop);
function showPop(b) {
  const r = b.getBoundingClientRect();
  pop.textContent = kbEl.classList.contains('upper') ? b.dataset.up : b.textContent;
  const w = Math.max(r.width + 18, 48);
  pop.style.width = `${w}px`;
  pop.style.left = `${Math.min(Math.max(r.left + r.width / 2 - w / 2, 2), innerWidth - w - 2)}px`;
  pop.style.top = `${r.top - 58}px`;
  pop.hidden = false;
}

function pressKey(b, k) {
  switch (k.t) {
    case 'char':
      showPop(b);
      sendChar(k.ch);
      break;
    case 'key':
      if (k.key === 'space' && !modList().length) withRepeat(() => sendChar(' '));
      else if (k.repeat) withRepeat(() => sendNamedKey(k.key));
      else sendNamedKey(k.key);
      break;
    case 'combo':
      sendJson({ type: 'combo', char: k.char, mods: ['ctrl'] });
      clearMods();
      break;
    case 'shift':
      toggleMod('shift');
      break;
    case 'layer':
      layer = layer === k.to && k.to === 'fn' ? 'abc' : k.to;
      renderKb();
      break;
  }
}

// Tuşlar parmak değdiği an basılır: en düşük gecikme, iki başparmakla hızlı yazarken sıra korunur
const downKeys = new Map(); // pointerId → tuş
kbEl.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.kk');
  if (!b) return;
  e.preventDefault();
  downKeys.set(e.pointerId, b);
  b.classList.add('down');
  haptic();
  pressKey(b, b._k);
});
function releaseKey(e) {
  const b = downKeys.get(e.pointerId);
  if (!b) return;
  downKeys.delete(e.pointerId);
  b.classList.remove('down');
  if (![...downKeys.values()].some((d) => d.classList.contains('ch'))) pop.hidden = true;
  stopRepeat();
}
kbEl.addEventListener('pointerup', releaseKey);
kbEl.addEventListener('pointercancel', releaseKey);
renderKb();

// PC tuş şeridi: esc, tab, ctrl/alt/win, oklar (oklar basılı tutunca tekrarlar)
for (const b of document.querySelectorAll('#strip .sk')) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); // iPhone klavyesi açıksa kapanmasın
    b.setPointerCapture(e.pointerId);
    b.classList.add('down');
    haptic();
    if (b.dataset.mod) toggleMod(b.dataset.mod);
    else if (b.classList.contains('ar')) withRepeat(() => sendNamedKey(b.dataset.sk));
    else sendNamedKey(b.dataset.sk);
  });
  const up = () => {
    b.classList.remove('down');
    stopRepeat();
  };
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
}

// ---- Tuşlar / Metin çubuğu seçimi (ayar olarak hatırlanır)
export function applyKbdMode(focus) {
  const text = settings.kbdMode === 'text';
  $('v-kbd').classList.toggle('text-mode', text);
  for (const b of document.querySelectorAll('#kbdMode [data-v]')) b.classList.toggle('on', b.dataset.v === settings.kbdMode);
  if (text && focus) typer.focus();
  if (!text) typer.blur();
}
for (const b of document.querySelectorAll('#kbdMode [data-v]')) {
  b.addEventListener('click', () => {
    haptic();
    settings.kbdMode = b.dataset.v;
    modState.clear(); // shift kilidi vb. diğer moda taşınmasın
    renderMods();
    saveSettings();
    applyKbdMode(true);
  });
}

// ---- metin çubuğu (iPhone klavyesi)
function resetTyper() {
  typer.value = typed = SENTINEL;
  typer.setSelectionRange(typed.length, typed.length);
}
resetTyper();

typer.addEventListener('focus', () => {
  if (!typer.value.startsWith(SENTINEL)) resetTyper();
});

// Önceki içerikle fark: silinen karakter sayısı kadar geri tuşu, eklenen kısım metin olarak gider.
// Otomatik düzeltme, kelime önerisi ve dikte de böylece doğru aktarılır.
typer.addEventListener('input', () => {
  const sentinelGone = !typer.value.startsWith(SENTINEL);
  const cur = sentinelGone ? SENTINEL + typer.value.replaceAll(SENTINEL, '') : typer.value;
  const a = Array.from(typed);
  const b = Array.from(cur);
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  // Görünmez karakter silindiyse kutu zaten boştu: bu bir geri tuşu
  const deletions = sentinelGone && a.length === 1 ? 1 : a.length - p;
  const inserted = b.slice(p).join('');

  if (modList().length && deletions === 0 && Array.from(inserted).length === 1) {
    // Ctrl/Alt/Win/Shift + harf: kısayol olarak gönder, kutuya yazma
    sendJson({ type: 'combo', char: inserted, mods: modList() });
    clearMods();
    typer.value = typed;
    return;
  }
  for (let i = 0; i < deletions; i++) sendJson({ type: 'key', key: 'backspace', mods: [] });
  if (inserted) sendJson({ type: 'text', text: inserted });
  typed = cur;
  if (sentinelGone || inserted.includes('\n') || typed.length > 400) resetTyper();
});

// Fixed shortcut chips (no editor)
const SHORTCUTS = {
  c: { type: 'combo', char: 'c', mods: ['ctrl'] },
  v: { type: 'combo', char: 'v', mods: ['ctrl'] },
  z: { type: 'combo', char: 'z', mods: ['ctrl'] },
  alttab: { type: 'key', key: 'tab', mods: ['alt'] },
  taskmgr: { type: 'key', key: 'esc', mods: ['ctrl', 'shift'] },
};
for (const b of document.querySelectorAll('#shortcuts [data-sc]')) {
  b.onclick = () => {
    haptic();
    sendJson(SHORTCUTS[b.dataset.sc]);
  };
}
