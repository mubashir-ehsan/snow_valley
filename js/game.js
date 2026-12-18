import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { buildWorld, terrainHeight } from './world.js';
import { createPlayer } from './player.js';
import { createIbexHerd, createBirds, createFlock } from './entities.js';
import { createFarm } from './farming.js';
import { HUD } from './hud.js';
import * as Audio from './audio.js';
import * as CrazyGames from './crazygames.js';
import { clamp, angleLerp } from './util.js';

const SAVE_KEY = 'snow-valley-save-v1';
const DAY_SECONDS = 480;

/* ---------------- renderer / scene ---------------- */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1400);

const world = buildWorld(scene);
const player = createPlayer(scene);
const hud = new HUD();

const ibexHerd = createIbexHerd(scene, world, 5);
const birds = createBirds(scene, world, 7);
const flock = createFlock(scene, world, world.pen);
const farm = createFarm(scene, world);

/* ---------------- state ---------------- */
function defaultState() {
  return {
    started: false,
    paused: false,
    dead: false,
    season: 'winter',
    time: 0.39,
    day: 1,
    yaw: 0,
    pitch: 0.3,
    stats: { health: 100, hunger: 100, warmth: 100, stamina: 100 },
    xp: 0,
    inv: { rawMeat: 0, cookedMeat: 1, grain: 2, seeds: 6, wool: 0, pelt: 0, ammo: 30, reserve: 150 },
    kills: { ibex: 0, birds: 0 },
    planted: 0,
    harvested: 0,
    sheared: 0,
    cooked: 0,
    objectives: { hunt: false, bird: false, cook: false, plant: false, harvest: false, shear: false },
    victoryShown: false,
    player: { x: 0, y: 0, z: 16, facing: Math.PI, stance: 'stand' },
  };
}
const state = defaultState();
let stance = 'stand';
state.player.y = terrainHeight(state.player.x, state.player.z);

player.group.position.set(state.player.x, state.player.y, state.player.z);
player.group.rotation.y = state.player.facing;

/* camera framing for the start screen */
function placeCamera(snap = true) {
  const dist = stance === 'lie' ? 4.6 : stance === 'sit' ? 5.4 : 6.4;
  const cp = Math.cos(state.pitch);
  const tx = state.player.x + Math.sin(state.yaw) * dist * cp;
  const tz = state.player.z + Math.cos(state.yaw) * dist * cp;
  const ty = state.player.y + 1.6 + Math.sin(state.pitch) * dist;
  if (snap) camera.position.set(tx, ty, tz);
  camera.lookAt(state.player.x, state.player.y + (stance === 'lie' ? 0.4 : stance === 'sit' ? 0.95 : 1.45), state.player.z);
}
placeCamera();

/* ---------------- input ---------------- */
const keys = new Set();
const canvas = renderer.domElement;
const touchUI = document.getElementById('touch-controls');
let isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
let touchFire = false;
let vMoveX = 0;
let vMoveY = 0;
if (isTouch) touchUI.classList.add('active');
let jumpQueued = false;
let shotCooldown = 0;
let flashTimer = 0;
let mouseAim = false;
let aimToggle = false;
let aimBlend = 0;
let lockedTarget = null;
let targetIndex = -1;
const lookTarget = new THREE.Vector3(state.player.x, state.player.y + 1.45, state.player.z);
let aimingPulse = 0;

const pauseScreen = document.getElementById('pause');
const startScreen = document.getElementById('start');
const helpPanel = document.getElementById('help');

function pointerLocked() {
  return document.pointerLockElement === canvas;
}

function lockPointer() {
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    /* pointer lock unavailable */
  }
}

