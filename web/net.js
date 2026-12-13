// Connection: pairing (key, PIN), WSS, WebRTC data channel, input packets, latency, startup (init).
// Feature modules receive server events through onMsg(type, fn); this module imports none of them (no cycles).
import { t as tl } from '/i18n.js';
import { $, now, settings, toast, haptic, show } from '/util.js';

const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || navigator.userAgent.includes('CouchRemoteApp');
const params = new URLSearchParams(location.search);
const startCode = params.get('c');
const startHref = location.href;

// ============================================================ iOS deney raporu (Faz 0)
export const exp = { startHref, codeInStartUrl: !!startCode };

function features() {
  return {
    ua: navigator.userAgent,
    // iOS 26 kullanıcı ajanında işletim sistemi sürümü 18_x olarak dondurulmuş; gerçek sürüm Safari 'Version/' alanında
    iosVersion: navigator.userAgent.match(/Version\/(\d+(?:\.\d+)*)/)?.[1] ?? null,
    standalone,
    navigatorStandalone: navigator.standalone,
    secureContext: isSecureContext,
    wakeLockApi: 'wakeLock' in navigator,
    serviceWorkerApi: 'serviceWorker' in navigator,
    swControlled: !!navigator.serviceWorker?.controller,
    clipboardWrite: !!navigator.clipboard?.writeText,
    clipboardRead: !!navigator.clipboard?.readText,
    coalescedEvents: typeof PointerEvent !== 'undefined' && 'getCoalescedEvents' in PointerEvent.prototype,
    subtleCrypto: !!crypto.subtle,
    deviceMotionPermissionApi: typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function',
    speechRecognition: 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window,
    inputSwitch: 'switch' in HTMLInputElement.prototype,
    vibrate: 'vibrate' in navigator,
    maxTouchPoints: navigator.maxTouchPoints,
    dpr: devicePixelRatio,
    screen: `${screen.width}x${screen.height}`,
  };
}

// Tanılama raporu sadece eşleşmiş ve doğrulanmış bağlantı üzerinden gider (bağlanana kadar bekletilir)
const pendingReports = [];
export function report(phase, extra = {}) {
  const r = { type: 'report', phase, ...features(), ...exp, ...extra };
  if (connected && sendJson(r)) return;
  pendingReports.push(r);
  if (pendingReports.length > 5) pendingReports.shift();
}

function measureFps() {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start < 1000) requestAnimationFrame(tick);
      else resolve(Math.round((frames * 1000) / (performance.now() - start)));
    };
    requestAnimationFrame(tick);
  });
}

// ============================================================ kimlik (cihaz anahtarı)
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };

function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('couch', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function kv(mode, key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const store = db.transaction('kv', mode === 'get' ? 'readonly' : 'readwrite').objectStore('kv');
    const r = mode === 'get' ? store.get(key) : mode === 'set' ? store.put(value, key) : store.delete(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function loadIdentity() {
  try {
    const v = await kv('get', 'identity');
    if (v?.privateKey) return v;
  } catch (e) {
    exp.idbReadError = String(e);
  }
  try {
    const saved = JSON.parse(localStorage.getItem('identity') ?? 'null');
    if (saved) {
      saved.privateKey = await crypto.subtle.importKey('jwk', saved.privateJwk, ALG, false, ['sign']);
      return saved;
    }
  } catch (e) {
    exp.lsReadError = String(e);
  }
  return null;
}

export async function forgetIdentity() {
  try { await kv('delete', 'identity'); } catch {}
  localStorage.removeItem('identity');
}

// Tercih: dışa aktarılamayan özel anahtar, IndexedDB'de. Olmazsa: JWK olarak localStorage.
async function createKeys() {
  try {
    const kp = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify']);
    await kv('set', 'probe', kp.privateKey);
    await kv('delete', 'probe');
    return { kp, mode: 'idb-nonextractable' };
  } catch (e) {
    exp.nonExtractableError = String(e);
  }
  const kp = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  return { kp, mode: 'localstorage-jwk' };
}

async function pair(secret) {
  const { kp, mode } = await createKeys();
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const r = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...secret, publicKeyJwk, keyMode: mode, name: /iPad/.test(navigator.userAgent) ? 'iPad' : 'iPhone' }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.message ?? tl('Eşleşme başarısız')), { code: body.error });
  const identity = { deviceId: body.deviceId, mode };
  if (mode === 'idb-nonextractable') {
    await kv('set', 'identity', { ...identity, privateKey: kp.privateKey });
  } else {
    localStorage.setItem('identity', JSON.stringify({ ...identity, privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey) }));
  }
  exp.keyMode = mode;
  return { ...identity, privateKey: kp.privateKey };
}

