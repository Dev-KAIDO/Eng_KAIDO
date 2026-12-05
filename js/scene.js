import * as THREE from 'three';
import { Kit, canvasTex, lathe, place, rng } from './kit.js';

function createBlueprintFloorTexture() {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    // Subtle square architectural grid
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.08)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let i = 0; i <= w; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }

    // Concentric calibrated gold/blue telemetry rings
    const rings = [120, 210, 310, 410];
    rings.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 1 ? 'rgba(234, 179, 8, 0.28)' : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = idx === 1 ? 2 : 1.2;
      ctx.stroke();
    });

    // Crosshairs
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cx - 450, cy); ctx.lineTo(cx + 450, cy);
    ctx.moveTo(cx, cy - 450); ctx.lineTo(cx, cy + 450);
    ctx.stroke();

    // Radial vignette fade to #09090b
    const grad = ctx.createRadialGradient(cx, cy, 160, cx, cy, 510);
    grad.addColorStop(0, 'rgba(9, 9, 11, 0)');
    grad.addColorStop(1, 'rgba(9, 9, 11, 1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

function createDialTexture() {
  return canvasTex(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#111217';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 215, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r0 = i % 6 === 0 ? 184 : 198;
      const r1 = 212;
      ctx.strokeStyle = i % 6 === 0 ? '#fde047' : 'rgba(161, 161, 170, 0.45)';
      ctx.lineWidth = i % 6 === 0 ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  });
}

