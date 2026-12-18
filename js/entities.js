import * as THREE from 'three';
import { angleLerp, rand, segmentDistanceSq } from './util.js';

const HIT_RADIUS_IBEX = 1.35;
const HIT_RADIUS_BIRD = 1.5;

/* ================================================================== */
/* IBEX                                                                */
/* ================================================================== */
function makeIbex() {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x8a6a4b, roughness: 1 });
  const furDark = new THREE.MeshStandardMaterial({ color: 0x5f4932, roughness: 1 });
  const horn = new THREE.MeshStandardMaterial({ color: 0x2f2a24, roughness: 0.8 });
  const cast = (m) => { m.castShadow = true; return m; };

  const body = cast(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.55), fur));
  body.position.y = 0.98;
  g.add(body);

  const belly = cast(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.46), new THREE.MeshStandardMaterial({ color: 0xc7b18f, roughness: 1 })));
  belly.position.y = 0.74;
  g.add(belly);

  const neck = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.55, 7), fur));
  neck.position.set(0, 1.2, 0.42);
  neck.rotation.x = -0.55;
  g.add(neck);

  const head = cast(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.46), furDark));
  head.position.set(0, 1.44, 0.68);
  g.add(head);

  const beard = cast(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 5), furDark));
  beard.position.set(0, 1.27, 0.72);
  beard.rotation.x = Math.PI;
  g.add(beard);

  for (const sx of [-1, 1]) {
    const hornMesh = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.055, 0.62, 5), horn));
    hornMesh.position.set(sx * 0.1, 1.62, 0.58);
    hornMesh.rotation.x = -0.55;
    hornMesh.rotation.z = sx * 0.12;
    g.add(hornMesh);
    const ear = cast(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.1), furDark));
    ear.position.set(sx * 0.2, 1.5, 0.6);
    ear.rotation.z = sx * 0.3;
    g.add(ear);
  }

  for (const [sx, sz] of [[-0.42, 0.22], [0.42, 0.22], [-0.42, -0.22], [0.42, -0.22]]) {
    const leg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.78, 6), furDark));
    leg.position.set(sx, 0.4, sz);
    g.add(leg);
  }

  const tail = cast(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 5), furDark));
  tail.position.set(0, 1.05, -0.32);
  tail.rotation.x = 1.2;
  g.add(tail);

  return g;
}

export function createIbexHerd(scene, world, count = 5) {
  const list = [];

  function spawn(ibex) {
    const ang = rand(0, Math.PI * 2);
    const rad = rand(52, 88);
    ibex.x = Math.cos(ang) * rad;
    ibex.z = Math.sin(ang) * rad;
    ibex.heading = rand(0, Math.PI * 2);
    ibex.alive = true;
    ibex.collected = false;
    ibex.deathTimer = 0;
    ibex.group.visible = true;
    ibex.group.rotation.set(0, ibex.heading, 0);
    ibex.group.position.set(ibex.x, world.terrainHeight(ibex.x, ibex.z), ibex.z);
  }

  for (let i = 0; i < count; i++) {
    const group = makeIbex();
    const ibex = { group, x: 0, z: 0, heading: 0, alive: true, collected: false, deathTimer: 0, seed: rand(0, 10) };
    spawn(ibex);
    scene.add(group);
    list.push(ibex);
  }

  return {
    applyModel(model) {
      for (const entity of list) {
        entity.group.children.forEach((c) => (c.visible = false));
        const clone = model.clone(true);
        clone.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        entity.group.add(clone);
      }
    },
    list,
    hitTest(point) {
      for (const ibex of list) {
        if (!ibex.alive || ibex.collected) continue;
        const cx = ibex.group.position.x;
        const cy = ibex.group.position.y + 1.05;
        const cz = ibex.group.position.z;
        if (point.distanceTo(new THREE.Vector3(cx, cy, cz)) < HIT_RADIUS_IBEX) return ibex;
      }
      return null;
    },
    hitSegment(a, b) {
      for (const ibex of list) {
        if (!ibex.alive || ibex.collected) continue;
        const center = {
          x: ibex.group.position.x,
          y: ibex.group.position.y + 1.05,
          z: ibex.group.position.z,
        };
        if (segmentDistanceSq(center, a, b) < HIT_RADIUS_IBEX * HIT_RADIUS_IBEX) return ibex;
      }
      return null;
    },
    alert(point, seconds = 5, radius = 45) {
      for (const ibex of list) {
        if (!ibex.alive || ibex.collected) continue;
        if (Math.hypot(ibex.group.position.x - point.x, ibex.group.position.z - point.z) < radius) {
          ibex.alertTimer = seconds;
        }
      }
    },
    kill(ibex) {
      ibex.alive = false;
      ibex.deathTimer = 80;
      ibex.group.rotation.z = 1.45;
      ibex.group.position.y += 0.05;
    },
    interactables(pos) {
      const out = [];
      for (const ibex of list) {
        if (ibex.alive || ibex.collected) continue;
        const d = Math.hypot(pos.x - ibex.x, pos.z - ibex.z);
        if (d < 3.6) {
          out.push({
            distance: d,
            label: 'Skin the ibex',
            run: () => {
              ibex.collected = true;
              ibex.deathTimer = 55;
              ibex.group.visible = false;
              return { msg: 'Skinned the ibex: +2 raw meat, +1 pelt', type: 'good', sfx: 'pickup', loot: { rawMeat: 2, pelt: 1 } };
            },
          });
        }
      }
      return out;
    },
    update(dt, player, elapsed) {
      for (const ibex of list) {
        if (!ibex.alive) {
          ibex.deathTimer -= dt;
          if (ibex.deathTimer <= 0) spawn(ibex);
          continue;
        }
        if (ibex.collected) continue;

        const px = ibex.group.position.x;
        const pz = ibex.group.position.z;
        const stealth = player.stance === 'lie' || player.stance === 'sit';
        const fleeDistance = stealth ? 9 : 22;
        const distP = Math.hypot(px - player.x, pz - player.z);
        const alerted = ibex.alertTimer > 0;
        if (alerted) ibex.alertTimer -= dt;
        const fleeing = alerted || distP < fleeDistance;
        const speed = fleeing ? 5.2 : stealth ? 0.6 : 1.1;

        let heading = ibex.heading;
        if (fleeing) {
          heading = Math.atan2(px - player.x, pz - player.z);
          heading += Math.sin(elapsed * 3 + ibex.seed) * 0.25;
        } else {
          heading += Math.sin(elapsed * 0.5 + ibex.seed) * 0.5 * dt;
        }

        const r = Math.hypot(px, pz);
        if (r < 52) {
          heading = angleLerp(heading, Math.atan2(px, pz), 0.6);
        } else if (r > 100) {
          heading = angleLerp(heading, Math.atan2(-px, -pz), 0.6);
        }

        ibex.heading = heading;
        const nx = px + Math.sin(heading) * speed * dt;
        const nz = pz + Math.cos(heading) * speed * dt;
        ibex.x = nx;
        ibex.z = nz;
        const y = world.terrainHeight(nx, nz);
        ibex.group.position.set(nx, y, nz);
        ibex.group.rotation.y = heading;
        ibex.group.rotation.z = 0;
      }
    },
  };
}

