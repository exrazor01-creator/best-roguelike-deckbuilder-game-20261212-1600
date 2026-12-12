// Canvas rendering for The Ember Atlas — every pixel is procedural.
//
// render(run, ui, time) draws one frame at a fixed 1280×720 design size and
// returns the click regions for that frame: [{x,y,w,h,action,data}].
// main.js owns input and animation state (hover, floaters, shake, overlays)
// and passes it in through `ui`; this module never mutates game state.

import {
  ACTS, CARD_BY_ID, POTION_BY_ID, RELIC_BY_ID, actOf, describeFx,
} from './data.js';
import { NODE_META } from './map.js';
import { availableNodes, canPlay, cardFx, incomingDamage, intentText } from './run.js';

export const W = 1280;
export const H = 720;

const INK = '#f3e9d2';
const DIM = '#b8c4ce';
const GOLD = '#ffd166';
const EMBER = '#ff8a5c';
const TEAL = '#7fd4c1';
const PANEL = 'rgba(13, 24, 38, 0.88)';
const RARITY = {
  starter: '#9fb3c8', common: '#d8e2ea', uncommon: '#6be3ff',
  rare: '#ffd166', curse: '#b388ff',
};
const TYPE_COLOUR = {
  attack: '#8e3b2f', skill: '#24506b', power: '#5b3a7a', curse: '#3a2b4d',
};

// ---------------------------------------------------------------------------
// Small drawing helpers
// ---------------------------------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = PANEL, stroke = 'rgba(255,209,102,0.35)') {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, {
  size = 16, colour = INK, align = 'left', weight = 600, font = 'Georgia, serif',
} = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, lineHeight, opts = {}) {
  const words = String(str).split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy;
}

function button(ctx, regions, x, y, w, h, label, action, data = null, {
  fill = '#7a3b26', colour = INK, size = 18,
} = {}) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, { size, colour, align: 'center', weight: 700 });
  regions.push({ x, y, w, h, action, data, label });
}

