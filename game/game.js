// Mira and the Lantern of Emberwick
// An original point-and-click adventure, painted entirely with canvas shapes.
// One scene, one character, three hotspots, two inventory objects, one small
// puzzle arc: light the lantern, open the sea chest, keep Emberwick safe.
// No network requests, no external assets: everything is drawn and sounded here.

'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280;
const H = 720;

// ---------------------------------------------------------------- layout ---
const SCENE_H = 600;          // painted scene occupies y 0..600
const DIALOG_Y = 600;         // dialogue bar y 600..656
const INV_Y = 656;            // inventory strip y 656..720

// Hotspots: exactly three, each visibly usable (shimmer ring + label on hover).
const HOTSPOTS = [
  { id: 'lantern', name: 'Brass Lantern', x: 898, y: 278, w: 118, h: 132 },
  { id: 'chest',   name: 'Old Sea Chest', x: 148, y: 458, w: 214, h: 132 },
  { id: 'cat',     name: 'Momo the Cat',  x: 688, y: 500, w: 138, h: 100 },
];

// Inventory: exactly two objects.
const ITEMS = [
  { id: 'oil', name: 'Lamp Oil',  x: 84,  y: 664, w: 58, h: 48 },
  { id: 'key', name: 'Brass Key', x: 164, y: 664, w: 58, h: 48 },
];

// ------------------------------------------------------------------ state --
const state = {
  lit: false,          // lantern burning
  chestOpen: false,    // sea chest opened
  solved: false,       // puzzle complete
  selected: null,      // 'oil' | 'key' | null
  hover: null,         // hotspot id under the mouse
  focus: 0,            // keyboard focus index into HOTSPOTS
  focusVisible: false, // keyboard focus ring shown
  speaker: 'Mira',
  dialogue: 'The storm is coming in off the bay. I must light the lantern before dark — and open the old sea chest.',
  catPurrUntil: 0,     // clock ms until which Momo purrs
  catLine: 0,          // which cat line to say next
  fireflies: [],       // spawned when solved
  time: 0,             // seconds of animation clock
  frozen: false,       // true for ?shot= screenshots: deterministic frame
};

const CAT_LINES = [
  'Momo purrs and looks toward the lantern, then at the sea chest.',
  'Momo stretches, yawns, and bats at a dust mote in the lamplight.',
  'Momo meows softly. She has always known where the light belongs.',
];

// ------------------------------------------------------------------ audio --
let audio = null;
function ensureAudio() {
  if (audio) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = new AC();
  } catch (e) { audio = null; }
}
function tone(freq, dur, type, vol, delay) {
  if (!audio) return;
  try {
    const t0 = audio.currentTime + (delay || 0);
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(audio.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  } catch (e) { /* sound is decoration; never break the game */ }
}
function sfx(kind) {
  ensureAudio();
  if (kind === 'click') tone(520, 0.08, 'triangle', 0.05);
  if (kind === 'pick') { tone(660, 0.1, 'sine', 0.07); tone(880, 0.14, 'sine', 0.06, 0.07); }
  if (kind === 'wrong') tone(180, 0.16, 'sawtooth', 0.04);
  if (kind === 'light') { tone(392, 0.2, 'sine', 0.08); tone(523, 0.25, 'sine', 0.08, 0.12); tone(659, 0.4, 'sine', 0.08, 0.24); }
  if (kind === 'open') { tone(330, 0.12, 'triangle', 0.07); tone(440, 0.12, 'triangle', 0.07, 0.1); tone(587, 0.3, 'triangle', 0.08, 0.2); }
  if (kind === 'purr') { tone(140, 0.3, 'sine', 0.05); tone(110, 0.35, 'sine', 0.05, 0.15); }
}

// ------------------------------------------------------------------ input --
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}
function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function say(speaker, text) {
  state.speaker = speaker;
  state.dialogue = text;
}

