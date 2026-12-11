/* eslint-disable */
// Detailed procedural models for the main scene: vehicles and traffic, people, trees,
// street lights, parked scooters, a forklift, and the canvas textures they use.
// Everything is built from code (no downloaded model files). Repeated models are
// baked into one merged geometry per material and drawn as InstancedMeshes, so a
// whole city of traffic costs only a few dozen draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Y_AXIS = V3(0, 1, 0);
export const RBx = (w, h, d, r = .04, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const Cyl = (rt, rb, h, s = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);

/* ------------------------------------------------------------------ */
/* Canvas textures                                                     */
/* ------------------------------------------------------------------ */
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}
function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise(x, w, h, n, a, cols, r) { for (let i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.globalAlpha = a * (.4 + r() * .6); const s = 1 + r() * 2.5; x.fillRect(r() * w, r() * h, s, s); } x.globalAlpha = 1; }
const FONT = (w, s) => `${w} ${s}px "Plus Jakarta Sans", Arial, sans-serif`;

/** soft radial light pool (headlights, street lamps) */
export const poolTex = (() => {
  let t; return () => {
    if (t) return t;
    const [c, x] = cvs(128, 128); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (t = tex(c));
  };
})();
/** fade along a beam: bright at the lamp, gone at the far end */
const beamTex = (() => { let t; return () => { if (t) return t; const [c, x] = cvs(4, 128); const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#000'); g.addColorStop(.7, '#555'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); return (t = tex(c, 1, 1, false)); }; })();

export function asphaltTex() {
  const [c, x] = cvs(256, 256), r = mulberry(7);
  x.fillStyle = '#5a5e68'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 9000, .55, ['#3c3f47', '#6e727d', '#4a4d56', '#80838c'], r);
  for (let i = 0; i < 6; i++) { x.strokeStyle = 'rgba(30,32,38,.35)'; x.lineWidth = 1 + r() * 1.5; x.beginPath(); let px = r() * 256, py = r() * 256; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - .5) * 40; py += (r() - .5) * 40; x.lineTo(px, py); } x.stroke(); }
  return tex(c);
}
export function cartonTex() {
  const [c, x] = cvs(256, 256), r = mulberry(3);
  x.fillStyle = '#b98a55'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 2500, .35, ['#a87a47', '#c99a62', '#9c6f3e'], r);
  x.strokeStyle = 'rgba(90,60,30,.35)'; x.lineWidth = 3; x.strokeRect(3, 3, 250, 250);
  x.fillStyle = 'rgba(226,200,150,.92)'; x.fillRect(106, 0, 44, 256);               // packing tape
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(112, 0, 8, 256);
  x.fillStyle = '#f4f1ea'; x.fillRect(22, 168, 70, 58);                               // shipping label
  x.fillStyle = '#2a2a2a'; for (let i = 0; i < 5; i++) x.fillRect(28, 176 + i * 9, 40 + (i % 2) * 14, 4);
  x.fillStyle = '#20136F'; rr(x, 170, 30, 60, 30, 6); x.fill(); x.fillStyle = '#fff'; x.font = FONT(800, 18); x.fillText('RT', 186, 52);
  x.strokeStyle = '#3a2a18'; x.lineWidth = 3; x.beginPath(); x.moveTo(184, 200); x.lineTo(184, 226); x.moveTo(176, 208); x.lineTo(184, 198); x.lineTo(192, 208); x.stroke(); // "this way up"
  return tex(c);
}
export function corrugatedTex() {
  const [c, x] = cvs(256, 64);
  for (let i = 0; i < 256; i++) { const v = .5 + .5 * Math.sin(i / 256 * Math.PI * 2 * 16); const k = Math.round(120 + v * 110); x.fillStyle = `rgb(${k},${k},${k})`; x.fillRect(i, 0, 1, 64); }
  return tex(c, 1, 1, false);
}
export function hazardTex() {
  const [c, x] = cvs(256, 32); x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 32);
  x.fillStyle = '#111'; for (let i = -32; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 32); x.lineTo(i + 16, 32); x.lineTo(i + 48, 0); x.lineTo(i + 32, 0); x.closePath(); x.fill(); }
  return tex(c, 6, 1);
}
export function tileTex() {
  const [c, x] = cvs(256, 256), r = mulberry(9);
  x.fillStyle = '#eef0f5'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = 236 + Math.floor(r() * 14); x.fillStyle = `rgb(${k},${k},${k + 4})`; x.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); }
  x.fillStyle = '#c4c9d6'; for (let i = 0; i <= 4; i++) { x.fillRect(i * 64 - 1, 0, 2, 256); x.fillRect(0, i * 64 - 1, 256, 2); }
  return tex(c, 6, 4.4);
}
export function keyboardTex() {
  const [c, x] = cvs(1024, 512);
  x.fillStyle = '#1b1d24'; x.fillRect(0, 0, 1024, 512);
  const rows = [14, 14, 13, 12, 11];
  rows.forEach((n, j) => { const kw = (900 - (n - 1) * 8) / n; for (let i = 0; i < n; i++) { x.fillStyle = '#2a2d36'; rr(x, 62 + i * (kw + 8), 26 + j * 62, kw, 52, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.05)'; rr(x, 62 + i * (kw + 8), 26 + j * 62, kw, 6, 4); x.fill(); } });
  x.fillStyle = '#2a2d36'; rr(x, 300, 26 + 5 * 62, 420, 52, 7); x.fill();
  return tex(c);
}
/** a lit shop interior seen through the front glass */
export function storeTex(seed, accent = '#ffcf86', kind = 'shelves') {
  const [c, x] = cvs(512, 256), r = mulberry(seed);
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff3dc'); g.addColorStop(1, '#ffcf8a'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 5; i++) rr(x, 30 + i * 100, 8, 60, 8, 3), x.fill();          // ceiling lights
  if (kind === 'cafe') {
    for (let i = 0; i < 4; i++) { x.fillStyle = '#7a4a2a'; rr(x, 30 + i * 125, 170, 80, 14, 4); x.fill(); x.fillRect(66 + i * 125, 184, 8, 60); x.fillStyle = '#3a2a22'; x.beginPath(); x.arc(40 + i * 125, 200, 12, 0, 7); x.arc(100 + i * 125, 200, 12, 0, 7); x.fill(); }
    x.fillStyle = '#5a3a26'; x.fillRect(0, 120, 512, 10); for (let i = 0; i < 18; i++) { x.fillStyle = ['#e9d8b8', '#c45a3a', '#f2c200'][i % 3]; x.fillRect(12 + i * 28, 96, 16, 24); }
  } else if (kind === 'racks') {
    for (let i = 0; i < 5; i++) { x.fillStyle = '#5a5a66'; x.fillRect(20 + i * 100, 60, 4, 140); for (let k = 0; k < 6; k++) { x.fillStyle = ['#ff5fa2', '#4264d6', '#f4f1ea', '#1ED62B', '#e2533a', '#2a2a2a'][Math.floor(r() * 6)]; x.fillRect(26 + i * 100 + k * 12, 74, 10, 60 + r() * 30); } }
  } else {
    for (let s = 0; s < 4; s++) {
      const sx = 14 + s * 126; x.fillStyle = '#8f96a8'; x.fillRect(sx, 50, 110, 200);
      for (let row = 0; row < 5; row++) { x.fillStyle = '#d8dce6'; x.fillRect(sx, 62 + row * 38, 110, 5); for (let k = 0; k < 9; k++) { x.fillStyle = ['#e2533a', '#f4da07', '#1ed62b', '#4264d6', '#ffffff', '#ff8a3d', '#10ccf9', accent][Math.floor(r() * 8)]; const h = 16 + r() * 14; x.fillRect(sx + 4 + k * 12, 62 + row * 38 - h, 10, h); } }
    }
  }
  x.fillStyle = 'rgba(40,30,30,.55)';                                                           // shoppers' silhouettes
  for (let i = 0; i < 2; i++) { const px = 80 + r() * 360; x.beginPath(); x.arc(px, 150, 13, 0, 7); x.fill(); rr(x, px - 17, 164, 34, 92, 12); x.fill(); }
  return tex(c);
}
export function awningTex(col) {
  const [c, x] = cvs(256, 64); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f6f3ec' : col; x.fillRect(i * 32, 0, 32, 64); }
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 52, 256, 12); return tex(c);
}
/** back-lit sign board with the shop's name */
export function signTex(text, col, w = 512, h = 96) {
  const [c, x] = cvs(w, h); x.fillStyle = '#0d1022'; x.fillRect(0, 0, w, h);
  x.fillStyle = col; x.fillRect(0, h - 8, w, 8);
  let fs = 58; x.font = FONT(800, fs); while (x.measureText(text).width > w - 60 && fs > 20) { fs -= 2; x.font = FONT(800, fs); }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 - 2);
  return tex(c);
}
/** truck side panel: ribbed metal with the brand stripe */
export function gateTex() {
  const [c, x] = cvs(512, 128);
  x.fillStyle = '#e9edf5'; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 512; i += 16) { x.fillStyle = 'rgba(0,0,0,.09)'; x.fillRect(i, 0, 3, 128); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(i + 3, 0, 2, 128); }
  x.fillStyle = '#2F4CAE'; x.fillRect(0, 92, 512, 18); x.fillStyle = '#10CCF9'; x.fillRect(0, 110, 512, 5);
  x.fillStyle = '#20136F'; x.font = FONT(800, 40); x.fillText('Warehouse Daddy', 24, 70);
  return tex(c);
}
function frondTex() {
  const [c, x] = cvs(512, 128), r = mulberry(21);
  x.lineCap = 'round';
  for (let px = 8; px < 500; px += 5) {
    const t = px / 512, L = 8 + 52 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), .7);
    x.strokeStyle = ['#3e8a3c', '#4f9a44', '#356f33', '#5ea84d'][Math.floor(r() * 4)]; x.lineWidth = 3.2;
    x.beginPath(); x.moveTo(px, 64); x.lineTo(px + 18, 64 - L); x.moveTo(px, 64); x.lineTo(px + 18, 64 + L); x.stroke();
  }
  x.strokeStyle = '#8a7a3a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 64); x.lineTo(512, 64); x.stroke();
  return tex(c);
}
function barkTex(rings) {
  const [c, x] = cvs(64, 256), r = mulberry(5);
  x.fillStyle = rings ? '#8a7356' : '#5d4632'; x.fillRect(0, 0, 64, 256);
  if (rings) for (let y = 0; y < 256; y += 9) { x.fillStyle = 'rgba(50,38,26,.55)'; x.fillRect(0, y, 64, 3); }
  else for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(30,20,12,.4)'; x.fillRect(r() * 64, 0, 2, 256); }
  noise(x, 64, 256, 600, .3, ['#4a3a28', '#a08a6a'], r);
  return tex(c);
}
function leafTex() {
  const [c, x] = cvs(256, 256), r = mulberry(13);
  x.fillStyle = '#6a8a5a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { x.fillStyle = ['#4a6b3e', '#7f9f66', '#3c5a34', '#93b276'][Math.floor(r() * 4)]; x.beginPath(); x.ellipse(r() * 256, r() * 256, 2 + r() * 4, 1.5 + r() * 2.5, r() * 3, 0, 7); x.fill(); }
  return tex(c);
}
/** façade colour (map) and lit windows (emissive) for the filler city */
export function facadeTextures(seed = 4) {
  const r = mulberry(seed), N = 4, S = 512, cell = S / N;
  const [mc, mx] = cvs(S, S), [ec, ex] = cvs(S, S);
  mx.fillStyle = '#f2efe8'; mx.fillRect(0, 0, S, S);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  noise(mx, S, S, 6000, .12, ['#d9d4c8', '#ffffff', '#cfc9bb'], r);
  for (let j = 0; j < N; j++) {
    mx.fillStyle = 'rgba(0,0,0,.10)'; mx.fillRect(0, j * cell + cell - 10, S, 6);                    // floor band / sunshade
    for (let i = 0; i < N; i++) {
      const wx = i * cell + 30, wy = j * cell + 26, ww = cell - 60, wh = cell - 56;
      mx.fillStyle = '#6b6f7a'; mx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);                       // frame
      mx.fillStyle = '#1d2333'; mx.fillRect(wx, wy, ww, wh);                                         // dark glass
      mx.fillStyle = '#6b6f7a'; mx.fillRect(wx + ww / 2 - 2, wy, 4, wh); mx.fillRect(wx, wy + wh * .35, ww, 3);
      mx.fillStyle = 'rgba(0,0,0,.25)'; mx.fillRect(wx - 10, wy - 14, ww + 20, 8);                   // chajja (sunshade)
      const q = r();
      if (q < .5) {
        const warm = q < .38, g = ex.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, warm ? '#ffe3b0' : '#cfe8ff'); g.addColorStop(1, warm ? '#f7a54f' : '#7fb6ff');
        ex.fillStyle = g; ex.fillRect(wx, wy, ww, wh);
        if (r() < .6) { ex.fillStyle = warm ? 'rgba(120,40,20,.55)' : 'rgba(20,40,90,.5)'; ex.fillRect(wx, wy, ww * (.2 + r() * .3), wh); }   // curtain
        ex.fillStyle = 'rgba(0,0,0,.85)'; ex.fillRect(wx + ww / 2 - 2, wy, 4, wh); ex.fillRect(wx, wy + wh * .35, ww, 3);
      } else if (q < .62) { ex.fillStyle = '#3a2a40'; ex.fillRect(wx, wy, ww, wh); }                // dim TV glow
    }
  }
  const map = tex(mc), em = tex(ec);
  map.wrapS = map.wrapT = em.wrapS = em.wrapT = THREE.RepeatWrapping;
  return { map, em };
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */
function clean(g) {
  const x = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') x.deleteAttribute(k);
  if (!x.attributes.normal) x.computeVertexNormals();
  if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
  x.clearGroups(); x.morphAttributes = {};
  return x;
}
/** add a mesh tagged with a material key */
function P(g, geo, mk, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo); m.userData.mk = mk; m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
/** merge a group's meshes into one geometry per material key (in the group's own space) */
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), by = {}, m = new THREE.Matrix4();
  group.traverse(o => {
    if (!o.isMesh) return;
    const g = clean(o.geometry); g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); (by[o.userData.mk] ||= []).push(g);
  });
  const out = {}; for (const k in by) out[k] = mergeGeometries(by[k]); return out;
}
/** baked geometry → real meshes */
const NO_SHADOW = new Set(['head', 'tail', 'amber', 'led', 'win', 'glass', 'lamp', 'beam']);
export function meshesFrom(baked, mats, parent, shadow = true) {
  const out = {};
  for (const k in baked) { const m = new THREE.Mesh(baked[k], mats[k]); m.castShadow = shadow && !NO_SHADOW.has(k); m.receiveShadow = true; parent.add(m); out[k] = m; }
  return out;
}
/** side profile → body extruded across the width (z), centred */
function ext(pts, width, bevel = .04) {
  const s = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
  const depth = Math.max(.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2); return g;
}
/** bottom edge of a body, front → rear, with arches cut over each wheel */
function archBottom(xFront, xRear, wheelXs, cy, r, y0, n = 8) {
  const pts = [[xFront, y0]], a0 = Math.asin(Math.max(-1, Math.min(1, (y0 - cy) / r)));
  for (const wx of wheelXs) {
    for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI - 2 * a0) * i / n; pts.push([wx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  pts.push([xRear, y0]); return pts;
}
function tyreGeo(r, w, seg = 22) {
  const h = w / 2, b = Math.min(.05, r * .22);
  const pts = [V2(r * .6, -h), V2(r - b, -h), V2(r - b * .25, -h + b * .25), V2(r, -h + b), V2(r, h - b), V2(r - b * .25, h - b * .25), V2(r - b, h), V2(r * .6, h)];
  const g = new THREE.LatheGeometry(pts, seg); g.rotateX(Math.PI / 2); return g;
}
function rimGeo(r, w, spokes = 6) {
  const parts = [];
  const disc = Cyl(r * .64, r * .64, w * .82, 18); disc.rotateX(Math.PI / 2); parts.push(disc);
  for (const side of [-1, 1]) {
    const hub = Cyl(r * .2, r * .24, .02, 12); hub.rotateX(Math.PI / 2); hub.translate(0, 0, side * w * .42); parts.push(hub);
    for (let k = 0; k < spokes; k++) { const s = Box(r * .5, r * .1, .012); s.translate(r * .3, 0, 0); s.rotateZ(k / spokes * Math.PI * 2); s.translate(0, 0, side * w * .415); parts.push(s); }
  }
  return mergeGeometries(parts.map(clean));
}
function wheel(g, x, y, z, r, w, spokes) { P(g, tyreGeo(r, w), 'tyre', x, y, z); P(g, rimGeo(r, w, spokes), 'rim', x, y, z); }

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */
const glowC = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });
export function vehicleMats(paint = 0xffffff) {
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: paint, metalness: .55, roughness: .33, clearcoat: 1, clearcoatRoughness: .08 }),
    paintTop: new THREE.MeshStandardMaterial({ color: 0xeef1f6, roughness: .45, metalness: .1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1222, metalness: .9, roughness: .06, clearcoat: 1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1b21, roughness: .62, metalness: .2 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: .9 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: .3, metalness: .85 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe5f0, roughness: .16, metalness: 1 }),
    head: glowC(0xfff2d6, 3.2), tail: glowC(0xff1a2a, 2.6), amber: glowC(0xffa21a, 2.4), led: glowC(0xff8a1a, 2.2),
    win: glowC(0xffd9a6, 1.05),
    plate: new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: .4 }),
    plateY: new THREE.MeshStandardMaterial({ color: 0xf2c300, roughness: .4 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: .85 }),
    skin: new THREE.MeshStandardMaterial({ color: 0x8d5a3b, roughness: .7 }),
    stripe: new THREE.MeshStandardMaterial({ color: 0xf4c20d, roughness: .5 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: .7 }),
  };
}

