import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PORTFOLIO_DATA } from './data.js';
import { Exploder, Labels, Picker, Xray } from './explode.js';
import { buildEngineeringScene } from './scene.js';

const params = new URLSearchParams(location.search);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEMO = params.has('demo');

const VANTAGE = {
  hero: { pos: [3.25, 2.35, 4.15], tgt: [0, 1.32, 0] },
  optics: { pos: [-2.45, 2.02, 2.45], tgt: [-0.35, 1.48, 0.35] },
  core: { pos: [1.95, 1.72, 2.15], tgt: [0, 1.42, 0] },
  top: { pos: [0.02, 5.1, 1.45], tgt: [0, 1.32, 0] },
};

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: DEMO,
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

let pixelRatio = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#09090b');
scene.fog = new THREE.FogExp2('#09090b', 0.045);

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
function fitFov(aspect, base = 40, baseAspect = 16 / 9) {
  if (aspect >= baseAspect) return base;
  const h = Math.tan(THREE.MathUtils.degToRad(base) / 2) * baseAspect;
  return Math.min(THREE.MathUtils.radToDeg(2 * Math.atan(h / aspect)), 74);
}
camera.fov = fitFov(camera.aspect);
camera.updateProjectionMatrix();

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 1.9;
controls.maxDistance = 10.5;
controls.maxPolarAngle = 1.52;
controls.autoRotate = !REDUCED && !DEMO;
controls.autoRotateSpeed = 0.55;

const startVantage = VANTAGE[params.get('view')] || VANTAGE.hero;
camera.position.set(...startVantage.pos);
controls.target.set(...startVantage.tgt);
controls.update();

// Studio lighting + RoomEnvironment PMREM
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

const keyLight = new THREE.DirectionalLight('#fff5db', 2.4);
keyLight.position.set(4.5, 6.8, 4.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 18;
keyLight.shadow.camera.left = -3.2;
keyLight.shadow.camera.right = 3.2;
keyLight.shadow.camera.top = 3.2;
keyLight.shadow.camera.bottom = -3.2;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight('#38bdf8', 1.35);
rimLight.position.set(-4.5, 3.2, -3.5);
scene.add(rimLight);

const hemiLight = new THREE.HemisphereLight('#93c5fd', '#18181b', 0.45);
scene.add(hemiLight);

// Build 3D Sculpture
const built = buildEngineeringScene();
scene.add(built.root);

// Post-processing stack (falls back cleanly if MSAA render target isn't supported)
let composer = null;
let bloom = null;
try {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.24, 0.55, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
} catch {
  composer = null;
}

// Explode, X-Ray, Labels, Picker
const exploder = new Exploder(built.assembly, { center: [0, 1.35, 0] });
const xray = new Xray(built.assembly);
const labels = new Labels(document.querySelector('.labels'), camera, canvas);

for (const id of ['optics', 'core', 'base', 'shell']) {
  const partData = PORTFOLIO_DATA.en.parts[id];
  labels.add(built.parts[id], id, partData.label, {
    anchor: built.anchors[id],
    note: partData.note,
  });
}

// State
let currentLang = params.get('lang') === 'ar' ? 'ar' : 'en';
let explodeTarget = Number.parseFloat(params.get('explode') ?? '0') || 0;
let explodeCurrent = explodeTarget;
let selectedPartId = null;

exploder.set(explodeCurrent);
if (params.get('xray') === '1') xray.set(true);

// Camera Flights
let flight = null;
function flyTo(name, secs = 1.6) {
  const v = VANTAGE[name];
  if (!v) return;
  const p0 = camera.position.clone();
  const t0 = controls.target.clone();
  const p1 = new THREE.Vector3(...v.pos);
  const t1 = new THREE.Vector3(...v.tgt);
  const mid = p0.clone().lerp(p1, 0.5);
  mid.y = Math.max(mid.y, Math.max(p0.y, p1.y) + 0.55);
  flight = { p0, t0, p1, t1, mid, start: performance.now() / 1000, secs: REDUCED ? 0.001 : secs };
  controls.enabled = false;
  document.querySelectorAll('[data-view]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.view === name));
  });
}

