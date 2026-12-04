// Power menu (screen off, lock, sleep…) and sleep timer.
import { t as tl } from '/i18n.js';
import { $, haptic, toast, pressFeedback } from '/util.js';
import { sendJson, onMsg } from '/net.js';
import { openSheet, closeSheets, confirmDialog } from '/sheets.js';

$('openPower').onclick = () => {
  closeSheets();
  openSheet('powerSheet');
};

$('timerPill').onclick = () => openSheet('powerSheet');

// Top-bar power menu (F1: one tap to lock / sleep)
const pmenu = $('pmenu');
export function closePmenu() {
  pmenu.hidden = true;
  $('pmenuScrim').hidden = true;
  $('powerBtn').setAttribute('aria-expanded', 'false');
}
$('powerBtn').onclick = () => {
  haptic();
  if (!pmenu.hidden) return closePmenu();
  closeSheets();
  pmenu.hidden = false;
  $('pmenuScrim').hidden = false;
  $('powerBtn').setAttribute('aria-expanded', 'true');
};
$('pmenuScrim').onclick = closePmenu;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pmenu.hidden) closePmenu(); });
$('pmTimer').onclick = $('pmScenes').onclick = () => {
  closePmenu();
  openSheet('powerSheet');
};

// ============================================================ güç menüsü
const POWER_TOAST = { screenoff: tl('Ekran kapatıldı'), lock: tl('Bilgisayar kilitlendi'), sleep: tl('Bilgisayar uyutuluyor'), restart: tl('Yeniden başlatılıyor'), shutdown: tl('Bilgisayar kapatılıyor') };
for (const b of document.querySelectorAll('[data-power]')) {
  pressFeedback(b);
  b.onclick = async () => {
    const action = b.dataset.power;
    let confirm = false;
    closePmenu();
    if (b.dataset.confirm) {
      if (!(await confirmDialog(b.dataset.confirm))) return;
      confirm = true;
    }
    if (!sendJson({ type: 'power', action, confirm })) {
      toast(tl('Bilgisayara bağlı değil'));
      return;
    }
    toast(POWER_TOAST[action]);
    closeSheets();
  };
}

// ============================================================ uyku zamanlayıcısı
let timerMin = 30;
let timerAction = 'stop';
let timerState = { active: false };
let timerAt = 0;
for (const b of document.querySelectorAll('#timerMinutes [data-min]')) {
  b.onclick = () => {
    timerMin = Number(b.dataset.min);
    for (const x of document.querySelectorAll('#timerMinutes [data-min]')) x.classList.toggle('on', x === b);
    haptic();
  };
}
for (const b of document.querySelectorAll('#timerAction [data-action]')) {
  b.onclick = () => {
    timerAction = b.dataset.action;
    for (const x of document.querySelectorAll('#timerAction [data-action]')) x.classList.toggle('on', x === b);
    haptic();
  };
}
$('timerStart').onclick = () => {
  if (!sendJson({ type: 'timer', minutes: timerMin, action: timerAction })) return toast(tl('Bilgisayara bağlı değil'));
  haptic();
  closeSheets();
  toast(tl('Zamanlayıcı kuruldu: {min} dk', { min: timerMin }));
};
$('timerCancel').onclick = () => {
  if (sendJson({ type: 'timer', cancel: true })) {
    haptic();
    toast(tl('Zamanlayıcı iptal edildi'));
  }
};
const TIMER_WHAT = { stop: tl('sonra medya durur, ekran kapanır'), sleep: tl('sonra bilgisayar uyur'), shutdown: tl('sonra bilgisayar kapanır') };
function fmtTimer(sec) {
  sec = Math.ceil(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s2 = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s2}` : `${m}:${s2}`;
}
export function onTimer(m) {
  timerState = m;
  timerAt = performance.now();
  if (m.fired) toast(tl('Uyku zamanlayıcısı doldu'));
  renderTimer();
}
let timerTick = 0;
function renderTimer() {
  const on = !!timerState.active;
  if (on && !timerTick) timerTick = setInterval(renderTimer, 1000);
  else if (!on && timerTick) {
    clearInterval(timerTick);
    timerTick = 0;
  }
  $('timerActive').hidden = !on;
  $('timerSetup').hidden = on;
  $('timerPill').hidden = !on;
  if (!on) return;
  const left = Math.max(0, (timerState.remaining ?? 0) - (performance.now() - timerAt) / 1000);
  const txt = fmtTimer(left);
  $('timerLeft').textContent = txt;
  $('timerPill').querySelector('span').textContent = txt;
  $('timerWhat').textContent = TIMER_WHAT[timerState.action] ?? '';
}

onMsg('timer', onTimer);