/* ------------------------------------------------------------------ */
/* Vehicles (x = forward, y = up, ground at y = 0)                     */
/* ------------------------------------------------------------------ */
function makeSedan() {
  const g = new THREE.Group();
  const top = [[-1.25, .27], [-1.26, .55], [-1.2, .66], [-.98, .71], [-.70, .73], [-.40, 1.02], [.20, 1.04], [.62, .75], [1.16, .65], [1.26, .53], [1.27, .27]];
  P(g, ext([...top, ...archBottom(1.2, -1.18, [.78, -.78], .28, .33, .2)], 1.04, .05), 'paint');
  P(g, ext([[-.679, .77], [.611, .77], [.292, .99], [-.451, .99]], 1.07, .05), 'glass');
  for (const z of [.537, -.537]) { P(g, Box(.07, .24, .012), 'paint', -.1, .89, z); P(g, RBx(.1, .07, .07, .02), 'paint', .55, .83, z * 1.06); P(g, Box(.09, .02, .015), 'chrome', .15, .66, z * 1.02); P(g, Box(.09, .02, .015), 'chrome', -.42, .66, z * 1.02); }
  for (const z of [.34, -.34]) { P(g, RBx(.04, .09, .22, .015), 'head', 1.3, .56, z); P(g, RBx(.04, .08, .24, .015), 'tail', -1.3, .6, z); }
  P(g, Box(.02, .09, .42), 'dark', 1.325, .43, 0);
  P(g, RBx(.1, .12, 1.03, .03), 'dark', 1.3, .29, 0); P(g, RBx(.1, .12, 1.03, .03), 'dark', -1.29, .3, 0);
  P(g, Box(.012, .07, .24), 'plate', 1.356, .29, 0); P(g, Box(.012, .07, .24), 'plate', -1.346, .44, 0);
  for (const x of [.78, -.78]) for (const z of [.42, -.42]) wheel(g, x, .28, z, .28, .2, 5);
  return g;
}
function makeSUV() {
  const g = new THREE.Group();
  const top = [[-1.13, .30], [-1.16, .80], [-1.10, 1.12], [-.96, 1.16], [.30, 1.16], [.78, .83], [1.14, .74], [1.2, .56], [1.21, .30]];
  P(g, ext([...top, ...archBottom(1.15, -1.08, [.74, -.74], .31, .36, .22)], 1.1, .05), 'paint');
  P(g, ext([[-1.171, .85], [.771, .85], [.407, 1.10], [-1.124, 1.10]], 1.13, .05), 'glass');
  for (const z of [.567, -.567]) { P(g, Box(.08, .26, .012), 'paint', -.38, .98, z); P(g, RBx(.1, .08, .07, .02), 'paint', .7, .9, z * 1.05); }
  for (const z of [.42, -.42]) P(g, Box(1.3, .04, .04), 'dark', -.35, 1.23, z);
  for (const z of [.36, -.36]) { P(g, RBx(.04, .1, .24, .015), 'head', 1.245, .62, z); P(g, RBx(.04, .16, .12, .015), 'tail', -1.215, .82, z * 1.2); }
  P(g, Box(.02, .14, .5), 'dark', 1.255, .45, 0);
  P(g, RBx(.12, .16, 1.1, .03), 'dark', 1.24, .33, 0); P(g, RBx(.12, .16, 1.1, .03), 'dark', -1.18, .34, 0);
  P(g, Box(.012, .07, .24), 'plate', 1.305, .33, 0); P(g, Box(.012, .07, .24), 'plate', -1.245, .5, 0);
  for (const x of [.74, -.74]) for (const z of [.44, -.44]) wheel(g, x, .3, z, .3, .22, 6);
  return g;
}
function makeAuto() {
  const g = new THREE.Group();
  P(g, RBx(.85, .42, .8, .08), 'paint', -.32, .44, 0);
  P(g, ext([[.05, .22], [.72, .24], [.79, .40], [.75, .56], [.55, .74], [.35, .78], [.05, .78]], .52, .04), 'paint');
  P(g, Box(.02, .42, .66), 'glass', .44, 1.0, 0, 0, 0, -.15);
  P(g, RBx(1.25, .07, .86, .03), 'canopy', -.16, 1.29, 0);
  P(g, RBx(.05, .6, .84, .02), 'canopy', -.77, .98, 0);
  for (const z of [.43, -.43]) { P(g, Box(1.2, .12, .012), 'canopy', -.18, 1.21, z); P(g, Cyl(.015, .015, .5, 6), 'dark', .4, 1.02, z * .78); }
  P(g, RBx(.4, .12, .72, .03), 'seat', -.45, .7, 0); P(g, RBx(.08, .32, .72, .03), 'seat', -.66, .88, 0);
  P(g, RBx(.18, .26, .26, .05), 'dark', .14, .92, 0); P(g, new THREE.SphereGeometry(.075, 12, 10), 'skin', .15, 1.12, 0);
  P(g, Box(.03, .03, .42), 'dark', .36, .88, 0);
  P(g, RBx(.04, .09, .11, .02), 'head', .8, .5, 0);
  for (const z of [.3, -.3]) P(g, RBx(.02, .06, .08, .01), 'tail', -.76, .52, z);
  P(g, Box(.012, .07, .2), 'plateY', -.756, .38, 0);
  wheel(g, .6, .19, 0, .19, .12, 5); for (const z of [.36, -.36]) wheel(g, -.42, .19, z, .19, .12, 5);
  return g;
}
function makeBus() {
  const g = new THREE.Group();
  P(g, RBx(6.4, .82, 1.5, .08), 'paint', 0, .72, 0);
  P(g, RBx(6.36, .56, 1.46, .04), 'win', 0, 1.4, 0);
  P(g, RBx(6.4, .25, 1.5, .08), 'paintTop', 0, 1.78, 0);
  for (let x = -2.9; x <= 2.7; x += .62) P(g, Box(.08, .57, 1.5), 'paint', x, 1.4, 0);
  P(g, Box(6.42, .08, 1.52), 'stripe', 0, .95, 0);
  P(g, Box(.03, .62, 1.36), 'glass', 3.19, 1.32, 0); P(g, Box(.03, .4, 1.2), 'glass', -3.19, 1.42, 0);
  P(g, Box(.03, .14, 1.1), 'led', 3.205, 1.76, 0);
  P(g, Box(.5, 1.1, .02), 'glass', 2.45, .92, -.755);
  for (const z of [.52, -.52]) { P(g, RBx(.04, .1, .22, .015), 'head', 3.21, .6, z); P(g, RBx(.04, .18, .1, .015), 'tail', -3.21, .72, z * 1.15); }
  P(g, RBx(.12, .16, 1.52, .03), 'dark', 3.22, .38, 0); P(g, RBx(.12, .16, 1.52, .03), 'dark', -3.22, .38, 0);
  P(g, Box(.012, .08, .3), 'plateY', 3.285, .38, 0); P(g, Box(.012, .08, .3), 'plateY', -3.285, .52, 0);
  for (const x of [2.15, -1.95]) for (const z of [.6, -.6]) wheel(g, x, .36, z, .36, .26, 8);
  return g;
}
export function makeScooter() {
  const g = new THREE.Group();
  P(g, RBx(.55, .1, .22, .04), 'paint', -.05, .24, 0);
  P(g, RBx(.12, .48, .26, .05), 'paint', .3, .42, 0, 0, 0, .25);
  P(g, RBx(.42, .2, .26, .08), 'paint', -.22, .38, 0);
  P(g, RBx(.4, .07, .2, .03), 'seat', -.2, .51, 0);
  P(g, Box(.04, .04, .46), 'dark', .37, .74, 0); P(g, Cyl(.018, .018, .3, 6), 'dark', .36, .6, 0, 0, 0, .25);
  P(g, RBx(.05, .07, .1, .02), 'head', .42, .7, 0);
  P(g, RBx(.03, .05, .08, .01), 'tail', -.43, .42, 0);
  wheel(g, .36, .13, 0, .13, .08, 5); wheel(g, -.3, .13, 0, .13, .08, 5);
  return g;
}