// ============================================================ yardımcılar
const b64e = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ============================================================ bağlantı
export let identity = null;
let ws = null;
export let connected = false;
let retry = 0;
let retryTimer = null;

const inBuf = new ArrayBuffer(20);
const inView = new DataView(inBuf);
const pingBuf = new ArrayBuffer(12);
const pingView = new DataView(pingBuf);
const offBuf = new ArrayBuffer(20);
const offView = new DataView(offBuf);
let seq = 0;
export let buttons = 0; // pressed mouse buttons (bit mask); pad.js changes it with setButtons
export const setButtons = (v) => (buttons = v);
let lastSend = 0;

export const T = { MOVE: 1, SCROLL: 2, STATE: 3, AIR: 4, PING: 0x10, PONG: 0x11, OFFSET: 0x12 };

// Server events: type → handler. The 'ok' handler runs inside the core connect step, where the apps refresh used to be
const handlers = new Map();
export const onMsg = (type, fn) => handlers.set(type, fn);
// Demo mode (demo.js): a local fake PC answers sendJson and feeds events through emit; no socket is ever opened
let demo = null;
export const setDemo = (fn) => (demo = fn);
export const emit = (m) => handlers.get(m.type)?.(m);

export let tvUi = null; // set by app.js once tv.js is loaded
export const setTvUi = (ui) => (tvUi = ui);
export let pcConn = { state: '', text: '' };
export function setConn(stateName, text) {
  pcConn = { state: stateName, text };
  if (tvUi) tvUi.refresh();
  else {
    // tv.js not loaded (no TV in use): the top bar update its refresh() makes for the PC
    $('dot').className = stateName;
    $('conn').textContent = text;
    $('devBtn').setAttribute('aria-label', tl('Cihaz seç') + ': ' + text);
  }
}

// Bağlantı koptuğunda ekranı kapatmadan ince şerit; denetimler soluklaşır
function showBanner(on) {
  $('connBanner').hidden = !on;
  document.body.classList.toggle('offline', on);
}
$('connRetry').onclick = () => {
  retry = 0;
  connect();
};

export function connect() {
  clearTimeout(retryTimer);
  if (demo || (ws && ws.readyState <= 1)) return;
  setConn('', tl('Bağlanıyor…'));
  ws = new WebSocket(`wss://${location.host}/ws`);
  ws.binaryType = 'arraybuffer';

  ws.onmessage = async (ev) => {
    if (typeof ev.data === 'string') {
      const m = JSON.parse(ev.data);
      if (m.type === 'challenge') {
        const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, identity.privateKey, b64d(m.nonce));
        ws.send(JSON.stringify({ type: 'auth', deviceId: identity.deviceId, sig: b64e(sig) }));
      } else if (m.type === 'ok') {
        connected = true;
        retry = 0;
        $('offline').hidden = true;
        showBanner(false);
        setConn('ok', m.name || m.host);
        // The page carries the version it was served with; a stale cached shell or an older PC program differs from the agent's
        const mine = document.querySelector('meta[name=couch-version]')?.content;
        if (m.version && mine && !mine.startsWith('%') && mine !== m.version) toast(tl('Sürüm uyuşmazlığı: PC {pc}, uygulama {app}', { pc: m.version, app: mine }));
        handlers.get('ok')?.(m); // apps.js: refresh the list if the Apps view is open
        pingBurst();
        if (settings.rtc) startRtc();
        for (const r of pendingReports.splice(0)) sendJson(r);
      } else if (m.type === 'unknown-device' || m.type === 'revoked') {
        try { localStorage.setItem('unregistered', '1'); } catch {}
        // Eşleşme bilgisayardan kaldırıldı: bu telefondaki anahtarı da sil, eşleşme ekranına dön
        await forgetIdentity();
        // A fresh QR code arrived with this launch: retry once with it instead of dropping to the PIN screen
        let again = null;
        try { again = sessionStorage.getItem('pairCode'); sessionStorage.removeItem('pairCode'); } catch {}
        if (again) { try { localStorage.removeItem('unregistered'); } catch {} }
        location.replace(again ? `/app?c=${encodeURIComponent(again)}` : '/app');
      } else if (m.type === 'rtc-answer') {
        onRtcAnswer(m);
      } else if (m.type === 'stats') {
        serverStats = m;
        renderHud();
      } else {
        handlers.get(m.type)?.(m); // media, volume, clipboard, apps, TV… (registered by feature modules)
      }
      return;
    }
    const dv = new DataView(ev.data);
    if (dv.getUint8(0) === T.PONG) onPong(dv.getFloat64(4, true), dv.getFloat64(12, true));
  };

  ws.onclose = () => {
    connected = false;
    stopRtc();
    setConn('down', tl('Bağlantı yok'));
    if (document.visibilityState !== 'visible') return;
    retry++;
    showBanner(true);
    if (retry >= 10) $('offline').hidden = false;
    retryTimer = setTimeout(connect, Math.min(250 * 2 ** retry, 3000));
  };
  ws.onerror = () => {};
}

