import * as THREE from 'three';

export function createPlayer(scene) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x3e4a35, roughness: 0.9 });
  const coatDark = new THREE.MeshStandardMaterial({ color: 0x556044, roughness: 0.95 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x565b40, roughness: 1 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2e241b, roughness: 1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe7b489, roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x4b5a3b, roughness: 0.9 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x2b3029, roughness: 0.9 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x56583b, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.9 });

  const cast = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // torso
  const torso = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.52, 5, 10), coatMat));
  torso.position.y = 1.29;
  body.add(torso);

  const belt = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.12, 10), bootMat));
  belt.position.y = 1.06;
  body.add(belt);

  // legs
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [grp, sx] of [[legL, -0.17], [legR, 0.17]]) {
    grp.position.set(sx, 0.86, 0);
    const leg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.78, 7), pantsMat));
    leg.position.y = -0.39;
    grp.add(leg);
    const boot = cast(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.36), bootMat));
    boot.position.set(0, -0.8, 0.06);
    grp.add(boot);
    body.add(grp);
  }

  // arms
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [grp, sx] of [[armL, -0.4], [armR, 0.4]]) {
    grp.position.set(sx, 1.6, 0);
    const arm = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.6, 7), coatDark));
    arm.position.y = -0.3;
    grp.add(arm);
    const mitt = cast(new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), bootMat));
    mitt.position.y = -0.63;
    grp.add(mitt);
    body.add(grp);
  }

  // head
  const head = cast(new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 12), skinMat));
  head.position.y = 1.92;
  body.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), skinMat);
  nose.position.set(0, 1.9, 0.22);
  body.add(nose);

  for (const ex of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), new THREE.MeshBasicMaterial({ color: 0x1a1410 }));
    eye.position.set(ex, 1.96, 0.198);
    body.add(eye);
  }

  // beanie
  const beanie = cast(new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hatMat));
  beanie.position.y = 2.02;
  beanie.scale.y = 1.15;
  body.add(beanie);
  const brim = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 12), hatMat));
  brim.position.y = 1.99;
  body.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 1 }));
  pom.position.y = 2.22;
  body.add(pom);

  // face mask + vest front panel
  const mask = cast(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.05), scarfMat));
  mask.position.set(0, 1.82, 0.21);
  body.add(mask);
  const vestFront = cast(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.06), coatDark));
  vestFront.position.set(0, 1.28, 0.32);
  body.add(vestFront);
  const helmetBrim = cast(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: 0x35422c, roughness: 0.9 })));
  helmetBrim.position.set(0, 1.97, 0.2);
  body.add(helmetBrim);

  // backpack
  const pack = cast(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), packMat));
  pack.position.set(0, 1.35, -0.32);
  body.add(pack);
  const roll = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x8c6b47, roughness: 1 })));
  roll.position.set(0, 1.64, -0.33);
  roll.rotation.z = Math.PI / 2;
  body.add(roll);

  // bow (curved tube) in left hand, bulging forward +Z
  const bowGroup = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.52, 0.02),
    new THREE.Vector3(0, 0, 0.3),
    new THREE.Vector3(0, 0.52, 0.02),
  ]);
  const bow = cast(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.024, 5, false), woodMat));
  bowGroup.add(bow);
  const stringGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -0.52, 0.02),
    new THREE.Vector3(0, 0, 0.02),
    new THREE.Vector3(0, 0.52, 0.02),
  ]);
  const string = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xe8e0d0 }));
  bowGroup.add(string);
  bowGroup.position.set(0.46, 1.24, 0.3);
  body.add(bowGroup);

  // quiver
  const quiver = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.55, 7), packMat));
  quiver.position.set(-0.32, 1.36, -0.26);
  quiver.rotation.z = 0.34;
  body.add(quiver);

  // soft contact shadow so the character is grounded even in flat light
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, opacity: 0.75 })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.02;
  root.add(contact);

  root.scale.setScalar(0.95);
  scene.add(root);

  let phase = 0;
  let aimT = 0;
  let stance = "stand";
  let rig = {};

  return {
    group: root,
    body,
    bow,
    setStance(value) { stance = value; },
    get stance() { return stance; },
    applyModel(model, rotationY = 0) {
      body.children.forEach((c) => (c.visible = false));
      const clone = model;
      clone.rotation.y = rotationY;
      clone.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      rig = {};
      for (const name of [
        'Spine', 'Head', 'UpperArmL', 'ForearmL', 'HandL',
        'UpperArmR', 'ForearmR', 'HandR', 'ThighL', 'ShinL', 'FootL',
        'ThighR', 'ShinR', 'FootR',
      ]) {
        const bone = clone.getObjectByName(name);
        if (bone) rig[name] = bone;
      }
      body.add(clone);
    },
    animate(dt, moving, running = false, aiming = false) {
      const canMove = stance === "stand" || stance === "lie";
      const speedFactor = running ? 1.7 : 1;
      if (moving && canMove) phase += dt * 9.5 * (stance === "lie" ? 0.35 : speedFactor);

      const swing = moving && canMove ? Math.sin(phase) * (running ? 0.85 : 0.6) : 0;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.75;
      armR.rotation.x = swing * 0.75;

      // idle breathing
      const breathe = Math.sin(performance.now() * 0.0016) * 0.012;

      // Rigged body parts: animate each pivot independently when available.
      const swingPart = (name, value) => { if (rig[name]) rig[name].rotation.x = value; };
      if (rig.UpperArmL) {
        const armSwing = swing * 0.9;
        swingPart("UpperArmL", armSwing);
        swingPart("UpperArmR", -armSwing);
        swingPart("ForearmL", Math.max(0, armSwing) * 0.35);
        swingPart("ForearmR", Math.max(0, -armSwing) * 0.35);
        swingPart("HandL", Math.sin(phase * 0.5) * 0.08);
        swingPart("HandR", -Math.sin(phase * 0.5) * 0.08);
        swingPart("ThighL", -swing);
        swingPart("ThighR", swing);
        swingPart("ShinL", Math.max(0, swing) * 0.45);
        swingPart("ShinR", Math.max(0, -swing) * 0.45);
        swingPart("FootL", -Math.max(0, swing) * 0.18);
        swingPart("FootR", -Math.max(0, -swing) * 0.18);
        if (aiming) {
          swingPart("UpperArmR", -1.15);
          swingPart("ForearmR", -0.45);
          swingPart("UpperArmL", -0.85);
          swingPart("ForearmL", -0.25);
        }
      }

      if (stance === "sit") {
        body.position.set(0, -0.42 + breathe * 0.2, 0);
        body.rotation.set(-0.12, 0, 0);
      } else if (stance === "lie") {
        body.position.set(0, 0.16, 0.32);
        body.rotation.set(-Math.PI / 2 + 0.04, 0, 0);
      } else {
        body.position.set(0, moving ? Math.abs(Math.sin(phase)) * 0.055 : breathe, 0);
        body.rotation.set(0, 0, moving ? Math.sin(phase) * 0.025 : 0);
      }

      // draw the bow forward while aiming
      aimT += ((aiming ? 1 : 0) - aimT) * Math.min(1, dt * 10);
      bowGroup.rotation.x = -0.35 * (1 - aimT) + 0.05 * aimT;
      bowGroup.position.z = 0.3 + aimT * 0.12;
      bowGroup.position.x = 0.46 - aimT * 0.16;
      bowGroup.position.y = 1.24 + aimT * 0.06;
    },
  };
}
