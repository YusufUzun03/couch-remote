// Settings: theme, accent, language, speeds, switches; troubleshooter, first-run tour, Siri shortcuts.
import { t as tl, langPref, setLangPref } from '/i18n.js';
import { $, haptic, toast, settings, saveSettings } from '/util.js';
import { connected, startRtc, stopRtc, renderHud, sendJson, onMsg, forgetIdentity } from '/net.js';
import { kbEl, renderKb, applyKbdMode } from '/kbd.js';
import { air } from '/pad.js';
import { showView } from '/nav.js';
import { openSheet, closeSheets } from '/sheets.js';

const isNight = () => {
  const h = new Date().getHours();
  return h >= 22 || h < 7;
};
// Tema ve vurgu rengi: yatak modu her zaman koyu; "otomatik" telefonun sistem temasını izler
const lightQuery = matchMedia('(prefers-color-scheme: light)');
function applyTheme(bed) {
  let mode = settings.theme === 'auto' ? (lightQuery.matches ? 'light' : 'dark') : settings.theme === 'light' ? 'light' : 'dark';
  if (bed) mode = 'dark';
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.dataset.theme = mode; // styles.css accepts both selectors; keep them in step
  root.dataset.accent = settings.accent || 'blue';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'light' ? '#f2f2f7' : '#000000');
  $('themePrevNote').textContent = tl('Şu an: {t}', { t: tl(mode === 'light' ? 'Açık' : 'Koyu') });
  for (const b of document.querySelectorAll('#setTheme [data-v]')) b.classList.toggle('on', b.dataset.v === settings.theme);
  for (const b of document.querySelectorAll('#setAccent [data-v]')) {
    b.classList.toggle('on', b.dataset.v === (settings.accent || 'blue'));
    b.setAttribute('aria-pressed', String(b.dataset.v === (settings.accent || 'blue')));
  }
}
lightQuery.addEventListener?.('change', () => applySettings());
export function applySettings() {
  const bed = settings.bed || (settings.bedAuto && isNight());
  document.body.classList.toggle('bed', bed);
  applyTheme(bed);
  document.body.classList.toggle('lefty', settings.lefty);
  $('hud').classList.toggle('off', !settings.hud);
  for (const b of document.querySelectorAll('#setScreen [data-v]')) b.classList.toggle('on', b.dataset.v === settings.screenMin);
  $('setFullscreen').checked = settings.autoFullscreen;
  $('setAutoRemote').checked = settings.autoRemote;
  $('setSens').value = settings.sens;
  $('setSensOut').textContent = `${Number(settings.sens).toFixed(1)}×`;
  for (const b of document.querySelectorAll('#setKbLayout [data-v]')) b.classList.toggle('on', b.dataset.v === settings.kbLayout);
  if (kbEl.dataset.kb !== settings.kbLayout) renderKb(); // düzen değişti: klavye yeniden çizilir
  for (const b of document.querySelectorAll('#setLang [data-v]')) b.classList.toggle('on', b.dataset.v === langPref());
  $('nudge').hidden = !settings.nudge;
  $('setNudge').checked = settings.nudge;
  $('setAirSens').value = settings.airSens;
  $('setAirSensOut').textContent = `${Number(settings.airSens).toFixed(1)}×`;
  air?.setSens(Number(settings.airSens)); // not loaded yet: pad.js applies it on load
  $('setScroll').value = settings.scroll;
  $('setScrollOut').textContent = `${Number(settings.scroll).toFixed(1)}×`;
  $('setNatural').checked = settings.natural;
  $('setLefty').checked = settings.lefty;
  $('setPinch').checked = settings.pinch;
  $('setBed').checked = settings.bed;
  $('setBedAuto').checked = settings.bedAuto;
  $('setHaptics').checked = settings.haptics;
  $('setHud').checked = settings.hud;
  $('setRtc').checked = settings.rtc;
  if (connected) (settings.rtc ? startRtc : stopRtc)();
  $('sumLook').textContent = tl({ auto: 'Otomatik', dark: 'Koyu', light: 'Açık' }[settings.theme] || 'Otomatik');
  $('sumKb').textContent = settings.kbLayout === 'us' ? 'English (US)' : tl('Türkçe Q');
  applyKbdMode(false);
  renderHud();
}
const bindSetting = (id, key, parse) =>
  $(id).addEventListener('input', () => {
    settings[key] = parse($(id));
    saveSettings();
    applySettings();
  });