function stepFlight(now) {
  if (!flight) return;
  const k = Math.min((now - flight.start) / flight.secs, 1);
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const a = flight.p0.clone().lerp(flight.mid, e);
  const b = flight.mid.clone().lerp(flight.p1, e);
  camera.position.copy(a.lerp(b, e));
  controls.target.copy(flight.t0).lerp(flight.t1, e);
  camera.lookAt(controls.target);
  if (k >= 1) {
    flight = null;
    controls.enabled = true;
    controls.update();
  }
}

// UI Binding & Bilingual Rendering
const explodeSlider = document.getElementById('explode');
const xrayBtn = document.getElementById('xray');
const langBtn = document.getElementById('langBtn');
const dossierEl = document.getElementById('dossier');
const backdropEl = document.getElementById('dossierBackdrop');
const openDossierBtn = document.getElementById('openDossier');
const closeDossierBtn = document.getElementById('closeDossier');
const partCard = document.getElementById('partCard');
const partClose = document.getElementById('partClose');

explodeSlider.value = String(explodeTarget);
xrayBtn.setAttribute('aria-pressed', String(xray.on));

function showPartInspector(partId) {
  selectedPartId = partId;
  labels.setFocus(partId);
  if (!partId) {
    partCard.classList.add('hidden');
    return;
  }
  const info = PORTFOLIO_DATA[currentLang].parts[partId];
  if (!info) return;
  document.getElementById('partBadge').textContent = info.badge;
  document.getElementById('partTitle').textContent = info.label;
  document.getElementById('partDesc').textContent = info.desc;
  const link = document.getElementById('partLink');
  link.textContent = info.linkLabel;
  link.href = info.linkUrl;
  partCard.classList.remove('hidden');
}

function applyLanguage(lang) {
  currentLang = lang === 'ar' ? 'ar' : 'en';
  const d = PORTFOLIO_DATA[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.title = d.pageTitle;

  document.getElementById('brandSub').textContent = d.brandSub;
  document.getElementById('heroKicker').textContent = d.kicker;
  document.getElementById('heroTitle').textContent = d.heroTitle;
  document.getElementById('heroDesc').textContent = d.heroDesc;
  openDossierBtn.textContent = d.openDossier;
  closeDossierBtn.textContent = d.closeDossier;
  langBtn.textContent = d.langToggle;
  document.getElementById('explodeLabel').textContent = d.explodeLabel;
  xrayBtn.textContent = d.xrayLabel;

  for (const key of ['hero', 'optics', 'core', 'top']) {
    const btn = document.querySelector(`[data-view="${key}"]`);
    if (btn) btn.textContent = d.vantages[key];
  }

  for (const id of ['base', 'core', 'optics', 'shell']) {
    const p = d.parts[id];
    labels.setText(id, p.label, p.note);
  }
  if (selectedPartId) showPartInspector(selectedPartId);

  // Dossier content
  document.getElementById('dossierTitle').textContent = d.dossierTitle;
  document.getElementById('credoBox').textContent = d.credo;
  document.getElementById('sectionProjects').textContent = d.sectionProjects;
  document.getElementById('sectionTech').textContent = d.sectionTech;
  document.getElementById('ghProfileBtn').textContent = d.githubProfileBtn;
  document.getElementById('ghReposBtn').textContent = d.reposBtn;

  const kpiGrid = document.getElementById('kpiGrid');
  kpiGrid.innerHTML = '';
  d.kpis.forEach((k) => {
    const card = document.createElement('div');
    card.className = 'kpi-card';
    card.innerHTML = '<div class="kpi-val"></div><div class="kpi-lbl"></div>';
    card.querySelector('.kpi-val').textContent = k.value;
    card.querySelector('.kpi-lbl').textContent = k.label;
    kpiGrid.appendChild(card);
  });

  const projList = document.getElementById('projectList');
  projList.innerHTML = '';
  d.projects.forEach((p) => {
    const card = document.createElement('article');
    card.className = 'project-card';
    card.innerHTML = '<div class="project-top"><h4></h4><span class="tag"></span></div><p></p><div class="project-links"></div>';
    card.querySelector('h4').textContent = p.name;
    card.querySelector('.tag').textContent = p.badge;
    card.querySelector('p').textContent = p.desc;
    const linksBox = card.querySelector('.project-links');
    p.links.forEach((l) => {
      const a = document.createElement('a');
      a.className = 'btn btn-gold';
      a.href = l.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = l.label;
      linksBox.appendChild(a);
    });
    projList.appendChild(card);
  });

  const techBox = document.getElementById('techPills');
  techBox.innerHTML = '';
  d.tech.forEach((t) => {
    const span = document.createElement('span');
    span.className = 'tech-pill';
    span.textContent = t;
    techBox.appendChild(span);
  });
}

applyLanguage(currentLang);

// Events
explodeSlider.addEventListener('input', () => {
  explodeTarget = Number.parseFloat(explodeSlider.value);
});
xrayBtn.addEventListener('click', () => {
  xray.set(!xray.on);
  xrayBtn.setAttribute('aria-pressed', String(xray.on));
});
langBtn.addEventListener('click', () => {
  applyLanguage(currentLang === 'en' ? 'ar' : 'en');
});
document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    controls.autoRotate = false;
    flyTo(btn.dataset.view);
  });
});