function useItemOn(hotspot) {
  const sel = state.selected;
  if (hotspot === 'lantern') {
    if (state.lit) { say('Mira', 'The lantern burns bright and steady. Its light reaches right across the bay.'); return; }
    if (sel === 'oil') {
      state.lit = true; state.selected = null; sfx('light');
      say('Mira', 'The wick catches! Warm light floods the cottage — the lantern is lit at last.');
    } else if (sel === 'key') {
      sfx('wrong');
      say('Mira', 'A key will not light a lantern. It needs oil — the can is in my pack.');
    } else {
      say('Mira', 'The lantern is dry. It needs oil before it will burn.');
    }
    return;
  }
  if (hotspot === 'chest') {
    if (state.chestOpen) { say('Mira', 'The old star chart glows softly. With the lantern lit, the ships will find their way home.'); return; }
    if (sel === 'key') {
      state.chestOpen = true; state.selected = null; sfx('open');
      if (state.lit) {
        state.solved = true;
        spawnFireflies();
        say('Mira', 'The star chart! Lit by the lantern, it shows the safe channel home. Emberwick is safe tonight!');
      } else {
        say('Mira', 'The chest opens — the old star chart, wrapped in oilcloth. It needs the lantern’s light to read.');
      }
    } else if (sel === 'oil') {
      sfx('wrong');
      say('Mira', 'Oil on a locked chest? No — this lock wants its brass key.');
    } else {
      say('Mira', 'Locked tight. The brass key in my pack should fit this old lock.');
    }
    return;
  }
  if (hotspot === 'cat') {
    state.catPurrUntil = performance.now() + 2600;
    sfx('purr');
    say('Momo', CAT_LINES[state.catLine % CAT_LINES.length]);
    state.catLine += 1;
  }
}

function clickItem(item) {
  if (state.selected === item.id) {
    state.selected = null;
    say('Mira', 'I put it back in my pack.');
    return;
  }
  state.selected = item.id;
  sfx('pick');
  if (item.id === 'oil') say('Mira', 'A can of lamp oil, still half full. Just what the lantern needs.');
  if (item.id === 'key') say('Mira', 'My brass key — heavy, old, and it opens the sea chest.');
}

function spawnFireflies() {
  state.fireflies = [];
  for (let i = 0; i < 26; i++) {
    state.fireflies.push({
      x: 80 + Math.random() * 1120,
      y: 80 + Math.random() * 460,
      ph: Math.random() * Math.PI * 2,
      sp: 0.4 + Math.random() * 0.8,
      r: 2 + Math.random() * 2.5,
    });
  }
}

function resetGame() {
  state.lit = false; state.chestOpen = false; state.solved = false;
  state.selected = null; state.fireflies = [];
  say('Mira', 'The storm is coming in off the bay. I must light the lantern before dark — and open the old sea chest.');
}

canvas.addEventListener('pointermove', (e) => {
  const p = toGame(e);
  state.hover = null;
  for (const h of HOTSPOTS) if (inside(p, h)) { state.hover = h.id; break; }
  canvas.style.cursor = state.hover ? 'pointer' : 'default';
  if (!state.hover) {
    for (const it of ITEMS) if (inside(p, it)) { canvas.style.cursor = 'pointer'; break; }
  }
});
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const p = toGame(e);
  if (state.solved) {
    // A click anywhere after solving starts a fresh evening.
    if (p.y < DIALOG_Y) { resetGame(); sfx('click'); return; }
  }
  for (const h of HOTSPOTS) {
    if (inside(p, h)) { useItemOn(h.id); return; }
  }
  for (const it of ITEMS) {
    if (inside(p, it)) { clickItem(it); return; }
  }
  state.selected = null;
});
window.addEventListener('keydown', (e) => {
  if (e.key === '1') { clickItem(ITEMS[0]); e.preventDefault(); }
  else if (e.key === '2') { clickItem(ITEMS[1]); e.preventDefault(); }
  else if (e.key === 'Tab') {
    state.focusVisible = true;
    state.focus = (state.focus + (e.shiftKey ? HOTSPOTS.length - 1 : 1)) % HOTSPOTS.length;
    e.preventDefault();
  } else if (e.key === 'Enter' || e.key === ' ') {
    if (state.focusVisible) { useItemOn(HOTSPOTS[state.focus].id); e.preventDefault(); }
  } else if (e.key === 'Escape') { state.selected = null; }
  else if (e.key === 'r' || e.key === 'R') { if (state.solved) resetGame(); }
});

// ------------------------------------------- screenshot presets (?shot=) ---
(function applyShotPreset() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot) return;
  state.frozen = true;
  state.time = 3.0; // a fixed, flattering moment of the idle animation
  if (shot === 'start') {
    say('Mira', 'The storm is coming in off the bay. I must light the lantern before dark — and open the old sea chest.');
  } else if (shot === 'play') {
    state.catPurrUntil = 1e13;
    state.selected = 'oil';
    say('Momo', 'Momo purrs and looks toward the lantern, then at the sea chest.');
  } else if (shot === 'lit') {
    state.lit = true;
    say('Mira', 'The wick catches! Warm light floods the cottage — the lantern is lit at last.');
  } else if (shot === 'solved') {
    state.lit = true; state.chestOpen = true; state.solved = true;
    spawnFireflies();
    say('Mira', 'The star chart! Lit by the lantern, it shows the safe channel home. Emberwick is safe tonight!');
  }
})();

