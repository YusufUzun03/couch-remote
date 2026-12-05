// Share tab: screenshot, clipboard (both ways), file upload.
import { t as tl } from '/i18n.js';
import { $, haptic, hapticOk, toast } from '/util.js';
import { sendJson, connected, onMsg } from '/net.js';
import { openSheet } from '/sheets.js';

// ---- ekran görüntüsü
let shotMonitor = null; // null = tüm ekranlar
let shotBlob = null;
let shotUrl = '';
function requestShot(monitor = shotMonitor) {
  shotMonitor = monitor;
  if (!sendJson({ type: 'screenshot', ...(monitor === null ? {} : { monitor }) })) {
    $('shotLoad').hidden = false;
    $('shotLoad').textContent = tl('Bilgisayara bağlı değil');
    return;
  }
  $('shotLoad').hidden = false;
  $('shotLoad').textContent = tl('Ekran alınıyor…');
  $('shotRefresh').disabled = true;
}
function renderShotMonitors(count) {
  const box = $('shotMons');
  box.hidden = count < 2;
  if (count < 2) return;
  const items = [[tl('Tüm ekranlar'), null], ...Array.from({ length: count }, (_, i) => [tl('Ekran {n}', { n: i + 1 }), i])];
  box.replaceChildren(
    ...items.map(([label, idx]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.classList.toggle('on', idx === shotMonitor);
      b.onclick = () => {
        haptic();
        requestShot(idx);
      };
      return b;
    }),
  );
}
export function onShot(m) {
  $('shotRefresh').disabled = false;
  renderShotMonitors(m.monitors ?? 1);
  if (m.error || !m.jpeg) {
    $('shotLoad').hidden = false;
    $('shotLoad').textContent = m.error || tl('Ekran alınamadı');
    return;
  }
  const bin = atob(m.jpeg);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  shotBlob = new Blob([bytes], { type: 'image/jpeg' });
  if (shotUrl) URL.revokeObjectURL(shotUrl);
  shotUrl = URL.createObjectURL(shotBlob);
  const img = $('shotImg');
  img.src = shotUrl;
  img.hidden = false;
  $('shotLoad').hidden = true;
  $('shotShare').disabled = false;
}
$('openClip').onclick = () => { haptic(); openSheet('clipSheet'); };
$('openFile').onclick = () => { haptic(); openSheet('fileSheet'); };
$('shotOpen').onclick = () => {
  haptic();
  $('shotView').hidden = false;
  $('shotImg').hidden = true;
  $('shotShare').disabled = true;
  $('shotBox').classList.remove('zoom');
  requestShot(null);
};
$('shotClose').onclick = () => {
  $('shotView').hidden = true;
  $('shotImg').removeAttribute('src');
  if (shotUrl) URL.revokeObjectURL(shotUrl);
  shotUrl = '';
  shotBlob = null;
};
$('shotRefresh').onclick = () => {
  haptic();
  requestShot();
};
$('shotImg').onclick = () => $('shotBox').classList.toggle('zoom');
$('shotShare').onclick = async () => {
  if (!shotBlob) return;
  haptic();
  const file = new File([shotBlob], `ekran-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`, { type: 'image/jpeg' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else toast(tl('Görüntüye uzun basıp "Fotoğraflara Kaydet"i seç'));
  } catch {
    // paylaşım iptal edildi
  }
};

// ============================================================ aktar: pano
// Geçmiş: son 10 metin (gönderilen/alınan), yalnızca bu telefonda tutulur; "Temizle" siler.
let hist = [];
try {
  hist = JSON.parse(localStorage.getItem('clipHist') || '[]').filter((h) => typeof h?.t === 'string').slice(0, 10);
} catch {
  // bozuk kayıt
}
function ago(at) {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return tl('şimdi');
  if (m < 60) return tl('{n} dk önce', { n: m });
  if (m < 1440) return tl('{n} sa önce', { n: Math.floor(m / 60) });
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
function renderPcClip() {
  const last = hist.find((h) => h.d === 'in');
  $('pcClipText').textContent = last ? last.t : tl("Henüz alınmadı. Kopyala'ya basınca PC panosu alınır.");
  $('pcClipText').classList.toggle('empty', !last);
}
$('pcClipCopy').onclick = () => clipFromPc();
function renderHist() {
  renderPcClip();
  $('clipHistBox').hidden = !hist.length;
  $('clipHist').replaceChildren(
    ...hist.map((h) => {
      const li = document.createElement('li');
      li.className = 'hist-row';
      const main = document.createElement('button');
      main.className = 'hist-main';
      const text = document.createElement('span');
      text.className = 'hist-text';
      text.append(Object.assign(document.createElement('b'), { textContent: h.t }), Object.assign(document.createElement('small'), { textContent: `${h.d === 'in' ? tl('PC → Telefon') : tl('Telefon → PC')} · ${ago(h.at)}` }));
      main.append(text);
      main.onclick = async () => {
        haptic();
        try {
          await navigator.clipboard.writeText(h.t);
          toast(tl('Telefona kopyalandı'));
        } catch {
          $('clipText').value = h.t; // Safari izin vermezse kutuya koy
          toast(tl('Metin kutuya kondu, oradan kopyalayabilirsin'));
        }
      };
      const send = document.createElement('button');
      send.className = 'hist-send';
      send.setAttribute('aria-label', tl('PC panosuna gönder'));
      send.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-upload"/></svg>';
      send.onclick = () => {
        if (sendJson({ type: 'clipboard-set', text: h.t })) { haptic(); addHist(h.t, 'out'); } else toast(tl('Bilgisayara bağlı değil'));
      };
      li.append(main, send);
      return li;
    }),
  );
}
function addHist(t, d) {
  if (!t || !t.trim() || t.length > 1000) return; // uzun metin (ör. büyük yapıştırma) tutulmaz
  hist = [{ t, d, at: Date.now() }, ...hist.filter((h) => h.t !== t)].slice(0, 10);
  try {
    localStorage.setItem('clipHist', JSON.stringify(hist));
  } catch {
    // depolama kapalı
  }
  renderHist();
}
$('clipHistClear').onclick = () => {
  haptic();
  hist = [];
  try {
    localStorage.removeItem('clipHist');
  } catch {
    // depolama kapalı
  }
  renderHist();
};
renderHist();

let clipWaiter = null;
async function clipFromPc() {
  if (!connected) return toast(tl('Bilgisayara bağlı değil'));
  haptic();
  const textPromise = new Promise((resolve, reject) => {
    clipWaiter = { resolve, reject };
    setTimeout(() => reject(new Error('zaman aşımı')), 5000);
  });
  sendJson({ type: 'clipboard-get' });
  textPromise.then((t) => addHist(t, 'in'), () => {});
  try {
    // Safari: panoya yazma dokunma anında başlatılmalı; metin sonradan gelen bir söz (promise) olarak verilir
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': textPromise.then((t) => new Blob([t], { type: 'text/plain' })) })]);
    } else {
      await navigator.clipboard.writeText(await textPromise);
    }
    toast(tl('PC panosu telefona kopyalandı'));
  } catch {
    try {
      $('clipText').value = await textPromise;
      toast(tl('Metin kutuya kondu, oradan kopyalayabilirsin'));
    } catch (e) {
      toast(e.message === 'zaman aşımı' ? tl('Pano alınamadı') : e.message);
    }
  }
}
function onClipboard(m) {
  if (!clipWaiter) return;
  if (m.error) clipWaiter.reject(new Error(m.error));
  else clipWaiter.resolve(m.text || '');
  clipWaiter = null;
}
async function clipFromPhone() {
  haptic();
  try {
    const t = await navigator.clipboard.readText();
    if (!t) return toast(tl('Telefonun panosu boş'));
    if (sendJson({ type: 'clipboard-set', text: t })) addHist(t, 'out');
    else toast(tl('Bilgisayara bağlı değil'));
  } catch {
    toast(tl('Pano okunamadı; metni kutuya yapıştır'));
  }
}
function sendClipText(paste) {
  const t = $('clipText').value;
  if (!t) return toast(tl('Önce bir metin yaz veya yapıştır'));
  if (sendJson({ type: 'clipboard-set', text: t, paste })) {
    haptic();
    addHist(t, 'out');
  } else toast(tl('Bilgisayara bağlı değil'));
}
// Yön seçici: Telefon → PC (yaz/yapıştır, gönder) veya PC → Telefon (PC panosunu al)
let clipDir = 'toPc';
function renderClipDir() {
  for (const b of document.querySelectorAll('#clipDir [data-v]')) b.classList.toggle('on', b.dataset.v === clipDir);
  $('clipMain').textContent = clipDir === 'toPc' ? tl('PC panosuna gönder') : tl("PC'nin panosunu al");
  $('clipText').hidden = clipDir !== 'toPc';
  $('clipTextPaste').hidden = clipDir !== 'toPc';
}
for (const b of document.querySelectorAll('#clipDir [data-v]')) b.onclick = () => { clipDir = b.dataset.v; haptic(); renderClipDir(); };
$('clipMain').onclick = () => {
  if (clipDir === 'toPhone') return clipFromPc();
  if ($('clipText').value) return sendClipText(false);
  return clipFromPhone(); // kutu boşsa telefonun panosu gönderilir
};
renderClipDir();
$('clipTextPaste').onclick = () => sendClipText(true);
function onClipboardSet(m) {
  toast(m.ok ? (m.paste ? tl('Gönderildi ve yapıştırıldı') : tl('PC panosuna kopyalandı')) : tl('Pano ayarlanamadı'));
}

// ============================================================ aktar: dosya gönderme
// Son aktarılanlar: gönderilen son 5 dosyanın adı ve boyutu, yalnızca bu telefonda tutulur
let recentFiles = [];
try {
  recentFiles = JSON.parse(localStorage.getItem('recentFiles') || '[]').filter((f) => typeof f?.n === 'string').slice(0, 5);
} catch {
  // bozuk kayıt
}
function renderRecentFiles() {
  $('recentFilesBox').hidden = !recentFiles.length;
  $('recentFiles').replaceChildren(
    ...recentFiles.map((f) => {
      const li = document.createElement('li');
      li.className = 'rf-row';
      li.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-upload"/></svg><span><b></b><small></small></span><svg class="ic rf-ok" aria-hidden="true"><use href="#i-check"/></svg>';
      li.querySelector('b').textContent = f.n;
      li.querySelector('small').textContent = `${fmtBytes(f.s)} · ${ago(f.at)}`;
      return li;
    }),
  );
}
function addRecentFile(n, s) {
  recentFiles = [{ n, s, at: Date.now() }, ...recentFiles].slice(0, 5);
  try {
    localStorage.setItem('recentFiles', JSON.stringify(recentFiles));
  } catch {
    // depolama kapalı
  }
  renderRecentFiles();
}
let uploadToken = null;
let tokenAt = 0;
const tokenWaiters = [];
function getUploadToken() {
  if (uploadToken && performance.now() - tokenAt < 8 * 60_000) return Promise.resolve(uploadToken);
  return new Promise((resolve, reject) => {
    tokenWaiters.push({ resolve, reject });
    if (tokenWaiters.length === 1 && !sendJson({ type: 'upload-token' })) {
      tokenWaiters.splice(0).forEach((w) => w.reject(new Error('bağlı değil')));
    }
    setTimeout(() => {
      const i = tokenWaiters.findIndex((w) => w.resolve === resolve);
      if (i >= 0) tokenWaiters.splice(i, 1)[0].reject(new Error('zaman aşımı'));
    }, 5000);
  });
}
function onUploadToken(m) {
  uploadToken = m.token;
  tokenAt = performance.now();
  tokenWaiters.splice(0).forEach((w) => w.resolve(m.token));
}
const fmtBytes = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function uploadOne(file, token) {
  return new Promise((resolve) => {
    const li = document.createElement('li');
    const name = document.createElement('div');
    name.className = 'up-name';
    name.textContent = file.name;
    const bar = document.createElement('div');
    bar.className = 'up-bar';
    const fill = document.createElement('i');
    bar.append(fill);
    const state = document.createElement('div');
    state.className = 'up-state';
    state.textContent = tl('Gönderiliyor…');
    li.append(name, bar, state);
    const list = $('uploads');
    list.hidden = false;
    list.prepend(li);
    while (list.children.length > 10) list.lastChild.remove();

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('X-Upload-Token', token);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      fill.style.width = `${(e.loaded / e.total) * 100}%`;
      state.textContent = `${fmtBytes(e.loaded)} / ${fmtBytes(e.total)}`;
    };
    xhr.onload = () => {
      if (xhr.status === 200) {
        const r = JSON.parse(xhr.responseText);
        li.classList.add('done');
        fill.style.width = '100%';
        state.textContent = tl('Kaydedildi: {name}', { name: r.name });
        hapticOk();
        addRecentFile(r.name, file.size);
      } else {
        li.classList.add('fail');
        if (xhr.status === 401) uploadToken = null;
        state.textContent = xhr.status === 413 ? tl('Dosya çok büyük (en fazla 2 GB)') : tl('Gönderilemedi');
      }
      resolve();
    };
    xhr.onerror = () => {
      li.classList.add('fail');
      state.textContent = tl('Bağlantı kesildi');
      resolve();
    };
    xhr.send(file);
  });
}
renderRecentFiles();
$('filePick').addEventListener('change', async () => {
  const files = [...$('filePick').files];
  $('filePick').value = '';
  if (!files.length) return;
  let token;
  try {
    token = await getUploadToken();
  } catch {
    return toast(tl('Bilgisayara bağlı değil'));
  }
  for (const f of files) await uploadOne(f, token);
  haptic();
});
$('openUploads').onclick = () => (sendJson({ type: 'open-uploads' }) ? toast(tl('Klasör bilgisayarda açıldı')) : toast(tl('Bilgisayara bağlı değil')));

onMsg('screenshot', onShot);
onMsg('clipboard', onClipboard);
onMsg('clipboard-set', onClipboardSet);
onMsg('upload-token', onUploadToken);
