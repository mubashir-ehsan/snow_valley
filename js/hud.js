import { formatTime } from './util.js';

export class HUD {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      health: document.getElementById('bar-health'),
      hunger: document.getElementById('bar-hunger'),
      warmth: document.getElementById('bar-warmth'),
      stamina: document.getElementById('bar-stamina'),
      healthVal: document.getElementById('val-health'),
      hungerVal: document.getElementById('val-hunger'),
      warmthVal: document.getElementById('val-warmth'),
      staminaVal: document.getElementById('val-stamina'),
      rows: {
        health: document.getElementById('row-health'),
        hunger: document.getElementById('row-hunger'),
        warmth: document.getElementById('row-warmth'),
        stamina: document.getElementById('row-stamina'),
      },
      season: document.getElementById('season-chip'),
      clock: document.getElementById('clock'),
      temp: document.getElementById('temp-chip'),
      objectives: document.getElementById('obj-list'),
      prompt: document.getElementById('prompt'),
      promptText: document.getElementById('prompt-text'),
      promptKey: document.getElementById('prompt-key'),
      toasts: document.getElementById('toasts'),
      minimap: document.getElementById('minimap'),
      inv: {
        ammo: document.getElementById('inv-ammo'),
        rawMeat: document.getElementById('inv-raw'),
        cookedMeat: document.getElementById('inv-cooked'),
        grain: document.getElementById('inv-grain'),
        seeds: document.getElementById('inv-seeds'),
        wool: document.getElementById('inv-wool'),
        pelt: document.getElementById('inv-pelt'),
      },
      death: document.getElementById('death'),
      scope: document.getElementById('scope'),
      restoreScore: document.getElementById('restore-score'),
      waypoint: document.getElementById('waypoint'),
      waypointLabel: document.getElementById('waypoint-label'),
      waypointDist: document.getElementById('waypoint-dist'),
      victory: document.getElementById('victory'),
      crosshair: document.getElementById('crosshair'),
      targetInfo: document.getElementById('target-info'),
      targetName: document.getElementById('target-name'),
      targetDist: document.getElementById('target-dist'),
      targetMarker: document.getElementById('target-marker'),
    };
    this.mm = this.el.minimap.getContext('2d');
  }

  setWaypoint(label, distance) {
    if (!label) {
      this.el.waypoint.classList.add('hidden');
      return;
    }
    this.el.waypoint.classList.remove('hidden');
    this.el.waypointLabel.textContent = label;
    this.el.waypointDist.textContent = `${Math.round(distance)} m`;
  }

  setRestoration(done, total) {
    this.el.restoreScore.textContent = `${done}/${total}`;
  }

  showVictory(stats) {
    this.el.victory.classList.remove('hidden');
    document.getElementById('victory-stats').innerHTML = stats
      .map((s) => `<div><b>${s.value}</b><small>${s.label}</small></div>`)
      .join('');
  }

  setTarget(info) {
    const show = !!info;
    this.el.targetInfo.classList.toggle('hidden', !show);
    if (show) {
      this.el.targetName.textContent = info.name;
      this.el.targetDist.textContent = `${Math.round(info.distance)} m · locked`;
    }
  }

  positionTarget(x, y, visible) {
    this.el.targetMarker.classList.toggle('hidden', !visible);
    if (visible) {
      this.el.targetMarker.style.left = `${x}px`;
      this.el.targetMarker.style.top = `${y}px`;
    }
  }

  setAiming(on) {
    this.el.scope.classList.toggle('hidden', !on);
    this.el.crosshair.style.opacity = on ? '0' : '';
  }

  show() {
    this.el.hud.classList.remove('hidden');
  }

  hide() {
    this.el.hud.classList.add('hidden');
  }

  updateStats(stats) {
    const set = (bar, val, row, v) => {
      const pct = Math.max(0, Math.min(100, v));
      bar.style.width = pct + '%';
      val.textContent = Math.round(pct);
      row.classList.toggle('critical', pct < 25);
    };
    set(this.el.health, this.el.healthVal, this.el.rows.health, stats.health);
    set(this.el.hunger, this.el.hungerVal, this.el.rows.hunger, stats.hunger);
    set(this.el.warmth, this.el.warmthVal, this.el.rows.warmth, stats.warmth);
    set(this.el.stamina, this.el.staminaVal, this.el.rows.stamina, stats.stamina);
  }

  updateMeta({ season, day, time, temp }) {
    this.el.season.textContent = season === 'winter' ? '❄ Winter' : '☀ Summer';
    this.el.season.classList.toggle('summer', season === 'summer');
    this.el.clock.textContent = `Day ${day} · ${formatTime(time)}`;
    this.el.temp.textContent = temp;
  }

  updateInventory(inv) {
    for (const key of Object.keys(this.el.inv)) {
      if (key === 'ammo') {
        this.el.inv.ammo.textContent = `${inv.ammo ?? 0}/${inv.reserve ?? 0}`;
        continue;
      }
      this.el.inv[key].textContent = inv[key] ?? 0;
    }
  }

  setObjectives(list) {
    this.el.objectives.innerHTML = '';
    for (const o of list) {
      const li = document.createElement('li');
      li.className = o.done ? 'done' : '';
      li.innerHTML = `<span class="tick">${o.done ? '✓' : '○'}</span><span>${o.text}</span>`;
      this.el.objectives.appendChild(li);
    }
  }

  toast(msg, type = 'info', duration = 3400) {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 4) this.el.toasts.removeChild(this.el.toasts.firstChild);
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 400);
    }, duration);
  }

  setPrompt(label, key = 'E') {
    if (!label) {
      this.el.prompt.classList.add('hidden');
      return;
    }
    this.el.prompt.classList.remove('hidden');
    this.el.promptKey.textContent = key;
    this.el.promptText.textContent = label;
  }

  showDeath(show) {
    this.el.death.classList.toggle('hidden', !show);
  }

  drawMinimap(data) {
    const ctx = this.mm;
    const W = 180, H = 180, cx = 90, cy = 90;
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fillStyle = data.season === 'winter' ? 'rgba(18,32,50,0.86)' : 'rgba(22,38,30,0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.clip();

    const scale = 0.62;
    const P = (x, z) => [cx + x * scale, cy + z * scale];

    // village plaza
    ctx.beginPath();
    ctx.arc(cx, cy, 30 * scale, 0, Math.PI * 2);
    ctx.fillStyle = data.season === 'winter' ? 'rgba(220,235,250,0.14)' : 'rgba(120,160,90,0.16)';
    ctx.fill();

    // fields
    ctx.fillStyle = 'rgba(190,160,70,0.35)';
    const [fx, fz] = P(data.fields.x - 8, data.fields.z - 6);
    ctx.fillRect(fx, fz, 16 * scale, 12 * scale);

    // pen
    ctx.beginPath();
    ctx.arc(...P(data.pen.x, data.pen.z), data.pen.r * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240,245,250,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,245,250,0.35)';
    ctx.stroke();

    // houses
    ctx.fillStyle = 'rgba(210,170,120,0.85)';
    for (const h of data.houses) {
      const [hx, hz] = P(h.x, h.z);
      ctx.fillRect(hx - 2, hz - 2, 4, 4);
    }

    // campfire
    const [cfx, cfz] = P(data.campfire.x, data.campfire.z);
    ctx.beginPath();
    ctx.arc(cfx, cfz, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffab4a';
    ctx.fill();

    // sheep
    ctx.fillStyle = '#f4f1e6';
    for (const s of data.sheep) {
      const [sx, sz] = P(s.x, s.z);
      ctx.beginPath();
      ctx.arc(sx, sz, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // ibex
    ctx.fillStyle = '#d9945f';
    for (const b of data.ibex) {
      if (!b.alive) continue;
      const [bx, bz] = P(b.x, b.z);
      ctx.beginPath();
      ctx.arc(bx, bz, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // player arrow
    const [px, pz] = P(data.player.x, data.player.z);
    const f = data.player.facing;
    const fxv = Math.sin(f), fzv = Math.cos(f);
    ctx.beginPath();
    ctx.moveTo(px + fxv * 7, pz + fzv * 7);
    ctx.lineTo(px - fxv * 4 - fzv * 4, pz - fzv * 4 + fxv * 4);
    ctx.lineTo(px - fxv * 4 + fzv * 4, pz - fzv * 4 - fxv * 4);
    ctx.closePath();
    ctx.fillStyle = '#6fd3ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();

    ctx.restore();

    // N marker
    ctx.fillStyle = 'rgba(200,225,250,0.75)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 15);
  }
}