// ============================================================ WebRTC (isteğe bağlı, deneysel)
// Veri kanalı yalnızca hareket/kaydırma içindir. Kurulamazsa ya da koparsa her şey WebSocket'ten sürer.
let pc = null;
let dc = null;
let rtcStatus = ''; // '', 'kuruluyor', 'açık', 'hata: …'
const rtcOpen = () => dc?.readyState === 'open';
function resetLatency(why) {
  rtts.length = 0;
  offsets.length = 0;
  if (connected) ws.send(JSON.stringify({ type: 'stats-reset' }));
  if (why) rtcStatus = why;
  renderHud();
}
export function stopRtc(status = '') {
  const had = pc || dc;
  try { dc?.close(); } catch {}
  try { pc?.close(); } catch {}
  dc = pc = null;
  rtcStatus = status;
  if (had) resetLatency();
  else renderHud();
}
export async function startRtc() {
  if (pc || !connected || typeof RTCPeerConnection === 'undefined') {
    if (typeof RTCPeerConnection === 'undefined') rtcStatus = 'hata: bu tarayıcıda yok';
    return;
  }
  rtcStatus = 'kuruluyor';
  renderHud();
  const mine = (pc = new RTCPeerConnection({ iceServers: [] }));
  try {
    dc = mine.createDataChannel('input', { ordered: false, maxRetransmits: 0 });
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      resetLatency('açık');
      pingBurst();
    };
    dc.onclose = () => { if (pc === mine) stopRtc('koptu, WebSocket kullanılıyor'); };
    dc.onmessage = (ev) => {
      if (typeof ev.data === 'string') return;
      const dv = new DataView(ev.data);
      if (dv.getUint8(0) === T.PONG) onPong(dv.getFloat64(4, true), dv.getFloat64(12, true));
    };
    mine.onconnectionstatechange = () => {
      if (pc === mine && ['failed', 'closed', 'disconnected'].includes(mine.connectionState)) stopRtc('koptu, WebSocket kullanılıyor');
    };
    await mine.setLocalDescription(await mine.createOffer());
    // Yerel adayların toplanmasını bekle (en fazla 1,5 sn): sunucu tek bir adres duyurur, telefonun adayları kendiliğinden bulunur
    await new Promise((res) => {
      if (mine.iceGatheringState === 'complete') return res();
      mine.addEventListener('icegatheringstatechange', () => mine.iceGatheringState === 'complete' && res());
      setTimeout(res, 1500);
    });
    if (pc !== mine || !connected) return;
    ws.send(JSON.stringify({ type: 'rtc-offer', sdp: mine.localDescription.sdp }));
    // Kanal 8 sn içinde açılmazsa vazgeç (güvenlik duvarı UDP'yi engelliyor olabilir)
    setTimeout(() => { if (pc === mine && !rtcOpen()) stopRtc('kurulamadı (UDP engelli olabilir), WebSocket kullanılıyor'); }, 8000);
  } catch (e) {
    if (pc === mine) stopRtc('hata: ' + (e.message || e));
  }
}
async function onRtcAnswer(m) {
  if (!pc) return;
  if (m.error) return stopRtc('hata: ' + m.error);
  try {
    await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
  } catch (e) {
    stopRtc('hata: ' + (e.message || e));
  }
}

