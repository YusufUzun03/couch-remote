// Touchpad: gestures (tap, drag, scroll, pinch, 3 fingers), mouse buttons, air mouse, Wake Lock.
import { t as tl } from '/i18n.js';
import { $, now, evTime, settings, haptic, withRepeat, stopRepeat } from '/util.js';
import { T, buttons, setButtons, sendInput, sendState, sendJson, report, tvUi, identity, fps } from '/net.js';
import { openSheet } from '/sheets.js';

const MM_PER_PX = 25.4 / 160; // iPhone: ~160 CSS pikseli / inç

// ============================================================ hava faresi
// Parmak (veya birkaç parmaktan ilki) pad'e dokunduğu sürece telefonun yönelimi imleci sürer; bırakınca imleç durur
// (fareyi kaldırıp yeniden yerleştirmek gibi). Hesap air.js'te: eğim/roll'dan bağımsız, titreme süzülmüş, ivmeli.
export let air = null; // AirMouse; air.js loads the first time air mode is switched on
let airMode = false; // arayüz modu
let airReady = false; // sensör izni alındı ve dinleniyor
let airPointing = false; // şu an dokunuyor ve imleç sürülüyor
let airTouchAt = 0;
const AIR_DELAY_MS = 130; // dokunuşun ilk anındaki sarsıntı imleci oynatmasın (tık bu sürede biter)
const AIR_TAP_MS = 190; // hava modunda "hızlı dokun = tık" süresi
let airEvents = 0;
const airDot = { x: 0, y: 0 };
let airFirstAt = 0;
let airAwaitTimer = 0;

function setAirNote(text) {
  $('airNote').textContent = text;
}

async function ensureAirSensors() {
  if (airReady) return true;
  if (typeof DeviceOrientationEvent === 'undefined') {
    setAirNote(tl('Bu cihazda hareket sensörü yok.'));
    return false;
  }
  // iOS 13+: izin sadece kullanıcı dokunuşu sırasında istenebilir (bu fonksiyon dokunuş olayından çağrılır)
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    let result = 'denied';
    try {
      // Some web views never answer; do not leave the button dead
      result = await Promise.race([DeviceOrientationEvent.requestPermission(), new Promise((r) => setTimeout(() => r('timeout'), 6000))]);
    } catch (e) {
      console.warn(`motion permission error: ${e?.name} ${e?.message}`);
    }
    if (result === 'timeout') console.warn('motion permission request did not answer');
    if (result !== 'granted') {
      setAirNote(tl('Hareket izni verilmedi. Ayarlar › Safari › Hareket ve Yön Erişimi\'ni aç, sonra tekrar dene.'));
      return false;
    }
  }
  window.addEventListener('deviceorientation', onAirOrientation);
  airReady = true;
  airEvents = 0;
  airFirstAt = 0;
  // Sensörden hiç olay gelmiyorsa kullanıcıya söyle
  clearTimeout(airAwaitTimer);
  airAwaitTimer = setTimeout(() => {
    if (airMode && airEvents === 0) setAirNote(tl('Hareket verisi gelmiyor. Ayarlar › Safari › Hareket ve Yön Erişimi\'ni kontrol et.'));
  }, 2500);
  return true;
}

function onAirOrientation(e) {
  airEvents++;
  if (!airFirstAt) airFirstAt = performance.now();
  if (airEvents === 1) setAirNote('');
  // Ayar için: "Gecikme ayrıntıları" açıksa sensör hızı gösterilir (iPhone'da genelde 60 Hz)
  if (airEvents === 120 && settings.hud) {
    const hz = Math.round(120 / ((performance.now() - airFirstAt) / 1000));
    setAirNote(tl('Sensör: {hz} Hz', { hz }));
    report('air-rate', { hz });
  }
  if (!airPointing || !airMode) return;
  if (performance.now() - airTouchAt < AIR_DELAY_MS) {
    air.reset(); // bekleme süresince başlangıç yönelimi güncel tutulur
    return;
  }
  const o = air.update(e.alpha, e.beta, e.gamma, e.timeStamp || performance.now());
  if (o && (o.dx || o.dy)) {
    sendInput(T.AIR, o.dx, o.dy, evTime(e));
    // Halkadaki nokta telefonun gittiği yönü gösterir (görsel geri bildirim; hesaba katılmaz)
    airDot.x = Math.max(-26, Math.min(26, airDot.x * 0.72 + o.dx * 1.1));
    airDot.y = Math.max(-26, Math.min(26, airDot.y * 0.72 + o.dy * 1.1));
    $('airDot').style.transform = `translate(${airDot.x}px, ${airDot.y}px)`;
  }
}