function refreshAim() {
  hud.setAiming(mouseAim || aimToggle);
}
function aiming() {
  return mouseAim || aimToggle;
}

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  keys.add(e.code);

  if (!state.started) return;
  if (e.repeat) return;

  if (e.code === 'Space') jumpQueued = true;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyF') eat();
  if (e.code === 'KeyT') toggleSeason();
  if (e.code === 'KeyG') callFlock();
  if (e.code === 'KeyR') reload();
  if (e.code === 'Tab') { e.preventDefault(); cycleTarget(1); }
  if (e.code === 'KeyX') clearTarget();
  if (e.code === 'KeyV') { aimToggle = !aimToggle; refreshAim(); }
  if (e.code === 'KeyC') setStance(stance === 'sit' ? 'stand' : 'sit');
  if (e.code === 'KeyZ') setStance(stance === 'lie' ? 'stand' : 'lie');
  if (e.code === 'KeyH') helpPanel.classList.toggle('hidden');
  if (e.code === 'KeyM') {
    const m = Audio.toggleMute();
    hud.toast(m ? 'Sound muted' : 'Sound on', 'info', 1400);
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('mousedown', (e) => {
  if (!state.started || isTouch) return;
  if (e.button === 2) {
    mouseAim = true;
    refreshAim();
    return;
  }
  if (!pointerLocked()) {
    lockPointer();
    return;
  }
  if (e.button === 0) shoot();
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
    mouseAim = false;
    refreshAim();
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  if (!state.started) return;
  e.preventDefault();
  cycleTarget(e.deltaY > 0 ? 1 : -1);
}, { passive: false });

/* ---------------- touch controls ---------------- */
function setupTouch() {
  const zone = document.getElementById('stick-zone');
  const knob = document.getElementById('stick-knob');
  const pad = document.getElementById('look-pad');

  function moveStick(e) {
    const r = zone.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const max = r.width * 0.36;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    vMoveX = dx / max;
    vMoveY = -dy / max;
  }

  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    zone.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.buttons) moveStick(e); });
  const releaseStick = () => { vMoveX = 0; vMoveY = 0; knob.style.transform = ''; };
  zone.addEventListener('pointerup', releaseStick);
  zone.addEventListener('pointercancel', releaseStick);

  let lastLook = null;
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    lastLook = { x: e.clientX, y: e.clientY };
  });
  pad.addEventListener('pointermove', (e) => {
    if (!lastLook) return;
    const dx = e.clientX - lastLook.x;
    const dy = e.clientY - lastLook.y;
    lastLook = { x: e.clientX, y: e.clientY };
    state.yaw -= dx * 0.0035;
    state.pitch = clamp(state.pitch + dy * 0.003, -1.35, 1.35);
  });
  pad.addEventListener('pointerup', () => { lastLook = null; });
  pad.addEventListener('pointercancel', () => { lastLook = null; });

  touchUI.querySelectorAll('.tbtn').forEach((btn) => {
    const act = btn.dataset.act;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      if (act === 'fire') { touchFire = true; shoot(); return; }
      if (act === 'scope') { aimToggle = !aimToggle; refreshAim(); return; }
      if (act === 'target') { cycleTarget(1); return; }
      if (act === 'reload') { reload(); return; }
      if (act === 'jump') { jumpQueued = true; return; }
      if (act === 'interact') { interact(); return; }
      if (act === 'sit') { setStance(stance === 'sit' ? 'stand' : 'sit'); return; }
      if (act === 'lie') { setStance(stance === 'lie' ? 'stand' : 'lie'); }
    });
    if (act === 'fire') {
      btn.addEventListener('pointerup', () => { touchFire = false; });
      btn.addEventListener('pointercancel', () => { touchFire = false; });
    }
  });
}
setupTouch();

document.addEventListener('mousemove', (e) => {
  if (!pointerLocked()) return;
  state.yaw -= e.movementX * 0.0022;
  state.pitch = clamp(state.pitch + e.movementY * 0.0018, -1.35, 1.35);
});

document.addEventListener('pointerlockchange', () => {
  if (!state.started) return;
  const locked = pointerLocked();
  state.paused = !locked;
  if (locked) CrazyGames.gameplayStart();
  else CrazyGames.gameplayStop();
  pauseScreen.classList.toggle('hidden', locked);
  if (locked) {
    helpPanel.classList.add('hidden');
    Audio.initAudio();
  }
});

/* ---------------- start / pause / save ---------------- */
function hasSave() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

if (hasSave()) document.getElementById('btn-continue').classList.remove('hidden');

document.getElementById('btn-new').addEventListener('click', () => startGame(false));
document.getElementById('btn-continue').addEventListener('click', () => startGame(true));
document.getElementById('victory-again').addEventListener('click', () => startGame(false));
document.getElementById('btn-resume').addEventListener('click', () => {
  Audio.initAudio();
  lockPointer();
});

function startGame(loadSave) {
  Audio.initAudio();
  if (loadSave) loadGame();
  else {
    const fresh = defaultState();
    Object.assign(state, fresh);
    state.player.y = terrainHeight(state.player.x, state.player.z);
    player.group.position.set(state.player.x, state.player.y, state.player.z);
    player.group.rotation.y = state.player.facing;
    world.setSeason(state.season);
    farm.refreshAll(state.season);
    placeCamera();
  }

  state.started = true;
  state.paused = false;
  state.dead = false;
  CrazyGames.gameplayStart();
  startScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  hud.show();
  hud.showDeath(false);
  document.getElementById('victory').classList.add('hidden');
  updateHUD(true);
  if (!isTouch) lockPointer();
  hud.toast(loadSave ? 'Welcome back to the valley.' : 'You arrive as the snow begins to fall. Survive.', 'info', 2800);
  setTimeout(() => hud.toast('Tip: press T to change seasons. Summer unlocks farming.', 'info', 3800), 2600);
}

function saveGame() {
  if (!state.started) return;
  const data = {
    v: 1,
    season: state.season,
    time: state.time,
    day: state.day,
    stats: state.stats,
    inv: state.inv,
    kills: state.kills,
    planted: state.planted,
    harvested: state.harvested,
    sheared: state.sheared,
    cooked: state.cooked,
    objectives: state.objectives,
    xp: state.xp,
    victoryShown: state.victoryShown,
    player: { x: state.player.x, z: state.player.z, facing: state.player.facing },
    farm: farm.serialize(),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage full / disabled */
  }
}