function connectPoints(p0, p1, radius, material) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function buildEngineeringScene() {
  const root = new THREE.Group();

  // Floor calibration disc + shadow catcher
  const floorTex = createBlueprintFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 72),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  root.add(floor);

  const shadowFloor = new THREE.Mesh(
    new THREE.CircleGeometry(6, 48),
    new THREE.ShadowMaterial({ opacity: 0.42 })
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = 0.004;
  shadowFloor.receiveShadow = true;
  root.add(shadowFloor);

  // Assembly root for Exploder & Xray
  const assembly = new THREE.Group();
  root.add(assembly);

  // ── LAYER 0: Architecture Base (BUILD) ──────────────────────────
  const baseGroup = new THREE.Group();
  baseGroup.name = 'base';
  baseGroup.userData = { id: 'base', stage: 0, explode: [0, -0.35, 0] };

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#14161f',
    metalness: 0.65,
    roughness: 0.34,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    metalness: 0.9,
    roughness: 0.22,
    emissive: '#3a2800',
    emissiveIntensity: 0.25,
  });
  const emeraldAccentMat = new THREE.MeshStandardMaterial({
    color: '#10b981',
    metalness: 0.35,
    roughness: 0.25,
    emissive: '#10b981',
    emissiveIntensity: 0.85,
  });

  const plinthGeo = lathe([
    [0.001, 0.0],
    [1.48, 0.0],
    [1.48, 0.09],
    [1.34, 0.16],
    [1.34, 0.26],
    [1.18, 0.34],
    [1.18, 0.40],
    [0.001, 0.40],
  ], 48);
  const plinth = new THREE.Mesh(plinthGeo, obsidianMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  baseGroup.add(plinth);

  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.12, 0.02, 48),
    new THREE.MeshStandardMaterial({ map: createDialTexture(), roughness: 0.4, metalness: 0.45 })
  );
  dial.position.y = 0.41;
  dial.receiveShadow = true;
  baseGroup.add(dial);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.028, 16, 64), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.34;
  baseGroup.add(collar);

  const baseKit = new Kit()
    .def('pillar', new THREE.BoxGeometry(0.11, 0.34, 0.11), obsidianMat)
    .def('cap', new THREE.BoxGeometry(0.13, 0.04, 0.13), emeraldAccentMat, { cast: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = Math.cos(a) * 0.92;
    const pz = Math.sin(a) * 0.92;
    baseKit.add('pillar', place(px, 0.56, pz, a));
    baseKit.add('cap', place(px, 0.74, pz, a));
  }
  baseKit.build(baseGroup);
  assembly.add(baseGroup);

  // ── LAYER 1: DAG Graph Core (REASON) ────────────────────────────
  const coreGroup = new THREE.Group();
  coreGroup.name = 'core';
  coreGroup.userData = { id: 'core', stage: 1, explode: [0, 0.35, 0] };

  const critNodeMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.55,
    roughness: 0.18,
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
  });
  const slackNodeMat = new THREE.MeshStandardMaterial({
    color: '#60a5fa',
    metalness: 0.55,
    roughness: 0.22,
    emissive: '#2563eb',
    emissiveIntensity: 0.65,
  });
  const critEdgeMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    metalness: 0.4,
    roughness: 0.2,
    emissive: '#eab308',
    emissiveIntensity: 0.95,
  });
  const slackEdgeMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.65,
    roughness: 0.32,
    emissive: '#1e3a8a',
    emissiveIntensity: 0.35,
  });

  // 3D DAG Nodes in local core space (y = 1.05..1.85)
  const nodes = [
    { pos: new THREE.Vector3(-0.68, 1.32, 0.18), crit: true },  // 0: Start
    { pos: new THREE.Vector3(-0.20, 1.66, -0.18), crit: true }, // 1: Critical mid 1
    { pos: new THREE.Vector3(-0.18, 1.06, 0.34), crit: false }, // 2: Slack lower
    { pos: new THREE.Vector3(0.28, 1.56, 0.12), crit: true },   // 3: Critical mid 2
    { pos: new THREE.Vector3(0.18, 1.12, -0.34), crit: false }, // 4: Slack back
    { pos: new THREE.Vector3(0.72, 1.38, -0.05), crit: true },  // 5: Finish
  ];

  const nodeGeo = new THREE.SphereGeometry(0.115, 24, 18);
  nodes.forEach((n) => {
    const m = new THREE.Mesh(nodeGeo, n.crit ? critNodeMat : slackNodeMat);
    m.position.copy(n.pos);
    m.castShadow = true;
    coreGroup.add(m);
  });

  const edges = [
    [0, 1, true],
    [1, 3, true],
    [3, 5, true],
    [0, 2, false],
    [2, 5, false],
    [0, 4, false],
    [4, 5, false],
    [1, 4, false],
  ];
  edges.forEach(([a, b, crit]) => {
    const edgeMesh = connectPoints(nodes[a].pos, nodes[b].pos, crit ? 0.022 : 0.013, crit ? critEdgeMat : slackEdgeMat);
    coreGroup.add(edgeMesh);
  });

  // Traveling critical-path telemetry pulse bead
  const pulseBead = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#fffbeb' })
  );
  coreGroup.add(pulseBead);

  // Subtle internal warm core point light
  const coreLight = new THREE.PointLight('#fbbf24', 1.4, 4.5, 2);
  coreLight.position.set(0, 1.4, 0);
  coreGroup.add(coreLight);

  assembly.add(coreGroup);

  // ── LAYER 2: Vision & OCR Optical Assembly (SEE) ────────────────
  const opticsGroup = new THREE.Group();
  opticsGroup.name = 'optics';
  opticsGroup.position.set(-0.92, 1.54, 0.86);
  opticsGroup.lookAt(new THREE.Vector3(0, 1.38, 0));
  opticsGroup.userData = { id: 'optics', stage: 2, explode: [-0.85, 0.35, 0.72] };

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#1e2433',
    metalness: 0.85,
    roughness: 0.26,
  });
  const sapphireRingMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    metalness: 0.4,
    roughness: 0.18,
    emissive: '#0284c7',
    emissiveIntensity: 0.9,
  });
  const glassLensMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.05,
    roughness: 0.06,
    transmission: 0.75,
    ior: 1.5,
    thickness: 0.25,
    transparent: true,
    opacity: 0.88,
    clearcoat: 1.0,
  });

  // Lens housing barrel oriented along local +Z
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.38, 0.34, 32, 1, true),
    titaniumMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.castShadow = true;
  opticsGroup.add(barrel);

  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.022, 16, 48), sapphireRingMat);
  lensRing.position.z = 0.17;
  opticsGroup.add(lensRing);

  const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.30, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), glassLensMat);
  lensGlass.rotation.x = Math.PI / 2;
  lensGlass.position.z = 0.04;
  opticsGroup.add(lensGlass);

  // 8 Iris Aperture Blades (instanced)
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.28 });
  const bladeKit = new Kit().def('blade', new THREE.BoxGeometry(0.18, 0.08, 0.014), bladeMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Matrix4()
      .makeTranslation(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.08)
      .multiply(new THREE.Matrix4().makeRotationZ(a + 0.45));
    bladeKit.add('blade', m);
  }
  bladeKit.build(opticsGroup);

  // Optical bounding scan cone lines
  const coneGeo = new THREE.ConeGeometry(0.46, 0.9, 4, 1, true);
  const coneEdges = new THREE.EdgesGeometry(coneGeo);
  const scanFrame = new THREE.LineSegments(
    coneEdges,
    new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 })
  );
  scanFrame.rotation.x = -Math.PI / 2;
  scanFrame.rotation.y = Math.PI / 4;
  scanFrame.position.z = 0.62;
  opticsGroup.add(scanFrame);

  assembly.add(opticsGroup);

  // ── LAYER 3: Bilingual Clarity Shell & Gyroscope (EXPLAIN) ──────
  const shellGroup = new THREE.Group();
  shellGroup.name = 'shell';
  shellGroup.userData = { id: 'shell', stage: 3, shell: true, explode: [0, 1.15, 0] };

  const glassPrismMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.1,
    roughness: 0.12,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const prismGeo = new THREE.OctahedronGeometry(1.18, 0);
  const prismMesh = new THREE.Mesh(prismGeo, glassPrismMat);
  prismMesh.position.y = 1.42;
  shellGroup.add(prismMesh);

  const prismWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(prismGeo),
    new THREE.LineBasicMaterial({ color: '#eab308', transparent: true, opacity: 0.52 })
  );
  prismWire.position.y = 1.42;
  shellGroup.add(prismWire);

  const gimbalGoldMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    metalness: 0.92,
    roughness: 0.2,
  });
  const gimbalVioletMat = new THREE.MeshStandardMaterial({
    color: '#a855f7',
    metalness: 0.6,
    roughness: 0.25,
    emissive: '#6b21a8',
    emissiveIntensity: 0.6,
  });

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.018, 14, 96), gimbalGoldMat);
  ringOuter.position.y = 1.42;
  ringOuter.rotation.set(0.55, 0.2, 0.25);
  shellGroup.add(ringOuter);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.014, 12, 84), gimbalVioletMat);
  ringInner.position.y = 1.42;
  ringInner.rotation.set(-0.62, 0.4, -0.35);
  shellGroup.add(ringInner);

  assembly.add(shellGroup);

  // Ambient subtle star dust (instanced, non-intrusive)
  const rand = rng(99);
  const dustMat = new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.45 });
  const dustKit = new Kit().def('dust', new THREE.OctahedronGeometry(0.018, 0), dustMat, { cast: false, receive: false });
  for (let i = 0; i < 42; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 2.1 + rand() * 2.8;
    const y = 0.4 + rand() * 2.8;
    dustKit.add('dust', place(Math.cos(a) * rad, y, Math.sin(a) * rad, rand() * 3));
  }
  dustKit.build(root);

  const critPath = [nodes[0].pos, nodes[1].pos, nodes[3].pos, nodes[5].pos];

  return {
    root,
    assembly,
    parts: { base: baseGroup, core: coreGroup, optics: opticsGroup, shell: shellGroup },
    anchors: {
      base: [1.15, 0.35, -0.75],
      core: [0.68, 1.52, -0.15],
      optics: [-0.1, 0.32, 0.1],
      shell: [0.95, 2.25, 0.45],
    },
    update(now, reducedMotion) {
      // Animate critical path pulse bead along 3 segments
      const speed = reducedMotion ? 0 : 0.45;
      const t = (now * speed) % 3;
      const seg = Math.floor(t);
      const frac = t - seg;
      pulseBead.position.lerpVectors(critPath[seg], critPath[seg + 1], frac);

      if (!reducedMotion) {
        ringOuter.rotation.z = now * 0.18;
        ringInner.rotation.y = -now * 0.24;
        prismWire.rotation.y = now * 0.08;
        prismMesh.rotation.y = now * 0.08;
        lensRing.rotation.z = now * 0.35;
      }
    },
  };
}