export function sendInput(type, a, b, t) {
  if (window.__preview) (window.__sentInput ??= []).push({ type, a, b, buttons }); // önizlemede gönderilecekler incelenebilsin
  if (tvUi && tvUi.input(type, a, b, buttons)) return; // hedef TV ise touchpad/hava faresi TV'yi sürer
  if (!connected) return;
  inView.setUint8(0, type);
  inView.setUint8(1, buttons);
  seq = (seq + 1) & 0xffff;
  inView.setUint16(2, seq, true);
  inView.setFloat32(4, a, true);
  inView.setFloat32(8, b, true);
  inView.setFloat64(12, t, true);
  // Hareket/kaydırma: WebRTC açıksa sırasız UDP kanalından (kaybolan paket bekletmez); düğme durumu her zaman güvenilir WebSocket'ten
  if (type !== T.STATE && rtcOpen()) {
    if (dc.bufferedAmount < 2048) dc.send(inBuf.slice(0));
  } else ws.send(inBuf);
  lastSend = performance.now();
  sentThisSecond++;
  syncHeartbeat();
}
export const sendState = (t = now()) => sendInput(T.STATE, 0, 0, t);

// Heartbeat: PC 300 ms paket görmezse basılı butonları bırakır. Yalnızca bir tuş basılıyken çalışır (boşta zamanlayıcı ve paket yok)
let heartbeatTimer = 0;
function syncHeartbeat() {
  if (!buttons || heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (!buttons) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = 0;
    } else if (connected && performance.now() - lastSend > 90) sendState();
  }, 100);
}

// ============================================================ gecikme ölçümü
// Tek yönlü gecikme saatler senkron olmadığından doğrudan ölçülemez:
// en düşük RTT'li ping'lerden saat farkı tahmin edilir, PC bununla tek yönlü süreyi hesaplar.
const rtts = [];
const offsets = [];
let serverStats = null;
let sentThisSecond = 0;
let sendRate = 0;
export let fps = null;

function ping() {
  if (!connected) return;
  pingView.setUint8(0, T.PING);
  pingView.setFloat64(4, now(), true);
  if (rtcOpen()) dc.send(pingBuf.slice(0));
  else ws.send(pingBuf);
}
function pingBurst() {
  for (let i = 0; i < 8; i++) setTimeout(ping, i * 120);
}
// Gecikme ayrıntıları (HUD) açıksa saniyede bir, değilse 5 sn'de bir (pil ve ağ uyanışı)
function statLoop() {
  const hud = settings.hud;
  if (hud) {
    sendRate = sentThisSecond;
    sentThisSecond = 0;
  }
  if (!document.hidden) ping();
  setTimeout(statLoop, hud ? 1000 : 5000);
}
setTimeout(statLoop, 1000);

function onPong(t0, ts) {
  const t1 = now();
  const rtt = t1 - t0;
  rtts.push(rtt);
  if (rtts.length > 1200) rtts.shift();
  offsets.push({ rtt, off: ts - (t0 + t1) / 2 });
  if (offsets.length > 30) offsets.shift();
  const best = offsets.reduce((a, b) => (b.rtt < a.rtt ? b : a));
  offView.setUint8(0, T.OFFSET);
  offView.setFloat64(4, best.off, true);
  offView.setFloat64(12, best.rtt, true);
  ws.send(offBuf);
  renderHud();
}

function pct(arr, q) {
  if (!arr.length) return '–';
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1);
}