function loadGame() {
  let data = null;
  try {
    data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  } catch {
    data = null;
  }
  if (!data || data.v !== 1) {
    hud.toast('No valid save found — starting fresh.', 'warn');
    return;
  }
  state.season = data.season === 'summer' ? 'summer' : 'winter';
  state.time = Number(data.time) || 0.39;
  state.day = Number(data.day) || 1;
  state.stats = { ...defaultState().stats, ...(data.stats || {}) };
  state.inv = { ...defaultState().inv, ...(data.inv || {}) };
  state.kills = { ...defaultState().kills, ...(data.kills || {}) };
  state.planted = data.planted || 0;
  state.harvested = data.harvested || 0;
  state.sheared = data.sheared || 0;
  state.cooked = data.cooked || 0;
  state.objectives = { ...defaultState().objectives, ...(data.objectives || {}) };
  state.victoryShown = Boolean(data.victoryShown);
  state.xp = Number(data.xp) || 0;
  state.player.x = data.player?.x ?? 0;
  state.player.z = data.player?.z ?? 16;
  state.player.facing = data.player?.facing ?? Math.PI;
  state.player.y = terrainHeight(state.player.x, state.player.z);
  state.yaw = 0;
  state.pitch = 0.3;

  player.group.position.set(state.player.x, state.player.y, state.player.z);
  player.group.rotation.y = state.player.facing;

  world.setSeason(state.season);
  farm.restore(data.farm);
  farm.refreshAll(state.season);
  placeCamera();
}

window.addEventListener('beforeunload', saveGame);
setInterval(() => {
  if (state.started && !state.paused) saveGame();
}, 20000);

/* ---------------- target selection ---------------- */
function targetCenter(t) {
  const p = t.entity.group.position;
  return new THREE.Vector3(p.x, p.y + (t.type === 'ibex' ? 1.05 : 0), p.z);
}

function targetAlive(t) {
  if (!t) return false;
  return t.type === 'ibex' ? (t.entity.alive && !t.entity.collected) : t.entity.alive;
}

function availableTargets() {
  const out = [];
  for (const i of ibexHerd.list) if (i.alive && !i.collected) out.push({ entity: i, type: 'ibex', name: 'Ibex' });
  for (const b of birds.list) if (b.alive) out.push({ entity: b, type: 'bird', name: 'Bird' });
  return out
    .map((t) => ({ ...t, distance: camera.position.distanceTo(targetCenter(t)) }))
    .filter((t) => t.distance < 90)
    .sort((a, b) => a.distance - b.distance);
}

function cycleTarget(step) {
  const list = availableTargets();
  if (!list.length) {
    clearTarget();
    hud.toast('No animal target nearby', 'warn', 1600);
    return;
  }
  targetIndex = ((targetIndex + step) % list.length + list.length) % list.length;
  lockedTarget = list[targetIndex];
  hud.setTarget(lockedTarget);
  hud.toast(`Target locked: ${lockedTarget.name}`, 'info', 1500);
  Audio.sfx('pickup');
}

function clearTarget() {
  lockedTarget = null;
  targetIndex = -1;
  hud.setTarget(null);
  hud.positionTarget(0, 0, false);
}

function updateTargetMarker() {
  if (!lockedTarget || !targetAlive(lockedTarget)) {
    if (lockedTarget) clearTarget();
    return;
  }
  const ndc = targetCenter(lockedTarget).project(camera);
  const visible = ndc.z > -1 && ndc.z < 1 && Math.abs(ndc.x) < 1.05 && Math.abs(ndc.y) < 1.05;
  hud.positionTarget(
    (ndc.x * 0.5 + 0.5) * window.innerWidth,
    (-ndc.y * 0.5 + 0.5) * window.innerHeight,
    visible
  );
}

/* ---------------- stances ---------------- */
function setStance(next) {
  stance = next;
  player.setStance(next);
  state.player.stance = next;
  if (next === 'sit') hud.toast('Sitting — quieter, easier to aim.', 'info', 1800);
  else if (next === 'lie') hud.toast('Prone — low profile, animals notice you later.', 'info', 2000);
  else hud.toast('Standing.', 'info', 1200);
  updateHUD(true);
}

/* ---------------- actions ---------------- */
let currentInteraction = null;

function applyLoot(loot) {
  if (!loot) return;
  for (const [k, v] of Object.entries(loot)) {
    if (state.inv[k] === undefined) state.inv[k] = 0;
    state.inv[k] += v;
  }
}

function cookAtFire() {
  if (state.inv.rawMeat <= 0) {
    return { msg: 'You have no raw meat. Hunt an ibex or a bird first.', type: 'warn' };
  }
  const n = Math.min(2, state.inv.rawMeat);
  state.inv.rawMeat -= n;
  state.inv.cookedMeat += n;
  state.cooked += n;
  return { msg: `Cooked ${n} meat at the campfire`, type: 'good', sfx: 'cook' };
}

function interact() {
  if (!currentInteraction || state.dead) return;
  const res = currentInteraction.run();
  if (!res) return;
  if (res.loot) applyLoot(res.loot);
  if (res.loot?.wool) state.sheared++;
  if (res.planted) state.planted++;
  if (res.harvested) state.harvested++;
  if (res.cooked) state.cooked += res.cooked;
  if (res.sfx) Audio.sfx(res.sfx);
  else if (res.type === 'good') Audio.sfx('pickup');
  if (res.type === 'warn') Audio.sfx('error');
  hud.toast(res.msg, res.type || 'info');
  updateHUD(true);
  checkObjectives();
  saveGame();
}

