import * as THREE from 'three';

export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function canvasTex(w, h, draw, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = aniso;
  return t;
}

const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function place(x, y, z, angle = 0, sx = 1, sy = 1, sz = 1) {
  _q.setFromAxisAngle(UP, angle);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

export function lathe(points, segs = 36) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

export class Kit {
  constructor() {
    this.parts = new Map();
  }
  def(name, geometry, material, opts = {}) {
    if (!this.parts.has(name)) {
      this.parts.set(name, { geometry, material, mats: [], colors: [], opts });
    }
    return this;
  }
  add(name, matrix, color) {
    const p = this.parts.get(name);
    if (!p) throw new Error('undefined part ' + name);
    p.mats.push(matrix);
    if (color) p.colors.push(color);
  }
  build(group) {
    const meshes = {};
    for (const [name, p] of this.parts) {
      if (!p.mats.length) continue;
      const m = new THREE.InstancedMesh(p.geometry, p.material, p.mats.length);
      p.mats.forEach((mm, i) => m.setMatrixAt(i, mm));
      if (p.colors.length === p.mats.length) {
        p.colors.forEach((c, i) => m.setColorAt(i, c));
      }
      m.castShadow = p.opts.cast !== false;
      m.receiveShadow = p.opts.receive !== false;
      m.name = name;
      m.computeBoundingSphere();
      group.add(m);
      meshes[name] = m;
    }
    return meshes;
  }
}
