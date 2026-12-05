import * as THREE from 'three';

const smooth = (t) => t * t * (3 - 2 * t);
const _v = new THREE.Vector3();
const _b = new THREE.Box3();

export class Exploder {
  constructor(root, { parts = null, spread = 1, center = null } = {}) {
    this.root = root;
    this.parts = parts || [...root.children];
    root.updateMatrixWorld(true);
    const all = new THREE.Box3().setFromObject(root);
    const c = center ? new THREE.Vector3(...center) : all.getCenter(new THREE.Vector3());
    const size = all.getSize(new THREE.Vector3()).length();
    const stages = new Set();
    this.items = this.parts.map((p) => {
      const home = p.position.clone();
      let off;
      if (p.userData.explode) {
        off = new THREE.Vector3(...p.userData.explode);
      } else {
        const pc = _b.setFromObject(p).getCenter(_v).clone();
        const d = pc.sub(c);
        off = d.lengthSq() < 1e-8 ? new THREE.Vector3(0, size * 0.25, 0) : d.multiplyScalar(spread * 1.1);
      }
      const stage = p.userData.stage ?? 0;
      stages.add(stage);
      return { p, home, off, stage };
    });
    this.stages = [...stages].sort((a, b) => a - b);
    this.t = 0;
  }

  set(t) {
    this.t = THREE.MathUtils.clamp(t, 0, 1);
    const n = this.stages.length;
    const w = n > 1 ? 2 / (n + 1) : 1;
    for (const it of this.items) {
      const i = this.stages.indexOf(it.stage);
      const start = n > 1 ? (i * w) / 2 : 0;
      const k = smooth(THREE.MathUtils.clamp((this.t - start) / w, 0, 1));
      it.p.position.copy(it.home).addScaledVector(it.off, k);
    }
  }
}

export class Labels {
  constructor(container, camera, canvas, { margin = 24, gap = 10 } = {}) {
    Object.assign(this, { container, camera, canvas, margin, gap, items: [] });
    container.style.pointerEvents = 'none';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.assign(this.svg.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      overflow: 'visible',
    });
    container.appendChild(this.svg);
  }

  add(object, id, text, { anchor = [0, 0, 0], note = '' } = {}) {
    const el = document.createElement('div');
    el.className = 'label';
    el.innerHTML = '<b></b><span></span>';
    el.querySelector('b').textContent = text;
    el.querySelector('span').textContent = note;
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', whiteSpace: 'nowrap' });
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', 'leader');
    this.container.appendChild(el);
    this.svg.appendChild(line);
    const item = { id, object, el, line, anchor: new THREE.Vector3(...anchor), focus: false };
    this.items.push(item);
    return item;
  }

  setText(id, text, note) {
    const it = this.items.find((x) => x.id === id);
    if (!it) return;
    it.el.querySelector('b').textContent = text;
    it.el.querySelector('span').textContent = note;
  }

  setFocus(id) {
    for (const it of this.items) it.focus = it.id === id;
  }

  update() {
    const r = this.canvas.getBoundingClientRect();
    const mid = r.width / 2;
    const shown = [];
    for (const it of this.items) {
      _v.copy(it.anchor);
      it.object.localToWorld(_v);
      _v.project(this.camera);
      const visible = it.object.visible && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
      it.el.style.display = it.line.style.display = visible ? '' : 'none';
      if (!visible) continue;
      it.sx = (_v.x * 0.5 + 0.5) * r.width;
      it.sy = (-_v.y * 0.5 + 0.5) * r.height;
      it.h = it.el.offsetHeight || 38;
      it.w = it.el.offsetWidth || 150;
      shown.push(it);
    }

    const topSafe = 190;
    const bottomSafe = 96;
    for (const left of [true, false]) {
      const col = shown.filter((it) => (it.sx < mid) === left).sort((a, b) => a.sy - b.sy);
      let y = left ? topSafe : 88;
      for (const it of col) {
        it.ly = Math.max(it.sy - it.h / 2, y);
        y = it.ly + it.h + this.gap;
      }
      const over = y - this.gap - (r.height - bottomSafe);
      if (over > 0) for (const it of col) it.ly = Math.max(82, it.ly - over);

      for (const it of col) {
        const x = left ? this.margin : r.width - this.margin - it.w;
        it.el.style.transform = `translate(${x}px, ${it.ly}px)`;
        const ex = left ? x + it.w + 8 : x - 8;
        const ey = it.ly + it.h / 2;
        const bend = left ? ex + 20 : ex - 20;
        it.line.setAttribute('d', `M${ex},${ey} L${bend},${ey} L${it.sx},${it.sy}`);
        it.el.classList.toggle('focus', it.focus);
        it.line.classList.toggle('focus', it.focus);
      }
    }
  }
}

export class Xray {
  constructor(root) {
    this.mats = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      let shell = false;
      for (let p = o; p; p = p.parent) if (p.userData.shell) shell = true;
      if (!shell) return;
      for (const m of [].concat(o.material)) {
        if (!this.mats.find((e) => e.m === m)) {
          this.mats.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite });
        }
      }
    });
    this.on = false;
  }

  set(on, opacity = 0.14) {
    this.on = on;
    for (const e of this.mats) {
      e.m.transparent = on || e.transparent;
      e.m.opacity = on ? opacity : e.opacity;
      e.m.depthWrite = on ? false : e.depthWrite;
      e.m.needsUpdate = true;
    }
  }
}

export class Picker {
  constructor(canvas, camera, roots, { onHover = () => {}, onPick = () => {} } = {}) {
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.roots = roots;
    this.hovered = null;
    this.downPos = null;

    const findRoot = (obj) => {
      for (let o = obj; o; o = o.parent) if (roots.includes(o)) return o;
      return null;
    };

    const setHover = (next) => {
      if (next === this.hovered) return;
      if (this.hovered) tint(this.hovered, 0);
      this.hovered = next;
      if (this.hovered) tint(this.hovered, 0.22);
      canvas.style.cursor = next ? 'pointer' : '';
      onHover(next);
    };

    const hit = (e) => {
      const r = canvas.getBoundingClientRect();
      this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.ndc, camera);
      const hits = this.ray.intersectObjects(roots, true);
      return hits.length ? findRoot(hits[0].object) : null;
    };

    canvas.addEventListener('pointerdown', (e) => {
      this.downPos = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons) return;
      setHover(hit(e));
    });
    canvas.addEventListener('pointerleave', () => setHover(null));
    canvas.addEventListener('pointerup', (e) => {
      if (!this.downPos) return;
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      this.downPos = null;
      if (dist < 6) {
        const picked = hit(e);
        onPick(picked);
      }
    });
  }
}

function tint(obj, v) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!('emissive' in m)) continue;
      if (!m.userData._baseEmissive) m.userData._baseEmissive = m.emissive.clone();
      m.emissive.copy(m.userData._baseEmissive);
      if (v > 0) m.emissive.offsetHSL(0, 0, v * 0.45);
    }
  });
}