function eat() {
  if (state.dead) return;
  const inv = state.inv;
  if (inv.cookedMeat > 0) {
    inv.cookedMeat--;
    state.stats.hunger = clamp(state.stats.hunger + 35, 0, 100);
    state.stats.health = clamp(state.stats.health + 3, 0, 100);
    Audio.sfx('eat');
    hud.toast('Ate cooked meat (+35 hunger)', 'good');
  } else if (inv.grain > 0) {
    inv.grain--;
    state.stats.hunger = clamp(state.stats.hunger + 18, 0, 100);
    Audio.sfx('eat');
    hud.toast('Ate a handful of grain (+18 hunger)', 'good');
  } else if (inv.rawMeat > 0) {
    inv.rawMeat--;
    state.stats.hunger = clamp(state.stats.hunger + 15, 0, 100);
    state.stats.health = clamp(state.stats.health - 4, 0, 100);
    Audio.sfx('eat');
    hud.toast('Ate raw meat — your stomach protests (-4 health)', 'warn');
  } else {
    Audio.sfx('error');
    hud.toast('No food left. Hunt, farm or shear for supplies.', 'warn');
  }
  updateHUD(true);
}

function toggleSeason() {
  state.season = state.season === 'winter' ? 'summer' : 'winter';
  world.setSeason(state.season);
  farm.refreshAll(state.season);
  Audio.sfx('season');
  document.body.classList.toggle('summer', state.season === 'summer');
  hud.toast(
    state.season === 'winter'
      ? 'Winter returns. Stay near the fire to keep warm.'
      : 'Summer! The snow melts — the fields can be planted now.',
    'info',
    4200
  );
  updateHUD(true);
  saveGame();
}

function callFlock() {
  flock.call();
  Audio.sfx('call');
  hud.toast('The flock will follow you for 30 seconds.', 'info');
}

/* ---------------- objectives ---------------- */
function nearestAnimal(list, filter) {
  let best = null;
  let dist = Infinity;
  for (const a of list) {
    if (filter && !filter(a)) continue;
    const d = Math.hypot(state.player.x - a.group.position.x, state.player.z - a.group.position.z);
    if (d < dist) { dist = d; best = a; }
  }
  return best;
}

const OBJECTIVES = [
  {
    key: 'hunt', text: 'Hunt an ibex on the slopes', done: () => state.kills.ibex > 0,
    target: () => nearestAnimal(ibexHerd.list, (i) => i.alive && !i.collected),
  },
  {
    key: 'bird', text: 'Shoot a bird from the sky', done: () => state.kills.birds > 0,
    target: () => nearestAnimal(birds.list, (b) => b.alive),
  },
  {
    key: 'cook', text: 'Cook meat at the campfire', done: () => state.cooked > 0,
    target: () => ({ group: { position: new THREE.Vector3(world.campfire.x, 0, world.campfire.z) } }),
  },
  {
    key: 'plant', text: 'Plant wheat in summer', done: () => state.planted > 0,
    target: () => {
      const plot = farm.plots.find((p) => p.state === 'empty');
      return plot ? { group: { position: new THREE.Vector3(plot.x, 0, plot.z) } } : null;
    },
  },
  {
    key: 'harvest', text: 'Harvest ripe wheat', done: () => state.harvested > 0,
    target: () => {
      const plot = farm.plots.find((p) => p.state === 'ready') || farm.plots.find((p) => p.state === 'growing');
      return plot ? { group: { position: new THREE.Vector3(plot.x, 0, plot.z) } } : null;
    },
  },
  {
    key: 'shear', text: 'Shear a sheep for wool', done: () => state.sheared > 0,
    target: () => nearestAnimal(flock.list, (s) => s.cooldown <= 0),
  },
];

function checkObjectives() {
  for (const o of OBJECTIVES) {
    if (!state.objectives[o.key] && o.done()) {
      state.objectives[o.key] = true;
      state.xp += 25;
      hud.toast(`Objective complete — ${o.text}`, 'good', 3800);
      CrazyGames.happyTime();
      CrazyGames.reportProgress(Math.round(OBJECTIVES.filter((x) => state.objectives[x.key]).length / OBJECTIVES.length * 100));
    }
  }
  if (!state.victoryShown && OBJECTIVES.every((o) => state.objectives[o.key])) {
    state.victoryShown = true;
    saveGame();
    hud.showVictory([
      { label: 'Day', value: state.day },
      { label: 'Level', value: Math.floor(state.xp / 100) + 1 },
      { label: 'Objectives', value: OBJECTIVES.length },
    ]);
    CrazyGames.gameplayStop();
  }
}

/* ---------------- waypoint marker ---------------- */
const waypointBeacon = new THREE.Group();
const waypointGem = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.34, 0),
  new THREE.MeshBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: 0.95 })
);
const waypointBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.06, 0.28, 2.6, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
);
waypointBeam.position.y = 1.3;
waypointBeacon.add(waypointGem, waypointBeam);
waypointBeacon.visible = false;
scene.add(waypointBeacon);
let waypointTime = 0;

