/* eslint-disable */
// Scroll / WebGL choreography for this page, copied verbatim from retail-daddy-3d/retail-daddy-v2.html.
// The CDN globals (gsap, ScrollTrigger, Lenis, THREE) are now npm imports;
// the code body below is unchanged from the original <script> tags.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export default async function init() {
// Expose the globals exactly as the CDN <script> tags did (some code checks window.Lenis etc.)
Object.assign(window, { gsap, ScrollTrigger, Lenis });

// ---- original <script type="module"> ----
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/* ------------------------------------------------------------------ */
/* Smooth scroll                                                       */
/* ------------------------------------------------------------------ */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new Lenis({ lerp: 0.075 });
  lenis.on('scroll', ScrollTrigger.update);
  window.lenis = lenis;
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); const el = id.length > 1 && document.querySelector(id);
  if (!el) return; e.preventDefault();
  lenis ? lenis.scrollTo(el, { duration: 2 }) : el.scrollIntoView({ behavior: 'smooth' });
}));

await Promise.race([
  Promise.all(['800 40px "Bricolage Grotesque"', '600 20px Inter', '500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"'].map(f => document.fonts.load(f))),
  new Promise(r => setTimeout(r, 2500)),
]);

/* ------------------------------------------------------------------ */
/* Data shared by the on-screen UI and the printed receipt             */
/* ------------------------------------------------------------------ */
const ITEMS = [['Basmati Rice 5kg', 1, 640], ['Sunflower Oil 1L', 2, 310], ['Toor Dal 1kg', 1, 165], ['Tea Powder 500g', 1, 260], ['Sugar 1kg', 2, 96]];
const inr = (n, d = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
function totals(n) {
  const sub = ITEMS.slice(0, n).reduce((a, i) => a + i[2], 0);
  const g = Math.round(sub * 2.5) / 100;           // 2.5% each CGST / SGST
  const raw = sub + 2 * g, total = Math.round(raw);
  return { sub, g, total, ro: total - raw };
}

/* ------------------------------------------------------------------ */
/* Renderer, scene, lights                                             */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(4, 8, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 });
key.shadow.bias = -0.0004;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffa772, 1.6); rim.position.set(-6, 3, -5); scene.add(rim);
const screenGlow = new THREE.PointLight(0xffc9a3, 0, 3.5, 1.6); scene.add(screenGlow);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.22 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// Blueprint grid for the intro
const grid = new THREE.GridHelper(14, 28, 0xff5f1f, 0x8a8273);
grid.material.transparent = true; grid.material.opacity = 0; grid.material.depthWrite = false;
scene.add(grid);

/* ------------------------------------------------------------------ */
/* Intro "blueprint → solid" clipping                                  */
/* ------------------------------------------------------------------ */
const clipSolid = new THREE.Plane(new THREE.Vector3(0, -1, 0), reduce ? 50 : -0.05); // keeps y <= h
const clipWire  = new THREE.Plane(new THREE.Vector3(0, 1, 0), reduce ? -50 : 0.05);  // keeps y >= h
const setClip = h => { clipSolid.constant = h; clipWire.constant = -h; };
const wireMat = new THREE.LineBasicMaterial({ color: 0xff5f1f, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: [clipWire] });
const wires = [];

/* ------------------------------------------------------------------ */
/* Canvas textures                                                     */
/* ------------------------------------------------------------------ */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData = { g, c }; return t;
}
function barcode(g, x, y, w, h, seed = 3) {
  let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  let cx = x; while (cx < x + w) { const bw = [2, 3, 4, 6][r() * 4 | 0]; if (r() > 0.35) g.fillRect(cx, y, bw, h); cx += bw + 2; }
}

