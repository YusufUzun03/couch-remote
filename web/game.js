// Remote match accept for competitive games. The PC agent finds the game window; the accept button position is
// calibrated once per game on the phone (tap on a window screenshot) and stored as a fraction of the window.
import { t as tl } from '/i18n.js';
import { $, haptic, toast } from '/util.js';
import { sendJson, onMsg } from '/net.js';
import { openSheet } from '/sheets.js';

// [id, name, where the accept button shows up]
// [id, name, where the accept button shows up, headline of the game's own screen, button label]
const GAMES = [
  ['cs2', 'Counter-Strike 2', 'Maç bulununca ekranın ortasında "Kabul et" çıkar.', 'MAÇ HAZIR', 'KABUL ET'],
  ['valorant', 'VALORANT', 'Valorant\'ta maç kabulü yok; ajan seçimi açılınca ön ayar ajan seçilir ve kilitlenir.', 'AJAN SEÇİMİ', 'SEÇ VE KİLİTLE'],
  ['lol', 'League of Legends', 'Sıra bulununca istemcide "Kabul et" çıkar.', 'MAÇ BULUNDU!', 'KABUL ET!'],
  ['tft', 'Teamfight Tactics', 'Maç bulununca istemcide "Kabul et" çıkar.', 'MAÇ BULUNDU', 'KABUL ET'],
];
const OTHER = ['fg', 'Diğer oyun (öndeki pencere)', 'Oyun öndeyken maç bulununca bu ekranı aç.', 'MAÇ BULUNDU', 'KABUL ET'];
let calStep = 'lock'; // valorant: 'agent' first, then 'lock'
let agentPt = null; // {ax, ay, thumb} tapped in the first valorant step
let running = [];
let current = OTHER;
let pending = null; // {fx, fy} tapped on the screenshot, not saved yet

const load = () => {
  try {
    return JSON.parse(localStorage.getItem('gamePts') || '{}');
  } catch {
    return {};
  }
};
const save = (id, pt) => {
  try {
    localStorage.setItem('gamePts', JSON.stringify({ ...load(), [id]: pt }));
  } catch {
    // storage off: the point is lost on reload
  }
};

function renderList() {
  const pts = load();
  const rows = [...GAMES.filter(([id]) => running.includes(id)), OTHER];
  $('matchList').replaceChildren(
    ...rows.map((row) => {
      const [id, name] = row;
      const b = document.createElement('button');
      b.className = 'row-btn';
      const ready = id !== 'fg' && pts[id];
      b.innerHTML = '<span><b></b><small></small></span>';
      b.querySelector('b').textContent = tl(name);
      b.querySelector('small').textContent = id === 'fg' ? tl('Listede olmayan oyunlar') : ready ? tl('Hazır') : tl(id === 'valorant' ? 'Ajan ayarlanmadı' : 'Kabul butonu ayarlanmadı');
      b.onclick = () => openGame(row);
      return b;
    }),
  );
}

export function onGames(list, on) {
  paint({ on });
  if (list.join() === running.join() && $('matchList').children.length) return;
  running = list;
  renderList();
}

// Switch state lives on the PC (default off); the phone only mirrors it
let enabled = false;
function paint({ on, elevated }) {
  enabled = !!on;
  $('gameBox').hidden = !enabled;
  $('setGame').checked = enabled;
  $('sumGame').textContent = tl(enabled ? 'Etkin' : 'Kapalı');
  if (elevated != null) {
    $('gameElev').textContent = tl(elevated ? 'Yönetici' : 'Normal');
    $('gameElevHint').hidden = elevated;
  }
}
onMsg('game-config', paint);
$('openGameSet').addEventListener('click', () => sendJson({ type: 'game-config' }));
$('setGame').addEventListener('change', () => {
  const on = $('setGame').checked;
  if (on && !confirm(tl('Maç kabulü oyun penceresine telefondan tıklama gönderir.\n\n• Riot oyunları yönetici çalışır; CouchRemote da yönetici olmalı. Yönetici çalışan bir programdaki güvenlik açığı bilgisayarın tamamını etkiler.\n• Oyunun koruma yazılımı benzetilmiş tıklamayı sorun sayabilir; hesap yaptırımı riski sıfır değil.\n• Telefonun ele geçirilirse oyun pencereleri uzaktan sürülebilir.\n\nAçılsın mı?'))) {
    $('setGame').checked = false;
    return;
  }
  haptic();
  if (!sendJson({ type: 'game-config', on })) {
    $('setGame').checked = !on;
    toast('Bilgisayara bağlı değil');
  }
});

function showCal(on) {
  $('gameMain').hidden = on;
  $('gameCal').hidden = !on;
}