// ---------------------------------------------------------- draw helpers --
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(x, y, rx, ry) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.closePath();
}
function poly(points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}
function glow(x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', String(alpha)));
  g.addColorStop(1, color.replace('A', '0'));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ------------------------------------------------------------------- scene --
function drawWallAndFloor(t) {
  // plaster wall, warm dusk tones
  const wall = ctx.createLinearGradient(0, 0, 0, SCENE_H);
  wall.addColorStop(0, '#7a5240');
  wall.addColorStop(0.55, '#6b4636');
  wall.addColorStop(1, '#54382c');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, SCENE_H);
  // wainscot
  ctx.fillStyle = '#4a2f22';
  ctx.fillRect(0, 470, W, 8);
  ctx.fillStyle = '#5d3d2b';
  ctx.fillRect(0, 478, W, 22);
  // wooden floor
  const floor = ctx.createLinearGradient(0, 500, 0, SCENE_H);
  floor.addColorStop(0, '#7d5732');
  floor.addColorStop(1, '#5a3a1e');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 500, W, SCENE_H - 500);
  ctx.strokeStyle = 'rgba(40,22,10,0.5)';
  ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 90) {
    ctx.beginPath(); ctx.moveTo(x, 500); ctx.lineTo(x - 24, SCENE_H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, 548); ctx.lineTo(W, 548); ctx.stroke();
  // title plaque, top centre
  ctx.fillStyle = '#3a2415';
  rr(430, 10, 420, 40, 10); ctx.fill();
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 2; rr(430, 10, 420, 40, 10); ctx.stroke();
  ctx.fillStyle = '#f3d9a0';
  ctx.font = 'italic 600 22px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Mira and the Lantern of Emberwick', 640, 31);
}

function drawWindow(t) {
  // frame
  ctx.fillStyle = '#3a2415';
  rr(52, 58, 252, 252, 8); ctx.fill();
  ctx.fillStyle = '#2c1c10';
  ctx.fillRect(66, 72, 224, 224);
  // night sky + storm sea through the glass
  const sky = ctx.createLinearGradient(0, 72, 0, 296);
  sky.addColorStop(0, '#1d2b4a');
  sky.addColorStop(0.55, '#2c3d63');
  sky.addColorStop(1, '#3c4a6e');
  ctx.fillStyle = sky;
  ctx.fillRect(70, 76, 216, 216);
  // moon
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath(); ctx.arc(238, 108, 16, 0, Math.PI * 2); ctx.fill();
  glow(238, 108, 44, 'rgba(244,232,200,A)', 0.35);
  // clouds drifting
  ctx.fillStyle = 'rgba(20,26,48,0.85)';
  for (let i = 0; i < 3; i++) {
    const cx = 70 + ((t * 12 + i * 90) % 260);
    ellipse(cx, 96 + i * 14, 34, 10); ctx.fill();
  }
  // sea
  ctx.fillStyle = '#22355c';
  ctx.fillRect(70, 210, 216, 82);
  ctx.strokeStyle = 'rgba(180,200,235,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const yy = 224 + i * 18;
    ctx.beginPath();
    for (let x = 70; x <= 286; x += 8) {
      const y = yy + Math.sin(x * 0.09 + t * 2.4 + i * 1.7) * 3;
      if (x === 70) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // lighthouse on the headland, its beam sweeping once the lantern is lit
  ctx.fillStyle = '#10182c';
  poly([[150, 210], [158, 150], [172, 150], [180, 210]]);
  ctx.fillRect(156, 138, 18, 14);
  ctx.fillStyle = state.lit ? '#ffe9a8' : '#5a6a8a';
  ctx.beginPath(); ctx.arc(165, 134, 6, 0, Math.PI * 2); ctx.fill();
  if (state.lit) {
    const ang = -0.5 + 0.45 * Math.sin(t * 0.7);
    ctx.save();
    ctx.translate(165, 134); ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, 0, 120, 0);
    beam.addColorStop(0, 'rgba(255,233,168,0.75)');
    beam.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(120, -22); ctx.lineTo(120, 22); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
    glow(165, 134, 30, 'rgba(255,233,168,A)', 0.6);
  }
  // rain streaks on the glass
  ctx.strokeStyle = 'rgba(200,215,245,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const rx = 74 + ((i * 47 + t * 60) % 208);
    const ry = 76 + ((i * 89 + t * 240) % 210);
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 12); ctx.stroke();
  }
  // mullions
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(174, 72, 8, 224);
  ctx.fillRect(66, 180, 224, 8);
}

