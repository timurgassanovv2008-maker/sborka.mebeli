// 3D-комната: процедурные модели мебели, подсветка выбранного предмета, анимация «сборки».
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const { Group, Mesh, Vector3 } = THREE;
const PI = Math.PI;

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

/* ---------------- textures ---------------- */

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function grain(g, x, y, len, rows, alpha) {
  for (let k = 0; k < rows; k++) {
    const yy = y + rnd() * 1;
    g.strokeStyle = `rgba(110,70,35,${alpha * (0.4 + rnd())})`;
    g.lineWidth = 0.6 + rnd() * 1.4;
    g.beginPath();
    g.moveTo(x, yy);
    g.bezierCurveTo(x + len * 0.33, yy + (rnd() - 0.5) * 6, x + len * 0.66, yy + (rnd() - 0.5) * 6, x + len, yy + (rnd() - 0.5) * 4);
    g.stroke();
  }
}

const TEX = {};
function makeTextures() {
  TEX.floor = canvasTex(1024, 1024, (g, w, h) => {
    const rows = 10, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 420;
      while (x < w) {
        const len = 330 + rnd() * 380;
        g.fillStyle = `hsl(${31 + rnd() * 5} ${24 + rnd() * 8}% ${74 + rnd() * 6}%)`;
        g.fillRect(x, r * rh, len, rh);
        for (let k = 0; k < 16; k++) grain(g, x, r * rh + rnd() * rh, len, 1, 0.07);
        g.fillStyle = 'rgba(95,60,30,.35)';
        g.fillRect(x, r * rh, 2, rh);
        x += len;
      }
      g.fillStyle = 'rgba(95,60,30,.3)';
      g.fillRect(0, r * rh, w, 2);
    }
  }, [8.16 / 2.2, 6.16 / 2.2]);

  TEX.wood = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f7f1e9';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) grain(g, 0, y, w, 1, 0.05);
  });

  TEX.rug = canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#e6ddd0';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(120,95,70,.10)';
      g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
    }
    g.strokeStyle = 'rgba(150,125,100,.55)';
    g.lineWidth = 5;
    g.strokeRect(22, 22, w - 44, h - 44);
    g.lineWidth = 2;
    g.strokeRect(36, 36, w - 72, h - 72);
  });

  TEX.tile = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f5f2ed';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(160,150,140,.45)';
    g.lineWidth = 2;
    const th = 32;
    for (let r = 0; r < h / th; r++) {
      g.beginPath(); g.moveTo(0, r * th); g.lineTo(w, r * th); g.stroke();
      for (let c = (r % 2) * 32; c < w; c += 64) { g.beginPath(); g.moveTo(c, r * th); g.lineTo(c, r * th + th); g.stroke(); }
    }
  }, [4, 1]);

  // Вид из окна: небо, горы Заилийского Алатау, город.
  TEX.view = canvasTex(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#a9cde6');
    sky.addColorStop(0.6, '#e4eef2');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const ridge = (base, amp, color, snow) => {
      g.beginPath(); g.moveTo(0, h);
      const pts = [];
      for (let x = 0; x <= w; x += 16) {
        const y = base - amp * (0.55 + 0.45 * Math.sin(x * 0.013 + base) * Math.cos(x * 0.031)) - rnd() * 8;
        pts.push([x, y]); g.lineTo(x, y);
      }
      g.lineTo(w, h); g.closePath(); g.fillStyle = color; g.fill();
      if (snow) {
        g.fillStyle = 'rgba(255,255,255,.9)';
        pts.forEach(([x, y]) => { if (y < base - amp * 0.75) { g.beginPath(); g.moveTo(x - 18, y + 22); g.lineTo(x, y); g.lineTo(x + 18, y + 22); g.fill(); } });
      }
    };
    ridge(250, 120, '#b4c4d3', true);
    ridge(300, 60, '#9db1a7', false);
    for (let i = 0; i < 22; i++) {
      const bw = 18 + rnd() * 30, bh = 30 + rnd() * 110, x = rnd() * w;
      g.fillStyle = pick(['#dfe5e8', '#cfd8dd', '#e9ecee']);
      g.fillRect(x, 400 - bh, bw, bh + 120);
      g.fillStyle = 'rgba(120,150,170,.35)';
      for (let yy = 400 - bh + 6; yy < 400; yy += 10) for (let xx = x + 4; xx < x + bw - 4; xx += 8) g.fillRect(xx, yy, 4, 5);
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = pick(['#6f9a5c', '#7fa86a', '#5e8a4f']);
      g.beginPath(); g.arc(rnd() * w, 430 + rnd() * 60, 22 + rnd() * 26, 0, PI * 2); g.fill();
    }
  });

  TEX.art1 = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#f1ebe1'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#a9b79f'; g.beginPath(); g.moveTo(40, h - 40); g.lineTo(40, 150); g.arc(128, 150, 88, PI, 0); g.lineTo(216, h - 40); g.fill();
    g.fillStyle = '#d4996b'; g.beginPath(); g.arc(150, 120, 34, 0, PI * 2); g.fill();
    g.fillStyle = '#3f5e4a'; g.fillRect(40, h - 70, 176, 30);
  });
  TEX.art2 = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#ece5da'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3f5e4a'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(128, h - 50); g.bezierCurveTo(110, 220, 150, 150, 128, 60); g.stroke();
    g.fillStyle = '#a9b79f';
    for (let i = 0; i < 6; i++) { const y = 90 + i * 34, s = i % 2 ? 1 : -1; g.beginPath(); g.ellipse(128 + s * 32, y, 34, 13, s * 0.5, 0, PI * 2); g.fill(); }
    g.fillStyle = '#d4996b'; g.fillRect(70, h - 60, 116, 20);
  });

  TEX.screen = canvasTex(320, 190, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#1f4a35'); bg.addColorStop(1, '#3d7a5a');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(18, 18, 110, 12);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(18, 40, 80, 8); g.fillRect(18, 54, 96, 8);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(150, 18, 150, 150);
    g.fillStyle = '#f2d39b'; g.fillRect(18, 140, 70, 28);
  });

  TEX.shadow = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,.2)');
    gr.addColorStop(0.65, 'rgba(0,0,0,.08)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

/* ---------------- materials ---------------- */

const std = (color, roughness = 0.7, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const M = {};
function makeMaterials() {
  M.oak = std('#d6b088', 0.55, 0, { map: TEX.wood });
  M.oakDark = std('#9d7550', 0.55, 0, { map: TEX.wood });
  M.cream = std('#eee8df', 0.6);
  M.door = std('#f4efe7', 0.45);
  M.upholstery = std('#d8cfc2', 0.95);
  M.linen = std('#f5f2ec', 0.9);
  M.white = std('#fbfaf7', 0.85);
  M.throw = std('#5f6467', 0.95);
  M.pillow = std('#efeae2', 0.95);
  M.accent = std('#a9b79f', 0.95);
  M.metal = std('#2b2b2b', 0.35, 0.55);
  M.steel = std('#c8cbcf', 0.25, 0.85);
  M.brass = std('#c4a26a', 0.3, 0.8);
  M.black = std('#1a1a1a', 0.35);
  M.glassBlack = std('#151515', 0.12, 0.2);
  M.sage = std('#a7b59d', 0.55);
  M.plinth = std('#6f7a69', 0.7);
  M.stone = std('#eeebe6', 0.3);
  M.tile = std('#ffffff', 0.25, 0, { map: TEX.tile });
  M.wall = std('#e8e5e0', 0.95);
  M.trim = std('#f7f5f1', 0.6);
  M.leaf = std('#4b7a42', 0.65, 0, { side: THREE.DoubleSide });
  M.leaf2 = std('#6f9c55', 0.65, 0, { side: THREE.DoubleSide });
  M.trunk = std('#6d5a45', 0.9);
  M.soil = std('#4a3b2e', 1);
  M.pot = std('#f1ede7', 0.45);
  M.terracotta = std('#c98a61', 0.8);
  M.wicker = std('#c9a77a', 0.95, 0, { map: TEX.wood });
  M.chair = std('#3d4a42', 0.9);
  M.pouf = std('#cdbfa9', 1);
  M.orange = std('#e8923a', 0.6);
  M.ring = std('#4b4b4b', 0.5);
  M.sinkDark = std('#9fa3a7', 0.3, 0.8);
  M.glass = new THREE.MeshStandardMaterial({ color: '#e7f3f8', roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false });
  M.lamp = new THREE.MeshStandardMaterial({ color: '#fff3df', emissive: '#ffd59a', emissiveIntensity: 1.2, roughness: 0.8, side: THREE.DoubleSide });
  M.led = new THREE.MeshBasicMaterial({ color: '#ffe4b8' });
  M.screen = new THREE.MeshBasicMaterial({ map: TEX.screen });
  M.view = new THREE.MeshBasicMaterial({ map: TEX.view });
  M.rug = std('#ffffff', 1, 0, { map: TEX.rug });
  M.floor = std('#ffffff', 0.6, 0, { map: TEX.floor });
  M.floorEdge = std('#b48b62', 0.65, 0, { map: TEX.wood });
  M.books = ['#d9cbb5', '#8fa58a', '#c47f5a', '#ebe5db', '#3f5e4a', '#b9a58a', '#6e7d86', '#e2b77d'].map((c) => std(c, 0.85));
}

/* ---------------- geometry helpers ---------------- */

const geoCache = new Map();
function boxGeo(w, h, d, r) {
  r = Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005);
  const k = `b${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}`;
  let g = geoCache.get(k);
  if (!g) {
    g = r > 0.003 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    geoCache.set(k, g);
  }
  return g;
}
function cylGeo(rt, rb, h, seg = 24, open = false) {
  const k = `c${rt}|${rb}|${h}|${seg}|${open}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open); geoCache.set(k, g); }
  return g;
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
// B — коробка по центру, Bs — коробка, стоящая на высоте y, Cs — цилиндр, стоящий на высоте y
const B = (p, w, h, d, mat, x, y, z, r = 0.01) => mesh(p, boxGeo(w, h, d, r), mat, x, y, z);
const Bs = (p, w, h, d, mat, x, y, z, r = 0.01) => mesh(p, boxGeo(w, h, d, r), mat, x, y + h / 2, z);
const Cs = (p, rt, rb, h, mat, x, y, z, seg = 24) => mesh(p, cylGeo(rt, rb, h, seg), mat, x, y + h / 2, z);
const sphere = (p, r, mat, x, y, z) => mesh(p, getSphere(r), mat, x, y, z);
function getSphere(r) {
  const k = `s${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, 14, 10));
  return geoCache.get(k);
}

