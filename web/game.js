// Remote match accept for competitive games. The PC agent finds the game window; the accept button position is
// calibrated once per game on the phone (tap on a window screenshot) and stored as a fraction of the window.
import { t as tl } from '/i18n.js';
import { $, haptic, toast } from '/util.js';
import { sendJson, onMsg } from '/net.js';
import { openSheet } from '/sheets.js';

// [id, name, where the accept button shows up]
const GAMES = [
  ['cs2', 'Counter-Strike 2', 'Maç bulununca ekranın ortasında "Kabul et" çıkar.'],
  ['valorant', 'VALORANT', 'Maç bulununca "Kabul et" penceresi çıkar.'],
  ['lol', 'League of Legends', 'Sıra bulununca istemcide "Kabul et" çıkar.'],
  ['tft', 'Teamfight Tactics', 'Maç bulununca istemcide "Kabul et" çıkar.'],
];
const OTHER = ['fg', 'Diğer oyun (öndeki pencere)', 'Oyun öndeyken maç bulununca bu ekranı aç.'];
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
  $('gameList').replaceChildren(
    ...rows.map((row) => {
      const [id, name] = row;
      const b = document.createElement('button');
      b.className = 'row-btn';
      const ready = id !== 'fg' && pts[id];
      b.innerHTML = '<span><b></b><small></small></span>';
      b.querySelector('b').textContent = tl(name);
      b.querySelector('small').textContent = id === 'fg' ? tl('Listede olmayan oyunlar') : ready ? tl('Hazır') : tl('Kabul butonu ayarlanmadı');
      b.onclick = () => openGame(row);
      return b;
    }),
  );
}

export function onGames(list) {
  if (list.join() === running.join() && $('gameList').children.length) return;
  running = list;
  renderList();
}

function showCal(on) {
  $('gameMain').hidden = on;
  $('gameCal').hidden = !on;
}

function openGame(g) {
  current = g;
  pending = null;
  $('gameName').textContent = tl(g[1]);
  $('gameWhere').textContent = tl(g[2]);
  const pt = load()[g[0]];
  $('gameAccept').hidden = !pt;
  $('gameSetup').textContent = tl(pt ? 'Kabul butonunu yeniden ayarla' : 'Kabul butonunu ayarla');
  $('gameHint').textContent = tl(pt ? 'PC\'de oyun öne gelir ve düğmeye tıklanır.' : 'Maç bulunduğunda bu ekranı aç; bir kez kabul butonunu göstermen yeter.');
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
  $('gameCalHint').textContent = tl('Kabul butonuna dokun.');
});

onMsg('game-accept', (m) => {
  if (m.ok) toast('Kabul tıklandı');
  else toast(m.error || 'Olmadı');
});

$('gameSetup').onclick = () => {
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
  save(current[0], { fx: +pending.fx.toFixed(4), fy: +pending.fy.toFixed(4) });
  haptic();
  renderList();
  openGame(current);
  toast('Kaydedildi');
};
$('gameAccept').onclick = () => {
  const pt = load()[current[0]];
  if (!pt) return;
  haptic();
  if (!sendJson({ type: 'game-accept', game: current[0], fx: pt.fx, fy: pt.fy })) toast('Bilgisayara bağlı değil');
};

renderList();