const hl = (s) => tl(s).padEnd(13);
export function renderHud() {
  const owP50 = serverStats?.oneWay?.p50;
  const rttHalf = rtts.length ? Number(pct(rtts, 0.5)) / 2 : null;
  const ms = owP50 ?? rttHalf;
  // F8: Wi-Fi quality word from the same latency numbers (no protocol change)
  const q = ms == null ? '' : ms <= 15 ? 'good' : ms <= 40 ? 'ok' : 'bad';
  $('lat').textContent = connected && ms != null ? `${Math.round(ms)} ms · ${tl(q === 'good' ? 'iyi' : q === 'ok' ? 'orta' : 'zayıf')}` : '';
  $('lat').dataset.q = connected ? q : '';
  const hud = $('hud');
  if (hud.classList.contains('off')) return;
  const ow = serverStats?.oneWay;
  const pr = serverStats?.proc;
  hud.textContent =
    `${hl('RTT')}p50 ${pct(rtts, 0.5)}  p95 ${pct(rtts, 0.95)}  p99 ${pct(rtts, 0.99)}  max ${pct(rtts, 1)} ms (n=${rtts.length})\n` +
    `${hl('Tek yön*')}${ow ? `p50 ${ow.p50}  p95 ${ow.p95}  p99 ${ow.p99}  p99.9 ${ow.p999}  max ${ow.max} ms (n=${ow.n})` : tl('parmağını touchpad\'de gezdir')}\n` +
    `${hl('PC işleme')}${pr ? `p50 ${pr.p50}  p99 ${pr.p99} ms` : '–'}\n` +
    `${hl('Paket/sn')}iPhone ${sendRate} · PC ${serverStats?.rate ?? '–'}   ${tl('Ekran yenileme')} ${fps ?? '…'} Hz\n` +
    `${hl('Aktarım')}${rtcOpen() ? 'WebRTC (UDP)' : 'WebSocket (TCP)'}${settings.rtc && rtcStatus && rtcStatus !== 'açık' ? ' · ' + tl(rtcStatus) : ''}\n` +
    tl("* dokunma anından PC'ye varışa, saat farkı tahminiyle");
}

// Uygulamadan çıkınca: butonları bırak, bağlantıyı kapat. Dönünce: anında yeniden bağlan. (Wake Lock: pad.js)
document.addEventListener('visibilitychange', () => {
  if (!identity) return;
  if (document.visibilityState === 'hidden') {
    buttons = 0;
    if (connected) sendState();
    ws?.close(1000);
  } else {
    retry = 0;
    connect();
  }
});

// Uygulama anında önbellekten açılır; arka planda yeni sürüm gelirse: dokunulmadıysa hemen yenile, yoksa bir sonraki açılışta geçerli olur
let touched = false;
addEventListener('pointerdown', () => (touched = true), { once: true, capture: true });
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type !== 'shell-updated') return;
  if (!touched) location.reload();
  else toast('Güncellendi: yeniden açınca geçerli olur');
});
// Sayfa önbellekten (bfcache) geri gelirse ya da ağ dönerse bekleme: hemen bağlan
addEventListener('pageshow', (e) => { if (e.persisted && identity) { retry = 0; connect(); } });
addEventListener('online', () => { if (identity && !connected) { retry = 0; connect(); } });
$('retryBtn').onclick = () => {
  retry = 0;
  connect();
};

// ============================================================ JSON komutları (klavye, medya)
export function sendJson(obj) {
  if (window.__preview) (window.__sent ??= []).push(obj); // önizlemede gönderilecekler incelenebilsin
  if (obj.type !== 'tv' && tvUi && tvUi.json(obj)) return true; // hedef TV ise klavye TV'ye yazar
  if (demo) return demo(obj);
  if (!connected) return false;
  ws.send(JSON.stringify(obj));
  lastSend = performance.now();
  return true;
}

// ============================================================ PIN ile eşleşme
function showPin(reason) {
  if (reason) $('pinReason').textContent = reason;
  show('pin');
  $('pinInput').focus();
}
// PIN kutuları: gerçek alan görünmez bir katman; rakamlar kutularda gösterilir, 6. rakamda otomatik gönderilir
function renderPinBoxes() {
  const v = $('pinInput').value.replace(/\D/g, '').slice(0, 6);
  if ($('pinInput').value !== v) $('pinInput').value = v;
  [...$('pinBoxes').querySelectorAll('i')].forEach((el, i) => {
    el.textContent = v[i] ?? '';
    el.classList.toggle('on', i === Math.min(v.length, 5) && document.activeElement === $('pinInput'));
    el.classList.toggle('filled', i < v.length);
  });
  return v;
}
$('pinInput').addEventListener('input', () => {
  const v = renderPinBoxes();
  if (v.length === 6) {
    haptic();
    $('pinBtn').click();
  } else {
    $('pinErr').textContent = '';
  }
});
$('pinInput').addEventListener('focus', renderPinBoxes);
$('pinInput').addEventListener('blur', renderPinBoxes);
$('pinBoxes').addEventListener('pointerdown', () => $('pinInput').focus());