function drawFireplace(t) {
  // stone surround
  ctx.fillStyle = '#6f6a63';
  rr(1010, 300, 220, 220, 10); ctx.fill();
  ctx.fillStyle = '#8a8478';
  for (let y = 312; y < 510; y += 34) {
    ctx.fillRect(1020, y, 200, 26);
  }
  ctx.strokeStyle = 'rgba(40,36,30,0.6)';
  ctx.lineWidth = 2;
  for (let y = 312; y < 510; y += 34) {
    ctx.beginPath(); ctx.moveTo(1010, y); ctx.lineTo(1230, y); ctx.stroke();
  }
  // firebox
  ctx.fillStyle = '#1c1210';
  rr(1050, 380, 140, 140, 8); ctx.fill();
  // logs
  ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1072, 498); ctx.lineTo(1168, 478); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1072, 478); ctx.lineTo(1168, 498); ctx.stroke();
  // flames, three flickering tongues
  const flames = [
    { x: 1092, h: 52 + 10 * Math.sin(t * 9), c: '#ff9d2e' },
    { x: 1120, h: 72 + 12 * Math.sin(t * 11 + 1.3), c: '#ffc23e' },
    { x: 1148, h: 46 + 9 * Math.sin(t * 8 + 2.6), c: '#ff7a1e' },
  ];
  for (const f of flames) {
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.moveTo(f.x - 13, 500);
    ctx.quadraticCurveTo(f.x - 10, 500 - f.h * 0.6, f.x, 500 - f.h);
    ctx.quadraticCurveTo(f.x + 10, 500 - f.h * 0.6, f.x + 13, 500);
    ctx.closePath(); ctx.fill();
  }
  glow(1120, 470, 150, 'rgba(255,150,50,A)', 0.22 + 0.05 * Math.sin(t * 7));
  // mantel with a tiny ship-in-a-bottle and a candle
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(1000, 288, 240, 16);
  ctx.fillStyle = '#c9a35f';
  ctx.fillRect(1030, 268, 10, 20);
  ctx.fillStyle = '#ffe9a8';
  ellipse(1035, 264, 5, 8); ctx.fill();
  glow(1035, 264, 26, 'rgba(255,233,168,A)', 0.5);
}

function drawTableAndLantern(t) {
  // wooden table
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(830, 400, 260, 14);
  ctx.fillStyle = '#4a2e16';
  ctx.fillRect(848, 414, 12, 96);
  ctx.fillRect(1060, 414, 12, 96);
  ctx.fillStyle = '#6b4526';
  ctx.fillRect(830, 400, 260, 5);
  // shelf above with jars
  ctx.fillStyle = '#4a2e16';
  ctx.fillRect(840, 180, 230, 10);
  ctx.fillStyle = '#7a9a6a'; rr(860, 140, 34, 40, 6); ctx.fill();
  ctx.fillStyle = '#b08a4a'; rr(910, 146, 30, 34, 6); ctx.fill();
  ctx.fillStyle = '#8a6a9a'; rr(960, 142, 32, 38, 6); ctx.fill();
  ctx.fillStyle = '#c9a35f'; rr(1010, 148, 28, 32, 6); ctx.fill();
  // framed picture of a ship
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(560, 90, 130, 96);
  ctx.fillStyle = '#2c4a6e';
  ctx.fillRect(568, 98, 114, 80);
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath(); ctx.arc(650, 116, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c1210';
  poly([[600, 168], [606, 138], [612, 168]]);
  poly([[622, 168], [628, 128], [634, 168]]);
  ctx.fillStyle = '#22355c';
  ctx.fillRect(568, 158, 114, 20);
  // the brass lantern (hotspot 1)
  const lx = 957, ly = 348;
  const flick = state.lit ? 0.85 + 0.15 * Math.sin(t * 10) : 0;
  if (state.lit) glow(lx, ly, 190, 'rgba(255,196,80,A)', 0.30 * flick + 0.12);
  // handle
  ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(lx, ly - 34, 20, Math.PI, 0); ctx.stroke();
  // body
  ctx.fillStyle = '#a8842e';
  rr(lx - 26, ly - 14, 52, 62, 8); ctx.fill();
  ctx.fillStyle = '#c9a35f';
  ctx.fillRect(lx - 26, ly - 14, 52, 8);
  ctx.fillRect(lx - 30, ly + 44, 60, 8);
  // glass + flame
  ctx.fillStyle = state.lit ? 'rgba(255,226,140,0.95)' : 'rgba(160,170,180,0.45)';
  rr(lx - 17, ly - 6, 34, 44, 6); ctx.fill();
  if (state.lit) {
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly + 32);
    ctx.quadraticCurveTo(lx - 5, ly + 8, lx, ly + 2);
    ctx.quadraticCurveTo(lx + 5, ly + 8, lx + 7, ly + 32);
    ctx.closePath(); ctx.fill();
  }
  // cap
  ctx.fillStyle = '#8a6a2a';
  poly([[lx - 20, ly - 14], [lx + 20, ly - 14], [lx + 10, ly - 30], [lx - 10, ly - 30]]);
}

