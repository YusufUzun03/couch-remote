// Demo mode (App Review): the whole app without a PC. Started from the pairing screen (app.js, #demoBtn).
// A small fake PC lives in this page: sendJson hands every message to answer(), which updates made-up state and
// replies through the same event handlers a real PC would reach. No socket, WebRTC or fetch is opened and no
// pairing key is created; "Demoyu bitir" in Settings reloads the page, which returns to the pairing screen.
import { t as tl } from '/i18n.js';
import { $, show, toast } from '/util.js';
import { setDemo, emit, setConn } from '/net.js';
import { showView } from '/nav.js';
import { maybeTour } from '/settings.js';

// Flat placeholder pictures drawn on the phone (CSP allows data: and blob: images)
function picture(w, h, draw, type = 'image/png') {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'));
  return c.toDataURL(type, 0.8);
}
const cover = () => picture(240, 240, (g) => {
  g.fillStyle = '#0a84ff';
  g.fillRect(0, 0, 240, 240);
  g.fillStyle = '#fff';
  g.font = '600 120px -apple-system, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('♪', 120, 128);
});
const screenJpeg = () => picture(1280, 720, (g) => {
  g.fillStyle = '#1c2533';
  g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#2c2c2e';
  g.fillRect(120, 90, 620, 400);
  g.fillStyle = '#3a3a3c';
  g.fillRect(560, 200, 600, 380);
  g.fillStyle = '#111';
  g.fillRect(0, 672, 1280, 48);
  g.fillStyle = '#fff';
  g.font = '600 40px -apple-system, system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('CouchRemote demo', 860, 400);
}, 'image/jpeg').split(',')[1];

const CATALOG = [
  { id: 'netflix', name: 'Netflix', color: '#E50914', mark: 'N', search: true, media: true },
  { id: 'youtube', name: 'YouTube', color: '#FF0033', mark: '▶', search: true, media: true },
  { id: 'spotify', name: 'Spotify', color: '#1DB954', mark: 'S', search: true, media: true },
  { id: 'primevideo', name: 'Prime Video', color: '#00A8E1', mark: 'P', search: true, media: true },
  { id: 'disneyplus', name: 'Disney+', color: '#113CCF', mark: 'D+', search: false, media: true },
  { id: 'twitch', name: 'Twitch', color: '#9146FF', mark: 'T', search: true, media: true },
];
const INSTALLED = ['Calculator', 'Discord', 'File Explorer', 'Google Chrome', 'Notepad', 'Photos', 'Spotify', 'Steam', 'VLC media player', 'Visual Studio Code', 'Word', 'Zoom'].map((name, i) => ({ id: `demo-app-${i}`, name }));
let gameOn = false;
const GAMES = [['Sky Drift', 'steam'], ['Pixel Farm', 'steam'], ['Night Racer', 'epic'], ['VALORANT', 'shortcut'], ['Teamfight Tactics', 'shortcut']].map(([name, store], i) => ({ id: `demo-game-${i}`, name, store, icon: store !== 'steam' }));
// Stand-in for a Windows shell icon: a flat coloured square with the first letter, as a PNG data URL
function mockIcon(label) {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d');
  g.fillStyle = `hsl(${[...label].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 11)} 45% 42%)`;
  g.beginPath();
  g.roundRect(6, 6, 52, 52, 12);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '600 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label.charAt(0).toUpperCase(), 32, 34);
  return c.toDataURL('image/png');
}
const LG_APPS = [['Netflix', 'netflix'], ['YouTube', 'youtube.leanback.v4'], ['Prime Video', 'amazon'], ['Disney+', 'com.disney.disneyplus-prod'], ['Spotify', 'spotify-beehive'], ['Tarayıcı', 'com.webos.app.browser']];