function openGame(g) {
  current = g;
  pending = null;
  const val = g[0] === 'valorant';
  $('gameSheet').dataset.game = g[0];
  $('gameName').textContent = tl(g[1]);
  $('gameWhere').textContent = tl(g[2]);
  $('gameHead').textContent = tl(g[3]);
  $('gameAccept').textContent = tl(g[4]);
  const pt = load()[g[0]];
  $('gameAccept').hidden = !pt;
  $('gameAgent').hidden = !(val && pt?.thumb);
  if (val && pt?.thumb) {
    $('gameAgentImg').src = pt.thumb;
    $('gameAgentTxt').textContent = tl('Ön ayar ajan');
  }
  $('gameSetup').textContent = tl(pt ? (val ? 'Ajanı yeniden ayarla' : 'Kabul butonunu yeniden ayarla') : val ? 'Ajanı ayarla' : 'Kabul butonunu ayarla');
  $('gameHint').textContent = tl(
    pt ? 'PC\'de oyun öne gelir ve düğmeye tıklanır.' : val ? 'Ajan seçimi açıkken bir kez ajanı ve Kilitle düğmesini göstermen yeter.' : 'Maç bulunduğunda bu ekranı aç; bir kez kabul butonunu göstermen yeter.',
  );
  showCal(false);
  openSheet('gameSheet');
}

function requestShot() {
  pending = null;
  $('gameSave').disabled = true;
  $('gameMark').hidden = true;
  $('gameImg').hidden = true;
  $('gameCalHint').textContent = tl('Oyun penceresi alınıyor…');
  if (!sendJson({ type: 'game-shot', game: current[0] })) $('gameCalHint').textContent = tl('Bilgisayara bağlı değil');
}

onMsg('game-shot', (m) => {
  if (m.game !== current[0] || $('gameCal').hidden) return;
  if (m.error) {
    $('gameCalHint').textContent = tl(m.error);
    return;
  }
  $('gameImg').src = `data:image/jpeg;base64,${m.jpeg}`;
  $('gameImg').hidden = false;
  $('gameCalHint').textContent = tl(calStep === 'agent' ? 'Ajanına dokun.' : current[0] === 'valorant' ? 'Kilitle düğmesine dokun.' : 'Kabul butonuna dokun.');
});

onMsg('game-accept', (m) => {
  if (m.ok) toast('Kabul tıklandı');
  else toast(m.error || 'Olmadı');
});

// Small square crop around the tapped agent, shown as the preset
function crop({ fx, fy }) {
  const img = $('gameImg');
  const s = Math.round(img.naturalWidth * 0.09);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  try {
    c.getContext('2d').drawImage(img, fx * img.naturalWidth - s / 2, fy * img.naturalHeight - s / 2, s, s, 0, 0, 96, 96);
    return c.toDataURL('image/jpeg', 0.8);
  } catch {
    return '';
  }
}

$('gameSetup').onclick = () => {
  calStep = current[0] === 'valorant' ? 'agent' : 'lock';
  agentPt = null;
  $('gameSave').textContent = tl(calStep === 'agent' ? 'Devam' : 'Kaydet');
  showCal(true);
  requestShot();
};
$('gameRefresh').onclick = requestShot;
$('gameImg').onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  pending = { fx: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), fy: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  const mark = $('gameMark');
  mark.style.left = `${pending.fx * 100}%`;
  mark.style.top = `${pending.fy * 100}%`;
  mark.hidden = false;
  $('gameSave').disabled = false;
};
$('gameSave').onclick = () => {
  if (!pending) return;
  if (calStep === 'agent') {
    agentPt = { ax: +pending.fx.toFixed(4), ay: +pending.fy.toFixed(4), thumb: crop(pending) };
    calStep = 'lock';
    $('gameSave').textContent = tl('Kaydet');
    $('gameSave').disabled = true;
    $('gameMark').hidden = true;
    pending = null;
    $('gameCalHint').textContent = tl('Kilitle düğmesine dokun.');
    return;
  }
  save(current[0], { fx: +pending.fx.toFixed(4), fy: +pending.fy.toFixed(4), ...agentPt });
  haptic();
  renderList();
  openGame(current);
  toast('Kaydedildi');
};
$('gameAccept').onclick = () => {
  const pt = load()[current[0]];
  if (!pt) return;
  haptic();
  const pts = pt.ax != null ? [[pt.ax, pt.ay], [pt.fx, pt.fy]] : [[pt.fx, pt.fy]];
  if (!sendJson({ type: 'game-accept', game: current[0], pts })) toast('Bilgisayara bağlı değil');
};

renderList();