function drawChest(t) {
  const cx = 148, cy = 458, cw = 214, ch = 132;
  // body
  const wood = ctx.createLinearGradient(0, cy, 0, cy + ch);
  wood.addColorStop(0, '#7a4a26');
  wood.addColorStop(1, '#5a3016');
  ctx.fillStyle = wood;
  rr(cx, cy, cw, ch, 10); ctx.fill();
  ctx.strokeStyle = '#3a1e0c'; ctx.lineWidth = 3;
  for (let y = cy + 30; y < cy + ch; y += 30) {
    ctx.beginPath(); ctx.moveTo(cx + 6, y); ctx.lineTo(cx + cw - 6, y); ctx.stroke();
  }
  // iron bands
  ctx.fillStyle = '#2e2a26';
  ctx.fillRect(cx + 24, cy, 12, ch);
  ctx.fillRect(cx + cw - 36, cy, 12, ch);
  if (!state.chestOpen) {
    // closed lid + brass lock
    ctx.fillStyle = '#6b3d1e';
    rr(cx, cy - 18, cw, 30, 12); ctx.fill();
    ctx.fillStyle = '#c9a35f';
    rr(cx + cw / 2 - 14, cy + 8, 28, 34, 6); ctx.fill();
    ctx.fillStyle = '#3a2415';
    ctx.beginPath(); ctx.arc(cx + cw / 2, cy + 22, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx + cw / 2 - 2, cy + 22, 4, 12);
  } else {
    // open lid, flipped right back to lean against the wall behind the chest
    ctx.save();
    ctx.translate(cx + cw / 2, cy - 6);
    ctx.rotate(-0.06);
    ctx.fillStyle = '#6b3d1e';
    rr(-(cw / 2 - 8), -118, cw - 16, 116, 10); ctx.fill();
    ctx.strokeStyle = '#3a1e0c'; ctx.lineWidth = 2.5;
    for (let y = -92; y < -8; y += 28) {
      ctx.beginPath(); ctx.moveTo(-(cw / 2 - 14), y); ctx.lineTo(cw / 2 - 14, y); ctx.stroke();
    }
    ctx.fillStyle = '#2e2a26';
    ctx.fillRect(-(cw / 2 - 8) + 18, -118, 12, 116);
    ctx.fillRect((cw / 2 - 8) - 30, -118, 12, 116);
    ctx.restore();
    // glowing star chart inside
    glow(cx + cw / 2, cy + 60, 90, 'rgba(150,200,255,A)', 0.45);
    ctx.fillStyle = '#f4e8c8';
    rr(cx + 40, cy + 26, cw - 80, 76, 6); ctx.fill();
    ctx.strokeStyle = '#2c4a6e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx + cw / 2, cy + 64, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 60, cy + 64); ctx.lineTo(cx + cw - 60, cy + 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + cw / 2, cy + 38); ctx.lineTo(cx + cw / 2, cy + 90); ctx.stroke();
    ctx.fillStyle = '#c9a35f';
    for (const [sx, sy] of [[-14, -12], [12, -8], [-8, 12], [16, 10], [0, 0]]) {
      ctx.beginPath(); ctx.arc(cx + cw / 2 + sx, cy + 64 + sy, 3, 0, Math.PI * 2); ctx.fill();
    }
    // music box beside the chart
    ctx.fillStyle = '#8a2a3a';
    rr(cx + cw - 52, cy + 78, 34, 22, 4); ctx.fill();
    ctx.fillStyle = '#c9a35f';
    ctx.fillRect(cx + cw - 52, cy + 86, 34, 3);
  }
}