function updateWaypoint(dt) {
  const next = OBJECTIVES.find((o) => !state.objectives[o.key]);
  if (!next || !next.target || state.dead || !state.started || state.paused) {
    hud.setWaypoint(null);
    waypointBeacon.visible = false;
    return;
  }
  const target = next.target();
  if (!target) {
    hud.setWaypoint(null);
    waypointBeacon.visible = false;
    return;
  }
  const p = target.group.position;
  const distance = Math.hypot(state.player.x - p.x, state.player.z - p.z);
  hud.setWaypoint(next.text, distance);
  waypointBeacon.visible = true;
  waypointTime += dt;
  waypointBeacon.position.set(p.x, terrainHeight(p.x, p.z) + 2.2 + Math.sin(waypointTime * 2) * 0.22, p.z);
  waypointBeacon.rotation.y += dt * 1.6;
}

/* ---------------- freely-aimed weapon / hitscan ---------------- */
const weapon = new THREE.Group();
const weaponMat = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.35, metalness: 0.7 });
const fallbackWeapon = new THREE.Group();
const fallbackReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.12), weaponMat);
const fallbackBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 8), weaponMat);
fallbackBarrel.rotation.x = Math.PI / 2;
fallbackBarrel.position.z = 0.5;
const fallbackScope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), weaponMat);
fallbackScope.rotation.x = Math.PI / 2;
fallbackScope.position.y = 0.14;
fallbackWeapon.add(fallbackReceiver, fallbackBarrel, fallbackScope);
fallbackWeapon.scale.setScalar(1.15);
weapon.add(fallbackWeapon);
scene.add(weapon);

const muzzleFlash = new THREE.Group();
const flashCore = new THREE.Mesh(
  new THREE.SphereGeometry(0.09, 8, 6),
  new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
);
const flashCone = new THREE.Mesh(
  new THREE.ConeGeometry(0.07, 0.3, 6),
  new THREE.MeshBasicMaterial({ color: 0xffa33a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
);
flashCone.rotation.x = -Math.PI / 2;
flashCone.position.z = 0.15;
muzzleFlash.add(flashCore, flashCone);
muzzleFlash.position.set(0, 0.02, 0.92);
muzzleFlash.visible = false;
weapon.add(muzzleFlash);

const tracerMat = new THREE.LineBasicMaterial({
  color: 0xffdca8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
});
const tracers = [];
const impacts = [];

function shoot() {
  if (state.dead || shotCooldown > 0) return;
  if (state.inv.ammo <= 0) {
    Audio.sfx('error');
    hud.toast('Out of ammo — press R to reload', 'warn', 2200);
    shotCooldown = 0.25;
    return;
  }

  shotCooldown = 0.42;
  state.inv.ammo--;
  updateHUD(true);
  aimingPulse = 0.35;
  flashTimer = 0.075;
  muzzleFlash.visible = true;
  Audio.sfx('gunshot');
  ibexHerd.alert(camera.position, 5, 55);
  birds.alert(camera.position, 4, 60);

  // recoil kick
  state.pitch = clamp(state.pitch - (aiming ? 0.012 : 0.035), -1.35, 1.35);

  const dir = new THREE.Vector3();
  if (lockedTarget && targetAlive(lockedTarget)) {
    dir.copy(targetCenter(lockedTarget)).sub(camera.position).normalize();
  } else {
    camera.getWorldDirection(dir);
  }
  const origin = camera.position.clone();
  const far = origin.clone().addScaledVector(dir, 150);

  const ibex = ibexHerd.hitSegment(origin, far);
  const bird = birds.hitSegment(origin, far);
  const dIbex = ibex ? origin.distanceTo(ibex.group.position) : Infinity;
  const dBird = bird ? origin.distanceTo(bird.group.position) : Infinity;

  let target = far;
  let hitAnimal = null;
  if (ibex && dIbex <= dBird) {
    hitAnimal = { type: 'ibex', entity: ibex };
    target = ibex.group.position.clone();
    target.y += 1.05;
  } else if (bird) {
    hitAnimal = { type: 'bird', entity: bird };
    target = bird.group.position.clone();
  } else {
    // ground intersection by marching along the ray
    for (let d = 2; d < 150; d += 1.5) {
      const p = origin.clone().addScaledVector(dir, d);
      const ground = terrainHeight(p.x, p.z);
      if (p.y <= ground) {
        target = p;
        target.y = ground + 0.05;
        break;
      }
    }
  }

  player.group.updateMatrixWorld(true);
  const muzzle = muzzleFlash.getWorldPosition(new THREE.Vector3());
  const tracer = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([muzzle, target]),
    tracerMat.clone()
  );
  scene.add(tracer);
  tracers.push({ mesh: tracer, life: 0.09 });

  const impact = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 6),
    new THREE.MeshBasicMaterial({
      color: hitAnimal ? 0xff8b7a : 0xdfeaff,
      transparent: true, opacity: 0.9, depthWrite: false,
    })
  );
  impact.position.copy(target);
  scene.add(impact);
  impacts.push({ mesh: impact, life: 0.25 });

  if (hitAnimal) {
    Audio.sfx('hit');
    if (hitAnimal.type === 'ibex') {
      ibexHerd.kill(hitAnimal.entity);
      state.kills.ibex++;
      hud.toast('Ibex hit! Walk up to it and skin it.', 'good', 3800);
    } else {
      birds.kill(hitAnimal.entity);
      state.kills.birds++;
      state.inv.rawMeat += 1;
      hud.toast('Bird down! +1 raw meat', 'good', 3200);
    }
    checkObjectives();
    updateHUD(true);
    saveGame();
  }
}