// On-screen POS UI (redrawn when the bill changes)
const screenTex = canvasTex(1024, 640, () => {});
function drawScreen(n, mode) {
  const g = screenTex.userData.g;
  g.fillStyle = '#0e1014'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = '#161920'; g.fillRect(0, 0, 1024, 72);
  g.fillStyle = '#ff5f1f'; g.beginPath(); g.roundRect(28, 16, 40, 40, 10); g.fill();
  g.fillStyle = '#1a0d05'; g.font = '800 17px "Bricolage Grotesque"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RD', 48, 37);
  g.textAlign = 'left'; g.fillStyle = '#f5f2eb'; g.font = '700 24px "Bricolage Grotesque"'; g.fillText('Retail Daddy', 82, 37);
  g.textAlign = 'right'; g.fillStyle = '#8a90a0'; g.font = '500 18px Inter'; g.fillText('Counter 1  ·  6:42 PM', 996, 37);

  if (mode === 'boot') {
    g.textAlign = 'center';
    g.fillStyle = '#ff5f1f'; g.beginPath(); g.roundRect(452, 190, 120, 120, 30); g.fill();
    g.fillStyle = '#1a0d05'; g.font = '800 50px "Bricolage Grotesque"'; g.fillText('RD', 512, 252);
    g.fillStyle = '#f5f2eb'; g.font = '800 54px "Bricolage Grotesque"'; g.fillText('Retail Daddy', 512, 380);
    g.fillStyle = '#8a90a0'; g.font = '500 22px Inter'; g.fillText('●  Ready to bill', 512, 432);
    screenTex.needsUpdate = true; return;
  }
  // item list
  g.font = '600 15px Inter'; g.fillStyle = '#6d7383';
  g.textAlign = 'left'; g.fillText('ITEM', 40, 108);
  g.textAlign = 'center'; g.fillText('QTY', 470, 108);
  g.textAlign = 'right'; g.fillText('AMOUNT', 612, 108);
  g.fillStyle = '#23262e'; g.fillRect(28, 126, 596, 2);
  for (let i = 0; i < n; i++) {
    const [name, q, amt] = ITEMS[i], y = 166 + i * 70;
    if (i === n - 1 && mode === 'bill') {
      g.fillStyle = 'rgba(255,95,31,.16)'; g.beginPath(); g.roundRect(24, y - 31, 600, 62, 12); g.fill();
      g.fillStyle = '#ff5f1f'; g.fillRect(24, y - 31, 5, 62);
    }
    g.fillStyle = '#f5f2eb'; g.font = '500 24px Inter'; g.textAlign = 'left'; g.fillText(name, 42, y);
    g.fillStyle = '#9aa0ae'; g.textAlign = 'center'; g.fillText('×' + q, 470, y);
    g.fillStyle = '#f5f2eb'; g.textAlign = 'right'; g.fillText('₹' + inr(amt), 612, y);
  }
  if (n < ITEMS.length && mode === 'bill') {
    const y = 166 + n * 70;
    g.setLineDash([8, 8]); g.strokeStyle = '#3a3e48'; g.lineWidth = 2; g.beginPath(); g.roundRect(24, y - 31, 600, 62, 12); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#6d7383'; g.textAlign = 'left'; g.font = '500 21px Inter'; g.fillText('⌕  Scan or search an item…', 44, y);
  }
  // totals card
  const T = totals(n);
  g.fillStyle = '#171a21'; g.beginPath(); g.roundRect(650, 96, 350, 520, 22); g.fill();
  g.textAlign = 'left'; g.fillStyle = '#8a90a0'; g.font = '600 15px Inter'; g.fillText('TOTAL', 678, 138);
  g.fillStyle = '#ffffff'; g.font = '800 66px "Bricolage Grotesque"'; g.fillText('₹' + T.total.toLocaleString('en-IN'), 674, 200);
  g.fillStyle = '#8a90a0'; g.font = '500 17px Inter'; g.fillText('incl. GST ₹' + inr(2 * T.g), 678, 250);
  [['Subtotal', T.sub], ['CGST 2.5%', T.g], ['SGST 2.5%', T.g]].forEach(([l, v], i) => {
    const y = 300 + i * 36; g.textAlign = 'left'; g.fillStyle = '#9aa0ae'; g.fillText(l, 678, y);
    g.textAlign = 'right'; g.fillStyle = '#e8e4dc'; g.fillText('₹' + inr(v), 974, y);
  });
  const btns = [['UPI', 678], ['Card', 784], ['Cash', 890]];
  btns.forEach(([l, x], i) => {
    g.beginPath(); g.roundRect(x, 418, 94, 58, 14);
    if (i === 0) { g.fillStyle = '#ff5f1f'; g.fill(); g.fillStyle = '#1a0d05'; }
    else { g.strokeStyle = '#3a3e48'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#e8e4dc'; }
    g.font = '600 19px Inter'; g.textAlign = 'center'; g.fillText(l, x + 47, 448);
  });
  g.textAlign = 'left'; g.font = '600 19px Inter';
  if (mode === 'bill') { g.fillStyle = '#8a90a0'; g.fillText('●  Billing…', 678, 560); }
  if (mode === 'print') { g.fillStyle = '#ffb36b'; g.fillText('⎙  Paid via UPI · printing', 678, 560); }
  if (mode === 'sent') { g.fillStyle = '#36e2a0'; g.fillText('✓  Sent on WhatsApp', 678, 560); }
  screenTex.needsUpdate = true;
}
drawScreen(0, 'boot');

// Printed receipt (tip of the paper = top of the texture)
const receiptTex = canvasTex(512, 1640, (g, w, h) => {
  g.fillStyle = '#f8f5ef'; g.fillRect(0, 0, w, h);
  const ink = '#1b1b1f', dash = y => { g.setLineDash([10, 8]); g.strokeStyle = '#9b978f'; g.lineWidth = 2; g.beginPath(); g.moveTo(26, y); g.lineTo(486, y); g.stroke(); g.setLineDash([]); };
  g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.font = '700 34px "JetBrains Mono"'; g.fillText('YOUR STORE NAME', 256, 74);
  g.font = '500 19px "JetBrains Mono"'; g.fillStyle = '#55524c';
  g.fillText('GSTIN: 32XXXXXXXXXXXXX', 256, 116); g.fillText('Address line · Phone', 256, 144);
  dash(182);
  g.textAlign = 'left'; g.fillText('Bill: A-1042', 30, 214); g.textAlign = 'right'; g.fillText('10/12/2026 18:42', 482, 214);
  dash(246);
  g.fillStyle = '#55524c'; g.font = '700 18px "JetBrains Mono"';
  g.textAlign = 'left'; g.fillText('ITEM', 30, 282); g.textAlign = 'center'; g.fillText('QTY', 352, 282); g.textAlign = 'right'; g.fillText('AMT', 482, 282);
  g.font = '500 22px "JetBrains Mono"'; g.fillStyle = ink;
  ITEMS.forEach(([n, q, a], i) => { const y = 332 + i * 50;
    g.textAlign = 'left'; g.fillText(n, 30, y); g.textAlign = 'center'; g.fillText(String(q), 352, y); g.textAlign = 'right'; g.fillText(inr(a), 482, y); });
  dash(590);
  const T = totals(ITEMS.length);
  [['Subtotal', inr(T.sub)], ['CGST 2.5%', inr(T.g)], ['SGST 2.5%', inr(T.g)], ['Round off', (T.ro < 0 ? '-' : '+') + Math.abs(T.ro).toFixed(2)]]
    .forEach(([l, v], i) => { const y = 628 + i * 40; g.textAlign = 'left'; g.fillText(l, 30, y); g.textAlign = 'right'; g.fillText(v, 482, y); });
  dash(800);
  g.font = '700 44px "JetBrains Mono"'; g.textAlign = 'left'; g.fillText('TOTAL', 30, 852); g.textAlign = 'right'; g.fillText('₹' + T.total.toLocaleString('en-IN'), 482, 852);
  dash(904);
  g.save(); g.translate(256, 976); g.rotate(-0.08); g.strokeStyle = '#13a066'; g.fillStyle = '#13a066'; g.lineWidth = 5;
  g.beginPath(); g.roundRect(-130, -38, 260, 76, 12); g.stroke(); g.font = '700 34px "JetBrains Mono"'; g.textAlign = 'center'; g.fillText('PAID · UPI', 0, 2); g.restore();
  g.fillStyle = ink; g.font = '500 21px "JetBrains Mono"'; g.textAlign = 'center';
  g.fillText('Loyalty points earned: +15', 256, 1066);
  barcode(g, 70, 1110, 372, 120, 11);
  g.font = '500 18px "JetBrains Mono"'; g.fillText('A1042 2026 1210 1842', 256, 1256);
  g.font = '700 24px "JetBrains Mono"'; g.fillText('THANK YOU · VISIT AGAIN', 256, 1322);
  dash(1372);
  g.fillStyle = '#55524c'; g.font = '500 18px "JetBrains Mono"'; g.fillText('billed with', 256, 1418);
  g.fillStyle = '#ff5f1f'; g.font = '800 44px "Bricolage Grotesque"'; g.fillText('Retail Daddy', 256, 1466);
  g.fillStyle = '#55524c'; g.font = '500 18px "JetBrains Mono"'; g.fillText('sample bill · for illustration', 256, 1520);
});

