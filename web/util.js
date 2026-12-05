// Shared helpers and state: DOM lookup, settings store, toast, haptic, press-and-hold repeat, clickpad.
import { t as tl, lang } from '/i18n.js';

export const $ = (id) => document.getElementById(id);

export const now = () => performance.timeOrigin + performance.now();
export const evTime = (e) => performance.timeOrigin + e.timeStamp;

// Tab name → view
export const views = { pad: $('v-pad'), kbd: $('v-kbd'), remote: $('v-remote'), apps: $('v-apps'), share: $('v-share') };

// ============================================================ ayarlar
export const SETTINGS_DEFAULT = { sens: 1, scroll: 1, natural: true, lefty: false, bed: false, bedAuto: false, haptics: true, hud: false, rtc: false, screenMin: '10', autoFullscreen: true, autoRemote: false, kbdMode: 'keys', airSens: 1, kbLayout: lang === 'tr' ? 'tr' : 'us', nudge: false, theme: 'dark', accent: 'blue', pinch: true };
export const settings = { ...SETTINGS_DEFAULT };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('settings') || '{}'));
  if (localStorage.getItem('bed') === '1') settings.bed = true; // eski sürümden
} catch {
  // depolama kapalı: varsayılanlar
}
export function saveSettings() {
  try {
    localStorage.setItem('settings', JSON.stringify(settings));
  } catch {
    // depolama kapalı
  }
}

let toastTimer;
export function toast(text) {
  const el = $('toast');
  el.textContent = tl(text);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// iOS 18+: switch tipindeki checkbox'a tıklamak hafif titreşim üretir (sadece kullanıcı dokunuşu sırasında)
const hapticLabel = $('haptic');
export const haptic = () => {
  if (!settings.haptics) return;
  hapticLabel.click(); // iOS 18+: switch tıklaması hafif titreşim verir
  navigator.vibrate?.(8); // Android (iOS'ta yok)
};
// Başarı: iki hızlı tık (iOS'ta farklı titreşim türü yok, desen ayırt ettirir)
export const hapticOk = () => {
  haptic();
  setTimeout(haptic, 90);
};

export function show(id) {
  for (const s of ['guide', 'pin', 'main']) $(s).hidden = s !== id;
}

// ---- basılı tutunca tekrar (sil, boşluk, oklar)
let repeatTimer = 0;
export function stopRepeat() {
  clearTimeout(repeatTimer);
  clearInterval(repeatTimer);
  repeatTimer = 0;
}
export function withRepeat(fn) {
  stopRepeat();
  fn();
  repeatTimer = setTimeout(() => {
    repeatTimer = setInterval(fn, 55);
  }, 420);
}

// Tuş düğmeleri (kumanda ekranında)
export function pressFeedback(el) {
  el.addEventListener('pointerdown', () => {
    el.classList.add('down');
    haptic();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => el.classList.remove('down'));
}

/** Clickpad: parmakla kaydırınca yön tuşu (Siri Remote gibi), dokununca düğmeler çalışır */
export function bindClickpad(root, onDir) {
  const STEP = 30;
  let p = null;
  let swiped = false;
  root.addEventListener('pointerdown', (e) => { p = { x: e.clientX, y: e.clientY }; swiped = false; });
  root.addEventListener('pointermove', (e) => {
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < STEP) return;
    onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    p = { x: e.clientX, y: e.clientY };
    swiped = true;
  });
  const end = () => { p = null; };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  // Kaydırma sonrası gelen tıklama bir düğmeye basmış sayılmasın
  root.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; } }, true);
}