const leafGeo = new THREE.SphereGeometry(1, 12, 8).scale(0.075, 0.014, 0.14).translate(0, 0, 0.12);
const bladeGeo = new THREE.SphereGeometry(1, 10, 8).scale(0.035, 0.42, 0.012).translate(0, 0.4, 0);

function books(parent, x0, x1, y0, { z = 0, minH = 0.2, maxH = 0.3 } = {}) {
  let x = x0;
  while (x < x1) {
    const t = 0.024 + rnd() * 0.03, h = minH + rnd() * (maxH - minH), d = 0.17 + rnd() * 0.06;
    if (x + t > x1) break;
    Bs(parent, t, h, d, pick(M.books), x + t / 2, y0, z, 0.004);
    x += t + 0.003;
  }
  return x;
}

function plant(parent, x, z, { h = 1.4, potR = 0.2, potH = 0.42, leaves = 30, spread = 0.42, y = 0, pot = M.pot } = {}) {
  const g = new Group();
  g.position.set(x, y, z);
  Cs(g, potR, potR * 0.78, potH, pot, 0, 0, 0, 28);
  Cs(g, potR * 0.92, potR * 0.92, 0.02, M.soil, 0, potH - 0.025, 0, 20);
  Cs(g, 0.012, 0.018, h * 0.85, M.trunk, 0, potH, 0, 8);
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves;
    const ang = rnd() * PI * 2;
    const yy = potH + 0.12 + t * (h - 0.1);
    const r = spread * (0.2 + 0.8 * Math.sin(Math.min(1, t * 1.3) * PI * 0.85)) * (0.55 + rnd() * 0.45);
    const leaf = mesh(g, leafGeo, rnd() < 0.5 ? M.leaf : M.leaf2, Math.cos(ang) * r * 0.5, yy, Math.sin(ang) * r * 0.5);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(-(0.15 + rnd() * 0.6), PI / 2 - ang, (rnd() - 0.5) * 0.6);
    leaf.scale.setScalar(0.85 + rnd() * 0.7);
  }
  parent.add(g);
  return g;
}

function snakePlant(parent, x, z, { potR = 0.15, potH = 0.34, blades = 11, y = 0 } = {}) {
  const g = new Group();
  g.position.set(x, y, z);
  Cs(g, potR, potR * 0.85, potH, M.terracotta, 0, 0, 0, 24);
  Cs(g, potR * 0.9, potR * 0.9, 0.02, M.soil, 0, potH - 0.02, 0, 16);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * PI * 2 + rnd();
    const b = mesh(g, bladeGeo, rnd() < 0.6 ? M.leaf : M.leaf2, Math.cos(a) * 0.05, potH - 0.02, Math.sin(a) * 0.05);
    b.rotation.order = 'YXZ';
    b.rotation.set((rnd() - 0.5) * 0.35, -a, (rnd() - 0.5) * 0.35);
    b.scale.y = 0.7 + rnd() * 0.7;
  }
  parent.add(g);
  return g;
}