/* ================================================================== */
/* BIRDS                                                               */
/* ================================================================== */
function makeBird() {
  const g = new THREE.Group();
  const feather = new THREE.MeshStandardMaterial({ color: 0x4a4f5a, roughness: 1, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 5), feather);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const wingL = new THREE.Group();
  const wingR = new THREE.Group();
  const wingGeo = new THREE.BoxGeometry(0.62, 0.03, 0.24);
  const wl = new THREE.Mesh(wingGeo, feather);
  wl.position.x = -0.31;
  const wr = new THREE.Mesh(wingGeo, feather);
  wr.position.x = 0.31;
  wingL.add(wl);
  wingR.add(wr);
  wingL.position.z = 0.02;
  wingR.position.z = 0.02;
  g.add(wingL, wingR);
  g.userData.wings = [wingL, wingR];
  return g;
}

export function createBirds(scene, world, count = 7) {
  const list = [];

  function spawn(bird) {
    bird.cx = rand(-35, 55);
    bird.cz = rand(-45, 35);
    bird.radius = rand(14, 32);
    bird.height = rand(14, 24);
    bird.angle = rand(0, Math.PI * 2);
    bird.speed = rand(0.18, 0.4) * (Math.random() < 0.5 ? 1 : -1);
    bird.alive = true;
    bird.vy = 0;
    bird.group.visible = true;
    bird.group.rotation.set(0, 0, 0);
  }

  for (let i = 0; i < count; i++) {
    const group = makeBird();
    const bird = { group, alive: true, vy: 0, deadTimer: 0 };
    spawn(bird);
    scene.add(group);
    list.push(bird);
  }

  return {
    applyModel(model) {
      for (const entity of list) {
        entity.group.children.forEach((c) => (c.visible = false));
        const clone = model.clone(true);
        clone.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        entity.group.add(clone);
      }
    },
    list,
    hitSegment(a, b) {
      for (const bird of list) {
        if (!bird.alive) continue;
        const center = bird.group.position;
        if (segmentDistanceSq(center, a, b) < HIT_RADIUS_BIRD * HIT_RADIUS_BIRD) return bird;
      }
      return null;
    },
    alert(point, seconds = 4, radius = 50) {
      for (const bird of list) {
        if (!bird.alive) continue;
        if (Math.hypot(bird.group.position.x - point.x, bird.group.position.z - point.z) < radius) {
          bird.alertTimer = seconds;
        }
      }
    },
    kill(bird) {
      bird.alive = false;
      bird.vy = 0;
      bird.deadTimer = 9;
    },
    update(dt, elapsed) {
      for (const bird of list) {
        if (!bird.alive) {
          bird.vy -= 18 * dt;
          bird.group.position.y += bird.vy * dt;
          bird.group.rotation.z += dt * 7;
          bird.group.rotation.x += dt * 3;
          bird.deadTimer -= dt;
          if (bird.deadTimer <= 0) spawn(bird);
          continue;
        }
        if (bird.alertTimer > 0) bird.alertTimer -= dt;
        bird.angle += bird.speed * (bird.alertTimer > 0 ? 2.4 : 1) * dt;
        const x = bird.cx + Math.cos(bird.angle) * bird.radius;
        const z = bird.cz + Math.sin(bird.angle) * bird.radius;
        const y = world.terrainHeight(x, z) + bird.height + Math.sin(elapsed * 1.2 + bird.radius) * 0.7;
        bird.group.position.set(x, y, z);
        bird.group.rotation.y = -bird.angle + (bird.speed > 0 ? Math.PI : 0);
        const flap = Math.sin(elapsed * 9 + bird.radius) * 0.75;
        bird.group.userData.wings[0].rotation.z = flap;
        bird.group.userData.wings[1].rotation.z = -flap;
      }
    },
  };
}