bindSetting('setSens', 'sens', (el) => Number(el.value));
bindSetting('setScroll', 'scroll', (el) => Number(el.value));
bindSetting('setAirSens', 'airSens', (el) => Number(el.value));
for (const b of document.querySelectorAll('#setKbLayout [data-v]')) {
  b.onclick = () => {
    settings.kbLayout = b.dataset.v;
    saveSettings();
    applySettings();
    haptic();
  };
}
// Dil değişince sayfa yeniden yüklenir (tüm metinler yeni dilde kurulur)
for (const b of document.querySelectorAll('#setLang [data-v]')) {
  b.onclick = () => {
    haptic();
    setLangPref(b.dataset.v);
    location.reload();
  };
}
for (const b of document.querySelectorAll('#setTheme [data-v]')) {
  b.onclick = () => {
    settings.theme = b.dataset.v;
    saveSettings();
    applySettings();
    haptic();
  };
}
for (const b of document.querySelectorAll('#setAccent [data-v]')) {
  b.onclick = () => {
    settings.accent = b.dataset.v;
    saveSettings();
    applySettings();
    haptic();
  };
}
for (const b of document.querySelectorAll('#setScreen [data-v]')) {
  b.onclick = () => {
    settings.screenMin = b.dataset.v;
    saveSettings();
    applySettings();
    haptic();
  };
}
for (const [id, key] of [['setNatural', 'natural'], ['setLefty', 'lefty'], ['setBed', 'bed'], ['setBedAuto', 'bedAuto'], ['setHaptics', 'haptics'], ['setHud', 'hud'], ['setRtc', 'rtc'], ['setFullscreen', 'autoFullscreen'], ['setAutoRemote', 'autoRemote'], ['setNudge', 'nudge'], ['setPinch', 'pinch']]) {
  $(id).addEventListener('change', () => {
    settings[key] = $(id).checked;
    saveSettings();
    applySettings();
    haptic();
  });
}
setInterval(applySettings, 60_000); // "akşamları otomatik" için
$('aboutLine').textContent = tl('CouchRemote · ayarlar bu telefonda saklanır');

// Bağlantı sorun giderici: kurulum sayfasını aç / bu telefondaki eşleşmeyi sıfırla
$('openFix').onclick = () => { closeSheets(); openSheet('fixSheet'); };

// ============================================================ ilk açılış turu
const tab = (v) => `#tabs button[data-view="${v}"]`;
const TOUR = [
  { title: 'Hoş geldin!', text: 'Selam! Telefonun artık bilgisayarının kumandası. Gel, nerede ne var 30 saniyede göstereyim.' },
  { target: tab('pad'), before: () => showView('pad'), title: 'Touchpad', text: 'Parmağınla gez, imleç peşinden gelsin. Dokun: tıkla. İki parmakla kaydır: sayfa kayar. İki parmakla dokun: sağ tık.' },
  { target: '#kbdBtn', before: () => showView('pad'), title: 'Klavye', text: 'Telefonla bilgisayara yaz. Ctrl, Alt, Win ve ok tuşları şeridi de burada, kısayollar parmağının ucunda.' },
  { target: tab('remote'), before: () => showView('remote'), title: 'Kumanda', text: "Film mi açıyorsun? Oynat, duraklat, sesi ayarla. Netflix ve YouTube gibi servislere tek dokunuşla geç. TV'ni de buradan yönetebilirsin." },
  { target: tab('apps'), before: () => showView('apps'), title: 'Uygulamalar', text: 'Bilgisayardaki uygulama ve oyunları aç, açık pencereler arasında geç. Kanepeden kalkmana gerek yok.' },
  { target: tab('share'), before: () => showView('share'), title: 'Aktar', text: 'Panoyu ve dosyaları telefon ile bilgisayar arasında gönder.' },
  { target: '#devBtn', before: () => showView('pad'), title: 'Cihaz seç', text: "Buradan bilgisayar ile eklediğin TV'ler arasında geçiş yaparsın." },
  { target: '#settingsBtn', title: 'Ayarlar', text: 'Tema, hassasiyet, güç menüsü ve Siri kestirmeleri burada. Turu da buradan yeniden açabilirsin.' },
  { title: 'Hazırsın!', text: "Hepsi bu, iyi eğlenceler! Takılırsan Ayarlar'dan turu yeniden başlatabilirsin." },
];
// tour.js (and the mascot) load only when the tour starts
export function startTour() {
  closeSheets();
  import('/tour.js').then(({ runTour }) => runTour({ steps: TOUR, tl, onEnd: () => { try { localStorage.setItem('tourDone', '1'); } catch {} showView('pad'); } }));
}
$('openTour').onclick = () => setTimeout(startTour, 280);
export function maybeTour(fresh) {
  let done = false;
  try { done = localStorage.getItem('tourDone') === '1'; } catch {}
  if (fresh && !done) setTimeout(startTour, 900);
}
$('offFix').onclick = () => { $('offline').hidden = true; openSheet('fixSheet'); };
$('fixSetup').onclick = () => { location.href = `http://${location.hostname}:47800/setup`; };
$('fixReset').onclick = async () => {
  if (!confirm(tl('Bu telefondaki eşleşme silinecek; PIN ile yeniden bağlanman gerekecek. Devam edilsin mi?'))) return;
  await forgetIdentity();
  location.replace('/app');
};