function trailing(parent, x, y, z, len = 0.45) {
  const g = new Group();
  g.position.set(x, y, z);
  Cs(g, 0.07, 0.055, 0.11, M.pot, 0, 0, 0, 20);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * PI * 2;
    const n = 6 + Math.floor(rnd() * 5);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const leaf = mesh(g, leafGeo, i % 2 ? M.leaf : M.leaf2, Math.cos(a) * (0.07 + t * 0.03), 0.1 - t * len * (0.6 + rnd() * 0.5), Math.sin(a) * (0.07 + t * 0.03) + 0.02);
      leaf.rotation.set(0.9 + rnd() * 0.5, a + rnd(), 0);
      leaf.scale.setScalar(0.5);
    }
  }
  parent.add(g);
  return g;
}

function tableLamp(parent, x, y, z, light = true) {
  const g = new Group();
  g.position.set(x, y, z);
  Cs(g, 0.06, 0.075, 0.025, M.oakDark, 0, 0, 0, 20);
  Cs(g, 0.045, 0.07, 0.2, M.pot, 0, 0.025, 0, 20);
  mesh(g, cylGeo(0.1, 0.14, 0.17, 28, true), M.lamp, 0, 0.3, 0, false);
  if (light) {
    const l = new THREE.PointLight('#ffbf73', 1.3, 2.6, 2);
    l.position.set(0, 0.3, 0);
    g.add(l);
  }
  parent.add(g);
  return g;
}

/* ---------------- furniture ---------------- */

function buildWardrobe() {
  const g = new Group();
  const W = 1.8, D = 0.58;
  Bs(g, W - 0.08, 0.08, D - 0.08, M.oakDark, 0, 0, -0.02, 0.004);
  Bs(g, W, 2.17, D - 0.03, M.cream, 0, 0.08, -0.015, 0.008);
  Bs(g, W + 0.03, 0.05, D + 0.01, M.oak, 0, 2.25, 0.005, 0.012);
  const dw = W / 3;
  const side = [1, 1, -1];
  for (let i = 0; i < 3; i++) {
    const x = -W / 2 + dw / 2 + i * dw;
    const door = B(g, dw - 0.008, 2.13, 0.022, M.door, x, 1.165, 0.271, 0.006);
    B(door, 0.016, 0.36, 0.02, M.metal, side[i] * (dw / 2 - 0.055), -0.05, 0.021, 0.006);
  }
  return g;
}

function buildBed() {
  const g = new Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) Bs(g, 0.06, 0.08, 0.06, M.oakDark, sx * 0.78, 0, sz * 0.92, 0.01);
  Bs(g, 1.74, 0.3, 2.02, M.upholstery, 0, 0.08, 0.04, 0.05);
  Bs(g, 1.62, 0.21, 1.92, M.linen, 0, 0.38, 0.06, 0.08);
  Bs(g, 1.7, 0.09, 1.28, M.white, 0, 0.55, 0.38, 0.045);
  Bs(g, 1.76, 0.05, 0.52, M.throw, 0, 0.61, 0.72, 0.025);
  Bs(g, 1.86, 1.12, 0.12, M.upholstery, 0, 0, -1.04, 0.05);
  for (const sx of [-1, 1]) {
    const p = B(g, 0.64, 0.17, 0.42, M.pillow, sx * 0.41, 0.71, -0.72, 0.075);
    p.rotation.x = -0.38;
  }
  const a = B(g, 0.42, 0.15, 0.28, M.accent, 0.14, 0.69, -0.44, 0.06);
  a.rotation.set(-0.3, 0, 0.08);
  return g;
}

function buildDresser() {
  const g = new Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) Cs(g, 0.022, 0.015, 0.13, M.oakDark, sx * 0.53, 0, sz * 0.17, 12);
  Bs(g, 1.2, 0.69, 0.44, M.oak, 0, 0.13, 0, 0.008);
  for (let i = 0; i < 3; i++) {
    const f = B(g, 1.15, 0.212, 0.02, M.door, 0, 0.2525 + i * 0.225, 0.23, 0.005);
    B(f, 0.2, 0.016, 0.022, M.brass, 0, 0.03, 0.02, 0.006);
  }
  const top = Bs(g, 1.24, 0.035, 0.47, M.oak, 0, 0.82, 0.005, 0.01);
  const S = 0.0175;
  Cs(top, 0.055, 0.04, 0.24, M.pot, -0.36, S, 0, 20);
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.25;
    const st = mesh(top, cylGeo(0.004, 0.004, 0.42, 5), M.trunk, -0.36 + Math.sin(a) * 0.1, S + 0.42, Math.cos(a) * 0.02);
    st.rotation.z = -a * 0.5;
    const plume = mesh(top, getSphere(0.05), std('#eadfca', 1), -0.36 + Math.sin(a) * 0.2, S + 0.62, 0);
    plume.scale.set(0.6, 1.8, 0.6);
    plume.rotation.z = -a * 0.5;
  }
  Bs(top, 0.28, 0.04, 0.21, M.books[4], 0.26, S, 0.03, 0.004);
  const b2 = Bs(top, 0.25, 0.035, 0.19, M.books[0], 0.27, S + 0.04, 0.03, 0.004);
  b2.rotation.y = 0.18;
  return g;
}

function buildShelving() {
  const g = new Group();
  const W = 0.9, H = 2.0, D = 0.36;
  Bs(g, 0.03, H, D, M.oak, -W / 2 + 0.015, 0, 0, 0.006);
  Bs(g, 0.03, H, D, M.oak, W / 2 - 0.015, 0, 0, 0.006);
  Bs(g, W - 0.06, H - 0.04, 0.012, M.cream, 0, 0.02, -D / 2 + 0.008, 0.003);
  const ys = [0.06, 0.44, 0.82, 1.2, 1.58, 1.96];
  ys.forEach((y, i) => {
    const s = Bs(g, W - 0.06, 0.025, D - 0.02, M.oak, 0, y, 0.01, 0.004);
    const y0 = 0.0125;
    if (i === 0) { Bs(s, 0.37, 0.25, 0.29, M.wicker, -0.2, y0, 0.01, 0.03); Bs(s, 0.37, 0.25, 0.29, M.wicker, 0.2, y0, 0.01, 0.03); }
    if (i === 1) { books(s, -0.4, 0.12, y0); Cs(s, 0.06, 0.045, 0.2, M.terracotta, 0.27, y0, 0, 18); }
    if (i === 2) { Bs(s, 0.24, 0.16, 0.22, M.cream, -0.27, y0, 0, 0.01); books(s, -0.12, 0.4, y0, { minH: 0.22, maxH: 0.31 }); }
    if (i === 3) {
      for (let k = 0; k < 4; k++) Bs(s, 0.26 - k * 0.012, 0.035, 0.2, pick(M.books), -0.22, y0 + k * 0.036, 0, 0.004);
      plant(s, 0.22, 0, { h: 0.22, potR: 0.07, potH: 0.12, leaves: 10, spread: 0.18, y: y0 });
    }
    if (i === 4) books(s, -0.4, 0.4, y0, { minH: 0.18, maxH: 0.3 });
    if (i === 5) { trailing(s, -0.22, y0, 0, 0.5); Cs(s, 0.05, 0.07, 0.22, M.pot, 0.22, y0, 0, 20); }
  });
  return g;
}

