// Bottom sheets (open, close, drag down to close, focus) and the confirm dialog.
import { t as tl } from '/i18n.js';
import { $, haptic } from '/util.js';

// ============================================================ alttan açılan paneller
let sheetCloseTimer = 0;
function resetSheet(s) {
  s.classList.remove('closing', 'dragging');
  s.style.transform = '';
  s.style.transition = '';
}
function showSheet(id) {
  clearTimeout(sheetCloseTimer);
  for (const s of document.querySelectorAll('.sheet')) {
    resetSheet(s);
    if (s.id !== id) s.hidden = true;
  }
  const bd = $('backdrop');
  bd.classList.remove('closing');
  bd.style.opacity = '';
  bd.style.transition = '';
  bd.hidden = false;
  const sh = $(id);
  sh.hidden = false;
  // Kaydırılabilir paneller dikey kaydırmayı kendisi yönetir; sığanlar her yerinden aşağı çekilip kapatılabilir
  sh.style.touchAction = sh.scrollHeight > sh.clientHeight + 1 ? 'pan-y' : 'none';
  haptic();
}
// fromDrag: parmakla çekilip bırakıldı (panel olduğu yerden kayarak çıkar)
function hideSheets(fromDrag = false) {
  const open = [...document.querySelectorAll('.sheet')].filter((s) => !s.hidden);
  const bd = $('backdrop');
  if (!open.length) {
    bd.hidden = true;
    return;
  }
  clearTimeout(sheetCloseTimer);
  for (const s of open) {
    if (fromDrag) {
      s.classList.remove('dragging');
      s.style.transition = 'transform 0.3s var(--ease-sheet)';
      s.style.transform = 'translateY(105%)';
    } else {
      s.classList.add('closing');
    }
  }
  if (fromDrag) {
    bd.style.transition = 'opacity 0.3s var(--ease)';
    bd.style.opacity = '0';
  } else {
    bd.classList.add('closing');
  }
  sheetCloseTimer = setTimeout(() => {
    for (const s of open) {
      s.hidden = true;
      resetSheet(s);
    }
    bd.hidden = true;
    bd.classList.remove('closing');
    bd.style.opacity = '';
    bd.style.transition = '';
  }, 300);
}
$('backdrop').onclick = () => closeSheets();

// Panel parmakla aşağı çekilince kapanır (hızlı fırlatma da); yetmezse yay gibi yerine döner.
// Kaydırılabilir panellerde sadece üst başlık (tutamaç + başlık) çekilir, içerik kaydırmayı bozmaz.
for (const sheet of document.querySelectorAll('.sheet')) {
  let drag = null;
  sheet.addEventListener('pointerdown', (e) => {
    const scrollable = sheet.scrollHeight > sheet.clientHeight + 1;
    const onHeader = !!e.target.closest('.grabber, h3');
    if (scrollable && !onHeader) return;
    if (e.target.closest('input, button, textarea, a, select')) return;
    drag = { y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0, id: e.pointerId, moved: false };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      if (dy < 0) {
        drag = null; // yukarı çekme: panel hareket etmez
        return;
      }
      drag.moved = true;
      sheet.setPointerCapture(e.pointerId);
      sheet.classList.add('dragging');
    }
    const y = Math.max(0, dy);
    // Panel çekildikçe parmağın altında kalır; üstte hafif direnç yok, altta serbest
    sheet.style.transform = `translateY(${y}px)`;
    $('backdrop').style.opacity = String(Math.max(0, 1 - y / (sheet.clientHeight * 0.9)));
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.v = (e.clientY - drag.lastY) / dt;
    drag.lastY = e.clientY;
    drag.lastT = e.timeStamp;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    const dy = e.clientY - d.y;
    if (dy > 110 || d.v > 0.6) {
      closeSheets(true);
    } else {
      sheet.classList.remove('dragging');
      sheet.style.transition = 'transform 0.5s var(--spring)';
      sheet.style.transform = '';
      $('backdrop').style.transition = 'opacity 0.3s var(--ease)';
      $('backdrop').style.opacity = '';
      setTimeout(() => {
        sheet.style.transition = '';
        $('backdrop').style.transition = '';
      }, 520);
    }
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}

export function confirmDialog(text) {
  return new Promise((resolve) => {
    $('confirmText').textContent = text;
    $('confirm').hidden = false;
    const done = (v) => {
      $('confirm').hidden = true;
      resolve(v);
    };
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
  });
}

// Her panelde sağ üstte "Bitti" (iOS tarzı kapatma)
for (const sh of document.querySelectorAll('.sheet')) {
  const done = document.createElement('button');
  done.className = 'sheet-done';
  done.textContent = tl('Bitti');
  done.addEventListener('click', () => closeSheets());
  sh.prepend(done);
}
// Paneller: iletişim kutusu rolü, başlığa bağlı ad, odak panele alınabilir
for (const sh of document.querySelectorAll('.sheet')) {
  sh.setAttribute('role', 'dialog');
  sh.setAttribute('aria-modal', 'true');
  sh.tabIndex = -1;
  const h = sh.querySelector('h3');
  if (h) {
    h.id ||= `${sh.id}Title`;
    sh.setAttribute('aria-labelledby', h.id);
  }
}

// Odak yönetimi: panel açılınca odak panele, kapanınca açan düğmeye döner; Esc kapatır (harici klavye / Anahtar Denetimi)
let sheetOpener = null;
export function openSheet(id) {
  sheetOpener = document.activeElement;
  showSheet(id);
  $(id).focus({ preventScroll: true });
}
export function closeSheets(fromDrag) {
  hideSheets(fromDrag);
  if (sheetOpener?.isConnected) sheetOpener.focus({ preventScroll: true });
  sheetOpener = null;
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('confirm').hidden) $('confirmNo').click();
  else if (!$('shotView').hidden) $('shotClose').click();
  else if (!$('backdrop').hidden) closeSheets();
});
