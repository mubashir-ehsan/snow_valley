import * as THREE from 'three';
import { clamp, fbm, lerp, rand, smoothstep } from './util.js';

/* ------------------------------------------------------------------ */
/* Terrain height: a flat village bowl ringed by rising mountain slopes */
/* ------------------------------------------------------------------ */
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const flat = smoothstep(26, 62, r); // 0 inside the village
  let h = (fbm(x * 0.022 + 3.1, z * 0.022 - 1.7, 4) - 0.5) * 9.5;
  h += (fbm(x * 0.07 - 4.2, z * 0.07 + 2.4, 2) - 0.5) * 2.4;
  h *= flat;
  const rim = smoothstep(72, 175, r);
  h += Math.pow(rim, 1.7) * 68;
  return h;
}

const DAY_LENGTH = 480; // seconds per in-game day

export function buildWorld(scene) {
  const winterTop = new THREE.Color(0x3f87d1);
  const winterBottom = new THREE.Color(0xd6e9f8);
  const nightTop = new THREE.Color(0x050b18);
  const nightBottom = new THREE.Color(0x101d33);
  const duskTop = new THREE.Color(0x2c3a66);
  const duskBottom = new THREE.Color(0xf0a35e);

  scene.fog = new THREE.Fog(0xc9dcee, 90, 480);

  /* ---------------- sky ---------------- */
  const skyUniforms = {
    top: { value: winterTop.clone() },
    bottom: { value: winterBottom.clone() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunStrength: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(620, 32, 18),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float sunStrength;
        varying vec3 vWorld;
        void main() {
          vec3 dir = normalize(vWorld);
          float t = pow(max(dir.y, 0.0), 0.72);
          vec3 col = mix(bottom, top, t);
          float glow = pow(max(dot(dir, normalize(sunDir)), 0.0), 7.0);
          col += vec3(1.0, 0.72, 0.42) * glow * 0.55 * sunStrength;
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  scene.add(sky);

  /* ---------------- lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xbcd6f2, 0x46505c, 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 2;
  scene.add(sun);
  scene.add(sun.target);

  const moon = new THREE.DirectionalLight(0x9db8ff, 0);
  scene.add(moon);

  const sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();

  /* ---------------- terrain ---------------- */
  const SIZE = 680;
  const SEG = 170;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, terrainHeight(x, z));
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const count = pos.count;
  const winterCols = new Float32Array(count * 3);
  const summerCols = new Float32Array(count * 3);
  const c = new THREE.Color();
  const rock = new THREE.Color(0x6e7785);
  const snow = new THREE.Color(0xecf3fa);
  const grassA = new THREE.Color(0x5f8d45);
  const grassB = new THREE.Color(0x86ab5f);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), h = pos.getY(i), z = pos.getZ(i);
    const slope = norm.getY(i);
    const n = fbm(x * 0.35 + 7, z * 0.35 - 3, 2);

    if (slope < 0.62) {
      c.copy(rock).offsetHSL(0, 0, (n - 0.5) * 0.1);
      winterCols.set([c.r, c.g, c.b], i * 3);
      summerCols.set([c.r, c.g, c.b], i * 3);
    } else if (h > 34 && n > 0.52) {
      c.copy(rock).lerp(snow, 0.35).offsetHSL(0, 0, (n - 0.5) * 0.08);
      winterCols.set([c.r, c.g, c.b], i * 3);
      c.copy(grassA).lerp(rock, 0.7).offsetHSL(0, 0, (n - 0.5) * 0.08);
      summerCols.set([c.r, c.g, c.b], i * 3);
    } else {
      c.copy(snow).offsetHSL(0, 0, (n - 0.5) * 0.04);
      winterCols.set([c.r, c.g, c.b], i * 3);
      c.copy(grassA).lerp(grassB, n).offsetHSL(0, (n - 0.5) * 0.05, (n - 0.5) * 0.06);
      summerCols.set([c.r, c.g, c.b], i * 3);
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(winterCols.slice(), 3));
  // subtle procedural detail used as a bump map so snow/rock/grass are not flat
  function makeTerrainDetailTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm(x * 0.06, y * 0.06, 4);
        const v = Math.floor(70 + n * 160);
        const i = (y * size + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(48, 48);
    return tex;
  }

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    bumpMap: makeTerrainDetailTexture(),
    bumpScale: 0.05,
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  /* ---------------- paths / plaza ---------------- */
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 1 });
  const pathGeoA = new THREE.PlaneGeometry(3.6, 86);
  const pathGeoB = new THREE.PlaneGeometry(3.6, 86);
  const pathA = new THREE.Mesh(pathGeoA, pathMat);
  pathA.rotation.x = -Math.PI / 2;
  pathA.position.set(0, 0.03, 0);
  const pathB = new THREE.Mesh(pathGeoB, pathMat);
  pathB.rotation.x = -Math.PI / 2;
  pathB.rotation.z = Math.PI / 2;
  pathB.position.set(0, 0.032, 0);
  scene.add(pathA, pathB);

  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(9, 48),
    new THREE.MeshStandardMaterial({ color: 0xcfd8e3, roughness: 1 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.025;
  scene.add(plaza);

  /* ---------------- distant mountains ---------------- */
  const mountains = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x55606d, roughness: 1, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf3f8fd, roughness: 0.85, flatShading: true });
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 + rand(-0.08, 0.08);
    const dist = rand(200, 290);
    const height = rand(95, 185);
    const radius = rand(55, 100);
    const mx = Math.cos(ang) * dist;
    const mz = Math.sin(ang) * dist;

    const base = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), rockMat);
    base.position.set(mx, 50 + height * 0.5, mz);
    base.scale.set(radius, height, radius);
    base.rotation.y = rand(0, Math.PI);
    mountains.add(base);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), capMat);
    cap.position.set(mx, 50 + height * 0.74, mz);
    cap.scale.set(radius * 0.62, height * 0.52, radius * 0.62);
    cap.rotation.y = base.rotation.y;
    mountains.add(cap);
  }
  scene.add(mountains);

  /* ---------------- trees (instanced) ---------------- */
  const housePlans = [];
  const houseBlockers = [
    { x: 0, z: 14, r: 18 },  // player spawn clearance
    { x: 0, z: 23, r: 13 },  // third-person camera lane
    { x: 21, z: 0, r: 12 },  // farm fields
    { x: -24, z: 0, r: 12 }, // sheep pen
    { x: 0, z: 3.5, r: 7 },  // campfire plaza
  ];
  let houseTries = 0;
  while (housePlans.length < 11 && houseTries < 400) {
    houseTries++;
    const a = rand(0, Math.PI * 2);
    const rad = rand(16, 29);
    const hx = Math.cos(a) * rad;
    const hz = Math.sin(a) * rad;
    if (houseBlockers.some((b) => Math.hypot(hx - b.x, hz - b.z) < b.r)) continue;
    if (housePlans.some((h) => Math.hypot(hx - h.x, hz - h.z) < 8.5)) continue;
    housePlans.push({ x: hx, z: hz, ang: a });
  }

  const pen = { x: -24, z: 0, r: 7 };
  const fields = { x: 21, z: 0, w: 16, d: 12 };
  const campfire = { x: 0, z: 3.5 };

  const trees = [];
  let attempts = 0;
  while (trees.length < 185 && attempts < 3000) {
    attempts++;
    const ang = rand(0, Math.PI * 2);
    const rad = rand(13, 130);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (rad < 48 && (Math.abs(x) < 9 || Math.abs(z) < 6)) continue; // clear paths and camera lane
    if (Math.hypot(x - 0, z - 16) < 13) continue; // clear the player spawn
    if (rad < 34) {
      let bad = false;
      for (const hp of housePlans) {
        if (Math.hypot(x - hp.x, z - hp.z) < 8) { bad = true; break; }
      }
      if (bad) continue;
      if (x > 11 && x < 32 && Math.abs(z) < 9) continue; // fields
      if (Math.hypot(x - pen.x, z - pen.z) < 11) continue; // pen
      if (Math.hypot(x - campfire.x, z - campfire.z) < 8) continue;
    }
    trees.push({ x, z, s: rand(0.75, rad < 45 ? 1.15 : 1.55), r: rand(0, Math.PI * 2) });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3524, roughness: 1 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  coneGeo.translate(0, 0.5, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const foliageMesh = new THREE.InstancedMesh(coneGeo, foliageMat, trees.length * 3);
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9fe, roughness: 0.8, flatShading: true });
  const snowMesh = new THREE.InstancedMesh(coneGeo, snowMat, trees.length * 3);
  snowMesh.castShadow = false;

  const dummy = new THREE.Object3D();
  const treeGreen = new THREE.Color();
  let fi = 0, si = 0;
  const treeColliders = [];
  trees.forEach((t, i) => {
    const y = terrainHeight(t.x, t.z);
    dummy.position.set(t.x, y + 0.1, t.z);
    dummy.rotation.set(0, t.r, 0);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);

    const layers = [
      { y: 1.45, r: 2.25, h: 3.3 },
      { y: 3.35, r: 1.7, h: 2.9 },
      { y: 5.05, r: 1.15, h: 2.4 },
    ];
    treeGreen.setHSL(0.31, 0.32, 0.16 + ((i * 37) % 10) * 0.006);
    layers.forEach((L, k) => {
      dummy.position.set(t.x, y + L.y * t.s, t.z);
      dummy.rotation.set(0, t.r + k * 0.4, 0);
      dummy.scale.set(L.r * t.s, L.h * t.s, L.r * t.s);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(fi, dummy.matrix);
      foliageMesh.setColorAt(fi, treeGreen);
      fi++;

      dummy.position.set(t.x, y + (L.y + L.h * 0.24) * t.s, t.z);
      dummy.scale.set(L.r * 0.72 * t.s, L.h * 0.48 * t.s, L.r * 0.72 * t.s);
      dummy.updateMatrix();
      snowMesh.setMatrixAt(si++, dummy.matrix);
    });

    if (Math.hypot(t.x, t.z) < 55) treeColliders.push({ x: t.x, z: t.z, r: 0.55 * t.s });
  });
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  snowMesh.instanceMatrix.needsUpdate = true;
  scene.add(trunkMesh, foliageMesh, snowMesh);

  /* ---------------- houses ---------------- */
  const houses = [];
  const colliders = [];
  const roofSnowMeshes = [];

  const wallMats = [
    new THREE.MeshStandardMaterial({ color: 0xd9c9ac, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: 0x9d8b71, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: 0x8a6a4d, roughness: 0.95 }),
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a3124, roughness: 0.9 });
  const roofSnowMat = new THREE.MeshStandardMaterial({ color: 0xf2f8fe, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x6d4c33, roughness: 0.9 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x3a2a12,
    emissive: 0xffc266,
    emissiveIntensity: 1.6,
    roughness: 0.4,
  });

  function addHouse(plan, idx) {
    const w = rand(5.2, 6.8);
    const d = rand(4.4, 5.8);
    const wallH = rand(2.9, 3.5);
    const roofH = rand(1.9, 2.6);
    const g = new THREE.Group();
    g.position.set(plan.x, terrainHeight(plan.x, plan.z), plan.z);
    g.rotation.y = Math.atan2(-plan.x, -plan.z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, wallH, d),
      wallMats[idx % wallMats.length]
    );
    body.position.y = wallH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // gable roof (two tilted panels)
    const angle = Math.atan2(roofH, d / 2);
    const len = Math.hypot(d / 2, roofH) + 0.35;
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.18, len), roofMat);
      panel.position.set(0, wallH + roofH / 2, (side * d) / 4);
      panel.rotation.x = side * angle;
      panel.castShadow = true;
      panel.receiveShadow = true;
      g.add(panel);

      const snowPanel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.98, 0.2, len + 0.04), roofSnowMat);
      snowPanel.position.copy(panel.position);
      snowPanel.position.y += 0.13;
      snowPanel.rotation.copy(panel.rotation);
      snowPanel.visible = false;
      g.add(snowPanel);
      roofSnowMeshes.push(snowPanel);
    }

    // ridge beam
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.16, 0.16), trimMat);
    ridge.position.y = wallH + roofH + 0.02;
    g.add(ridge);

    // door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.1), woodMat);
    door.position.set(0, 0.875, d / 2 + 0.04);
    g.add(door);

    // windows
    for (const wx of [-1.55, 1.55]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.82, 0.06), windowMat);
      win.position.set(wx, 1.95, d / 2 + 0.03);
      g.add(win);
    }

    // chimney
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.25, 0.55), new THREE.MeshStandardMaterial({ color: 0x7b7266, roughness: 1 }));
    ch.position.set(w * 0.28, wallH + roofH * 0.7, -d * 0.18);
    ch.castShadow = true;
    g.add(ch);
    const chSnow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.65), roofSnowMat);
    chSnow.position.set(ch.position.x, ch.position.y + 0.66, ch.position.z);
    chSnow.visible = false;
    g.add(chSnow);
    roofSnowMeshes.push(chSnow);

    scene.add(g);
    houses.push({ x: plan.x, z: plan.z, w, d, group: g });
    colliders.push({ x: plan.x, z: plan.z, r: Math.max(w, d) * 0.62 });
  }
  housePlans.forEach(addHouse);

  /* ---------------- sheep pen fence ---------------- */
  const fenceGroup = new THREE.Group();
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x6f5337, roughness: 1 });
  const postGeo = new THREE.BoxGeometry(0.18, 1.25, 0.18);
  const railGeo = new THREE.BoxGeometry(1, 0.09, 0.09);
  const fencePts = [];
  const FENCE_N = 18;
  for (let i = 0; i < FENCE_N; i++) {
    const a = (i / FENCE_N) * Math.PI * 2;
    const x = pen.x + Math.cos(a) * pen.r;
    const z = pen.z + Math.sin(a) * pen.r;
    fencePts.push({ x, z });
    const post = new THREE.Mesh(postGeo, fenceMat);
    post.position.set(x, terrainHeight(x, z) + 0.62, z);
    post.castShadow = true;
    fenceGroup.add(post);
  }
  for (let i = 0; i < FENCE_N; i++) {
    const a = fencePts[i];
    const b = fencePts[(i + 1) % FENCE_N];
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    for (const yOff of [0.55, 1.0]) {
      const rail = new THREE.Mesh(railGeo, fenceMat);
      rail.scale.x = len;
      rail.position.set(midX, terrainHeight(midX, midZ) + yOff, midZ);
      rail.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      rail.castShadow = true;
      fenceGroup.add(rail);
    }
  }
  scene.add(fenceGroup);

  /* ---------------- campfire ---------------- */
  const fire = new THREE.Group();
  fire.position.set(campfire.x, 0, campfire.z);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x707a86, roughness: 1, flatShading: true });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.18, 0.3), 0), stoneMat);
    st.position.set(Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95);
    st.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    st.castShadow = true;
    fire.add(st);
  }
  const logMat = new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 });
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6), logMat);
    log.position.y = 0.18;
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 4) * Math.PI;
    fire.add(log);
  }
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 1.25, 7),
    new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff5a00, emissiveIntensity: 2.4, roughness: 0.5 })
  );
  flameOuter.position.y = 0.75;
  fire.add(flameOuter);
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffc233, emissiveIntensity: 3.0, roughness: 0.4 })
  );
  flameInner.position.y = 0.6;
  fire.add(flameInner);
  const fireLight = new THREE.PointLight(0xff8a3d, 3.2, 26, 1.6);
  fireLight.position.y = 1.1;
  fire.add(fireLight);
  scene.add(fire);

  /* ---------------- snow particles ---------------- */
  const SNOW_N = 4200;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(SNOW_N * 3);
  const snowSpeed = new Float32Array(SNOW_N);
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3] = rand(-50, 50);
    snowPos[i * 3 + 1] = rand(0, 34);
    snowPos[i * 3 + 2] = rand(-50, 50);
    snowSpeed[i] = rand(1.8, 4.4);
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  // soft round snowflake sprite (default Points are square)
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = flakeCanvas.height = 32;
  const fctx = flakeCanvas.getContext('2d');
  const fgrad = fctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  fgrad.addColorStop(0, 'rgba(255,255,255,1)');
  fgrad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  fgrad.addColorStop(1, 'rgba(255,255,255,0)');
  fctx.fillStyle = fgrad;
  fctx.fillRect(0, 0, 32, 32);
  const flakeTexture = new THREE.CanvasTexture(flakeCanvas);

  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      map: flakeTexture,
      size: 0.46,
      transparent: true,
      opacity: 0.95,
      alphaTest: 0.02,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  scene.add(snowPoints);

  /* ---------------- stars ---------------- */
  const STAR_N = 900;
  const starPos = new Float32Array(STAR_N * 3);
  for (let i = 0; i < STAR_N; i++) {
    const u = rand(0, Math.PI * 2);
    const v = rand(0.05, 1);
    const r = 560;
    const y = v;
    const rr = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(u) * rr * r;
    starPos[i * 3 + 1] = y * r;
    starPos[i * 3 + 2] = Math.sin(u) * rr * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xdfe9ff,
    size: 2.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* ---------------- season / time state ---------------- */
  let season = 'winter';
  let elapsed = 0;
  const colorAttr = geo.attributes.color;
  const glbSnow = [];

  function setSeason(s) {
    season = s;
    const winter = s === 'winter';
    colorAttr.array.set(winter ? winterCols : summerCols);
    colorAttr.needsUpdate = true;
    snowMesh.visible = winter;
    snowPoints.visible = winter;
    roofSnowMeshes.forEach((m) => (m.visible = winter));
    glbSnow.forEach((m) => (m.visible = winter));
    pathMat.color.set(winter ? 0xdbe4ee : 0xb08a5e);
    plaza.material.color.set(winter ? 0xcfd8e3 : 0xb9a184);
    scene.fog.color.set(winter ? 0xc9dcee : 0xd8e6d4);
  }

  function setTimeOfDay(t, s = season) {
    const a = (t - 0.25) * Math.PI * 2;
    const elev = Math.sin(a);
    const daylight = clamp(elev, 0, 1);
    const night = clamp(-elev, 0, 1);

    sunDir.set(Math.cos(a) * 0.95, Math.max(elev, -0.25), 0.38).normalize();

    // sky colours
    const top = nightTop.clone().lerp(winterTop, smoothstep(-0.08, 0.28, elev));
    const bottom = nightBottom.clone().lerp(winterBottom, smoothstep(-0.08, 0.28, elev));
    const warm = Math.max(0, 1 - Math.abs(elev) / 0.24) * (elev > -0.2 ? 1 : 0);
    top.lerp(duskTop, warm * 0.65);
    bottom.lerp(duskBottom, warm * 0.8);
    if (s === 'winter') {
      top.lerp(new THREE.Color(0x6d94b8), 0.12);
      bottom.lerp(new THREE.Color(0xe8f2fb), 0.12);
    }
    skyUniforms.top.value.copy(top);
    skyUniforms.bottom.value.copy(bottom);
    skyUniforms.sunDir.value.copy(sunDir);
    skyUniforms.sunStrength.value = daylight;

    sun.intensity = 2.7 * smoothstep(-0.03, 0.22, elev);
    sun.color.set(0xfff4dc).lerp(new THREE.Color(0xffb877), warm * 0.8);
    hemi.intensity = 0.22 + 1.05 * daylight;
    hemi.color.copy(bottom);
    moon.intensity = 0.5 * night;
    starMat.opacity = Math.pow(night, 1.6) * 0.95;

    scene.fog.color.copy(bottom).lerp(new THREE.Color(0xffffff), 0.12);

    return { daylight, night };
  }

  function update(dt, playerPos) {
    elapsed += dt;

    // snow fall around player
    if (snowPoints.visible) {
      const p = snowGeo.attributes.position.array;
      for (let i = 0; i < SNOW_N; i++) {
        p[i * 3 + 1] -= snowSpeed[i] * dt;
        p[i * 3] += Math.sin(elapsed * 1.3 + i) * 0.55 * dt;
        if (p[i * 3 + 1] < playerPos.y - 3) {
          p[i * 3] = playerPos.x + rand(-42, 42);
          p[i * 3 + 1] = playerPos.y + rand(20, 34);
          p[i * 3 + 2] = playerPos.z + rand(-42, 42);
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // fire flicker
    const f = Math.sin(elapsed * 13.2) * 0.12 + Math.sin(elapsed * 7.7 + 1.2) * 0.08;
    flameOuter.scale.set(1 + f, 1 + f * 1.4, 1 + f);
    flameInner.scale.set(1 - f * 0.6, 1 + f, 1 - f * 0.6);
    flameOuter.rotation.y += dt * 1.4;
    flameInner.rotation.y -= dt * 2.1;
    fireLight.intensity = 2.6 + Math.sin(elapsed * 11) * 0.35 + f;

    // keep sun shadow box anchored on player
    sun.position.copy(playerPos).addScaledVector(sunDir, 170);
    sun.target.position.copy(playerPos);
    sun.target.updateMatrixWorld();
    moon.position.copy(playerPos).add(new THREE.Vector3(-80, 120, -60));
  }

  function applyModels(models) {
    const prep = (root) => {
      root.traverse((o) => {
        if (o.isMesh && !String(o.name).includes('Snow')) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
        if (String(o.name).includes('Snow')) {
          glbSnow.push(o);
          o.visible = season === 'winter';
        }
      });
    };

    if (models.house) {
      for (const h of houses) {
        h.group.children.forEach((child) => (child.visible = false));
        const clone = models.house.clone(true);
        clone.scale.set(h.w / 6, 1, h.d / 5.2);
        h.group.add(clone);
        prep(clone);
      }
    }

    if (models.pine) {
      trunkMesh.visible = false;
      foliageMesh.visible = false;
      snowMesh.visible = false;

      // Build instanced meshes from the Blender GLB primitives so hundreds of
      // trees cost only a few draw calls instead of hundreds.
      const pineRoot = models.pine;
      const bodyRoot = pineRoot.getObjectByName('PineBody') || pineRoot;
      const snowRoot = pineRoot.getObjectByName('Snow') || pineRoot;
      const bodyParts = [];
      bodyRoot.traverse((o) => { if (o.isMesh && !String(o.name).includes('Snow')) bodyParts.push(o); });
      const snowParts = [];
      snowRoot.traverse((o) => { if (o.isMesh && String(o.name).includes('Snow')) snowParts.push(o); });

      if (bodyParts.length) {
        const dummy = new THREE.Object3D();
        for (const part of bodyParts) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, trees.length);
          inst.castShadow = true;
          inst.receiveShadow = true;
          trees.forEach((t, i) => {
            dummy.position.set(t.x, terrainHeight(t.x, t.z), t.z);
            dummy.rotation.set(0, t.r, 0);
            dummy.scale.setScalar(t.s);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          });
          inst.instanceMatrix.needsUpdate = true;
          scene.add(inst);
        }
      }

      if (snowParts.length) {
        const dummy = new THREE.Object3D();
        for (const part of snowParts) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, trees.length);
          trees.forEach((t, i) => {
            dummy.position.set(t.x, terrainHeight(t.x, t.z), t.z);
            dummy.rotation.set(0, t.r, 0);
            dummy.scale.setScalar(t.s);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          });
          inst.instanceMatrix.needsUpdate = true;
          scene.add(inst);
          glbSnow.push(inst);
          inst.visible = season === 'winter';
        }
      }

      if (!bodyParts.length && !snowParts.length) {
        // Fallback: plain clones if the GLB structure is unexpected.
        for (const t of trees) {
          const clone = pineRoot.clone(true);
          clone.position.set(t.x, terrainHeight(t.x, t.z), t.z);
          clone.rotation.y = t.r;
          clone.scale.setScalar(t.s);
          scene.add(clone);
          prep(clone);
        }
      }
    }
  }

  function setSeasonInitial() {
    setSeason('winter');
  }
  setSeasonInitial();

  return {
    terrain,
    terrainHeight,
    houses,
    trees,
    colliders,
    treeColliders: colliders.concat(treeColliders),
    applyModels,
    pen,
    fields,
    campfire,
    fireLight,
    fire,
    sky,
    sun,
    snowPoints,
    setSeason,
    setTimeOfDay,
    update,
    get season() { return season; },
  };
}