function officeChair(parent, x, z, rot) {
  const c = new Group();
  c.position.set(x, 0, z);
  c.rotation.y = rot;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    const arm = B(c, 0.28, 0.03, 0.045, M.metal, Math.cos(a) * 0.14, 0.07, Math.sin(a) * 0.14, 0.01);
    arm.rotation.y = -a;
    sphere(c, 0.028, M.black, Math.cos(a) * 0.27, 0.028, Math.sin(a) * 0.27);
  }
  Cs(c, 0.022, 0.028, 0.32, M.steel, 0, 0.07, 0, 12);
  Bs(c, 0.5, 0.08, 0.48, M.chair, 0, 0.4, 0, 0.035);
  Bs(c, 0.05, 0.3, 0.03, M.metal, 0, 0.42, -0.25, 0.01);
  const back = Bs(c, 0.46, 0.56, 0.07, M.chair, 0, 0.56, -0.27, 0.03);
  back.rotation.x = -0.1;
  for (const sx of [-1, 1]) {
    Bs(c, 0.03, 0.2, 0.04, M.metal, sx * 0.26, 0.46, -0.02, 0.01);
    Bs(c, 0.06, 0.03, 0.24, M.metal, sx * 0.26, 0.66, 0, 0.012);
  }
  parent.add(c);
  return c;
}

function buildDesk() {
  const g = new Group();
  const top = Bs(g, 1.5, 0.035, 0.65, M.oak, 0, 0.715, 0, 0.008);
  Bs(g, 0.44, 0.7, 0.6, M.cream, -0.5, 0.015, -0.015, 0.006);
  for (let i = 0; i < 3; i++) {
    const f = B(g, 0.42, 0.215, 0.02, M.door, -0.5, 0.13 + i * 0.23, 0.295, 0.005);
    B(f, 0.12, 0.012, 0.02, M.metal, 0, 0.055, 0.02, 0.005);
  }
  Bs(g, 0.035, 0.715, 0.6, M.oak, 0.7325, 0, -0.015, 0.006);
  Bs(g, 0.98, 0.3, 0.018, M.cream, 0.215, 0.38, -0.27, 0.004);

  const S = 0.0175;
  Bs(top, 0.24, 0.012, 0.17, M.black, 0.12, S, -0.17, 0.005);
  Bs(top, 0.04, 0.3, 0.03, M.black, 0.12, S, -0.2, 0.008);
  const mon = B(top, 0.66, 0.4, 0.025, M.black, 0.12, S + 0.42, -0.18, 0.01);
  const scr = new Mesh(new THREE.PlaneGeometry(0.625, 0.365), M.screen);
  scr.position.z = 0.0131;
  mon.add(scr);
  Bs(top, 0.42, 0.014, 0.13, M.white, 0.1, S, 0.1, 0.005);
  B(top, 0.05, 0.02, 0.08, M.white, 0.42, S + 0.01, 0.1, 0.018);
  Cs(top, 0.035, 0.03, 0.09, M.pot, 0.6, S, -0.12, 16);
  // настольная лампа
  Cs(top, 0.07, 0.08, 0.02, M.metal, -0.55, S, -0.17, 20);
  Cs(top, 0.008, 0.008, 0.42, M.metal, -0.55, S + 0.02, -0.17, 8);
  B(top, 0.26, 0.014, 0.014, M.metal, -0.43, S + 0.44, -0.17, 0.006);
  mesh(top, cylGeo(0.03, 0.08, 0.12, 24, true), M.metal, -0.3, S + 0.39, -0.17);
  const bulb = sphere(top, 0.03, M.lamp, -0.3, S + 0.34, -0.17);
  bulb.castShadow = false;
  const l = new THREE.PointLight('#ffc47a', 0.9, 2.2, 2);
  l.position.set(-0.3, S + 0.3, -0.17);
  top.add(l);

  officeChair(g, 0.1, 0.62, 0.35);
  return g;
}

