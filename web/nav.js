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

// 'kbd' is the keyboard drawer: the touchpad view stays shown and the drawer (views.kbd) opens under it.
// currentViewName stays 'kbd' while it is open, so TV routing (tv.js) and remote.js keep their meaning.
export let currentViewName = null;
const baseView = (name) => (name === 'kbd' ? 'pad' : name);
export function showView(name) {
  const kbd = name === 'kbd';
  const base = baseView(name);
  // Yeni ekran, sekme sırasına göre sağdan veya soldan süzülür
  const order = Object.keys(views);
  const prev = currentViewName && baseView(currentViewName);
  const dir = prev && prev !== base ? Math.sign(order.indexOf(base) - order.indexOf(prev)) : 0;
  $('main').style.setProperty('--dx', `${dir * 26}px`);
  currentViewName = name;
  if (tvUi) tvUi.onView();
  for (const [k, el] of Object.entries(views)) el.hidden = k === 'kbd' ? !kbd : k !== base;
  document.body.classList.toggle('kbd-on', kbd);
  $('kbdBtn').classList.toggle('on', kbd);
  $('kbdBtn').setAttribute('aria-expanded', String(kbd));
  if (!kbd) typer.blur(); // iOS klavyesi çekmeceyle birlikte kapansın
  for (const fn of viewHooks) fn(name);
  for (const b of document.querySelectorAll('#tabs button')) {
    b.classList.toggle('on', b.dataset.view === base);
    b.setAttribute('aria-current', b.dataset.view === base ? 'page' : 'false');
  }
  try {
    localStorage.setItem('view', base);
  } catch {
    // özel sekme / depolama kapalı: sorun değil
  }
}
$('kbdBtn').addEventListener('click', () => {
  haptic();
  const open = currentViewName !== 'kbd';
  showView(open ? 'kbd' : 'pad');
  // Yazı modunda iOS klavyesini aç (dokunma olayı içinde olmalı)
  if (open && settings.kbdMode === 'text') typer.focus();
});
for (const b of document.querySelectorAll('#tabs button')) {
  b.addEventListener('click', () => {
    haptic();
    showView(b.dataset.view);
  });
}