function drawRug() {
  ctx.fillStyle = '#8a2a3a';
  ellipse(640, 566, 250, 34); ctx.fill();
  ctx.fillStyle = '#a83a4a';
  ellipse(640, 566, 210, 26); ctx.fill();
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 3;
  ellipse(640, 566, 170, 20); ctx.stroke();
  ctx.fillStyle = '#c9a35f';
  ellipse(640, 566, 8, 4); ctx.fill();
}

// ---------------------------------------------------------------- character --
function drawMira(t) {
  const bx = 520;                    // base x
  const bob = Math.sin(t * 1.8) * 2.5;
  const by = 600 + bob;              // feet baseline
  const blink = (t % 3.7) < 0.12;    // a blink every few seconds
  // soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(bx, 600, 46, 8); ctx.fill();
  // dress (deep teal, painted folds)
  ctx.fillStyle = '#2e6a6a';
  poly([[bx - 12, 452], [bx + 12, 452], [bx + 38, by - 4], [bx - 38, by - 4]]);
  ctx.strokeStyle = 'rgba(20,60,60,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(bx - 6, 470); ctx.lineTo(bx - 16, by - 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + 6, 470); ctx.lineTo(bx + 16, by - 26); ctx.stroke();
  // apron
  ctx.fillStyle = '#f0e2c0';
  poly([[bx - 10, 460], [bx + 10, 460], [bx + 20, by - 30], [bx - 20, by - 30]]);
  // arms
  ctx.strokeStyle = '#e8b88a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const sway = Math.sin(t * 1.8) * 3;
  ctx.beginPath(); ctx.moveTo(bx - 12, 462); ctx.lineTo(bx - 26, 506 + sway); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + 12, 462); ctx.lineTo(bx + 26, 506 - sway); ctx.stroke();
  // hands
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath(); ctx.arc(bx - 26, 508 + sway, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(bx + 26, 508 - sway, 6, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.fillStyle = '#f0c49a';
  ctx.beginPath(); ctx.arc(bx, 424, 24, 0, Math.PI * 2); ctx.fill();
  // hair: dark bun + loose strands
  ctx.fillStyle = '#3a2415';
  ctx.beginPath(); ctx.arc(bx, 410, 25, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.arc(bx, 398, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(bx - 22, 428, 6, 14, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(bx + 22, 428, 6, 14, -0.2, 0, Math.PI * 2); ctx.fill();
  // red scarf, fluttering
  ctx.fillStyle = '#b03030';
  ctx.fillRect(bx - 16, 442, 32, 10);
  const flut = Math.sin(t * 2.6) * 4;
  poly([[bx + 14, 446], [bx + 44, 452 + flut], [bx + 40, 462 + flut], [bx + 14, 454]]);
  ctx.fill();
  // face
  if (blink) {
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx - 10, 424); ctx.lineTo(bx - 4, 424); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + 4, 424); ctx.lineTo(bx + 10, 424); ctx.stroke();
  } else {
    ctx.fillStyle = '#2a1a10';
    ctx.beginPath(); ctx.arc(bx - 7, 424, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 7, 424, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#b06040'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(bx, 434, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // cheeks
  ctx.fillStyle = 'rgba(220,120,90,0.5)';
  ctx.beginPath(); ctx.arc(bx - 13, 432, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(bx + 13, 432, 4, 0, Math.PI * 2); ctx.fill();
  // boots
  ctx.fillStyle = '#4a2e16';
  rr(bx - 24, by - 12, 18, 12, 4); ctx.fill();
  rr(bx + 6, by - 12, 18, 12, 4); ctx.fill();
}

function drawCat(t) {
  const purring = performance.now() < state.catPurrUntil;
  const cx = 757, cy = 556;
  const breathe = Math.sin(t * 2.2) * 1.5;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(cx, cy + 26, 52, 7); ctx.fill();
  // body: curled, asleep
  ctx.fillStyle = '#d88a3a';
  ellipse(cx, cy + 8 + breathe * 0.4, 46, 26 + breathe); ctx.fill();
  // stripes
  ctx.strokeStyle = '#a8641e'; ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(cx + i * 16 - 6, cy - 8); ctx.lineTo(cx + i * 16 + 6, cy + 22); ctx.stroke();
  }
  // tail wrapped around
  ctx.strokeStyle = '#d88a3a'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx + 6, cy + 10, 34, 0.4, Math.PI * 1.15); ctx.stroke();
  // head resting on paws
  ctx.fillStyle = '#e09a4a';
  ctx.beginPath(); ctx.arc(cx - 34, cy - 2, 20, 0, Math.PI * 2); ctx.fill();
  // ears
  poly([[cx - 50, cy - 14], [cx - 44, cy - 28], [cx - 36, cy - 16]]); ctx.fill();
  poly([[cx - 30, cy - 18], [cx - 22, cy - 30], [cx - 18, cy - 14]]); ctx.fill();
  ctx.fillStyle = '#c97a6a';
  poly([[cx - 47, cy - 17], [cx - 44, cy - 25], [cx - 39, cy - 17]]); ctx.fill();
  // closed eyes + nose
  ctx.strokeStyle = '#3a2415'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx - 40, cy - 2, 4, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx - 28, cy - 2, 4, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#c96a7a';
  poly([[cx - 37, cy + 4], [cx - 31, cy + 4], [cx - 34, cy + 8]]); ctx.fill();
  // purr notes floating up
  if (purring) {
    ctx.fillStyle = 'rgba(243,217,160,0.9)';
    ctx.font = '20px Georgia, serif';
    ctx.textAlign = 'center';
    const off = (performance.now() / 900) % 1;
    ctx.fillText('♪', cx - 20, cy - 34 - off * 26);
    ctx.fillText('♪', cx + 4, cy - 44 - ((off + 0.5) % 1) * 26);
  }
}

// ------------------------------------------------------------------- UI -----
function drawHotspotRings(t) {
  HOTSPOTS.forEach((h, i) => {
    const isHover = state.hover === h.id;
    const isFocus = state.focusVisible && state.focus === i;
    const pulse = 0.35 + 0.25 * Math.sin(t * 3 + i * 2);
    ctx.save();
    ctx.strokeStyle = isHover || isFocus ? 'rgba(255,214,120,0.95)' : `rgba(255,214,120,${pulse})`;
    ctx.lineWidth = isHover || isFocus ? 3.5 : 2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 14;
    rr(h.x - 8, h.y - 8, h.w + 16, h.h + 16, 14);
    ctx.stroke();
    ctx.restore();
    if (isHover || isFocus) {
      ctx.font = '600 17px Georgia, serif';
      const label = h.name + (state.selected ? ' — use ' + (state.selected === 'oil' ? 'Lamp Oil' : 'Brass Key') + '?' : '');
      const w = ctx.measureText(label).width + 24;
      const lx = Math.max(8, Math.min(W - w - 8, h.x + h.w / 2 - w / 2));
      const ly = h.y - 36;
      ctx.fillStyle = 'rgba(30,18,10,0.88)';
      rr(lx, ly, w, 28, 8); ctx.fill();
      ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 1.5;
      rr(lx, ly, w, 28, 8); ctx.stroke();
      ctx.fillStyle = '#f3d9a0';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + w / 2, ly + 15);
    }
  });
}

function drawItemIcon(item, cx, cy) {
  if (item.id === 'oil') {
    // little oil can
    ctx.fillStyle = '#7a8a9a';
    rr(cx - 14, cy - 8, 26, 26, 5); ctx.fill();
    ctx.fillStyle = '#5a6a7a';
    poly([[cx + 10, cy - 2], [cx + 20, cy - 14], [cx + 22, cy - 8], [cx + 12, cy + 4]]);
    ctx.fill();
    ctx.fillStyle = '#c9a35f';
    ctx.fillRect(cx - 6, cy - 16, 12, 8);
    ctx.fillStyle = '#e8c860';
    ctx.beginPath(); ctx.arc(cx - 1, cy + 6, 5, 0, Math.PI * 2); ctx.fill();
  } else {
    // brass key
    ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 16, cy + 10); ctx.lineTo(cx + 14, cy - 12); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - 16, cy + 10, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 8, cy - 8); ctx.lineTo(cx + 16, cy - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 12, cy - 4); ctx.lineTo(cx + 20, cy + 2); ctx.stroke();
  }
}