function buildKitchen() {
  const g = new Group();
  Bs(g, 2.4, 0.1, 0.52, M.plinth, -0.3, 0, -0.04, 0.004);
  Bs(g, 2.4, 0.76, 0.56, M.cream, -0.3, 0.1, -0.02, 0.004);
  [-1.2, -0.6, 0, 0.6].forEach((x, i) => {
    if (i === 2) {
      [[0.105, 0.294], [0.405, 0.244], [0.655, 0.2]].forEach(([yb, h]) => {
        const f = Bs(g, 0.59, h, 0.02, M.sage, x, yb, 0.27, 0.004);
        B(f, 0.3, 0.012, 0.02, M.metal, 0, h / 2 - 0.04, 0.02, 0.005);
      });
    } else {
      const f = Bs(g, 0.59, 0.75, 0.02, M.sage, x, 0.105, 0.27, 0.004);
      B(f, 0.26, 0.012, 0.02, M.metal, 0, 0.75 / 2 - 0.04, 0.02, 0.005);
    }
  });
  const ct = Bs(g, 2.44, 0.04, 0.62, M.stone, -0.3, 0.86, 0, 0.006);
  const S = 0.02;
  // мойка и смеситель
  B(ct, 0.5, 0.004, 0.42, M.steel, -0.9, S + 0.002, 0.02, 0.002);
  B(ct, 0.42, 0.004, 0.34, M.sinkDark, -0.9, S + 0.0045, 0.02, 0.002);
  Cs(ct, 0.018, 0.024, 0.3, M.steel, -0.9, S, -0.22, 12);
  B(ct, 0.024, 0.024, 0.17, M.steel, -0.9, S + 0.3, -0.15, 0.01);
  // варочная панель
  B(ct, 0.58, 0.008, 0.5, M.glassBlack, 0.3, S + 0.004, 0.02, 0.003);
  const ringGeo = new THREE.TorusGeometry(0.075, 0.004, 6, 32).rotateX(PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(ct, ringGeo, M.ring, 0.3 + sx * 0.13, S + 0.009, 0.02 + sz * 0.11, false);
  // мелочи на столешнице
  Bs(ct, 0.36, 0.02, 0.24, M.oak, -0.4, S, -0.12, 0.01);
  Cs(ct, 0.12, 0.08, 0.07, M.pot, -0.35, S + 0.02, 0.0, 24);
  for (let i = 0; i < 3; i++) sphere(ct, 0.04, M.orange, -0.35 + Math.cos(i * 2.1) * 0.05, S + 0.11, Math.sin(i * 2.1) * 0.05);
  Cs(ct, 0.065, 0.08, 0.18, M.white, 0.75, S, -0.15, 20);
  Cs(ct, 0.02, 0.02, 0.03, M.metal, 0.75, S + 0.18, -0.15, 10);
  plant(ct, -1.3, -0.18, { h: 0.18, potR: 0.06, potH: 0.1, leaves: 9, spread: 0.14, y: S, pot: M.terracotta });
  // фартук
  Bs(g, 2.4, 0.55, 0.012, M.tile, -0.3, 0.9, -0.294, 0.002);
  // верхние шкафы и вытяжка
  Bs(g, 1.2, 0.7, 0.32, M.cream, -0.9, 1.45, -0.14, 0.004);
  Bs(g, 0.6, 0.7, 0.32, M.cream, 0.6, 1.45, -0.14, 0.004);
  [-1.2, -0.6, 0.6].forEach((x) => {
    const d = Bs(g, 0.59, 0.69, 0.02, M.door, x, 1.455, 0.03, 0.004);
    B(d, 0.2, 0.012, 0.02, M.metal, 0, -0.69 / 2 + 0.04, 0.02, 0.005);
  });
  Bs(g, 0.6, 0.55, 0.32, M.cream, 0, 1.6, -0.14, 0.004);
  Bs(g, 0.59, 0.54, 0.02, M.door, 0, 1.605, 0.03, 0.004);
  Bs(g, 0.6, 0.08, 0.42, M.steel, 0, 1.52, -0.09, 0.006);
  B(g, 1.16, 0.01, 0.02, M.led, -0.9, 1.444, 0.0, 0.003).castShadow = false;
  B(g, 0.56, 0.01, 0.02, M.led, 0.6, 1.444, 0.0, 0.003).castShadow = false;
  // колонна (холодильник)
  Bs(g, 0.6, 2.15, 0.58, M.cream, 1.2, 0, -0.01, 0.004);
  const d1 = Bs(g, 0.59, 1.3, 0.02, M.sage, 1.2, 0.1, 0.29, 0.004);
  B(d1, 0.014, 0.3, 0.02, M.metal, -0.25, 0.45, 0.02, 0.005);
  const d2 = Bs(g, 0.59, 0.73, 0.02, M.sage, 1.2, 1.41, 0.29, 0.004);
  B(d2, 0.014, 0.25, 0.02, M.metal, -0.25, -0.2, 0.02, 0.005);
  return g;
}

function buildCoffee() {
  const g = new Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) Bs(g, 0.045, 0.38, 0.045, M.oakDark, sx * 0.5, 0, sz * 0.24, 0.008);
  const shelf = Bs(g, 1.0, 0.025, 0.48, M.oak, 0, 0.11, 0, 0.006);
  Bs(shelf, 0.32, 0.12, 0.24, M.wicker, 0.24, 0.0125, 0, 0.02);
  Bs(shelf, 0.3, 0.03, 0.22, M.books[1], -0.22, 0.0125, 0, 0.004);
  const top = Bs(g, 1.12, 0.04, 0.6, M.oak, 0, 0.38, 0, 0.015);
  const S = 0.02;
  Bs(top, 0.3, 0.035, 0.22, M.books[2], -0.26, S, 0.02, 0.004);
  const b = Bs(top, 0.26, 0.03, 0.19, M.books[3], -0.25, S + 0.035, 0.03, 0.004);
  b.rotation.y = 0.2;
  Cs(top, 0.05, 0.065, 0.17, M.terracotta, 0.28, S, -0.06, 20);
  for (let i = 0; i < 3; i++) {
    const st = mesh(top, cylGeo(0.004, 0.004, 0.3, 5), M.trunk, 0.28 + (i - 1) * 0.03, S + 0.3, -0.06);
    st.rotation.z = (i - 1) * 0.3;
    sphere(top, 0.03, M.leaf2, 0.28 + (i - 1) * 0.07, S + 0.44, -0.06);
  }
  Cs(top, 0.04, 0.035, 0.08, M.white, 0.05, S, 0.12, 16);
  return g;
}

/* ---------------- room ---------------- */

const ROOM = { W: 8, D: 6, H: 2.9, T: 0.16 };
const X0 = -ROOM.W / 2, Z0 = -ROOM.D / 2;

function buildRoom(scene) {
  const { W, D, H, T } = ROOM;
  const room = new Group();
  scene.add(room);

  // пол-подиум
  const floorGeo = new THREE.BoxGeometry(W + T, 0.22, D + T);
  const floor = new Mesh(floorGeo, [M.floorEdge, M.floorEdge, M.floor, M.floorEdge, M.floorEdge, M.floorEdge]);
  floor.position.set(-T / 2, -0.11, -T / 2);
  floor.receiveShadow = true;
  room.add(floor);

  const sh = new Mesh(new THREE.PlaneGeometry(W + 5, D + 5), new THREE.MeshBasicMaterial({ map: TEX.shadow, transparent: true, depthWrite: false }));
  sh.rotation.x = -PI / 2;
  sh.position.set(0.3, -0.23, 0.4);
  room.add(sh);

  // задняя стена
  Bs(room, W + T, H, T, M.wall, -T / 2, 0, Z0 - T / 2, 0.003);
  // левая стена с проёмом окна
  const win = { z0: -2.4, z1: -1.1, y0: 0.95, y1: 2.45 };
  const lx = X0 - T / 2;
  const seg = (za, zb, ya, yb) => Bs(room, T, yb - ya, zb - za, M.wall, lx, ya, (za + zb) / 2, 0.003);
  seg(Z0, win.z0, 0, H);
  seg(win.z1, -Z0, 0, H);
  seg(win.z0, win.z1, 0, win.y0);
  seg(win.z0, win.z1, win.y1, H);

  // плинтусы
  Bs(room, W, 0.07, 0.016, M.trim, 0, 0, Z0 + 0.008, 0.003);
  Bs(room, 0.016, 0.07, D, M.trim, X0 + 0.008, 0, 0, 0.003);

  // окно: рама, стекло, жалюзи, вид на горы
  const wz = (win.z0 + win.z1) / 2, wl = win.z1 - win.z0, wh = win.y1 - win.y0, wy = (win.y0 + win.y1) / 2;
  const fx = X0 - 0.05;
  B(room, 0.07, 0.05, wl, M.trim, fx, win.y1 - 0.025, wz, 0.005);
  B(room, 0.07, 0.05, wl, M.trim, fx, win.y0 + 0.025, wz, 0.005);
  B(room, 0.07, wh, 0.05, M.trim, fx, wy, win.z0 + 0.025, 0.005);
  B(room, 0.07, wh, 0.05, M.trim, fx, wy, win.z1 - 0.025, 0.005);
  B(room, 0.06, wh, 0.04, M.trim, fx, wy, wz, 0.005);
  Bs(room, 0.24, 0.035, wl + 0.12, M.trim, X0 + 0.04, win.y0 - 0.035, wz, 0.008);
  const glass = new Mesh(new THREE.PlaneGeometry(wl, wh), M.glass);
  glass.rotation.y = PI / 2;
  glass.position.set(X0 - 0.06, wy, wz);
  room.add(glass);
  const view = new Mesh(new THREE.PlaneGeometry(wl + 0.5, wh + 0.4), M.view);
  view.rotation.y = PI / 2;
  view.position.set(X0 - T - 0.02, wy, wz);
  room.add(view);
  Bs(room, 0.1, 0.08, wl, M.trim, X0 + 0.02, win.y1 - 0.06, wz, 0.01);
  for (let i = 0; i < 12; i++) {
    const s = B(room, 0.07, 0.006, wl - 0.1, M.trim, X0 + 0.02, win.y1 - 0.1 - i * 0.04, wz, 0.002);
    s.rotation.z = 0.5;
  }

  // картины над кроватью
  [[0.1, TEX.art1], [0.82, TEX.art2]].forEach(([z, map]) => {
    Bs(room, 0.03, 0.72, 0.56, M.oak, X0 + 0.015, 1.4, z, 0.006);
    const art = new Mesh(new THREE.PlaneGeometry(0.46, 0.62), std('#ffffff', 0.9, 0, { map }));
    art.rotation.y = PI / 2;
    art.position.set(X0 + 0.032, 1.76, z);
    room.add(art);
  });

  // навесная полка с подсветкой над столом
  const shelf = Bs(room, 1.2, 0.03, 0.22, M.oak, -0.25, 1.55, Z0 + 0.11, 0.006);
  B(room, 1.1, 0.008, 0.015, M.led, -0.25, 1.542, Z0 + 0.19, 0.003).castShadow = false;
  const glow = new THREE.PointLight('#ffc98a', 0.9, 1.8, 2);
  glow.position.set(-0.25, 1.42, Z0 + 0.3);
  room.add(glow);
  books(shelf, -0.5, -0.1, 0.015, { minH: 0.18, maxH: 0.25 });
  trailing(shelf, 0.3, 0.015, 0);
  Cs(shelf, 0.04, 0.05, 0.12, M.terracotta, 0.05, 0.015, 0, 16);

  return room;
}