let pinBusy = false;
$('pinBtn').onclick = async () => {
  if (pinBusy) return;
  const pin = $('pinInput').value.trim();
  if (!/^\d{6}$/.test(pin)) {
    $('pinErr').textContent = tl('6 haneli PIN gir.');
    shakePin();
    return;
  }
  $('pinErr').textContent = '';
  pinBusy = true;
  $('pinBtn').disabled = true;
  try {
    identity = await pair({ pin });
    exp.pairedVia = 'pin';
    $('pinBoxes').classList.add('ok');
    report('paired', { pairedVia: 'pin' });
    startApp();
  } catch (e) {
    $('pinErr').textContent = tl(e.message);
    shakePin();
    $('pinInput').value = '';
    renderPinBoxes();
  } finally {
    pinBusy = false;
    $('pinBtn').disabled = false;
  }
};
function shakePin() {
  const b = $('pinBoxes');
  b.classList.remove('shake');
  void b.offsetWidth; // animasyonu yeniden başlat
  b.classList.add('shake');
}

// ============================================================ açılış
// Eşleşme kodunun ömrünü uzatır (kayan süre). Kod geçersizse sessizce yok sayılır.
function touchPairing() {
  if (!startCode) return;
  fetch('/api/pair/touch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: startCode }) }).catch(() => {});
}

// start (from app.js) shows the main screen and connects; also called after PIN pairing
let startApp = null;
export async function init(start) {
  startApp = start;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((e) => (exp.swError = String(e)));
  }
  measureFps().then((v) => {
    fps = v;
    renderHud();
  });

  if (!standalone) {
    show('guide');
    report('safari');
    // Kullanıcı bu sayfadayken eşleşme kodunun süresi dolmasın (Faz 0 dersi)
    touchPairing();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && touchPairing());
    return;
  }

  if (startCode) { try { sessionStorage.setItem('pairCode', startCode); } catch {} }
  identity = await loadIdentity();
  // The iOS shell forwards console output to its Connection log, so a failed pairing can be diagnosed on the phone.
  console.log(`pairing: saved identity=${!!identity}, code in address=${!!startCode}`);
  if (identity) {
    exp.pairedVia = 'kayıtlı anahtar';
  } else if (startCode) {
    try {
      identity = await pair({ code: startCode });
      exp.pairedVia = 'start_url kodu';
      try { sessionStorage.removeItem('pairCode'); } catch {}
      toast(tl('Eşleşme tamam ✓'));
    } catch (e) {
      exp.pairError = `${e.code ?? ''} ${e.message}`;
      console.warn(`pairing with the code failed: ${e.code ?? 'no-code'} ${e.name}: ${e.message}`);
      showPin(e.code === 'expired' ? tl('Eşleşme kodunun süresi dolmuş. PC\'deki yönetim sayfasında görünen PIN\'i gir.') : undefined);
    }
  } else {
    let unreg = false;
    try { unreg = localStorage.getItem('unregistered') === '1'; localStorage.removeItem('unregistered'); } catch {}
    showPin(unreg
      ? tl('Bu telefon bilgisayarda kayıtlı görünmüyor (bilgisayarın ayarları sıfırlanmış olabilir). Bilgisayardaki yönetim sayfasında görünen PIN ile yeniden bağlan.')
      : tl('Bu ana ekran uygulamasına eşleşme kodu ulaşmadı. PC\'deki yönetim sayfasında görünen PIN\'i gir.'));
  }
  // Kod bir kez kullanıldı; adres çubuğunda kalmasın
  if (startCode) history.replaceState(null, '', '/app');

  report('standalone-launch');
  if (identity) startApp();
}
