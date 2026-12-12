// Canvas renderer: side-view road, lanes, cars, parallax, finish line.
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let wheelAngle = 0, dashOffset = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    W = Math.max(320, r.width); H = Math.max(180, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCar(cx, cy, scale, color, speed, boosting, stutterMs, t) {
    const shakeX = stutterMs > 0 ? Math.sin(t / 18) * 3 : 0;
    const cw = 86 * scale, ch = 26 * scale;
    ctx.save();
    ctx.translate(cx + shakeX, cy);
    // exhaust / turbo flame
    if (boosting) {
      const fl = (16 + Math.random() * 14) * scale;
      const grad = ctx.createLinearGradient(-cw / 2, 0, -cw / 2 - fl, 0);
      grad.addColorStop(0, '#ffd33d'); grad.addColorStop(0.6, '#ff8a3d'); grad.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-cw / 2, -5 * scale); ctx.lineTo(-cw / 2 - fl, 1 * scale); ctx.lineTo(-cw / 2, 7 * scale);
      ctx.closePath(); ctx.fill();
    }
    // body
    roundRect(-cw / 2, -ch / 2, cw, ch, 11 * scale);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    // cabin
    roundRect(-cw * 0.16, -ch / 2 - 13 * scale, cw * 0.34, 15 * scale, 6 * scale);
    ctx.fillStyle = '#bfe3ff'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
    // wheels
    for (const wx of [-cw * 0.32, cw * 0.32]) {
      ctx.save(); ctx.translate(wx, ch / 2 - 2 * scale);
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 9 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(wheelAngle);
      ctx.fillStyle = '#cfd8dc'; ctx.fillRect(-7 * scale, -1.5 * scale, 14 * scale, 3 * scale);
      ctx.fillRect(-1.5 * scale, -7 * scale, 3 * scale, 14 * scale);
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(state) {
    const { cars } = state;
    const t = performance.now();
    const player = cars.find(c => c.isPlayer) || cars[0];
    wheelAngle += ((player?.speed || 0) * 40 + dashOffset * 0) * 0.016;
    dashOffset += (player?.speed || 0) * 900 * 0.016;

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#12233f'); sky.addColorStop(0.62, '#1d3a5f'); sky.addColorStop(0.63, '#233'); sky.addColorStop(1, '#2b2f36');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // parallax silhouettes (hills offset by average speed)
    const avg = cars.reduce((s, c) => s + (c.speed || 0), 0) / Math.max(1, cars.length);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 6; i++) {
      const hx = ((i * 230 - (dashOffset * 0.25) % 230) + W) % (W + 230) - 115;
      ctx.beginPath(); ctx.arc(hx, H * 0.62, 70, Math.PI, 0); ctx.fill();
    }

    const top = H * 0.34, laneH = (H - top) / Math.max(1, cars.length);
    // road
    ctx.fillStyle = '#333842'; ctx.fillRect(0, top, W, H - top);
    ctx.fillStyle = '#3d434e'; ctx.fillRect(0, top, W, 4);

    // world mapping: track spans 2.2 screen widths; camera follows leader-ish (player-weighted)
    const trackW = W * 2.2;
    const camX = Math.max(0, (player ? player.x : 0) * trackW - W * 0.18);
    const worldToScreen = wx => wx * trackW - camX;

    // lane separators (dashed, scrolling)
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.setLineDash([26, 22]);
    ctx.lineDashOffset = -dashOffset;
    for (let i = 1; i < cars.length; i++) {
      const y = top + i * laneH;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.setLineDash([]);

    // start line
    const sx = worldToScreen(0);
    if (sx > -20 && sx < W + 20) { ctx.fillStyle = '#fff'; ctx.fillRect(sx, top, 5, H - top); }
    // finish line (checkered)
    const fx = worldToScreen(1);
    if (fx > -40 && fx < W + 40) {
      const sq = 12;
      for (let row = 0; row < Math.ceil((H - top) / sq); row++) {
        for (let col = 0; col < 2; col++) {
          ctx.fillStyle = (row + col) % 2 ? '#111' : '#f5f5f5';
          ctx.fillRect(fx + col * sq, top + row * sq, sq, sq);
        }
      }
    }

    const scale = Math.min(1.15, laneH / 64);
    cars.forEach((car, i) => {
      const cy = top + laneH * i + laneH / 2 + 8;
      const cx = worldToScreen(car.x);
      drawCar(cx, cy, scale, car.color || '#888', car.speed || 0, !!car.boosting, car.stutterMs || 0, t);
      // name label
      ctx.font = `700 ${car.isPlayer ? 15 : 13}px system-ui, sans-serif`;
      ctx.fillStyle = car.isPlayer ? '#ffd33d' : '#dbe7f3';
      ctx.textAlign = 'left';
      const label = `${car.isPlayer ? '⭐ ' : ''}${car.name || ''}`;
      ctx.fillText(label, Math.max(8, cx - 44 * scale), cy - laneH / 2 + 16);
      // progress marker at bottom of lane
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(0, top + laneH * i + laneH - 4, W, 2);
      ctx.fillStyle = car.color || '#888';
      ctx.fillRect(0, top + laneH * i + laneH - 4, W * (car.x || 0), 2);
    });
  }

  resize();
  return { resize, draw };
}