/** the hero delivery truck: a bakeable body plus two axle groups that spin */
export function makeTruck() {
  const M = { ...vehicleMats(0x2f4cae), wood: new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: .85 }), gate: new THREE.MeshStandardMaterial({ map: gateTex(), roughness: .5, metalness: .2 }) };
  M.paint.color.set(0x2f4cae);
  const truck = new THREE.Group(), body = new THREE.Group();
  /* chassis */
  for (const z of [.34, -.34]) P(body, Box(4.05, .16, .12), 'dark', -.05, .42, z);
  /* cab with arches over the front wheels */
  const cab = [[.93, 1.72], [1.0, 1.77], [1.9, 1.76], [1.97, 1.70], [2.2, 1.16], [2.18, .46], ...archBottom(2.18, .92, [1.55], .3, .4, .46).slice(1)];
  P(body, ext(cab, 1.6, .04), 'paint');
  P(body, ext([[1.0, 1.22], [2.194, 1.22], [2.016, 1.64], [1.0, 1.64]], 1.63, .04), 'glass');
  for (const z of [.817, -.817]) {
    P(body, Box(.06, .44, .015), 'paint', 1.42, 1.43, z);
    P(body, Box(.012, .68, .006), 'dark', 1.0, .86, z * 1.003); P(body, Box(.1, .025, .02), 'chrome', 1.2, 1.06, z * 1.004);
    P(body, Box(.03, .03, .24), 'dark', 2.0, 1.45, z * 1.12); P(body, RBx(.06, .28, .12, .02), 'dark', 2.0, 1.38, z * 1.24);
    P(body, Box(.32, .05, .14), 'dark', 1.45, .42, z * .92);
  }
  P(body, RBx(.04, .36, 1.02, .02), 'dark', 2.24, .82, 0);
  for (const y of [.69, .77, .85, .93]) P(body, Box(.02, .025, .96), 'chrome', 2.265, y, 0);
  for (const z of [.6, -.6]) { P(body, RBx(.05, .16, .28, .02), 'head', 2.245, .8, z); P(body, RBx(.05, .07, .1, .02), 'amber', 2.245, .65, z * 1.1); }
  for (const z of [-.42, 0, .42]) P(body, RBx(.06, .04, .1, .015), 'amber', 1.88, 1.82, z);
  P(body, RBx(.18, .2, 1.66, .04), 'dark', 2.27, .5, 0);
  P(body, Box(.012, .11, .36), 'plateY', 2.365, .5, 0);
  for (const z of [.3, -.3]) P(body, Box(.012, .014, .5), 'dark', 2.19, 1.25, z, 0, 0, 0);
  /* cargo deck */
  P(body, Box(2.92, .08, 1.66), 'wood', -.64, .66, 0);
  for (const z of [.83, -.83]) { P(body, Box(2.92, .42, .05), 'gate', -.64, .91, z); P(body, Box(2.94, .04, .07), 'chrome', -.64, 1.13, z); }
  P(body, Box(.05, .42, 1.66), 'gate', -2.08, .91, 0);
  P(body, Box(.06, .98, 1.66), 'gate', .82, 1.19, 0);
  for (const z of [.78, -.78]) for (const y of [.46, .56]) P(body, Box(1.2, .04, .03), 'dark', -.2, y, z);
  P(body, Cyl(.14, .14, .55, 16), 'chrome', .45, .45, -.6, 0, 0, Math.PI / 2);
  P(body, RBx(.3, .22, .22, .03), 'dark', .45, .47, .62);
  for (const z of [.66, -.66]) { P(body, Box(.02, .24, .28), 'dark', -1.58, .3, z); P(body, RBx(.04, .1, .18, .015), 'tail', -2.12, .53, z); }
  P(body, Box(.08, .1, 1.52), 'dark', -2.1, .42, 0); P(body, Box(.012, .1, .34), 'plateY', -2.145, .42, 0);
  meshesFrom(bake(body), M, truck, true);
  /* axles */
  const axle = (x, list) => { const a = new THREE.Group(); a.position.set(x, .3, 0); const tmp = new THREE.Group(); list.forEach(([z, w]) => wheel(tmp, 0, 0, z, .3, w, 6)); meshesFrom(bake(tmp), M, a, true); truck.add(a); return a; };
  const wheels = [axle(1.55, [[.66, .24], [-.66, .24]]), axle(-1.2, [[.52, .2], [.76, .2], [-.52, .2], [-.76, .2]])];
  /* headlight beams and the light they throw on the road */
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0cf, alphaMap: beamTex(), transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const z of [.6, -.6]) { const b = new THREE.Mesh(Cyl(.85, .07, 3.4, 18, true), beamMat); b.geometry.rotateZ(-Math.PI / 2); b.position.set(2.25 + 1.7, .62, z * 1.15); b.rotation.z = -.07; truck.add(b); }
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), new THREE.MeshBasicMaterial({ color: 0xffe2b0, map: poolTex(), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(4.1, .035, 0); truck.add(pool);
  truck.userData = { wheels, mats: M };
  return truck;
}

/* ------------------------------------------------------------------ */
/* Traffic                                                             */
/* ------------------------------------------------------------------ */
const KINDS = [
  { make: makeSedan, w: .34, front: 1.33, len: 2.7, cols: [0xd8dde6, 0x2a2e38, 0x9a1f2a, 0x1f3f8a, 0xb7bcc6, 0xf2f2f0] },
  { make: makeSUV, w: .24, front: 1.27, len: 2.5, cols: [0xf2f2f0, 0x3a3f4a, 0x5f6b54, 0x7a2a1e, 0x9ea4ae] },
  { make: makeAuto, w: .28, front: .82, len: 1.7, cols: [0xf2c200, 0x1f8a3a, 0x18191c] },
  { make: makeBus, w: .14, front: 3.25, len: 6.5, cols: [0xb3262e, 0x2f5fd6, 0xe0782a, 0x1f8a5a] },
];
/**
 * Vehicles driving on the left (India) along `roads`, a few per lane, lights on.
 * `skip(roadIndex, dir)` removes a lane; `obstacle()` returns a point traffic waits behind.
 */
export function buildTraffic(scene, roads, rnd, { perLane = 3, skip = () => false, obstacle = () => null, streaks = null } = {}) {
  const M = vehicleMats();
  const lanes = [];
  roads.forEach(([x1, z1, x2, z2], ri) => [1, -1].forEach(dir => {
    if (skip(ri, dir)) return;
    const hz = z1 === z2;
    lanes.push({ hz, dir, a: hz ? Math.min(x1, x2) : Math.min(z1, z2), b: hz ? Math.max(x1, x2) : Math.max(z1, z2), c: hz ? z1 : x1, sp: 2.8 + rnd() * 1.8 });
  }));
  const vehicles = [];
  lanes.forEach(L => { for (let i = 0; i < perLane; i++) { let p = rnd(), k = 0; while (p > KINDS[k].w && k < KINDS.length - 1) { p -= KINDS[k].w; k++; } vehicles.push({ L, K: KINDS[k], o: (i + .15 + rnd() * .5) / perLane }); } });
  const types = KINDS.map(K => {
    const list = vehicles.filter(v => v.K === K); if (!list.length) return null;
    list.forEach((v, i) => { v.idx = i; });
    const ims = Object.entries(bake(K.make())).map(([mk, geo]) => {
      const im = new THREE.InstancedMesh(geo, M[mk], list.length); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = !NO_SHADOW.has(mk);
      if (mk === 'paint') { list.forEach((v, i) => im.setColorAt(i, new THREE.Color(K.cols[Math.floor(rnd() * K.cols.length)]))); im.instanceColor.needsUpdate = true; }
      scene.add(im); return im;
    });
    return { list, ims };
  }).filter(Boolean);
  const poolGeo = new THREE.PlaneGeometry(2.4, 1.5); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xffe0aa, map: poolTex(), transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, vehicles.length); pools.frustumCulled = false; scene.add(pools);
  vehicles.forEach((v, i) => { v.pi = i; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(), s = V3(), f = V3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const place = (v, u, out) => {
    const L = v.L, t = L.dir > 0 ? L.a + u * (L.b - L.a) : L.b - u * (L.b - L.a);
    return L.hz ? out.set(t, 0, L.c + (L.dir > 0 ? -.72 : .72)) : out.set(L.c + (L.dir > 0 ? .72 : -.72), 0, t);
  };
  function update(dt, vis = 1) {
    const ob = obstacle(), nVis = Math.floor(vehicles.length * vis);
    for (const T of types) {
      for (const v of T.list) {
        const L = v.L, len = L.b - L.a;
        let next = (v.o + L.sp * dt / len) % 1;
        if (ob && Math.abs(L.hz ? ob.z - (L.c + (L.dir > 0 ? -.72 : .72)) : ob.x - (L.c + (L.dir > 0 ? .72 : -.72))) < 1.1) { place(v, next, p); const dn = p.distanceTo(ob); place(v, v.o, f); if (dn < 3.6 && dn < f.distanceTo(ob) && f.distanceTo(ob) > 2) next = v.o; }   // wait for the truck
        v.o = next;
        if (v.pi >= nVis) { T.ims.forEach(im => im.setMatrixAt(v.idx, zero)); pools.setMatrixAt(v.pi, zero); continue; }
        place(v, v.o, p);
        const ry = L.hz ? (L.dir > 0 ? 0 : Math.PI) : (L.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        q.setFromAxisAngle(Y_AXIS, ry);
        const edge = Math.min(1, Math.min(v.o, 1 - v.o) * len / 6);                       // shrink away at the far ends of a road
        s.setScalar(Math.max(.0001, edge));
        m4.compose(p, q, s); T.ims.forEach(im => im.setMatrixAt(v.idx, m4));
        if (streaks) {   // head and tail lights reflected in the wet road
          const fx = Math.cos(ry), fz = -Math.sin(ry), rear = v.K.len - v.K.front;
          streaks.add(p.x + fx * v.K.front, p.z + fz * v.K.front, .35, 0xfff1d6, .45 * edge, .5);
          streaks.add(p.x - fx * rear, p.z - fz * rear, .4, 0xff2418, .7 * edge, .42);
        }
        f.set(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(v.K.front + 1.15); p.add(f); p.y = .03 + (v.pi % 7) * .0007;
        m4.compose(p, q, s); pools.setMatrixAt(v.pi, m4);
      }
      T.ims.forEach(im => { im.instanceMatrix.needsUpdate = true; });
    }
    pools.instanceMatrix.needsUpdate = true;
  }
  return { update, count: vehicles.length };
}

/** a few identical models placed by hand (parked scooters, a parked car) */
export function placeInstances(parent, make, list, mats = vehicleMats()) {
  const baked = bake(make()), out = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const [mk, geo] of Object.entries(baked)) {
    const im = new THREE.InstancedMesh(geo, mats[mk], list.length); im.castShadow = !NO_SHADOW.has(mk); im.receiveShadow = true;
    list.forEach((it, i) => { q.setFromAxisAngle(Y_AXIS, it.ry || 0); m4.compose(V3(...it.p), q, V3(1, 1, 1)); im.setMatrixAt(i, m4); if (mk === 'paint') im.setColorAt(i, new THREE.Color(it.col ?? 0xffffff)); });
    parent.add(im); out.push(im);
  }
  return out;
}
export { makeSedan, makeSUV };

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */
const SKINS = [0xa86f4c, 0x8d5a3b, 0xc08560, 0x7b4d31, 0x9c6543, 0xb57a55];
let personN = 0;
/** a person about 1 unit tall facing +z; userData has the parts that animate */
/* ------------------------------------------------------------------ */
/* Street lights                                                       */
/* ------------------------------------------------------------------ */
/** poles every `every` units along each road, alternating sides, skipping crossings */
export function buildStreetLights(scene, roads, { every = 9, keep = () => true, gapsOf = () => [] } = {}) {
  const spots = [];
  roads.forEach((r, ri) => {
    const [x1, z1, x2, z2] = r, hz = z1 === z2, a = hz ? Math.min(x1, x2) : Math.min(z1, z2), b = hz ? Math.max(x1, x2) : Math.max(z1, z2), gaps = gapsOf(r);
    let side = ri % 2 ? 1 : -1;
    for (let t = a + 3; t < b - 2; t += every) {
      side = -side; if (gaps.some(gp => Math.abs(gp - t) < 2.6)) continue;
      const x = hz ? t : x1 + side * 1.58, z = hz ? z1 + side * 1.58 : t;
      if (!keep(x, z)) continue;
      spots.push({ x, z, ry: hz ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side > 0 ? Math.PI : 0) });
    }
  });
  const poleG = mergeGeometries([Cyl(.028, .042, 2.5, 8).translate(0, 1.25, 0), Box(.66, .03, .03).translate(.33, 2.46, 0), Cyl(.06, .07, .06, 8).translate(0, .03, 0)].map(clean));
  const headG = clean(RBx(.28, .05, .13, .02).translate(.64, 2.43, 0));
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x3a3f4c, roughness: .5, metalness: .6 }), spots.length);
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(2.6), toneMapped: false });
  const heads = new THREE.InstancedMesh(headG, lampMat, spots.length);
  const poolGeo = new THREE.PlaneGeometry(3.4, 3.4); poolGeo.rotateX(-Math.PI / 2); poolGeo.translate(.64, .025, 0);
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, map: poolTex(), transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1);
  spots.forEach((s, i) => { q.setFromAxisAngle(Y_AXIS, s.ry); m4.compose(V3(s.x, 0, s.z), q, one); poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); pools.setMatrixAt(i, m4); });
  poles.castShadow = true; poles.receiveShadow = true;
  scene.add(poles, heads, pools);
  const base = lampMat.color.clone();
  const lights = spots.map(s => ({ x: s.x + Math.cos(s.ry) * .64, z: s.z - Math.sin(s.ry) * .64 }));   // lamp heads, for road reflections
  return { setLevel(k) { lampMat.color.copy(base).multiplyScalar(Math.max(.05, k)); poolMat.opacity = .38 * k; }, group: [poles, heads, pools], lights };
}