/* ---------------- placement ---------------- */

const PLACE = {
  wardrobe: { build: buildWardrobe, pos: [-2.2, Z0 + 0.3], rot: 0, anchor: [0, 1.35, 0.32] },
  bed: { build: buildBed, pos: [X0 + 1.11, 0.45], rot: PI / 2, anchor: [0, 0.8, 0.25] },
  desk: { build: buildDesk, pos: [-0.25, Z0 + 0.335], rot: 0, anchor: [0.42, 0.82, 0.18] },
  dresser: { build: buildDresser, pos: [X0 + 0.25, -1.75], rot: PI / 2, anchor: [0.15, 0.95, 0.2] },
  shelving: { build: buildShelving, pos: [X0 + 0.19, 2.45], rot: PI / 2, anchor: [0, 1.3, 0.2] },
  kitchen: { build: buildKitchen, pos: [2.5, Z0 + 0.31], rot: 0, anchor: [-0.6, 1.05, 0.25] },
  other: { build: buildCoffee, pos: [0.4, 0.8], rot: 0, anchor: [0, 0.55, 0.1] },
};

function buildDecor(scene) {
  const list = [];
  const add = (obj) => { scene.add(obj); list.push(obj); return obj; };

  const rug = new Group();
  Bs(rug, 2.8, 0.012, 1.9, M.rug, 0, 0, 0, 0);
  rug.position.set(0.4, 0, 0.8);
  add(rug);

  for (const z of [-0.75, 1.65]) {
    const n = new Group();
    Bs(n, 0.44, 0.5, 0.4, M.oak, 0, 0.04, 0, 0.008);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) Bs(n, 0.03, 0.04, 0.03, M.oakDark, sx * 0.19, 0, sz * 0.17, 0.005);
    const f = B(n, 0.4, 0.2, 0.02, M.door, 0, 0.4, 0.205, 0.005);
    B(f, 0.1, 0.014, 0.02, M.brass, 0, 0, 0.02, 0.005);
    if (z > 0) tableLamp(n, 0.02, 0.54, -0.02);
    else { Cs(n, 0.04, 0.035, 0.09, M.pot, 0.1, 0.54, 0.05, 16); Bs(n, 0.22, 0.03, 0.16, M.books[5], -0.06, 0.54, -0.04, 0.004); }
    n.position.set(X0 + 0.22, 0, z);
    n.rotation.y = PI / 2;
    add(n);
  }

  add(plant(new Group(), 0, 0, { h: 1.75, potR: 0.21, potH: 0.46, leaves: 38, spread: 0.46 })).position.set(X0 + 0.42, 0, Z0 + 0.38);
  add(snakePlant(new Group(), 0, 0)).position.set(0.75, 0, Z0 + 0.25);
  add(plant(new Group(), 0, 0, { h: 1.05, potR: 0.17, potH: 0.36, leaves: 24, spread: 0.36, pot: M.terracotta })).position.set(3.25, 0, 2.3);

  // обеденная зона у кухни
  const dining = new Group();
  Cs(dining, 0.24, 0.27, 0.03, M.oakDark, 0, 0, 0, 32);
  Cs(dining, 0.045, 0.05, 0.69, M.oakDark, 0, 0.03, 0, 16);
  Cs(dining, 0.46, 0.46, 0.035, M.oak, 0, 0.72, 0, 48);
  Cs(dining, 0.09, 0.07, 0.06, M.pot, 0.05, 0.755, -0.05, 20);
  for (const s of [-1, 1]) {
    const ch = new Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) Bs(ch, 0.035, 0.44, 0.035, M.oak, sx * 0.17, 0, sz * 0.17, 0.006);
    Bs(ch, 0.42, 0.04, 0.42, M.oak, 0, 0.44, 0, 0.012);
    Bs(ch, 0.38, 0.04, 0.38, M.upholstery, 0, 0.48, 0, 0.02);
    for (const sx of [-1, 1]) Bs(ch, 0.035, 0.42, 0.035, M.oak, sx * 0.17, 0.48, -0.19, 0.006);
    Bs(ch, 0.4, 0.12, 0.03, M.oak, 0, 0.76, -0.19, 0.01);
    ch.position.set(s * 0.68, 0, 0);
    ch.rotation.y = -s * PI / 2;
    dining.add(ch);
  }
  dining.position.set(2.6, 0, -0.55);
  add(dining);

  const pouf = new Group();
  Cs(pouf, 0.26, 0.26, 0.38, M.pouf, 0, 0, 0, 32);
  pouf.position.set(2.25, 0, 1.55);
  add(pouf);

  return list;
}