function bar(ctx, x, y, w, h, frac, fill, back = 'rgba(0,0,0,0.55)') {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(243,233,210,0.5)';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

/** Deterministic pseudo-random from an integer, for stars and embers. */
function scatter(i, salt = 0) {
  let n = (i * 2654435761 + salt * 40503) >>> 0;
  n ^= n >> 13;
  n = Math.imul(n, 0x5bd1e995);
  return ((n ^ (n >> 15)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// Scenery
// ---------------------------------------------------------------------------

function backdrop(ctx, run, time) {
  const act = actOf(Math.max(1, run.floor || 1));
  const skies = [
    ['#0b1d33', '#14384f', '#1d5a63'],
    ['#1d1430', '#3a2140', '#6b3226'],
    ['#0a1026', '#1b2450', '#2c3a6e'],
  ][act];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, skies[0]);
  grad.addColorStop(0.55, skies[1]);
  grad.addColorStop(1, skies[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars, then a pale moon with an ember rim.
  for (let i = 0; i < 110; i++) {
    const x = scatter(i, 1) * W;
    const y = scatter(i, 2) * 380;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.fillStyle = `rgba(243,233,210,${0.5 * twinkle})`;
    ctx.fillRect(x, y, scatter(i, 3) > 0.85 ? 2.4 : 1.4, 1.4);
  }
  const moon = ctx.createRadialGradient(1120, 96, 8, 1120, 96, 90);
  moon.addColorStop(0, 'rgba(255,240,200,0.95)');
  moon.addColorStop(0.35, 'rgba(255,209,102,0.55)');
  moon.addColorStop(1, 'rgba(255,138,92,0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(1120, 96, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7e8c3';
  ctx.beginPath();
  ctx.arc(1120, 96, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,160,110,0.5)';
  ctx.beginPath();
  ctx.arc(1108, 86, 7, 0, Math.PI * 2);
  ctx.arc(1132, 108, 5, 0, Math.PI * 2);
  ctx.fill();

  // Distant drowned islands and a far lighthouse silhouette.
  ctx.fillStyle = 'rgba(8,18,30,0.75)';
  for (let i = 0; i < 7; i++) {
    const x = i * 200 - 60 + scatter(i, 7) * 70;
    const peak = 300 + scatter(i, 8) * 90;
    ctx.beginPath();
    ctx.moveTo(x, 470);
    ctx.quadraticCurveTo(x + 90, peak, x + 210, 470);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(1018, 250, 16, 120);
  ctx.beginPath();
  ctx.moveTo(1012, 250); ctx.lineTo(1026, 226); ctx.lineTo(1040, 250);
  ctx.closePath(); ctx.fill();
  const beam = ctx.createLinearGradient(1026, 240, 700, 330);
  beam.addColorStop(0, 'rgba(255,209,102,0.20)');
  beam.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(1026, 234); ctx.lineTo(680, 300); ctx.lineTo(680, 380); ctx.lineTo(1026, 252);
  ctx.closePath(); ctx.fill();

  // Sea: layered wave strokes drifting with time.
  for (let row = 0; row < 9; row++) {
    const y = 478 + row * 28;
    ctx.strokeStyle = `rgba(127,212,193,${0.16 - row * 0.012})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 26) {
      const yy = y + Math.sin(x * 0.02 + time * 1.1 + row * 1.7) * 4;
      if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Rising embers.
  for (let i = 0; i < 42; i++) {
    const speed = 12 + scatter(i, 11) * 26;
    const x = (scatter(i, 12) * W + Math.sin(time + i) * 14 + W) % W;
    const y = H - ((scatter(i, 13) * H + time * speed) % H);
    ctx.fillStyle = `rgba(255,${140 + Math.floor(scatter(i, 14) * 70)},70,${0.25 + scatter(i, 15) * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + scatter(i, 16) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Vignette.
  const vig = ctx.createRadialGradient(W / 2, H / 2, 320, W / 2, H / 2, 820);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

function shadow(ctx, x, y, w) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCartographer(ctx, x, groundY, time, scale = 1) {
  const bob = Math.sin(time * 1.6) * 3;
  const y = groundY + bob;
  shadow(ctx, x, groundY + 8, 62 * scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -190, 0, 0);
  cloak.addColorStop(0, '#31556e');
  cloak.addColorStop(1, '#16283c');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -196);
  ctx.quadraticCurveTo(52, -170, 46, -60);
  ctx.quadraticCurveTo(58, -8, 66, 0);
  ctx.lineTo(-66, 0);
  ctx.quadraticCurveTo(-52, -70, -44, -150);
  ctx.quadraticCurveTo(-34, -188, 0, -196);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ember trim down the front.
  ctx.strokeStyle = EMBER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -150);
  ctx.quadraticCurveTo(8, -80, 2, -6);
  ctx.stroke();
  // Hood and shadowed face with two ember eyes.
  ctx.fillStyle = '#22425c';
  ctx.beginPath();
  ctx.arc(0, -168, 34, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(30, -128, 12, -122);
  ctx.lineTo(-16, -122);
  ctx.quadraticCurveTo(-34, -140, -32, -168);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0a1420';
  ctx.beginPath();
  ctx.ellipse(2, -152, 20, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(-5, -156, 3, 0, Math.PI * 2);
  ctx.arc(10, -156, 3, 0, Math.PI * 2);
  ctx.fill();
  // Scarf.
  ctx.fillStyle = '#b4552d';
  rr(ctx, -24, -126, 52, 14, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -114); ctx.lineTo(44, -66); ctx.lineTo(28, -60); ctx.lineTo(8, -108);
  ctx.closePath(); ctx.fill();
  // Satchel with a rolled chart.
  ctx.fillStyle = '#6b4a2f';
  rr(ctx, -58, -84, 36, 42, 6);
  ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  rr(ctx, -52, -104, 10, 30, 5);
  ctx.fill();
  // Arm + lantern with a warm glow.
  ctx.strokeStyle = '#22425c';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(34, -118);
  ctx.quadraticCurveTo(66, -96, 74, -72);
  ctx.stroke();
  const glow = ctx.createRadialGradient(78, -52, 2, 78, -52, 62);
  glow.addColorStop(0, 'rgba(255,209,102,0.85)');
  glow.addColorStop(1, 'rgba(255,138,92,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(78, -52, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c2c34';
  ctx.lineWidth = 3;
  rr(ctx, 64, -74, 28, 40, 5);
  ctx.stroke();
  ctx.fillStyle = '#ffca7a';
  rr(ctx, 69, -68, 18, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.ellipse(78, -52, 5, 9 + Math.sin(time * 9) * 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemyFigure(ctx, enemy, x, groundY, time, scale = 1) {
  const bob = Math.sin(time * 1.9 + x * 0.01) * 4;
  const y = groundY + bob;
  shadow(ctx, x, groundY + 8, 66 * scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const body = enemy.hue;
  const dark = '#14202e';
  ctx.lineCap = 'round';

  if (enemy.shape === 'vesper') {
    // A lighthouse that walks: stone tower, burning eye, rock legs.
    ctx.fillStyle = '#3d4356';
    ctx.beginPath();
    ctx.moveTo(-34, 0); ctx.lineTo(-24, -190); ctx.lineTo(24, -190); ctx.lineTo(38, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#565e78';
    for (let i = 0; i < 5; i++) ctx.fillRect(-30 + i * 2, -168 + i * 36, 62 - i * 3, 12);
    ctx.fillStyle = '#2a2f42';
    ctx.beginPath();
    ctx.moveTo(-40, -190); ctx.lineTo(0, -238); ctx.lineTo(40, -190);
    ctx.closePath(); ctx.fill();
    const eyeGlow = ctx.createRadialGradient(0, -172, 2, 0, -172, 70);
    eyeGlow.addColorStop(0, 'rgba(255,209,102,0.95)');
    eyeGlow.addColorStop(1, 'rgba(255,93,115,0)');
    ctx.fillStyle = eyeGlow;
    ctx.beginPath(); ctx.arc(0, -172, 70, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(0, -172, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a1f2b';
    ctx.beginPath(); ctx.arc(0, -172, 7, 0, Math.PI * 2); ctx.fill();
    // Cracked ember seams + clawed arms.
    ctx.strokeStyle = EMBER; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -140); ctx.lineTo(-4, -104); ctx.lineTo(-16, -66); ctx.lineTo(-6, -20);
    ctx.moveTo(14, -128); ctx.lineTo(6, -88); ctx.lineTo(18, -44);
    ctx.stroke();
    ctx.strokeStyle = '#3d4356'; ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-30, -150); ctx.quadraticCurveTo(-78, -110, -70, -58);
    ctx.moveTo(30, -150); ctx.quadraticCurveTo(78, -116, 72, -64);
    ctx.stroke();
    ctx.fillStyle = '#565e78';
    for (const sx of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        ctx.beginPath();
        ctx.moveTo(sx * 70, -58);
        ctx.lineTo(sx * (84 + f * 7), -30 - f * 4);
        ctx.lineTo(sx * 62, -44);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (enemy.shape === 'eel' || enemy.shape === 'leviathan') {
    // Serpent body coiled out of the water.
    ctx.strokeStyle = body;
    ctx.lineWidth = enemy.shape === 'leviathan' ? 40 : 26;
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.quadraticCurveTo(-70, -80, -16, -104);
    ctx.quadraticCurveTo(38, -128, 30, -168);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-44, -34);
    ctx.quadraticCurveTo(-50, -84, -8, -102);
    ctx.stroke();
    // Head with jaw and teeth.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(38, -172, 34, 24, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(56, -162, 20, 10, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      const tx = 40 + i * 8;
      ctx.moveTo(tx, -170); ctx.lineTo(tx + 4, -158); ctx.lineTo(tx + 8, -170);
      ctx.closePath(); ctx.fill();
    }
    // Fins / ember crest.
    ctx.fillStyle = EMBER;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const fx = -46 + i * 26;
      const fy = -72 - i * 26;
      ctx.moveTo(fx, fy); ctx.lineTo(fx + 12, fy - 30); ctx.lineTo(fx + 22, fy + 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(30, -182, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  if (enemy.shape === 'moth' || enemy.shape === 'herald') {
    // Wings first, beating slowly.
    const flap = Math.sin(time * 5 + x) * 0.22;
    for (const sx of [-1, 1]) {
      ctx.save();
      ctx.rotate(sx * flap);
      const wing = ctx.createRadialGradient(sx * 60, -150, 6, sx * 60, -150, 86);
      wing.addColorStop(0, body);
      wing.addColorStop(1, 'rgba(20,32,46,0.15)');
      ctx.fillStyle = wing;
      ctx.beginPath();
      ctx.ellipse(sx * 62, -148, 66, 34, sx * -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx * 48, -96, 46, 24, sx * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,0.8)';
      ctx.beginPath();
      ctx.arc(sx * 84, -166, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Robed / bulky body shared by the rest, differentiated by props.
  const bulky = ['warden', 'angler'].includes(enemy.shape);
  const grad = ctx.createLinearGradient(0, -200, 0, 0);
  grad.addColorStop(0, body);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -198);
  ctx.quadraticCurveTo(bulky ? 66 : 46, -178, bulky ? 62 : 42, -70);
  ctx.quadraticCurveTo(70, -10, 76, 0);
  ctx.lineTo(-76, 0);
  ctx.quadraticCurveTo(-64, -80, bulky ? -62 : -42, -160);
  ctx.quadraticCurveTo(-36, -196, 0, -198);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Torn hem.
  ctx.fillStyle = 'rgba(8,16,26,0.55)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    const hx = -62 + i * 24;
    ctx.moveTo(hx, 0); ctx.lineTo(hx + 11, -20 - scatter(i, x) * 16); ctx.lineTo(hx + 22, 0);
    ctx.closePath(); ctx.fill();
  }
  // Head.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(0, -162, bulky ? 30 : 25, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, -178, bulky ? 34 : 28, Math.PI, Math.PI * 2);
  ctx.fill();
  // Glowing eyes.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(-9, -164, 4, 0, Math.PI * 2);
  ctx.arc(9, -164, 4, 0, Math.PI * 2);
  ctx.fill();
  // Mouth: jagged grin for angler/warden, stitched line otherwise.
  ctx.strokeStyle = 'rgba(243,233,210,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (bulky) {
    for (let i = 0; i < 6; i++) {
      const mx = -20 + i * 8;
      ctx.moveTo(mx, -140); ctx.lineTo(mx + 4, -130); ctx.lineTo(mx + 8, -140);
    }
  } else {
    ctx.moveTo(-12, -140); ctx.lineTo(12, -140);
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(-9 + i * 6, -146); ctx.lineTo(-9 + i * 6, -134);
    }
  }
  ctx.stroke();

  if (enemy.shape === 'angler') {
    // The lure: a stalk and a false lantern.
    ctx.strokeStyle = body; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -196);
    ctx.quadraticCurveTo(44, -228, 66, -196);
    ctx.stroke();
    const lure = ctx.createRadialGradient(68, -188, 2, 68, -188, 44);
    lure.addColorStop(0, 'rgba(160,240,255,0.95)');
    lure.addColorStop(1, 'rgba(107,227,255,0)');
    ctx.fillStyle = lure;
    ctx.beginPath(); ctx.arc(68, -188, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dff7ff';
    ctx.beginPath(); ctx.arc(68, -188, 8, 0, Math.PI * 2); ctx.fill();
  }
  if (enemy.shape === 'warden') {
    // Coral crown and barnacle shield.
    ctx.fillStyle = '#ff9d76';
    for (let i = 0; i < 5; i++) {
      const cx = -30 + i * 15;
      ctx.beginPath();
      ctx.moveTo(cx, -196); ctx.lineTo(cx + 6, -228 - (i % 2) * 12); ctx.lineTo(cx + 13, -196);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#2e5e4e';
    ctx.beginPath();
    ctx.ellipse(-56, -92, 30, 46, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TEAL; ctx.lineWidth = 3; ctx.stroke();
  }
  if (['scribe', 'archivist', 'hollow'].includes(enemy.shape)) {
    // A sodden book / chart held open.
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(0, -104);
    ctx.quadraticCurveTo(-42, -120, -52, -88);
    ctx.quadraticCurveTo(-26, -76, 0, -86);
    ctx.quadraticCurveTo(26, -76, 52, -88);
    ctx.quadraticCurveTo(42, -120, 0, -104);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(60,50,80,0.65)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-42, -102 + i * 8); ctx.lineTo(-8, -96 + i * 8);
      ctx.moveTo(8, -96 + i * 8); ctx.lineTo(42, -102 + i * 8);
      ctx.stroke();
    }
  }
  if (enemy.shape === 'herald') {
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(52, -190); ctx.lineTo(66, -40); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(50, -190); ctx.lineTo(62, -226); ctx.lineTo(66, -188);
    ctx.closePath(); ctx.fill();
  }
  if (enemy.shape === 'moth') {
    ctx.strokeStyle = body; ctx.lineWidth = 4;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 8, -188);
      ctx.quadraticCurveTo(sx * 34, -224, sx * 48, -212);
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(sx * 48, -212, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Arms.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-40, -128);
  ctx.quadraticCurveTo(-72, -92, -62, -52);
  ctx.moveTo(40, -128);
  ctx.quadraticCurveTo(72, -96, 64, -56);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function cardArt(ctx, def, x, y, w, h) {
  // A little procedural vignette per card type inside the art window.
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#1d3a52');
  grad.addColorStop(1, '#0d1c2c');
  rr(ctx, x, y, w, h, 7);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  rr(ctx, x, y, w, h, 7);
  ctx.clip();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(x + w * 0.78, y + h * 0.26, h * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(8,18,30,0.85)';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.42, x + w * 0.58, y + h);
  ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.6, x + w, y + h);
  ctx.closePath(); ctx.fill();
  const cx = x + w / 2;
  const cy = y + h * 0.52;
  if (def.type === 'attack') {
    // Crossed ember blades.
    ctx.strokeStyle = EMBER; ctx.lineWidth = Math.max(3, w * 0.045); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.22, cy + h * 0.28); ctx.lineTo(cx + w * 0.22, cy - h * 0.3);
    ctx.moveTo(cx + w * 0.22, cy + h * 0.28); ctx.lineTo(cx - w * 0.22, cy - h * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(cx, cy, w * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (def.type === 'skill') {
    // A chart-shield.
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.34);
    ctx.quadraticCurveTo(cx + w * 0.3, cy - h * 0.2, cx + w * 0.26, cy + h * 0.05);
    ctx.quadraticCurveTo(cx + w * 0.2, cy + h * 0.3, cx, cy + h * 0.4);
    ctx.quadraticCurveTo(cx - w * 0.2, cy + h * 0.3, cx - w * 0.26, cy + h * 0.05);
    ctx.quadraticCurveTo(cx - w * 0.3, cy - h * 0.2, cx, cy - h * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0d2b33'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.16, cy); ctx.lineTo(cx + w * 0.16, cy);
    ctx.moveTo(cx, cy - h * 0.22); ctx.lineTo(cx, cy + h * 0.26);
    ctx.stroke();
  } else if (def.type === 'power') {
    // A compass star.
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const radius = i % 2 === 0 ? h * 0.4 : h * 0.16;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(cx, cy, w * 0.06, 0, Math.PI * 2); ctx.fill();
  } else {
    // Curse: a drowned bell.
    ctx.fillStyle = '#8d7bb8';
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.05, w * 0.2, Math.PI, 0);
    ctx.lineTo(cx + w * 0.26, cy + h * 0.28);
    ctx.lineTo(cx - w * 0.26, cy + h * 0.28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4a86';
    ctx.beginPath(); ctx.arc(cx, cy + h * 0.34, w * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawCard(ctx, instance, x, y, w, h, {
  dimmed = false, selected = false, hovered = false,
} = {}) {
  const def = CARD_BY_ID[instance.id];
  const fx = cardFx(instance);
  ctx.save();
  if (hovered || selected) {
    ctx.shadowColor = selected ? GOLD : 'rgba(255,209,102,0.8)';
    ctx.shadowBlur = 22;
  }
  rr(ctx, x, y, w, h, 12);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, TYPE_COLOUR[def.type]);
  grad.addColorStop(1, '#101c2a');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = RARITY[def.rarity];
  ctx.lineWidth = selected ? 4 : 2.5;
  ctx.stroke();
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 9);
  ctx.strokeStyle = 'rgba(243,233,210,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cost orb.
  const orbR = Math.max(13, w * 0.13);
  const orb = ctx.createRadialGradient(x + orbR, y + orbR, 2, x + orbR, y + orbR, orbR + 4);
  orb.addColorStop(0, '#ffe9a8');
  orb.addColorStop(1, '#c46a1b');
  ctx.fillStyle = orb;
  ctx.beginPath(); ctx.arc(x + orbR + 2, y + orbR + 2, orbR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d3a10'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(def.cost), x + orbR + 2, y + orbR + 3, {
    size: orbR * 1.15, colour: '#2c1c05', align: 'center', weight: 800,
  });

  // Name + type line. Shrink the name until it fits between the cost orb
  // and the card edge — long names must never slide under either.
  const fullName = `${def.name}${instance.up ? '+' : ''}`;
  let nameSize = w > 150 ? 17 : w > 120 ? 15 : 12.5;
  ctx.font = `700 ${nameSize}px Georgia, serif`;
  while (ctx.measureText(fullName).width > w - orbR * 2 - 44 && nameSize > 9.5) {
    nameSize -= 0.5;
    ctx.font = `700 ${nameSize}px Georgia, serif`;
  }
  text(ctx, fullName, x + orbR * 2 + (w - orbR * 2) / 2, y + orbR + 2, {
    size: nameSize, align: 'center', weight: 700,
  });
  text(ctx, `${def.rarity} ${def.type}`.toUpperCase(), x + w / 2, y + orbR * 2 + 13, {
    size: Math.max(9, w * 0.07), colour: RARITY[def.rarity], align: 'center', weight: 700,
  });

  const artY = y + orbR * 2 + 24;
  const artH = h * 0.34;
  cardArt(ctx, def, x + 10, artY, w - 20, artH);

  // Effect text.
  ctx.font = `600 ${Math.max(11, w * 0.095)}px Georgia, serif`;
  let ty = artY + artH + 17;
  for (const line of describeFx(fx)) {
    ty = wrap(ctx, line, x + w / 2, ty, w - 18, Math.max(14, w * 0.115), {
      size: Math.max(11, w * 0.095), align: 'center', colour: INK,
    }) + Math.max(14, w * 0.115);
  }
  if (h > 180 && ty < y + h - 36) {
    wrap(ctx, def.flavour, x + w / 2, y + h - 24, w - 20, 13, {
      size: 10.5, align: 'center', colour: 'rgba(184,196,206,0.85)', weight: 400,
    });
  }
  if (dimmed) {
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(5,10,18,0.55)';
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Chrome: top bar, message, log
// ---------------------------------------------------------------------------

function topBar(ctx, regions, run, ui) {
  ctx.fillStyle = 'rgba(6,13,23,0.88)';
  ctx.fillRect(0, 0, W, 54);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.beginPath(); ctx.moveTo(0, 54); ctx.lineTo(W, 54); ctx.stroke();
  text(ctx, '✺ THE EMBER ATLAS', 18, 28, { size: 19, weight: 800, colour: GOLD });
  // HP.
  text(ctx, '♥', 300, 28, { size: 20, colour: '#ff5d73', align: 'center' });
  bar(ctx, 318, 18, 170, 19, run.hp / run.maxHp, run.hp / run.maxHp > 0.3 ? '#e84855' : '#ff8a5c');
  text(ctx, `${Math.max(0, run.hp)} / ${run.maxHp}`, 403, 28, {
    size: 14, align: 'center', weight: 800,
  });
  text(ctx, `⬤ ${run.gold} gold`, 530, 28, { size: 16, colour: GOLD, weight: 700 });
  const act = ACTS[actOf(Math.max(1, run.floor || 1))];
  text(ctx, run.floor ? `Floor ${run.floor} · ${act.name}` : act.name, 650, 28, {
    size: 15, colour: DIM,
  });
  // Relic + potion icons with hover titles handled by main via regions.
  run.relics.forEach((id, i) => {
    const x = 952 + i * 34;
    ctx.fillStyle = 'rgba(255,209,102,0.16)';
    ctx.beginPath(); ctx.arc(x, 27, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, RELIC_BY_ID[id].icon, x, 28, { size: 15, colour: GOLD, align: 'center' });
    regions.push({ x: x - 15, y: 12, w: 30, h: 30, action: 'inspect-relic', data: id, label: RELIC_BY_ID[id].name });
  });
  run.potions.forEach((id, i) => {
    const x = 952 + (run.relics.length + i) * 34;
    if (x > 1180) return;
    ctx.fillStyle = 'rgba(107,227,255,0.16)';
    ctx.beginPath(); ctx.arc(x, 27, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6be3ff'; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, POTION_BY_ID[id].icon, x, 28, { size: 15, colour: '#6be3ff', align: 'center' });
    regions.push({
      x: x - 15, y: 12, w: 30, h: 30,
      action: run.screen === 'combat' ? 'use-potion' : 'inspect-potion',
      data: i, label: POTION_BY_ID[id].name,
    });
  });
  text(ctx, `Deck ${run.deck.length} · D`, 1248, 28, { size: 14, colour: DIM, align: 'right' });
  if (ui.muted) text(ctx, 'muted', 1248, 66, { size: 12, colour: DIM, align: 'right' });
}

function messageLine(ctx, run, cx = W / 2, width = 760) {
  if (!run.message) return;
  panel(ctx, cx - width / 2, 62, width, 34, 'rgba(6,13,23,0.72)', 'rgba(127,212,193,0.35)');
  text(ctx, run.message, cx, 80, { size: 16.5, align: 'center', colour: INK });
}

function logLines(ctx, run, x, y, width) {
  const lines = run.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line, x, y + i * 19, {
      size: 13, colour: `rgba(184,196,206,${0.45 + i * 0.16})`, weight: 400,
    });
  });
  void width;
}

function statusChips(ctx, chips, cx, y) {
  const visible = chips.filter(([, v]) => v > 0);
  if (!visible.length) return;
  const widths = visible.map(([label]) => label.length * 7.4 + 16);
  const total = widths.reduce((a, b) => a + b, 0) + (visible.length - 1) * 6;
  let x = cx - total / 2;
  visible.forEach(([label], i) => {
    rr(ctx, x, y, widths[i], 21, 10);
    ctx.fillStyle = 'rgba(6,13,23,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, label, x + widths[i] / 2, y + 11, { size: 12, align: 'center', weight: 700 });
    x += widths[i] + 6;
  });
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function drawTitle(ctx, regions, run, ui, time) {
  drawCartographer(ctx, 300, 560, time, 1.35);
  // A fan of the starter cards.
  const fan = [
    { id: 'ember-strike', up: false }, { id: 'chart-guard', up: true },
    { id: 'kindling', up: false }, { id: 'vesper-bane', up: false },
  ];
  fan.forEach((instance, i) => {
    ctx.save();
    ctx.translate(880 + (i - 1.5) * 118, 470);
    ctx.rotate((i - 1.5) * 0.09);
    drawCard(ctx, instance, -75, -105, 150, 210);
    ctx.restore();
  });
  text(ctx, 'THE EMBER ATLAS', W / 2, 128, {
    size: 76, align: 'center', weight: 800, colour: GOLD,
  });
  text(ctx, 'Chart a drowned archipelago. Outwit its wardens. Snuff the Last Light.', W / 2, 182, {
    size: 20, align: 'center', colour: INK,
  });
  panel(ctx, 430, 216, 420, 118);
  const how = [
    'Sail a branching chart of 15 floors across three acts.',
    'Fight with a hand of 5 cards and 3 Energy each turn;',
    'read enemy intents, draft rewards, buy relics, rest,',
    'and face Vesper, the Last Light, on floor 15.',
  ];
  how.forEach((line, i) => text(ctx, line, W / 2, 244 + i * 24, {
    size: 15.5, align: 'center', colour: DIM, weight: 400,
  }));
  button(ctx, regions, W / 2 - 150, 362, 300, 58, '⚓  Begin the crossing', 'start', null, { size: 21 });
  text(ctx, `Seed ${run.seed} · click or press Enter · H help · D deck · P pause · 0 mute`, W / 2, 452, {
    size: 14, align: 'center', colour: DIM, weight: 400,
  });
  text(ctx, 'A roguelike deckbuilder of ember, brine and unfinished maps.', W / 2, 660, {
    size: 15, align: 'center', colour: 'rgba(184,196,206,0.8)', weight: 400,
  });
  void ui;
}

function mapPoint(node) {
  const x = 150 + node.x * 760;
  // Compressed so floor 15 clears the message line at the top.
  const y = 656 - (node.floor - 1) * 37.5;
  return { x, y };
}

function drawMap(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  // Act bands.
  ACTS.forEach((act, i) => {
    const top = 656 - (act.floors[1] - 1) * 37.5 - 21;
    const bottom = 656 - (act.floors[0] - 1) * 37.5 + 21;
    ctx.fillStyle = ['rgba(29,90,99,0.20)', 'rgba(107,50,38,0.20)', 'rgba(44,58,110,0.24)'][i];
    rr(ctx, 96, top, 868, bottom - top, 16);
    ctx.fill();
    text(ctx, act.name.toUpperCase(), 112, top + 16, {
      size: 13, colour: 'rgba(243,233,210,0.65)', weight: 700,
    });
  });
  const available = new Set(availableNodes(run).map((n) => n.id));
  // Edges.
  for (const node of run.map.nodes) {
    const from = mapPoint(node);
    for (const edgeId of node.edges) {
      const to = mapPoint(run.map.byId[edgeId]);
      const live = (run.nodeId === node.id && available.has(edgeId))
        || (run.nodeId === null && node.floor === 1);
      ctx.strokeStyle = live ? 'rgba(255,209,102,0.95)' : 'rgba(184,196,206,0.30)';
      ctx.lineWidth = live ? 3 : 1.6;
      ctx.setLineDash(live ? [] : [5, 6]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 - 8, to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Nodes. Unavailable rooms register no click region (a boss node must
  // never swallow clicks meant for the rooms actually on offer).
  for (const node of run.map.nodes) {
    const { x, y } = mapPoint(node);
    const meta = NODE_META[node.kind];
    const isAvailable = available.has(node.id);
    const isCurrent = run.nodeId === node.id;
    const radius = node.kind === 'boss' ? 25 : node.kind === 'elite' ? 19 : 16;
    if (isAvailable) {
      const pulse = 1 + Math.sin(time * 4) * 0.14;
      ctx.fillStyle = 'rgba(255,209,102,0.28)';
      ctx.beginPath(); ctx.arc(x, y, radius * 1.55 * pulse, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = node.visited ? '#233246' : '#101e30';
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isCurrent ? GOLD : meta.colour;
    ctx.lineWidth = isCurrent || isAvailable ? 3.2 : 2;
    ctx.stroke();
    text(ctx, node.visited && !isCurrent ? '✓' : meta.icon, x, y + 1, {
      size: node.kind === 'boss' ? 22 : 16,
      colour: node.visited && !isCurrent ? DIM : meta.colour, align: 'center', weight: 800,
    });
    if (isAvailable || node.kind === 'boss') {
      // Vesper's label goes above her node; below is floor 14's rest row.
      const labelY = node.kind === 'boss' ? y - radius - 11 : y + radius + 13;
      text(ctx, meta.label, x, labelY, {
        size: 12.5, colour: isAvailable ? GOLD : DIM, align: 'center', weight: 700,
      });
    }
    if (isAvailable) {
      regions.push({
        x: x - radius - 6, y: y - radius - 6,
        w: (radius + 6) * 2, h: (radius + 6) * 2,
        action: 'enter-node', data: node.id, label: meta.label,
      });
    }
  }
  if (run.nodeId !== null) {
    const here = mapPoint(run.map.byId[run.nodeId]);
    drawCartographer(ctx, here.x - 52, here.y + 26, time, 0.34);
  }
  // Legend + run summary.
  panel(ctx, 992, 104, 252, 492);
  text(ctx, 'THE CHART', 1118, 140, { size: 19, align: 'center', weight: 800, colour: GOLD });
  Object.entries(NODE_META).forEach(([kind, meta], i) => {
    const y = 178 + i * 34;
    ctx.fillStyle = '#101e30';
    ctx.beginPath(); ctx.arc(1030, y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = meta.colour; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, meta.icon, 1030, y + 1, { size: 14, colour: meta.colour, align: 'center', weight: 800 });
    text(ctx, kind === 'boss' ? 'Vesper, the Last Light' : meta.label, 1058, y, { size: 15 });
    void kind;
  });
  text(ctx, `Deck ${run.deck.length} cards`, 1118, 440, { size: 15, align: 'center', colour: DIM });
  text(ctx, `Relics ${run.relics.length} · Potions ${run.potions.length}`, 1118, 466, {
    size: 15, align: 'center', colour: DIM,
  });
  text(ctx, `Seed ${run.seed}`, 1118, 492, { size: 14, align: 'center', colour: DIM });
  wrap(ctx, 'Glowing rooms are reachable. The chart only ever sails upward — '
    + 'every choice leaves the other landings to the tide.',
  1118, 524, 218, 18, { size: 13, align: 'center', colour: DIM, weight: 400 });
  logLines(ctx, run, 24, 636, 300);
  void ui;
}

function enemySlots(count, boss) {
  if (boss) return [900];
  if (count === 1) return [880];
  if (count === 2) return [760, 1010];
  return [680, 880, 1080];
}

function drawCombat(ctx, regions, run, ui, time) {
  const c = run.combat;
  const groundY = 462;
  // Battlefield ledge.
  ctx.fillStyle = 'rgba(10,20,34,0.72)';
  ctx.beginPath();
  ctx.ellipse(W / 2, groundY + 16, 620, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.30)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Player.
  drawCartographer(ctx, 225, groundY, time, 1.08);
  text(ctx, 'The Cartographer', 225, groundY + 24, { size: 15, align: 'center', weight: 700 });
  bar(ctx, 145, groundY + 33, 160, 14, run.hp / run.maxHp, '#e84855');
  text(ctx, `${Math.max(0, run.hp)} / ${run.maxHp}`, 225, groundY + 40, {
    size: 12, align: 'center', weight: 800,
  });
  statusChips(ctx, [
    [`⛨ Block ${c.block}`, c.block], [`Str ${c.str}`, c.str], [`Dex ${c.dex}`, c.dex],
    [`Thorns ${c.thorns}`, c.thorns], [`Regen ${c.regen}`, c.regen],
    [`Vuln ${c.vuln}`, c.vuln], [`Weak ${c.weak}`, c.weak],
  ], 225, groundY + 51);

  // Enemies with intent badges.
  const slots = enemySlots(c.enemies.length, c.enemies.some((e) => e.boss));
  c.enemies.forEach((enemy, i) => {
    const x = slots[i];
    if (enemy.hp <= 0) {
      text(ctx, '✕', x, groundY - 70, { size: 44, colour: 'rgba(184,196,206,0.5)', align: 'center' });
      text(ctx, `${enemy.name} — sunk`, x, groundY + 30, { size: 13, colour: DIM, align: 'center' });
      return;
    }
    const scale = enemy.boss ? 1.18 : enemy.elite ? 1.08 : 0.96;
    drawEnemyFigure(ctx, enemy, x, groundY, time, scale);
    // Intent badge above the head.
    const intent = intentText(enemy);
    const hostile = enemy.intent?.kind === 'attack';
    const badgeW = Math.max(76, intent.length * 11 + 26);
    const badgeY = groundY - (enemy.boss ? 292 : 238) * scale;
    rr(ctx, x - badgeW / 2, badgeY, badgeW, 32, 16);
    ctx.fillStyle = hostile ? 'rgba(122,31,43,0.92)' : 'rgba(20,48,66,0.92)';
    ctx.fill();
    ctx.strokeStyle = hostile ? '#ff8a75' : TEAL;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, intent, x, badgeY + 17, { size: 17, align: 'center', weight: 800 });
    text(ctx, enemy.name, x, groundY + 24, { size: 15, align: 'center', weight: 700 });
    bar(ctx, x - 80, groundY + 33, 160, 14, enemy.hp / enemy.maxHp, '#ff8a5c');
    text(ctx, `${enemy.hp} / ${enemy.maxHp}`, x, groundY + 40, {
      size: 12, align: 'center', weight: 800,
    });
    statusChips(ctx, [
      [`⛨ ${enemy.block}`, enemy.block], [`Str ${enemy.str}`, enemy.str],
      [`Vuln ${enemy.vuln}`, enemy.vuln], [`Weak ${enemy.weak}`, enemy.weak],
      [`☠ Poison ${enemy.poison}`, enemy.poison],
    ], x, groundY + 51);
    if (ui.selectedCard !== null && ui.selectedCard !== undefined) {
      ctx.strokeStyle = `rgba(255,209,102,${0.65 + Math.sin(time * 6) * 0.3})`;
      ctx.lineWidth = 3;
      rr(ctx, x - 92, groundY - 235 * scale, 184, 235 * scale, 18);
      ctx.stroke();
    }
    regions.push({
      x: x - 92, y: groundY - 240 * scale, w: 184, h: 300 * scale,
      action: 'target-enemy', data: i, label: enemy.name,
    });
  });

  // Incoming-damage panel + turn.
  const incoming = incomingDamage(run);
  panel(ctx, 872, 64, 384, 52, 'rgba(40,14,20,0.88)', 'rgba(255,138,117,0.55)');
  text(ctx, `Turn ${c.turn} · Incoming: ${incoming} damage`, 1064, 82, {
    size: 17, align: 'center', weight: 800, colour: incoming > 0 ? '#ffb3a3' : TEAL,
  });
  text(ctx, incoming > c.block
    ? `${incoming - c.block} will get through your ${c.block} Block`
    : 'Your Block covers the whole volley', 1064, 103, {
    size: 13.5, align: 'center', colour: DIM, weight: 400,
  });
  // Narrower, left-shifted so it never slides under the incoming panel.
  messageLine(ctx, run, 448, 800);
  logLines(ctx, run, 24, 120, 340);

  // Energy orb.
  const orbX = 78;
  const orbY = 606;
  const orbGrad = ctx.createRadialGradient(orbX - 12, orbY - 14, 6, orbX, orbY, 52);
  orbGrad.addColorStop(0, '#ffe9a8');
  orbGrad.addColorStop(0.6, '#f39c3c');
  orbGrad.addColorStop(1, '#9a4d12');
  ctx.fillStyle = orbGrad;
  ctx.beginPath(); ctx.arc(orbX, orbY, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, `${c.energy}/${c.maxEnergy}`, orbX, orbY - 4, {
    size: 27, align: 'center', weight: 800, colour: '#2c1c05',
  });
  text(ctx, 'ENERGY', orbX, orbY + 22, { size: 11, align: 'center', weight: 800, colour: '#5d3a10' });

  // Piles.
  const pile = (x, label, count, colour) => {
    rr(ctx, x, 560, 74, 104, 10);
    ctx.fillStyle = '#16283c';
    ctx.fill();
    ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '✺', x + 37, 596, { size: 30, colour, align: 'center' });
    text(ctx, String(count), x + 37, 630, { size: 20, align: 'center', weight: 800 });
    text(ctx, label, x + 37, 650, { size: 11.5, align: 'center', colour: DIM, weight: 700 });
  };
  pile(142, 'DRAW', c.drawPile.length, TEAL);
  pile(1064, 'DISCARD', c.discardPile.length, '#ff8a75');
  if (c.exhaustPile.length) {
    text(ctx, `Exhausted ${c.exhaustPile.length}`, 1101, 548, {
      size: 12.5, align: 'center', colour: DIM,
    });
  }

  // Hand of cards, fanned along the bottom.
  const hand = c.hand;
  const cardW = hand.length > 6 ? 128 : 144;
  const cardH = cardW * 1.34;
  const gap = hand.length > 1 ? Math.min(cardW + 10, 620 / (hand.length - 1)) : 0;
  const startX = W / 2 - (gap * (hand.length - 1)) / 2 - cardW / 2;
  hand.forEach((instance, i) => {
    const hovered = ui.hoverIndex === i;
    const selected = ui.selectedCard === i;
    const x = startX + i * gap;
    const arc = Math.abs(i - (hand.length - 1) / 2) * 7;
    const y = 706 - cardH + arc - (hovered ? 30 : 0) - (selected ? 44 : 0);
    drawCard(ctx, instance, x, y, cardW, cardH, {
      dimmed: !canPlay(run, i), selected, hovered,
    });
    // Number-key hint.
    ctx.fillStyle = 'rgba(6,13,23,0.85)';
    ctx.beginPath(); ctx.arc(x + cardW - 14, y + 14, 12, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(i + 1), x + cardW - 14, y + 15, { size: 13, align: 'center', weight: 800 });
    regions.push({
      x, y, w: cardW, h: cardH, action: 'hand-card', data: i,
      label: CARD_BY_ID[instance.id].name,
    });
  });
  if (ui.selectedCard !== null && ui.selectedCard !== undefined) {
    text(ctx, 'Choose a target — or press Esc to cancel', W / 2, 492, {
      size: 16, align: 'center', colour: GOLD, weight: 700,
    });
  }
  button(ctx, regions, 1064, 478, 168, 54, 'End Turn ⏎', 'end-turn', null, { size: 19 });
}

function drawReward(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  text(ctx, run.reward.fromElite ? 'ELITE SALVAGE' : 'SALVAGE', W / 2, 138, {
    size: 40, align: 'center', weight: 800, colour: GOLD,
  });
  text(ctx, `+${run.reward.gold} gold${run.reward.potionId ? ` · potion: ${POTION_BY_ID[run.reward.potionId].name}` : ''}`
    + `${run.reward.relicId ? ` · relic: ${RELIC_BY_ID[run.reward.relicId].name}` : ''}`,
  W / 2, 176, { size: 18, align: 'center', colour: TEAL });
  text(ctx, 'Choose one card for your deck:', W / 2, 212, { size: 17, align: 'center', colour: DIM });
  const choices = run.reward.choices;
  const cardW = 196;
  const cardH = 272;
  const totalW = choices.length * cardW + (choices.length - 1) * 26;
  choices.forEach((id, i) => {
    const x = W / 2 - totalW / 2 + i * (cardW + 26);
    const lift = ui.hoverIndex === i ? -12 : 0;
    drawCard(ctx, { id, up: false }, x, 238 + lift, cardW, cardH, { hovered: ui.hoverIndex === i });
    regions.push({ x, y: 238 + lift, w: cardW, h: cardH, action: 'reward-card', data: i, label: CARD_BY_ID[id].name });
  });
  button(ctx, regions, W / 2 - 110, 548, 220, 50, 'Skip (take gold only)', 'skip-reward', null, {
    fill: '#24506b', size: 16,
  });
  drawCartographer(ctx, 120, 620, time, 0.8);
  logLines(ctx, run, 24, 120, 340);
}

function drawShop(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  text(ctx, 'THE SMUGGLER\'S BARGE', W / 2, 132, {
    size: 38, align: 'center', weight: 800, colour: GOLD,
  });
  text(ctx, `"Charts, relics, potions — and I'll burn a page for you. ${run.gold} gold in your purse."`,
    W / 2, 168, { size: 16.5, align: 'center', colour: DIM, weight: 400 });
  const items = run.shop.items;
  // Card stock across the top.
  items.slice(0, 4).forEach((item, i) => {
    const x = 196 + i * 232;
    drawCard(ctx, { id: item.id, up: false }, x, 196, 188, 260, {
      dimmed: item.sold || run.gold < item.price, hovered: ui.hoverIndex === i,
    });
    if (item.sold) text(ctx, 'SOLD', x + 94, 326, { size: 30, align: 'center', weight: 800, colour: GOLD });
    text(ctx, `⬤ ${item.price}`, x + 94, 478, {
      size: 19, align: 'center', weight: 800,
      colour: run.gold >= item.price && !item.sold ? GOLD : '#ff8a75',
    });
    if (!item.sold) {
      regions.push({ x, y: 196, w: 188, h: 300, action: 'shop-item', data: i, label: CARD_BY_ID[item.id].name });
    }
  });
  // Relics, potion, removal along the bottom.
  items.slice(4).forEach((item, j) => {
    const i = j + 4;
    const x = 196 + j * 232;
    const y = 512;
    panel(ctx, x, y, 208, 118, item.sold ? 'rgba(20,30,44,0.7)' : PANEL);
    let title = '';
    let body = '';
    let icon = '';
    if (item.kind === 'relic') {
      title = RELIC_BY_ID[item.id].name;
      body = RELIC_BY_ID[item.id].text;
      icon = RELIC_BY_ID[item.id].icon;
    } else if (item.kind === 'potion') {
      title = POTION_BY_ID[item.id].name;
      body = POTION_BY_ID[item.id].text;
      icon = POTION_BY_ID[item.id].icon;
    } else {
      title = 'Card Removal';
      body = 'Burn your worst page (curse first, then a starter).';
      icon = '♨';
    }
    text(ctx, icon, x + 30, y + 30, { size: 26, colour: GOLD, align: 'center' });
    text(ctx, title, x + 56, y + 30, { size: 16.5, weight: 700 });
    ctx.font = '400 13px Georgia, serif';
    wrap(ctx, body, x + 14, y + 58, 182, 17, { size: 13, colour: DIM, weight: 400 });
    text(ctx, item.sold ? 'SOLD' : `⬤ ${item.price}`, x + 104, y + 104, {
      size: 17, align: 'center', weight: 800,
      colour: item.sold ? DIM : run.gold >= item.price ? GOLD : '#ff8a75',
    });
    if (!item.sold) {
      regions.push({ x, y, w: 208, h: 118, action: 'shop-item', data: i, label: title });
    }
  });
  button(ctx, regions, 1064, 620, 180, 52, 'Leave shop →', 'leave-shop', null, { size: 17 });
  drawCartographer(ctx, 96, 640, time, 0.72);
  logLines(ctx, run, 24, 120, 340);
}

function drawRest(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  text(ctx, 'A DRY LEDGE', W / 2, 140, { size: 42, align: 'center', weight: 800, colour: TEAL });
  // Campfire.
  const fx = W / 2;
  const fy = 420;
  const glow = ctx.createRadialGradient(fx, fy - 40, 4, fx, fy - 40, 150);
  glow.addColorStop(0, 'rgba(255,180,90,0.75)');
  glow.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(fx, fy - 40, 150, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fx - 56, fy + 16); ctx.lineTo(fx + 50, fy - 8);
  ctx.moveTo(fx + 56, fy + 16); ctx.lineTo(fx - 50, fy - 8);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const flameH = 74 - i * 18 + Math.sin(time * 8 + i * 2) * 8;
    ctx.fillStyle = ['#ff7a3c', '#ffa53c', '#ffe9a8'][i];
    ctx.beginPath();
    ctx.moveTo(fx - 30 + i * 10, fy);
    ctx.quadraticCurveTo(fx - 8 + i * 4, fy - flameH, fx + 4, fy - flameH - 18);
    ctx.quadraticCurveTo(fx + 26 - i * 8, fy - flameH * 0.5, fx + 30 - i * 10, fy);
    ctx.closePath(); ctx.fill();
  }
  drawCartographer(ctx, fx - 190, fy + 60, time, 0.95);
  const healAmount = Math.round(run.maxHp * 0.35);
  button(ctx, regions, 250, 520, 340, 64,
    `☾ Rest — heal ${healAmount} HP`, 'rest-heal', null, { fill: '#1d5a4e', size: 19 });
  text(ctx, `HP ${Math.max(0, run.hp)} / ${run.maxHp}`, 420, 606, {
    size: 15, align: 'center', colour: DIM,
  });
  // Upgrade: a compact grid of upgradable cards on the right.
  panel(ctx, 660, 196, 520, 424);
  text(ctx, '✦ Hone a card instead (upgrade +)', 920, 228, {
    size: 18, align: 'center', weight: 700, colour: GOLD,
  });
  const upgradable = run.deck
    .map((instance, i) => ({ instance, i }))
    .filter(({ instance }) => !instance.up && CARD_BY_ID[instance.id].type !== 'curse');
  upgradable.slice(0, 12).forEach(({ instance, i }, j) => {
    const x = 684 + (j % 4) * 124;
    const y = 252 + Math.floor(j / 4) * 122;
    drawCard(ctx, instance, x, y, 112, 112, { hovered: ui.hoverIndex === j });
    regions.push({
      x, y, w: 112, h: 112, action: 'rest-upgrade', data: i,
      label: CARD_BY_ID[instance.id].name,
    });
  });
  if (!upgradable.length) {
    text(ctx, 'Every card is already honed.', 920, 360, { size: 16, align: 'center', colour: DIM });
  }
  logLines(ctx, run, 24, 120, 340);
}

function drawEvent(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  panel(ctx, 290, 128, 700, 470);
  text(ctx, run.event.title, W / 2, 178, { size: 36, align: 'center', weight: 800, colour: '#c9a7ff' });
  ctx.font = '400 17px Georgia, serif';
  wrap(ctx, run.event.body, W / 2, 226, 600, 25, {
    size: 17, align: 'center', colour: INK, weight: 400,
  });
  run.event.choices.forEach((choice, i) => {
    const y = 330 + i * 84;
    const hovered = ui.hoverIndex === i;
    rr(ctx, 370, y, 540, 68, 12);
    ctx.fillStyle = hovered ? 'rgba(91,58,122,0.85)' : 'rgba(24,36,54,0.9)';
    ctx.fill();
    ctx.strokeStyle = '#c9a7ff'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, `${i + 1}. ${choice.label}`, 396, y + 24, { size: 18, weight: 700 });
    text(ctx, choice.desc, 396, y + 48, { size: 14.5, colour: GOLD, weight: 600 });
    regions.push({ x: 370, y, w: 540, h: 68, action: 'event-choice', data: i, label: choice.label });
  });
  drawCartographer(ctx, 150, 620, time, 0.85);
  logLines(ctx, run, 24, 120, 340);
}

function drawTreasure(ctx, regions, run, ui, time) {
  messageLine(ctx, run);
  text(ctx, 'TREASURE', W / 2, 150, { size: 44, align: 'center', weight: 800, colour: '#6be3ff' });
  // Chest.
  const cx = W / 2;
  const cy = 400;
  const glow = ctx.createRadialGradient(cx, cy - 60, 6, cx, cy - 60, 230);
  glow.addColorStop(0, 'rgba(255,209,102,0.65)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy - 60, 230, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  rr(ctx, cx - 150, cy - 40, 300, 130, 14); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#8a613c';
  ctx.beginPath();
  ctx.moveTo(cx - 150, cy - 40);
  ctx.quadraticCurveTo(cx, cy - 150, cx + 150, cy - 40);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = GOLD;
  rr(ctx, cx - 26, cy - 66, 52, 66, 8); ctx.fill();
  ctx.fillStyle = '#5d3a10';
  ctx.beginPath(); ctx.arc(cx, cy - 40, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 4, cy - 40, 8, 22);
  for (let i = 0; i < 14; i++) {
    const gx = cx - 130 + scatter(i, 21) * 260;
    const gy = cy + 96 + scatter(i, 22) * 26;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(gx, gy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b57f1e'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  const relicName = run.treasure?.relicId ? RELIC_BY_ID[run.treasure.relicId].name : null;
  text(ctx, `Inside: ${run.treasure?.gold ?? 0} gold${relicName ? ` and the ${relicName}` : ''}`,
    W / 2, 560, { size: 20, align: 'center', colour: INK });
  button(ctx, regions, W / 2 - 140, 596, 280, 56, 'Take the treasure', 'take-treasure', null, { size: 19 });
  drawCartographer(ctx, 240, 600, time, 0.95);
  void ui;
}

function drawEnd(ctx, regions, run, ui, time, won) {
  drawCartographer(ctx, W / 2 - 330, 560, time, 1.25);
  if (won) {
    // Vesper, dimmed and bowed.
    ctx.save();
    ctx.globalAlpha = 0.55;
    drawEnemyFigure(ctx, { shape: 'vesper', hue: '#ffd166', name: 'Vesper' }, W / 2 + 330, 560, time, 1.1);
    ctx.restore();
  }
  text(ctx, won ? 'THE ATLAS IS COMPLETE' : 'THE CHART IS LOST', W / 2, 150, {
    size: 52, align: 'center', weight: 800, colour: won ? GOLD : '#ff8a75',
  });
  text(ctx, won
    ? 'Vesper, the Last Light, dims to an ember. The drowned world is charted — by you.'
    : `The embers close over the chart on floor ${run.floor}. The shoals keep their secrets.`,
  W / 2, 202, { size: 18, align: 'center', colour: INK });
  panel(ctx, W / 2 - 260, 240, 520, 252);
  const rows = [
    ['Seed', String(run.seed)],
    ['Floor reached', `${run.floor} / 15`],
    ['Combats fought', String(run.stats.combats)],
    ['Elites felled', String(run.stats.elites)],
    ['Cards played', String(run.stats.cardsPlayed)],
    ['Deck size', String(run.deck.length)],
    ['Relics gathered', String(run.relics.length)],
    ['Gold earned', String(run.stats.goldEarned)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 272 + i * 27;
    text(ctx, label, W / 2 - 220, y, { size: 16, colour: DIM });
    text(ctx, value, W / 2 + 220, y, { size: 16, align: 'right', weight: 800 });
  });
  button(ctx, regions, W / 2 - 170, 528, 340, 58, '↻ Chart a new crossing (R)', 'restart', null, { size: 19 });
  void ui;
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function drawDeckOverlay(ctx, regions, run) {
  ctx.fillStyle = 'rgba(4,9,16,0.86)';
  ctx.fillRect(0, 54, W, H - 54);
  text(ctx, `YOUR DECK — ${run.deck.length} cards`, W / 2, 92, {
    size: 28, align: 'center', weight: 800, colour: GOLD,
  });
  const sorted = [...run.deck].sort((a, b) =>
    CARD_BY_ID[a.id].name.localeCompare(CARD_BY_ID[b.id].name));
  const cols = 8;
  const cardW = 138;
  const cardH = 150;
  sorted.slice(0, 32).forEach((instance, i) => {
    const x = 72 + (i % cols) * (cardW + 8);
    const y = 122 + Math.floor(i / cols) * (cardH + 10);
    drawCard(ctx, instance, x, y, cardW, cardH);
  });
  if (sorted.length > 32) {
    text(ctx, `…and ${sorted.length - 32} more`, W / 2, 692, {
      size: 15, align: 'center', colour: DIM,
    });
  }
  button(ctx, regions, W - 190, 66, 150, 42, 'Close (D)', 'close-overlay', null, {
    fill: '#24506b', size: 15,
  });
}

function drawHelpOverlay(ctx, regions) {
  ctx.fillStyle = 'rgba(4,9,16,0.88)';
  ctx.fillRect(0, 54, W, H - 54);
  panel(ctx, 300, 96, 680, 540);
  text(ctx, 'HOW TO CHART', W / 2, 140, { size: 32, align: 'center', weight: 800, colour: GOLD });
  const lines = [
    ['Goal', 'Climb 15 floors of branching rooms and defeat Vesper, the Last Light.'],
    ['Map', 'Click a glowing room to sail there. The chart only sails upward.'],
    ['Combat', 'You draw 5 cards and have 3 Energy each turn. Click a card,'],
    ['', 'then click its target (or press 1–9). Enter ends your turn.'],
    ['Intents', 'The badge over each enemy shows its next move: ⚔ damage,'],
    ['', 'defend, buff or hex. The red panel totals incoming damage.'],
    ['Statuses', 'Block absorbs damage. Vulnerable: +50% taken. Weak: −25% dealt.'],
    ['', 'Poison ticks through Block. Strength/Dexterity empower cards.'],
    ['Deckbuilding', 'Draft 1 of 3 cards after fights, buy relics and potions,'],
    ['', 'remove weak pages, rest to heal or upgrade a card (+).'],
    ['Keys', 'D deck · H help · P pause · 0 mute · R restart · Esc cancel'],
  ];
  lines.forEach(([label, body], i) => {
    const y = 190 + i * 34;
    if (label) text(ctx, label, 350, y, { size: 16, weight: 800, colour: TEAL });
    text(ctx, body, 520, y, { size: 16, colour: INK, weight: 400 });
  });
  button(ctx, regions, W / 2 - 90, 584, 180, 44, 'Close (H)', 'close-overlay', null, {
    fill: '#24506b', size: 16,
  });
}

function drawPauseOverlay(ctx, regions) {
  ctx.fillStyle = 'rgba(4,9,16,0.78)';
  ctx.fillRect(0, 54, W, H - 54);
  text(ctx, 'PAUSED', W / 2, 300, { size: 54, align: 'center', weight: 800, colour: GOLD });
  text(ctx, 'The tide waits for no cartographer. Well — except now.', W / 2, 350, {
    size: 17, align: 'center', colour: DIM, weight: 400,
  });
  button(ctx, regions, W / 2 - 120, 396, 240, 54, 'Resume (P)', 'close-overlay', null, { size: 18 });
}

function drawFloaters(ctx, ui) {
  for (const floater of ui.floaters ?? []) {
    const alpha = Math.max(0, 1 - floater.age / 1.15);
    const colours = {
      hit: '#ff8a75', block: '#6be3ff', good: '#9fe870', hex: '#c9a7ff',
    };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 27px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4,9,16,0.85)';
    const y = floater.y - floater.age * 56;
    ctx.strokeText(floater.text, floater.x, y);
    ctx.fillStyle = colours[floater.tone] ?? INK;
    ctx.fillText(floater.text, floater.x, y);
    ctx.restore();
  }
}

function drawTooltip(ctx, ui) {
  if (!ui.tooltip) return;
  const { title, body, x, y } = ui.tooltip;
  ctx.font = '400 13.5px Georgia, serif';
  const width = Math.min(300, Math.max(190, ctx.measureText(body).width + 28));
  const tx = Math.min(W - width - 12, Math.max(12, x - width / 2));
  const ty = Math.min(H - 96, y + 22);
  panel(ctx, tx, ty, width, 78, 'rgba(6,13,23,0.95)');
  text(ctx, title, tx + 14, ty + 20, { size: 15.5, weight: 800, colour: GOLD });
  wrap(ctx, body, tx + 14, ty + 42, width - 28, 17, { size: 13.5, colour: DIM, weight: 400 });
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function render(ctx, run, ui, time) {
  const regions = [];
  ctx.save();
  if (ui.shake > 0) {
    const magnitude = ui.shake * 9;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }
  backdrop(ctx, run, time);
  switch (run.screen) {
    case 'title': drawTitle(ctx, regions, run, ui, time); break;
    case 'map': drawMap(ctx, regions, run, ui, time); break;
    case 'combat': drawCombat(ctx, regions, run, ui, time); break;
    case 'reward': drawReward(ctx, regions, run, ui, time); break;
    case 'shop': drawShop(ctx, regions, run, ui, time); break;
    case 'rest': drawRest(ctx, regions, run, ui, time); break;
    case 'event': drawEvent(ctx, regions, run, ui, time); break;
    case 'treasure': drawTreasure(ctx, regions, run, ui, time); break;
    case 'victory': drawEnd(ctx, regions, run, ui, time, true); break;
    case 'defeat': drawEnd(ctx, regions, run, ui, time, false); break;
    default: break;
  }
  drawFloaters(ctx, ui);
  ctx.restore();
  topBar(ctx, regions, run, ui);
  if (ui.overlay === 'deck') drawDeckOverlay(ctx, regions, run);
  else if (ui.overlay === 'help') drawHelpOverlay(ctx, regions);
  else if (ui.overlay === 'pause') drawPauseOverlay(ctx, regions);
  drawTooltip(ctx, ui);
  return regions;
}