/* ------------------------------------------------------------------ */
/* Trees: coconut palms and broadleaf trees                            */
/* ------------------------------------------------------------------ */
export function buildTrees(scene, pts, rnd) {
  const palms = [], broad = [];
  pts.forEach(p => (rnd() < .45 ? palms : broad).push(p));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), out = [];
  const place = (im, list, sc = 1) => { list.forEach(([x, z, s], i) => { q.setFromAxisAngle(Y_AXIS, (x * 7.3 + z * 3.1) % 6.28); m4.compose(V3(x, 0, z), q, V3(s * sc, s * sc, s * sc)); im.setMatrixAt(i, m4); }); im.castShadow = true; im.receiveShadow = true; scene.add(im); out.push(im); return im; };
  /* palm: curved ringed trunk, coconuts, drooping fronds */
  if (palms.length) {
    const segs = [], L = .52; let pos = V3(), a = 0;
    for (let i = 0; i < 6; i++) {
      const r0 = .075 - i * .005, r1 = .07 - i * .005, c = Cyl(r1, r0, L + .02, 9);
      c.rotateZ(a); const d = V3(-Math.sin(a), Math.cos(a), 0); c.translate(pos.x + d.x * L / 2, pos.y + d.y * L / 2, 0); segs.push(c);
      pos.addScaledVector(d, L); a += .055;
    }
    const top = pos.clone();
    for (let k = 0; k < 5; k++) { const s = new THREE.SphereGeometry(.055, 8, 6); const an = k / 5 * 6.28; s.translate(top.x + Math.cos(an) * .08, top.y - .06, Math.sin(an) * .08); segs.push(s); }
    const trunk = mergeGeometries(segs.map(clean));
    const fr = [];
    for (let k = 0; k < 11; k++) {
      const g = new THREE.PlaneGeometry(1.45, .44, 12, 2); g.translate(.725, 0, 0); g.rotateX(-Math.PI / 2);
      const P_ = g.attributes.position;
      for (let i = 0; i < P_.count; i++) { const x = P_.getX(i), z = P_.getZ(i), t = x / 1.45; P_.setY(i, .34 * t - .7 * t * t - Math.abs(z) * .3); }
      g.computeVertexNormals();
      const lift = k < 7 ? .35 + (k % 3) * .12 : -.1;
      g.rotateZ(lift); g.rotateY(k / 11 * Math.PI * 2 + (k * 1.3) % .4); g.translate(top.x, top.y, top.z); fr.push(g);
    }
    const fronds = mergeGeometries(fr.map(clean));
    place(new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: barkTex(true), roughness: .9 }), palms.length), palms, 1.05);
    const fm = place(new THREE.InstancedMesh(fronds, new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }), palms.length), palms, 1.05);
    fm.castShadow = false;
  }
  /* broadleaf: short trunk with a lumpy leafy crown */
  if (broad.length) {
    const tr = [Cyl(.045, .075, 1.05, 8).translate(0, .52, 0), Cyl(.025, .035, .5, 6).rotateZ(.7).translate(-.14, .95, 0), Cyl(.025, .035, .45, 6).rotateZ(-.6).translate(.12, 1.0, .05)];
    const trunk = mergeGeometries(tr.map(clean));
    const blobs = [[0, 1.45, 0, .55], [.32, 1.3, .1, .4], [-.3, 1.32, -.08, .42], [.05, 1.28, .32, .38], [0, 1.78, -.05, .4]].map(([x, y, z, r], bi) => {
      let g = mergeVertices(new THREE.IcosahedronGeometry(r, 2).deleteAttribute('normal').deleteAttribute('uv'));
      const P_ = g.attributes.position;
      for (let i = 0; i < P_.count; i++) { const vx = P_.getX(i), vy = P_.getY(i), vz = P_.getZ(i); const k = 1 + .14 * Math.sin(vx * 9 + bi) * Math.sin(vy * 11) * Math.sin(vz * 8 + bi * 2); P_.setXYZ(i, vx * k, vy * k * .9, vz * k); }
      const uv = new Float32Array(P_.count * 2); for (let i = 0; i < P_.count; i++) { uv[i * 2] = P_.getX(i) * 1.3 + bi * .2; uv[i * 2 + 1] = P_.getY(i) * 1.3; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); g.translate(x, y, z); return g;
    });
    const crown = mergeGeometries(blobs);
    place(new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: barkTex(false), roughness: .9 }), broad.length), broad);
    const cm = place(new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ map: leafTex(), roughness: .85 }), broad.length), broad);
    const greens = [0x5f8f4e, 0x4d7f43, 0x6f9a55, 0x3f6f3c];
    broad.forEach((_, i) => cm.setColorAt(i, new THREE.Color(greens[i % greens.length])));
    cm.instanceColor.needsUpdate = true;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Forklift                                                            */
