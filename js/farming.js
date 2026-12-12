import * as THREE from 'three';
import { rand } from './util.js';

const GROW_TIME = 42;

export function createFarm(scene, world) {
  const plots = [];
  const cols = 4;
  const rows = 2;
  const baseX = 21;
  const baseZ = 0;
  const gapX = 4.0;
  const gapZ = 6.0;

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 1 });
  const borderMat = new THREE.MeshStandardMaterial({ color: 0x6d5a45, roughness: 1 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf3f8fe, roughness: 0.9 });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = baseX + (c - (cols - 1) / 2) * gapX;
      const z = baseZ + (r - (rows - 1) / 2) * gapZ;
      const y = world.terrainHeight(x, z);

      const group = new THREE.Group();
      group.position.set(x, y, z);

      const soil = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.26, 2.7), soilMat);
      soil.position.y = 0.13;
      soil.receiveShadow = true;
      group.add(soil);

      for (const [bx, bz, bw, bd] of [[0, -1.45, 3.5, 0.22], [0, 1.45, 3.5, 0.22], [-1.75, 0, 0.22, 2.7], [1.75, 0, 0.22, 2.7]]) {
        const border = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.14, bd), borderMat);
        border.position.set(bx, 0.2, bz);
        group.add(border);
      }

      const stemMat = new THREE.MeshStandardMaterial({ color: 0x7aa344, roughness: 1 });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xd8b64a, roughness: 0.9 });
      const crop = new THREE.Group();
      crop.position.y = 0.26;

      const stalks = [];
      for (let i = 0; i < 9; i++) {
        const sx = rand(-1.25, 1.25);
        const sz = rand(-0.95, 0.95);
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.045, 1, 5), stemMat);
        stalk.position.set(sx, 0.5, sz);
        stalk.castShadow = true;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 5), headMat);
        head.position.set(sx, 1.02, sz);
        crop.add(stalk, head);
        stalks.push({ stalk, head });
      }
      crop.visible = false;
      group.add(crop);

      const snowCover = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 3.0), snowMat);
      snowCover.position.y = 0.31;
      snowCover.visible = false;
      snowCover.receiveShadow = true;
      group.add(snowCover);

      scene.add(group);

      plots.push({
        x, z, group, crop, stalks, snowCover,
        stemMat, headMat,
        state: 'empty', // empty | growing | ready
        timer: 0,
        setGrowth(p) {
          const s = 0.18 + p * 0.82;
          crop.scale.set(1 + p * 0.15, s, 1 + p * 0.15);
        },
      });
    }
  }

  function refreshPlot(plot, season) {
    plot.crop.visible = plot.state !== 'empty';
    plot.snowCover.visible = season === 'winter';
    if (plot.state === 'empty') {
      plot.setGrowth(0);
      plot.stemMat.color.set(0x7aa344);
      plot.headMat.color.set(0xd8b64a);
    } else if (plot.state === 'growing') {
      const p = Math.min(1, plot.timer / GROW_TIME);
      plot.setGrowth(p);
      plot.stemMat.color.set(0x7aa344).lerp(new THREE.Color(0xa8b94c), p * 0.6);
      plot.headMat.color.set(0xd8b64a);
    } else {
      plot.setGrowth(1);
      plot.stemMat.color.set(0xb99a3e);
      plot.headMat.color.set(0xf0cf63);
    }
  }

  return {
    plots,
    update(dt, season) {
      for (const plot of plots) {
        plot.snowCover.visible = season === 'winter';
        if (plot.state === 'growing' && season === 'summer') {
          plot.timer += dt;
          if (plot.timer >= GROW_TIME) {
            plot.state = 'ready';
            plot.timer = GROW_TIME;
          }
          refreshPlot(plot, season);
        }
      }
    },
    interactables(pos, season, inv) {
      const out = [];
      for (const plot of plots) {
        const d = Math.hypot(pos.x - plot.x, pos.z - plot.z);
        if (d > 3.2) continue;

        let label;
        if (plot.state === 'ready') label = 'Harvest wheat';
        else if (plot.state === 'growing') {
          const pct = Math.floor(Math.min(1, plot.timer / GROW_TIME) * 100);
          label = `Wheat growing — ${pct}%`;
        } else if (season === 'winter') label = 'Fields are frozen (switch to summer with T)';
        else if (inv.seeds > 0) label = 'Plant wheat (1 seed)';
        else label = 'No seeds left — harvest or trade';

        out.push({
          distance: d,
          label,
          run: () => {
            if (plot.state === 'ready') {
              plot.state = 'empty';
              plot.timer = 0;
              refreshPlot(plot, season);
              return { msg: 'Harvested wheat: +3 grain, +1 seed', type: 'good', sfx: 'harvest', harvested: true, loot: { grain: 3, seeds: 1 } };
            }
            if (plot.state === 'growing') {
              return { msg: 'The wheat is still growing.', type: 'warn' };
            }
            if (season === 'winter') {
              return { msg: 'The soil is frozen. Switch to summer (T) to farm.', type: 'warn' };
            }
            if (inv.seeds <= 0) {
              return { msg: 'You have no seeds. Harvest wheat to get more.', type: 'warn' };
            }
            inv.seeds -= 1;
            plot.state = 'growing';
            plot.timer = 0;
            refreshPlot(plot, season);
            return { msg: 'Planted wheat. It will ripen in about 40 seconds.', type: 'good', sfx: 'plant', planted: true };
          },
        });
      }
      return out;
    },
    serialize() {
      return plots.map((p) => ({ state: p.state, timer: Math.round(p.timer) }));
    },
    restore(data) {
      if (!Array.isArray(data)) return;
      data.forEach((d, i) => {
        const plot = plots[i];
        if (!plot || !d) return;
        plot.state = ['empty', 'growing', 'ready'].includes(d.state) ? d.state : 'empty';
        plot.timer = Number(d.timer) || 0;
        refreshPlot(plot, world.season);
      });
    },
    refreshAll(season) {
      plots.forEach((p) => refreshPlot(p, season));
    },
  };
}
