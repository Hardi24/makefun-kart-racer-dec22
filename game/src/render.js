// Canvas renderer: camera-follow top-down view of Ember Bay Circuit at golden hour,
// HUD (position, lap counter, timer, item slot, minimap), menu and results screens.
// Everything is drawn with paths and gradients — no image files.
import { ITEMS, formatTime, ordinal } from './race.js';
import { TOTAL_LAPS } from './track.js';

export const VIEW_W = 1280, VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(24, 18, 38, ${alpha})`;
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,12,30,0.55)';
  ctx.fillText(str, x + 2, y + 3);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1, offX = 0, offY = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    offX = (canvas.width - VIEW_W * scale) / 2;
    offY = (canvas.height - VIEW_H * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawTrackPath(state, width, style, dash = null, dashOffset = 0) {
    const { samples } = state.track;
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash(dash || []);
    ctx.lineDashOffset = dashOffset;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawScenery(state, cam) {
    for (const item of state.scenery) {
      if (item.x < cam.x - 760 || item.x > cam.x + 760 || item.y < cam.y - 520 || item.y > cam.y + 520) continue;
      const { x, y, r } = item;
      if (item.kind === 'tree') {
        ctx.fillStyle = 'rgba(30,60,30,0.35)';
        ctx.beginPath(); ctx.ellipse(x + 8, y + 10, r * 1.05, r * 0.8, 0, 0, 6.29); ctx.fill();
        const greens = ['#2e7d4f', '#35965e', '#27784a', '#3fae6a'];
        ctx.fillStyle = greens[Math.floor(item.hue * 4) % 4];
        for (const [dx, dy, rr] of [[0, 0, 1], [-0.55, 0.25, 0.68], [0.55, 0.2, 0.72], [0.1, -0.5, 0.66]]) {
          ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, r * rr, 0, 6.29); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,190,90,0.5)';
        ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.42, 0, 6.29); ctx.fill();
      } else if (item.kind === 'flower') {
        const cols = ['#ffd166', '#ef476f', '#ffffff', '#c77dff'];
        ctx.fillStyle = cols[Math.floor(item.hue * 4) % 4];
        for (let i = 0; i < 5; i++) {
          const a = item.spin + i * 1.7;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, 3.4, 0, 6.29); ctx.fill();
        }
      } else if (item.kind === 'rock') {
        ctx.fillStyle = '#8d8fa3';
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, item.spin, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#a7a9bd';
        ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.25, r * 0.55, r * 0.38, item.spin, 0, 6.29); ctx.fill();
      } else if (item.kind === 'tent') {
        const cols = ['#e4572e', '#118ab2', '#ef476f', '#06d6a0'];
        ctx.save(); ctx.translate(x, y); ctx.rotate(item.spin);
        ctx.fillStyle = 'rgba(30,40,30,0.3)'; ctx.fillRect(-r + 5, -r * 0.6 + 7, r * 2, r * 1.2);
        ctx.fillStyle = cols[Math.floor(item.hue * 4) % 4];
        ctx.beginPath(); ctx.moveTo(-r, r * 0.6); ctx.lineTo(0, -r * 0.75); ctx.lineTo(r, r * 0.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.moveTo(-r * 0.32, r * 0.6); ctx.lineTo(0, -r * 0.1); ctx.lineTo(r * 0.32, r * 0.6); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (item.kind === 'tyres') {
        for (const [dx, dy] of [[0, 0], [13, 5], [4, 13]]) {
          ctx.fillStyle = '#26262e';
          ctx.beginPath(); ctx.arc(x + dx, y + dy, 11, 0, 6.29); ctx.fill();
          ctx.fillStyle = item.hue < 0.5 ? '#e4572e' : '#f4f4f4';
          ctx.beginPath(); ctx.arc(x + dx, y + dy, 5.5, 0, 6.29); ctx.fill();
        }
      }
    }
  }

  function drawStartLine(state) {
    const { samples, width } = state.track;
    const p = samples[0];
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    const cell = width / 8;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 ? '#181820' : '#f8f8f8';
        ctx.fillRect(-row * 15 - 7, -width / 2 + col * cell, 15, cell);
      }
    }
    // Start gantry: two posts and a banner across the line.
    ctx.fillStyle = '#3a2e5c';
    ctx.fillRect(-12, -width / 2 - 46, 14, 40);
    ctx.fillRect(-12, width / 2 + 6, 14, 40);
    ctx.restore();
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#e4572e';
    roundRect(ctx, -width / 2 - 40, -26, width + 80, 40, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 27px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★ SUNSET SPROCKET GP ★', 0, -5);
    ctx.restore();
  }

  function drawItemBox(box, time) {
    const bobY = Math.sin(time * 3.2 + box.bob) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bobY); ctx.rotate(Math.sin(time * 2 + box.bob) * 0.16);
    ctx.fillStyle = 'rgba(20,30,20,0.35)';
    ctx.beginPath(); ctx.ellipse(3, 20 - bobY, 19, 7, 0, 0, 6.29); ctx.fill();
    const grad = ctx.createLinearGradient(-18, -18, 18, 18);
    grad.addColorStop(0, '#ffe66d'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
    ctx.fillStyle = grad;
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7c3f00';
    ctx.font = '900 27px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }

  function drawKart(kart, time) {
    ctx.save(); ctx.translate(kart.x, kart.y);
    // Shadow + shield bubble under/over the body.
    ctx.fillStyle = 'rgba(18,26,18,0.38)';
    ctx.beginPath(); ctx.ellipse(4, 7, 27, 17, kart.angle, 0, 6.29); ctx.fill();
    ctx.rotate(kart.angle);
    // Wheels (front pair turns with steering).
    ctx.fillStyle = '#1c1c22';
    for (const [wx, wy, front] of [[15, -17, 1], [15, 17, 1], [-16, -18, 0], [-16, 18, 0]]) {
      ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(kart.steerVis * 0.42);
      roundRect(ctx, -8, -5, 16, 10, 4); ctx.fill();
      ctx.fillStyle = '#cfd2dc'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#1c1c22';
      ctx.restore();
    }
    // Body: nose, side pods, seat, spoiler.
    const grad = ctx.createLinearGradient(-24, 0, 28, 0);
    grad.addColorStop(0, kart.trim); grad.addColorStop(0.5, kart.color); grad.addColorStop(1, kart.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.quadraticCurveTo(28, -13, 12, -15);
    ctx.lineTo(-14, -16); ctx.quadraticCurveTo(-26, -14, -26, 0);
    ctx.quadraticCurveTo(-26, 14, -14, 16); ctx.lineTo(12, 15);
    ctx.quadraticCurveTo(28, 13, 30, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(16, 0, 11, 6.5, 0, 0, 6.29); ctx.fill(); // nose stripe
    ctx.fillStyle = kart.trim;
    roundRect(ctx, -30, -19, 9, 38, 3); ctx.fill();                       // spoiler
    ctx.fillStyle = '#2b2b35';
    roundRect(ctx, -13, -10, 17, 20, 6); ctx.fill();                      // seat
    // Driver: suit, arms, helmet with visor.
    ctx.fillStyle = kart.trim;
    ctx.beginPath(); ctx.ellipse(-3, 0, 10, 9, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = kart.trim; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(11, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(11, 6); ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.beginPath(); ctx.arc(12, 0, 6.5, 0, 6.29); ctx.fill();            // steering wheel
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, 6.29); ctx.fill();          // helmet
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-4, 0, 10.5, 4.2, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1d3557';
    ctx.beginPath(); ctx.ellipse(2.5, 0, 5, 7.5, 0, -1.25, 1.25); ctx.fill(); // visor
    if (kart.boost > 0) {
      ctx.fillStyle = 'rgba(255,140,66,0.85)';
      ctx.beginPath(); ctx.moveTo(-28, -7); ctx.lineTo(-52 - Math.sin(time * 40) * 7, 0); ctx.lineTo(-28, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,0.9)';
      ctx.beginPath(); ctx.moveTo(-28, -4); ctx.lineTo(-42, 0); ctx.lineTo(-28, 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (kart.shield > 0) {
      ctx.strokeStyle = 'rgba(155,231,255,0.9)'; ctx.lineWidth = 3.5;
      ctx.fillStyle = 'rgba(155,231,255,0.16)';
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 36 + Math.sin(time * 5) * 2, 0, 6.29); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(kart.x - 13, kart.y - 15, 6, 0, 6.29); ctx.fill();
    }
    if (kart.spin > 0) {
      text(ctx, '✦ ✦', kart.x, kart.y - 38, 19, '#ffd166', 'center');
    }
    // Name tag (yours is highlighted with a bouncing arrow).
    if (kart.isPlayer) {
      const bounce = Math.sin(time * 5) * 4;
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.moveTo(kart.x - 10, kart.y - 52 + bounce);
      ctx.lineTo(kart.x + 10, kart.y - 52 + bounce);
      ctx.lineTo(kart.x, kart.y - 38 + bounce);
      ctx.closePath(); ctx.fill();
      text(ctx, 'YOU', kart.x, kart.y - 66 + bounce, 17, '#ffcf3f', 'center', 900);
    } else {
      text(ctx, kart.name, kart.x, kart.y - 34, 14, 'rgba(255,255,255,0.92)', 'center', 700);
    }
  }

  function drawWorld(state, cam, time) {
    // Grass with mowing stripes and a warm sunset wash.
    ctx.fillStyle = '#4c9a52';
    ctx.fillRect(cam.x - VIEW_W / 2 - 60, cam.y - VIEW_H / 2 - 60, VIEW_W + 120, VIEW_H + 120);
    ctx.save();
    ctx.beginPath(); ctx.rect(cam.x - VIEW_W / 2 - 60, cam.y - VIEW_H / 2 - 60, VIEW_W + 120, VIEW_H + 120); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    const stripe = 150;
    for (let x = Math.floor((cam.x - VIEW_W / 2) / stripe) * stripe; x < cam.x + VIEW_W / 2 + stripe; x += stripe * 2) {
      ctx.fillRect(x, cam.y - VIEW_H / 2 - 60, stripe, VIEW_H + 120);
    }
    ctx.restore();

    const w = state.track.width;
    drawTrackPath(state, w + 30, '#c0392b');                       // red kerb base
    drawTrackPath(state, w + 30, '#f4f1ea', [46, 46]);             // white kerb dashes
    drawTrackPath(state, w, '#3d405b');                            // asphalt
    drawTrackPath(state, w - 26, '#454968');                       // worn racing surface
    drawTrackPath(state, 5, 'rgba(255,255,255,0.5)', [34, 40]);    // centre dashes
    drawScenery(state, cam);
    drawStartLine(state);

    for (const p of state.puddles) {
      ctx.fillStyle = 'rgba(96,64,32,0.88)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 30, 21, 0.4, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(140,98,52,0.9)';
      ctx.beginPath(); ctx.ellipse(p.x - 7, p.y - 5, 16, 10, 0.4, 0, 6.29); ctx.fill();
      text(ctx, 'MUD', p.x, p.y + 1, 12, '#ffe8c9', 'center', 900);
    }
    for (const box of state.boxes) if (box.active) drawItemBox(box, time);

    const sorted = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(kart, time);

    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(state, x, y, w, h) {
    panel(ctx, x, y, w, h, 0.62);
    const pts = state.track.samples;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const sx = (w - 26) / (maxX - minX), sy = (h - 26) / (maxY - minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (maxX - minX) * s) / 2, oy = y + (h - (maxY - minY) * s) / 2;
    const map = (px, py) => [ox + (px - minX) * s, oy + (py - minY) * s];
    ctx.beginPath();
    pts.forEach((p, i) => { const [mx, my] = map(p.x, p.y); i ? ctx.lineTo(mx, my) : ctx.moveTo(mx, my); });
    ctx.closePath();
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#3d405b'; ctx.stroke();
    for (const kart of state.karts) {
      const [mx, my] = map(kart.x, kart.y);
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(mx, my, kart.isPlayer ? 6.5 : 4.5, 0, 6.29); ctx.fill();
      ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  function drawItemIcon(item, x, y, size) {
    ctx.save(); ctx.translate(x, y);
    if (item === 'chili') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath(); ctx.ellipse(0, 4, size * 0.34, size * 0.5, 0.6, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#2a9d4f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-size * 0.18, -size * 0.34); ctx.quadraticCurveTo(0, -size * 0.62, size * 0.3, -size * 0.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(-size * 0.13, -size * 0.05, size * 0.1, size * 0.24, 0.6, 0, 6.29); ctx.fill();
    } else if (item === 'bubble') {
      ctx.strokeStyle = '#9be7ff'; ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(155,231,255,0.25)';
      ctx.beginPath(); ctx.arc(0, 0, size * 0.44, 0, 6.29); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-size * 0.16, -size * 0.18, size * 0.11, 0, 6.29); ctx.fill();
    } else if (item === 'mud') {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.ellipse(0, size * 0.14, size * 0.46, size * 0.3, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#a9743c';
      ctx.beginPath(); ctx.ellipse(-size * 0.14, size * 0.02, size * 0.24, size * 0.16, 0, 0, 6.29); ctx.fill();
    } else if (item === 'drum') {
      ctx.fillStyle = '#9b5de5';
      roundRect(ctx, -size * 0.36, -size * 0.3, size * 0.72, size * 0.62, 8); ctx.fill();
      ctx.fillStyle = '#f1fa8c';
      ctx.beginPath(); ctx.ellipse(0, -size * 0.3, size * 0.36, size * 0.13, 0, 0, 6.29); ctx.fill();
      text(ctx, '⚡', 0, size * 0.04, size * 0.5, '#ffe66d', 'center', 900);
    }
    ctx.restore();
  }

  function drawHud(state, opts) {
    const player = state.karts[0];
    // Position + lap, top-left.
    panel(ctx, 22, 20, 238, 104);
    text(ctx, ordinal(player.place), 44, 62, 58, player.place === 1 ? '#ffd166' : '#ffffff', 'left', 900);
    text(ctx, `of ${state.karts.length}`, 150, 78, 20, 'rgba(255,255,255,0.75)');
    text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 44, 104, 25,
      player.lap >= TOTAL_LAPS ? '#ff8c42' : '#7bf1a8', 'left', 900);
    // Timer + best lap, top-centre.
    panel(ctx, VIEW_W / 2 - 130, 20, 260, 74);
    text(ctx, formatTime(state.time), VIEW_W / 2, 47, 36, '#fff', 'center', 900);
    text(ctx, player.bestLap ? `best lap ${formatTime(player.bestLap)}` : 'Ember Bay Circuit',
      VIEW_W / 2, 76, 17, 'rgba(255,255,255,0.75)', 'center', 700);
    // Live standings, top-right under the minimap.
    drawMinimap(state, VIEW_W - 252, 20, 230, 168);
    panel(ctx, VIEW_W - 252, 198, 230, 30 + state.standings.length * 25, 0.58);
    state.standings.forEach((k, i) => {
      const y = 222 + i * 25;
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(VIEW_W - 224, y, 8, 0, 6.29); ctx.fill();
      text(ctx, `${i + 1}. ${k.name}`, VIEW_W - 206, y, 18,
        k.isPlayer ? '#ffd166' : 'rgba(255,255,255,0.92)', 'left', k.isPlayer ? 900 : 700);
      text(ctx, k.finished ? formatTime(k.finishTime) : `L${Math.min(k.lap, TOTAL_LAPS)}`,
        VIEW_W - 38, y, 15, 'rgba(255,255,255,0.7)', 'right', 700);
    });
    // Item slot, bottom-left.
    panel(ctx, 22, VIEW_H - 128, 222, 106, player.item ? 0.85 : 0.6);
    if (player.item) {
      drawItemIcon(player.item, 66, VIEW_H - 82, 62);
      text(ctx, ITEMS[player.item].name, 108, VIEW_H - 96, 19, '#ffe66d', 'left', 900);
      text(ctx, 'press E', 108, VIEW_H - 70, 16, 'rgba(255,255,255,0.8)', 'left', 700);
    } else {
      text(ctx, 'ITEM', 88, VIEW_H - 96, 18, 'rgba(255,255,255,0.55)', 'center', 900);
      text(ctx, 'grab a ? crate', 88, VIEW_H - 66, 16, 'rgba(255,255,255,0.55)', 'center', 700);
      drawItemBox({ x: 196, y: VIEW_H - 80, bob: 0 }, opts.time);
    }
    // Speedometer, bottom-right.
    const kmh = Math.round(Math.abs(player.speed) * 0.36);
    panel(ctx, VIEW_W - 218, VIEW_H - 128, 196, 106, 0.62);
    text(ctx, `${kmh}`, VIEW_W - 128, VIEW_H - 88, 54, player.boost > 0 ? '#ff8c42' : '#fff', 'center', 900);
    text(ctx, 'km/h', VIEW_W - 128, VIEW_H - 48, 17, 'rgba(255,255,255,0.7)', 'center', 700);
    if (player.driftCharge > 0.15) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRect(ctx, VIEW_W - 196, VIEW_H - 140, 160, 9, 5); ctx.fill();
      ctx.fillStyle = player.driftCharge > 0.9 ? '#ffd166' : '#9be7ff';
      roundRect(ctx, VIEW_W - 196, VIEW_H - 140, 160 * Math.min(1, player.driftCharge / 1.2), 9, 5); ctx.fill();
      text(ctx, 'DRIFT', VIEW_W - 116, VIEW_H - 152, 14, '#ffd166', 'center', 900);
    }
    // Centre messages.
    state.messages.forEach((m, i) => {
      const alpha = Math.min(1, (2.6 - m.t) / 0.5);
      ctx.globalAlpha = alpha;
      text(ctx, m.text, VIEW_W / 2, 168 + i * 46, 40, m.color, 'center', 900);
      ctx.globalAlpha = 1;
    });
    if (opts.touch) {
      ctx.globalAlpha = 0.5;
      for (const [x, label] of [[70, '◀'], [190, '▶'], [VIEW_W - 310, 'BRAKE'], [VIEW_W - 120, 'GAS']]) {
        ctx.fillStyle = '#181226';
        ctx.beginPath(); ctx.arc(x, VIEW_H - 190, 52, 0, 6.29); ctx.fill();
        text(ctx, label, x, VIEW_H - 190, label.length > 1 ? 17 : 34, '#fff', 'center', 900);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawMenu(state, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, 'rgba(43,16,72,0.55)');
    grad.addColorStop(0.55, 'rgba(120,40,60,0.28)');
    grad.addColorStop(1, 'rgba(20,14,40,0.72)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun.
    const sun = ctx.createRadialGradient(VIEW_W / 2, 218, 10, VIEW_W / 2, 218, 190);
    sun.addColorStop(0, 'rgba(255,214,120,0.95)');
    sun.addColorStop(0.35, 'rgba(255,150,80,0.55)');
    sun.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(VIEW_W / 2, 218, 190, 0, 6.29); ctx.fill();
    text(ctx, 'SUNSET SPROCKET', VIEW_W / 2, 150, 84, '#ffe66d', 'center', 900);
    text(ctx, 'G R A N D   P R I X', VIEW_W / 2, 218, 44, '#ffffff', 'center', 900);
    text(ctx, '8 karts · 3 laps · Ember Bay Circuit — grab a ? crate, drift the hairpin, cross first!',
      VIEW_W / 2, 272, 23, '#ffe8c9', 'center', 700);
    panel(ctx, VIEW_W / 2 - 330, 312, 660, 196, 0.78);
    const lines = [
      ['↑ / W', 'accelerate'], ['← → / A D', 'steer'],
      ['↓ / S', 'brake & reverse'], ['SHIFT / SPACE', 'hold to drift, release for boost'],
      ['E / X or click', 'use item'], ['P pause · M mute · R restart', ''],
    ];
    lines.forEach(([key, what], i) => {
      const y = 346 + i * 28;
      text(ctx, key, VIEW_W / 2 - 290, y, 20, '#7bf1a8', 'left', 900);
      text(ctx, what, VIEW_W / 2 - 20, y, 20, 'rgba(255,255,255,0.92)', 'left', 700);
    });
    const pulse = 1 + Math.sin(time * 4) * 0.03;
    ctx.save(); ctx.translate(VIEW_W / 2, 574); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#e4572e';
    roundRect(ctx, -210, -36, 420, 72, 20); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, '🏁  START RACE', 0, 2, 36, '#fff', 'center', 900);
    ctx.restore();
    text(ctx, 'Chili Boost · Soap Bubble · Mud Puddle · Thunder Drum — items for whoever needs them most',
      VIEW_W / 2, 650, 19, 'rgba(255,255,255,0.85)', 'center', 700);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(22,14,42,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const player = state.karts[0];
    const place = state.playerPlace || player.place;
    text(ctx, place === 1 ? '🏆 YOU WIN!' : `FINISH — ${ordinal(place)} place`,
      VIEW_W / 2, 96, 62, place === 1 ? '#ffd166' : '#ffffff', 'center', 900);
    text(ctx, `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
      VIEW_W / 2, 146, 25, '#ffe8c9', 'center', 700);
    // Podium for the top three.
    const top = state.standings.slice(0, 3);
    const podiumX = [VIEW_W / 2, VIEW_W / 2 - 230, VIEW_W / 2 + 230];
    const podiumH = [128, 92, 66];
    top.forEach((k, i) => {
      const x = podiumX[i], base = 420;
      ctx.fillStyle = ['#f4b942', '#c0c6d4', '#cd7f4a'][i];
      roundRect(ctx, x - 88, base - podiumH[i], 176, podiumH[i], 10); ctx.fill();
      text(ctx, `${i + 1}`, x, base - podiumH[i] / 2, 52, 'rgba(40,26,10,0.75)', 'center', 900);
      drawKart({ ...k, name: '', x, y: base - podiumH[i] - 44, angle: -Math.PI / 2, steerVis: 0, boost: 0, shield: 0, spin: 0, isPlayer: false }, 0);
      text(ctx, k.isPlayer ? 'YOU' : k.name, x, base - podiumH[i] - 96, 25,
        k.isPlayer ? '#ffd166' : '#fff', 'center', 900);
    });
    panel(ctx, VIEW_W / 2 - 300, 440, 600, 26 + state.standings.length * 26, 0.82);
    state.standings.forEach((k, i) => {
      const y = 468 + i * 26;
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 258, y, 9, 0, 6.29); ctx.fill();
      text(ctx, `${i + 1}. ${k.isPlayer ? 'YOU' : k.name}`, VIEW_W / 2 - 236, y, 21,
        k.isPlayer ? '#ffd166' : '#fff', 'left', k.isPlayer ? 900 : 700);
      text(ctx, k.finished ? formatTime(k.finishTime) : `lap ${Math.min(k.lap, TOTAL_LAPS)} · still racing`,
        VIEW_W / 2 + 258, y, 19, 'rgba(255,255,255,0.8)', 'right', 700);
    });
    text(ctx, 'Press ENTER or click to race again', VIEW_W / 2, VIEW_H - 20, 21, '#7bf1a8', 'center', 900);
  }

  /** screen: 'menu' | 'race' | 'paused' | 'results'. opts: {time, touch, muted} */
  function draw(state, screen, opts = {}) {
    const time = opts.time || 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#241636'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, VIEW_W, VIEW_H); ctx.clip();

    const player = state.karts[0];
    // Camera looks a little ahead of the player, in the direction of travel.
    const look = screen === 'menu' ? 0 : 90;
    const cam = {
      x: player.x + Math.cos(player.angle) * look,
      y: player.y + Math.sin(player.angle) * look,
    };
    if (screen === 'menu') {
      // Slow orbit over the grid behind the title.
      const t = time * 0.07;
      cam.x = player.x + Math.cos(t) * 130;
      cam.y = player.y + Math.sin(t) * 90;
    }
    ctx.save();
    ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
    drawWorld(state, cam, time);
    ctx.restore();

    // Sunset vignette.
    const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 330, VIEW_W / 2, VIEW_H / 2, 820);
    vig.addColorStop(0, 'rgba(255,150,70,0)');
    vig.addColorStop(1, 'rgba(60,20,70,0.34)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (screen === 'menu') drawMenu(state, time);
    else if (screen === 'results') drawResults(state);
    else {
      drawHud(state, { time, touch: opts.touch });
      if (state.phase === 'countdown' && screen === 'race') {
        const n = Math.ceil(state.countdown);
        const frac = state.countdown - Math.floor(state.countdown);
        ctx.save();
        ctx.translate(VIEW_W / 2, 300);
        const s = 1.35 - frac * 0.35;
        ctx.scale(s, s);
        text(ctx, n > 0 ? `${n}` : 'GO!', 0, 0, 150, n > 0 ? '#ffffff' : '#7bf1a8', 'center', 900);
        ctx.restore();
        text(ctx, 'On the grid — hold ↑ when the lights go green!', VIEW_W / 2, 410, 25, '#ffe8c9', 'center', 800);
      }
      if (screen === 'paused') {
        ctx.fillStyle = 'rgba(22,14,42,0.6)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        text(ctx, 'PAUSED', VIEW_W / 2, 300, 72, '#fff', 'center', 900);
        text(ctx, 'P to resume · R to restart · M mute', VIEW_W / 2, 366, 24, '#ffe8c9', 'center', 700);
      }
    }
    if (opts.muted) text(ctx, '🔇 muted (M)', VIEW_W - 30, VIEW_H - 152, 17, 'rgba(255,255,255,0.8)', 'right', 700);
    ctx.restore();
  }

  return { draw, resize };
}