function drawInventory() {
  ctx.fillStyle = '#241608';
  ctx.fillRect(0, INV_Y, W, H - INV_Y);
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(0, INV_Y, W, 3);
  ctx.fillStyle = '#c9a35f';
  ctx.font = '600 15px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Pack', 24, INV_Y + 32);
  for (const it of ITEMS) {
    const sel = state.selected === it.id;
    ctx.fillStyle = sel ? '#5a4020' : '#3a2a18';
    rr(it.x, it.y, it.w, it.h, 8); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd678' : '#8a6a3a';
    ctx.lineWidth = sel ? 3 : 1.5;
    rr(it.x, it.y, it.w, it.h, 8); ctx.stroke();
    drawItemIcon(it, it.x + it.w / 2, it.y + it.h / 2);
  }
  ctx.fillStyle = '#d8c49a';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('Lamp Oil', 240, INV_Y + 22);
  ctx.fillText('Brass Key', 240, INV_Y + 44);
  ctx.fillStyle = '#a88f66';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.selected
    ? 'Selected: ' + (state.selected === 'oil' ? 'Lamp Oil' : 'Brass Key') + ' — click a hotspot to use it · Esc to put away'
    : 'Click an object to pick it up · 1 / 2 select · Tab moves between hotspots · Enter uses',
    W - 24, INV_Y + 32);
  ctx.textAlign = 'left';
}