/* ------------------------------------------------------------------ */
export function makeForklift() {
  const M = { ...vehicleMats(), paint: new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: .45, metalness: .2 }) };
  const g = new THREE.Group();
  P(g, RBx(.72, .36, .54, .06), 'paint', 0, .3, 0);
  P(g, RBx(.22, .44, .56, .06), 'paint', -.4, .36, 0);
  P(g, RBx(.28, .1, .3, .03), 'seat', -.08, .52, 0); P(g, RBx(.06, .26, .3, .03), 'seat', -.22, .66, 0);
  for (const [x, z] of [[.26, .23], [.26, -.23], [-.32, .23], [-.32, -.23]]) P(g, Box(.035, .7, .035), 'dark', x, .83, z);
  P(g, RBx(.66, .03, .52, .01), 'dark', -.03, 1.18, 0);
  P(g, new THREE.TorusGeometry(.07, .012, 6, 16), 'dark', .14, .74, 0, 0, Math.PI / 2, -.6);
  for (const z of [.15, -.15]) { P(g, Box(.05, 1.25, .05), 'dark', .42, .66, z); P(g, Box(.5, .03, .08), 'chrome', .7, .06, z * .8); }
  P(g, Box(.04, .3, .4), 'dark', .45, .25, 0);
  P(g, RBx(.06, .05, .06, .01), 'amber', -.03, 1.22, 0);
  wheel(g, .22, .13, .28, .13, .1, 5); wheel(g, .22, .13, -.28, .13, .1, 5); wheel(g, -.3, .11, .27, .11, .09, 5); wheel(g, -.3, .11, -.27, .11, .09, 5);
  const out = new THREE.Group(); meshesFrom(bake(g), M, out, true); return out;
}

/* ------------------------------------------------------------------ */
/* Realism: night reflections, wet roads, sky, people on the footpaths */
/* ------------------------------------------------------------------ */

/** a small night-city scene used only to build the reflection map: dark sky,
    a warm city glow on the horizon, rows of lit windows all round, and the moon */
