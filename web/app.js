// CouchRemote iPhone web app: entry point. Waits for the i18n dictionary, translates the static HTML, then loads the
// feature modules and wires them. The modules call tl() while they evaluate, so they are imported only after `ready`
// (dynamic import instead of top-level await, for the iOS shell).
//   util: shared helpers and settings store   net: pairing, WSS, WebRTC, input packets, latency, init
//   nav: tabs and page shell                    sheets: bottom sheets, confirm dialog
//   pad: touchpad, mouse buttons, air mouse     kbd: on-screen keyboard and text bar
//   remote: PC remote, media, volume, mixer     apps: launcher and open windows
//   share: screenshot, clipboard, file upload   power: power menu and sleep timer
//   settings: settings, troubleshooter, first-run tour, Siri shortcuts
// Loaded on first need: tv.js (TV remote and device picker, see loadTv), tour.js + mascot.js (startTour), air.js (setAirMode),
// demo.js (demo mode from the pairing screen).
// Globals: only window.__preview on /preview (design preview hooks; sent messages collect in __sent and __sentInput).
import { ready, translateDom, t as tl } from '/i18n.js';

// Açılış animasyonu (splash): oturumda bir kez; /preview, azaltılmış hareket ve tekrar açılışta atlanır
{
  const sp = document.getElementById('splash');
  let seen = false;
  try { seen = !!sessionStorage.getItem('splash'); sessionStorage.setItem('splash', '1'); } catch {}
  if (location.pathname === '/preview' || seen || matchMedia('(prefers-reduced-motion: reduce)').matches) sp.remove();
  else sp.addEventListener('animationend', (e) => { if (e.target === sp) sp.remove(); });
}

ready
  .then(() => {
    translateDom(); // statik HTML'i çevir
    return Promise.all([
      import('/util.js'), import('/net.js'), import('/nav.js'), import('/sheets.js'), import('/pad.js'), import('/kbd.js'),
      import('/remote.js'), import('/apps.js'), import('/share.js'), import('/power.js'), import('/settings.js'),
    ]);
  })
  .then(([util, net, nav, sheets, pad, , remote, apps, share, power, settings]) => {
    const { $ } = util;

    function start() {
      util.show('main');
      // Start screen follows the device: a TV opens the remote, the PC opens the last tab
      let saved = 'pad';
      let tgt = 'pc';
      try { saved = localStorage.getItem('view') || 'pad'; tgt = localStorage.getItem('target') || 'pc'; } catch {}
      nav.showView(tgt !== 'pc' ? 'remote' : util.views[saved] ? saved : 'pad');
      net.renderHud();
      net.connect();
      settings.maybeTour(net.exp.pairedVia !== 'kayıtlı anahtar');
    }

    // ============================================================ TV (tv.js, loaded on first need)
    // Needed when the saved target is a TV, when the PC reports at least one TV, or on a tap on a TV control.
    let tvLoad = null;
    const loadTv = () =>
      (tvLoad ??= import('/tv.js')
        .then(({ initTv }) => {
          const ui = initTv({ $, sendJson: net.sendJson, toast: util.toast, haptic: util.haptic, tl, openSheet: sheets.openSheet, closeSheets: () => sheets.closeSheets(), pressFeedback: util.pressFeedback, showView: nav.showView, getView: () => nav.currentViewName, getPc: () => net.pcConn, bindClickpad: util.bindClickpad });
          net.setTvUi(ui);
          ui.refresh();
          return ui;
        })
        .catch((e) => {
          tvLoad = null;
          console.warn(`tv.js: ${e}`);
          return null;
        }));
    const withTv = (fn) => (net.tvUi ? fn(net.tvUi) : loadTv().then((ui) => ui && fn(ui)));
    net.onMsg('tvs', (m) => { if (tvLoad || m.tvs?.length) withTv((ui) => ui.onTvs(m)); }); // empty list and no tv.js: nothing to show
    net.onMsg('tv-add', (m) => withTv((ui) => ui.onAdd(m)));
    net.onMsg('tv-scan', (m) => withTv((ui) => ui.onScan(m)));
    // Until tv.js is loaded these taps load it and replay the tap to the handlers it installs
    for (const el of [$('devBtn'), $('openTv'), $('rSegTv'), ...document.querySelectorAll('[data-scene]')]) {
      el.addEventListener('click', () => { if (!net.tvUi) loadTv().then((ui) => ui && el.click()); });
    }

    settings.applySettings();
    // Pairing screen: demo mode (demo.js) for App Review, no PC needed
    $('demoBtn').onclick = () => import('/demo.js').then((d) => d.startDemo()).catch((e) => console.warn(`demo.js: ${e}`));
    // Yönetim sayfasındaki tasarım önizlemesi (sadece PC'de, /preview) için ekranlara erişim
    if (location.pathname === '/preview') {
      window.__preview = {
        onGameArt: apps.onGameArt, get air() { return pad.air; }, setAirMode: pad.setAirMode, onShot: share.onShot, onApps: apps.onApps,
        onMixer: remote.onMixer, onAudioDevices: remote.onAudioDevices, onSiri: settings.onSiri, show: util.show, showView: nav.showView,
        onMedia: remote.onMedia, onVolume: remote.onVolume, onContext: remote.onContext, onTimer: power.onTimer, openSheet: sheets.openSheet,
        startTour: settings.startTour, get tv() { return net.tvUi; }, loadTv, setConn: net.setConn, onWindows: apps.onWindows,
      };
    } else if (new URLSearchParams(location.search).has('demo')) $('demoBtn').click(); // iOS shell: bundled copy opened straight in demo mode
    else net.init(start);

    let target = 'pc';
    try { target = localStorage.getItem('target') || 'pc'; } catch {}
    if (target !== 'pc') loadTv(); // last target was a TV: touchpad and keyboard input must reach it
    else net.setConn(net.pcConn.state, net.pcConn.text); // the top bar refresh tv.js would do for the PC

    // ============================================================ erişilebilirlik
    // Süs simgeleri ekran okuyucudan gizlenir; düğmelerin adı metinlerinden / aria-label'dan gelir
    for (const s of document.querySelectorAll('svg.ic')) {
      s.setAttribute('aria-hidden', 'true');
      s.setAttribute('focusable', 'false');
    }
    // Ayar kaydırıcılarının adı satır başlığından
    for (const r of document.querySelectorAll('.set-row input[type=range]')) {
      const label = r.closest('.set-row')?.querySelector('span');
      if (label && !r.getAttribute('aria-label')) r.setAttribute('aria-label', (label.firstChild?.textContent || label.textContent).trim());
    }
    $('keyPop')?.setAttribute('aria-hidden', 'true');

    // Seçili durum ekran okuyucuya bildirilir: segment düğmeleri, çipler, değiştirici tuşlar, sessiz
    const PRESSABLE = '.seg button, .chip-btn, .sk.mod, .kk.shift, #muteBtn';
    const isPressed = (el) => (el.id === 'muteBtn' ? el.classList.contains('muted') : el.classList.contains('on'));
    const syncPressed = (el) => el.setAttribute('aria-pressed', String(isPressed(el)));
    document.querySelectorAll(PRESSABLE).forEach(syncPressed);
    new MutationObserver((records) => {
      for (const m of records) {
        if (m.type === 'attributes') {
          if (m.target.matches?.(PRESSABLE)) syncPressed(m.target);
        } else {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.matches?.(PRESSABLE)) syncPressed(n);
            n.querySelectorAll?.(PRESSABLE).forEach(syncPressed);
          }
        }
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
    for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-current', b.classList.contains('on') ? 'page' : 'false');
  });