function airTouchStart() {
  if (!airMode) return;
  airPointing = true;
  airTouchAt = performance.now();
  air.reset();
  $('pad').classList.add('pointing');
}
function airTouchEnd() {
  if (!airPointing) return;
  airPointing = false;
  air.reset();
  airDot.x = airDot.y = 0;
  $('airDot').style.transform = '';
  $('pad').classList.remove('pointing');
}

export async function setAirMode(on) {
  if (on && !(await ensureAirSensors())) on = false;
  // Loaded after the permission prompt so that the prompt still runs inside the tap
  if (on && !air) {
    try {
      const { AirMouse } = await import('/air.js');
      air ??= new AirMouse(1);
      air.setSens(Number(settings.airSens));
    } catch (e) {
      console.warn(`air.js: ${e}`);
      on = false;
    }
  }
  airMode = on;
  $('pad').classList.toggle('air', on);
  for (const b of document.querySelectorAll('#padMode [data-v]')) b.classList.toggle('on', b.dataset.v === (on ? 'air' : 'touch'));
  if (!on) airTouchEnd();
  else report('air-on', { events: airEvents, hasPermissionApi: typeof DeviceOrientationEvent?.requestPermission === 'function' });
}
for (const b of document.querySelectorAll('#padMode [data-v]')) {
  b.addEventListener('click', () => {
    haptic();
    setAirMode(b.dataset.v === 'air'); // dokunuş olayının içinde çağrılır: iOS izin penceresi için gerekli
  });
}
document.addEventListener('visibilitychange', () => document.hidden && airTouchEnd());

// ============================================================ touchpad
const pad = $('pad');
const pts = new Map(); // pointerId → {x, y, sx, sy}
const SLOP_PX = 10;
const TAP_MS = 250;
const DOUBLE_TAP_MS = 300;
let gestureStart = 0;
let maxPts = 0;
let moved = false;
let dragPending = false;
let dragging = false;
let lastTap = { t: -1e9, x: 0, y: 0 };
let swipe3 = { x: 0, y: 0 }; // 3 parmak hareketinin toplamı (piksel)
let pinch = { start: 0, base: 0, active: false, mid: null }; // 2 parmak açma/kapama (yakınlaştırma)
const PINCH_STEP = 1.12; // her %12'lik mesafe değişimi bir tekerlek adımı

// ---- ivmeli kaydırma: parmaklar kalkınca kaydırma iPhone'daki gibi yavaşlayarak sürer
const scrollSamples = []; // son 2 parmak kaydırma adımları {t, dx, dy} (mm)
const INERTIA_WINDOW_MS = 80;
const INERTIA_DECAY_PER_MS = 0.995; // iOS'taki "normal" yavaşlama hızına yakın
const INERTIA_MIN_SPEED = 0.01; // mm/ms
let inertiaFrame = 0;

function stopInertia() {
  if (inertiaFrame) cancelAnimationFrame(inertiaFrame);
  inertiaFrame = 0;
}