export function nightEnvScene(rnd = mulberry(11)) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; void main(){
      float h = vP.y;
      vec3 top = vec3(.012,.012,.06), hor = vec3(.20,.13,.36), glow = vec3(.55,.30,.30), gnd = vec3(.02,.02,.04);
      vec3 c = h > 0. ? mix(hor, top, smoothstep(0., .45, h)) : mix(hor * .5, gnd, smoothstep(0., -.2, h));
      c += glow * exp(-abs(h) * 14.) * .6;
      gl_FragColor = vec4(c, 1.); }`,
  })));
  const n = 900, g = new THREE.PlaneGeometry(.7, .9), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3();
  const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), n);
  const warm = new THREE.Color(0xffc27a).multiplyScalar(2.2), cool = new THREE.Color(0x9ec4ff).multiplyScalar(1.6);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = 34 + rnd() * 16;
    p.set(Math.cos(a) * r, rnd() < .7 ? rnd() * 5 : 5 + rnd() * 9, Math.sin(a) * r);
    q.setFromAxisAngle(Y_AXIS, -a - Math.PI / 2); m4.compose(p, q, V3(1, 1, 1)); im.setMatrixAt(i, m4);
    im.setColorAt(i, (rnd() < .78 ? warm : cool).clone().multiplyScalar(.4 + rnd() * .8));
  }
  s.add(im);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe6ff).multiplyScalar(6) }));
  moon.position.set(-22, 36, 19); s.add(moon);
  return s;
}

/** roughness map for wet asphalt: shiny puddles in a damp, slightly rough surface (green channel = roughness) */
export function wetRoughnessTex() {
  const [c, x] = cvs(512, 512), r = mulberry(23);
  x.fillStyle = 'rgb(120,120,120)'; x.fillRect(0, 0, 512, 512);
  noise(x, 512, 512, 14000, .5, ['rgb(90,90,90)', 'rgb(150,150,150)', 'rgb(70,70,70)'], r);
  for (let i = 0; i < 26; i++) {
    const px = r() * 512, py = r() * 512, rad = 18 + r() * 70;
    for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad);
      gr.addColorStop(0, 'rgba(18,18,18,.95)'); gr.addColorStop(.6, 'rgba(30,30,30,.7)'); gr.addColorStop(1, 'rgba(30,30,30,0)');
      x.fillStyle = gr; x.beginPath(); x.ellipse(px + ox, py + oy, rad, rad * (.45 + r() * .5), r() * 3, 0, Math.PI * 2); x.fill();
    }
  }
  return tex(c, 1, 1, false);
}

/** light reflections on the wet road: soft streaks that run from each light toward the viewer */
const streakTex = (() => {
  let t; return () => {
    if (t) return t;
    const [c, x] = cvs(64, 256);
    const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(.55, 'rgba(255,255,255,.35)'); v.addColorStop(.92, 'rgba(255,255,255,1)'); v.addColorStop(1, 'rgba(255,255,255,.6)');
    x.fillStyle = v; x.fillRect(0, 0, 64, 256);
    x.globalCompositeOperation = 'destination-in';
    const h = x.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = h; x.fillRect(0, 0, 64, 256);
    return (t = tex(c));
  };
})();
export function buildStreaks(scene, max = 400) {
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, .5);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + .5, pos.getZ(i));   // v = 0 under the light, 1 toward the viewer
  const mat = new THREE.MeshBasicMaterial({ map: streakTex(), transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true });
  const im = new THREE.InstancedMesh(g, mat, max); im.frustumCulled = false; im.count = 0; im.renderOrder = 2; scene.add(im);
  im.setColorAt(0, new THREE.Color()); 
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(), s = V3(), col = new THREE.Color();
  let n = 0, cx = 0, cz = 0;
  return {
    mat,
    begin(camera) { n = 0; cx = camera.position.x; cz = camera.position.z; },
    /** a light at (x, z), `h` above the road; `k` scales brightness, `w` width */
    add(x, z, h, hex, k = 1, w = .45) {
      if (n >= max || k <= .01) return;
      const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1;
      q.setFromAxisAngle(Y_AXIS, Math.atan2(dx, dz));
      p.set(x + dx / d * .15, .036, z + dz / d * .15);
      s.set(w, 1, Math.min(d * .6, .6 + h * 2.6));
      m4.compose(p, q, s); im.setMatrixAt(n, m4); im.setColorAt(n, col.setHex(hex).multiplyScalar(k)); n++;
    },
    end() { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; },
  };
}

/** soft night clouds and a moon with a halo, as sprites inside the sky dome */
export function buildSkyExtras(sky, rnd = mulberry(5)) {
  const [c, x] = cvs(256, 128), r = mulberry(9);
  for (let i = 0; i < 60; i++) {
    const px = 30 + r() * 196, py = 40 + r() * 50, rad = 14 + r() * 34;
    const gr = x.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  }
  const cloudMap = tex(c);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudMap, color: 0x7a6fb8, transparent: true, opacity: .32, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(m); const a = rnd() * Math.PI * 2, e = .12 + rnd() * .25;
    sp.position.set(Math.cos(a) * Math.cos(e) * 480, Math.sin(e) * 480, Math.sin(a) * Math.cos(e) * 480);
    sp.scale.set(260 + rnd() * 200, 90 + rnd() * 60, 1); sp.userData = { a, e, sp: (.004 + rnd() * .004) * (rnd() < .5 ? 1 : -1) };
    sky.add(sp); clouds.push(sp);
  }
  const [mc, mx] = cvs(128, 128);
  const halo = mx.createRadialGradient(64, 64, 0, 64, 64, 64);
  halo.addColorStop(0, 'rgba(255,255,255,1)'); halo.addColorStop(.12, 'rgba(240,244,255,1)'); halo.addColorStop(.16, 'rgba(200,210,255,.35)'); halo.addColorStop(.45, 'rgba(150,160,255,.08)'); halo.addColorStop(1, 'rgba(150,160,255,0)');
  mx.fillStyle = halo; mx.fillRect(0, 0, 128, 128);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(mc), color: 0xffffff, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  moon.position.set(-34, 56, 30).normalize().multiplyScalar(500); moon.scale.set(70, 70, 1); sky.add(moon);
  return {
    moon, objects: [moon, ...clouds],
    update(dt, dusk = 0) {
      for (const sp of clouds) { const u = sp.userData; u.a += u.sp * dt; sp.position.set(Math.cos(u.a) * Math.cos(u.e) * 480, Math.sin(u.e) * 480, Math.sin(u.a) * Math.cos(u.e) * 480); sp.material.color.setHex(0x7a6fb8).lerp(new THREE.Color(0xe0907e), dusk); }
      moon.material.opacity = 1 - dusk * .7;
    },
  };
}

/* ------------------------------------------------------------------ */
/* People: real adult proportions (head about 1/7.5 of the height)     */
/* ------------------------------------------------------------------ */
// All sizes are for a figure 1 unit tall standing on y = 0, then scaled to the person's height.
// Legs hang from a hip pivot and arms from a shoulder pivot, so they can swing.
const HIP_Y = .5, SHOULDER_Y = .812;
function headGeo() {
  const g = new THREE.SphereGeometry(1, 18, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const low = Math.max(0, -y);                       // narrower jaw and chin below the cheekbones
    x *= .047 * (1 - .3 * low * low); z *= .056 * (1 - .12 * low);
    if (z > 0) z *= 1 + .08 * Math.max(0, -y - .2);    // chin sits a little forward
    if (z < 0 && y > -.2) z *= 1.08;                    // fuller back of the skull
    y *= .071;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g.translate(0, .932, 0);
}
export function humanParts({ female = false, long = false } = {}) {
  const sw = female ? .098 : .112;                                         // half shoulder width
  const torsoProf = female
    ? [[0, .56], [.078, .56], [.07, .6], [.068, .64], [.078, .7], [.088, .74], [.09, .78], [.082, .81], [.05, .832], [.026, .84], [0, .845]]
    : [[0, .56], [.082, .56], [.078, .6], [.082, .66], [.092, .72], [.098, .77], [.096, .805], [.06, .83], [.03, .842], [0, .848]];
  const torso = new THREE.LatheGeometry(torsoProf.map(([a, b]) => V2(a, b)), 20).scale(1, 1, .62);
  const shoulders = [-1, 1].map(s => new THREE.SphereGeometry(.034, 12, 8).scale(1, .85, .9).translate(s * (sw - .022), .8, 0));
  const collar = Cyl(.03, .034, .018, 14, true).translate(0, .838, -.002);
  const pelvisProf = female
    ? [[0, .455], [.07, .455], [.098, .5], [.094, .56], [.078, .62], [0, .625]]
    : [[0, .455], [.07, .455], [.09, .5], [.088, .56], [.08, .615], [0, .62]];
  const pelvis = new THREE.LatheGeometry(pelvisProf.map(([a, b]) => V2(a, b)), 18).scale(1, 1, .68);
  const belt = Cyl(.083, .083, .012, 18, true).scale(1, 1, .68).translate(0, .6, 0);
  const neck = Cyl(.024, .028, .06, 10).translate(0, .855, -.004);
  const ears = [-1, 1].map(s => new THREE.SphereGeometry(1, 8, 6).scale(.006, .017, .011).translate(s * .046, .93, -.002));
  const nose = new THREE.ConeGeometry(.01, .024, 4).rotateX(Math.PI / 2 + .35).translate(0, .924, .058);
  const eyes = [-1, 1].map(s => new THREE.SphereGeometry(.0062, 8, 6).translate(s * .0165, .941, .049));
  const brows = [-1, 1].map(s => Box(.017, .004, .006).rotateZ(-s * .12).translate(s * .0175, .952, .051));
  // hair: a cap that covers the crown and the back of the head, plus a fall of hair for long styles
  const hairCap = new THREE.SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI * .56).scale(.0505, .074, .06).rotateX(-.42).translate(0, .938, -.004);
  const hair = [hairCap];
  if (long) hair.push(new THREE.CapsuleGeometry(.04, .11, 4, 14).scale(1.08, 1, .5).translate(0, .86, -.045),   // hair falling down the back
    ...[-1, 1].map(s => new THREE.CapsuleGeometry(.013, .06, 3, 8).rotateZ(s * .06).translate(s * .041, .905, -.014)));   // strands framing the face
  // a leg in its hip-pivot frame: thigh tapers to the knee, trousers fall straight to the shoe
  const leg = mergeGeometries([Cyl(.036, .05, .22, 12).translate(0, -.11, 0), new THREE.SphereGeometry(.036, 10, 6).translate(0, -.22, .004), Cyl(.03, .036, .22, 12).translate(0, -.33, 0)].map(clean));
  const shoe = mergeGeometries([RBx(.046, .034, .1, .014).translate(0, -.478, .022), RBx(.046, .012, .108, .005).translate(0, -.49, .022)].map(clean));
  // an arm in its shoulder-pivot frame (hanging straight down); the forearm has its own elbow pivot at y = -.19
  const sleeve = Cyl(.033, .036, .11, 12).translate(0, -.05, 0);
  const upper = Cyl(.025, .029, .19, 10).translate(0, -.095, 0);
  const fore = mergeGeometries([new THREE.SphereGeometry(.024, 10, 6).translate(0, 0, 0), Cyl(.018, .024, .15, 10).translate(0, -.075, 0),
    RBx(.022, .062, .042, .01).translate(0, -.18, .004), RBx(.012, .03, .014, .005).rotateZ(.3).translate(.014, -.16, .018)].map(clean));
  return {
    sw,
    shirt: mergeGeometries([torso, collar, ...shoulders].map(clean)), pants: mergeGeometries([pelvis].map(clean)), belt: clean(belt),
    skin: mergeGeometries([neck, headGeo(), nose, ...ears].map(clean)), eyes: mergeGeometries([...eyes, ...brows].map(clean)),
    hair: mergeGeometries(hair.map(clean)), leg, shoe, sleeve: clean(sleeve), upper: clean(upper), fore,
  };
}
const HP = {};
const humanCached = (female, long) => HP[`${female}${long}`] ??= humanParts({ female, long });

export function makePerson({ shirt = 0x4264d6, pants = 0x262a3a, skin, hair = 0x121010, long = false, work = false, height } = {}) {
  const n = personN++, female = long;
  const H = height ?? (female ? 1.0 : 1.05) * (.97 + ((n * 37) % 10) / 100);
  const G = humanCached(female, long);
  const skinC = skin ?? SKINS[n % SKINS.length];
  const fabric = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const ms = {
    shirt: fabric(shirt), pants: fabric(pants, .85), belt: fabric(0x1a1410, .5),
    skin: new THREE.MeshStandardMaterial({ color: skinC, roughness: .55 }), eyes: fabric(0x120c0a, .3),
    hair: new THREE.MeshStandardMaterial({ color: hair, roughness: .6 }), shoe: new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: .45 }),
  };
  const g = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(H); g.add(body);
  const mesh = (geo, m, parent, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };
  mesh(G.shirt, ms.shirt, body); mesh(G.pants, ms.pants, body); mesh(G.belt, ms.belt, body, false);
  const head = new THREE.Group(); head.position.y = .86; body.add(head);      // the head turns about the neck
  const hd = new THREE.Group(); hd.position.y = -.86; head.add(hd);
  mesh(G.skin, ms.skin, hd); mesh(G.eyes, ms.eyes, hd, false); mesh(G.hair, ms.hair, hd);
  const legs = [-1, 1].map(s => { const L = new THREE.Group(); L.position.set(s * .045, HIP_Y, 0); body.add(L); mesh(G.leg, ms.pants, L); mesh(G.shoe, ms.shoe, L); return L; });
  const arm = s => {
    const a = new THREE.Group(); a.position.set(s * (G.sw - .012), SHOULDER_Y - .012, 0); a.rotation.z = s * .06; body.add(a);
    mesh(G.sleeve, ms.shirt, a); mesh(G.upper, ms.skin, a);
    const f = new THREE.Group(); f.position.y = -.19; a.add(f); mesh(G.fore, ms.skin, f);
    a.userData.fore = f; return a;
  };
  g.userData = { head, armL: arm(-1), armR: arm(1), legs, ph: n * 1.7, work };
  return g;
}
export function animatePerson(p, t) {
  const u = p.userData, ph = u.ph;
  u.head.rotation.y = Math.sin(t * .45 + ph) * .3 + Math.sin(t * 1.3 + ph * 2) * .05;
  u.head.rotation.x = Math.sin(t * .33 + ph) * .05 + (u.work ? .18 : .02);
  u.armL.rotation.x = Math.sin(t * .9 + ph) * .04; u.armL.userData.fore.rotation.x = -.12;
  if (u.work) {   // scanning and typing at the till: upper arm forward, elbow bent
    const k = .5 + .5 * Math.sin(t * 2.3 + ph);
    u.armR.rotation.x = -.45 - .2 * k; u.armR.userData.fore.rotation.x = -1.0 - .25 * k;
    u.armL.rotation.x = -.3; u.armL.userData.fore.rotation.x = -.9;
  } else { u.armR.rotation.x = Math.sin(t * .9 + ph + 1) * .04; u.armR.userData.fore.rotation.x = -.12; }
  const breathe = Math.sin(t * 1.6 + ph) * .003;
  p.position.y = (u.y0 ??= p.position.y) + breathe;
}

/** people walking along the footpaths: a few InstancedMeshes per body part, so a whole crowd costs about a dozen draw calls */
export function buildCrowd(scene, paths, rnd, n = 24) {
  const GM = humanCached(false, false), GF = humanCached(true, true);
  const mat = r => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: r });
  const nF = Math.floor(n * .45), split = [{ G: GM, n: n - nF }, { G: GF, n: nF }];
  const SHIRTS = [0xf2f0ea, 0x6f8fb8, 0x8a2a36, 0xc9a24a, 0x2f6a52, 0xb0577f, 0x34467a, 0xe2dccb, 0x7a5232, 0x2a2e38, 0xc8643c, 0x9aa0a8];
  const PANTS = [0x22252f, 0x2e3a5a, 0x4a4036, 0x1a1c22, 0x6a6052, 0x3a3540, 0x5a6270];
  const walkers = [], groups = [];
  /* umbrellas for the rain: mostly black, as most are in Kerala, with a few colours */
  const UMB = [0x16171b, 0x16171b, 0x16171b, 0x1b1d24, 0x1d2742, 0x5a1a22, 0x1f3a2c, 0x6b3a6e];
  const umbGeo = (() => {
    const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(V2(.36 * t, .11 * (1 - Math.pow(t, 1.7)) - (t > .92 ? (t - .92) * .25 : 0))); }
    const canopy = new THREE.LatheGeometry(prof, 8); canopy.translate(0, 1.15, 0);
    const tip = new THREE.CylinderGeometry(.006, .006, .05, 5); tip.translate(0, 1.285, 0);
    // shaft from the raised hand up to the canopy's centre
    const hand = V3(.115, .49, .21), top = V3(0, 1.2, 0), mid = hand.clone().add(top).multiplyScalar(.5);
    const shaft = new THREE.CylinderGeometry(.008, .008, hand.distanceTo(top), 5);
    shaft.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), top.clone().sub(hand).normalize())); shaft.translate(mid.x, mid.y, mid.z);
    const grip = new THREE.CylinderGeometry(.014, .014, .07, 6); grip.translate(hand.x, hand.y + .02, hand.z);
    const parts = [canopy, tip, shaft, grip].map(q => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; });
    return mergeGeometries(parts);
  })();
  split.forEach(({ G, n: cnt }) => {
    const im = (geo, per, r) => { const m = new THREE.InstancedMesh(geo, mat(r), cnt * per); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
    const umb = new THREE.InstancedMesh(umbGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, side: THREE.DoubleSide }), cnt);
    umb.castShadow = false; umb.receiveShadow = false; umb.frustumCulled = false; scene.add(umb);
    const P_ = { shirt: im(G.shirt, 1, .9), pants: im(G.pants, 1, .85), skin: im(G.skin, 1, .55), hair: im(G.hair, 1, .6), leg: im(G.leg, 2, .85), shoe: im(G.shoe, 2, .45), sleeve: im(G.sleeve, 2, .9), arm: im(mergeGeometries([G.upper, G.fore.clone().translate(0, -.19, 0)]), 2, .55) };
    const ws = [];
    for (let i = 0; i < cnt; i++) {
      const path = paths[Math.floor(rnd() * paths.length)];
      const w = { path, u: rnd(), dir: rnd() < .5 ? 1 : -1, sp: .5 + rnd() * .28, ph: rnd() * 6.28, side: rnd() < .5 ? 1 : -1, sc: (G === GF ? 1.0 : 1.05) * (.95 + rnd() * .08), umb: rnd() < .7 };
      umb.setColorAt(i, new THREE.Color(UMB[Math.floor(rnd() * UMB.length)]));
      const shirt = new THREE.Color(SHIRTS[Math.floor(rnd() * SHIRTS.length)]), skin = new THREE.Color(SKINS[Math.floor(rnd() * SKINS.length)]), pants = new THREE.Color(PANTS[Math.floor(rnd() * PANTS.length)]);
      P_.shirt.setColorAt(i, shirt); P_.pants.setColorAt(i, pants); P_.skin.setColorAt(i, skin); P_.hair.setColorAt(i, new THREE.Color(rnd() < .85 ? 0x110d0b : 0x56524e));
      for (const k of [0, 1]) { P_.leg.setColorAt(i * 2 + k, pants); P_.shoe.setColorAt(i * 2 + k, new THREE.Color(0x17130f)); P_.sleeve.setColorAt(i * 2 + k, shirt); P_.arm.setColorAt(i * 2 + k, skin); }
      ws.push(w);
    }
    Object.values(P_).forEach(m => { m.instanceColor.needsUpdate = true; }); umb.instanceColor.needsUpdate = true;
    groups.push({ P_, ws, G, umb }); walkers.push(...ws);
  });
  const B = new THREE.Matrix4(), L = new THREE.Matrix4(), T = new THREE.Matrix4(), R = new THREE.Matrix4(), UM = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(), s = V3();
  let shown = 0;
  return {
    meshes: groups.flatMap(gr => [...Object.values(gr.P_), gr.umb]),
    /** rain 0…1: walkers with an umbrella open it and raise their right arm */
    update(dt, vis = 1, rain = 0) {
      shown = 0;
      const open = rain < .02 ? 0 : Math.min(1, rain * 2.5);
      for (const { P_, ws, G, umb } of groups) {
        ws.forEach((w, i) => {
          const [x1, z1, x2, z2, off] = w.path, len = Math.hypot(x2 - x1, z2 - z1);
          w.u += w.dir * w.sp * dt / len;
          if (w.u > 1) { w.u = 1; w.dir = -1; } else if (w.u < 0) { w.u = 0; w.dir = 1; }
          w.ph += w.sp * dt * 8.2;
          const hz = z1 === z2, ox = hz ? 0 : off * w.side, oz = hz ? off * w.side : 0;
          p.set(x1 + (x2 - x1) * w.u + ox, Math.abs(Math.cos(w.ph)) * .012, z1 + (z2 - z1) * w.u + oz);
          q.setFromAxisAngle(Y_AXIS, Math.atan2((x2 - x1) * w.dir, (z2 - z1) * w.dir));
          s.setScalar(w.sc * (shown++ < walkers.length * vis ? 1 : .0001));
          B.compose(p, q, s);
          P_.shirt.setMatrixAt(i, B); P_.pants.setMatrixAt(i, B); P_.skin.setMatrixAt(i, B); P_.hair.setMatrixAt(i, B);
          const ho = w.umb ? open : 0;
          if (ho > .001) UM.copy(B).multiply(T.makeScale(ho, .4 + .6 * ho, ho)); else UM.makeScale(0, 0, 0);
          umb.setMatrixAt(i, UM);
          const sw = Math.sin(w.ph) * .42;
          for (const k of [0, 1]) {
            const sg = k ? 1 : -1, hold = k === 1 ? ho : 0;
            L.copy(B).multiply(T.makeTranslation(sg * .045, HIP_Y, 0)).multiply(R.makeRotationX(sg * sw)); P_.leg.setMatrixAt(i * 2 + k, L); P_.shoe.setMatrixAt(i * 2 + k, L);
            L.copy(B).multiply(T.makeTranslation(sg * (G.sw - .012), SHOULDER_Y - .012, 0)).multiply(R.makeRotationX(-sg * sw * .7 * (1 - hold) - .62 * hold)).multiply(T.makeRotationZ(sg * .06));
            P_.sleeve.setMatrixAt(i * 2 + k, L); P_.arm.setMatrixAt(i * 2 + k, L);
          }
        });
        Object.values(P_).forEach(m => { m.instanceMatrix.needsUpdate = true; }); umb.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Real surfaces: paving, open ground, product packaging               */
/* ------------------------------------------------------------------ */
/** concrete paving slabs with worn joints and stains */
export function pavingTex() {
  const [c, x] = cvs(512, 512), r = mulberry(31);
  x.fillStyle = '#8a8a86'; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const k = 132 + Math.floor(r() * 10); x.fillStyle = `rgb(${k},${k - 1},${k - 4})`; x.fillRect(i * 64 + 1, j * 64 + 1, 62, 62);
  }
  noise(x, 512, 512, 22000, .35, ['#6e6e6a', '#a3a39e', '#5a5a57', '#b2b0aa'], r);
  for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); x.save(); x.translate(r() * 512, r() * 512); x.scale(20 + r() * 50, 12 + r() * 30); g.addColorStop(0, 'rgba(40,38,34,.22)'); g.addColorStop(1, 'rgba(40,38,34,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
  x.fillStyle = 'rgba(60,60,56,.35)'; for (let i = 0; i <= 8; i++) { x.fillRect(i * 64 - 1, 0, 2, 512); x.fillRect(0, i * 64 - 1, 512, 2); }
  return tex(c, 1, 1);
}
/** open ground: patchy dry grass and earth */
export function groundTex() {
  const [c, x] = cvs(512, 512), r = mulberry(17);
  x.fillStyle = '#3d4a2e'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { const px = r() * 512, py = r() * 512, rad = 20 + r() * 70; const g = x.createRadialGradient(px, py, 0, px, py, rad); const earth = r() < .45; g.addColorStop(0, earth ? 'rgba(92,78,58,.55)' : 'rgba(70,88,48,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); }
  noise(x, 512, 512, 30000, .5, ['#2c3620', '#56643c', '#6b5c44', '#48552f'], r);
  return tex(c, 1, 1);
}
/** a row of product packs printed side by side: rice, atta, tea, oil, soap, biscuits, milk, dal (generic, no real brands) */
export const PACKS = 8;
export function packTex() {
  const W = 256, H = 384, [c, x] = cvs(W * PACKS, H), r = mulberry(41);
  const designs = [
    ['#f3efe4', '#b3262e', 'RICE', 'Basmati · 5 kg'], ['#e9b949', '#7a3b12', 'ATTA', 'Whole wheat'], ['#1f5e3a', '#f4d36b', 'TEA', 'Strong · 500 g'], ['#f6c21c', '#1d4f9a', 'OIL', 'Sunflower · 1 L'],
    ['#2f7fd0', '#ffffff', 'SOAP', 'Fresh · 4 pack'], ['#c8392b', '#ffe7b0', 'BISCUITS', 'Glucose'], ['#ffffff', '#1d5fb8', 'MILK', 'Toned · 1 L'], ['#e6702a', '#fff6e6', 'DAL', 'Toor · 1 kg'],
  ];
  designs.forEach(([bg, fg, name, sub], i) => {
    const ox = i * W;
    const g = x.createLinearGradient(ox, 0, ox + W, 0); g.addColorStop(0, bg); g.addColorStop(.5, bg); g.addColorStop(1, 'rgba(0,0,0,.25)');
    x.fillStyle = bg; x.fillRect(ox, 0, W, H); x.fillStyle = g; x.globalAlpha = .35; x.fillRect(ox, 0, W, H); x.globalAlpha = 1;
    x.fillStyle = fg; x.fillRect(ox, 40, W, 10); x.fillRect(ox, H - 70, W, 6);
    x.beginPath(); x.ellipse(ox + W / 2, 170, 92, 62, 0, 0, 7); x.fillStyle = fg; x.globalAlpha = .9; x.fill(); x.globalAlpha = 1;
    x.fillStyle = bg; x.font = FONT(800, name.length > 5 ? 38 : 54); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, ox + W / 2, 172);
    x.fillStyle = fg; x.font = FONT(600, 26); x.fillText(sub, ox + W / 2, 282);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(ox + W - 74, H - 52, 58, 34); x.fillStyle = '#111';               // barcode
    for (let b = 0; b < 18; b++) x.fillRect(ox + W - 70 + b * 3, H - 48, r() < .5 ? 1 : 2, 26);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(ox + 14, 0, 18, H);                                               // sheen on the pack
  });
  const t = tex(c); t.anisotropy = 4; return t;
}

/* ------------------------------------------------------------------ */
/* Classic style people (the original stylised figures, for the Classic look) */
/* ------------------------------------------------------------------ */
const SKINS_CLASSIC = [0x8d5a3b, 0x6e4329, 0xa7714c, 0x7b4d31, 0x5c3a24];
let personClassicN = 0;
export function makePersonClassic({ shirt = 0x4264d6, pants = 0x262a3a, skin, hair = 0x121010, long = false, work = false } = {}) {
  const n = personClassicN++;
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .75 });
  const ms = { shirt: mat(shirt), pants: mat(pants), skin: mat(skin ?? SKINS_CLASSIC[n % SKINS_CLASSIC.length]), hair: mat(hair), shoe: mat(0x1a1716) };
  const g = new THREE.Group(), body = new THREE.Group();
  for (const sx of [-.058, .058]) { P(body, RBx(.08, .05, .15, .02), 'shoe', sx, .025, .02); P(body, new THREE.CapsuleGeometry(.05, .34, 3, 8), 'pants', sx, .26, 0); }
  P(body, RBx(.2, .12, .13, .04), 'pants', 0, .47, 0);
  const prof = long
    ? [[0, 0], [.14, 0], [.125, .12], [.1, .3], [.105, .4], [.12, .5], [.135, .56], [.14, .58], [.1, .61], [0, .615]]
    : [[0, 0], [.095, 0], [.1, .06], [.112, .18], [.13, .27], [.14, .31], [.1, .34], [0, .345]];
  const torso = new THREE.LatheGeometry(prof.map(([a, b]) => V2(a, b)), 16); torso.scale(1, 1, .66);
  P(body, torso, 'shirt', 0, long ? .2 : .465, 0);
  P(body, Cyl(.032, .036, .07, 8), 'skin', 0, .83, 0);
  const baked = bake(body);
  for (const k in baked) { const m = new THREE.Mesh(baked[k], ms[k]); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const head = new THREE.Group(); head.position.set(0, .86, 0); g.add(head);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(.083, 18, 14), ms.skin); hd.scale.set(1, 1.15, 1.02); hd.position.y = .09; hd.castShadow = true; head.add(hd);
  const nose = new THREE.Mesh(Box(.022, .03, .03), ms.skin); nose.position.set(0, .085, .085); head.add(nose);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(.089, 18, 10, 0, Math.PI * 2, 0, Math.PI * .5), ms.hair); hr.scale.set(1, 1.15, 1.06); hr.position.set(0, .1, -.006); hr.rotation.x = -.25; head.add(hr);
  if (long) { const pl = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .2, 3, 8), ms.hair); pl.position.set(0, .0, -.075); head.add(pl); }
  const arm = side => {
    const a = new THREE.Group(); a.position.set(side * .165, .785, 0); a.rotation.z = side * .07; g.add(a);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(.042, .12, 3, 8), ms.shirt); up.position.y = -.08; a.add(up);
    const fo = new THREE.Mesh(new THREE.CapsuleGeometry(.033, .14, 3, 8), ms.skin); fo.position.y = -.25; a.add(fo);
    const hn = new THREE.Mesh(new THREE.SphereGeometry(.036, 10, 8), ms.skin); hn.position.y = -.36; a.add(hn);
    [up, fo, hn].forEach(m => { m.castShadow = true; }); return a;
  };
  g.userData = { head, armL: arm(-1), armR: arm(1), ph: n * 1.7, work };
  return g;
}
export function animatePersonClassic(p, t) {
  const u = p.userData, ph = u.ph;
  u.head.rotation.y = Math.sin(t * .45 + ph) * .38 + Math.sin(t * 1.3 + ph * 2) * .06;
  u.head.rotation.x = Math.sin(t * .33 + ph) * .06 - .04;
  u.armL.rotation.x = Math.sin(t * .9 + ph) * .05;
  if (u.work) u.armR.rotation.x = -.55 - .4 * (.5 + .5 * Math.sin(t * 2.3 + ph));
  else u.armR.rotation.x = Math.sin(t * .9 + ph + 1) * .05;
  p.position.y = (p.userData.y0 ??= p.position.y) + Math.sin(t * 1.6 + ph) * .003;
}


/* ------------------------------------------------------------------ */
/* Monsoon rain: falling streaks around the camera and splashes on the */
/* ground. Both are animated entirely on the GPU (one draw call each). */
/* ------------------------------------------------------------------ */
/**
 * @param {THREE.Scene} scene
 * @param {{ drops?: number, splashes?: number, mask?: [number, number, number, number, number, number] }} o
 *   mask: an axis-aligned box (minX, minY, minZ, maxX, maxY, maxZ) where no rain falls (an open-roofed interior)
 */
export function buildRain(scene, { drops = 6000, splashes = 260, mask = [0, 0, 0, 0, 0, 0] } = {}) {
  const rnd = mulberry(91);
  const BOX = V3(46, 30, 46);
  const U = {
    uTime: { value: 0 }, uOp: { value: 0 }, uCam: { value: V3() }, uBox: { value: BOX },
    uSpeed: { value: 16 }, uLen: { value: .5 }, uWind: { value: V3(1.8, 0, .8) },
    uMaskA: { value: V3(mask[0], mask[1], mask[2]) }, uMaskB: { value: V3(mask[3], mask[4], mask[5]) },
    uCol: { value: new THREE.Color(0xc4d2e8) }, uFlash: { value: 0 },
  };
  /* streaks: a thin quad per drop, turned to face the camera and stretched along the fall */
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 2, 1, 3]);
  const g = new THREE.InstancedBufferGeometry().copy(quad); g.instanceCount = drops;
  const off = new Float32Array(drops * 3);
  for (let i = 0; i < drops; i++) off.set([rnd(), rnd(), rnd()], i * 3);
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform float uTime, uSpeed, uLen, uOp; uniform vec3 uCam, uBox, uWind, uMaskA, uMaskB;
      attribute vec3 aOff;
      varying float vA;
      void main() {
        vec3 base = uCam - uBox * .5;
        float sp = uSpeed * (.85 + aOff.x * .3);
        vec3 head = aOff * uBox + vec3(uWind.x, -sp, uWind.z) * uTime;
        head = base + mod(head - base, uBox);
        vec3 dir = normalize(vec3(uWind.x, -sp, uWind.z));
        float d = distance(head, uCam);
        vec3 p = head - dir * uLen * (.7 + .6 * aOff.y) * position.y;
        vec3 side = normalize(cross(dir, head - uCam));
        p += side * position.x * max(.005, d * .0016);
        vA = uOp * smoothstep(1.3, 3.4, d) * (1. - smoothstep(14., 24., d)) * (.5 + .5 * aOff.z);
        if (all(greaterThan(head, uMaskA)) && all(lessThan(head, uMaskB))) vA = 0.;
        vA *= mix(1., .1, position.y);   // bright at the falling end, fading along the tail
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform float uFlash; varying float vA;
      void main() { gl_FragColor = vec4(uCol * (1. + uFlash * 2.), vA * .5); }`,
  });
  const lines = new THREE.Mesh(g, mat); lines.frustumCulled = false; lines.renderOrder = 5; scene.add(lines);

  /* splashes: flat expanding rings on the ground, each re-placed at a new random spot every cycle */
  const ring = new THREE.RingGeometry(.72, 1, 18, 1); ring.rotateX(-Math.PI / 2);
  const sg = new THREE.InstancedBufferGeometry().copy(ring); sg.instanceCount = splashes;
  const seed = new Float32Array(splashes * 3);
  for (let i = 0; i < splashes; i++) seed.set([rnd() * 100, rnd() * 100, rnd()], i * 3);
  sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
  const US = { ...U, uFocus: { value: V3() }, uRad: { value: 13 } };
  const smat = new THREE.ShaderMaterial({
    uniforms: US, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      uniform float uTime, uOp, uRad; uniform vec3 uFocus, uCam, uMaskA, uMaskB;
      attribute vec3 aSeed;
      varying float vA;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float t = uTime * 1.6 + aSeed.z, c = floor(t), f = fract(t);
        vec2 r = vec2(h(aSeed.xy + c), h(aSeed.yx + c * 1.7)) * 2. - 1.;
        vec3 w = vec3(uFocus.x + r.x * uRad, .045, uFocus.z + r.y * uRad);
        float s = .03 + f * .13;
        vec3 p = w + position * s;
        vA = uOp * (1. - f) * (1. - f) * (1. - smoothstep(10., 22., distance(w, uCam)));
        if (all(greaterThan(w, uMaskA)) && all(lessThan(w, uMaskB))) vA = 0.;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; varying float vA;
      void main() { gl_FragColor = vec4(uCol, vA * .6); }`,
  });
  const spl = new THREE.Mesh(sg, smat); spl.frustumCulled = false; spl.renderOrder = 4; scene.add(spl);

  const fwd = V3();
  return {
    objects: [lines, spl],
    /** k: 0 dry … 1 heavy rain; flash: lightning 0…1 */
    update(time, camera, k, flash = 0) {
      const on = k > .005;
      lines.visible = spl.visible = on;
      if (!on) return;
      U.uTime.value = time; U.uOp.value = k; U.uFlash.value = flash;
      U.uCam.value.copy(camera.position);
      camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1); fwd.normalize();
      // splashes sit on the ground where the camera is looking, a little way out
      const reach = Math.min(14, 4 + camera.position.y * .9);
      US.uFocus.value.set(camera.position.x + fwd.x * reach, 0, camera.position.z + fwd.z * reach);
    },
  };
}