/* ---------------- easing ---------------- */

const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/* ---------------- main ---------------- */

export function createScene({ canvas, stage, hotspotLayer, hotspots, getFocusRect, onPick, onHover, reducedMotion }) {
  makeTextures();
  makeMaterials();

  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.75 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  scene.add(new THREE.HemisphereLight('#ffffff', '#cdbfae', 0.35));
  const sun = new THREE.DirectionalLight('#fff5e9', 2.3);
  sun.position.set(5.5, 9, 6.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  buildRoom(scene);
  const decor = buildDecor(scene);

  // предметы мебели
  const items = {};
  for (const [key, p] of Object.entries(PLACE)) {
    const g = p.build();
    g.name = key;
    g.userData.key = key;
    // детали для анимации сборки
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new Vector3());
    const parts = [];
    g.children.forEach((child, idx) => {
      if (child.isLight) return;
      const pc = new THREE.Box3().setFromObject(child).getCenter(new Vector3());
      const d = pc.sub(c);
      const off = d.lengthSq() < 1e-6 ? new Vector3() : d.clone().multiplyScalar(0.6).add(d.clone().normalize().multiplyScalar(0.32));
      parts.push({ obj: child, idx, base: child.position.clone(), off });
    });
    parts.sort((a, b) => a.off.length() - b.off.length());
    g.position.set(p.pos[0], 0, p.pos[1]);
    g.rotation.y = p.rot;
    scene.add(g);
    items[key] = { group: g, parts, anchor: new Vector3(...p.anchor), anim: null, baseY: 0 };
  }

  // камера: ортографическая изометрия
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const target = new Vector3(0, 1.0, 0);
  const AZ = THREE.MathUtils.degToRad(45), POLAR = THREE.MathUtils.degToRad(58);
  const camDir = new Vector3().setFromSphericalCoords(1, POLAR, AZ);
  camera.position.copy(target).addScaledVector(camDir, 30);
  camera.lookAt(target);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.55;
  controls.minAzimuthAngle = THREE.MathUtils.degToRad(10);
  controls.maxAzimuthAngle = THREE.MathUtils.degToRad(80);
  controls.minPolarAngle = THREE.MathUtils.degToRad(42);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(68);
  if (coarse) {
    controls.minPolarAngle = controls.maxPolarAngle = POLAR;
    canvas.style.touchAction = 'pan-y';
  }
  controls.update();

  // постобработка: свечение вокруг выбранного предмета
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const outline = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
  outline.visibleEdgeColor.set('#ffb84d');
  outline.hiddenEdgeColor.set('#ffb84d');
  outline.edgeStrength = 7;
  outline.edgeGlow = 1.4;
  outline.edgeThickness = 2.2;
  composer.addPass(outline);
  composer.addPass(new OutputPass());

  // вписывание комнаты в свободную область сцены
  let W = 1, H = 1;
  const view = { s: 0.01, px: 0, py: 0 };
  const goal = { s: 0.01, px: 0, py: 0 };
  let fitted = false;
  const roomCorners = [];
  for (const x of [X0 - ROOM.T, -X0]) for (const y of [-0.22, ROOM.H]) for (const z of [Z0 - ROOM.T, -Z0]) roomCorners.push(new Vector3(x, y, z));
  const refCam = camera.clone();

  function fit() {
    W = Math.max(1, stage.clientWidth);
    H = Math.max(1, stage.clientHeight);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(W, H);
    refCam.position.copy(target).addScaledVector(camDir, 30);
    refCam.lookAt(target);
    refCam.updateMatrixWorld();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const v = new Vector3();
    for (const c of roomCorners) {
      v.copy(c).applyMatrix4(refCam.matrixWorldInverse);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    const f = getFocusRect(W, H);
    const m = 0.97;
    const s = Math.max((maxX - minX) / (f.w * m), (maxY - minY) / (f.h * m));
    goal.s = s;
    goal.px = f.x + f.w / 2 - ((minX + maxX) / 2) / s;
    goal.py = f.y + f.h / 2 + ((minY + maxY) / 2) / s;
    if (!fitted) { Object.assign(view, goal); fitted = true; }
  }

  function applyView() {
    view.s += (goal.s - view.s) * 0.12;
    view.px += (goal.px - view.px) * 0.12;
    view.py += (goal.py - view.py) * 0.12;
    camera.left = -view.px * view.s;
    camera.right = (W - view.px) * view.s;
    camera.top = view.py * view.s;
    camera.bottom = -(H - view.py) * view.s;
    camera.updateProjectionMatrix();
  }

  // HTML-точки поверх 3D
  const hsEls = {};
  for (const h of hotspots) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hs';
    el.dataset.key = h.key;
    el.setAttribute('aria-label', `${h.name}, ${h.price}`);
    el.innerHTML = `<span class="hs-dot" aria-hidden="true"></span><span class="hs-tip"><b></b><span></span></span>`;
    el.querySelector('b').textContent = h.name;
    el.querySelector('.hs-tip span').textContent = h.price;
    el.addEventListener('click', () => onPick(h.key));
    el.addEventListener('pointerenter', () => setHover(h.key));
    el.addEventListener('pointerleave', () => setHover(null));
    hotspotLayer.appendChild(el);
    hsEls[h.key] = el;
  }
  const tmp = new Vector3();
  function placeHotspots() {
    for (const [key, el] of Object.entries(hsEls)) {
      const it = items[key];
      tmp.copy(it.anchor);
      it.group.localToWorld(tmp);
      tmp.project(camera);
      const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  // выбор и наведение
  let selected = null, hovered = null;
  // тёплый свет у выбранного предмета
  const selLight = new THREE.PointLight('#ffc070', 0, 3.2, 2);
  scene.add(selLight);

  function setHover(key) {
    if (hovered === key) return;
    if (hovered && hsEls[hovered]) hsEls[hovered].classList.remove('hover');
    hovered = key;
    if (key && hsEls[key]) hsEls[key].classList.add('hover');
    canvas.style.cursor = key ? 'pointer' : '';
    onHover && onHover(key);
  }
  function select(key) {
    if (selected && hsEls[selected]) hsEls[selected].classList.remove('on');
    selected = key && items[key] ? key : null;
    outline.selectedObjects = selected ? [items[selected].group] : [];
    if (selected) {
      hsEls[selected].classList.add('on');
      const it = items[selected];
      selLight.position.copy(it.anchor).add(new Vector3(0, 0.3, 0.9));
      it.group.localToWorld(selLight.position);
      if (!reducedMotion) items[selected].anim = { type: 'pop', t0: clock.getElapsedTime() };
    }
  }
  function assemble(key) {
    const it = items[key];
    if (!it) return;
    it.anim = { type: 'assemble', t0: clock.getElapsedTime() };
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groups = Object.values(items).map((i) => i.group);
  function hitAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(groups, true)[0];
    let o = hit && hit.object;
    while (o && !o.userData.key) o = o.parent;
    return o ? o.userData.key : null;
  }
  let down = null, pendingMove = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
      const key = hitAt(e);
      if (key) onPick(key);
    }
    down = null;
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') pendingMove = e; });
  canvas.addEventListener('pointerleave', () => setHover(null));

  let lastInteract = -10, interacting = false;
  controls.addEventListener('start', () => { interacting = true; stage.classList.add('touched'); });
  controls.addEventListener('end', () => { interacting = false; lastInteract = clock.getElapsedTime(); });

  // анимация появления: мебель «падает» на место
  const drops = [];
  const dropList = [decor[0], items.wardrobe.group, items.kitchen.group, items.bed.group, items.shelving.group, items.dresser.group, items.desk.group, items.other.group, ...decor.slice(1)];
  dropList.forEach((obj, i) => drops.push({ obj, delay: 0.15 + i * 0.085, y0: obj.position.y }));
  let introDone = reducedMotion;
  if (!reducedMotion) drops.forEach((d) => { d.obj.visible = false; });
  else hotspotLayer.classList.add('in');

  function updateDrops(t) {
    if (introDone) return;
    let all = true;
    for (const d of drops) {
      const u = (t - d.delay) / 0.75;
      if (u < 0) { all = false; continue; }
      d.obj.visible = true;
      if (u >= 1) { d.obj.position.y = d.y0; continue; }
      all = false;
      let y;
      if (u < 0.6) y = 2.2 * (1 - (u / 0.6) ** 2);
      else { const k = (u - 0.6) / 0.4; y = 0.07 * Math.sin(k * PI) * (1 - k * 0.4); }
      d.obj.position.y = d.y0 + y;
    }
    if (all) { introDone = true; hotspotLayer.classList.add('in'); onIntroDone && onIntroDone(); }
  }
  let onIntroDone = null;

  function updateParts(t) {
    let busy = false;
    for (const it of Object.values(items)) {
      if (it.anim && it.anim.type === 'assemble') busy = true;
      if (!it.anim) continue;
      const dt = t - it.anim.t0;
      const n = it.parts.length;
      let finished = true;
      it.parts.forEach((p, i) => {
        let a = 0;
        if (it.anim.type === 'pop') {
          const u = dt / 0.5;
          a = u < 1 ? 0.12 * Math.sin(u * PI) : 0;
          if (u < 1) finished = false;
        } else {
          const outEnd = 0.8, hold = 1.9, stagger = 1.3 / n;
          if (dt < outEnd) { a = easeOutCubic(dt / outEnd); finished = false; }
          else {
            const s = hold + i * stagger;
            const u = clamp01((dt - s) / 0.55);
            a = 1 - easeInOutCubic(u);
            if (u < 1) finished = false;
          }
        }
        p.obj.position.copy(p.base).addScaledVector(p.off, a);
      });
      if (finished) it.anim = null;
    }
    hotspotLayer.classList.toggle('busy', busy);
  }

  // цикл отрисовки (пауза, когда сцена не видна)
  const clock = new THREE.Clock();
  let visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { rootMargin: '100px' }).observe(stage);
  const sph = new THREE.Spherical();
  const off = new Vector3();

  // если видеокарта не успевает — снижаем плотность пикселей
  let slow = 0, lastT = 0;
  function adapt(t) {
    const dt = t - lastT;
    lastT = t;
    if (dt > 0 && dt < 0.5 && renderer.getPixelRatio() > 1) {
      slow = dt > 1 / 28 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 90) { renderer.setPixelRatio(1); fit(); slow = 0; }
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { lastT = 0; return; }
    const t = clock.getElapsedTime();
    if (lastT) adapt(t); else lastT = t;
    updateDrops(t);
    updateParts(t);
    if (!reducedMotion && !interacting && t - lastInteract > 2.5) {
      off.copy(camera.position).sub(controls.target);
      sph.setFromVector3(off);
      const az = AZ + 0.08 * Math.sin(t * 0.18);
      sph.theta += (az - sph.theta) * 0.02;
      sph.phi += (POLAR - sph.phi) * 0.02;
      camera.position.copy(controls.target).add(off.setFromSpherical(sph));
    }
    controls.update();
    if (pendingMove) { setHover(hitAt(pendingMove)); pendingMove = null; }
    outline.edgeStrength = 6.5 + 2.5 * Math.sin(t * 2.6);
    selLight.intensity += ((selected ? 1.6 : 0) - selLight.intensity) * 0.08;
    applyView();
    placeHotspots();
    composer.render();
  }

  fit();
  new ResizeObserver(() => fit()).observe(stage);
  frame();

  /* -------- рендер превью предметов в картинки -------- */
  function renderImages(list) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.toneMapping = THREE.NeutralToneMapping;
    r.setClearColor(0x000000, 0);
    const s = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.75;
    const dl = new THREE.DirectionalLight('#fff3e3', 2.0);
    dl.position.set(3, 6, 5);
    s.add(dl, new THREE.HemisphereLight('#ffffff', '#d6cbbb', 0.4));
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    const out = {};
    for (const job of list) {
      const it = items[job.key];
      const clone = it.group.clone(true);
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      clone.visible = true;
      for (const p of it.parts) clone.children[p.idx].position.copy(p.base).addScaledVector(p.off, job.explode || 0);
      s.add(clone);
      const box = new THREE.Box3().setFromObject(clone);
      const ctr = box.getCenter(new Vector3());
      cam.position.copy(ctr).add(new Vector3().setFromSphericalCoords(10, THREE.MathUtils.degToRad(job.polar || 62), THREE.MathUtils.degToRad(job.az || 32)));
      cam.lookAt(ctr);
      cam.updateMatrixWorld();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const v = new Vector3();
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      const w = job.w, h = job.h, pad = job.pad ?? 0.08;
      const sc = Math.max((maxX - minX) / (w * (1 - 2 * pad)), (maxY - minY) / (h * (1 - 2 * pad)));
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      Object.assign(cam, { left: cx - (w / 2) * sc, right: cx + (w / 2) * sc, top: cy + (h / 2) * sc, bottom: cy - (h / 2) * sc });
      cam.updateProjectionMatrix();
      r.setSize(w, h, false);
      r.render(s, cam);
      out[job.id || job.key] = r.domElement.toDataURL('image/png');
      s.remove(clone);
    }
    pm.dispose();
    r.dispose();
    r.forceContextLoss();
    return out;
  }

  return {
    select,
    assemble,
    refit: fit,
    renderImages,
    set onIntroDone(fn) { onIntroDone = fn; if (introDone && fn) fn(); },
    get introDone() { return introDone; },
  };
}