const productTex = canvasTex(512, 768, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f6b46'); gr.addColorStop(1, '#0d3a26');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e9c46a'; g.lineWidth = 6; g.strokeRect(24, 24, w - 48, h - 48);
  g.fillStyle = '#e9c46a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '500 30px "JetBrains Mono"'; g.fillText('MORNING', 256, 140);
  g.font = '800 150px "Bricolage Grotesque"'; g.fillText('CHAI', 256, 250);
  g.font = '600 30px Inter'; g.fillStyle = '#f5ecd6'; g.fillText('PREMIUM TEA POWDER', 256, 350);
  g.font = '800 60px "Bricolage Grotesque"'; g.fillText('500 g', 256, 430);
  g.fillStyle = '#fff'; g.fillRect(126, 540, 260, 160); g.fillStyle = '#111'; barcode(g, 140, 556, 232, 110, 5);
  g.font = '500 16px "JetBrains Mono"'; g.fillText('8 901234 567890', 256, 684);
});

const logoTex = canvasTex(512, 128, g => {
  g.fillStyle = '#ff5f1f'; g.beginPath(); g.roundRect(8, 24, 80, 80, 20); g.fill();
  g.fillStyle = '#1a0d05'; g.font = '800 34px "Bricolage Grotesque"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RD', 48, 66);
  g.fillStyle = '#d9d4ca'; g.textAlign = 'left'; g.font = '800 52px "Bricolage Grotesque"'; g.fillText('Retail Daddy', 108, 66);
});

/* ------------------------------------------------------------------ */
/* The billing counter (procedural model)                              */
/* ------------------------------------------------------------------ */
const clip = { clippingPlanes: [clipSolid] };
const MAT = {
  body:   new THREE.MeshPhysicalMaterial({ color: 0x1c1d21, roughness: 0.36, metalness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.2, ...clip }),
  body2:  new THREE.MeshPhysicalMaterial({ color: 0x2b2c32, roughness: 0.5, metalness: 0.15, clearcoat: 0.4, ...clip }),
  gloss:  new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.06, metalness: 0.1, clearcoat: 1, ...clip }),
  metal:  new THREE.MeshPhysicalMaterial({ color: 0xc7c9cf, roughness: 0.25, metalness: 1, ...clip }),
  accent: new THREE.MeshStandardMaterial({ color: 0xff5f1f, emissive: 0xff5f1f, emissiveIntensity: 1.6, ...clip }),
  paper:  new THREE.MeshStandardMaterial({ color: 0xf5f1e9, roughness: 0.85, ...clip }),
  glass:  new THREE.MeshPhysicalMaterial({ color: 0x150405, roughness: 0.05, emissive: 0xff1a1a, emissiveIntensity: 0.15, clearcoat: 1, ...clip }),
  display:new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false, ...clip }),
  logo:   new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, toneMapped: false, ...clip }),
};
const rbox = (w, h, d, r = 0.08, s = 5) => new RoundedBoxGeometry(w, h, d, s, r);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function part(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], wireGeo = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  if (wireGeo) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(wireGeo, 25), wireMat); l.userData.wire = true; m.add(l); wires.push(l); }
  return m;
}
const anchor = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };

const machine = new THREE.Group(); scene.add(machine);
const parts = {};
// base
parts.base = new THREE.Group(); machine.add(parts.base);
part(parts.base, rbox(2.4, 0.42, 2.0, 0.16), MAT.body, [0, 0.21, 0], [0, 0, 0], box(2.4, 0.42, 2.0));
part(parts.base, box(1.9, 0.026, 0.02), MAT.accent, [0, 0.1, 1.003]);
const logo = part(parts.base, new THREE.PlaneGeometry(0.78, 0.195), MAT.logo, [-0.62, 0.4215, 0.66], [-Math.PI / 2, 0, 0]);
logo.castShadow = false;
// scanner window on the deck
parts.scanner = new THREE.Group(); parts.scanner.position.set(0.72, 0.42, 0.64); machine.add(parts.scanner);
part(parts.scanner, rbox(0.6, 0.03, 0.36, 0.012, 2), MAT.body2, [0, 0.004, 0], [0, 0, 0], box(0.6, 0.03, 0.36));
const scanGlass = part(parts.scanner, rbox(0.5, 0.02, 0.27, 0.01, 2), MAT.glass, [0, 0.014, 0]);
// printer block
parts.printer = new THREE.Group(); parts.printer.position.set(0, 0.42, -0.6); machine.add(parts.printer);
part(parts.printer, rbox(2.4, 0.6, 0.8, 0.12), MAT.body2, [0, 0.3, 0], [0, 0, 0], box(2.4, 0.6, 0.8));
part(parts.printer, box(1.5, 0.012, 0.05), MAT.gloss, [0, 0.601, 0]);
part(parts.printer, box(1.52, 0.022, 0.024), MAT.metal, [0, 0.607, 0.045]);
part(parts.printer, box(0.12, 0.03, 0.12), MAT.accent, [0.98, 0.6, 0.22]);
parts.roll = new THREE.Group(); parts.roll.position.set(0, 0.3, 0); parts.printer.add(parts.roll);
part(parts.roll, new THREE.CylinderGeometry(0.26, 0.26, 1.4, 40), MAT.paper, [0, 0, 0], [0, 0, Math.PI / 2], new THREE.CylinderGeometry(0.26, 0.26, 1.4, 20));
part(parts.roll, new THREE.CylinderGeometry(0.07, 0.07, 1.46, 20), MAT.metal, [0, 0, 0], [0, 0, Math.PI / 2]);
// screen on a hinge, leaning back
parts.screen = new THREE.Group(); parts.screen.position.set(0, 0.42, 0.25); parts.screen.rotation.x = -0.35; machine.add(parts.screen);
part(parts.screen, new THREE.CylinderGeometry(0.075, 0.075, 1.1, 24), MAT.metal, [0, 0.02, -0.02], [0, 0, Math.PI / 2]);
part(parts.screen, rbox(2.3, 1.5, 0.09, 0.05, 4), MAT.gloss, [0, 0.79, 0], [0, 0, 0], box(2.3, 1.5, 0.09));
part(parts.screen, rbox(2.0, 1.25, 0.06, 0.03, 3), MAT.body, [0, 0.79, -0.06]);
const display = part(parts.screen, new THREE.PlaneGeometry(2.14, 1.34), MAT.display, [0, 0.79, 0.0465]);
display.castShadow = false;