function setDossierOpen(open) {
  dossierEl.classList.toggle('open', open);
  backdropEl.classList.toggle('open', open);
  dossierEl.setAttribute('aria-hidden', String(!open));
}
openDossierBtn.addEventListener('click', () => setDossierOpen(true));
closeDossierBtn.addEventListener('click', () => setDossierOpen(false));
backdropEl.addEventListener('click', () => setDossierOpen(false));
partClose.addEventListener('click', () => showPartInspector(null));

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    setDossierOpen(false);
    showPartInspector(null);
  }
  const idx = ['1', '2', '3', '4'].indexOf(e.key);
  if (idx >= 0) {
    controls.autoRotate = false;
    flyTo(['hero', 'optics', 'core', 'top'][idx]);
  }
});

// Pause autoRotate when user interacts directly
controls.addEventListener('start', () => {
  controls.autoRotate = false;
});

// Picker
const partRoots = Object.values(built.parts);
new Picker(canvas, camera, partRoots, {
  onHover: (obj) => labels.setFocus(obj ? obj.userData.id : selectedPartId),
  onPick: (obj) => {
    if (!obj) {
      showPartInspector(null);
      return;
    }
    const id = obj.userData.id;
    showPartInspector(id);
    if (id === 'optics') flyTo('optics', 1.2);
    if (id === 'core') flyTo('core', 1.2);
  },
});

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = fitFov(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  if (composer) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(innerWidth, innerHeight);
  }
}
addEventListener('resize', resize);

// Expose for inspection / site-check / turntable capture
window.__app = {
  scene,
  camera,
  controls,
  renderer,
  exploder,
  xray,
  labels,
  flyTo,
  setExplode: (v) => {
    explodeTarget = v;
    explodeCurrent = v;
    explodeSlider.value = String(v);
    exploder.set(v);
  },
  setLang: applyLanguage,
  VANTAGE,
};

let frames = 0;
let last = performance.now() / 1000;
const perf = { sum: 0, n: 0, since: 0 };

function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 0.1);
  last = now;

  // Smoothly ease explode progress
  if (Math.abs(explodeTarget - explodeCurrent) > 0.0005) {
    explodeCurrent = REDUCED
      ? explodeTarget
      : THREE.MathUtils.lerp(explodeCurrent, explodeTarget, Math.min(1, dt * 10));
    exploder.set(explodeCurrent);
  }

  stepFlight(now);
  if (!flight && controls.enabled) controls.update();
  built.update(now, REDUCED);

  if (composer) composer.render();
  else renderer.render(scene, camera);

  labels.update();

  // Quality auto-drop if slow (> 25ms avg over 3s)
  if (!DEMO && dt < 0.25) {
    perf.sum += dt;
    perf.n++;
    if (now - perf.since > 3 && perf.n > 60) {
      if (perf.sum / perf.n > 0.025 && composer) {
        composer = null;
        pixelRatio = 1;
        resize();
      }
      perf.sum = 0;
      perf.n = 0;
      perf.since = now;
    }
  }

  if (++frames === 3) {
    document.getElementById('loader').classList.add('done');
    window.__ready = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