export function startDemo() {
  // shortcut: blocks storing the chosen device and recent apps for this page's lifetime (the exit reloads the page),
  // so a demo TV never becomes the saved target of a later real pairing
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (k !== 'target' && k !== 'recent') setItem.call(this, k, v); };

  const media = { type: 'media', active: true, id: 'spotify', playing: true, title: 'Ocean Drive', artist: 'Demo Artist', app: 'Spotify', position: 42, duration: 214, thumb: cover() };
  const yt = { id: 'chrome', active: true, playing: true, title: 'Lo-fi Beats to Study To', artist: 'Chill Channel', app: 'YouTube', position: 300, duration: 3600, thumb: cover() };
  let mediaAt = performance.now();
  const volume = { type: 'volume', level: 0.42, muted: false };
  const devices = [{ id: 'spk', name: 'Speakers (Realtek Audio)', default: true }, { id: 'hp', name: 'Headphones (Bluetooth)', default: false }];
  const mixer = [
    { id: 'spotify', name: 'Spotify', level: 0.8, muted: false, active: true },
    { id: 'chrome', name: 'Google Chrome', level: 0.6, muted: false, active: false },
    { id: 'discord', name: 'Discord', level: 1, muted: true, active: false },
  ];
  let windows = [
    { id: 1, app: 'Spotify', key: 'spotify', title: 'Ocean Drive · Demo Artist', active: true, minimized: false },
    { id: 2, app: 'Google Chrome', key: 'chrome', title: 'New Tab', active: false, minimized: false },
    { id: 3, app: 'File Explorer', key: 'explorer', title: 'Downloads', active: false, minimized: true },
    { id: 4, app: 'VALORANT', key: 'valorant-win64-shipping', title: 'VALORANT', active: false, minimized: false },
  ];
  const tv = {
    id: 'demo-tv', brand: 'lg', name: 'LG TV', ip: '192.168.1.30', state: 'on', canWake: true,
    caps: { vol: true, pointer: true, apps: true, inputs: true, text: true, link: true }, apps: LG_APPS,
    volume: 18, muted: false, app: 'netflix', inputs: [{ id: 'HDMI_1', label: 'HDMI 1', connected: true }, { id: 'HDMI_2', label: 'HDMI 2' }],
  };

  const pos = () => Math.min(media.duration, media.position + (media.playing ? (performance.now() - mediaAt) / 1000 : 0));
  const later = (m) => setTimeout(() => emit(m), 60); // replies arrive after the send, as from a real PC
  const sendMedia = (patch) => {
    media.position = pos();
    Object.assign(media, patch);
    mediaAt = performance.now();
    later({ ...media, others: [{ ...yt }] });
  };
  const sendMixer = () => later({ type: 'mixer', apps: mixer.map((a) => ({ ...a })) });
  const sendDevices = () => later({ type: 'audio-devices', devices: devices.map((d) => ({ ...d })) });
  const sendTvs = () => later({ type: 'tvs', tvs: [{ ...tv }] });
  const sendWindows = () => later({ type: 'windows', monitors: 2, windows: windows.map((w) => ({ ...w })) });

  function answer(m) {
    switch (m.type) {
      case 'media':
        if (m.session === 'chrome') { yt.playing = !yt.playing; sendMedia({}); }
        else if (m.action === 'playpause') sendMedia({ playing: !media.playing });
        else if (m.action === 'next' || m.action === 'prev') sendMedia({ position: 0 });
        else if (m.action === 'seek') sendMedia({ position: Number(m.value) || 0 });
        else if (m.action === 'seekby') sendMedia({ position: Math.max(0, pos() + (Number(m.value) || 0)) });
        break;
      case 'volume':
        if (typeof m.level === 'number') volume.level = Math.min(1, Math.max(0, m.level));
        if (typeof m.mute === 'boolean') volume.muted = m.mute;
        later({ ...volume });
        break;
      case 'audio-device':
        for (const d of devices) d.default = d.id === m.id;
        sendDevices();
        break;
      case 'mixer': {
        const a = mixer.find((x) => x.id === m.id);
        if (a && typeof m.level === 'number') a.level = m.level;
        if (a && typeof m.mute === 'boolean') a.muted = m.mute;
        sendMixer();
        break;
      }
      case 'apps':
        later({ type: 'apps', catalog: CATALOG, installed: INSTALLED, games: GAMES, chrome: true });
        break;
      case 'launch': {
        const c = CATALOG.find((a) => a.id === m.id);
        const name = c?.name ?? [...INSTALLED, ...GAMES].find((a) => a.id === m.id)?.name ?? '';
        later({ type: 'launched', name, media: !!c?.media });
        break;
      }
      case 'search':
        later({ type: 'launched', name: CATALOG.find((a) => a.id === m.id)?.name ?? '', media: true, search: true });
        break;
      case 'windows':
        sendWindows();
        break;
      case 'icon': {
        const name = m.id.startsWith('exe:') ? m.id.slice(4) : [...INSTALLED, ...GAMES].find((a) => a.id === m.id)?.name ?? '';
        later({ type: 'icon', id: m.id, icon: name ? mockIcon(name) : null });
        break;
      }
      case 'window':
        if (m.action === 'close') windows = windows.filter((w) => w.id !== m.id);
        for (const w of windows) {
          if (m.action === 'focus') { w.active = w.id === m.id; if (w.active) w.minimized = false; }
          if (m.action === 'minimize' && w.id === m.id) { w.minimized = true; w.active = false; }
        }
        sendWindows();
        break;
      case 'screenshot':
        later({ type: 'screenshot', jpeg: screenJpeg(), w: 1280, h: 720, monitors: 1, monitor: 0 });
        break;
      case 'game-config':
        if (typeof m.on === 'boolean') gameOn = m.on;
        later({ type: 'game-config', on: gameOn, elevated: false });
        break;
      case 'timer':
        later(m.cancel ? { type: 'timer', active: false } : { type: 'timer', active: true, remaining: (Number(m.minutes) || 30) * 60, action: m.action });
        break;
      case 'clipboard-set':
        later({ type: 'clipboard-set', ok: true, paste: !!m.paste });
        break;
      case 'shortcut-info':
        later({ type: 'shortcut-info', base: 'https://demo-pc.local:47801/api/v1/action', token: 'DEMO', actions: [{ id: 'playpause', about: tl('Oynat / duraklat') }, { id: 'volume', about: tl('Ses seviyesini ayarla') }, { id: 'lock', about: tl('Bilgisayarı kilitle') }] });
        break;
      case 'upload-token':
        // No upload target exists; refusing makes share.js stop at once. The toast after its own message wins.
        setTimeout(() => toast(tl('Demo modunda dosya gönderilmez')), 0);
        return false;
      case 'tv':
        if (m.op === 'vol') tv.volume = Number(m.level) || 0;
        else if (m.op === 'mute') tv.muted = !!m.mute;
        else if (m.op === 'launch') tv.app = m.app;
        else if (m.op === 'off' || m.op === 'on') tv.state = m.op;
        else if (m.op === 'scan') { later({ type: 'tv-scan', found: [{ ip: tv.ip, brand: tv.brand }] }); break; }
        else break;
        sendTvs();
        break;
      // key, combo, text, power, open-uploads, game-art and the rest: accepted and dropped
    }
    return true;
  }

  setDemo(answer);
  show('main');
  showView('pad');
  setConn('ok', tl('Demo'));
  for (const m of [{ ...media, others: [{ ...yt }] }, { ...volume }, { type: 'context', profile: 'spotify', fullscreen: false }, { type: 'timer', active: false }]) emit(m);
  sendDevices();
  sendMixer();
  sendTvs(); // app.js loads tv.js for a non-empty list
  $('demoEnd').hidden = false;
  $('demoExit').onclick = () => (window.webkit?.messageHandlers?.demoExit ? window.webkit.messageHandlers.demoExit.postMessage('') : location.reload()); // iOS shell closes the demo itself
  maybeTour(true);
}