function startInertia(endTime) {
  const recent = scrollSamples.filter((s) => endTime - s.t <= INERTIA_WINDOW_MS);
  scrollSamples.length = 0;
  if (recent.length < 2) return false;
  const span = Math.max(endTime - recent[0].t, 16);
  let vx = recent.reduce((a, s) => a + s.dx, 0) / span;
  let vy = recent.reduce((a, s) => a + s.dy, 0) / span;
  if (Math.hypot(vx, vy) < INERTIA_MIN_SPEED * 5) return false; // yavaş bırakıldıysa atalet yok
  let last = performance.now();
  const step = (nowT) => {
    const dt = Math.min(nowT - last, 50);
    last = nowT;
    const decay = Math.pow(INERTIA_DECAY_PER_MS, dt);
    vx *= decay;
    vy *= decay;
    if (Math.hypot(vx, vy) < INERTIA_MIN_SPEED) {
      inertiaFrame = 0;
      sendState();
      return;
    }
    sendInput(T.SCROLL, vx * dt, vy * dt, now());
    inertiaFrame = requestAnimationFrame(step);
  };
  inertiaFrame = requestAnimationFrame(step);
  return true;
}

// ---- 2 parmak açma/kapama: Ctrl + tekerlek. Parmaklar arası mesafe değişimi, ortak hareketten belirgin büyükse yakınlaştırma sayılır
function pinchStep() {
  const [a, b] = [...pts.values()];
  if (!a || !b) return false;
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (!pinch.start) {
    pinch = { start: dist, base: dist, active: false, mid };
    return false;
  }
  if (!pinch.active) {
    const spread = Math.abs(dist - pinch.start);
    const drift = Math.hypot(mid.x - pinch.mid.x, mid.y - pinch.mid.y);
    if (spread < 14 || spread < drift * 1.2) return false;
    pinch.active = true;
    pinch.base = dist;
    scrollSamples.length = 0; // kaydırma ataleti başlamasın
    return true;
  }
  const ratio = dist / pinch.base;
  const steps = ratio >= PINCH_STEP ? 1 : ratio <= 1 / PINCH_STEP ? -1 : 0;
  if (steps) {
    pinch.base = dist;
    sendJson({ type: 'zoom', steps });
    haptic();
  }
  return true;
}

// ---- 3 parmak: sanal masaüstü, görev görünümü, masaüstünü göster (Windows touchpad hareketleriyle aynı)
const SWIPE3_MIN_PX = 40;
function finishSwipe3() {
  if (tvUi?.isRouted()) return false; // hedef TV ise üç parmak hareketleri bilgisayara gitmesin
  const { x, y } = swipe3;
  if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE3_MIN_PX) return false;
  if (Math.abs(x) > Math.abs(y)) {
    sendJson({ type: 'key', key: x < 0 ? 'right' : 'left', mods: ['ctrl', 'win'] }); // parmak sola → sonraki masaüstü
  } else if (y < 0) {
    sendJson({ type: 'key', key: 'tab', mods: ['win'] }); // yukarı → görev görünümü
  } else {
    sendJson({ type: 'combo', char: 'd', mods: ['win'] }); // aşağı → masaüstünü göster
  }
  haptic();
  return true;
}

function click(bit, t) {
  setButtons(buttons | bit);
  sendState(t);
  setButtons(buttons & ~bit);
  sendState(t);
  haptic();
}

let wakeLock = null;
let wakeLockResult = 'denenmedi';
async function requestWakeLock() {
  if (!('wakeLock' in navigator)) {
    wakeLockResult = 'api yok';
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLockResult = 'ok';
  } catch (e) {
    wakeLockResult = `hata: ${e.name}`;
  }
}

// H3: ekranı sonsuza kadar açık tutma — ayardaki süre boyunca dokunulmazsa Wake Lock bırakılır,
// iPhone kendi otomatik kilit süresiyle kararır. Tekrar dokununca yeniden alınır.
let lastActivity = performance.now();
function onActivity() {
  lastActivity = performance.now();
  if (firstTouchReported && (!wakeLock || wakeLock.released)) requestWakeLock();
}
document.addEventListener('pointerdown', onActivity, { capture: true, passive: true });
document.addEventListener('keydown', onActivity, true);
setInterval(() => {
  if (settings.screenMin === 'always' || !wakeLock || wakeLock.released) return;
  if (performance.now() - lastActivity > Number(settings.screenMin) * 60_000) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}, 15_000);