// anchors for the exploded-view labels
const hotAnchors = [
  anchor(parts.screen, 1.15, 1.45, 0.05),
  anchor(parts.scanner, 0.3, 0.02, 0.18),
  anchor(parts.printer, -1.2, 0.55, 0.2),
  anchor(parts.roll, -0.72, 0.26, 0),
  anchor(parts.base, -1.2, 0.2, 1.0),
];
const baseLocal = {};
for (const k of ['base', 'scanner', 'printer', 'roll', 'screen']) baseLocal[k] = parts[k].position.clone();
const EXPLODE = {
  base:    new THREE.Vector3(0, -0.15, 0.1),
  scanner: new THREE.Vector3(0.35, 0.65, 0.75),
  printer: new THREE.Vector3(0, 0.55, -1.15),
  roll:    new THREE.Vector3(0, 1.05, -0.15),
  screen:  new THREE.Vector3(0, 1.35, 0.55),
};

// scanning beam
const beamGeo = new THREE.BufferGeometry();
beamGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, -0.26, 0.6, 0, 0.26, 0.6, 0], 3));
beamGeo.setIndex([0, 1, 2, 1, 3, 2]);
const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0, 0.03, 0); parts.scanner.add(beam);

// product that gets scanned
const sideMat = new THREE.MeshStandardMaterial({ color: 0x16573a, roughness: 0.55 });
const faceMat = new THREE.MeshStandardMaterial({ map: productTex, roughness: 0.45 });
const product = new THREE.Mesh(box(0.5, 0.75, 0.3), [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
product.castShadow = true; product.visible = false; machine.add(product);

// receipt paper (deformed along a curling path every frame)
const RL = 4.1, RW = 1.25, RSEG = 180;
const rGeo = new THREE.PlaneGeometry(RW, RL, 1, RSEG);
const rPos = rGeo.attributes.position;
const rU = new Float32Array(rPos.count), rX = new Float32Array(rPos.count);
for (let i = 0; i < rPos.count; i++) { rU[i] = RL / 2 - rPos.getY(i); rX[i] = rPos.getX(i); }
const receiptMat = new THREE.MeshStandardMaterial({ map: receiptTex, roughness: 0.9, side: THREE.DoubleSide, transparent: true });
const receipt = new THREE.Mesh(rGeo, receiptMat); receipt.castShadow = true; receipt.visible = false; receipt.frustumCulled = false;
machine.add(receipt);
const SLOT = { y: 1.03, z: -0.6 }, H0 = 1.15, R = 0.55, A = 2.25;
function paperPoint(d, t) {
  if (d <= H0) return [SLOT.y + d, SLOT.z];
  // curls backwards (away from the viewer) so the printed side stays readable from the front
  if (d <= H0 + R * A) { const a = (d - H0) / R; return [SLOT.y + H0 + R * Math.sin(a), SLOT.z - R * (1 - Math.cos(a))]; }
  const e = d - H0 - R * A, yA = SLOT.y + H0 + R * Math.sin(A), zA = SLOT.z - R * (1 - Math.cos(A));
  return [yA + Math.cos(A) * e, zA - Math.sin(A) * e];
}
function updateReceipt(print, t) {
  const P = print * RL;
  for (let i = 0; i < rPos.count; i++) {
    const d = P - rU[i];
    if (d < 0) { rPos.setXYZ(i, rX[i], SLOT.y - 0.06, SLOT.z); continue; }
    const [y, z] = paperPoint(d, t);
    const flutter = Math.sin(d * 2.6 - t * 2.2) * 0.035 * Math.min(1, d / 2);
    rPos.setXYZ(i, rX[i] * (1 - 0.02 * Math.min(1, d)), y, z + flutter);
  }
  rPos.needsUpdate = true; rGeo.computeVertexNormals();
}

/* ------------------------------------------------------------------ */
/* Clones for the "scale" chapter (built after the intro)              */
/* ------------------------------------------------------------------ */
const cloneGroups = [];
function buildClones() {
  const proto = new THREE.Group();
  for (const k of ['base', 'scanner', 'printer', 'screen']) proto.add(parts[k].clone(true));
  proto.traverse(o => { if (o.userData.wire) o.visible = false; });
  const make = (n, cols, scale, cx) => {
    const g = new THREE.Group(); g.position.x = cx; scene.add(g);
    const items = [];
    for (let i = 0; i < n; i++) {
      const c = proto.clone(true); const col = i % cols, row = Math.floor(i / cols);
      c.position.set((col - (cols - 1) / 2) * 2.6 * scale, 0, (row - (Math.ceil(n / cols) - 1) / 2) * 2.4 * scale);
      c.userData.s = scale; c.scale.setScalar(0.0001); c.rotation.y = -0.3; g.add(c); items.push(c);
    }
    cloneGroups.push(items);
  };
  make(3, 3, 0.5, 0);
  make(6, 3, 0.36, 4.9);
}

/* ------------------------------------------------------------------ */
/* Scroll-driven state                                                 */
/* ------------------------------------------------------------------ */
const S = { cx: 5.0, cy: 3.1, cz: 7.8, lx: 0, ly: 0.55, lz: 0, rot: -0.5,
            screenOn: 0, items: 0, scan: 0, print: 0, tear: 0, explode: 0, clones: 0 };
const intro = { k: reduce ? 1 : 0 };
const root = document.documentElement;
const words = Object.fromEntries([...document.querySelectorAll('.bw')].map(el => [el.dataset.w, el]));

const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' },
  scrollTrigger: { trigger: '.story', start: 'top top', end: 'bottom bottom', scrub: 0.9 } });