function updateShots(dt) {
  if (flashTimer > 0) {
    flashTimer -= dt;
    muzzleFlash.visible = flashTimer > 0;
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i];
    t.life -= dt;
    t.mesh.material.opacity = Math.max(0, t.life / 0.09) * 0.9;
    if (t.life <= 0) {
      scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
      tracers.splice(i, 1);
    }
  }
  for (let i = impacts.length - 1; i >= 0; i--) {
    const p = impacts[i];
    p.life -= dt;
    const k = Math.max(0, p.life / 0.25);
    p.mesh.material.opacity = k * 0.9;
    p.mesh.scale.setScalar(1 + (1 - k) * 2);
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      impacts.splice(i, 1);
    }
  }
}

function updateWeapon(dt, time) {
  player.group.updateMatrixWorld(true);
  player.body.updateMatrixWorld(true);
  const shoulder = player.body.localToWorld(new THREE.Vector3(0.36, 1.34, 0.34));
  shoulder.x += Math.sin(time * 2.1) * 0.012;
  shoulder.y += Math.cos(time * 1.7) * 0.01;

  const dir = new THREE.Vector3();
  if (lockedTarget && targetAlive(lockedTarget)) {
    dir.copy(targetCenter(lockedTarget)).sub(camera.position).normalize();
  } else {
    camera.getWorldDirection(dir);
  }
  const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);

  weapon.position.lerp(shoulder, Math.min(1, dt * 16));
  weapon.quaternion.slerp(targetQuat, Math.min(1, dt * 16));
}

function reload() {
  if (state.dead || state.inv.ammo >= 30 || state.inv.reserve <= 0) {
    if (state.inv.reserve <= 0 && !state.dead) hud.toast('No reserve ammo left', 'warn', 2000);
    return;
  }
  shotCooldown = 1.15;
  Audio.sfx('reload');
  hud.toast('Reloading…', 'info', 1200);
  setTimeout(() => {
    if (!state.started) return;
    const take = Math.min(30 - state.inv.ammo, state.inv.reserve);
    state.inv.ammo += take;
    state.inv.reserve -= take;
    hud.toast('Reloaded', 'good', 1600);
    updateHUD(true);
    saveGame();
  }, 1100);
}

/* ---------------- interaction discovery ---------------- */
function updateInteraction() {
  if (!state.started || state.dead) {
    hud.setPrompt(null);
    return;
  }
  const p = { x: state.player.x, z: state.player.z };
  const list = [];

  const fd = Math.hypot(p.x - world.campfire.x, p.z - world.campfire.z);
  if (fd < 3.9) {
    list.push({
      distance: fd,
      label: state.inv.rawMeat > 0 ? 'Cook raw meat on the fire' : 'Campfire — bring raw meat here',
      run: cookAtFire,
    });
  }

  list.push(...farm.interactables(p, state.season, state.inv));
  list.push(...ibexHerd.interactables(p));
  list.push(...flock.interactables(p));

  list.sort((a, b) => a.distance - b.distance);
  currentInteraction = list[0] || null;
  hud.setPrompt(currentInteraction ? currentInteraction.label : null);
}

/* ---------------- update loop ---------------- */
const clock = new THREE.Clock();
let elapsed = 0;
let hudTimer = 0;
let mapTimer = 0;
let vy = 0;
let grounded = true;
let respawnTimer = 0;