// Back in the app: take the Wake Lock again (reconnecting is in net.js)
document.addEventListener('visibilitychange', () => {
  if (!identity || document.visibilityState === 'hidden') return;
  if (wakeLock?.released !== false && firstTouchReported) requestWakeLock();
});

let firstTouchReported = false;
async function onFirstTouch() {
  if (firstTouchReported) return;
  firstTouchReported = true;
  pad.classList.add('used');
  try { localStorage.setItem('padHinted', '1'); } catch {}
  await requestWakeLock();
  report('first-touch', { wakeLockResult, fps });
}

// Aynı hareketler hem ana touchpad'de hem klavye ekranındaki küçük touchpad'de çalışır
// Dokunuş geri bildirimi: parmağın değdiği yerde dalga, parmağı izleyen yumuşak ışık
function touchFx(el, e) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  const ripple = document.createElement('i');
  ripple.className = 'ripple';
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  el.append(ripple);
}
function moveGlow(el, e) {
  const g = el === pad ? $('fingerGlow') : null;
  if (!g) return;
  const r = el.getBoundingClientRect();
  g.style.transform = `translate3d(${e.clientX - r.left - 70}px, ${e.clientY - r.top - 70}px, 0)`;
}
export function bindPad(el) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    stopInertia(); // dokununca kayan sayfa durur
    if (pts.size === 1) {
      gestureStart = e.timeStamp;
      maxPts = 1;
      moved = false;
      swipe3 = { x: 0, y: 0 };
      pinch = { start: 0, base: 0, active: false, mid: null };
      scrollSamples.length = 0;
      dragPending = e.timeStamp - lastTap.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
      if (el === pad && airMode) {
        airTouchStart();
        // Hava modunda çift dokun + tut = sürükle: parmak hareket etmez, imleci telefon sürer; tuş hemen basılır
        if (dragPending) {
          dragging = true;
          setButtons(buttons | 1);
          sendState(evTime(e));
        }
      }
    } else {
      maxPts = Math.max(maxPts, pts.size);
      if (el === pad) airTouchEnd(); // ikinci parmak = kaydırma hareketi: işaret etme durur
    }
    el.classList.add('active');
    onFirstTouch();
    touchFx(el, e);
  });

  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    moveGlow(el, e);
    const evs = e.getCoalescedEvents?.() ?? [];
    let dx = 0;
    let dy = 0;
    for (const ev of evs.length ? evs : [e]) {
      dx += ev.clientX - p.x;
      dy += ev.clientY - p.y;
      p.x = ev.clientX;
      p.y = ev.clientY;
    }
    if (!dx && !dy) return;
    if (!moved && Math.hypot(p.x - p.sx, p.y - p.sy) > SLOP_PX) moved = true;

    if (el === pad && airMode && pts.size === 1 && maxPts === 1) {
      // hava modunda tek parmak imleci SÜRMEZ (telefon sürer)
    } else if (pts.size === 1 && maxPts === 1) {
      if (dragPending && moved && !dragging) {
        dragging = true;
        setButtons(buttons | 1);
      }
      sendInput(T.MOVE, dx * MM_PER_PX * settings.sens, dy * MM_PER_PX * settings.sens, evTime(e));
    } else if (pts.size === 2 && maxPts === 2 && settings.pinch && !tvUi?.isRouted() && pinchStep()) {
      // yakınlaştırma işlendi; kaydırma gönderilmez
    } else if (pts.size === 2 && maxPts === 2) {
      // her parmak toplam hareketin yarısını katkılar → ortalama
      const k = MM_PER_PX * settings.scroll * (settings.natural ? 1 : -1);
      const sx = (dx / 2) * k;
      const sy = (dy / 2) * k;
      sendInput(T.SCROLL, sx, sy, evTime(e));
      scrollSamples.push({ t: e.timeStamp, dx: sx, dy: sy });
      if (scrollSamples.length > 64) scrollSamples.shift();
    } else if (maxPts === 3) {
      swipe3.x += dx / 3;
      swipe3.y += dy / 3;
    }
  });

  const endPointer = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return;
    el.classList.remove('active');
    if (el === pad) airTouchEnd();
    const dur = e.timeStamp - gestureStart;
    const t = evTime(e);
    if (dragging) {
      dragging = false;
      setButtons(buttons & ~1);
      sendState(t);
    } else if (!moved && dur < (el === pad && airMode ? AIR_TAP_MS : TAP_MS) + (maxPts > 1 ? 80 : 0)) {
      if (maxPts === 1) {
        click(1, t);
        lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      } else if (maxPts === 2) {
        click(2, t);
      } else if (maxPts === 3) {
        click(4, t); // orta tık
      }
    } else if (maxPts === 3) {
      finishSwipe3();
    } else if (!(maxPts === 2 && startInertia(e.timeStamp))) {
      sendState(t); // kaydırma birikimini sıfırla
    }
  };
  el.addEventListener('pointerup', endPointer);
  el.addEventListener('pointercancel', endPointer);
}
bindPad(pad);