// ---- Siri ve Kestirmeler kurulum ekranı: jeton ve adresler tek dokunuşla kopyalanır
const SIRI_EXAMPLES = { volume: '?v=30', launch: '?v=netflix', search: '?app=youtube&v=lofi', timer: '?v=30' };
let siriInfo = null;
async function copyText(text, okMsg) {
  haptic();
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast(tl('Kopyalanamadı'));
  }
}
function renderSiri() {
  const box = $('siriActions');
  box.textContent = '';
  for (const a of siriInfo.actions) {
    const url = `${siriInfo.base}/${a.id}${SIRI_EXAMPLES[a.id] ?? ''}`;
    const row = document.createElement('button');
    row.className = 'set-row link';
    const label = document.createElement('span');
    label.textContent = a.about;
    const small = document.createElement('small');
    small.textContent = SIRI_EXAMPLES[a.id] ? `${a.id}${SIRI_EXAMPLES[a.id]}` : a.id;
    label.append(small);
    row.append(label);
    row.insertAdjacentHTML('beforeend', '<svg class="ic sm"><use href="#i-clipboard"/></svg>');
    row.onclick = () => copyText(url, tl('Adres kopyalandı'));
    box.append(row);
  }
}
$('openSiri').onclick = () => {
  closeSheets();
  openSheet('siriSheet');
  if (!siriInfo && !sendJson({ type: 'shortcut-info' })) toast(tl('Bilgisayara bağlı değil'));
  else if (siriInfo) renderSiri();
};
$('siriCopyToken').onclick = () => (siriInfo ? copyText(`Bearer ${siriInfo.token}`, tl('Jeton başlığı kopyalandı')) : toast(tl('Bilgi yükleniyor…')));

// Sub-pages: push navigation inside the sheet (root list -> page, back button returns)
function showPage(name) {
  let title = 'Ayarlar';
  for (const p of document.querySelectorAll('#settingsSheet .st-page')) {
    p.hidden = p.dataset.page !== name;
    if (!p.hidden && p.dataset.title) title = p.dataset.title;
  }
  $('setBack').hidden = name === 'root';
  $('setTitle').textContent = tl(title);
  $('settingsSheet').scrollTop = 0;
}
for (const b of document.querySelectorAll('#settingsSheet [data-go]')) b.onclick = () => { haptic(); showPage(b.dataset.go); };
$('setBack').onclick = () => { haptic(); showPage('root'); };
$('settingsBtn').onclick = () => { showPage('root'); openSheet('settingsSheet'); };

export function onSiri(m) {
  siriInfo = m;
  renderSiri();
}
onMsg('shortcut-info', onSiri);