function updatePlayer(dt) {
  const fwd = clamp((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + vMoveY, -1, 1);
  const strafe = clamp((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + vMoveX, -1, 1);

  let dx = 0, dz = 0;
  if (fwd !== 0 || strafe !== 0) {
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    dx = -sin * fwd + cos * strafe;
    dz = -cos * fwd - sin * strafe;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
  }

  const moving = dx !== 0 || dz !== 0;
  const wantSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && moving && stance === 'stand' && !aiming;
  const canSprint = wantSprint && state.stats.stamina > 2;
  const speed = stance === 'sit' ? 0 : stance === 'lie' ? 1.8 : canSprint ? 7.4 : 4.4;
  const moveSpeed = aiming ? speed * 0.55 : speed;

  if (canSprint) state.stats.stamina = clamp(state.stats.stamina - 17 * dt, 0, 100);
  else state.stats.stamina = clamp(state.stats.stamina + 13 * dt, 0, 100);

  let nx = state.player.x + dx * moveSpeed * dt;
  let nz = state.player.z + dz * moveSpeed * dt;

  // collide with houses / nearby trees
  for (const c of world.treeColliders) {
    const d = Math.hypot(nx - c.x, nz - c.z);
    const min = c.r + 0.42;
    if (d < min) {
      if (d < 1e-4) {
        nx = c.x + min;
      } else {
        nx = c.x + ((nx - c.x) / d) * min;
        nz = c.z + ((nz - c.z) / d) * min;
      }
    }
  }

  // valley boundary
  const rr = Math.hypot(nx, nz);
  if (rr > 148) {
    nx *= 148 / rr;
    nz *= 148 / rr;
  }

  state.player.x = nx;
  state.player.z = nz;

  const ground = terrainHeight(nx, nz);
  if (grounded && jumpQueued && !state.dead && stance === 'stand') {
    vy = 6.4;
    grounded = false;
  }
  jumpQueued = false;

  vy -= 21 * dt;
  let y = state.player.y + vy * dt;
  if (y <= ground) {
    y = ground;
    vy = 0;
    grounded = true;
  }
  state.player.y = y;

  player.group.position.set(nx, y, nz);

  if (moving) {
    const target = Math.atan2(dx, dz);
    state.player.facing = angleLerp(state.player.facing, target, Math.min(1, dt * 11));
  }
  player.group.rotation.y = state.player.facing;
  player.animate(dt, moving, canSprint, aimingPulse > 0 || shotCooldown > 0.3);
}

function updateSurvival(dt, night) {
  const s = state.stats;
  s.hunger = clamp(s.hunger - dt * 0.32, 0, 100);

  const nearFire = Math.hypot(state.player.x - world.campfire.x, state.player.z - world.campfire.z) < 6;
  let warmthRate;
  if (state.season === 'summer') warmthRate = nearFire ? 2.5 : 0.9;
  else warmthRate = nearFire ? 6.5 : -(0.6 + night * 0.7);

  s.warmth = clamp(s.warmth + warmthRate * dt, 0, 100);
  s.stamina = clamp(s.stamina, 0, 100);

  let hpRate = 0;
  if (s.hunger <= 0) hpRate -= 2.2;
  if (s.warmth <= 0) hpRate -= 3.4;
  if (s.hunger > 55 && s.warmth > 45 && s.health < 100) hpRate += 0.4;
  s.health = clamp(s.health + hpRate * dt, 0, 100);

  if (s.health <= 0 && !state.dead) die();
}

function die() {
  state.dead = true;
  state.stats.health = 0;
  Audio.sfx('death');
  hud.showDeath(true);
  hud.setPrompt(null);
  respawnTimer = 2.8;
  state.inv.rawMeat = Math.floor(state.inv.rawMeat / 2);
  saveGame();
}

function respawn() {
  state.dead = false;
  state.stats = { health: 65, hunger: 60, warmth: 70, stamina: 100 };
  state.player.x = 0;
  state.player.z = 16;
  state.player.y = terrainHeight(0, 16);
  player.group.position.set(0, state.player.y, 16);
  state.yaw = 0;
  state.pitch = 0.3;
  placeCamera();
  hud.showDeath(false);
  hud.toast('You wake near the village fire. Be careful out there.', 'info', 4200);
}

function updateCamera(dt) {
  const dist = stance === 'lie' ? 4.6 : stance === 'sit' ? 5.4 : 6.4;
  const cp = Math.cos(state.pitch);
  const normalPos = new THREE.Vector3(
    state.player.x + Math.sin(state.yaw) * dist * cp,
    state.player.y + (stance === 'lie' ? 0.55 : stance === 'sit' ? 1.05 : 1.6) + Math.sin(state.pitch) * dist,
    state.player.z + Math.cos(state.yaw) * dist * cp
  );
  const minY = terrainHeight(normalPos.x, normalPos.z) + 0.7;
  if (normalPos.y < minY) normalPos.y = minY;
  const normalLook = new THREE.Vector3(
    state.player.x,
    state.player.y + (stance === 'lie' ? 0.4 : stance === 'sit' ? 0.95 : 1.45),
    state.player.z
  );

  // aim-down-sights: shoulder camera looking along the barrel
  const forward = new THREE.Vector3(
    -Math.sin(state.yaw) * cp,
    -Math.sin(state.pitch) * 0.35,
    -Math.cos(state.yaw) * cp
  ).normalize();
  const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  const adsPos = new THREE.Vector3(
    state.player.x,
    state.player.y + (stance === 'lie' ? 0.55 : stance === 'sit' ? 1.2 : 1.58),
    state.player.z
  ).addScaledVector(forward, -2.0).addScaledVector(right, 0.82);
  const adsLook = adsPos.clone().addScaledVector(forward, 50);

  aimBlend += ((aiming() ? 1 : 0) - aimBlend) * Math.min(1, dt * 9);
  const targetPos = normalPos.lerp(adsPos, aimBlend);
  const targetLook = normalLook.lerp(adsLook, aimBlend);

  const k = Math.min(1, dt * 12);
  camera.position.lerp(targetPos, k);
  lookTarget.lerp(targetLook, k);
  camera.lookAt(lookTarget);

  const targetFov = 58 - aimBlend * 28;
  if (Math.abs(camera.fov - targetFov) > 0.01) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
}

function updateHUD(force = false) {
  hud.updateStats(state.stats);
  hud.updateInventory(state.inv);
  const temp = state.season === 'winter' ? (state.time > 0.75 || state.time < 0.25 ? '−14°C' : '−7°C') : (state.time > 0.75 || state.time < 0.25 ? '+8°C' : '+17°C');
  hud.updateMeta({ season: state.season, day: state.day, time: state.time, temp });
  hud.setObjectives(OBJECTIVES.map((o) => ({ text: o.text, done: !!state.objectives[o.key] })));
  hud.setRestoration(OBJECTIVES.filter((o) => state.objectives[o.key]).length, OBJECTIVES.length);
}

function drawMap() {
  hud.drawMinimap({
    season: state.season,
    player: state.player,
    houses: world.houses,
    fields: world.fields,
    pen: world.pen,
    campfire: world.campfire,
    sheep: flock.list,
    ibex: ibexHerd.list,
  });
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (state.started && !state.paused) {
    state.time += dt / DAY_SECONDS;
    if (state.time >= 1) {
      state.time -= 1;
      state.day++;
      hud.toast(`Day ${state.day} begins.`, 'info', 2600);
    }

    const light = world.setTimeOfDay(state.time, state.season);

    if (!state.dead) {
      updatePlayer(dt);
      updateSurvival(dt, light.night);
      updateInteraction();
    } else {
      player.animate(dt, false, false, false);
      respawnTimer -= dt;
      if (respawnTimer <= 0) respawn();
    }

    ibexHerd.update(dt, state.player, elapsed);
    birds.update(dt, elapsed);
    flock.update(dt, state.player, elapsed);
    farm.update(dt, state.season);
    if (touchFire) shoot();
    updateShots(dt);
    updateTargetMarker();
    updateWaypoint(dt);

    shotCooldown = Math.max(0, shotCooldown - dt);
    aimingPulse = Math.max(0, aimingPulse - dt);

    hudTimer += dt;
    if (hudTimer > 0.12) {
      hudTimer = 0;
      updateHUD();
    }
    mapTimer += dt;
    if (mapTimer > 0.2) {
      mapTimer = 0;
      drawMap();
    }

    world.update(dt, new THREE.Vector3(state.player.x, state.player.y, state.player.z));
  } else {
    // idle animation behind the menus
    player.animate(dt, false, false, false);
    world.setTimeOfDay(state.time, state.season);
    world.update(dt, new THREE.Vector3(state.player.x, state.player.y, state.player.z));
  }

  updateCamera(dt);
  updateWeapon(dt, elapsed);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

drawMap();
updateHUD();
tick();

/* ---------------- high-detail Blender models (loaded async) ---------------- */
const MODEL_URLS = {
  survivor: 'assets/models/survivor.glb?v=10',
  ibex: 'assets/models/ibex.glb?v=9',
  sheep: 'assets/models/sheep.glb?v=9',
  bird: 'assets/models/bird.glb?v=9',
  pine: 'assets/models/pine.glb?v=9',
  house: 'assets/models/house.glb?v=9',
  rifle: 'assets/models/rifle.glb?v=9',
};

let loadedModels = {};
const gltfLoader = new GLTFLoader();
Promise.all(
  Object.entries(MODEL_URLS).map(async ([key, url]) => {
    try {
      const gltf = await gltfLoader.loadAsync(url);
      return [key, gltf.scene];
    } catch (err) {
      console.warn(`Could not load ${key} model:`, err.message);
      return [key, null];
    }
  })
).then((entries) => {
  const models = Object.fromEntries(entries);
  loadedModels = models;
  if (models.survivor) player.applyModel(models.survivor, -Math.PI / 2);
  if (models.ibex) ibexHerd.applyModel(models.ibex);
  if (models.sheep) flock.applyModel(models.sheep);
  if (models.bird) birds.applyModel(models.bird);
  if (models.rifle) {
    weapon.children.slice().forEach((child) => { if (child !== muzzleFlash) weapon.remove(child); });
    const rifleModel = models.rifle.clone(true);
    rifleModel.scale.setScalar(1.15);
    rifleModel.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    weapon.add(rifleModel);
  }
  world.applyModels({ house: models.house, pine: models.pine });

  if (models.survivor || models.house || models.pine) {
    hud.toast('High-detail 3D models loaded', 'info', 2600);
  }
});

CrazyGames.initCrazyGames().then(() => {
  if (CrazyGames.isMobile()) {
    isTouch = true;
    touchUI.classList.add('active');
  }
});

// expose a tiny debug handle for tweaking from the console
window.__snowValley = {
  state, world, player, ibexHerd, birds, flock, farm,
  saveGame, loadGame, startGame, shoot, interact, toggleSeason, reload,
  get ammo() { return state.inv.ammo; },
  setStance,
  aiming,
  cycleTarget,
  clearTarget,
  weapon,
  get target() { return lockedTarget; },
  get models() { return loadedModels; },
  OBJECTIVES,
  checkObjectives,
};