// Alt butonlar: basılı tutulabilir (bir parmak butonda, diğeri touchpad'de = sürükle)
for (const el of document.querySelectorAll('.mb')) {
  const bit = Number(el.dataset.bit);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.classList.add('down');
    setButtons(buttons | bit);
    sendState(evTime(e));
    haptic();
    onFirstTouch();
  });
  const up = (e) => {
    if (!el.classList.contains('down')) return;
    el.classList.remove('down');
    setButtons(buttons & ~bit);
    sendState(evTime(e));
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

$('padHelp').onclick = () => openSheet('padHelpSheet');

// Fare tuşları: Enter / Boşluk ile basılır (harici klavye, Anahtar Denetimi)
for (const el of document.querySelectorAll('.mb')) {
  const bit = Number(el.dataset.bit);
  el.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
    e.preventDefault();
    el.classList.add('down');
    setButtons(buttons | bit);
    sendState(now());
  });
  el.addEventListener('keyup', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    el.classList.remove('down');
    setButtons(buttons & ~bit);
    sendState(now());
  });
}
// Touchpad klavyeyle: oklar imleci oynatır (Shift = hızlı), Enter sol tık, Shift+Enter sağ tık
for (const el of [$('pad'), $('miniPad')]) {
  el.addEventListener('keydown', (e) => {
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (dir) {
      e.preventDefault();
      const step = e.shiftKey ? 120 : 24;
      sendInput(T.AIR, dir[0] * step, dir[1] * step, now());
    } else if (e.key === 'Enter' && !e.repeat) {
      e.preventDefault();
      click(e.shiftKey ? 2 : 1, now());
    }
  });
}
// İmleç yön düğmeleri (Ayarlar › Erişilebilirlik): dokunuşla basılı tutunca tekrarlar; VoiceOver etkinleştirmesi (click) tek adım atar
let nudgeByPointer = false;
for (const b of document.querySelectorAll('#nudge .nb')) {
  const [dx, dy] = b.dataset.d.split(',').map(Number);
  const step = () => sendInput(T.AIR, dx * 22, dy * 22, now());
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    nudgeByPointer = true;
    b.setPointerCapture(e.pointerId);
    b.classList.add('down');
    haptic();
    withRepeat(step);
  });
  const up = () => {
    b.classList.remove('down');
    stopRepeat();
  };
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('click', () => {
    if (!nudgeByPointer) step(); // dokunuşsuz etkinleştirme (VoiceOver / klavye)
    nudgeByPointer = false;
  });
}

// Touchpad ipucu yalnızca ilk kullanıma kadar görünür
try { if (localStorage.getItem('padHinted')) $('pad').classList.add('used'); } catch {}