tl.set({}, {}, 10.5);                         // 1 unit = 100vh of scroll
const word = (w, a, b) => { tl.fromTo(words[w], { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out' }, a)
                               .to(words[w], { opacity: 0, scale: 0.92, duration: 0.3, ease: 'power2.in' }, b); };
const theme = (t, bg, fg, hl) => tl.to(root, { '--bg': bg, '--fg': fg, '--hl': hl, duration: 0.45, ease: 'none' }, t);

// 0 → 1 : hero → screen boots
tl.fromTo(words.hero, { opacity: 1, scale: 1 }, { opacity: 0, scale: 0.9, duration: 0.4, immediateRender: false }, 0.05);
tl.to(S, { cx: -0.8, cy: 2.75, cz: 5.2, lx: -0.8, ly: 1.0, lz: 0, rot: 0, duration: 1 }, 0);
tl.to(S, { screenOn: 1, duration: 0.35 }, 0.55);
theme(0.45, '#111113', '#f0ebe2', '#ff5f1f');
word('tap', 0.9, 2.2);
tl.to(S, { items: 3.001, duration: 1.2, ease: 'none' }, 1.1);
// 2.5 → 4 : scan
tl.to(S, { cx: 2.7, cy: 1.75, cz: 4.6, lx: -0.55, ly: 0.9, lz: 0.35, rot: -0.28, duration: 1 }, 2.15);
word('beep', 2.6, 3.75);
tl.to(S, { scan: 1, duration: 1.4, ease: 'none' }, 2.6);
tl.to(S, { items: 4.001, duration: 0.02 }, 3.3);
tl.to(S, { items: 5.001, duration: 0.02 }, 3.85);
// 4 → 6 : print
theme(3.85, '#ff5f1f', '#121214', '#121214');
tl.to(S, { cx: 2.4, cy: 3.6, cz: 6.6, lx: 1.2, ly: 1.75, lz: 0, rot: 0.2, duration: 1 }, 3.9);
word('gst', 4.2, 5.75);
tl.to(S, { print: 1, duration: 1.8, ease: 'none' }, 4.3);
tl.to(S, { cx: 2.0, cy: 5.0, cz: 5.6, ly: 2.0, lz: -0.6, duration: 1.2 }, 5.0);
// 6 → 7 : tear & send
tl.to(S, { cx: 0.6, cy: 3.1, cz: 6.6, lx: 0, ly: 1.7, lz: 0.3, rot: 0.05, duration: 0.6 }, 5.95);
word('sent', 6.15, 6.8);
tl.to(S, { tear: 1, duration: 0.85, ease: 'power2.in' }, 6.15);
// 7 → 9.5 : exploded view
theme(6.8, '#ece5d8', '#121214', '#ff5f1f');
tl.to(S, { cx: 5.0, cy: 4.9, cz: 9.4, lx: -1.45, ly: 1.75, lz: 0, rot: -0.55, duration: 1 }, 6.85);
tl.to(S, { explode: 1, duration: 1, ease: 'power3.inOut' }, 7.3);
tl.to(S, { rot: 0.35, duration: 1.7, ease: 'none' }, 7.9);
tl.to(S, { explode: 0, duration: 0.7 }, 9.0);
// 9.5 → 10.5 : scale up to many counters
theme(9.1, '#111113', '#f0ebe2', '#ff5f1f');
tl.to(S, { cx: 0, cy: 5.6, cz: 16.5, lx: 0, ly: 0.7, lz: 0, rot: -0.3, duration: 1 }, 9.1);
tl.to(S, { clones: 1, duration: 0.8, ease: 'none' }, 9.45);
word('scale', 9.3, 10.6);

// Wrap each word of a heading in a mask so it can rise into view
function splitWords(el) {
  const out = [];
  if (!el) return out;
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(' '); return; }
        const m = document.createElement('span'); m.className = 'wm';
        const w = document.createElement('span'); w.className = 'wi'; w.textContent = part;
        m.append(w); frag.append(m); out.push(w);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
  });
  walk(el);
  return out;
}

