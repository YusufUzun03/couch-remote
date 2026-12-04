// Tabs and views; page shell: viewport size under the iPhone keyboard, page zoom/scroll lock.
import { $, haptic, settings, views } from '/util.js';
import { tvUi } from '/net.js';
import { typer } from '/kbd.js';

// iPhone klavyesi açılınca görünür alan küçülür: arayüzü ona göre boyutlandır
if (window.visualViewport) {
  const fitViewport = () => {
    const h = Math.round(visualViewport.height);
    // Sayfa yüklenirken / arka plandayken yükseklik geçici olarak 0 okunabilir: o zaman tam ekrana dön
    if (h > 100) document.documentElement.style.setProperty('--vvh', `${h}px`);
    else document.documentElement.style.removeProperty('--vvh');
    window.scrollTo(0, 0); // iOS odaklanınca sayfayı kaydırabiliyor
  };
  visualViewport.addEventListener('resize', fitViewport);
  window.addEventListener('orientationchange', () => setTimeout(fitViewport, 300));
  document.addEventListener('visibilitychange', fitViewport);
  fitViewport();
}

// Safari'nin yakınlaştırma / sayfa kaydırma hareketlerini engelle
document.addEventListener('gesturestart', (e) => {
  if (!$('main').hidden) e.preventDefault(); // kontrol yüzeyinde sayfa yakınlaşmasın; rehber ve PIN sayfalarında yakınlaştırma serbest
});
// Kaydırılabilir alanlar (kumanda ekranı, yazı kutusu, tuş şeridi) hariç sayfa kaymasın
document.addEventListener('touchmove', (e) => {
  if (!$('main').hidden && !e.target.closest('#v-remote, #v-apps, #v-share, #typer, #clipText, .keys.scroll, .sheet, .shot-box')) e.preventDefault();
}, { passive: false });

// ============================================================ sekmeler
// Called on every view change (remote: now playing, apps: list and windows); registered by feature modules
const viewHooks = [];
export const onViewChange = (fn) => viewHooks.push(fn);

export let currentViewName = null;
export function showView(name) {
  // Yeni ekran, sekme sırasına göre sağdan veya soldan süzülür
  const order = Object.keys(views);
  const dir = currentViewName && currentViewName !== name ? Math.sign(order.indexOf(name) - order.indexOf(currentViewName)) : 0;
  $('main').style.setProperty('--dx', `${dir * 26}px`);
  currentViewName = name;
  if (tvUi) tvUi.onView();
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  for (const fn of viewHooks) fn(name);
  for (const b of document.querySelectorAll('#tabs button')) {
    b.classList.toggle('on', b.dataset.view === name);
    b.setAttribute('aria-current', b.dataset.view === name ? 'page' : 'false');
  }
  try {
    localStorage.setItem('view', name);
  } catch {
    // özel sekme / depolama kapalı: sorun değil
  }
}
// Temporary keyboard entry until the keyboard drawer replaces the tab
$('kbdBtn').addEventListener('click', () => {
  haptic();
  showView('kbd');
  if (settings.kbdMode === 'text') typer.focus();
});
for (const b of document.querySelectorAll('#tabs button')) {
  b.addEventListener('click', () => {
    haptic();
    showView(b.dataset.view);
    // Metin çubuğu modunda klavye sekmesine geçince iOS klavyesini aç (dokunma olayı içinde olmalı)
    if (b.dataset.view === 'kbd' && settings.kbdMode === 'text') typer.focus();
  });
}