/* ================================================================== */
/* SHEEP                                                               */
/* ================================================================== */
function makeSheep() {
  const g = new THREE.Group();
  const wool = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b3630, roughness: 0.9 });
  const cast = (m) => { m.castShadow = true; return m; };

  const body = cast(new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), wool));
  body.scale.set(1.05, 0.85, 0.85);
  body.position.y = 0.78;
  g.add(body);

  const head = cast(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.36), dark));
  head.position.set(0, 0.86, 0.58);
  g.add(head);

  for (const sx of [-1, 1]) {
    const ear = cast(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.1), dark));
    ear.position.set(sx * 0.19, 0.94, 0.56);
    ear.rotation.z = sx * 0.4;
    g.add(ear);
  }

  for (const [sx, sz] of [[-0.3, 0.25], [0.3, 0.25], [-0.3, -0.25], [0.3, -0.25]]) {
    const leg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 6), dark));
    leg.position.set(sx, 0.25, sz);
    g.add(leg);
  }

  return g;
}

export function createFlock(scene, world, pen) {
  const list = [];
  let followTimer = 0;

  for (let i = 0; i < 5; i++) {
    const group = makeSheep();
    const a = rand(0, Math.PI * 2);
    const rad = rand(1.5, pen.r - 2);
    const sheep = {
      group,
      x: pen.x + Math.cos(a) * rad,
      z: pen.z + Math.sin(a) * rad,
      heading: rand(0, Math.PI * 2),
      cooldown: 0,
      mode: 'pen',
      seed: rand(0, 10),
    };
    group.position.set(sheep.x, world.terrainHeight(sheep.x, sheep.z), sheep.z);
    scene.add(group);
    list.push(sheep);
  }

  return {
    applyModel(model) {
      for (const entity of list) {
        entity.group.children.forEach((c) => (c.visible = false));
        const clone = model.clone(true);
        clone.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        entity.group.add(clone);
      }
    },
    list,
    call() {
      followTimer = 30;
      for (const s of list) s.mode = 'follow';
    },
    interactables(pos) {
      const out = [];
      for (const s of list) {
        const d = Math.hypot(pos.x - s.x, pos.z - s.z);
        if (d < 3.1) {
          out.push({
            distance: d,
            label: s.cooldown > 0 ? `Sheep — wool regrows in ${Math.ceil(s.cooldown)}s` : 'Shear the sheep',
            run: () => {
              if (s.cooldown > 0) return { msg: 'This sheep needs time to regrow its wool.', type: 'warn' };
              s.cooldown = 70;
              s.group.scale.set(0.92, 0.92, 0.92);
              return { msg: 'Sheared a sheep: +2 wool', type: 'good', sfx: 'shear', loot: { wool: 2 } };
            },
          });
        }
      }
      return out;
    },
    update(dt, player, elapsed) {
      if (followTimer > 0) {
        followTimer -= dt;
        if (followTimer <= 0) {
          for (const s of list) s.mode = 'pen';
        }
      }

      for (const s of list) {
        s.cooldown = Math.max(0, s.cooldown - dt);
        if (s.cooldown === 0 && s.group.scale.x !== 1) s.group.scale.set(1, 1, 1);

        let tx, tz, speed;
        if (s.mode === 'follow') {
          tx = player.x - 2.6;
          tz = player.z - 2.6;
          speed = 2.6;
        } else {
          const a = elapsed * 0.25 + s.seed * 2.1;
          tx = pen.x + Math.cos(a) * (pen.r - 3.5);
          tz = pen.z + Math.sin(a * 1.3) * (pen.r - 3.5);
          speed = 1.1;
        }

        const dx = tx - s.x;
        const dz = tz - s.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.6) {
          const heading = Math.atan2(dx, dz);
          s.heading = angleLerp(s.heading, heading, Math.min(1, dt * 4));
          const step = Math.min(speed * dt, dist);
          s.x += Math.sin(s.heading) * step;
          s.z += Math.cos(s.heading) * step;
        }
        const y = world.terrainHeight(s.x, s.z);
        s.group.position.set(s.x, y, s.z);
        s.group.rotation.y = s.heading;
        s.group.position.y += Math.sin(elapsed * 6 + s.seed) * 0.01;
      }
    },
  };
}