// chapter copy: kicker slides, words rise, body fades — then the whole panel leaves
document.querySelectorAll('.story .ch:not(.hero)').forEach(sec => {
  const p = sec.querySelector('.panel');
  const words = splitWords(p.querySelector('h2'));
  gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 70%', end: 'bottom 15%', scrub: true } })
    .fromTo(p, { opacity: 0 }, { opacity: 1, duration: 0.04 })
    .from(p.querySelector('.kicker'), { x: -40, opacity: 0, duration: 0.12, ease: 'power3.out' }, 0)
    .from(words, { yPercent: 115, rotate: 6, stagger: 0.012, duration: 0.14, ease: 'power3.out' }, 0.02)
    .from(p.querySelectorAll('p:not(.kicker), small'), { y: 30, opacity: 0, duration: 0.12, ease: 'power2.out' }, 0.08)
    .to(p, { opacity: 1, duration: 0.5 })
    .to(p, { opacity: 0, y: -50, duration: 0.18, ease: 'power2.in' });
});
gsap.to('.hero', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 35%', scrub: true } });

// chapter rail
const rail = document.querySelector('.rail'), railLinks = [...rail.querySelectorAll('a')];
const marks = [0, 0.7, 2.2, 3.7, 5.7, 6.7, 9.2];
ScrollTrigger.create({ trigger: '.story', start: 'top top', end: 'bottom bottom',
  onUpdate: s => { const t = s.progress * 10.5; let i = 0; marks.forEach((m, j) => { if (t >= m) i = j; });
                   railLinks.forEach((a, j) => a.classList.toggle('on', j === i)); },
  onLeave: () => rail.classList.add('off'), onEnterBack: () => rail.classList.remove('off') });

// stop rendering the 3D scene while the story is off screen
let storyOn = true;
ScrollTrigger.create({ trigger: '.story', start: 'top bottom', end: 'bottom top', onToggle: s => { storyOn = s.isActive; } });

/* ------------------------------------------------------------------ */
/* Intro: blueprint draws, then the solid model "prints" upward        */
/* ------------------------------------------------------------------ */
const bootEl = document.querySelector('.boot'), bootN = bootEl.querySelector('.boot-n');
function heroIn() {
  gsap.set('.hero h1 .ln > span', { y: 0, yPercent: 115 });
  gsap.set(['.hero-side', '.hero-note', '.nav'], { opacity: 0, y: 24 });
  root.classList.remove('pre');
  gsap.to('.hero h1 .ln > span', { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.1 });
  gsap.to(['.hero-side', '.hero-note', '.nav'], { y: 0, opacity: 1, duration: 1, ease: 'power3.out', stagger: 0.08, delay: 0.3 });
  gsap.fromTo('.bw-in', { opacity: 0, scale: 1.15 }, { opacity: 1, scale: 1, duration: 1.6, ease: 'expo.out' });
}
if (reduce) { wires.forEach(w => w.visible = false); bootEl.remove(); gsap.set('.bw-in', { opacity: 1 }); root.classList.remove('pre'); }
else {
  const clipState = { h: -0.05 };
  gsap.timeline({ delay: 0.2 })
    .to(wireMat, { opacity: 0.95, duration: 1 }, 0)
    .to(grid.material, { opacity: 0.45, duration: 1 }, 0)
    .to(intro, { k: 0.55, duration: 1.4, ease: 'power2.out' }, 0)
    .to(clipState, { h: 2.6, duration: 2, ease: 'power2.inOut',
        onUpdate: () => { setClip(clipState.h); bootN.textContent = String(Math.round(Math.min(1, Math.max(0, clipState.h / 2.6)) * 100)).padStart(3, '0'); } }, 0.9)
    .to(intro, { k: 1, duration: 2.2, ease: 'power3.inOut' }, 0.9)
    .to(wireMat, { opacity: 0, duration: 0.8 }, 2.5)
    .to(grid.material, { opacity: 0, duration: 0.8 }, 2.5)
    .to(bootEl, { opacity: 0, y: 10, duration: 0.5 }, 2.6)
    .add(heroIn, 2.3)
    .call(() => { setClip(60); wires.forEach(w => w.visible = false); grid.visible = false; bootEl.remove(); buildClones(); });
}
if (reduce) buildClones();

/* ------------------------------------------------------------------ */
/* Render loop                                                         */
/* ------------------------------------------------------------------ */
const hots = [...document.querySelectorAll('.hot')], sizes = [...document.querySelectorAll('.size')];
const sizeAnchors = [new THREE.Vector3(-4.9, -0.25, 1.6), new THREE.Vector3(0, -0.25, 1.6), new THREE.Vector3(4.9, -0.25, 1.6)];
const camPos = new THREE.Vector3(S.cx, S.cy + 2, S.cz + 4), camLook = new THREE.Vector3(S.lx, S.ly, S.lz);
const tPos = new THREE.Vector3(), tLook = new THREE.Vector3(), v = new THREE.Vector3();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let W = 0, Hh = 0, portrait = false, distK = 1, side = 1;
function resize() {
  W = innerWidth; Hh = innerHeight;
  renderer.setSize(W, Hh, false);
  camera.aspect = W / Hh; portrait = camera.aspect < 1;
  camera.fov = portrait ? 40 : 30; camera.updateProjectionMatrix();
  distK = Math.max(1, Math.pow(1.55 / camera.aspect, 0.8)); side = portrait ? 0.1 : 1;
}
resize(); addEventListener('resize', resize);

let screenKey = '', last = performance.now(), time = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now; time += dt;
  if (!storyOn) { requestAnimationFrame(frame); return; }
  const k = reduce ? 1 : 1 - Math.exp(-dt * 4);

  // camera with inertia (target = scroll state + intro dolly + mouse parallax)
  tLook.set(S.lx * side, S.ly, S.lz);
  tPos.set(S.cx * side, S.cy, S.cz).sub(tLook).multiplyScalar(distK * (1 + (1 - intro.k) * 0.9)).add(tLook);
  tPos.y += (1 - intro.k) * 2.2;
  mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
  tPos.x += mouse.sx * 0.6; tPos.y -= mouse.sy * 0.35;
  camPos.lerp(tPos, k); camLook.lerp(tLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);

  // machine pose
  const idle = reduce ? 0 : Math.sin(time * 0.45) * 0.04;
  machine.rotation.y += (S.rot + idle - machine.rotation.y) * k;
  const cl = smooth(0, 0.6, S.clones);
  machine.position.x = -4.9 * cl;

  // exploded view
  const ex = smooth(0, 1, S.explode);
  for (const p of ['base', 'scanner', 'printer', 'roll', 'screen']) parts[p].position.copy(baseLocal[p]).addScaledVector(EXPLODE[p], ex);
  parts.screen.rotation.x = -0.35 + ex * 0.25;
  parts.roll.rotation.x = ex * time * 0.6;

  // screen
  const on = S.screenOn;
  MAT.display.color.setScalar(0.03 + 0.97 * on);
  v.set(0, 0.79, 0.6); parts.screen.localToWorld(v); screenGlow.position.copy(v); screenGlow.intensity = on * 2.2;
  const n = Math.floor(S.items);
  const mode = on < 0.5 || n === 0 ? 'boot' : S.tear > 0.25 ? 'sent' : S.print > 0.01 ? 'print' : 'bill';
  const keyNow = n + mode;
  if (keyNow !== screenKey) { screenKey = keyNow; drawScreen(n, mode); }

  // product + scanner beam
  const s = S.scan;
  product.visible = s > 0.001 && s < 0.999;
  if (product.visible) {
    const hover = new THREE.Vector3(0.72, 0.99 + Math.sin(time * 3) * 0.015, 0.64);
    if (s < 0.38) { const t = smooth(0, 0.38, s); product.position.set(3.6, 2.7, 1.4).lerp(hover, t); product.rotation.set((1 - t) * 0.9, (1 - t) * -2.2, (1 - t) * 0.4); }
    else if (s < 0.64) { product.position.copy(hover); product.rotation.set(0, -0.15, 0); }
    else { const t = smooth(0.64, 1, s); product.position.copy(hover).lerp(new THREE.Vector3(-3.8, 2.6, 0.6), t); product.rotation.set(t * 0.6, -0.15 + t * 2.4, t * -0.5); }
  }
  const b = smooth(0.38, 0.44, s) * (1 - smooth(0.58, 0.64, s));
  beamMat.opacity = b * (0.45 + Math.sin(time * 40) * 0.1);
  MAT.glass.emissiveIntensity = 0.15 + b * 3;

  // receipt
  receipt.visible = S.print > 0.001 && S.tear < 0.999;
  if (receipt.visible) {
    updateReceipt(S.print, time);
    const t = S.tear;
    receipt.position.set(0, t * 1.4, t * 7.5);
    receipt.rotation.set(-t * 0.9, t * 0.5, t * 0.35);
    receiptMat.opacity = 1 - smooth(0.6, 1, t);
  }

  // clones for scale chapter
  cloneGroups.forEach((items, gi) => items.forEach((c, i) => {
    const t = smooth(0.15 + gi * 0.25 + i * 0.03, 0.45 + gi * 0.25 + i * 0.03, S.clones);
    c.scale.setScalar(Math.max(0.0001, t * c.userData.s));
    c.visible = t > 0.001;
  }));

  // 3D-anchored HTML labels
  const hotO = smooth(0.55, 0.95, S.explode);
  v.set(0, 1, 0); machine.localToWorld(v); v.project(camera);
  const midX = (v.x + 1) / 2 * W;
  hotAnchors.forEach((a, i) => {
    a.getWorldPosition(v); v.project(camera);
    const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * Hh;
    hots[i].style.transform = `translate(${x}px,${y}px)`;
    hots[i].style.opacity = hotO;
    hots[i].classList.toggle('flip', x < midX);   // labels point away from the machine's centre
  });
  sizeAnchors.forEach((p, i) => {
    v.copy(p).project(camera);
    sizes[i].style.left = ((v.x + 1) / 2 * W) + 'px'; sizes[i].style.top = ((1 - v.y) / 2 * Hh) + 'px';
    sizes[i].style.opacity = smooth(0.35 + i * 0.22, 0.6 + i * 0.22, S.clones);
  });

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ------------------------------------------------------------------ */
/* Reports dashboard (pinned)                                          */
/* ------------------------------------------------------------------ */
const enIN = n => Math.round(n).toLocaleString('en-IN');
{
  const words = splitWords(document.querySelector('.reports h2'));
  const rtl = gsap.timeline({ defaults: { ease: 'power2.out' },
    scrollTrigger: { trigger: '.reports', start: 'top top', end: '+=200%', pin: true, scrub: 0.8 } });
  rtl.from(words, { yPercent: 115, rotate: 6, stagger: 0.04, duration: 0.3 }, 0)
     .from(['.reports .eyebrow', '.reports .lead'], { y: 30, opacity: 0, stagger: 0.05, duration: 0.3 }, 0.1)
     .fromTo('.dash', { rotateX: 30, rotateY: -22, scale: 0.78, y: 90, opacity: 0 },
                      { rotateX: 0, rotateY: 0, scale: 1, y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' }, 0)
     .from('.kpi', { y: 40, opacity: 0, stagger: 0.08, duration: 0.35 }, 0.5);
  document.querySelectorAll('.kpi b[data-to]').forEach(b => {
    const o = { v: 0 }, to = +b.dataset.to, pre = b.dataset.pre || '';
    rtl.to(o, { v: to, duration: 0.7, ease: 'power1.out', onUpdate: () => { b.textContent = pre + enIN(o.v); } }, 0.6);
  });
  rtl.from('.bar', { scaleY: 0, stagger: 0.06, duration: 0.45, ease: 'back.out(1.4)' }, 1.0)
     .fromTo('.line path', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, ease: 'none' }, 1.25)
     .fromTo('.ring', { '--p': 0, rotate: -120 }, { '--p': 1, rotate: 0, duration: 0.7 }, 1.3)
     .from('.top-row', { opacity: 0, x: -20, stagger: 0.08, duration: 0.3 }, 1.6)
     .from('.top-row i', { scaleX: 0, stagger: 0.08, duration: 0.45 }, 1.7);
  gsap.utils.toArray('.r-list li').forEach((li, i) => rtl.to(li, { opacity: 1, duration: 0.2 }, 0.9 + i * 0.35));
  rtl.to({}, { duration: 0.4 });
}

/* ------------------------------------------------------------------ */
/* Loyalty card deck (pinned): rise → fan out → flip to udhaar         */
/* ------------------------------------------------------------------ */
{
  const words = splitWords(document.querySelector('.loyal h2'));
  const cards = gsap.utils.toArray('.lcard');
  cards.forEach((c, i) => { c.style.zIndex = 10 - Math.abs(i - 2); });
  const fan = () => Math.min(175, innerWidth / 6.2);
  const ptsEl = document.querySelector('.pts'), pts = { v: 0 };
  const ltl = gsap.timeline({ scrollTrigger: { trigger: '.loyal', start: 'top top', end: '+=220%', pin: true, scrub: 0.8, invalidateOnRefresh: true } });
  ltl.from(words, { yPercent: 115, rotate: 6, stagger: 0.04, duration: 0.3, ease: 'power3.out' }, 0)
     .from(['.loyal .eyebrow', '.loyal .lead', '.pts-line'], { y: 30, opacity: 0, stagger: 0.05, duration: 0.3 }, 0.1)
     .fromTo(cards, { y: i => 300 + i * 30, rotateX: 70, opacity: 0, scale: 0.85 },
                    { y: i => i * -5, rotateX: 0, opacity: 1, scale: 1, stagger: 0.06, duration: 0.5, ease: 'power3.out' }, 0.1)
     .to(cards, { x: i => (i - 2) * fan(), y: i => Math.abs(i - 2) * 26, rotateZ: i => (i - 2) * 7, duration: 0.6, ease: 'power3.inOut' }, 0.9)
     .to(pts, { v: 6125, duration: 0.9, ease: 'power1.out', onUpdate: () => { ptsEl.textContent = enIN(pts.v); } }, 0.9)
     .to(cards[2], { scale: 1.22, y: -24, duration: 0.35, ease: 'power2.out' }, 1.6)
     .to(cards.filter((_, i) => i !== 2), { opacity: 0.35, duration: 0.3 }, 1.6)
     .to(cards[2], { rotateY: 180, duration: 0.5, ease: 'power2.inOut' }, 1.85)
     .to({}, { duration: 0.4 });
}

/* ------------------------------------------------------------------ */
/* Getting-started timeline                                            */
/* ------------------------------------------------------------------ */
{
  const words = splitWords(document.querySelector('.steps-head h2'));
  gsap.from(words, { yPercent: 115, rotate: 6, stagger: 0.05, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.steps-head', start: 'top 75%' } });
  gsap.fromTo('.tl-track i', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.tline', start: 'top 60%', end: 'bottom 60%', scrub: true } });
  document.querySelectorAll('.tstep').forEach(s => {
    const left = s.classList.contains('l') && innerWidth > 820;
    gsap.from(s.querySelector('.body'), { x: left ? -140 : 140, opacity: 0, ease: 'power3.out',
      scrollTrigger: { trigger: s, start: 'top 85%', end: 'top 50%', scrub: true } });
    ScrollTrigger.create({ trigger: s, start: 'top 60%', onEnter: () => s.classList.add('on'), onLeaveBack: () => s.classList.remove('on') });
  });
}

/* ------------------------------------------------------------------ */
/* Spec sheet, marquee, CTA                                            */
/* ------------------------------------------------------------------ */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789₹#%';
function scramble(el) {
  const final = el.dataset.final; let f = 0; const total = 26;
  const iv = setInterval(() => {
    f++;
    el.textContent = [...final].map((c, i) => (i < (f / total) * final.length + 0.5) ? c : GLYPHS[Math.random() * GLYPHS.length | 0]).join('');
    if (f >= total) { clearInterval(iv); el.textContent = final; }
  }, 34);
}
document.querySelectorAll('.spec').forEach((el, i) => {
  gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: 'power3.out', delay: (i % 3) * 0.08,
    scrollTrigger: { trigger: el, start: 'top 88%', once: true, onEnter: () => !reduce && scramble(el.querySelector('.val')) } });
});
gsap.from(splitWords(document.querySelector('.specs-head h2')), { yPercent: 115, rotate: 6, stagger: 0.04, duration: 1.1, ease: 'expo.out',
  scrollTrigger: { trigger: '.specs', start: 'top 60%' } });
document.querySelectorAll('.spec').forEach(el => gsap.fromTo(el, { '--s': 0 }, { '--s': 1, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
gsap.fromTo('.specs', { clipPath: 'inset(7% 3% 0% 3% round 48px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
  scrollTrigger: { trigger: '.specs', start: 'top bottom', end: 'top 15%', scrub: true } });
gsap.to('.specs .ghost', { xPercent: -35, ease: 'none', scrollTrigger: { trigger: '.specs', start: 'top bottom', end: 'bottom top', scrub: true } });

// two marquee rows running opposite ways; scroll speed boosts and skews them
const mqRows = gsap.utils.toArray('.mq');
const mqs = mqRows.map((row, i) => { const t = gsap.to(row, { xPercent: -50, repeat: -1, duration: 26 + i * 8, ease: 'none' }); t.totalTime(t.duration() * 1000); return t; });
const skewTo = gsap.quickTo('.mq span', 'skewX', { duration: 0.4, ease: 'power3.out' });
if (reduce) mqs.forEach(t => t.pause());
else ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => {
  const v = s.getVelocity(), vel = Math.min(Math.abs(v) / 300, 6);
  mqs.forEach((t, i) => {
    const d = s.direction * (i ? -1 : 1);
    gsap.to(t, { timeScale: d * (1 + vel), duration: 0.25, overwrite: true });
    gsap.to(t, { timeScale: d, duration: 1.4, delay: 0.25 });
  });
  skewTo(gsap.utils.clamp(-14, 14, -v / 250));
  gsap.delayedCall(0.15, () => skewTo(0));
} });

// CTA: floating receipts and coins drift at different speeds
gsap.utils.toArray('.cta .fl').forEach(el => {
  const sp = +el.dataset.speed;
  gsap.fromTo(el, { y: 180 * sp }, { y: -180 * sp, rotation: (sp > 1.2 ? 1 : -1) * 24, ease: 'none',
    scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'bottom top', scrub: true } });
});
gsap.from('.cta h2', { scale: 0.82, ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'top 15%', scrub: true } });

gsap.from('.cta h2 .ln > span', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: '.cta', start: 'top 65%' } });
const mag = document.querySelector('.magnet');
mag.addEventListener('pointermove', e => {
  const r = mag.getBoundingClientRect();
  gsap.to(mag, { x: (e.clientX - r.left - r.width / 2) * 0.35, y: (e.clientY - r.top - r.height / 2) * 0.45, duration: 0.4, ease: 'power3.out' });
});
mag.addEventListener('pointerleave', () => gsap.to(mag, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1,0.4)' }));

// footer: giant wordmark rises letter by letter
const fw = document.querySelector('.f-word');
fw.innerHTML = [...fw.textContent].map(c => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
gsap.from('.f-word span', { yPercent: 100, opacity: 0, stagger: 0.05, ease: 'power3.out',
  scrollTrigger: { trigger: 'footer', start: 'top 85%', end: 'bottom bottom', scrub: true } });

// page progress bar
gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

// nav colour follows the section underneath it
const navEl = document.querySelector('.nav');
// (reads live positions, so pinned sections are handled correctly)
const navSecs = [...document.querySelectorAll('[data-nav]')];
const syncNav = () => {
  const sec = navSecs.find(s => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; });
  const mode = sec ? sec.dataset.nav : 'var';
  navEl.classList.toggle('ink', mode === 'ink');
  navEl.classList.toggle('paper', mode === 'paper');
};
gsap.ticker.add(syncNav);

ScrollTrigger.sort();
document.fonts.ready.then(() => ScrollTrigger.refresh());
}