function drawDialogue() {
  ctx.fillStyle = '#1e1208';
  ctx.fillRect(0, DIALOG_Y, W, INV_Y - DIALOG_Y);
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(0, DIALOG_Y, W, 3);
  // speaker portrait chip
  ctx.fillStyle = state.speaker === 'Momo' ? '#d88a3a' : '#2e6a6a';
  rr(24, DIALOG_Y + 10, 36, 36, 18); ctx.fill();
  ctx.fillStyle = '#f3d9a0';
  ctx.font = '600 20px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(state.speaker === 'Momo' ? '🐾' : 'M', 42, DIALOG_Y + 29);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9a35f';
  ctx.font = '600 15px Georgia, serif';
  ctx.fillText(state.speaker, 72, DIALOG_Y + 18);
  ctx.fillStyle = '#f0e2c0';
  ctx.font = '17px Georgia, serif';
  wrapText(state.dialogue, 72, DIALOG_Y + 38, 1160, 22);
}

function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawFireflies(t) {
  for (const f of state.fireflies) {
    const fx = f.x + Math.sin(t * f.sp + f.ph) * 26;
    const fy = f.y + Math.cos(t * f.sp * 0.8 + f.ph) * 16;
    const a = 0.5 + 0.5 * Math.sin(t * 3 + f.ph);
    glow(fx, fy, 12, 'rgba(255,240,170,A)', 0.5 * a + 0.15);
    ctx.fillStyle = `rgba(255,246,190,${0.6 + 0.4 * a})`;
    ctx.beginPath(); ctx.arc(fx, fy, f.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSolvedBanner(t) {
  if (!state.solved) return;
  ctx.fillStyle = 'rgba(16,10,4,0.45)';
  ctx.fillRect(0, 0, W, SCENE_H);
  const bw = 620, bh = 168;
  const bx = (W - bw) / 2, by = 190;
  const bobY = Math.sin(t * 1.5) * 3;
  ctx.fillStyle = '#f0e2c0';
  rr(bx, by + bobY, bw, bh, 14); ctx.fill();
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 3;
  rr(bx, by + bobY, bw, bh, 14); ctx.stroke();
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 1.5;
  rr(bx + 10, by + 10 + bobY, bw - 20, bh - 20, 10); ctx.stroke();
  ctx.fillStyle = '#6b3d1e';
  ctx.font = '600 34px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('THE LIGHT IS LIT', W / 2, by + 52 + bobY);
  ctx.fillStyle = '#3a2415';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('Emberwick is safe tonight — the ships will find their way home.', W / 2, by + 96 + bobY);
  ctx.fillStyle = '#8a6a3a';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('Click anywhere to play again  ·  R to restart', W / 2, by + 132 + bobY);
}

function drawVignette() {
  const g = ctx.createRadialGradient(640, 300, 300, 640, 330, 780);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,6,2,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SCENE_H);
  if (state.lit) {
    // warm wash from the lantern across the whole room
    const w = ctx.createRadialGradient(957, 348, 40, 957, 348, 700);
    w.addColorStop(0, 'rgba(255,190,90,0.14)');
    w.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = w;
    ctx.fillRect(0, 0, W, SCENE_H);
  }
}

// -------------------------------------------------------------------- loop --
let lastNow = null;
function frame(now) {
  if (lastNow === null) lastNow = now;
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (!state.frozen) state.time += dt;
  const t = state.time;

  ctx.clearRect(0, 0, W, H);
  drawWallAndFloor(t);
  drawWindow(t);
  drawFireplace(t);
  drawRug();
  drawChest(t);
  drawCat(t);
  drawMira(t);
  drawTableAndLantern(t);
  drawHotspotRings(t);
  drawVignette();
  if (state.solved) drawFireflies(t);
  drawDialogue();
  drawInventory();
  drawSolvedBanner(t);
  if (!state.frozen) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
