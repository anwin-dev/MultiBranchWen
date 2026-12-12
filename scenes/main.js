/* eslint-disable */
// Scroll / WebGL choreography for this page, copied verbatim from retail-daddy-3d/index.html.
// The CDN globals (gsap, ScrollTrigger, Lenis, THREE) are now npm imports;
// the code body below is unchanged from the original <script> tags.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';
import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  RBx, poolTex, asphaltTex, cartonTex, corrugatedTex, hazardTex, tileTex, keyboardTex, storeTex, awningTex, signTex, facadeTextures,
  makeTruck, buildTraffic, placeInstances, makeScooter, makeSedan, vehicleMats, makePerson, animatePerson, makePersonClassic, animatePersonClassic, buildStreetLights, buildTrees, makeForklift,
  nightEnvScene, wetRoughnessTex, buildStreaks, buildSkyExtras, buildCrowd, pavingTex, groundTex, packTex, PACKS, buildRain,
} from './models.js';
import { createSound } from './audio.js';
import { createTour, lightsStops } from './tour.js';
import { buildFestival, FESTS } from './festival.js';

export default async function init() {
// Expose the globals exactly as the CDN <script> tags did (some code checks window.Lenis etc.)
Object.assign(window, { gsap, ScrollTrigger, Lenis });

// ---- original <script type="module"> ----
gsap.registerPlugin(ScrollTrigger, Flip);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobileQ = matchMedia('(max-width: 820px)');
const lowPower = mobileQ.matches || /Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 4;

/* ------------------------------------------------------------------ */
/* Smooth scroll                                                       */
/* ------------------------------------------------------------------ */
const lenis = reduce ? null : new Lenis({ lerp: 0.085, smoothWheel: true });
if (lenis) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
window.lenis = lenis;
const scrollToY = (y, d = 1.6) => lenis ? lenis.scrollTo(y, { duration: d }) : scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
let chapterY = () => 0;
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href'); if (id.length < 2) { e.preventDefault(); return; }
  const el = document.querySelector(id); if (!el) return;
  e.preventDefault();
  if (el.classList.contains('ch')) scrollToY(chapterY(+el.dataset.i));
  else scrollToY(el.getBoundingClientRect().top + scrollY);
});

await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const backOut = t => { const c = 1.9; const u = t - 1; return t <= 0 ? 0 : 1 + (c + 1) * u * u * u + c * u * u; };
const win = (v, a = 20) => clamp01(v * a) * clamp01((1 - v) * a);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(11);
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
const RB = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
const clay = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
/* Two looks: 'real' (default) and 'classic' (the original stylised city), switched from the header.
   lookMat(material, classicValues) remembers the classic values; the material's current values are the real ones. */
const LOOKS = [], LOOKC = [], LOOK_REAL = [], LOOK_CLASSIC = [];
function lookMat(m, classic) { const real = {}; for (const k in classic) { const v = m[k]; real[k] = v && v.isColor ? v.getHex() : v; } LOOKS.push({ m, real, classic }); return m; }
function LC(color, classicHex) { LOOKC.push([color, color.getHex(), classicHex]); return color; }
let HEMI_K = 1.0;
const glow = (hex, k = 2.2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });
function part(parent, geo, mat, x, y, z, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; }
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const F = (w, s) => `${w} ${s}px "Plus Jakarta Sans", sans-serif`;
const FM = s => `500 ${s}px "JetBrains Mono", monospace`;

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' }); }
catch (e) { root.classList.add('no3d'); }
const has3D = !!renderer;
let W = innerWidth, H = innerHeight, portrait = W / H < 0.9;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 1200);
let composer = null, bloom = null, ENV_REAL = null, ENV_CLASSIC = null;
if (has3D) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.setSize(W, H);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // redrawn every other frame in frame(): halves the shadow cost
  renderer.localClippingEnabled = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  ENV_REAL = pmrem.fromScene(nightEnvScene(), 0.02).texture;   // cars, glass and wet roads reflect a night city
  ENV_CLASSIC = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = ENV_REAL;
  scene.environmentIntensity = 0.5;
  if (!lowPower) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.75, 0.5, 0.9);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
}
const FOG_NIGHT = LC(new THREE.Color(0x141b30), 0x141063), FOG_DUSK = new THREE.Color(0x6a3d7e);
scene.fog = new THREE.Fog(FOG_NIGHT.clone(), 75, 230);

/* sky dome */
const skyU = { top: { value: new THREE.Color(0x03050c) }, mid: { value: FOG_NIGHT.clone() }, bot: { value: LC(new THREE.Color(0x0a0d16), 0x0b0930) } };
const SKY_N = { top: LC(new THREE.Color(0x03050c), 0x04031a), mid: FOG_NIGHT.clone() }, SKY_D = { top: new THREE.Color(0x231a6b), mid: new THREE.Color(0xe07a6a) };
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0. ? mix(mid, top, smoothstep(0., .5, h)) : mix(mid, bot, smoothstep(0., -.15, h)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
sky.renderOrder = -1; scene.add(sky);
let stars;
{
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = rnd() * Math.PI * 2, ph = 0.08 + rnd() * 1.3; p.set([Math.cos(th) * Math.cos(ph) * 520, Math.sin(ph) * 520, Math.sin(th) * Math.cos(ph) * 520], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd0ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 }));
  sky.add(stars);
}
const skyX = buildSkyExtras(sky);

/* lights */
const hemi = lookMat(new THREE.HemisphereLight(0xa6b4d2, 0x1c1b1f, 1.0), { groundColor: 0x120c3a }); scene.add(hemi);
const HEMI_N = LC(new THREE.Color(0xa6b4d2), 0x6f86ff), HEMI_D = new THREE.Color(0xffa48a);
const moon = new THREE.DirectionalLight(0xc6cfe6, 1.5);
moon.position.set(-34, 56, 30); moon.target.position.set(-4, 0, -6);
moon.castShadow = !lowPower;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 160 });
moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
scene.add(moon, moon.target);
const MOON_N = LC(new THREE.Color(0xc6cfe6), 0xb8c6ff), MOON_D = new THREE.Color(0xffb48c);

/* ------------------------------------------------------------------ */
/* Textures                                                            */
/* ------------------------------------------------------------------ */
function makeWinTex() {
  const [c, x] = cvs(128, 128); x.fillStyle = '#0c0f30'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const r = rnd(); x.fillStyle = r < .38 ? '#ffcf86' : r < .55 ? '#8fdcff' : r < .63 ? '#ffe9c4' : '#1a2152';
    x.fillRect(8 + i * 30, 10 + j * 30, 19, 15);
  }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const winTex = makeWinTex();

/* the real QR for the "pay with your phone" demo (UPI chapter); while it is null the till shows a decorative pattern */
const PAYQR = { id: '', m: null };
function drawQR(x, ox, oy, size, seed = 3, real = true) {
  const q = real && PAYQR.m;
  if (q) {
    const n = q.length, m = size / n, at = Math.round;
    x.fillStyle = '#fff'; x.fillRect(at(ox - 2 * m), at(oy - 2 * m), at(size + 4 * m), at(size + 4 * m));
    x.fillStyle = '#0b0d2a';
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (q[j][i]) {
      const x0 = at(ox + i * m), y0 = at(oy + j * m);
      x.fillRect(x0, y0, at(ox + (i + 1) * m) - x0, at(oy + (j + 1) * m) - y0);
    }
    return;
  }
  const r = mulberry32(seed), n = 25, m = size / n;
  x.fillStyle = '#fff'; x.fillRect(ox - m, oy - m, size + 2 * m, size + 2 * m);
  x.fillStyle = '#0b0d2a';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const inF = (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9);
    if (!inF && r() < .5) x.fillRect(ox + i * m, oy + j * m, Math.ceil(m), Math.ceil(m));
  }
  const finder = (fx, fy) => {
    x.fillStyle = '#0b0d2a'; x.fillRect(ox + fx * m, oy + fy * m, 7 * m, 7 * m);
    x.fillStyle = '#fff'; x.fillRect(ox + (fx + 1) * m, oy + (fy + 1) * m, 5 * m, 5 * m);
    x.fillStyle = '#0b0d2a'; x.fillRect(ox + (fx + 2) * m, oy + (fy + 2) * m, 3 * m, 3 * m);
  };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
}
function tick(x, cx, cy, s, col = '#fff', lw = 10) {
  x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(cx - s * .45, cy); x.lineTo(cx - s * .1, cy + s * .35); x.lineTo(cx + s * .5, cy - s * .35); x.stroke();
}

const SHOP = {
  grocery: { icon: 'cart', col: '#ff8a3d' },
  pharmacy: { icon: 'cross', col: '#1ED62B' },
  cafe: { icon: 'cup', col: '#e0913a' },
  fashion: { icon: 'shirt', col: '#ff5fa2' },
  electronics: { icon: 'bolt', col: '#5b8cff' },
  bakery: { icon: 'bread', col: '#F4DA07' },
};
function iconTex(kind, col) {
  const [c, x] = cvs(128, 128);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
  x.lineWidth = 6; x.strokeStyle = col; x.beginPath(); x.arc(64, 64, 53, 0, 7); x.stroke();
  x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 8; x.lineCap = 'round'; x.lineJoin = 'round';
  const poly = pts => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
  if (kind === 'cart') {
    x.beginPath(); x.moveTo(30, 38); x.lineTo(42, 38); x.lineTo(52, 78); x.lineTo(92, 78); x.lineTo(100, 50); x.lineTo(46, 50); x.stroke();
    x.beginPath(); x.arc(58, 92, 7, 0, 7); x.fill(); x.beginPath(); x.arc(88, 92, 7, 0, 7); x.fill();
  } else if (kind === 'cross') { x.fillRect(52, 28, 24, 72); x.fillRect(28, 52, 72, 24); }
  else if (kind === 'cup') {
    poly([[36, 52], [84, 52], [78, 96], [42, 96]]);
    x.beginPath(); x.arc(86, 68, 11, -Math.PI / 2, Math.PI / 2); x.stroke();
    x.lineWidth = 5; for (const sx of [50, 62, 74]) { x.beginPath(); x.moveTo(sx, 44); x.quadraticCurveTo(sx - 7, 36, sx, 26); x.stroke(); }
  } else if (kind === 'shirt') poly([[44, 32], [56, 28], [64, 38], [72, 28], [84, 32], [102, 50], [90, 62], [84, 56], [84, 98], [44, 98], [44, 56], [38, 62], [26, 50]]);
  else if (kind === 'bolt') poly([[72, 22], [40, 70], [62, 70], [54, 106], [90, 54], [68, 54], [78, 22]]);
  else if (kind === 'bread') {
    x.beginPath(); x.moveTo(32, 92); x.lineTo(32, 64); x.bezierCurveTo(32, 30, 96, 30, 96, 64); x.lineTo(96, 92); x.closePath(); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 5; for (const sx of [50, 64, 78]) { x.beginPath(); x.moveTo(sx - 6, 62); x.lineTo(sx + 6, 50); x.stroke(); }
  }
  return tex(c);
}
const ICON = {}; for (const k in SHOP) ICON[k] = iconTex(SHOP[k].icon, SHOP[k].col);

/* the hero till screen */
const ITEMS = [['Basmati Rice 5 kg', 640], ['Sunflower Oil 1 L', 155], ['Toor Dal 1 kg', 165], ['Tea Powder 500 g', 260], ['Sugar 1 kg', 48]];
const TOTAL = 1268;
/* items the visitor scanned with their own camera (chapter 1) join the sample bill */
const SCANNED = [];
const billTotal = () => TOTAL + SCANNED.reduce((a, r) => a + r[1], 0);
const fitText = (x, s, w) => { if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
const [tc, tx] = cvs(620, 400); const tillTex = tex(tc);
let tillKey = '';
function pill(x, text, right, y, bg, fg) {
  x.font = F(700, 17); const w = x.measureText(text).width + 28;
  x.fillStyle = bg; rr(x, right - w, y, w, 30, 15); x.fill(); x.fillStyle = fg; x.fillText(text, right - w + 14, y + 21);
}
function drawTill(mode, n = 0, q = 0) {
  const key = mode + '|' + n + '|' + q + '|' + SCANNED.length + '|' + PAYQR.id; if (key === tillKey) return; tillKey = key;
  const x = tx, Wd = 620, Hd = 400;
  x.fillStyle = '#0d1134'; x.fillRect(0, 0, Wd, Hd);
  if (mode !== 'off') {
    x.fillStyle = '#4264d6'; x.fillRect(0, 0, Wd, 54);
    x.fillStyle = '#fff'; x.font = F(800, 22); x.fillText('OUTLET Counter', 20, 35);
    x.font = FM(15); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText('Counter 2', 212, 35);
    const off = mode === 'offline';
    pill(x, off ? '● Offline' : '● Online', Wd - 16, 12, off ? '#E90018' : '#0BAA16', '#fff');
    if (mode === 'bill' || off) {
      // the sample bill, then anything the visitor scanned; only the last five rows fit on the screen
      const rows = n >= ITEMS.length && SCANNED.length ? [...ITEMS, ...SCANNED] : ITEMS.slice(0, n);
      const shown = rows.slice(-5), hid = rows.length - shown.length, newest = rows.length > ITEMS.length ? rows.length - 1 : -1;
      const sum = rows.reduce((a, r) => a + r[1], 0);
      if (hid) { x.fillStyle = 'rgba(255,255,255,.5)'; x.font = FM(13); x.fillText(`+ ${hid} more above`, 24, 74); }
      shown.forEach(([nm, a], i) => {
        const y = 94 + i * 42, isNew = hid + i === newest;
        if (isNew) { x.fillStyle = 'rgba(16,204,249,.18)'; x.fillRect(12, y - 28, Wd - 24, 40); x.fillStyle = '#10CCF9'; x.fillRect(12, y - 28, 5, 40); }
        x.fillStyle = isNew ? '#fff' : '#e8eeff'; x.font = F(600, 19); x.fillText(fitText(x, nm, Wd - 190), 24, y);
        x.font = FM(18); x.textAlign = 'right'; x.fillText(inr(a), Wd - 24, y); x.textAlign = 'left';
        x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(24, y + 14, Wd - 48, 1);
      });
      x.fillStyle = '#141a4a'; x.fillRect(0, Hd - 74, Wd, 74);
      x.fillStyle = '#9fb2ff'; x.font = F(600, 18); x.fillText(off ? 'Saved on this computer' : 'Total', 24, Hd - 30);
      x.fillStyle = '#fff'; x.font = F(800, 34); x.textAlign = 'right'; x.fillText(inr(sum), Wd - 24, Hd - 24); x.textAlign = 'left';
      if (off && q > 0) {
        x.fillStyle = '#F4DA07'; rr(x, 24, Hd - 124, 250, 36, 18); x.fill();
        x.fillStyle = '#1a1500'; x.font = F(700, 17); x.fillText(`${q} bill${q > 1 ? 's' : ''} waiting to upload`, 40, Hd - 100);
      }
    } else if (mode === 'qr') {
      x.fillStyle = '#9fb2ff'; x.font = F(600, 20); x.fillText('Pay by UPI', 28, 112);
      x.fillStyle = '#fff'; x.font = F(800, 54); x.fillText(inr(billTotal()), 28, 176);
      x.fillStyle = 'rgba(255,255,255,.7)'; x.font = F(500, 17); x.fillText('Scan with any UPI app', 28, 216);
      x.fillStyle = '#F4DA07'; x.font = FM(15); x.fillText('QR closes in 10:00', 28, 252);
      drawQR(x, 360, 86, 226, 5);
    } else {
      x.fillStyle = '#0BAA16'; x.beginPath(); x.arc(Wd / 2, 168, 62, 0, 7); x.fill(); tick(x, Wd / 2, 168, 64, '#fff', 12);
      x.fillStyle = '#fff'; x.font = F(800, 30); x.textAlign = 'center';
      x.fillText(mode === 'paid' ? 'Paid · ' + inr(billTotal()) : 'All bills uploaded', Wd / 2, 280);
      x.fillStyle = 'rgba(255,255,255,.7)'; x.font = F(500, 18);
      x.fillText(mode === 'paid' ? 'Bill marked paid by itself' : 'In order, with original date and price', Wd / 2, 316); x.textAlign = 'left';
    }
  }
  tillTex.needsUpdate = true;
}
drawTill('off');

/* other tills: simple bill screen */
const smallTillTex = (() => {
  const [c, x] = cvs(310, 200); x.fillStyle = '#0d1134'; x.fillRect(0, 0, 310, 200);
  x.fillStyle = '#4264d6'; x.fillRect(0, 0, 310, 30);
  for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(255,255,255,.22)'; rr(x, 14, 46 + i * 24, 120 + (i % 3) * 30, 9, 4); x.fill(); rr(x, 250, 46 + i * 24, 44, 9, 4); x.fill(); }
  x.fillStyle = '#0BAA16'; rr(x, 14, 168, 282, 20, 8); x.fill();
  return tex(c);
})();

/* QR card that rises out of the till */
const [qcv, qcx] = cvs(340, 420); const qrTex = tex(qcv); let qrKey = '';
function drawQrCard() {
  const key = PAYQR.id + '|' + billTotal(); if (key === qrKey) return; qrKey = key;
  const x = qcx; x.clearRect(0, 0, 340, 420);
  x.fillStyle = '#fff'; rr(x, 0, 0, 340, 420, 26); x.fill();
  x.fillStyle = '#20136F'; x.font = F(800, 26); x.textAlign = 'center'; x.fillText('Pay by UPI', 170, 46);
  drawQR(x, 50, 70, 240, 5);
  x.fillStyle = '#20136F'; x.font = F(800, 40); x.fillText(inr(billTotal()), 170, 382); x.textAlign = 'left';
  qrTex.needsUpdate = true;
}
drawQrCard();

/* the customer's phone */
const [pc, px] = cvs(200, 420); const custTex = tex(pc); let custKey = '';
function drawCust(mode) {
  const ck = mode + '|' + billTotal(); if (ck === custKey) return; custKey = ck;
  const x = px; x.clearRect(0, 0, 200, 420);
  if (mode === 'scan') {
    x.fillStyle = '#10122e'; x.fillRect(0, 0, 200, 420);
    x.fillStyle = '#fff'; x.font = F(700, 17); x.textAlign = 'center'; x.fillText('Scan & pay', 100, 50);
    x.strokeStyle = '#10CCF9'; x.lineWidth = 5; const s = 130, o = 35, y0 = 120, L = 28;
    [[o, y0, 1, 1], [o + s, y0, -1, 1], [o, y0 + s, 1, -1], [o + s, y0 + s, -1, -1]].forEach(([a, b, dx, dy]) => { x.beginPath(); x.moveTo(a, b + dy * L); x.lineTo(a, b); x.lineTo(a + dx * L, b); x.stroke(); });
    x.globalAlpha = .35; drawQR(x, 52, 137, 96, 5, false); x.globalAlpha = 1;
    x.fillStyle = 'rgba(255,255,255,.6)'; x.font = F(500, 14); x.fillText('Point at the QR', 100, 310);
  } else {
    x.fillStyle = '#0BAA16'; x.fillRect(0, 0, 200, 420);
    x.fillStyle = '#fff'; x.beginPath(); x.arc(100, 160, 46, 0, 7); x.fill(); tick(x, 100, 160, 46, '#0BAA16', 9);
    x.fillStyle = '#fff'; x.font = F(800, 30); x.textAlign = 'center'; x.fillText(inr(billTotal()), 100, 262);
    x.font = F(600, 16); x.fillText('Paid', 100, 292);
  }
  x.textAlign = 'left'; custTex.needsUpdate = true;
}
drawCust('scan');

/* queued bill card */
const billCardTex = (() => {
  const [c, x] = cvs(120, 160); x.fillStyle = '#fbfcff'; rr(x, 0, 0, 120, 160, 10); x.fill();
  x.fillStyle = '#F4DA07'; rr(x, 0, 0, 120, 26, 10); x.fill(); x.fillRect(0, 14, 120, 12);
  for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(44,65,85,.25)'; rr(x, 12, 40 + i * 18, 60 - (i % 2) * 16, 7, 3); x.fill(); rr(x, 88, 40 + i * 18, 20, 7, 3); x.fill(); }
  x.fillStyle = '#2C4155'; rr(x, 12, 136, 96, 10, 4); x.fill();
  return tex(c);
})();

/* warehouse textures */
const doorTex = (() => { const [c, x] = cvs(64, 256); const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#8d9cc4'); g.addColorStop(.5, '#c2cbe6'); g.addColorStop(1, '#8d9cc4'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); x.fillStyle = 'rgba(30,40,80,.35)'; for (let i = 0; i < 256; i += 14) x.fillRect(0, i, 64, 3); return tex(c); })();
const whInTex = (() => {
  const [c, x] = cvs(256, 256); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#ffe2a8'); g.addColorStop(1, '#ffb85c'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(40,30,60,.55)'; for (let i = 0; i < 4; i++) x.fillRect(10 + i * 62, 40, 8, 216); for (let j = 0; j < 4; j++) x.fillRect(0, 70 + j * 50, 256, 6);
  x.fillStyle = 'rgba(130,74,30,.7)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0 || j === 3) x.fillRect(22 + i * 62, 46 + j * 50, 40, 22);
  return tex(c);
})();
const rackTex = (() => {
  const [c, x] = cvs(128, 256); x.fillStyle = '#0a0d2c'; x.fillRect(0, 0, 128, 256);
  for (let j = 8; j < 256; j += 16) { x.fillStyle = '#151a4a'; x.fillRect(8, j, 112, 10); for (let i = 0; i < 5; i++) { x.fillStyle = rnd() < .6 ? '#10CCF9' : '#1ED62B'; x.fillRect(14 + i * 9, j + 3, 4, 4); } x.fillStyle = 'rgba(16,204,249,.35)'; x.fillRect(70, j + 4, 44, 2); }
  return tex(c);
})();

/* account sheets */
function sheetTex(title, col, sub) {
  const [c, x] = cvs(440, 580);
  x.fillStyle = '#f7f9ff'; rr(x, 0, 0, 440, 580, 24); x.fill();
  x.fillStyle = col; rr(x, 0, 0, 440, 112, 24); x.fill(); x.fillRect(0, 60, 440, 52);
  x.fillStyle = '#fff'; x.font = F(800, 52); x.fillText(title, 30, 78);
  x.fillStyle = '#2C4155'; x.font = F(600, 22); x.fillText(sub, 30, 158);
  for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(44,65,85,.14)'; rr(x, 30, 192 + i * 38, 250 - (i % 3) * 50, 13, 6); x.fill(); x.fillStyle = 'rgba(44,65,85,.24)'; rr(x, 330, 192 + i * 38, 80, 13, 6); x.fill(); }
  x.fillStyle = '#0BAA16'; x.beginPath(); x.arc(372, 522, 34, 0, 7); x.fill(); tick(x, 372, 522, 34, '#fff', 8);
  x.fillStyle = '#2C4155'; x.font = F(700, 24); x.fillText('Ready', 30, 530);
  return tex(c);
}
const SHEETS = [['GST', '#4264D6', 'Returns ready to file'], ['TDS', '#267D95', 'Challans and deductions'], ['Payroll', '#0BAA16', 'Payslips for every staff'], ['Bank', '#20136F', 'Reconciled with statements']];

/* owner dashboards (animated) */
const [lc, lxc] = cvs(1024, 640); const lapTex = tex(lc);
const [oc, oxc] = cvs(360, 760); const ownTex = tex(oc);
const BR_NAMES = ['Kochi', 'Thrissur', 'Kozhikode', 'Kannur'];
const FEED = [['Counter 2 · Kochi', 1268], ['Counter 1 · Thrissur', 420], ['Pharmacy · Kochi', 318], ['Counter 3 · Kozhikode', 2140], ['Cafe · Kochi', 190], ['Counter 1 · Kannur', 865]];
function drawLaptop(t, k, nBr) {
  const x = lxc, Wd = 1024, Hd = 640;
  x.fillStyle = '#0c1140'; x.fillRect(0, 0, Wd, Hd);
  x.fillStyle = '#121a55'; x.fillRect(0, 0, 168, Hd);
  x.fillStyle = '#4264d6'; rr(x, 22, 22, 40, 40, 11); x.fill(); x.fillStyle = '#fff'; x.font = F(800, 15); x.fillText('RT', 30, 48);
  for (let i = 0; i < 8; i++) { x.fillStyle = i === 0 ? 'rgba(66,100,214,.6)' : 'rgba(255,255,255,.07)'; rr(x, 22, 92 + i * 46, 124, 28, 8); x.fill(); }
  x.fillStyle = '#fff'; x.font = F(800, 30); x.fillText('All branches', 200, 60);
  x.fillStyle = '#0BAA16'; rr(x, Wd - 132, 32, 104, 34, 17); x.fill();
  x.fillStyle = '#fff'; x.font = F(700, 16); x.fillText((Math.sin(t * 5) > 0 ? '● ' : '○ ') + 'LIVE', Wd - 112, 55);
  const sales = 184320 * k + Math.floor(t * 1.6) * 215 * k;
  const kp = [['Sales today', inr(sales)], ['Bills', Math.round(1240 * k + Math.floor(t * 1.6) * k).toLocaleString('en-IN')], ['Cash in tills', inr(62480 * k)]];
  kp.forEach(([a, b], i) => {
    const ox = 200 + i * 268; x.fillStyle = '#161d5a'; rr(x, ox, 92, 250, 112, 16); x.fill();
    x.fillStyle = '#9fb0ea'; x.font = F(600, 16); x.fillText(a, ox + 20, 126);
    x.fillStyle = '#fff'; x.font = F(800, 34); x.fillText(b, ox + 20, 176);
  });
  x.fillStyle = '#141b56'; rr(x, 200, 224, 520, 250, 16); x.fill();
  x.fillStyle = '#9fb0ea'; x.font = F(600, 16); x.fillText('Sales by hour', 220, 254);
  const pts = [];
  for (let i = 0; i < 14; i++) {
    const h = (0.3 + 0.6 * Math.abs(Math.sin(i * 1.7 + 2))) * k * (0.92 + 0.08 * Math.sin(t * 2 + i)) * 170;
    const bx = 224 + i * 34; x.fillStyle = i === 13 ? '#10CCF9' : 'rgba(66,100,214,.75)'; rr(x, bx, 452 - h, 22, Math.max(h, 1), 5); x.fill(); pts.push([bx + 11, 452 - h - 10]);
  }
  x.strokeStyle = '#F4DA07'; x.lineWidth = 3; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke();
  x.fillStyle = '#141b56'; rr(x, 740, 224, 254, 250, 16); x.fill();
  x.fillStyle = '#9fb0ea'; x.font = F(600, 16); x.fillText('Branches', 760, 254);
  for (let i = 0; i < 4; i++) {
    const on = i < nBr, y = 290 + i * 44;
    x.fillStyle = on ? '#1ED62B' : 'rgba(255,255,255,.15)'; x.beginPath(); x.arc(770, y - 6, 6 + (on ? Math.sin(t * 4 + i) * 1.5 : 0), 0, 7); x.fill();
    x.fillStyle = on ? '#fff' : 'rgba(255,255,255,.3)'; x.font = F(600, 17); x.fillText(BR_NAMES[i], 788, y);
    x.fillStyle = 'rgba(255,255,255,.08)'; rr(x, 900, y - 14, 76, 10, 5); x.fill();
    if (on && k > .01) { x.fillStyle = '#4264d6'; rr(x, 900, y - 14, 76 * (0.4 + 0.5 * Math.abs(Math.sin(i * 2.1 + 1))) * k, 10, 5); x.fill(); }
  }
  x.fillStyle = '#141b56'; rr(x, 200, 494, 794, 122, 16); x.fill();
  const off = Math.floor(t * 0.7);
  for (let i = 0; i < 3; i++) {
    const [nm, a] = FEED[(off + i) % FEED.length], y = 530 + i * 34;
    x.fillStyle = i === 0 ? '#10CCF9' : 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(226, y - 6, 5, 0, 7); x.fill();
    x.fillStyle = i === 0 ? '#fff' : '#b9c6f0'; x.font = F(600, 17); x.fillText(nm, 244, y);
    x.font = FM(17); x.textAlign = 'right'; x.fillText(inr(a), 970, y); x.textAlign = 'left';
  }
  lapTex.needsUpdate = true;
}
/* Voice assistant: the owner asks, the assistant thinks, then shows the answer.
   Sample figures only (branch totals add up to the 'Today' figure on the phone). */
const VQ = [
  { lang: 'తెలుగు', q: 'ఈ రోజు అమ్మకాలు ఎంత?', en: 'How much did we sell today?', a: 'Today’s sales are ₹1,84,320 across 4 branches.', kind: 'sales' },
  { lang: 'हिन्दी', q: 'किस सामान का स्टॉक कम है?', en: 'Which items are running low?', a: '3 items are low. Rice 5 kg has only 6 left.', kind: 'low' },
  { lang: 'മലയാളം', q: 'ഏത് ബ്രാഞ്ചിലാണ് കൂടുതൽ വിൽപ്പന?', en: 'Which branch is selling the most?', a: 'Kochi is ahead today with ₹72,140.', kind: 'top' },
  { lang: 'தமிழ்', q: 'இன்று UPI மூலம் எவ்வளவு வந்தது?', en: 'How much came in by UPI today?', a: '₹96,450 came in by UPI and ₹87,870 in cash.', kind: 'upi' },
];
const VQ_LEN = 6.6, V_LISTEN = 2.4, V_THINK = 3.2;
const BR_SALES = [72140, 46380, 39210, 26590];
const FI = (w, s) => `${w} ${s}px "Plus Jakarta Sans", "Nirmala UI", "Noto Sans", sans-serif`;
const segQ = (() => { const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null; const c = new Map(); return s => { if (!c.has(s)) c.set(s, seg ? [...seg.segment(s)].map(g => g.segment) : Array.from(s)); return c.get(s); }; })();
function wrapLines(x, s, w) {
  const out = []; let cur = '';
  for (const wd of s.split(' ')) { const t = cur ? cur + ' ' + wd : wd; if (cur && x.measureText(t).width > w) { out.push(cur); cur = wd; } else cur = t; }
  if (cur) out.push(cur); return out;
}
/* questions a visitor asks: match them to one of the sample answers */
const V_ANS = Object.fromEntries(VQ.map(v => [v.kind, v.a]));
V_ANS.help = 'I can tell you today’s sales, what is running low, the top branch and UPI payments.';
const V_KEYS = [
  ['upi', ['upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'payment', 'cash', 'यूपीआई', 'भुगतान', 'യുപിഐ', 'பணம்', 'யுபிஐ', 'యూపీఐ', 'చెల్లింపు']],
  ['low', ['low', 'stock', 'running out', 'restock', 'finish', 'स्टॉक', 'ख़त्म', 'खत्म', 'സ്റ്റോക്ക', 'കുറവ', 'തീർ', 'ஸ்டாக்', 'இருப்பு', 'குறைவ', 'స్టాక్', 'తక్కువ', 'నిల్వ']],
  ['top', ['branch', 'best', 'top', 'most', 'highest', 'शाखा', 'ब्रांच', 'ज़्यादा', 'ज्यादा', 'सबसे', 'ബ്രാഞ്ച', 'ശാഖ', 'കൂടുതൽ', 'கிளை', 'பிராஞ்ச', 'அதிக', 'బ్రాంచ్', 'శాఖ', 'ఎక్కువ']],
  ['sales', ['sale', 'sell', 'sold', 'revenue', 'income', 'earn', 'total', 'today', 'बिक्री', 'सेल', 'कमाई', 'വിൽപ്പന', 'വില്പന', 'സെയിൽ', 'விற்பனை', 'சேல்ஸ்', 'అమ్మకాలు', 'అమ్మకం', 'సేల్స్']],
];
function matchKind(s) {
  const t = s.toLowerCase();
  for (const [k, words] of V_KEYS) if (words.some(w => t.includes(w))) return k;
  return 'help';
}
function drawVoice(x, Wd, t, vs) {
  const q = vs.q, p = vs.p, ans = p >= V_THINK, think = p >= V_LISTEN && !ans;
  /* header + status */
  x.fillStyle = '#fff'; x.font = F(800, 32); x.fillText('Assistant', 26, 104);
  x.fillStyle = ans ? '#1ED62B' : think ? '#F4DA07' : '#10CCF9'; x.beginPath(); x.arc(32, 130, 5 + (ans ? 0 : Math.sin(t * 6) * 1.2), 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.65)'; x.font = F(500, 17); x.fillText(ans ? 'Speaking…' : think ? 'Thinking…' : 'Listening…', 46, 136);
  x.font = FI(700, 13); const lw = x.measureText(q.lang).width + 24;
  x.fillStyle = 'rgba(16,204,249,.16)'; rr(x, Wd - 22 - lw, 116, lw, 26, 13); x.fill();
  x.fillStyle = '#10CCF9'; x.fillText(q.lang, Wd - 10 - lw, 134);
  /* the question, transcribed as it is spoken */
  const said = vs.full ? q.q : (() => { const gs = segQ(q.q); return gs.slice(0, p < V_LISTEN ? Math.floor(clamp01((p - .25) / 1.75) * gs.length) : gs.length).join(''); })();
  let by = 166, bottom = by;
  if (said) {
    x.font = FI(700, 19); let lines = wrapLines(x, said, 250);
    if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] += '…'; }
    const bw = Math.max(...lines.map(l => x.measureText(l).width)) + 32, bh = lines.length * 28 + 20;
    x.fillStyle = '#4264D6'; x.beginPath(); x.roundRect(Wd - 20 - bw, by, bw, bh, [18, 18, 4, 18]); x.fill();
    x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, Wd - 4 - bw, by + 34 + i * 28));
    bottom = by + bh;
    const ga = clamp01((p - 2.0) / .4);
    if (ga > 0 && q.en) { x.globalAlpha = ga; x.fillStyle = 'rgba(255,255,255,.55)'; x.font = F(500, 13); x.textAlign = 'right'; x.fillText(q.en, Wd - 22, bottom + 20); x.textAlign = 'left'; x.globalAlpha = 1; }
    bottom += q.en ? 26 : 8;
  }
  /* mic: big while listening, docks at the bottom once the answer comes */
  const dk = smooth(clamp01((p - V_LISTEN) / .7)), cx = Wd / 2, cy = lerp(470, 708, dk), R = lerp(54, 24, dk);
  const ra = 1 - dk;
  if (ra > .01) for (let r = 0; r < 3; r++) { x.strokeStyle = `rgba(16,204,249,${(.5 - r * .14) * ra})`; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R + 14 + r * 26 + Math.sin(t * 3 + r) * 6, 0, 7); x.stroke(); }
  x.fillStyle = '#10CCF9'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
  const ms = R / 58; x.fillStyle = '#0c1140'; rr(x, cx - 12 * ms, cy - 32 * ms, 24 * ms, 42 * ms, 12 * ms); x.fill();
  x.strokeStyle = '#0c1140'; x.lineWidth = 5 * ms; x.beginPath(); x.arc(cx, cy - 6 * ms, 21 * ms, 0, Math.PI); x.stroke(); x.fillRect(cx - 2.5 * ms, cy + 15 * ms, 5 * ms, 14 * ms);
  if (ra > .01) {
    x.globalAlpha = ra;
    for (let i = 0; i < 24; i++) { const h = 8 + Math.abs(Math.sin(t * 6 + i * .7)) * 50 * (.4 + .6 * Math.abs(Math.sin(i * 1.3))) * (p < V_LISTEN ? 1 : .25); x.fillStyle = '#4264D6'; rr(x, 32 + i * 12.5, 640 - h / 2, 7, h, 3.5); x.fill(); }
    x.globalAlpha = 1;
  }
  if (ans) for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { const h = 5 + Math.abs(Math.sin(t * 7 + i * .9)) * 22 * (1 - i / 11); x.fillStyle = 'rgba(16,204,249,.75)'; rr(x, cx + sd * (R + 14 + i * 10) - 3, cy - h / 2, 6, h, 3); x.fill(); }
  /* thinking dots */
  if (think) {
    x.fillStyle = '#161d5a'; x.beginPath(); x.roundRect(20, bottom + 8, 84, 44, [18, 18, 18, 4]); x.fill();
    for (let i = 0; i < 3; i++) { x.fillStyle = `rgba(16,204,249,${.35 + .65 * Math.max(0, Math.sin(t * 8 - i * .9))})`; x.beginPath(); x.arc(42 + i * 20, bottom + 30, 5, 0, 7); x.fill(); }
  }
  if (!ans) return;
  /* the answer card */
  const a = smooth(clamp01((p - V_THINK) / .45)), grow = smooth(clamp01((p - V_THINK - .2) / 1.1));
  const top = bottom + 8 + (1 - a) * 26, L = 20, W = Wd - 40, H = 660 - top;
  x.globalAlpha = a;
  x.fillStyle = '#161d5a'; x.beginPath(); x.roundRect(L, top, W, H, [20, 20, 20, 6]); x.fill();
  x.strokeStyle = 'rgba(16,204,249,.35)'; x.lineWidth = 1.5; x.stroke();
  const lab = s => { x.fillStyle = '#9fb0ea'; x.font = F(700, 12); x.fillText(s.toUpperCase(), L + 20, top + 32); };
  const big = (s, sub) => { x.fillStyle = '#fff'; x.font = F(800, 34); x.fillText(s, L + 20, top + 74); if (sub) { const w = x.measureText(s).width; x.fillStyle = '#9fb0ea'; x.font = F(600, 15); x.fillText(sub, L + 28 + w, top + 74); } };
  const row = (y, name, f, val, col, hi) => {
    x.fillStyle = hi ? '#fff' : '#c9d3f5'; x.font = F(hi ? 700 : 600, 14); x.fillText(name, L + 20, y);
    x.font = FM(13); x.textAlign = 'right'; x.fillText(val, L + W - 20, y); x.textAlign = 'left';
    x.fillStyle = 'rgba(255,255,255,.08)'; rr(x, L + 20, y + 8, W - 40, 7, 3.5); x.fill();
    x.fillStyle = col; rr(x, L + 20, y + 8, Math.max(7, (W - 40) * f * grow), 7, 3.5); x.fill();
  };
  let ry = top + 112;
  if (q.kind === 'sales') {
    lab('Sales today · all branches'); big(inr(184320 * grow));
    BR_NAMES.forEach((b, i) => row(ry + i * 42, b, BR_SALES[i] / BR_SALES[0], inr(BR_SALES[i]), i ? '#4264D6' : '#10CCF9', !i));
  } else if (q.kind === 'low') {
    lab('Running low'); big('3 items', 'need restock');
    [['Rice 5 kg', 6, 40], ['Sunflower oil 1 L', 4, 24], ['Tea 250 g', 9, 36]].forEach(([nm, left, full], i) => row(ry + i * 42, nm, left / full, `${left} left`, '#F4DA07', i === 0));
    const py = ry + 3 * 42 + 2; x.fillStyle = 'rgba(11,170,22,.18)'; rr(x, L + 20, py - 18, 196, 30, 15); x.fill();
    x.fillStyle = '#1ED62B'; x.font = F(700, 13); x.fillText('✓ Request sent to warehouse', L + 34, py + 2);
  } else if (q.kind === 'top') {
    lab('Top branch today'); big('Kochi', inr(72140 * grow));
    BR_NAMES.forEach((b, i) => row(ry + i * 42, `${i + 1}. ${b}`, BR_SALES[i] / BR_SALES[0], inr(BR_SALES[i]), i ? '#4264D6' : '#1ED62B', !i));
  } else if (q.kind === 'help') {
    lab('I can help with'); big('Try asking');
    [['Today’s sales', '#10CCF9'], ['What is running low', '#F4DA07'], ['Top branch today', '#1ED62B'], ['UPI and cash today', '#4264D6']].forEach(([s, col], i) => {
      const y = ry + i * 40, a2 = clamp01(grow * 4 - i);
      x.globalAlpha = a * a2; x.fillStyle = 'rgba(255,255,255,.06)'; rr(x, L + 16, y - 22, W - 32, 32, 10); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(L + 32, y - 6, 5, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = F(600, 14); x.fillText(s, L + 46, y - 1);
    });
    x.globalAlpha = a;
  } else {
    lab('Payments today'); big(inr(96450 * grow), 'by UPI');
    const sp = 96450 / 184320, bw = (W - 40) * grow, sy = ry - 14;
    x.fillStyle = '#10CCF9'; rr(x, L + 20, sy, Math.max(8, bw * sp - 3), 18, 9); x.fill();
    x.fillStyle = '#4264D6'; rr(x, L + 20 + bw * sp + 3, sy, Math.max(8, bw * (1 - sp) - 3), 18, 9); x.fill();
    [['UPI', '#10CCF9', 96450], ['Cash', '#4264D6', 87870]].forEach(([nm, col, v], i) => {
      const y = sy + 50 + i * 34; x.fillStyle = col; x.beginPath(); x.arc(L + 26, y - 5, 6, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = F(600, 14); x.fillText(nm, L + 40, y);
      x.font = FM(13); x.textAlign = 'right'; x.fillText(`${inr(v)} · ${Math.round(v / 1843.2)}%`, L + W - 20, y); x.textAlign = 'left';
    });
  }
  /* what the assistant says aloud */
  x.fillStyle = '#9fb0ea'; x.font = F(500, 13);
  wrapLines(x, '“' + q.a + '”', W - 40).forEach((l, i) => x.fillText(l, L + 20, top + H - 38 + i * 18));
  x.globalAlpha = 1;
}
function drawOwnerPhone(t, k, voice) {
  const x = oxc, Wd = 360, Hd = 760;
  x.fillStyle = '#0c1140'; x.fillRect(0, 0, Wd, Hd);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = F(600, 18); x.fillText('9:41', 26, 38);
  x.fillStyle = '#000'; rr(x, Wd / 2 - 52, 14, 104, 32, 16); x.fill();
  x.fillStyle = 'rgba(255,255,255,.85)'; rr(x, Wd - 62, 24, 34, 15, 4); x.fill(); x.fillRect(Wd - 27, 28, 3, 7);
  if (voice) {
    drawVoice(x, Wd, t, voice);
  } else {
    x.fillStyle = '#fff'; x.font = F(800, 30); x.fillText('Today', 26, 100);
    x.fillStyle = '#0BAA16'; rr(x, Wd - 104, 74, 80, 30, 15); x.fill(); x.fillStyle = '#fff'; x.font = F(700, 14); x.fillText('● LIVE', Wd - 90, 94);
    x.fillStyle = '#161d5a'; rr(x, 20, 124, Wd - 40, 150, 20); x.fill();
    x.fillStyle = '#9fb0ea'; x.font = F(600, 16); x.fillText('Sales, all branches', 40, 160);
    x.fillStyle = '#fff'; x.font = F(800, 44); x.fillText(inr(184320 * k + Math.floor(t * 1.6) * 215 * k), 40, 222);
    x.fillStyle = '#1ED62B'; x.font = F(600, 15); x.fillText('Updating live', 40, 254);
    x.fillStyle = '#141b56'; rr(x, 20, 292, Wd - 40, 200, 20); x.fill();
    for (let i = 0; i < 9; i++) { const h = Math.max(1, (0.3 + 0.6 * Math.abs(Math.sin(i * 1.9 + 1))) * k * 140); x.fillStyle = i === 8 ? '#10CCF9' : 'rgba(66,100,214,.8)'; rr(x, 42 + i * 32, 470 - h, 20, h, 5); x.fill(); }
    const off = Math.floor(t * 0.7);
    for (let i = 0; i < 4; i++) {
      const [nm, a] = FEED[(off + i) % FEED.length], y = 540 + i * 50;
      x.fillStyle = '#141b56'; rr(x, 20, y - 30, Wd - 40, 42, 12); x.fill();
      x.fillStyle = i === 0 ? '#fff' : '#b9c6f0'; x.font = F(600, 15); x.fillText(nm, 36, y - 3);
      x.font = FM(15); x.textAlign = 'right'; x.fillText(inr(a), Wd - 36, y - 3); x.textAlign = 'left';
    }
  }
  ownTex.needsUpdate = true;
}
drawLaptop(0, 0, 1); drawOwnerPhone(0, 0, false);

/* ------------------------------------------------------------------ */
/* Ground, roads, city                                                 */
/* ------------------------------------------------------------------ */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), lookMat(clay(0x8a8a86, { roughness: .95, map: (() => { const t = groundTex(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); return t; })() }), { color: 0x10154a, map: null }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const ROADS = [[-90, 9, 90, 9], [-90, -11, 90, -11], [-90, -33, 90, -33], [-16, -90, -16, 40], [16, -90, 16, 40], [-48, -90, -48, 40], [48, -90, 48, 40], [16, -1, 23, -1]];
/* where roads cross: no markings, curbs or lamps inside a junction */
const isH = r => r[1] === r[3];
const CROSS = [];
for (const h of ROADS.filter(isH)) for (const v of ROADS.filter(r => !isH(r))) {
  const vx = v[0], hz = h[1];
  if (vx >= Math.min(h[0], h[2]) - .01 && vx <= Math.max(h[0], h[2]) + .01 && hz >= Math.min(v[1], v[3]) - .01 && hz <= Math.max(v[1], v[3]) + .01) CROSS.push([vx, hz]);
}
const gapsOf = r => isH(r) ? CROSS.filter(c => c[1] === r[1]).map(c => c[0]) : CROSS.filter(c => c[0] === r[0]).map(c => c[1]);
function spans(a, b, gs, pad) {
  let out = [[a, b]];
  for (const g of gs) out = out.flatMap(([s, e]) => g + pad <= s || g - pad >= e ? [[s, e]] : [[s, g - pad], [g + pad, e]].filter(([p, q]) => q - p > .05));
  return out;
}
{
  const g = [], marks = [], curbs = [];
  const strip = (horiz, a, b, c, w, y, list, h = 0) => {
    const len = b - a; if (len <= .01) return;
    const q = h ? new THREE.BoxGeometry(horiz ? len : w, h, horiz ? w : len) : new THREE.PlaneGeometry(horiz ? len : w, horiz ? w : len);
    if (!h) q.rotateX(-Math.PI / 2);
    q.translate(horiz ? (a + b) / 2 : c, y + h / 2, horiz ? c : (a + b) / 2); list.push(q);
  };
  for (const r of ROADS) {
    const [x1, z1, x2, z2] = r, horiz = isH(r), a = horiz ? Math.min(x1, x2) : Math.min(z1, z2), b = horiz ? Math.max(x1, x2) : Math.max(z1, z2), c = horiz ? z1 : x1, len = b - a;
    const p = new THREE.PlaneGeometry(horiz ? len : 2.6, horiz ? 2.6 : len); p.rotateX(-Math.PI / 2);
    const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (horiz ? len / 5 : .52), uv.getY(i) * (horiz ? .52 : len / 5));
    p.translate((x1 + x2) / 2, 0.02, (z1 + z2) / 2); g.push(p);
    const gs = gapsOf(r);
    for (const [s, e] of spans(a, b, gs, 1.45)) {
      for (let t = s + .5; t < e - .9; t += 2.4) strip(horiz, t, t + .9, c, .07, .03, marks);       // centre dashes
      for (const o of [1.12, -1.12]) strip(horiz, s, e, c + o, .05, .03, marks);                    // edge lines
    }
    for (const [s, e] of spans(a, b, gs, 1.5)) for (const o of [1.39, -1.39]) strip(horiz, s, e, c + o, .18, 0, curbs, .06);   // kerbs
  }
  /* zebra crossings at the junctions near the story */
  for (const [vx, hz] of CROSS) {
    if (Math.abs(vx) > 50 || hz < -35 || hz > 12) continue;
    for (const sgn of [1, -1]) {
      for (let k = -2; k <= 2; k++) {
        const zb = new THREE.PlaneGeometry(.55, .2); zb.rotateX(-Math.PI / 2); zb.translate(vx + sgn * 1.95, .032, hz + k * .44); marks.push(zb);
        const xb = new THREE.PlaneGeometry(.2, .55); xb.rotateX(-Math.PI / 2); xb.translate(vx + k * .44, .032, hz + sgn * 1.95); marks.push(xb);
      }
    }
  }
  const roads = new THREE.Mesh(mergeGeometries(g), new THREE.MeshStandardMaterial({ map: asphaltTex(), color: 0x4a5072, roughness: .55, metalness: .15 }));
  roads.material.map.wrapS = roads.material.map.wrapT = THREE.RepeatWrapping; roads.receiveShadow = true; scene.add(roads);
  // after-rain asphalt: shiny puddles reflect the city
  const wet = wetRoughnessTex(); wet.wrapS = wet.wrapT = THREE.RepeatWrapping; wet.repeat.set(.35, .35);
  Object.assign(roads.material, { roughnessMap: wet, roughness: 1, metalness: .2, color: new THREE.Color(0x4d4f55) });
  lookMat(roads.material, { color: 0x4a5072, roughness: .55, metalness: .15, roughnessMap: null });
  scene.add(new THREE.Mesh(mergeGeometries(marks), lookMat(new THREE.MeshStandardMaterial({ color: 0xdcdcd4, roughness: .5, emissive: 0x1c1c1a }), { color: 0xc9cfe0, emissive: 0x2a3050 })));
  const kerb = new THREE.Mesh(mergeGeometries(curbs), lookMat(clay(0x8a8b8e, { roughness: .9 }), { color: 0x6c7294 })); kerb.receiveShadow = true; scene.add(kerb);
}
const MAIN_ROADS = ROADS.slice(0, 7);

/* filler city: merged boxes with window textures */
const RES = [[-14, -8, 14, 7], [-44, -9, -18, 7], [-14, -31, 14, -13], [-44, -31, -18, -13], [19, -10, 42, 7.5], [20, -31, 40, -13], [-15, 10.5, 15, 30]];
const dmyT = new THREE.Object3D();
const reserved = (x, z, m) => RES.some(r => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m);
const nearRoad = (x, z, m) => ROADS.some(([x1, z1, x2, z2]) => z1 === z2
  ? Math.abs(z - z1) < m && x >= Math.min(x1, x2) - m && x <= Math.max(x1, x2) + m
  : Math.abs(x - x1) < m && z >= Math.min(z1, z2) - m && z <= Math.max(z1, z2) + m);
const FAC = facadeTextures(4);
const bMat = new THREE.MeshStandardMaterial({ color: 0x8f9196, vertexColors: true, map: FAC.map, roughness: .82, emissive: 0xffffff, emissiveMap: FAC.em, emissiveIntensity: 1.5 }); lookMat(bMat, { color: 0x5d6694 });
let filler;
{
  const geos = [], tanks = [];
  const PASTEL = [0xf3e7c9, 0xe9f0f7, 0xf6d9c4, 0xdcebd5, 0xfaf3e6, 0xe6e0f2, 0xf2e2a8, 0xd6e6ee];
  const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const plain = (g, hex) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .01, .99); return tint(g, hex); };
  for (let x = -96; x <= 96; x += 3.7) for (let z = -96; z <= 36; z += 3.7) {
    const jx = x + (rnd() - .5) * .9, jz = z + (rnd() - .5) * .9, w = 2 + rnd() * 1.1, d = 2 + rnd() * 1.1;
    if (reserved(jx, jz, 1.6) || nearRoad(jx, jz, 1.5 + Math.max(w, d) / 2) || rnd() < .28) continue;
    const far = Math.max(Math.abs(jx) / 50, -jz / 34, jz / 30);
    const h = far > 1 ? 3.4 + rnd() * 10 : 1.75 + Math.floor(rnd() * 3) * 1.75 * .5 + rnd() * .3;
    const col = PASTEL[Math.floor(rnd() * PASTEL.length)];
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, ox = Math.floor(rnd() * 4) * .25;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) { uv.setXY(i, .01, .99); continue; }
      const fw = f < 2 ? d : w; uv.setXY(i, ox + uv.getX(i) * fw / 6.4, uv.getY(i) * h / 7);
    }
    g.translate(jx, h / 2, jz); geos.push(tint(g, col));
    /* parapet, stair room and black water tank on the roof */
    const pc = new THREE.Color(col).multiplyScalar(.82).getHex();
    for (const [pw, pd, px, pz] of [[w, .07, 0, d / 2 - .035], [w, .07, 0, -d / 2 + .035], [.07, d, w / 2 - .035, 0], [.07, d, -w / 2 + .035, 0]]) geos.push(plain(new THREE.BoxGeometry(pw, .16, pd).translate(jx + px, h + .08, jz + pz), pc));
    if (rnd() < .55) { const sx = (rnd() - .5) * (w - 1), sz = (rnd() - .5) * (d - 1); geos.push(plain(new THREE.BoxGeometry(.7, .55, .7).translate(jx + sx, h + .275, jz + sz), pc)); }
    if (rnd() < .6) tanks.push([jx + (rnd() - .5) * (w - .6), h, jz + (rnd() - .5) * (d - .6), .8 + rnd() * .4]);
  }
  filler = new THREE.Mesh(mergeGeometries(geos), bMat); filler.castShadow = true; filler.receiveShadow = true; scene.add(filler);
  const tg = mergeGeometries([new THREE.CylinderGeometry(.19, .19, .34, 14).translate(0, .25, 0), new THREE.CylinderGeometry(.12, .19, .06, 14).translate(0, .45, 0), new THREE.BoxGeometry(.42, .08, .42).translate(0, .04, 0)].map(q => q.toNonIndexed()));
  const tk = new THREE.InstancedMesh(tg, clay(0x15161b, { roughness: .55 }), tanks.length);
  tanks.forEach(([x, y, z, s], i) => { dmyT.position.set(x, y, z); dmyT.scale.setScalar(s); dmyT.updateMatrix(); tk.setMatrixAt(i, dmyT.matrix); });
  tk.castShadow = true; filler.add(tk);
}
/* block pads */
for (const [x1, z1, x2, z2] of [[-13.5, -7.5, 13.5, 7.5], [-44, -7.5, -18, 7.5], [-13.5, -30, 13.5, -14], [-44, -30, -18, -14], [19, -9, 41, 7], [20, -30, 39, -14]]) {
  const pv = pavingTex(); pv.wrapS = pv.wrapT = THREE.RepeatWrapping; pv.repeat.set((x2 - x1) / 6, (z2 - z1) / 6);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), lookMat(clay(0x9a9a96, { roughness: .9, map: pv }), { color: 0x1a2163, map: null }));
  p.rotation.x = -Math.PI / 2; p.position.set((x1 + x2) / 2, .025, (z1 + z2) / 2); p.receiveShadow = true; scene.add(p);
}
/* trees */
{
  const pts = [];
  for (let i = 0; i < 70; i++) { const x = -14 + rnd() * 28, z = 11.5 + rnd() * 18; pts.push([x, z, .8 + rnd() * .6]); }
  for (const [x, z] of [[-12, 4.5], [-7.9, 6.0], [13.6, 6.2], [12, 4.5], [-12, -6], [12, -6]]) pts.push([x, z, .9]);
  buildTrees(scene, pts, rnd);
}
/* street lights along the roads near the story, and traffic on every main road */
const streaks = buildStreaks(scene, 400);
const lamps = buildStreetLights(scene, ROADS, { every: 9, gapsOf, keep: (x, z) => Math.abs(x) < 62 && z > -46 && z < 34 && !(x > 15 && x < 24 && z > -3 && z < 1) });
const traffic = buildTraffic(scene, MAIN_ROADS, rnd, {
  perLane: lowPower ? 2 : 3,
  // the delivery truck drives up x = 16 heading +z, then along z = 9 heading -x: keep those lanes clear for it
  skip: (ri, dir) => (ri === 4 && dir > 0) || (ri === 0 && dir < 0),
  obstacle: () => truck.visible ? truck.position : null,
  streaks,
});
/* people walking on the footpaths near the story (more paths near the outlets) */
const crowd = buildCrowd(scene, [
  [-30, 9, 30, 9, 1.95], [-30, 9, 30, 9, 1.95], [-30, -11, 30, -11, 1.95], [-30, -11, 30, -11, 1.95],
  [-16, -30, -16, 8, 1.95], [16, -30, 16, 8, 1.95], [-46, -33, 46, -33, 1.95], [-48, -30, -48, 8, 1.95], [48, -30, 48, 8, 1.95],
], rnd, lowPower ? 10 : 18);
/* monsoon rain over the "internet down" chapter: no rain inside the outlet, whose roof lifts away */
const rain = buildRain(scene, { drops: lowPower ? 4000 : 11000, splashes: lowPower ? 120 : 280, mask: [-4.1, -1, -3.1, 4.1, 9, 3.1] });
const FOG_RAIN = new THREE.Color(0x262c3a), SKY_FLASH = new THREE.Color(0x9aa6c8);
let fwGlow = 0; const FW_COL = new THREE.Color();   // festival fireworks briefly light the sky and the city
let flash = 0, nextBolt = 0, offWas = 0;

/* ribbon outline (draw-on line on the ground) */
function roundRectPts(x1, z1, x2, z2, r, n = 260) {
  const s = new THREE.Shape();
  s.moveTo(x1 + r, z1); s.lineTo(x2 - r, z1); s.quadraticCurveTo(x2, z1, x2, z1 + r); s.lineTo(x2, z2 - r); s.quadraticCurveTo(x2, z2, x2 - r, z2);
  s.lineTo(x1 + r, z2); s.quadraticCurveTo(x1, z2, x1, z2 - r); s.lineTo(x1, z1 + r); s.quadraticCurveTo(x1, z1, x1 + r, z1);
  return s.getSpacedPoints(n);
}
function ribbon(pts, w, y, mat) {
  const n = pts.length, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b.x - a.x, tz = b.y - a.y; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz * w / 2, nz = tx * w / 2, p = pts[i]; pos.set([p.x + nx, y, p.y + nz, p.x - nx, y, p.y - nz], i * 6);
  }
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.userData.total = idx.length; return m;
}

/* ------------------------------------------------------------------ */
/* Shops                                                               */
/* ------------------------------------------------------------------ */
const PEOPLE = [];
function person(shirt, o = {}) {
  const w = new THREE.Group(), real = makePerson({ shirt, ...o }), cls = makePersonClassic({ shirt, ...o });
  w.add(real, cls); PEOPLE.push([real, cls]); LOOK_REAL.push(real); LOOK_CLASSIC.push(cls); return w;
}
const SHOP_LOOK = {
  grocery: { name: 'SUPERMARKET', wall: 0xf1e4c6, kind: 'shelves' },
  pharmacy: { name: 'PHARMACY', wall: 0xe7f1ea, kind: 'shelves' },
  cafe: { name: 'CAFÉ', wall: 0xf3dcc8, kind: 'cafe' },
  fashion: { name: 'FASHION', wall: 0xf0e2ec, kind: 'racks' },
  electronics: { name: 'ELECTRONICS', wall: 0xdfe7f3, kind: 'racks' },
  bakery: { name: 'BAKERY', wall: 0xf6ecc9, kind: 'cafe' },
};
const shopTexCache = {};
const FEST_SHOPS = [];   // every shop, so festival night can dress it (including ones added later)
function makeShop(type, w = 5, d = 4, h = 2.3) {
  const T = SHOP[type], L = SHOP_LOOK[type], g = new THREE.Group(), mats = [];
  const tx = shopTexCache[type] ||= { store: storeTex(type.length * 7, T.col, L.kind), sign: signTex(L.name, T.col), awn: awningTex(T.col) };
  const wallMat = clay(new THREE.Color(L.wall).multiplyScalar(.62), { roughness: .9 });
  const trim = clay(0x2a2e3a, { roughness: .5, metalness: .4 });
  part(g, RB(w + .6, .16, d + 1.1, .04), lookMat(clay(0x8c8c8a, { roughness: .95 }), { color: 0x737891 }), 0, .08, .3);                    // plinth + front walkway
  part(g, RB(w, h, d, .05), wallMat, 0, .16 + h / 2, 0);
  for (const [pw, pd, px, pz] of [[w, .08, 0, d / 2 - .04], [w, .08, 0, -d / 2 + .04], [.08, d, w / 2 - .04, 0], [.08, d, -w / 2 + .04, 0]]) part(g, new THREE.BoxGeometry(pw, .2, pd), wallMat, px, .26 + h, pz);
  part(g, new THREE.BoxGeometry(w + .02, .14, d + .02), clay(new THREE.Color(L.wall).multiplyScalar(.45)), 0, .23, 0);   // skirting
  /* lit shop front: interior picture behind glass, mullions, door */
  const fw = w * .82, fh = h * .56, fy = .16 + fh / 2 + .1;
  const glass = new THREE.MeshStandardMaterial({ color: 0x0e1226, emissive: 0xffffff, emissiveMap: tx.store, emissiveIntensity: 1.3, roughness: .15, metalness: .3 }); mats.push([glass, 1.3]);
  part(g, new THREE.PlaneGeometry(fw, fh), glass, 0, fy, d / 2 + .012, false);
  for (const fx of [-fw / 2, -fw / 6, fw / 6, fw / 2]) part(g, new THREE.BoxGeometry(.05, fh + .04, .05), trim, fx, fy, d / 2 + .03, false);
  part(g, new THREE.BoxGeometry(fw + .05, .05, .05), trim, 0, fy + fh / 2, d / 2 + .03, false); part(g, new THREE.BoxGeometry(fw + .05, .05, .05), trim, 0, fy - fh / 2, d / 2 + .03, false);
  part(g, new THREE.BoxGeometry(.03, .22, .03), clay(0xd9dde6, { metalness: 1, roughness: .2 }), .12, fy - .05, d / 2 + .06, false);
  /* shutter box, striped awning, back-lit name board */
  part(g, new THREE.BoxGeometry(fw + .1, .12, .12), trim, 0, fy + fh / 2 + .08, d / 2 + .06, false);
  const awn = part(g, new THREE.BoxGeometry(w * .9, .04, .75), new THREE.MeshStandardMaterial({ map: tx.awn, roughness: .8 }), 0, .2 + h * .7, d / 2 + .34); awn.rotation.x = .3;
  part(g, new THREE.BoxGeometry(w * .9, .14, .02), new THREE.MeshStandardMaterial({ map: tx.awn, roughness: .8 }), 0, .2 + h * .7 - .17, d / 2 + .7, false);
  const sign = new THREE.MeshStandardMaterial({ color: 0x0d1022, emissive: 0xffffff, emissiveMap: tx.sign, emissiveIntensity: 1.6 }); mats.push([sign, 1.6]);
  part(g, RB(w * .74, .44, .1, .03), sign, 0, .16 + h * .9, d / 2 + .06, false);
  /* side AC unit, roof water tank */
  part(g, RB(.42, .3, .2, .03), clay(0xe7e9ee, { roughness: .5 }), w / 2 + .1, .16 + h * .72, -d / 4);
  part(g, new THREE.CylinderGeometry(.24, .24, .42, 16), clay(0x15161b, { roughness: .55 }), -w / 2 + .5, .16 + h + .21 + .06, -d / 2 + .5);
  part(g, new THREE.BoxGeometry(.6, .7, .6), wallMat, w / 2 - .6, .16 + h + .35, -d / 2 + .6);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICON[type], depthWrite: false }));
  icon.position.set(0, h + 1.8, 0); icon.scale.setScalar(.001); g.add(icon);
  g.userData = { mats, icon, h, type }; FEST_SHOPS.push(g);
  return g;
}

/* ---------- the hero outlet (Branch 1, the supermarket) ---------- */
const outlet = new THREE.Group(); scene.add(outlet);
const M = { floor: lookMat(clay(0xe2e0da, { roughness: .3, map: tileTex() }), { color: 0x9aa3c9, roughness: .35 }), wall: lookMat(clay(0xe6e0d4, { roughness: .9 }), { color: 0x7d86b4, roughness: .82 }), desk: lookMat(clay(0xdedcd6, { roughness: .55 }), { color: 0xd2d7e8, roughness: .4 }), dark: clay(0x161a2a, { roughness: .4, metalness: .3 }) };
part(outlet, RB(7.4, .2, 5.4, .06), M.floor, 0, .1, 0);
part(outlet, new THREE.BoxGeometry(7.4, 2.6, .16), M.wall, 0, 1.5, -2.62);
part(outlet, new THREE.BoxGeometry(.16, 2.6, 5.4), M.wall, -3.62, 1.5, 0);
part(outlet, new THREE.BoxGeometry(.16, 2.6, 5.4), M.wall, 3.62, 1.5, 0);
part(outlet, new THREE.BoxGeometry(7.4, .55, .14), M.wall, 0, .47, 2.63);
part(outlet, new THREE.BoxGeometry(7.4, 1.95, .04), new THREE.MeshStandardMaterial({ color: 0xaad8ff, transparent: true, opacity: .08, roughness: .1, depthWrite: false }), 0, 1.74, 2.63, false);
const shopLight = lookMat(new THREE.PointLight(0xfff1de, 5.5, 10, 1.6), { color: 0xffdcae, intensity: 4 }); shopLight.position.set(0, 2.45, .2); outlet.add(shopLight);
/* roof (lifts off when the camera dives in) */
const roof = new THREE.Group(); outlet.add(roof);
const roofMat = lookMat(clay(0x5a5d63, { transparent: true }), { color: 0x2c3482 });
/* the roof sign is redrawn with the visitor's business name in the last chapter (SIGN.k pulls the camera in to it) */
const SIGN = { k: 0, glow: 1, text: '' };
const signCv = document.createElement('canvas'); signCv.width = 768; signCv.height = 96;
const signMap = new THREE.CanvasTexture(signCv); signMap.colorSpace = THREE.SRGBColorSpace; signMap.anisotropy = 8;
function drawSign(text) {
  SIGN.text = text;
  const x = signCv.getContext('2d'), w = 768, h = 96, room = w - 64;
  x.fillStyle = '#0d1022'; x.fillRect(0, 0, w, h); x.fillStyle = SHOP.grocery.col; x.fillRect(0, h - 8, w, 8);
  let fs = 58; x.font = FI(800, fs);
  while (x.measureText(text).width > room && fs > 30) { fs -= 2; x.font = FI(800, fs); }
  if (x.measureText(text).width > room) {
    const g = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(text)].map(q => q.segment) : Array.from(text);
    while (g.length > 1 && x.measureText(g.join('') + '…').width > room) g.pop();
    text = g.join('').trimEnd() + '…';
  }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 - 2);
  signMap.needsUpdate = true;
}
drawSign('SUPERMARKET'); document.fonts?.ready.then(() => drawSign(SIGN.text));
const roofSign = new THREE.MeshStandardMaterial({ color: 0x0d1022, emissive: 0xffffff, emissiveMap: signMap, emissiveIntensity: 1.8, transparent: true });
part(roof, RB(7.8, .24, 5.8, .08), roofMat, 0, 2.92, 0);
const signMesh = part(roof, RB(4.6, .56, .12, .05), roofSign, 0, 3.36, 2.62, false);
part(roof, new THREE.CylinderGeometry(.3, .3, .5, 16), clay(0x15161b, { roughness: .55, transparent: true }), -2.9, 3.29, -2);
for (const x of [1.6, 2.4]) part(roof, RB(.6, .4, .45, .04), clay(0xe7e9ee, { roughness: .5, transparent: true }), x, 3.24, -1.9);
/* parked scooters and a car out front */
placeInstances(outlet, makeScooter, [
  { p: [-2.6, 0, 4.0], ry: Math.PI / 2, col: 0xd9dde6 }, { p: [-2.0, 0, 4.05], ry: Math.PI / 2 + .1, col: 0x9a1f2a }, { p: [-1.4, 0, 4.0], ry: Math.PI / 2 - .08, col: 0x1f3f8a },
]);
placeInstances(outlet, makeSedan, [{ p: [-4.6, 0, 4.7], ry: 0, col: 0xd8dde6 }]);
const heroIcon = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICON.grocery, depthWrite: false })); heroIcon.position.set(0, 4.7, 0); heroIcon.scale.setScalar(.001); outlet.add(heroIcon);

/* counters */
const stripBase = () => new THREE.MeshStandardMaterial({ color: 0x0c2b3a, emissive: 0x10ccf9, emissiveIntensity: 0 });
function makeCounter(x, screenMat) {
  const g = new THREE.Group(); g.position.set(x, .2, 1.1); outlet.add(g);
  part(g, RB(1.3, .85, .6, .05), M.desk, 0, .425, 0);
  const strip = part(g, new THREE.BoxGeometry(1.31, .06, .61), stripBase(), 0, .62, 0, false);
  part(g, new THREE.CylinderGeometry(.03, .04, .26, 10), M.dark, -.12, .98, -.08);
  const mon = new THREE.Group(); mon.position.set(-.12, 1.22, -.06); mon.rotation.x = -.12; g.add(mon);
  part(mon, RB(.68, .46, .05, .02), M.dark, 0, 0, 0);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.62, .4), screenMat); scr.position.z = .027; mon.add(scr);
  part(g, RB(.16, .07, .2, .02), M.dark, .42, .885, .05);
  const cashier = person(0x4264d6, { work: true, long: x < 0, pants: 0x1c2030 }); cashier.position.set(0, 0, -.62); g.add(cashier);
  return { g, mon, scr, strip };
}
const heroScreenMat = new THREE.MeshBasicMaterial({ map: tillTex });
const sideScreenMat = new THREE.MeshBasicMaterial({ map: smallTillTex, color: 0x111111 });
const counters = [makeCounter(-2.3, sideScreenMat), makeCounter(0, heroScreenMat), makeCounter(2.3, sideScreenMat)];
const heroCounter = counters[1];
const cust1 = person(0xe0913a, { pants: 0x3a3f5a }); cust1.position.set(.15, .2, 2.05); cust1.rotation.y = Math.PI; outlet.add(cust1);
const cust2 = person(0x1f8a6a, { long: true, pants: 0x6a2a4a }); cust2.position.set(-2.2, .2, 2.0); cust2.rotation.y = Math.PI; outlet.add(cust2);
/* festival rush: extra shoppers queue at every counter while a festival is on */
const rush = new THREE.Group(); rush.visible = false; outlet.add(rush);
const fest = buildFestival(scene, {
  outlet, shops: FEST_SHOPS, lowPower, reduce,
  onBoom: b => { sound.cue('firework', b.dist, b.type, b.rocket); fwGlow = Math.min(.8, fwGlow + Math.min(1, 70 / b.dist) * .5); FW_COL.setHex(b.col); },
  onLaunch: (d, rise) => sound.cue('whistle', d, rise),
  onPattas: d => sound.pattas(d),
});
[[2.42, 2.05, 0xd94f8a, 0x2a2f4a, true], [2.95, 2.27, 0x0e8aa8, 0x3a3f5a], [3.32, 2.46, 0xffffff, 0x51331f, true], [-1.68, 2.24, 0x2f9e44, 0x3a2a1a], [-1.26, 2.45, 0xf4b400, 0x1d2a4a, true], [.68, 2.24, 0x7b2fa8, 0x23263a], [1.1, 2.45, 0xe8401c, 0x30344a, true]]
  .forEach(([x, z, shirt, pants, long], i) => { const p = person(shirt, { pants, long }); p.position.set(x, .2, z); p.rotation.y = Math.PI - .35 - (i % 2) * .12; rush.add(p); });
/* a shopping basket beside the customer */
{
  const bk = new THREE.Group(); bk.position.set(-2.5, .2, 1.85); outlet.add(bk);
  part(bk, new THREE.BoxGeometry(.3, .16, .2), clay(0xd2322e, { roughness: .6 }), 0, .08, 0);
  part(bk, new THREE.BoxGeometry(.1, .08, .06), clay(0xf4da07), -.05, .18, 0); part(bk, new THREE.BoxGeometry(.08, .1, .08), clay(0x1ed62b), .07, .19, 0);
}
/* product + scan beam */
const pack = new THREE.Group(); pack.position.set(.42, 1.32, 1.17); outlet.add(pack);
{ const t = packTex().clone(); t.repeat.set(1 / PACKS, 1); t.offset.x = 5 / PACKS; t.needsUpdate = true; LOOK_REAL.push(part(pack, new THREE.BoxGeometry(.16, .24, .09), new THREE.MeshStandardMaterial({ map: t, roughness: .4 }), 0, 0, 0)); }
LOOK_CLASSIC.push(part(pack, new THREE.BoxGeometry(.16, .24, .09), clay(0xff7a2e), 0, 0, 0), part(pack, new THREE.BoxGeometry(.165, .06, .095), clay(0x1d8a3a), 0, .05, 0));
const beam = new THREE.Mesh(new THREE.BoxGeometry(.26, .008, .008), glow(0xff2240, 4)); beam.position.set(.42, 1.3, 1.23); outlet.add(beam);

/* shelves + stock */
const shelfMat = lookMat(clay(0xd3d6d9, { roughness: .42, metalness: .35 }), { color: 0xb6c0e2, roughness: .7, metalness: 0 });
const SHELVES = [[-2.3, -2.12, 0], [0, -2.12, 0], [2.3, -2.12, 0], [-3.18, -.45, Math.PI / 2], [3.18, -.45, -Math.PI / 2]];
const stockSlots = [], backSlots = [];
SHELVES.forEach(([sx, sz, ry]) => {
  const g = new THREE.Group(); g.position.set(sx, .2, sz); g.rotation.y = ry; outlet.add(g);
  for (const ty of [.06, .58, 1.1, 1.62]) part(g, new THREE.BoxGeometry(2, .05, .5), shelfMat, 0, ty, 0);
  part(g, new THREE.BoxGeometry(.05, 1.7, .5), shelfMat, -1, .85, 0); part(g, new THREE.BoxGeometry(.05, 1.7, .5), shelfMat, 1, .85, 0);
  part(g, new THREE.BoxGeometry(2, 1.7, .04), shelfMat, 0, .85, -.24);
  g.updateMatrix();
  for (let t = 0; t < 3; t++) for (let k = 0; k < 8; k++) {
    const h = .2 + rnd() * .14, w = .16 + rnd() * .05;
    const p = V(-.85 + k * .243, .085 + t * .52 + h / 2, .09).applyMatrix4(g.matrix);
    stockSlots.push({ p, h, w, ry });
    const hb = .18 + rnd() * .16; backSlots.push({ p: V(-.85 + k * .243, .085 + t * .52 + hb / 2, -.12).applyMatrix4(g.matrix), h: hb, w: .17 + rnd() * .05, ry });
  }
});
const PROD_COLS = ['#e2533a', '#f4da07', '#1ed62b', '#4264d6', '#ffffff', '#ff8a3d', '#10ccf9', '#b84bd6', '#ff5fa2'];
const dmyB = new THREE.Object3D();
const stockMat = lookMat(new THREE.MeshStandardMaterial({ map: packTex(), roughness: .45, emissive: 0x10ccf9, emissiveIntensity: 0 }), { map: null, roughness: .55 });
stockMat.onBeforeCompile = sh => {   // each pack picks its printed design from the atlas
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPack;')
    .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vec2((vMapUv.x + aPack) / ${PACKS}.0, vMapUv.y);\n#endif`);
};
const stock = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stockMat, stockSlots.length);
stock.geometry.setAttribute('aPack', new THREE.InstancedBufferAttribute(Float32Array.from(stockSlots, (_, i) => (i * 5 + Math.floor(i / 8)) % PACKS), 1));
stock.castShadow = true; stock.frustumCulled = false; outlet.add(stock);
const stockOrder = stockSlots.map((_, i) => i).sort(() => rnd() - .5);
const stockTh = new Float32Array(stockSlots.length); stockOrder.forEach((idx, k) => { stockTh[idx] = k / stockSlots.length; });
stockSlots.forEach((s, i) => stock.setColorAt(i, new THREE.Color(1, 1, 1)));
{
  const backMat = new THREE.MeshStandardMaterial({ map: stockMat.map, roughness: .45 }); backMat.onBeforeCompile = stockMat.onBeforeCompile;
  const back = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), backMat, backSlots.length);
  back.geometry.setAttribute('aPack', new THREE.InstancedBufferAttribute(Float32Array.from(backSlots, (_, i) => (i * 3 + 1) % PACKS), 1));
  backSlots.forEach((b, i) => { dmyB.position.copy(b.p); dmyB.rotation.set(0, b.ry, 0); dmyB.scale.set(b.w, b.h, .2); dmyB.updateMatrix(); back.setMatrixAt(i, dmyB.matrix); });
  back.receiveShadow = true; outlet.add(back); LOOK_REAL.push(back);
}
stock.instanceColor.needsUpdate = true;
const dmy = new THREE.Object3D();
let stockKey = -1;
function updateStock(f0) {
  if (f0 === stockKey) return; stockKey = f0;
  stockSlots.forEach((s, i) => {
    const f = smooth(clamp01((f0 - stockTh[i] * .85) / .15)), z = Math.max(f, .0001);
    dmy.position.copy(s.p); dmy.position.y += (1 - f) * .7; dmy.rotation.set(0, s.ry, 0);
    dmy.scale.set(s.w * z, s.h * z, .26 * z); dmy.updateMatrix(); stock.setMatrixAt(i, dmy.matrix);
  });
  stock.instanceMatrix.needsUpdate = true;
}
updateStock(0);

/* live-shelf links between every counter and the shelf hub */
const HUB = V(0, 2.5, -1.95);
const hub = new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 14), glow(0x10ccf9, 2.6)); hub.position.copy(HUB); outlet.add(hub);
const linkMat = glow(0x10ccf9, 2.2);
const links = counters.map(c => {
  const a = V(c.g.position.x - .12, 1.72, 1.04);
  const curve = new THREE.QuadraticBezierCurve3(a, V((a.x + HUB.x) / 2, 3.2, (a.z + HUB.z) / 2), HUB);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .016, 6), linkMat); m.userData.total = 48 * 6 * 6; outlet.add(m);
  const dots = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), glow(0xffffff, 3)); outlet.add(d); return d; });
  return { m, curve, dots };
});

/* UPI: QR card, customer phone, burst, coin, vault */
const qrCard = new THREE.Mesh(new THREE.PlaneGeometry(.34, .42), new THREE.MeshBasicMaterial({ map: qrTex, transparent: true }));
outlet.add(qrCard);
const custPhone = new THREE.Group(); outlet.add(custPhone);
part(custPhone, RB(.21, .43, .025, .03), M.dark, 0, 0, 0, false);
{ const sc = new THREE.Mesh(new THREE.PlaneGeometry(.19, .4), new THREE.MeshBasicMaterial({ map: custTex })); sc.position.z = .014; custPhone.add(sc); }
const burst = new THREE.Group(); outlet.add(burst);
const burstRing = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1ed62b).multiplyScalar(2.4), toneMapped: false, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
burst.add(burstRing);
const sparks = Array.from({ length: 14 }, (_, i) => { const sp = new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 6), glow(0x1ed62b, 3)); sp.userData.a = i / 14 * Math.PI * 2; burst.add(sp); return sp; });
const VAULT = V(5.2, 0, 4.4);
const vault = new THREE.Group(); vault.position.copy(VAULT); outlet.add(vault);
part(vault, RB(1.3, .2, 1.2, .05), clay(0x262e72), 0, .1, 0);
part(vault, RB(1.1, 1.3, 1.0, .1), clay(0x2f4cae, { roughness: .45, metalness: .3 }), 0, .85, 0);
{ const d = part(vault, new THREE.CylinderGeometry(.36, .36, .06, 32), clay(0xc7d0ea, { roughness: .3, metalness: .6 }), 0, .85, .52); d.rotation.x = Math.PI / 2;
  const k = part(vault, new THREE.CylinderGeometry(.1, .1, .08, 16), M.dark, 0, .85, .57); k.rotation.x = Math.PI / 2; }
const vaultRingMat = new THREE.MeshStandardMaterial({ color: 0x0b3010, emissive: 0x1ed62b, emissiveIntensity: .2 });
part(vault, new THREE.TorusGeometry(.42, .03, 8, 40), vaultRingMat, 0, .85, .53, false);
const coinCurve = new THREE.QuadraticBezierCurve3(V(-.12, 1.55, 1.2), V(2.6, 4.2, 3.4), V(5.2, 1.05, 4.95));
const coin = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), glow(0xffd54a, 3)); outlet.add(coin);
const coinTrail = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.07 * (1 - i / 10), 10, 8), glow(0xffd54a, 2.2 - i * .2)); outlet.add(m); return m; });

/* offline: queued bills that fly to the server */
const SERVER = V(29, 0, -22);
const CARD_N = 6;
const cardMat = new THREE.MeshBasicMaterial({ map: billCardTex, transparent: true, side: THREE.DoubleSide });
const CARD_MAX = 12;
const cards = Array.from({ length: CARD_MAX }, (_, i) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.2, .27), cardMat); scene.add(m);
  const base = V(.68, 1.28 + i * .085, 1.25);
  m.userData = { base, rz: (rnd() - .5) * .5, curve: new THREE.CatmullRomCurve3([base, V(1.6, 4.6, 2.6), V(9, 9, -4), V(20, 10, -15), V(SERVER.x, 8.6, SERVER.z)]) };
  return m;
});

/* server hub */
const server = new THREE.Group(); server.position.copy(SERVER); scene.add(server);
part(server, new THREE.CylinderGeometry(4, 4.3, .3, 40), clay(0x1a2163), 0, .15, 0);
part(server, RB(3, 6, 3, .15), new THREE.MeshStandardMaterial({ color: 0x141a52, roughness: .3, emissive: 0xffffff, emissiveMap: rackTex, emissiveIntensity: 1.4 }), 0, 3.3, 0);
const sRings = [6.9, 7.7].map((y, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(2.4 - i * .5, .05, 8, 60), glow(0x10ccf9, 2.4)); r.position.y = y; r.rotation.x = Math.PI / 2; server.add(r); return r; });
const beacon = new THREE.Mesh(new THREE.SphereGeometry(.35, 20, 14), glow(0x10ccf9, 2.6)); beacon.position.y = 8.4; server.add(beacon);
const sBeamMat = new THREE.MeshBasicMaterial({ color: 0x10ccf9, transparent: true, opacity: .15, blending: THREE.AdditiveBlending, depthWrite: false });
const sBeam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 60, 12, 1, true), sBeamMat); sBeam.position.y = 38; server.add(sBeam);

/* ---------- Branch 1: the supermarket + a pharmacy + a cafe ---------- */
const pharmacy = makeShop('pharmacy'); pharmacy.position.set(-9.2, 0, -.5); scene.add(pharmacy);
const cafe = makeShop('cafe'); cafe.position.set(9.2, 0, -.5); scene.add(cafe);
const b1Mats = [...pharmacy.userData.mats, ...cafe.userData.mats];
const outline1 = ribbon(roundRectPts(-12.8, -6.6, 12.8, 6.6, 1.8), .24, .06, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x10ccf9).multiplyScalar(2), toneMapped: false, side: THREE.DoubleSide }));
scene.add(outline1);
const b1Icons = [heroIcon, pharmacy.userData.icon, cafe.userData.icon];
const B1_ALT = [];   // shops the setup builder puts beside the first outlet in place of the pharmacy and cafe

/* ---------- branches that drop in from the sky ---------- */
const BRANCHES = [
  { c: V(-30, 0, -.5), types: ['fashion', 'grocery', 'electronics'] },
  { c: V(0, 0, -22), types: ['bakery', 'pharmacy', 'grocery'] },
  { c: V(-30, 0, -22), types: ['electronics', 'cafe', 'fashion'] },
].map((b, bi) => {
  const grp = new THREE.Group(); grp.position.copy(b.c); grp.visible = false; scene.add(grp);
  const shops = b.types.map((t, j) => { const sh = makeShop(t); sh.position.set((j - 1) * 8.6, 0, 0); grp.add(sh); return sh; });
  const mats = shops.flatMap(sh => sh.userData.mats);
  const lotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x10ccf9).multiplyScalar(1.8), toneMapped: false, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const lot = ribbon(roundRectPts(b.c.x - 12.8, b.c.z - 6.6, b.c.x + 12.8, b.c.z + 6.6, 1.8), .24, .06, lotMat); scene.add(lot);
  const dust = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fdcff).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  dust.rotation.x = -Math.PI / 2; dust.position.set(b.c.x, .1, b.c.z); scene.add(dust);
  return { ...b, grp, shops, mats, lotMat, dust, lit: 0, landed: false, name: BR_NAMES[bi + 1], orig: shops.slice(), cache: {}, keep: true, keepK: 1 };
});

/* ---------- warehouse (Warehouse Daddy) ---------- */
const WH = V(29, 0, -1);
const wh = new THREE.Group(); wh.position.copy(WH); wh.rotation.y = -Math.PI / 2; scene.add(wh);
const whSlab = part(wh, RB(11.2, .3, 14, .1), lookMat(clay(0x6a6b6c, { roughness: .95 }), { color: 0x2a3478, roughness: .82 }), 0, .15, 0);
const whBody = new THREE.Group(); wh.add(whBody);
{
  const corr = corrugatedTex(); corr.wrapS = corr.wrapT = THREE.RepeatWrapping; corr.repeat.set(4, 1);
  part(whBody, RB(10, 4.2, 12, .06), new THREE.MeshStandardMaterial({ color: 0x2a7f95, map: corr, bumpMap: corr, bumpScale: 2, roughness: .55, metalness: .45 }), 0, 2.4, 0);
  part(whBody, new THREE.BoxGeometry(10.04, .5, 12.04), lookMat(clay(0x6c6e72, { roughness: .95 }), { color: 0x58607a }), 0, .55, 0);      // concrete base course
  const sh = new THREE.Shape(); sh.moveTo(-5.4, 0); sh.lineTo(5.4, 0); sh.lineTo(0, 1.6); sh.closePath();
  const rg = new THREE.ExtrudeGeometry(sh, { depth: 12.4, bevelEnabled: false }); rg.translate(0, 0, -6.2);
  const rc = corrugatedTex(); rc.wrapS = rc.wrapT = THREE.RepeatWrapping; rc.repeat.set(1.2, .7); rc.rotation = Math.PI / 2;
  part(whBody, rg, lookMat(new THREE.MeshStandardMaterial({ color: 0x7c8086, map: rc, bumpMap: rc, bumpScale: 2, roughness: .45, metalness: .55 }), { color: 0x3c4a78 }), 0, 4.5, 0);
  for (const z of [-4, -2, 0, 2, 4]) for (const sx of [-5.06, 5.06]) part(whBody, new THREE.BoxGeometry(.18, 4.2, .3), clay(0x1d5a6a, { metalness: .4, roughness: .5 }), sx, 2.4, z);
  part(whBody, new THREE.BoxGeometry(.5, .3, 12.4), lookMat(clay(0x3c3f44, { metalness: .5, roughness: .4 }), { color: 0x2a3350 }), 0, 6.12, 0);   // ridge vent
  for (const z of [-4.5, 4.5]) part(whBody, new THREE.CylinderGeometry(.05, .05, 4.2, 8), clay(0x2a3040, { metalness: .6 }), 5.1, 2.4, z * .6);   // downpipes
}
const doors = [-2.4, 2.4].map(dx => {
  part(whBody, new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: whInTex, color: new THREE.Color(1.25, 1.25, 1.25) }), dx, 1.95, 6.02, false);
  const dg = new THREE.PlaneGeometry(3.2, 3.2); dg.translate(0, -1.6, 0);
  const door = part(whBody, dg, new THREE.MeshStandardMaterial({ map: doorTex, roughness: .5 }), dx, 3.55, 6.04, false);
  part(whBody, new THREE.BoxGeometry(3.5, .2, .2), clay(0x123f4c), dx, 3.66, 6.06);
  return door;
});
const whSignMat = new THREE.MeshStandardMaterial({ color: 0x0e3d4a, emissive: 0x10ccf9, emissiveIntensity: 1.4 });
part(whBody, RB(7.6, .55, .12, .05), whSignMat, 0, 4.05, 6.07, false);
part(whBody, RB(10, .7, 1.6, .03), lookMat(clay(0x7d7e80, { roughness: .95 }), { color: 0x6a7090 }), 0, .35, 6.9);
/* dock details: hazard edge, rubber bumpers, lamps, forklift, stacked pallets */
part(whBody, new THREE.BoxGeometry(10, .03, .14), new THREE.MeshStandardMaterial({ map: hazardTex(), roughness: .6 }), 0, .715, 7.63, false);
for (const dx of [-2.4, 2.4]) for (const s of [-.7, .7]) part(whBody, RB(.18, .28, .12, .03), clay(0x111214, { roughness: .9 }), dx + s, .42, 7.74);
const dockLampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d0).multiplyScalar(2.6), toneMapped: false });
const dockPoolMat = new THREE.MeshBasicMaterial({ color: 0xffdcaa, map: poolTex(), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
for (const dx of [-4.3, 4.3]) {
  part(whBody, RB(.36, .12, .3, .03), clay(0x2a3040, { metalness: .5 }), dx, 3.6, 6.15);
  part(whBody, new THREE.BoxGeometry(.3, .02, .24), dockLampMat, dx, 3.535, 6.17, false);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), dockPoolMat); pl.rotation.x = -Math.PI / 2; pl.position.set(dx * .7, .04, 8.6); whBody.add(pl);
}
{
  const fk = makeForklift(); fk.position.set(4.0, .7, 6.95); fk.rotation.y = Math.PI; whBody.add(fk);
  const ctn = new THREE.MeshStandardMaterial({ map: cartonTex(), roughness: .9 }), wood = clay(0x8a6a44, { roughness: .9 });
  for (const [px, n] of [[-4.1, 4], [-3.2, 3], [-1.95, 4]]) {
    part(whBody, new THREE.BoxGeometry(.7, .1, .7), wood, px, .75, 6.9);
    for (let k = 0; k < n; k++) part(whBody, RB(.32, .3, .32, .02), ctn, px + (k % 2 - .5) * .34, .95 + Math.floor(k / 2) * .3, 6.9 + (k % 3 === 2 ? .17 : -.08));
  }
}
wh.updateMatrixWorld(true);
const DOCK = Array.from({ length: 6 }, (_, k) => wh.localToWorld(V(-.65 + (k % 3) * .65, .7 + .29 + Math.floor(k / 3) * .58, 6.9)));

/* delivery truck */
const truck = makeTruck(); truck.scale.z = .9; scene.add(truck);
const truckCurve = new THREE.CatmullRomCurve3([V(19.2, 0, -1), V(17.9, 0, -.9), V(16.8, 0, .3), V(16.6, 0, 2.6), V(16.6, 0, 7), V(15.6, 0, 9.3), V(13.5, 0, 9.6), V(6, 0, 9.6), V(2.6, 0, 9.4), V(1, 0, 8.3), V(.4, 0, 6.8)], false, 'centripetal');
const truckLen = truckCurve.getLength();
const BED = Array.from({ length: 6 }, (_, k) => V(-1.45 + (k % 3) * .62, .7 + .28, k < 3 ? -.38 : .38));
const cartonMat = new THREE.MeshStandardMaterial({ map: cartonTex(), roughness: .9 });
const crates = Array.from({ length: 6 }, () => part(scene, RB(.55, .55, .55, .025), cartonMat, 0, 0, 0));

/* stock request orb + rings */
const pingCurve = new THREE.QuadraticBezierCurve3(V(0, 3.6, 0), V(15, 14, -1), V(WH.x, 7.2, WH.z));
const pingOrb = new THREE.Mesh(new THREE.SphereGeometry(.28, 18, 12), glow(0xf4da07, 3)); scene.add(pingOrb);
const pingTrail = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.22 * (1 - i / 11), 10, 8), glow(0xf4da07, 2.2 - i * .18)); scene.add(m); return m; });
const ringMat = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), toneMapped: false, transparent: true, side: THREE.DoubleSide, depthWrite: false });
const pingRing = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64), ringMat(0xf4da07)); pingRing.rotation.x = -Math.PI / 2; pingRing.position.set(0, 3.3, 0); scene.add(pingRing);
const okRing = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64), ringMat(0x1ed62b)); okRing.position.set(22.9, 4.05, -1); scene.add(okRing);
const inRing = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64), ringMat(0x1ed62b)); inRing.rotation.x = -Math.PI / 2; inRing.position.set(0, .3, 0); scene.add(inRing);

/* ---------- owner devices floating above the city ---------- */
const D0 = V(-6, 18, -8);
const devices = new THREE.Group(); devices.position.copy(D0); scene.add(devices);
const laptop = new THREE.Group(); laptop.position.set(-2.4, 0, 0); laptop.rotation.y = .18; devices.add(laptop);
const alu = new THREE.MeshPhysicalMaterial({ color: 0xb9c0cc, roughness: .28, metalness: .92, clearcoat: .3 });
const blackGlass = new THREE.MeshPhysicalMaterial({ color: 0x07080c, roughness: .05, metalness: .2, clearcoat: 1 });
part(laptop, RB(6, .2, 4, .12), alu, 0, 0, 0);
{ const kb = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.2), new THREE.MeshStandardMaterial({ map: keyboardTex(), roughness: .6 })); kb.rotation.x = -Math.PI / 2; kb.position.set(0, .101, -.45); laptop.add(kb); }
part(laptop, RB(2.2, .01, 1.25, .004), new THREE.MeshStandardMaterial({ color: 0xa9b0bd, roughness: .35, metalness: .7 }), 0, .101, 1.2, false);   // trackpad
for (const x of [-2.75, 2.75]) part(laptop, new THREE.BoxGeometry(.18, .012, 1.6), new THREE.MeshStandardMaterial({ color: 0x2a2e38, roughness: .8 }), x, .101, -.5, false);   // speaker grilles
const lid = new THREE.Group(); lid.position.set(0, .1, -1.95); laptop.add(lid);
part(lid, RB(6, 3.8, .12, .12), alu, 0, 1.9, 0);
part(lid, new THREE.PlaneGeometry(5.92, 3.72), blackGlass, 0, 1.9, .062, false);
part(lid, new THREE.CircleGeometry(.035, 12), new THREE.MeshBasicMaterial({ color: 0x1a2a3a }), 0, 3.72, .064, false);
const lapScreen = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.45), new THREE.MeshBasicMaterial({ map: lapTex })); lapScreen.position.set(0, 1.92, .066); lid.add(lapScreen);
const ownPhone = new THREE.Group(); ownPhone.position.set(4.7, 1.5, 1.3); ownPhone.rotation.y = -.32; devices.add(ownPhone);
part(ownPhone, RB(1.45, 2.95, .14, .2), new THREE.MeshPhysicalMaterial({ color: 0x3a3d45, roughness: .3, metalness: .9 }), 0, 0, 0);
part(ownPhone, RB(1.39, 2.89, .02, .17), blackGlass, 0, 0, .066, false);
for (const [y, h] of [[.7, .3], [.25, .22], [-.05, .22]]) part(ownPhone, RB(.03, h, .06, .012), new THREE.MeshPhysicalMaterial({ color: 0x3a3d45, roughness: .3, metalness: .9 }), -.735, y, 0, false);
part(ownPhone, RB(.5, .5, .04, .1), blackGlass, .38, 1.05, -.08);
const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.74), new THREE.MeshBasicMaterial({ map: ownTex })); phoneScreen.position.z = .078; ownPhone.add(phoneScreen);

/* data streams from every shop up to the owner's screens */
const STREAM_N = lowPower ? 150 : 340;
const streams = new THREE.InstancedMesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), STREAM_N);
const STREAM_C = [new THREE.Color(0x10ccf9).multiplyScalar(2.4), new THREE.Color(0x1ed62b).multiplyScalar(2.4)];
const SRC = [{ p: V(0, 3.2, .4), b: -1 }, { p: V(-9.2, 2.8, -.5), b: -1 }, { p: V(9.2, 2.8, -.5), b: -1 }, { p: V(WH.x, 6, WH.z), b: 'wh' }];
BRANCHES.forEach((b, bi) => b.types.forEach((_, j) => SRC.push({ p: V(b.c.x + (j - 1) * 8.6, 2.8, b.c.z), b: bi })));
const streamData = Array.from({ length: STREAM_N }, (_, i) => { streams.setColorAt(i, STREAM_C[rnd() < .72 ? 0 : 1]); return { s: i % SRC.length, d: i % 3 === 0 ? 1 : 0, o: rnd(), sp: .16 + rnd() * .16, k: rnd() }; });
streams.instanceColor.needsUpdate = true; streams.frustumCulled = false; scene.add(streams);

/* month-end sheets */
const sheets = SHEETS.map(([t, c, sb], j) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.43), new THREE.MeshBasicMaterial({ map: sheetTex(t, c, sb), color: new THREE.Color(.8, .8, .82), transparent: true, alphaTest: .4, side: THREE.DoubleSide }));
  m.userData = { fan: V(-9.4 + j * 2.9, 19.6 + Math.sin(j * 1.3) * .25, -2.6), frz: (j - 1.5) * -.07, stack: V(-1.8, 18.2 + j * .06, -2.2), srz: (j - 1.5) * .05 };
  scene.add(m); return m;
});

/* security shield */
const SHIELD_C = V(-6, 0, -9), SHIELD_R = 64;
const shield = new THREE.Group(); shield.position.copy(SHIELD_C); scene.add(shield);
const shieldU = { uColor: { value: new THREE.Color(0x10ccf9) }, uOp: { value: 0 } };
shield.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: shieldU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 uColor; uniform float uOp; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1. - abs(dot(vN, vV)), 2.4); gl_FragColor = vec4(uColor * (.2 + 1.8 * f), (.05 + f * .7) * uOp);\n#include <colorspace_fragment>\n}'
})));
const shieldWireMat = new THREE.MeshBasicMaterial({ color: 0x10ccf9, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: [new THREE.Plane(V(0, 1, 0), 0)] });
shield.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), shieldWireMat));
const sweep = new THREE.Mesh(new THREE.TorusGeometry(1, .005, 6, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x10ccf9).multiplyScalar(2.5), toneMapped: false, transparent: true }));
sweep.rotation.x = Math.PI / 2; shield.add(sweep);

/* voice rings */
const vRings = Array.from({ length: 4 }, () => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, .018, 8, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x10ccf9).multiplyScalar(2.2), toneMapped: false, transparent: true, depthWrite: false })); scene.add(r); return r; });

/* ------------------------------------------------------------------ */
/* Labels anchored to the 3D world                                     */
/* ------------------------------------------------------------------ */
const IC = {
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20a2 2 0 004 0"/></svg>',
  wifi: '<svg viewBox="0 0 24 24"><path d="M2 8.8a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M3 3l18 18"/></svg>',
  server: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="7" rx="2"/><path d="M8 6.5h.01M8 17.5h.01"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/></svg>',
  bank: '<svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6M5 10v9M19 10v9M9 10v9M15 10v9M3 21h18"/></svg>',
};
const labelsEl = document.querySelector('.labels');
const LABELS = [];
function label(html, cls, pos, op) {
  const el = document.createElement('div'); el.className = 'tg ' + cls; el.innerHTML = `<div class="tg-in">${html}</div>`; labelsEl.appendChild(el);
  const L = { el, pos, op, shown: false }; LABELS.push(L); return L;
}
const S = {
  cx: 30, cy: 24, cz: 40, lx: -1, ly: 0, lz: -6, rot: 0, sx: 1,
  roof: 0, screen: 0, scan: 0, items: 0, qr: 0, phone: 0, paid: 0, coin: 0, vault: 0, offline: 0, queue: 0, upload: 0, synced: 0,
  stock: 0, ctr: 0, links: 0, sales: 0, outline: 0, icons: 0, wh: 0, ping: 0, approve: 0, door: 0, load: 0, follow: 0, truck: 0, restock: 0,
  lots: 0, drop1: 0, drop2: 0, drop3: 0, devices: 0, stream: 0, dash: 0, sheets: 0, stack: 0, sheetsOut: 0, shield: 0, keys: 0, voice: 0, dusk: 0, rain: 0,
  labPaid: 0, labVault: 0, labOff: 0, labServer: 0, labOutlet: 0, labShops: 0, labWh: 0, labIn: 0, labGrow: 0, labOwner: 0, labSafe: 0, labVoice: 0,
};
const wp = (obj, x, y, z) => () => obj.localToWorld(V(x, y, z));
label(`${IC.check}Bill marked paid`, 'ok', V(-.12, 1.95, 1.04), () => S.labPaid);
label(`${IC.bank}Your account`, 'ok', V(VAULT.x, 1.9, VAULT.z), () => S.labVault);
label(`${IC.wifi}Offline · still billing`, 'red', V(-.12, 1.95, 1.04), () => S.labOff * S.offline);
label(`${IC.server}Server`, 'cyan', V(SERVER.x, 9.6, SERVER.z), () => S.labServer);
['Counter 1', 'Counter 2', 'Counter 3'].forEach((t, i) => label(`<span class="dot"></span>${t}`, 'cyan', V(counters[i].g.position.x - .12, 1.95, 1.04), () => S.labOutlet * clamp01(S.links * 3 - i * .4)));
const shelfLab = label(`${IC.box}One live shelf <small class="sv">1,240 items</small>`, 'cyan', V(HUB.x, HUB.y + .25, HUB.z), () => S.labOutlet * S.links);
const shelfVal = shelfLab.el.querySelector('.sv');
label(`<span class="dot"></span>Kochi branch`, 'cyan', V(0, .4, 6.6), () => S.labShops * S.outline);
[[0, 'Supermarket'], [1, 'Pharmacy'], [2, 'Cafe']].forEach(([j, t]) => {
  const ic = b1Icons[j]; label(`<span class="dot"></span>${t}`, '', () => ic.getWorldPosition(V()).add(V(0, .9, 0)), () => S.labShops * clamp01(S.icons * 1.6 - j * .3));
});
label(`${IC.box}Warehouse Daddy`, 'teal', V(WH.x, 7.9, WH.z), () => S.labWh * clamp01(S.wh * 2 - 1));
label(`${IC.bell}Stock request`, 'warn', () => pingOrb.position, () => S.labWh * win(S.ping));
label(`${IC.check}Approved`, 'ok', V(22.9, 5.2, -1), () => S.labWh * S.approve * (1 - clamp01(S.truck * 5)));
label(`${IC.bell}Delivery on its way`, 'warn bell', V(0, 4.3, 2.6), () => S.labWh * win(S.truck, 12));
label(`${IC.check}Counted in · stock updated`, 'ok', V(0, 4.3, 2.6), () => S.labIn * S.restock);
BRANCHES.forEach(b => label(`${IC.key}${b.name} branch <small>activated</small>`, 'ok', V(b.c.x, 4.2, b.c.z + 3), () => S.labGrow * b.lit));
label(`<span class="dot"></span>Owner app · desktop`, 'cyan', wp(lid, 0, 4.1, 0), () => S.labOwner * S.devices);
label(`<span class="dot"></span>Owner app · mobile`, 'cyan', wp(ownPhone, 0, 1.75, 0), () => S.labOwner * S.devices);
const sheetOp = [0, 0, 0, 0];
sheets.forEach((m, j) => label(`${IC.check}${SHEETS[j][0]}`, 'ok', wp(m, 0, 1.95, 0), () => sheetOp[j]));
label(`${IC.check}Month end · ready`, 'ok', V(-1.8, 19.4, -2.2), () => S.stack * (1 - S.sheetsOut));
const KEY_PTS = [[V(0, 4.2, 0), 'Counter computers'], [V(-9.2, 3.6, -.5), 'Pharmacy till'], [V(9.2, 3.6, -.5), 'Cafe till'], [V(WH.x, 7.6, WH.z), 'Warehouse PCs'], [V(-30, 3.6, -.5), 'Thrissur'], [V(0, 3.6, -22), 'Kozhikode'], [V(-30, 3.6, -22), 'Kannur']];
KEY_PTS.forEach(([p, t], i) => label(`${IC.key}${t} <small>approved</small>`, 'ok', p, () => S.labSafe * clamp01(S.keys * 1.8 - i * .12)));
label(`${IC.server}Automatic backups`, 'cyan', V(SERVER.x, 10, SERVER.z), () => S.labSafe * S.keys);
const capLab = label(`<span class="lang"></span><span class="line"></span><span class="gloss"></span><span class="wave">${'<i></i>'.repeat(14)}</span><span class="reply"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11"/></svg><span class="rt"></span></span>`, 'caps', wp(ownPhone, 0, -1.6, 0), () => S.labVoice * clamp01(S.voice * 6));
capLab.el.querySelectorAll('.wave i').forEach((i, k) => { i.style.animationDelay = (k * .07) + 's'; });
const capLang = capLab.el.querySelector('.lang'), capLine = capLab.el.querySelector('.line'), capGloss = capLab.el.querySelector('.gloss'), capReply = capLab.el.querySelector('.rt');
let capQ = null, capTxt = '', capPh = '';
/* one question every VQ_LEN seconds while the voice chapter is on screen,
   unless the visitor asks their own (live): then their question holds the phone */
let vT0 = -1;
const live = { q: null, t0: 0, listening: false, spoken: false };
const LIVE_HOLD = 16;
function voiceState() {
  if (S.voice <= .05) { vT0 = -1; return null; }
  if (live.q) {
    if (live.listening) return { q: live.q, p: 1.2, full: true };
    const e = time - live.t0;
    if (e < LIVE_HOLD) return { q: live.q, p: reduce ? VQ_LEN - .01 : Math.min(e, VQ_LEN - .01), full: true, live: true };
    live.q = null; vT0 = time;
  }
  if (vT0 < 0) vT0 = time;
  if (reduce) return { q: VQ[Math.min(VQ.length - 1, Math.floor(S.voice * 4.4))], p: VQ_LEN - .01 };
  const e = time - vT0; return { q: VQ[Math.floor(e / VQ_LEN) % VQ.length], p: e % VQ_LEN };
}

/* ------------------------------------------------------------------ */
/* Master scroll timeline                                              */
/* ------------------------------------------------------------------ */
const storyEl = document.querySelector('.story');
const chs = [...document.querySelectorAll('.story .ch')];
chs.forEach((c, i) => { c.dataset.i = i; });
const s = [0, 1, 2.5, 4.5, 6.5, 8, 9.5, 12, 13.5, 15.5, 17, 18.2, 19.7];
const uPx = () => innerHeight * (mobileQ.matches ? .8 : 1);
const total = (storyEl.offsetHeight - innerHeight) / uPx();
const REST = s.map((v, i) => i === 0 ? 0 : i < 12 ? s[i + 1] - .45 : Math.min(total, 19.95));
chapterY = i => REST[i] * uPx();

const C = {
  c1: { cx: .55, cy: 1.8, cz: 2.55, lx: -.05, ly: 1.4, lz: 1.05, rot: 0, sx: 1 },
  c2a: { cx: 1.0, cy: 2.0, cz: 3.4, lx: .2, ly: 1.62, lz: 1.4, rot: 0, sx: 1 },
  c2b: { cx: 2.4, cy: 4.8, cz: 12.8, lx: 2.6, ly: 1.2, lz: 3.0, rot: 0, sx: 1 },
  c3a: { cx: 3.7, cy: 3.5, cz: 6.6, lx: .3, ly: 1.25, lz: 1.0, rot: 0, sx: -1 },
  c3b: { cx: -4, cy: 15, cz: 24, lx: 13, ly: 2.5, lz: -9, rot: 0, sx: -1 },
  c4: { cx: 7.4, cy: 7.9, cz: 10, lx: 0, ly: .7, lz: -.4, rot: -.22, sx: 1 },
  c5: { cx: 6.5, cy: 25, cz: 31, lx: 4.6, ly: 0, lz: -1, rot: 0, sx: -1 },
  c6a: { cx: 19, cy: 16, cz: 27, lx: 24.5, ly: 3.5, lz: -2, rot: 0, sx: 1 },
  c6b: { cx: 7.5, cy: 10.5, cz: 17.5, lx: .6, ly: 1.4, lz: 3.4, rot: 0, sx: 1 },
  c7: { cx: 1, cy: 50, cz: 42, lx: -10, ly: 0, lz: -13, rot: 0, sx: -1 },
  c8: { cx: -5, cy: 22.5, cz: 23, lx: -5.5, ly: 17.2, lz: -8, rot: 0, sx: 1 },
  c9: { cx: -2, cy: 23, cz: 15.5, lx: -4.2, ly: 18.8, lz: -3, rot: 0, sx: -1 },
  c10: { cx: 46, cy: 60, cz: 72, lx: -4, ly: 0, lz: -8, rot: 0, sx: 1 },
  c11: { cx: 3.8, cy: 21.6, cz: 5.6, lx: .4, ly: 18.9, lz: -6.2, rot: 0, sx: -1 },
  c12: { cx: 44, cy: 26, cz: 52, lx: -6, ly: 2, lz: -10, rot: .12, sx: 0 },
};
/* with the setup builder the last panel sits on the right, so the city stays in view on the left */
if (document.querySelector('#demo .setup')) { C.c12.sx = -1; C.c12.cx = 40; C.c12.cz = 56; document.querySelector('#demo').dataset.side = 'right'; }
const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
const cam = (k, t, d) => tl.to(S, { ...k, duration: d, ease: 'power2.inOut' }, t);
const to = (p, t, d = .2, ease = 'power1.inOut') => tl.to(S, { ...p, duration: d, ease }, t);
const show = (f, on, off, d = .15) => { tl.to(S, { [f]: 1, duration: d }, on); tl.to(S, { [f]: 0, duration: d }, off); };
/* 01 counter */
cam(C.c1, .12, 1.05); to({ roof: 1 }, .25, .65); to({ screen: 1 }, 1.05, .12); to({ scan: 1 }, 1.25, .6); to({ items: 5 }, 1.25, .7);
/* 02 UPI */
cam(C.c2a, 2.0, .6); to({ qr: 1 }, 2.55, .4, 'power2.out'); to({ phone: 1 }, 2.9, .4, 'power3.out'); to({ paid: 1 }, 3.32, .18);
show('labPaid', 3.35, 4.1); cam(C.c2b, 3.45, .45); to({ coin: 1 }, 3.55, .45); to({ vault: 1 }, 3.95, .12); show('labVault', 3.6, 4.25);
to({ qr: 0 }, 3.95, .2); to({ phone: 0 }, 3.95, .25, 'power2.in');
/* 03 offline: a monsoon storm rolls in, the line goes down, the shop keeps billing; the rain clears as the bills upload */
to({ rain: 1 }, 3.9, .55, 'power1.in'); to({ rain: 0 }, 5.55, .6, 'power1.out');
cam(C.c3a, 4.05, .55); to({ offline: 1 }, 4.55, .2); show('labOff', 4.55, 5.5); to({ queue: CARD_N }, 4.75, .65);
to({ offline: 0 }, 5.35, .15); cam(C.c3b, 5.4, .55); show('labServer', 5.5, 6.3); to({ upload: 1 }, 5.5, .5); to({ synced: 1 }, 5.98, .05);
/* 04 outlet */
cam(C.c4, 6.05, .7); to({ rot: .12 }, 6.8, .7, 'none'); to({ stock: 1 }, 6.65, .6, 'power1.out'); to({ ctr: 1 }, 6.85, .3); to({ links: 1 }, 7.0, .35); to({ sales: 1 }, 7.2, .3);
show('labOutlet', 6.85, 7.55);
/* 05 branch */
cam(C.c5, 7.55, .7); to({ roof: 0 }, 7.6, .4); to({ outline: 1 }, 8.15, .6); to({ icons: 1 }, 8.25, .6); show('labShops', 8.3, 9.1);
/* 06 warehouse */
cam(C.c6a, 9.0, .7); to({ wh: 1 }, 9.55, .45, 'power3.out'); show('labWh', 9.7, 11.3);
to({ ping: 1 }, 9.95, .35); to({ approve: 1 }, 10.3, .12); to({ door: 1 }, 10.35, .2); to({ load: 1 }, 10.45, .25);
to({ follow: 1 }, 10.62, .15); to({ truck: 1 }, 10.7, .5); to({ follow: 0 }, 11.15, .15); cam(C.c6b, 11.1, .35); to({ restock: 1 }, 11.2, .2); show('labIn', 11.25, 12.1);
/* 07 growth */
cam(C.c7, 11.5, .7); to({ lots: 1 }, 12.05, .2); to({ drop1: 1 }, 12.25, .25, 'power3.in'); to({ drop2: 1 }, 12.45, .25, 'power3.in'); to({ drop3: 1 }, 12.65, .25, 'power3.in');
show('labGrow', 12.3, 13.1);
/* 08 owner */
cam(C.c8, 13.0, .85); to({ devices: 1 }, 13.35, .65, 'power3.out'); to({ stream: 1 }, 13.9, .45); to({ dash: 1 }, 14.0, .8); show('labOwner', 14.0, 15.15);
/* 09 books */
cam(C.c9, 15.1, .7); to({ stream: .25 }, 15.6, .4); to({ sheets: 1 }, 15.6, .5, 'power2.out'); to({ stack: 1 }, 16.15, .3, 'power2.inOut');
/* 10 security */
cam(C.c10, 16.6, .75); to({ sheetsOut: 1 }, 16.62, .3); to({ shield: 1 }, 17.05, .45, 'power3.out'); to({ keys: 1 }, 17.25, .35); show('labSafe', 17.2, 17.9);
/* 11 voice */
cam(C.c11, 17.8, .75); to({ shield: .12 }, 17.85, .35); to({ voice: 1 }, 18.4, .8); show('labVoice', 18.4, 19.35);
/* 12 CTA */
cam(C.c12, 19.3, .65); to({ dusk: 1 }, 19.3, .65); to({ voice: 0 }, 19.35, .2);
tl.set({}, {}, Math.max(total, 19.95));

if (!reduce) ScrollTrigger.create({ trigger: storyEl, start: 'top top', end: 'bottom bottom', scrub: true, animation: tl });
else chs.forEach((c, i) => ScrollTrigger.create({ trigger: c, start: 'top 60%', end: 'bottom 60%', onToggle: st => { if (st.isActive) tl.time(REST[i]); } }));

/* chapter copy: kicker, words rise, body lifts 20px */
function splitWords(el) {
  const out = []; if (!el) return out;
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(pt => {
        if (!pt) return; if (/^\s+$/.test(pt)) { frag.append(' '); return; }
        const m = document.createElement('span'); m.className = 'wm';
        const w = document.createElement('span'); w.className = 'wi'; w.textContent = pt; m.append(w); frag.append(m); out.push(w);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1) walk(n);
  });
  walk(el); return out;
}
/* each chapter's copy owns the timeline range [s[i]-.25, s[i+1]-.25]: in over .35u, out over the last .15u, never overlapping */
chs.slice(1).forEach((sec, k) => {
  const i = k + 1, p = sec.querySelector('.pc'), lastCh = i === chs.length - 1;
  const a = s[i] - .25, b = lastCh ? s[i] + .35 : s[i + 1] - .25, L = b - a;
  const words = splitWords(p.querySelector('h2'));
  const t = gsap.timeline({ scrollTrigger: { start: () => a * uPx(), end: () => b * uPx(), scrub: true, invalidateOnRefresh: true } })
    .fromTo(p, { autoAlpha: 0 }, { autoAlpha: 1, duration: .02 })
    .from(p.querySelector('.kicker'), { y: 20, opacity: 0, duration: .14, ease: 'power2.out' }, 0)
    .from(words, { yPercent: 110, stagger: .016, duration: .2, ease: 'power3.out' }, .03)
    .from(p.querySelectorAll(':scope > p:not(.kicker), :scope > .track, :scope > .bcount, :scope > .chips, :scope > .btns'), { y: 20, opacity: 0, stagger: .04, duration: .16, ease: 'power2.out' }, .14);
  if (!lastCh) t.to(p, { autoAlpha: 1, duration: L - .15 - t.duration() }).to(p, { autoAlpha: 0, y: -24, duration: .15, ease: 'power2.in' });
  else t.to(p, { autoAlpha: 1, duration: Math.max(.01, L - t.duration()) });
});
gsap.to(['.hero .pc', '.skip-story'], { opacity: 0, y: -30, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 30%', scrub: true } });

/* chapter rail */
const rail = document.querySelector('.rail');
const sound = createSound({ button: document.querySelector('.snd') });
// 87,000+ clients: the lights section after the demo (scenes/lights.js), loaded as it comes near
{
  const lt = document.querySelector('.lt');
  if (lt) {
    const near = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      near.disconnect();
      import('./lights.js').then(m => m.mountLights({ root: lt, sound })).catch(() => { lt.classList.add('no3d'); lt.querySelectorAll('.cl-ch').forEach(c => c.classList.add('on')); });
    }, { rootMargin: '200% 0px' });
    near.observe(lt);
  }
}
chs.forEach((c, ci) => {
  const a = document.createElement('a'); a.href = '#' + c.id; a.innerHTML = `<span>${c.dataset.title}</span><i></i>`; rail.appendChild(a);
  ScrollTrigger.create({ trigger: c, start: 'top 50%', end: 'bottom 50%', toggleClass: { targets: a, className: 'on' }, onToggle: st => { if (st.isActive) sound.setChapter(ci); } });
});

/* auto-scroll: plays the story chapter by chapter (waiting for each narrator line), then the 87,000 lights */
createTour({
  button: document.querySelector('.tour'), lenis, sound,
  stops: () => [
    ...chs.map((c, i) => ({ y: () => chapterY(i), text: c.querySelector('.pc'), vo: i })),
    ...(document.querySelector('.lt') ? lightsStops(document.querySelector('.lt')) : []),
  ],
});

/* 11 voice: the visitor asks their own question, by voice or by typing.
   Voice uses the browser's own speech recognition where it has one (Chrome, Edge, Safari). */
const LANG_NAME = { 'en-IN': 'English', 'ml-IN': 'മലയാളം', 'hi-IN': 'हिन्दी', 'ta-IN': 'தமிழ்', 'te-IN': 'తెలుగు' };
const scriptOf = s => /[ഀ-ൿ]/.test(s) ? 'ml-IN' : /[ऀ-ॿ]/.test(s) ? 'hi-IN' : /[஀-௿]/.test(s) ? 'ta-IN' : /[ఀ-౿]/.test(s) ? 'te-IN' : 'en-IN';
function sayAloud(text) {
  if (!sound.on || !text || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel(); sound.hush();
    const u = new SpeechSynthesisUtterance(text), vv = speechSynthesis.getVoices();
    u.lang = 'en-IN'; u.voice = vv.find(v => /^en[-_]IN$/i.test(v.lang)) || vv.find(v => /^en[-_]GB$/i.test(v.lang)) || vv.find(v => /^en/i.test(v.lang)) || null;
    speechSynthesis.speak(u);
  } catch {}
}
/* a question box: typing, example chips and the browser's own speech recognition. The voice chapter
   (the owner's phone answers) and the growth chapter (the city answers) each have one. */
function voiceBox(askEl, { chips, settle, onAsk, onListen = () => {}, onPartial = () => {}, onCancel = () => {} }) {
  askEl.hidden = false;
  const form = askEl.querySelector('.ask-row'), input = askEl.querySelector('.ask-in'), mic = askEl.querySelector('.ask-mic'), sel = askEl.querySelector('select'), note = askEl.querySelector('.ask-note'), sug = askEl.querySelector('.ask-sug');
  const NOTE = note.textContent, setNote = s => { note.textContent = s || NOTE; };
  const nl = { ml: 'ml-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN' }[(navigator.language || '').slice(0, 2)]; if (nl) sel.value = nl;
  askEl.addEventListener('pointerdown', settle); askEl.addEventListener('focusin', settle);
  const ask = (text, code, en = '') => {
    text = text.trim().slice(0, 90); if (!text) return;
    settle();
    setNote(onAsk(text, code, en) || '');
  };
  chips.forEach(v => {
    const b = document.createElement('button'), code = scriptOf(v.q);
    b.type = 'button'; b.className = 'ask-chip'; b.lang = code.slice(0, 2); b.textContent = v.q; b.title = v.en; b.setAttribute('aria-label', `${v.q} (${v.en})`);
    b.addEventListener('click', () => ask(v.q, code, v.en)); sug.appendChild(b);
  });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; ask(v, scriptOf(v)); });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  if (!SR) { mic.hidden = true; askEl.querySelector('.ask-lang').hidden = true; }
  /* before the browser's own permission prompt, say why the mic is needed */
  const micAsk = askEl.querySelector('.mic-ask'), micYes = micAsk.querySelector('.mic-yes'), micNo = micAsk.querySelector('.mic-no');
  const MIC_KEY = 'rt-mic', MIC_TXT = {
    ask: ['Allow the microphone?', 'To ask out loud, your browser needs your permission to use the microphone. Your browser turns your speech into text. This site doesn’t record or keep it.', 'Allow microphone'],
    blocked: ['The microphone is blocked', 'Use the icon next to the web address to allow the microphone for this site, then try again.', 'Try again'],
  };
  let micPerm = 'prompt', micMode = 'ask';
  try { navigator.permissions?.query({ name: 'microphone' }).then(p => { micPerm = p.state; p.onchange = () => { micPerm = p.state; if (p.state === 'granted') hideMicAsk(); }; }, () => {}); } catch {}
  function showMicAsk(mode) {
    micMode = mode; const [t, d, y] = MIC_TXT[mode];
    micAsk.querySelector('.mic-ask-t').textContent = t; micAsk.querySelector('.mic-ask-d').textContent = d; micYes.textContent = y;
    micAsk.classList.toggle('blocked', mode === 'blocked');
    micAsk.hidden = false; requestAnimationFrame(() => micAsk.classList.add('show'));
    micYes.focus({ preventScroll: true });
  }
  function hideMicAsk(back) {
    if (micAsk.hidden) return;
    micAsk.classList.remove('show'); setTimeout(() => { if (!micAsk.classList.contains('show')) micAsk.hidden = true; }, 300);
    if (back) back.focus({ preventScroll: true });
  }
  micYes.addEventListener('click', () => { hideMicAsk(); try { sessionStorage.setItem(MIC_KEY, '1'); } catch {} listen(); });
  micNo.addEventListener('click', () => { hideMicAsk(input); });
  micAsk.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); hideMicAsk(mic); } });
  if (SR) mic.addEventListener('click', () => {
    if (rec) { finish(); return; }
    if (!micAsk.hidden) { hideMicAsk(mic); return; }
    let agreed = false; try { agreed = sessionStorage.getItem(MIC_KEY) === '1'; } catch {}
    if (micPerm === 'granted') listen();
    else if (micPerm === 'denied') showMicAsk('blocked');
    else if (agreed) listen();
    else showMicAsk('ask');
  });
  /* listening: the words appear in the text box as they are heard. The browser stops by itself after a
     short pause; the stop button (the mic while listening), the send arrow or Enter finish it straight away. */
  const PH = input.placeholder, MIC_LABEL = mic.getAttribute('aria-label');
  let heard = '', failed = false, done = null, quietT = 0, maxT = 0, meter = null;
  /* a live level ring on the stop button, so the visitor can see the mic is picking them up;
     it also tells a silent microphone apart from speech that wasn't understood */
  async function startMeter(r) {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (rec !== r) { st.getTracks().forEach(t => t.stop()); return; }
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser();
      an.fftSize = 512; ac.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.fftSize); let raf = 0, peak = 0;
      const m = { loud: false, stop() { cancelAnimationFrame(raf); st.getTracks().forEach(t => t.stop()); ac.close().catch(() => {}); mic.style.removeProperty('--lvl'); mic.classList.remove('metered'); } };
      const tick = () => {
        an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const d = (buf[i] - 128) / 128; s += d * d; }
        const lv = Math.min(1, Math.sqrt(s / buf.length) * 7); peak = Math.max(lv, peak * .88);
        if (lv > .12) m.loud = true;
        mic.style.setProperty('--lvl', peak.toFixed(3)); raf = requestAnimationFrame(tick);
      };
      meter = m; mic.classList.add('metered'); tick();
    } catch { meter = null; }
  }
  function finish() {
    if (!rec) return;
    const r = rec; try { r.stop(); } catch {}
    // some setups never end on stop(): give up waiting after a moment and use what was heard
    setTimeout(() => { if (rec === r) { try { r.abort(); } catch {} done && done(); } }, 1200);
  }
  form.addEventListener('submit', e => { if (rec) { e.preventDefault(); e.stopImmediatePropagation(); if (input.value.trim()) heard = input.value; finish(); } }, true);
  function listen() {
    if (rec) return;
    heard = ''; failed = false;
    try { rec = new SR(); } catch { return; }
    const r = rec;
    r.lang = sel.value; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    onListen(sel.value);
    mic.classList.add('is-rec'); mic.setAttribute('aria-pressed', 'true'); mic.setAttribute('aria-label', 'Stop and send'); mic.title = 'Stop and send';
    askEl.classList.add('listening'); input.value = ''; input.placeholder = 'Listening… speak now';
    setNote('Speak now. Tap ■ or → when you’re done.');
    try { speechSynthesis.cancel(); } catch {}
    sound.hush();
    clearTimeout(quietT); clearTimeout(maxT);
    quietT = setTimeout(() => {
      if (rec !== r || heard) return;
      setNote(meter && !meter.loud ? 'Your microphone isn’t picking up any sound. Check it isn’t muted and the right one is selected in the browser.'
        : meter ? 'I can hear sound but no words yet. Check the language under “Speak in”.'
        : 'Can’t hear you yet. Check your microphone is on and selected in the browser.');
    }, 4500);
    maxT = setTimeout(() => { if (rec === r) finish(); }, 15000);
    r.onaudiostart = () => { if (rec === r && !heard) setNote('Listening… speak now.'); };
    r.onspeechstart = () => { if (rec === r && !heard) setNote('Hearing you…'); };
    r.onnomatch = () => { failed = true; setNote('I heard you but couldn’t make out the words. Try again.'); };
    r.onresult = e => {
      let t = ''; for (const x of e.results) t += x[0].transcript;
      heard = t; input.value = t; onPartial(t);
      if (t) setNote('Got it. Tap ■ or → to send, or keep talking.');
    };
    r.onerror = e => {
      if (e.error === 'aborted') return;
      console.info('[voice] speech recognition error:', e.error, e.message || '');
      failed = true;
      const blocked = e.error === 'not-allowed' || e.error === 'service-not-allowed';
      setNote(blocked ? 'The microphone is blocked. You can type instead.'
        : e.error === 'no-speech' ? 'I didn’t hear anything. Check your microphone, then tap the mic and try again.'
        : e.error === 'audio-capture' ? 'No microphone was found. You can type instead.'
        : e.error === 'network' ? 'Voice needs an internet connection here. You can type instead.'
        : 'Voice isn’t working in this browser. You can type instead.');
      if (blocked) { try { sessionStorage.removeItem(MIC_KEY); } catch {} showMicAsk('blocked'); }
    };
    let ended = false;
    done = r.onend = () => {
      if (ended) return; ended = true;
      if (rec === r) rec = null;
      clearTimeout(quietT); clearTimeout(maxT);
      const wasLoud = meter ? meter.loud : null; if (meter) { meter.stop(); meter = null; }
      mic.classList.remove('is-rec'); mic.setAttribute('aria-pressed', 'false'); mic.setAttribute('aria-label', MIC_LABEL); mic.title = MIC_LABEL;
      askEl.classList.remove('listening'); input.value = ''; input.placeholder = PH;
      if (heard.trim()) ask(heard, sel.value);
      else {
        onCancel();
        if (!failed) setNote(wasLoud === false ? 'Your microphone didn’t pick up any sound. Check it isn’t muted and the right one is selected, then try again.'
          : wasLoud ? 'I heard sound but no words. Check the language under “Speak in”, then try again.'
          : 'I didn’t catch that. Tap the mic and try again, or type.');
      }
    };
    try { r.start(); startMeter(r); } catch { r.onend(); }
  }
  return { setNote };
}
const askEl = document.querySelector('#c11 .ask');
if (askEl && has3D) {
  /* keep the phone in view: glide back to this chapter's resting point if the visitor has drifted off it */
  /* 18.95 on the story timeline: the phone is fully framed (the chapter's own resting point sits right
     before the camera leaves for the last chapter, so a small scroll there loses the phone) */
  const settle = () => { const y = 18.95 * uPx(); if (Math.abs(scrollY - y) > innerHeight * .04) scrollToY(y, .9); };
  voiceBox(askEl, {
    chips: VQ, settle,
    onAsk: (text, code, en) => {
      const kind = matchKind(text);
      live.q = { lang: LANG_NAME[code], q: text, en, a: V_ANS[kind], kind }; live.t0 = time - V_LISTEN; live.listening = false; live.spoken = false;
      return kind === 'help' ? 'Try asking about sales, stock, branches or UPI.' : '';
    },
    onListen: code => { live.q = { lang: LANG_NAME[code], q: '…', en: '', a: '', kind: 'help' }; live.listening = true; live.spoken = false; },
    onPartial: t => { if (live.listening && live.q) live.q.q = t || '…'; },
    onCancel: () => { live.listening = false; live.q = null; vT0 = time; },
  });
}

/* 07 ask the city: a question about the branches flies the camera to the one that answers and lights it up.
   Sample stock and sales; the sales match the voice chapter's answers. */
const CITY = { k: 0, on: 0, c: V() };
const CITY_ITEMS = [
  { name: 'rice', unit: 'bags of Rice 5 kg', n: [42, 6, 31, 18], w: ['rice', 'ari', 'അരി', 'चावल', 'chawal', 'அரிசி', 'బియ్యం'] },
  { name: 'milk', unit: 'packets of milk', n: [24, 30, 5, 16], w: ['milk', 'paal', 'പാൽ', 'പാല', 'दूध', 'பால்', 'పాలు'] },
  { name: 'sugar', unit: 'packs of sugar', n: [35, 22, 27, 7], w: ['sugar', 'പഞ്ചസാര', 'चीनी', 'शक्कर', 'சர்க்கரை', 'చక్కెర'] },
  { name: 'coconut oil', unit: 'bottles of coconut oil', n: [9, 25, 19, 28], w: ['oil', 'എണ്ണ', 'तेल', 'எண்ணெய்', 'నూనె'] },
  { name: 'atta', unit: 'packs of atta', n: [26, 18, 12, 22], w: ['atta', 'flour', 'ആട്ട', 'आटा', 'மாவு', 'పిండి'] },
  { name: 'tea', unit: 'packs of tea', n: [30, 14, 25, 4], w: ['tea', 'chai', 'ചായ', 'चाय', 'தேநீர்', 'టీ'] },
];
const CITY_LOW = 10;
const CITY_NAMES = {
  Kochi: ['kochi', 'cochin', 'കൊച്ചി', 'कोच्चि', 'கொச்சி', 'కొచ్చి'],
  Thrissur: ['thrissur', 'trichur', 'തൃശ്ശൂ', 'തൃശൂ', 'त्रिशूर', 'திருச்சூர்', 'త్రిస్సూర్'],
  Kozhikode: ['kozhikode', 'calicut', 'കോഴിക്കോ', 'कोझिकोड', 'கோழிக்கோடு', 'కోజికోడ్'],
  Kannur: ['kannur', 'cannanore', 'കണ്ണൂ', 'कन्नूर', 'கண்ணூர்', 'కన్నూర్'],
};
const CW = {
  sales: ['sale', 'sell', 'sold', 'revenue', 'business', 'busy', 'बिक्री', 'सेल', 'വിൽപ്പന', 'വില്പന', 'விற்பனை', 'అమ్మకాలు'],
  most: ['most', 'top', 'best', 'highest', 'ahead', 'busiest', 'ज़्यादा', 'ज्यादा', 'सबसे', 'കൂടുതൽ', 'அதிக', 'ఎక్కువ'],
  least: ['least', 'slow', 'worst', 'lowest sales', 'less', 'behind'],
  low: ['low', 'running out', 'run out', 'out of', 'restock', 'stock', 'short', 'finish', 'ख़त्म', 'खत्म', 'स्टॉक', 'कम', 'സ്റ്റോക്ക', 'കുറവ', 'തീർ', 'ஸ்டாக்', 'குறைவ', 'స్టాక్', 'తక్కువ'],
};
const CITY_Q = [
  { q: 'Which branch is low on rice?', en: 'Which branch is low on rice?' },
  { q: 'Which branch sold the most today?', en: 'Which branch sold the most today?' },
  { q: 'കണ്ണൂരിൽ എന്താണ് കുറവ്?', en: 'What is running low in Kannur?' },
];
function cityBranches() {
  return [{ i: 0, name: 'Kochi', c: V(0, 0, 0), here: true }, ...BRANCHES.map((b, bi) => ({ i: bi + 1, name: b.name, c: b.c, here: b.keep }))]
    .filter(b => b.here)
    .map(b => ({ ...b, words: [b.name.toLowerCase(), ...(CITY_NAMES[b.name] || [])] }));
}
function cityAnswer(text) {
  const t = text.toLowerCase(), has = ws => ws.some(w => t.includes(w));
  const brs = cityBranches();
  const br = brs.find(b => has(b.words)), item = CITY_ITEMS.find(it => has(it.w));
  const lows = b => CITY_ITEMS.filter(it => it.n[b.i] < CITY_LOW);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const left = (it, b) => `${it.name} (${it.n[b.i]} left)`;
  if (br && item) {
    const n = item.n[br.i], low = n < CITY_LOW;
    return { b: br, warn: low, tag: `${item.name} · ${n} left`, a: `${br.name} has ${n} ${item.unit} left.${low ? ' That’s low. Send stock from the warehouse.' : ' That’s fine for today.'}` };
  }
  if (br) {
    const lo = lows(br);
    return { b: br, warn: lo.length > 0, tag: lo.length ? `${lo.length} running low` : 'stock is fine',
      a: `${br.name} sold ${inr(BR_SALES[br.i])} today. ${lo.length ? 'Running low: ' + list(lo.map(it => left(it, br))) + '.' : 'Nothing is running low.'}` };
  }
  if (item) {
    const hi = has(CW.most) && !has(CW.low);
    const b = brs.reduce((m, x) => (hi ? item.n[x.i] > item.n[m.i] : item.n[x.i] < item.n[m.i]) ? x : m, brs[0]), n = item.n[b.i];
    if (hi) return { b, warn: false, tag: `${item.name} · ${n} left`, a: `${b.name} has the most ${item.name}: ${n} ${item.unit}.` };
    return { b, warn: n < CITY_LOW, tag: `${item.name} · ${n} left`, a: `${b.name} is lowest on ${item.name}: only ${n} ${item.unit} left.${n < CITY_LOW ? ' Send stock from the warehouse.' : ''}` };
  }
  if (has(CW.sales) || has(CW.most) || has(CW.least)) {
    const slow = has(CW.least) && !has(CW.most);
    const b = brs.reduce((m, x) => (slow ? BR_SALES[x.i] < BR_SALES[m.i] : BR_SALES[x.i] > BR_SALES[m.i]) ? x : m, brs[0]);
    return { b, warn: false, tag: inr(BR_SALES[b.i]) + ' today', a: slow ? `${b.name} is the slowest today, with ${inr(BR_SALES[b.i])} in sales.` : `${b.name} is ahead today, with ${inr(BR_SALES[b.i])} in sales.` };
  }
  if (has(CW.low)) {
    const b = brs.reduce((m, x) => lows(x).length > lows(m).length ? x : m, brs[0]), lo = lows(b);
    return { b, warn: true, tag: `${lo.length} running low`, a: `${b.name} needs stock most: ${list(lo.map(it => left(it, b)))}.` };
  }
  return null;
}
const cityMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
const cityRing = ribbon(roundRectPts(-13.6, -7.4, 13.6, 7.4, 2.4), .42, .1, cityMat); cityRing.visible = false; scene.add(cityRing);
const cityBeam = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 34, 48, 1, true), new THREE.ShaderMaterial({
  uniforms: { uCol: { value: new THREE.Color() }, uOp: { value: 0 } },
  // a hollow column of light: bright at its edges, clear in the middle so the shop stays visible
  vertexShader: 'varying float vY; varying vec3 vN, vV; void main() { vY = position.y / 34. + .5; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 uCol; uniform float uOp; varying float vY; varying vec3 vN, vV; void main() { float e = pow(1. - abs(dot(vN, vV)), 2.5); gl_FragColor = vec4(uCol * 1.5, pow(1. - vY, 1.6) * uOp * (.04 + .5 * e)); }',
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
}));
cityBeam.visible = false; scene.add(cityBeam);
const CITY_LP = V();
const cityLab = label('', 'warn', () => CITY_LP.set(CITY.c.x, 7.6, CITY.c.z + 2), () => CITY.on);
const cityEl = document.querySelector('#c7 .city');
if (cityEl && has3D) {
  const sec = cityEl.closest('.ch'), ans = cityEl.querySelector('.city-a'), ansP = ans.querySelector('p'), back = cityEl.querySelector('.city-back');
  const REST7 = REST[7], T = d => reduce ? 0 : d;
  let t0 = 0;
  const settle = () => { const y = REST7 * uPx(); if (Math.abs(scrollY - y) > innerHeight * .04) scrollToY(y, .9); };
  const reset = keepText => {
    CITY.leaving = true;
    gsap.to(CITY, { k: 0, on: 0, duration: T(.8), ease: 'power2.inOut', overwrite: true });
    back.hidden = true; if (!keepText) { ans.hidden = true; sec.classList.remove('city-on'); }
  };
  back.addEventListener('click', () => reset(true));
  CITY.away = () => { if (!CITY.leaving && CITY.k > .01 && performance.now() - t0 > 1500 && Math.abs(scrollY - REST7 * uPx()) > innerHeight * .6) reset(false); };
  voiceBox(cityEl, {
    chips: CITY_Q, settle,
    onAsk: text => {
      const r = cityAnswer(text);
      if (!r) { reset(false); return 'Ask which branch is low on rice, milk or sugar, which sold the most, or about one branch by name.'; }
      t0 = performance.now(); CITY.leaving = false;
      CITY.c.copy(r.b.c);
      const col = r.warn ? 0xf4da07 : 0x1ed62b;
      cityMat.color.setHex(col).multiplyScalar(2.2); cityBeam.material.uniforms.uCol.value.setHex(col);
      cityLab.el.className = 'tg ' + (r.warn ? 'warn' : 'ok');
      cityLab.el.innerHTML = `<div class="tg-in">${r.warn ? IC.bell : IC.check}${r.b.name} <small>${r.tag}</small></div>`;
      cityLab.shown = false;
      ansP.textContent = r.a; ans.classList.toggle('ok', !r.warn); ans.hidden = false; back.hidden = false; sec.classList.add('city-on');
      gsap.killTweensOf(CITY);
      gsap.fromTo(CITY, { on: 0 }, { on: 1, duration: T(.6), delay: T(.6) });
      gsap.to(CITY, { k: 1, duration: T(1.3), ease: 'power2.inOut' });
      sound.cue('ping'); sayAloud(r.a);
      return '';
    },
  });
}

/* 12 build your own setup: the visitor's branches, counters and shop types rebuild the city live and
   travel with their demo request. Scrolling back up the story brings the story's own city back. */
const setupEl = document.querySelector('#demo .setup');
if (setupEl) {
  const demoSec = setupEl.closest('.ch');
  setupEl.hidden = false; demoSec.querySelector('.su-plain')?.remove(); demoSec.classList.add('has-setup');
  if (!has3D) setupEl.querySelector('.su-hint').hidden = true;
  const SU = { branches: 4, counters: 3, types: ['grocery', 'pharmacy', 'cafe'] };
  const LIM = { branches: [1, 50], counters: [1, 20] };
  const TYPE_NAME = { grocery: 'Supermarket', pharmacy: 'Pharmacy', cafe: 'Cafe', bakery: 'Bakery', fashion: 'Fashion', electronics: 'Electronics' };
  const ALL_NAMES = ['Kochi', ...BRANCHES.map(b => b.name)];
  let touched = false, inDemo = false, suVis = 0, step = 'build';
  const pl = (n, one, many) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
  const summary = () => `${pl(SU.branches, 'branch', 'branches')} · ${pl(SU.counters, 'billing counter', 'billing counters')} each (${(SU.branches * SU.counters).toLocaleString('en-IN')} in all) · ${SU.types.map(t => TYPE_NAME[t]).join(', ')}`;

  /* ---- the city ---- */
  const SLOT_ORDER = [1, 0, 2];   // fill the middle plot first, then left, then right
  const wanted = bi => { const T = SU.types, out = [null, null, null]; for (let m = 0; m < Math.min(3, T.length); m++) out[SLOT_ORDER[m]] = T[(m + bi) % T.length]; return out; };
  const dropIn = sh => { if (!reduce) gsap.fromTo(sh.position, { y: 7 }, { y: 0, duration: .7, ease: 'bounce.out' }); };
  const b1Cache = {};
  function setFirst(types) {   // the first branch keeps its outlet in the middle; the side plots change
    const pick = (slot, t, orig) => {
      if (!t) return null; if (t === orig.userData.type) return orig;
      return b1Cache[slot + ':' + t] ||= (() => { const sh = makeShop(t); sh.position.copy(orig.position); scene.add(sh); B1_ALT.push(sh); return sh; })();
    };
    const L = pick(0, types[0], pharmacy), R = pick(2, types[2], cafe);
    for (const sh of [pharmacy, cafe, ...B1_ALT]) { const on = sh === L || sh === R; if (on && !sh.visible) dropIn(sh); sh.visible = on; }
    b1Mats.length = 0; for (const sh of [L, R]) if (sh) b1Mats.push(...sh.userData.mats);
    b1Icons[1] = (L || pharmacy).userData.icon; b1Icons[2] = (R || cafe).userData.icon;
    for (const sh of [pharmacy, cafe, ...B1_ALT]) sh.userData.icon.scale.setScalar(sh.visible ? 1.5 : .001);
  }
  function setBranch(b, types) {
    const next = types.map((t, j) => {
      if (!t) return null; if (b.orig[j].userData.type === t) return b.orig[j];
      return b.cache[j + ':' + t] ||= (() => { const sh = makeShop(t); sh.position.set((j - 1) * 8.6, 0, 0); b.grp.add(sh); return sh; })();
    });
    for (const sh of [...b.orig, ...Object.values(b.cache)]) { const on = next.includes(sh); if (on && !sh.visible && b.grp.visible) dropIn(sh); sh.visible = on; }
    b.shops = next.filter(Boolean); b.mats = b.shops.flatMap(sh => sh.userData.mats);
  }
  function apply() {
    const on = inDemo && touched;
    setFirst(on ? wanted(0) : ['pharmacy', 'grocery', 'cafe']);
    BRANCHES.forEach((b, bi) => { setBranch(b, on ? wanted(bi + 1) : b.types); b.keep = !on || bi + 2 <= SU.branches; });
    setupEl.querySelectorAll('.su-sum').forEach(el => { el.textContent = summary(); });
    brLabs.forEach(L => { L.sv.textContent = pl(SU.counters, 'counter', 'counters'); });
    const more = SU.branches - 4; moreLab.sv.textContent = more > 0 ? `+${pl(more, 'more branch', 'more branches')}` : '';
  }
  /* labels over each branch while the builder is on screen */
  const BR_POS = [V(0, 6.2, 1.5), ...BRANCHES.map(b => V(b.c.x, 6.2, b.c.z + 1.5))];
  const brLabs = BR_POS.map((p, i) => {
    const L = label(`<span class="dot"></span><span class="nm">${ALL_NAMES[i]}</span> <small class="sv"></small>`, 'cyan', p, () => (1 - SIGN.k) * suVis * (i === 0 ? 1 : BRANCHES[i - 1].keepK > .9 ? BRANCHES[i - 1].lit : 0));
    L.sv = L.el.querySelector('.sv'); L.nm = L.el.querySelector('.nm'); return L;
  });
  const moreLab = label(`${IC.key}<span class="sv"></span>`, 'ok', V(-15, 5, -38), () => (1 - SIGN.k) * suVis * (SU.branches > 4 ? 1 : 0));
  moreLab.sv = moreLab.el.querySelector('.sv');
  gsap.ticker.add((t, dms) => { suVis += ((inDemo ? 1 : 0) - suVis) * Math.min(1, (dms / 1000) * 4); });
  ScrollTrigger.create({ trigger: demoSec, start: 'top 45%', end: 'bottom top', onToggle: st => { inDemo = st.isActive; apply(); camTo(); } });

  /* ---- the controls ---- */
  const outs = { branches: setupEl.querySelector('[data-v=branches]'), counters: setupEl.querySelector('[data-v=counters]') };
  const steppers = [...setupEl.querySelectorAll('.stepper button')];
  const syncSteppers = () => {
    for (const k in outs) outs[k].textContent = SU[k];
    steppers.forEach(btn => { const k = btn.dataset.k, d = +btn.dataset.d; btn.disabled = d < 0 ? SU[k] <= LIM[k][0] : SU[k] >= LIM[k][1]; });
  };
  steppers.forEach(btn => btn.addEventListener('click', () => {
    const k = btn.dataset.k; SU[k] = Math.min(LIM[k][1], Math.max(LIM[k][0], SU[k] + +btn.dataset.d));
    touched = true; syncSteppers(); apply();
  }));
  const chips = [...setupEl.querySelectorAll('.su-chip')];
  chips.forEach(ch => ch.addEventListener('click', () => {
    const on = ch.getAttribute('aria-pressed') === 'true';
    if (on && chips.filter(c => c.getAttribute('aria-pressed') === 'true').length === 1) { if (!reduce) gsap.fromTo(ch, { x: -4 }, { x: 0, duration: .4, ease: 'elastic.out(1, .3)' }); return; }   // keep at least one
    ch.setAttribute('aria-pressed', String(!on));
    SU.types = chips.filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.dataset.t);
    touched = true; apply();
  }));
  syncSteppers(); apply();

  /* ---- the demo request ---- */
  const steps = [...setupEl.querySelectorAll('.su-step')], form = setupEl.querySelector('.su-form'), err = form.querySelector('.su-err');

  const show = name => { step = name; demoSec.classList.toggle('su-form-open', name === 'form'); steps.forEach(st => { st.hidden = st.dataset.step !== name; }); setName(); camTo(name === 'done' ? 1.8 : 0); };

  /* their name on the shop sign: typed into "Business name", the first outlet's roof sign lights up with it,
     the camera glides in while the form is open, then pulls back to show the chain with their name on every branch */
  const bizIn = form.querySelector('[name=business]');
  function camTo(delay = 0) {
    const k = inDemo && step === 'form' ? 1 : 0;
    if (!inDemo) { gsap.killTweensOf(SIGN, 'k'); SIGN.k = 0; return; }
    gsap.to(SIGN, { k, duration: reduce ? 0 : 1.1, delay: reduce ? 0 : delay, ease: 'power2.inOut', overwrite: 'auto' });
  }
  function setName() {
    const biz = bizIn.value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const text = biz ? biz.toLocaleUpperCase('en-IN') : step === 'form' ? 'YOUR SHOP NAME' : 'SUPERMARKET';
    brLabs.forEach((L, i) => { L.nm.textContent = biz ? `${biz} · ${ALL_NAMES[i]}` : ALL_NAMES[i]; });
    if (text === SIGN.text) return;
    drawSign(text);
    if (reduce) return;
    gsap.fromTo(SIGN, { glow: 2.4 }, { glow: 1, duration: .9, ease: 'power2.out', overwrite: 'auto' });
    gsap.fromTo(signMesh.scale, { y: 1.22 }, { y: 1, duration: .5, ease: 'back.out(3)', overwrite: true });
  }
  bizIn.addEventListener('input', setName);
  setupEl.querySelector('.su-next').addEventListener('click', () => { touched = true; apply(); show('form'); form.querySelector('input').focus({ preventScroll: true }); });
  form.querySelector('.su-back').addEventListener('click', () => { show('build'); setupEl.querySelector('.su-next').focus({ preventScroll: true }); });
  setupEl.querySelector('.su-again').addEventListener('click', () => { show('build'); });
  form.addEventListener('submit', e => {
    e.preventDefault(); err.textContent = '';
    const f = Object.fromEntries(new FormData(form).entries());
    for (const k in f) f[k] = String(f[k]).trim();
    if (!f.name) { err.textContent = 'Please add your name.'; form.querySelector('[name=name]').focus(); return; }
    if (f.phone.replace(/\D/g, '').length < 8) { err.textContent = 'Please add a phone number we can call.'; form.querySelector('[name=phone]').focus(); return; }
    const text = ['Demo request', `Name: ${f.name}`, f.business && `Business: ${f.business}`, `Phone: ${f.phone}`, f.city && `City: ${f.city}`,
      `Setup: ${summary()}`].filter(Boolean).join('\n');
    const wa = (form.dataset.whatsapp || '').replace(/\D/g, ''), mail = (form.dataset.email || '').trim();
    let how = '';
    if (wa) { window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); how = 'WhatsApp'; }
    else if (mail) { location.href = `mailto:${mail}?subject=${encodeURIComponent('Demo request: ' + (f.business || f.name))}&body=${encodeURIComponent(text)}`; how = 'your email app'; }
    else { console.warn('[demo] no destination: set data-whatsapp or data-email on the demo form'); err.textContent = 'Sorry, demo requests can’t be sent from this page yet.'; return; }
    setupEl.querySelector('.su-done-t').textContent = `Your request is ready in ${how}, with your setup (${summary()}). Press send there to finish.`;
    show('done'); setupEl.querySelector('.su-done').focus({ preventScroll: true });
  });
}

/* 03 try it: the visitor cuts the internet, bills a few sales offline, then reconnects and watches them upload in order */
const NET_KEYS = ['offline', 'queue', 'upload', 'synced', 'rain', 'labOff', 'labServer'];
const NET = { active: false, k: 0, strike: false, upX: 1.5, vals: {}, snap: {}, wrote: {} };
const NET_L = V();
const netEl = document.querySelector('#c3 .netcut');
if (netEl && has3D) {
  netEl.hidden = false; netEl.closest('.ch').classList.add('has-net');
  const cutBtn = netEl.querySelector('.netcut-cut'), billBtn = netEl.querySelector('.netcut-bill'), st = netEl.querySelector('.netcut-st'), cutTxt = cutBtn.querySelector('span');
  const REST3 = 5.95, ST0 = st.textContent, T = d => reduce ? 0 : d;
  let isOff = false, nq = 0, y0 = 0, t0 = 0, busy = false;
  const say = t => { if (st.textContent !== t) st.textContent = t; };
  const bills = n => `${n} bill${n === 1 ? '' : 's'}`;
  const ui = () => {
    cutTxt.textContent = isOff ? 'Reconnect' : 'Cut the internet';
    cutBtn.setAttribute('aria-pressed', String(isOff)); netEl.classList.toggle('is-off', isOff);
    billBtn.disabled = !isOff || nq >= CARD_MAX;
  };
  function activate() {
    t0 = performance.now();
    if (NET.active) return;
    const y = REST3 * uPx();
    if (Math.abs(scrollY - y) > innerHeight * .04) scrollToY(y, .8);
    y0 = y; NET.vals = Object.fromEntries(NET_KEYS.map(k => [k, S[k]])); NET.wrote = {}; NET.snap = {}; NET.active = true;
  }
  function deactivate() {
    if (!NET.active) return;
    gsap.killTweensOf(NET.vals); gsap.killTweensOf(NET);
    NET.active = false; Object.assign(S, NET.snap); NET.k = 0; NET.strike = false;
    isOff = false; nq = 0; busy = false; ui(); say(ST0);
  }
  addEventListener('scroll', () => { if (NET.active && performance.now() - t0 > 1200 && Math.abs(scrollY - y0) > innerHeight * .6) deactivate(); }, { passive: true });
  function cut() {
    activate(); isOff = true; nq = 0; busy = false;
    const v = NET.vals; gsap.killTweensOf(v);
    Object.assign(v, { upload: 0, synced: 0, queue: 0, labServer: 0 }); NET.upX = 1.5;
    gsap.to(v, { offline: 1, labOff: 1, duration: T(.25) });
    gsap.to(v, { rain: 1.5, duration: T(1.6), ease: 'power1.out' });
    gsap.to(NET, { k: 1, duration: T(1.1), ease: 'power2.inOut', overwrite: 'auto' });
    NET.strike = true;
    ui(); say('The line is down. The counter keeps billing. Tap "Bill a sale".');
    if (!reduce) gsap.fromTo(billBtn, { scale: 1 }, { scale: 1.07, duration: .3, yoyo: true, repeat: 3, ease: 'sine.inOut', delay: .6, clearProps: 'scale' });
  }
  function bill() {
    if (!isOff || nq >= CARD_MAX) return;
    t0 = performance.now(); nq++;
    gsap.to(NET.vals, { queue: nq, duration: T(.35), ease: 'back.out(2)', overwrite: 'auto' });
    sound.cue('beep');
    say(nq >= CARD_MAX ? `${bills(nq)} waiting to upload. That's plenty: reconnect to send them.` : `Billed offline. ${bills(nq)} waiting to upload.`);
    ui();
  }
  function reconnect() {
    t0 = performance.now(); isOff = false;
    const v = NET.vals, n = nq;
    gsap.to(v, { offline: 0, labOff: 0, duration: T(.2) });
    gsap.to(v, { rain: 0, duration: T(3.2), delay: T(.4), ease: 'power1.inOut' });
    gsap.to(NET, { k: 0, duration: T(1.3), ease: 'power2.inOut', overwrite: 'auto' });
    v.labServer = 1; ui();
    if (!n) { say('Back online. Nothing was waiting to upload.'); return; }
    NET.upX = .6 + (n - 1) * .1; busy = true;
    const done = () => { let d = 0; for (let i = 0; i < n; i++) if ((v.upload * NET.upX - i * .1) / .6 >= .995) d++; return d; };
    say(`Back online. Uploading ${bills(n)}, oldest first…`);
    gsap.fromTo(v, { upload: 0 }, {
      upload: 1, duration: T(1 + n * .32), delay: T(.5), ease: 'none',
      onUpdate: () => { const d = done(); if (d && d < n) say(`Uploaded ${d} of ${n}, in order…`); },
      onComplete: () => { v.synced = 1; busy = false; nq = 0; say(`All ${bills(n)} uploaded, in the order they were billed.`); ui(); },
    });
  }
  cutBtn.addEventListener('click', () => { if (isOff) reconnect(); else cut(); });
  billBtn.addEventListener('click', bill);
  ui();
}

/* 06 try it: the Kochi shelf runs low; the visitor drags crates onto the truck (or taps "Load a crate"),
   the truck drives to the outlet and the shelf refills */
const RS_KEYS = ['wh', 'door', 'ping', 'approve', 'load', 'truck', 'follow', 'restock', 'labWh', 'labIn'];
const RS = { active: false, playing: false, k: 0, hint: 0, view: { ...C.c6a }, vals: {}, snap: {}, wrote: {}, cr: null, drag: -1, loaded: 0 };
const RS_VIEW = { cx: 14.6, cy: 7.2, cz: 9.6, lx: 20.4, ly: 1, lz: -1.3 };
const RS_L = V(), RS_P = V(), RS_B = V();
const rsZone = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.35), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1ed62b).multiplyScalar(2), toneMapped: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
rsZone.rotation.x = -Math.PI / 2; rsZone.position.set(-.83, .74, 0); rsZone.visible = false; truck.add(rsZone);
const rsBed = () => truck.localToWorld(RS_B.set(-.83, 1, 0));
label(`${IC.box}Drop the crates here`, 'ok', () => truck.localToWorld(RS_P.set(-.83, 2.6, 0)), () => RS.hint);
const RS_Q = V();
label(`${IC.box}Drag a crate`, 'warn', () => RS_Q.copy(DOCK[2]).add(V(0, 2.1, .6)), () => RS.playing && RS.cr && RS.cr.some(r => r.st === 'dock') ? RS.hint : 0);
const rsEl = document.querySelector('#c6 .restock');
if (rsEl && has3D) {
  rsEl.hidden = false;
  const sec = rsEl.closest('.ch'), goBtn = rsEl.querySelector('.rs-go'), loadBtn = rsEl.querySelector('.rs-load'), st = rsEl.querySelector('.rs-st'),
    pctEl = rsEl.querySelector('.rs-pct'), bar = rsEl.querySelector('.rs-bar i'), timeEl = rsEl.querySelector('.rs-time');
  const REST6 = REST[6], ST0 = st.textContent, T = d => reduce ? 0 : d, START = 18, N = 3;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let y0 = 0, t0 = 0, tStart = 0, timing = false, outSaid = false, raf = 0;
  const say = t => { if (st.textContent !== t) st.textContent = t; };
  const setPct = p => { bar.style.setProperty('--p', p.toFixed(1) + '%'); pctEl.textContent = Math.round(p) + '%'; };
  function tick() {
    if (!timing) return;
    const el = (performance.now() - tStart) / 1000, p = Math.max(0, START - el * START / 10);
    timeEl.textContent = Math.max(0, 10 - el).toFixed(1) + ' s';
    setPct(p);
    if (p <= 0 && !outSaid) { outSaid = true; rsEl.classList.add('is-out'); say('Out of stock! Customers are waiting. Keep loading.'); }
    raf = requestAnimationFrame(tick);
  }
  const bedFree = () => RS.cr && RS.cr.filter(r => r.st === 'dock').length;
  const ui = () => { loadBtn.disabled = !RS.playing || !bedFree(); };
  function start() {
    t0 = performance.now();
    const y = REST6 * uPx();
    if (Math.abs(scrollY - y) > innerHeight * .04) scrollToY(y, .8);
    y0 = y;
    gsap.killTweensOf(RS.vals); gsap.killTweensOf(RS); RS.cr?.forEach(r => { gsap.killTweensOf(r); gsap.killTweensOf(r.p); });
    if (!RS.active) { RS.vals = {}; RS.wrote = {}; RS.snap = {}; for (const k of RS_KEYS) RS.vals[k] = S[k]; RS.active = true; }
    Object.assign(RS.vals, { wh: 1, door: 1, ping: 1, approve: 1, load: 0, truck: 0, follow: 0, restock: 0, labWh: 0, labIn: 0 });
    Object.assign(RS.view, RS_VIEW);
    gsap.to(RS, { k: 1, duration: T(.9), ease: 'power2.inOut' });
    gsap.to(RS, { hint: 1, duration: T(.4), delay: T(.8) });
    RS.cr = Array.from({ length: N }, (_, k) => ({ st: 'dock', home: DOCK[k].clone(), p: DOCK[k].clone(), from: V(), f: 0, slot: 0 }));
    RS.loaded = 0; RS.drag = -1; RS.playing = true;
    rsEl.classList.remove('is-out', 'is-full'); sec.classList.add('rs-on'); outSaid = false;
    setPct(START); tStart = performance.now(); timing = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    storyEl.style.touchAction = 'none';
    goBtn.textContent = 'Start again';
    say(coarse ? 'Drag the 3 crates onto the truck, or tap "Load a crate".' : 'Drag the 3 crates from the dock onto the truck, or press "Load a crate".');
    ui();
  }
  function stop() {
    if (!RS.active) return;
    gsap.killTweensOf(RS.vals); gsap.killTweensOf(RS); RS.cr?.forEach(r => { gsap.killTweensOf(r); gsap.killTweensOf(r.p); });
    RS.active = false; RS.stopReq = false; RS.playing = false; RS.k = 0; RS.hint = 0; RS.cr = null; RS.drag = -1;
    timing = false; cancelAnimationFrame(raf);
    storyEl.style.touchAction = ''; storyEl.style.cursor = ''; window.lenis?.start();
    rsEl.classList.remove('is-out', 'is-full'); sec.classList.remove('rs-on');
    setPct(START); timeEl.textContent = '10.0 s'; goBtn.textContent = 'Start the restock'; say(ST0); ui();
  }
  RS.stop = stop;
  // checked every frame: leaving the chapter ends the game and gives the story back
  RS.away = () => RS.drag < 0 && performance.now() - t0 > 1200 && Math.abs(scrollY - y0) > innerHeight * .6;
  function load(k) {
    const r = RS.cr[k]; if (!r || (r.st !== 'dock' && r.st !== 'drag')) return;
    t0 = performance.now();
    r.slot = RS.loaded++; r.st = 'fly'; r.from.copy(r.p); r.f = 0;
    gsap.to(r, { f: 1, duration: T(.45), ease: 'power2.out', onComplete: () => { r.st = 'bed'; sound.cue('thud'); } });
    if (RS.loaded < N) say(`${RS.loaded} of ${N} on the truck. Keep going.`);
    else depart();
    ui();
  }
  function depart() {
    RS.playing = false; storyEl.style.touchAction = ''; storyEl.style.cursor = ''; gsap.to(RS, { hint: 0, duration: T(.25) });
    say('Loaded. The truck is on its way to Kochi…');
    const v = RS.vals;
    gsap.delayedCall(T(.5), () => {
      sound.cue('horn');
      gsap.to(v, { door: 0, duration: T(.6) });
      gsap.to(v, { follow: 1, duration: T(.5) }); gsap.to(RS, { k: 0, duration: T(.5) });
      gsap.to(v, { truck: 1, duration: T(2.7), ease: 'power1.inOut', onComplete: arrive });
      gsap.delayedCall(T(2.2), () => { Object.assign(RS.view, C.c6b); gsap.to(v, { follow: 0, duration: T(.5) }); gsap.to(RS, { k: 1, duration: T(.6) }); });
    });
  }
  function arrive() {
    timing = false; cancelAnimationFrame(raf);
    const el = (performance.now() - tStart) / 1000;
    gsap.to(RS.vals, { restock: 1, labIn: 1, duration: T(.6) });
    sound.cue('delivery');
    rsEl.classList.remove('is-out'); rsEl.classList.add('is-full'); setPct(100); timeEl.textContent = el.toFixed(1) + ' s';
    say(el <= 10 ? `Restocked in ${el.toFixed(1)} s, before the shelf ran out. Counted in, stock updated everywhere.`
      : `Restocked in ${el.toFixed(1)} s. Counted in, stock updated everywhere.`);
    goBtn.textContent = 'Play again'; ui();
  }
  goBtn.addEventListener('click', start);
  loadBtn.addEventListener('click', () => { const k = RS.cr ? RS.cr.findIndex(r => r.st === 'dock') : -1; if (k >= 0) load(k); });
  /* dragging a crate: pick the nearest dock crate on screen, move it across a plane at dock height, drop it near the truck bed */
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.35), hit = V(), scr = V();
  const toScreen = (p, rect) => { scr.copy(p).project(camera); return [(scr.x * .5 + .5) * rect.width, (-scr.y * .5 + .5) * rect.height]; };
  function pick(e) {
    const rect = canvas.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top;
    let best = -1, bd = coarse ? 64 : 46;
    RS.cr.forEach((r, k) => { if (r.st !== 'dock') return; const [sx, sy] = toScreen(r.p, rect), d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = k; } });
    return best;
  }
  // the story layer sits over the canvas, so listen on the window and leave the panel and controls alone
  const onUI = e => e.target instanceof Element && e.target.closest('.pc, a, button, input, select, textarea, label, .nav, .rail, .fest-menu');
  addEventListener('pointerdown', e => {
    if (!RS.playing || RS.drag >= 0 || onUI(e)) return;
    const k = pick(e); if (k < 0) return;
    e.preventDefault(); t0 = performance.now();
    RS.drag = k; RS.cr[k].st = 'drag'; gsap.killTweensOf(RS.cr[k].p);
    window.lenis?.stop(); storyEl.style.cursor = 'grabbing';
  });
  addEventListener('pointermove', e => {
    if (!RS.playing) { if (storyEl.style.cursor) storyEl.style.cursor = ''; return; }
    if (RS.drag < 0) { storyEl.style.cursor = !onUI(e) && pick(e) >= 0 ? 'grab' : ''; return; }
    const rect = canvas.getBoundingClientRect();
    ndc.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) RS.cr[RS.drag].p.copy(hit);
  });
  const drop = e => {
    if (RS.drag < 0) return;
    const k = RS.drag, r = RS.cr[k]; RS.drag = -1;
    window.lenis?.start(); storyEl.style.cursor = '';
    const rect = canvas.getBoundingClientRect(), [bx, by] = toScreen(rsBed(), rect);
    const near = Math.hypot(e.clientX - rect.left - bx, e.clientY - rect.top - by) < Math.max(80, rect.width * .07) || Math.hypot(r.p.x - RS_B.x, r.p.z - RS_B.z) < 2.4;
    if (near) load(k);
    else { r.st = 'dock'; gsap.to(r.p, { x: r.home.x, y: r.home.y, z: r.home.z, duration: T(.35), ease: 'power2.out' }); say('Drop it on the green area of the truck.'); }
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  ui();
}

/* 01 "Try scanning": the visitor's own camera reads a real barcode and the item lands on the 3D bill.
   The camera picture never leaves the device. Only the number is sent to Open Food Facts for a product name;
   the price is a sample, worked out from the number. */
const SCAN = { flash: 0, lab: 0 };
const scanLab = label(`${IC.check}<span class="sv">Scanned</span>`, 'ok', V(-.12, 2.08, 1.04), () => SCAN.lab);
{
  const box = document.querySelector('.scan-try'), dlg = document.querySelector('dialog.scanner');
  if (box && dlg && has3D) {
    box.hidden = false;
    const go = box.querySelector('.scan-go'), st = box.querySelector('.scan-st');
    const video = dlg.querySelector('video'), dst = dlg.querySelector('.sc-st'), form = dlg.querySelector('.sc-type'), input = form.querySelector('input');
    const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
    const ZX_WASM = '/vendor/zxing_reader-3.1.9.wasm';
    let stream = null, det = null, live = false, last = '', same = 0, busy = false;

    // the browser's own reader where there is one (Chrome on Android, Mac), otherwise a small wasm reader (iPhone, Windows)
    async function detector() {
      if (det) return det;
      if ('BarcodeDetector' in window) {
        try {
          const ok = await window.BarcodeDetector.getSupportedFormats();
          const f = FORMATS.filter(x => ok.includes(x));
          if (f.length) return (det = new window.BarcodeDetector({ formats: f }));
        } catch {}
      }
      const m = await import('barcode-detector/ponyfill');
      m.setZXingModuleOverrides({ locateFile: (p, pre) => (p.endsWith('.wasm') ? ZX_WASM : pre + p) });
      return (det = new m.BarcodeDetector({ formats: FORMATS }));
    }
    SCAN.detector = detector;

    function stopCam() {
      live = false;
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null; video.srcObject = null;
    }
    function noCam(msg) {
      stopCam(); dlg.classList.add('no-cam');
      dst.textContent = msg + ' Type the number under the barcode instead.';
      input.focus();
    }
    async function open() {
      dlg.classList.remove('no-cam', 'is-busy'); input.value = ''; last = ''; same = 0;
      dst.textContent = 'Starting the camera…';
      if (!dlg.open) dlg.showModal();
      window.lenis?.stop();
      if (!navigator.mediaDevices?.getUserMedia) return noCam(window.isSecureContext ? 'This browser can’t open the camera.' : 'The camera only opens on a secure (https) page.');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (e) {
        return noCam(e && e.name === 'NotAllowedError' ? 'The camera permission is off.' : 'No camera was found.');
      }
      if (!dlg.open) return stopCam();
      video.srcObject = stream;
      try { await video.play(); } catch {}
      dst.textContent = 'Point the camera at the barcode on any packet.';
      live = true;
      detector().then(loop, () => noCam('The barcode reader could not load.'));
    }
    async function loop() {
      if (!live) return;
      if (video.readyState >= 2 && !busy) {
        busy = true;
        try {
          const r = await det.detect(video);
          const b = r.find(c => /^\d{6,14}$/.test(c.rawValue)) || r[0];
          // two matching reads in a row, so a blurry frame can't add the wrong item
          if (b && b.rawValue) { same = b.rawValue === last ? same + 1 : 1; last = b.rawValue; if (same >= 2) { busy = false; return found(b.rawValue); } }
        } catch {}
        busy = false;
      }
      setTimeout(loop, 90);
    }
    async function lookup(code) {
      if (!/^\d{8,14}$/.test(code)) return null;
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 3500);
      try {
        const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,quantity`, { signal: ac.signal });
        if (!r.ok) return null;
        const j = await r.json(), p = j && j.status === 1 && j.product;
        let nm = p ? String(p.product_name_en || p.product_name || '').replace(/\s+/g, ' ').trim() : '';
        if (!nm) return null;
        const br = String(p.brands || '').split(',')[0].trim(), qty = String(p.quantity || '').trim(), low = nm.toLowerCase();
        if (br && !low.includes(br.toLowerCase())) nm = br + ' ' + nm;
        if (qty && !low.includes(qty.toLowerCase()) && nm.length + qty.length < 34) nm += ' ' + qty;
        return nm;
      } catch { return null; } finally { clearTimeout(t); }
    }
    // a steady made-up price, ₹20 to ₹380, so the same packet always costs the same
    const samplePrice = code => { let h = 7; for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 20 + (h % 37) * 10; };

    async function found(code) {
      stopCam(); dlg.classList.add('is-busy');
      navigator.vibrate?.(60); sound.cue('beep');
      dst.textContent = `Got ${code}. Looking up the product…`;
      const name = await lookup(code);
      if (dlg.open) dlg.close();
      add(code, name);
    }
    function add(code, name) {
      const nm = name || 'Barcode ' + code, price = samplePrice(code);
      SCANNED.push([nm, price, code]); if (SCANNED.length > 6) SCANNED.shift();
      SCAN.flash = 1;
      scanLab.el.querySelector('.sv').textContent = 'Scanned · ' + nm;
      gsap.timeline().to(SCAN, { lab: 1, duration: .3 }).to(SCAN, { lab: 0, duration: .4 }, '+=4');
      st.textContent = `${name ? nm : 'Your item (we couldn’t find its name, so the bill shows the barcode)'} is on the bill at a sample price of ${inr(price)}. New total: ${inr(billTotal())}.`;
      go.lastChild.textContent = 'Scan another';
      // make sure the till is in view
      const y = REST[1] * uPx(); if (Math.abs(scrollY - y) > innerHeight * .04) scrollToY(y, .9);
    }
    SCAN.add = add;

    go.addEventListener('click', open);
    dlg.querySelector('.sc-x').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { stopCam(); window.lenis?.start(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const code = input.value.replace(/\D/g, '');
      if (code.length < 6 || code.length > 14) { dst.textContent = 'A barcode number has 8 to 13 digits. Check it and try again.'; input.focus(); return; }
      found(code);
    });
  }
}

/* 02 "Pay with your phone": a real QR that opens a demo page on this site. When the phone opens it, the 3D bill
   marks itself paid. Nothing is charged: the page is not a payment and no UPI app or account is involved. */
const PAY_KEYS = ['qr', 'phone', 'paid', 'coin', 'vault', 'labPaid', 'labVault'];
const PAY = { active: false, k: 0, vals: {}, snap: {}, away: null };
const PAY_L = V();
{
  const box = document.querySelector('.paytry');
  if (box && has3D) {
    box.hidden = false;
    const sec = box.closest('.ch'), go = box.querySelector('.pt-go'), wait = box.querySelector('.pt-wait'), qrEl = box.querySelector('.pt-qr');
    const st = box.querySelector('.pt-st'), timeEl = box.querySelector('.pt-time'), openA = box.querySelector('.pt-open'), cancel = box.querySelector('.pt-x');
    const T = d => (reduce ? 0 : d), GO = go.textContent, ST = st.textContent;
    let phase = 'idle', id = '', closesAt = 0, tStart = 0, y0 = 0, t0 = 0, timer = 0, pollT = 0, tl = null;

    const matrix = url => {
      const q = qrcode(0, 'M'); q.addData(url); q.make();
      const n = q.getModuleCount();
      return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
    };
    const svgQR = m => {
      const n = m.length, z = 2; let d = '';
      m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + z} ${y + z}h1v1h-1z`; }));
      return `<svg viewBox="0 0 ${n + 2 * z} ${n + 2 * z}" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#0b0d2a"/></svg>`;
    };
    const redraw = () => { tillKey = ''; };

    function hold() {
      if (!PAY.active) { PAY.vals = {}; for (const k of PAY_KEYS) PAY.vals[k] = S[k]; PAY.active = true; }
      tl?.kill();
      // the bill waits at "Pay by UPI": QR up, the customer's phone out, nothing paid yet
      Object.assign(PAY.vals, { paid: 0, coin: 0, vault: 0, labPaid: 0, labVault: 0 });
      gsap.to(PAY.vals, { qr: 1, phone: 1, duration: T(.6), ease: 'power2.out', overwrite: true });
      gsap.to(PAY, { k: 1, duration: T(1.1), ease: 'power2.inOut', overwrite: true });
    }
    function release(d) {
      if (!PAY.active) return;
      tl?.kill(); tl = null;
      const done = () => { PAY.active = false; PAY.k = 0; PAYQR.m = null; PAYQR.id = ''; redraw(); };
      if (!d) { gsap.killTweensOf(PAY); gsap.killTweensOf(PAY.vals); return done(); }
      gsap.to(PAY, { k: 0, duration: d, ease: 'power2.inOut', overwrite: true });
      gsap.to(PAY.vals, { ...PAY.snap, duration: d, overwrite: true, onComplete: done });
    }
    function reset(msg, d = .5) {
      clearInterval(timer); clearTimeout(pollT);
      if (id && phase === 'wait') fetch('/api/pay/' + id, { method: 'DELETE', keepalive: true }).catch(() => {});
      phase = 'idle'; id = '';
      box.classList.remove('is-wait', 'is-paid'); sec.classList.remove('pt-on');
      wait.hidden = true; go.hidden = false; go.disabled = false;
      st.textContent = msg || ST;
      release(T(d));
    }
    function tick() {
      const left = Math.max(0, closesAt - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      timeEl.textContent = `QR closes in ${m}:${String(s).padStart(2, '0')}`;
      if (!left) reset('This QR closed by itself after 10 minutes, just like at a real till. Make a new one to try again.');
    }
    async function poll() {
      clearTimeout(pollT);
      if (phase !== 'wait') return;
      try {
        const r = await fetch('/api/pay/' + id, { cache: 'no-store' }), j = await r.json();
        if (phase !== 'wait') return;
        if (j.status === 'paid') return paid();
        if (j.status !== 'waiting' && j.status !== 'error') return reset('This QR is no longer active. Make a new one to try again.');
      } catch {}
      pollT = setTimeout(poll, document.hidden ? 4000 : 1500);
    }
    async function start() {
      if (phase !== 'idle') return;
      phase = 'busy'; go.disabled = true; st.textContent = 'Making a QR for this bill…';
      let j;
      try {
        const r = await fetch('/api/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ total: billTotal(), n: ITEMS.length + SCANNED.length }) });
        if (!r.ok) throw new Error(r.status);
        j = await r.json();
      } catch {
        phase = 'idle'; go.disabled = false; st.textContent = 'Couldn’t make a QR just now. Please try again.'; return;
      }
      id = j.id; PAYQR.id = j.id; PAYQR.m = matrix(j.url); redraw();
      qrEl.innerHTML = svgQR(PAYQR.m); openA.href = j.url;
      y0 = REST[2] * uPx(); t0 = performance.now();
      if (Math.abs(scrollY - y0) > innerHeight * .04) scrollToY(y0, .9);
      hold();
      box.classList.add('is-wait'); sec.classList.add('pt-on');
      go.hidden = true; wait.hidden = false;
      st.textContent = 'Open the camera on your phone and point it at this QR.';
      closesAt = Date.now() + (j.ttl || 600) * 1000; tStart = performance.now();
      phase = 'wait'; tick(); timer = setInterval(tick, 1000); poll();
    }
    function paid() {
      phase = 'paid'; clearInterval(timer); clearTimeout(pollT);
      const secs = Math.max(1, Math.round((performance.now() - tStart) / 1000));
      box.classList.remove('is-wait'); box.classList.add('is-paid');
      timeEl.textContent = 'Paid';
      st.textContent = `Paid from your phone in ${secs} s, and the bill marked itself paid. At a real till the money goes straight to the shop’s own Razorpay account. This time, nothing moved.`;
      sayAloud('Paid. The bill marked itself paid.');
      tl = gsap.timeline()
        .to(PAY.vals, { paid: 1, duration: T(.35) })
        .to(PAY.vals, { labPaid: 1, duration: T(.25) }, '<.15')
        .to(PAY, { k: 0, duration: T(1.3), ease: 'power2.inOut' }, '+=1.4')
        .to(PAY.vals, { qr: 0, phone: 0, duration: T(.4) }, '<')
        .to(PAY.vals, { coin: 1, duration: T(1.1), ease: 'power1.inOut' }, '<.3')
        .to(PAY.vals, { vault: 1, labVault: 1, duration: T(.3) })
        .add(() => {
          wait.hidden = true; go.hidden = false; go.disabled = false; go.textContent = 'Try it again';
          sec.classList.remove('pt-on'); phase = 'idle'; id = '';
          gsap.delayedCall(T(1.2), () => { if (phase === 'idle') release(T(.6)); });
        }, '+=.6');
    }

    go.addEventListener('click', () => { go.textContent = GO; start(); });
    cancel.addEventListener('click', () => reset());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && phase === 'wait') poll(); });
    // scrolling to another chapter puts the story back
    PAY.away = () => { if (phase !== 'busy' && performance.now() - t0 > 1200 && Math.abs(scrollY - y0) > innerHeight * .6) { if (phase === 'idle') release(0); else reset('', 0); } };
  }
}

let storyOn = true;
ScrollTrigger.create({ trigger: storyEl, start: 'top bottom', end: 'bottom top', onToggle: st => { storyOn = st.isActive; } });
ScrollTrigger.create({ trigger: storyEl, start: 'bottom 60%', onEnter: () => rail.classList.add('off'), onLeaveBack: () => rail.classList.remove('off') });

const trackLis = [...document.querySelectorAll('.track li')];
const bn = document.querySelector('.bn');
let bnVal = 1;

/* ------------------------------------------------------------------ */
/* Intro                                                               */
/* ------------------------------------------------------------------ */
const intro = { k: reduce ? 1 : 0 };
function heroIn() {
  const els = ['.hero .eyebrow', '.hero .sub', '.hero .btns', '.nav', '.skip-story'];
  gsap.set('.hero .ln > span', { y: 0, yPercent: 110 });
  gsap.set(els, { opacity: 0, y: 20 });
  root.classList.remove('pre');
  gsap.to('.hero .ln > span', { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: .1 });
  gsap.to(els, { y: 0, opacity: 1, duration: 1, ease: 'power3.out', stagger: .08, delay: .35 });
}
function startIntro() {
  if (reduce) heroIn();
  else { gsap.to(intro, { k: 1, duration: 3, ease: 'expo.out', delay: .15 }); gsap.delayedCall(1.1, heroIn); }
}
startIntro();

/* ------------------------------------------------------------------ */
/* Frame update                                                        */
/* ------------------------------------------------------------------ */
const camPos = V(), lookPos = V(), tA = V(), tB = V(), tC = V(), Y = V(0, 1, 0);
const FOLLOW_OFF = V(6, 6.8, 9.5);
let first = true, sxS = S.sx, mx = 0, my = 0, smx = 0, smy = 0, time = 0, last = performance.now(), lastDash = 0, lastVo = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });
const distK = () => portrait ? 1 + (H / W - 1) * .6 : 1;

/* the restock game shows its own values only while a frame is drawn; the story's values go straight back
   afterwards, so the timeline never loses track of them */
function update(dt, now) {
  if (RS.active && RS.away && RS.away()) RS.stopReq = true;
  if (CITY.k > .01 && CITY.away) CITY.away();
  if (RS.stopReq) RS.stop();
  if (PAY.active && PAY.away) PAY.away();
  const rsOn = RS.active, payOn = PAY.active;
  if (rsOn) for (const key of RS_KEYS) { RS.snap[key] = S[key]; S[key] = RS.vals[key]; }
  if (payOn) for (const key of PAY_KEYS) { PAY.snap[key] = S[key]; S[key] = PAY.vals[key]; }
  try { drawFrame(dt, now); } finally { if (rsOn) Object.assign(S, RS.snap); if (payOn) Object.assign(S, PAY.snap); }
}
function drawFrame(dt, now) {
  if (NET.active) for (const key of NET_KEYS) { if (S[key] !== NET.wrote[key]) NET.snap[key] = S[key]; S[key] = NET.wrote[key] = NET.vals[key]; }
  /* camera */
  tA.set(S.lx, S.ly, S.lz);
  tB.set(S.cx, S.cy, S.cz).sub(tA).applyAxisAngle(Y, S.rot);
  const ik = intro.k; tB.multiplyScalar(distK() * (1 + (1 - ik) * .9)); tB.y += (1 - ik) * 26; tB.add(tA);
  if (S.follow > .001) { tC.copy(truck.position).add(FOLLOW_OFF); tB.lerp(tC, S.follow); tC.copy(truck.position); tC.y += .8; tA.lerp(tC, S.follow); }
  if (NET.k > .001) { const c = C.c3a; NET_L.set(c.lx, c.ly, c.lz); tC.set(c.cx, c.cy, c.cz).sub(NET_L).multiplyScalar(distK()).add(NET_L); tB.lerp(tC, NET.k); tA.lerp(NET_L, NET.k); }
  if (RS.k > .001) { const c = RS.view; RS_L.set(c.lx, c.ly, c.lz); tC.set(c.cx, c.cy, c.cz).sub(RS_L).multiplyScalar(distK()).add(RS_L); tB.lerp(tC, RS.k); tA.lerp(RS_L, RS.k); }
  if (PAY.k > .001) { const c = C.c2a; PAY_L.set(c.lx, c.ly, c.lz); tC.set(c.cx, c.cy, c.cz).sub(PAY_L).multiplyScalar(distK()).add(PAY_L); tB.lerp(tC, PAY.k); tA.lerp(PAY_L, PAY.k); }
  if (CITY.k > .001) { const pk = distK(); tC.set(CITY.c.x + 10 * pk, 22 * pk, CITY.c.z + 27 * pk); tB.lerp(tC, CITY.k); tC.set(CITY.c.x, 1.2, CITY.c.z); tA.lerp(tC, CITY.k); }
  if (SIGN.k > .001) { const pk = portrait ? 1.35 : 1; tC.set(3.2 * pk, 7.4 * pk, 14.5 * pk); tB.lerp(tC, SIGN.k); tC.set(-.4, portrait ? 1.4 : 2.3, 0); tA.lerp(tC, SIGN.k); }
  const k = first || reduce ? 1 : 1 - Math.exp(-dt * 5);
  camPos.lerp(tB, k); lookPos.lerp(tA, k); first = false;
  smx += (mx - smx) * Math.min(1, dt * 2.5); smy += (my - smy) * Math.min(1, dt * 2.5);
  camera.position.copy(camPos);
  if (!reduce && !portrait) {
    const d = camPos.distanceTo(lookPos); tC.subVectors(lookPos, camPos).cross(Y).normalize();
    camera.position.addScaledVector(tC, smx * d * .025).addScaledVector(Y, -smy * d * .015);
  }
  camera.lookAt(lookPos);
  sxS += (S.sx - sxS) * k;
  if (portrait) camera.setViewOffset(W, H, 0, H * .16, W, H); else camera.setViewOffset(W, H, -W * .12 * sxS, 0, W, H);
  sky.position.copy(camera.position);

  /* dusk + offline lighting */
  const dk = S.dusk, off = S.offline;
  skyU.top.value.copy(SKY_N.top).lerp(SKY_D.top, dk); skyU.mid.value.copy(SKY_N.mid).lerp(SKY_D.mid, dk);
  scene.fog.color.copy(FOG_NIGHT).lerp(FOG_DUSK, dk);
  /* rain: a lower, greyer haze; lightning when the power drops, and now and then while it pours */
  const rk = look === 'real' ? S.rain : 0;
  scene.fog.color.lerp(FOG_RAIN, rk * .55); scene.fog.near = 75 - rk * 38; scene.fog.far = 230 - rk * 95;
  if (NET.strike) { NET.strike = false; if (!reduce && look === 'real') { flash = 1; sound.thunder(1); nextBolt = time + 5 + Math.random() * 4; } }
  if (!reduce && rk > .3) {
    if (off > .02 && offWas <= .02 && !NET.active) { flash = 1; sound.thunder(.9); nextBolt = time + 6 + Math.random() * 5; }
    else if (time > nextBolt && rk > .8) { if (nextBolt) { flash = .55; sound.thunder(.45); } nextBolt = time + 7 + Math.random() * 7; }
  }
  offWas = off;
  flash = Math.max(0, flash - dt * 2.6);
  const fl = flash > 0 ? flash * (Math.sin(time * 70) > -.3 ? 1 : .35) : 0;
  hemi.color.copy(HEMI_N).lerp(HEMI_D, dk); hemi.intensity = lerp(HEMI_K, .45, off) + dk * .35;
  moon.color.copy(MOON_N).lerp(MOON_D, dk); moon.intensity = 1.5 + dk * .6;
  stars.material.opacity = .8 * (1 - dk);
  let flick = 1;
  if (off > .02 && off < .98) flick = Math.random() < .5 ? .2 : 1; else if (off >= .98) flick = Math.random() < .03 ? .45 : 1;
  const city = (1 - off * .88) * flick * clamp01(ik * 1.4);
  bMat.emissiveIntensity = 1.5 * city;
  b1Mats.forEach(([m, b]) => { m.emissiveIntensity = b * city; });
  whSignMat.emissiveIntensity = 1.4 * city;
  filler.scale.y = Math.max(.001, smooth(clamp01(ik * 1.6)));
  const b1k = Math.max(.001, smooth(clamp01(ik * 1.6 - .25)));
  outlet.scale.y = b1k; pharmacy.scale.y = b1k; cafe.scale.y = b1k; for (const sh of B1_ALT) sh.scale.y = b1k;

  /* traffic, street lights, people */
  streaks.begin(camera);
  traffic.update(Math.min(dt, .1), clamp01(ik * 1.3));
  for (const L of lamps.lights) streaks.add(L.x, L.z, 2.4, 0xffc98a, city * .5, .5);
  streaks.end();
  lamps.setLevel(city);
  if (look === 'real') crowd.update(Math.min(dt, .1), clamp01(ik * 1.3), S.rain);
  rain.update(time, camera, reduce ? 0 : rk, fl);
  fest.update(time, camera, H); rush.visible = !!fest.kind;
  if (fl > 0) { hemi.intensity += fl * 2.4; skyU.mid.value.lerp(SKY_FLASH, fl * .5); }
  if (fwGlow > .005) { hemi.intensity += fwGlow * .22; hemi.color.lerp(FW_COL, fwGlow * .25); skyU.mid.value.lerp(FW_COL, fwGlow * .1); fwGlow = Math.max(0, fwGlow - dt * 2.2); }
  skyX.update(Math.min(dt, .1), S.dusk);
  dockPoolMat.opacity = .55 * city; dockLampMat.color.setRGB(2.6, 2.5, 2.2).multiplyScalar(Math.max(.1, city));
  for (const [pr, pc] of PEOPLE) { if (pr.visible) animatePerson(pr, time); else animatePersonClassic(pc, time); }
  sound.update(S, dt, { city, time });

  /* 01 counter */
  roof.position.y = S.roof * 5.4; roof.rotation.z = S.roof * .05;
  roofMat.opacity = 1 - S.roof * .5; roofSign.opacity = 1 - S.roof * .5;
  roofSign.emissiveIntensity = 1.8 * city * SIGN.glow;
  heroCounter.strip.material.emissiveIntensity = S.screen * 1.8;
  let mode = 'off';
  if (S.screen > .5) {
    if (off > .5) mode = 'offline';
    else if (S.synced > .5 && S.ctr < .5) mode = 'synced';
    else if (S.queue > .5 || S.ctr > .5) mode = 'bill';
    else if (S.paid > .5) mode = 'paid';
    else if (S.qr > .05) mode = 'qr';
    else mode = 'bill';
  }
  drawTill(mode, Math.round(S.items), Math.round(S.queue));
  SCAN.flash = Math.max(0, SCAN.flash - dt * .9);
  beam.visible = (S.scan > .01 && S.scan < .99) || SCAN.flash > 0; beam.position.y = 1.3 + Math.sin(time * 9) * .1;
  pack.rotation.y = beam.visible ? Math.sin(time * 1.5) * .15 : 0;

  /* 02 UPI */
  qrCard.visible = S.qr > .01; if (qrCard.visible) drawQrCard();
  if (qrCard.visible) { const e = S.qr; qrCard.position.set(-.12, lerp(1.42, 1.98, e), lerp(1.07, 1.45, e)); qrCard.scale.setScalar(.25 + .75 * e); qrCard.lookAt(camera.position); }
  custPhone.visible = S.phone > .01;
  if (custPhone.visible) {
    const e = S.phone; custPhone.position.set(lerp(1.5, .3, e), lerp(2.6, 1.84, e), lerp(2.8, 1.85, e));
    custPhone.rotation.set(lerp(.5, -.1, e), lerp(-1.5, -.25, e), lerp(.4, .05, e));
    drawCust(S.paid > .5 ? 'paid' : 'scan');
  }
  burst.visible = S.paid > .01 && S.paid < .99;
  if (burst.visible) {
    const b = S.paid; burst.position.copy(qrCard.position); burst.lookAt(camera.position);
    burstRing.scale.setScalar(.06 + b * .34); burstRing.material.opacity = Math.sin(b * Math.PI);
    sparks.forEach(sp => { const r = .1 + b * .38; sp.position.set(Math.cos(sp.userData.a) * r, Math.sin(sp.userData.a) * r, 0); sp.scale.setScalar(Math.max(.001, 1 - b)); });
  }
  const cv = S.coin > .005 && S.coin < .995;
  coin.visible = cv; coinTrail.forEach(m => { m.visible = cv; });
  if (cv) { coinCurve.getPoint(S.coin, coin.position); coinTrail.forEach((m, i) => coinCurve.getPoint(Math.max(0, S.coin - (i + 1) * .022), m.position)); }
  vaultRingMat.emissiveIntensity = .2 + S.vault * 2.6;

  /* 03 offline */
  cards.forEach((m, i) => {
    const f = clamp01(S.queue - i), u = clamp01((S.upload * (NET.active ? NET.upX : 1.5) - i * .1) / .6);
    m.visible = f > .01 && u < .995;
    if (!m.visible) return;
    if (u <= 0) { m.position.copy(m.userData.base); m.position.y += (1 - f) * .25; m.scale.setScalar(Math.max(.001, f)); m.rotation.set(-1.15, 0, m.userData.rz); }
    else { m.userData.curve.getPointAt(smooth(u), m.position); m.scale.setScalar(1 + u * 5); m.rotation.set(-1.15 + u * 1.2, u * 3, m.userData.rz + u * 4); }
  });
  sRings.forEach((r, i) => { r.rotation.z = time * (i ? -.6 : .8); });
  const up = Math.sin(clamp01(S.upload) * Math.PI);
  beacon.scale.setScalar(1 + up * .6 + Math.sin(time * 4) * .08); sBeamMat.opacity = .14 + up * .35 + S.keys * S.labSafe * .2;

  /* 04 outlet */
  updateStock(+S.stock.toFixed(3));
  stockMat.emissiveIntensity = Math.sin(clamp01(S.restock) * Math.PI) * .9;
  counters.forEach((c, i) => { if (i !== 1) c.strip.material.emissiveIntensity = S.ctr * 1.8; });
  sideScreenMat.color.setScalar(.05 + .95 * S.ctr);
  hub.visible = S.links > .005; hub.scale.setScalar(Math.max(.001, S.links) * (1 + Math.sin(time * 5) * .1));
  links.forEach(({ m, curve, dots }, i) => {
    const f = clamp01(S.links * 1.4 - i * .2);
    m.visible = f > .005; m.geometry.setDrawRange(0, Math.floor(f * m.userData.total / 6) * 6);
    dots.forEach((d, j) => { d.visible = f > .98; if (d.visible) curve.getPoint((time * .55 + j / 3 + i * .17) % 1, d.position); });
  });
  const sv = (1240 - Math.round(S.sales * 38)).toLocaleString('en-IN') + ' items';
  if (shelfVal.textContent !== sv) shelfVal.textContent = sv;

  /* 05 branch */
  outline1.visible = S.outline > .002; outline1.geometry.setDrawRange(0, Math.floor(S.outline * outline1.userData.total / 6) * 6);
  b1Icons.forEach((ic, j) => { const f = clamp01(S.icons * 1.6 - j * .3); ic.scale.setScalar(Math.max(.001, 1.5 * backOut(f))); ic.position.y = (j === 0 ? 4.7 : ic.parent.userData.h + 1.8) + Math.sin(time * 2 + j) * .12; });

  /* 06 warehouse */
  const wv = S.wh > .001; whBody.visible = wv; whSlab.visible = wv;
  whBody.scale.y = Math.max(.001, S.wh);
  doors.forEach(d => { d.scale.y = Math.max(.001, 1 - S.door * .93); });
  truck.visible = S.wh > .6;
  truckCurve.getPointAt(S.truck, truck.position);
  const tg = truckCurve.getTangentAt(Math.min(.999, Math.max(.001, S.truck)));
  truck.rotation.y = Math.atan2(-tg.z, tg.x);
  truck.userData.wheels.forEach(w => { w.rotation.z = -S.truck * truckLen / .3; });
  truck.updateMatrixWorld();
  crates.forEach((c, kk) => {
    c.visible = S.wh > .85 && S.restock < .99;
    if (!c.visible) return;
    const f = smooth(clamp01(S.load * 6.5 - kk * 1.1));
    tC.copy(BED[kk]); truck.localToWorld(tC);
    c.position.lerpVectors(DOCK[kk], tC, f); c.position.y += Math.sin(f * Math.PI) * .9;
    c.rotation.y = f >= 1 ? truck.rotation.y : 0;
    c.scale.setScalar(Math.max(.001, clamp01(S.wh * 4 - 3) * (1 - S.restock)));
  });
  if (RS.active && RS.cr) crates.forEach((c, kk) => {
    const r = RS.cr[kk];
    if (!r) { c.visible = false; return; }
    const rk = RS.vals.restock; c.visible = rk < .99; if (!c.visible) return;
    c.scale.setScalar(Math.max(.001, (r.st === 'dock' || r.st === 'drag' ? 1.2 : 1) * (1 - rk)));
    if (r.st === 'bed' || r.st === 'fly') { tC.copy(BED[r.slot]); truck.localToWorld(tC); }
    if (r.st === 'bed') { c.position.copy(tC); c.rotation.y = truck.rotation.y; }
    else if (r.st === 'fly') { c.position.lerpVectors(r.from, tC, r.f); c.position.y += Math.sin(r.f * Math.PI) * .7; c.rotation.y = truck.rotation.y * r.f; }
    else { c.position.copy(r.p); c.rotation.y = 0; if (r.st === 'drag') c.position.y += .15 + Math.sin(time * 9) * .03; }
  });
  if (RS.playing) { cartonMat.emissive.setHex(0xf4da07); cartonMat.emissiveIntensity = .28 + .22 * Math.sin(time * 6); }
  else if (cartonMat.emissiveIntensity) { cartonMat.emissiveIntensity = 0; }
  rsZone.visible = RS.hint > .01; if (rsZone.visible) rsZone.material.opacity = RS.hint * (.35 + .25 * Math.sin(time * 6));
  cityRing.visible = cityBeam.visible = CITY.on > .01;
  if (cityRing.visible) {
    const pu = .5 + .5 * Math.sin(time * 4);
    cityRing.position.set(CITY.c.x, 0, CITY.c.z); cityMat.opacity = CITY.on * (.55 + .45 * pu);
    cityBeam.position.set(CITY.c.x, 17, CITY.c.z); cityBeam.material.uniforms.uOp.value = CITY.on * (.7 + .3 * pu);
  }
  const pg = S.ping > .01 && S.ping < .99;
  pingOrb.visible = pg; pingTrail.forEach(m => { m.visible = pg; });
  if (pg) { pingCurve.getPoint(S.ping, pingOrb.position); pingTrail.forEach((m, i) => pingCurve.getPoint(Math.max(0, S.ping - (i + 1) * .02), m.position)); }
  const pr = clamp01(S.ping * 3); pingRing.visible = pr > .01 && pr < .99; pingRing.scale.setScalar(1 + pr * 7); pingRing.material.opacity = 1 - pr;
  okRing.visible = S.approve > .01 && S.approve < .99; okRing.lookAt(camera.position); okRing.scale.setScalar(.5 + S.approve * 4); okRing.material.opacity = Math.sin(S.approve * Math.PI);
  inRing.visible = S.restock > .01 && S.restock < .99; inRing.scale.setScalar(1 + S.restock * 9); inRing.material.opacity = 1 - S.restock;
  const tState = [S.ping > .98, S.approve > .5, S.truck > .02, S.restock > .5];
  trackLis.forEach((li, i) => { if (li.classList.contains('on') !== tState[i]) li.classList.toggle('on', tState[i]); });

  /* 07 growth */
  let nLit = 1;
  BRANCHES.forEach((b, bi) => {
    b.keepK += ((b.keep ? 1 : 0) - b.keepK) * Math.min(1, dt * (reduce ? 60 : 2.6));
    const d = S['drop' + (bi + 1)] * b.keepK;
    b.grp.visible = d > .001; b.grp.position.y = (1 - d) * 30;
    const target = d > .995 ? 1 : 0; b.lit += (target - b.lit) * Math.min(1, dt * (reduce ? 60 : 3));
    if (d > .995) nLit++;
    if (d > .995 && !b.landed) { b.landed = true; if (!reduce) { gsap.fromTo(b.dust.scale, { x: 2, y: 2, z: 2 }, { x: 20, y: 20, z: 20, duration: 1.1, ease: 'power2.out' }); gsap.fromTo(b.dust.material, { opacity: .9 }, { opacity: 0, duration: 1.1 }); } }
    if (d < .9) b.landed = false;
    b.mats.forEach(([m, base]) => { m.emissiveIntensity = base * b.lit * city; });
    b.shops.forEach((sh, j) => { const f = clamp01(b.lit * 1.3 - j * .15); sh.userData.icon.scale.setScalar(Math.max(.001, 1.5 * backOut(f))); sh.userData.icon.position.y = sh.userData.h + 1.8 + Math.sin(time * 2 + j + bi) * .12; });
    b.lotMat.opacity = Math.max(S.lots * (1 - b.lit) * (.45 + .35 * Math.sin(time * 4)), b.lit * .9);
  });
  if (nLit !== bnVal) { bnVal = nLit; bn.textContent = nLit; if (!reduce) gsap.fromTo(bn, { scale: 1.35 }, { scale: 1, duration: .6, ease: 'back.out(3)' }); }

  /* 08 owner */
  const de = S.devices, vs = voiceState();
  devices.visible = de > .001;
  if (devices.visible) {
    devices.position.set(D0.x, 8 + 10 * de + Math.sin(time * .8) * .15 * de, D0.z);
    devices.rotation.y = (1 - de) * 1.3; devices.scale.setScalar(1.5 * (.6 + .4 * de));
    lid.rotation.x = lerp(Math.PI / 2 - .05, -.22, smooth(clamp01(de * 1.4 - .3)));
    if (now - lastDash > 85) { lastDash = now; drawLaptop(time, S.dash, nLit); if (!vs) drawOwnerPhone(time, S.dash, null); }
    if (vs && now - lastVo > 40) { lastVo = now; drawOwnerPhone(time, S.dash, vs); }
  }
  devices.updateMatrixWorld(true);
  streams.visible = S.stream > .01 && devices.visible;
  if (streams.visible) {
    lapScreen.getWorldPosition(tA); phoneScreen.getWorldPosition(tB);
    for (let i = 0; i < STREAM_N; i++) {
      const p = streamData[i], src = SRC[p.s];
      const act = src.b === -1 ? 1 : src.b === 'wh' ? (S.wh > .5 ? 1 : 0) : (BRANCHES[src.b].lit > .5 ? 1 : 0);
      if (!act || p.k > S.stream) { dmy.position.set(0, -50, 0); dmy.scale.setScalar(.0001); dmy.updateMatrix(); streams.setMatrixAt(i, dmy.matrix); continue; }
      const t = (p.o + time * p.sp) % 1, dst = p.d ? tB : tA, a = src.p;
      const mx2 = (a.x + dst.x) / 2, my2 = Math.max(a.y, dst.y) + 3, mz2 = (a.z + dst.z) / 2, it = 1 - t;
      dmy.position.set(it * it * a.x + 2 * it * t * mx2 + t * t * dst.x, it * it * a.y + 2 * it * t * my2 + t * t * dst.y, it * it * a.z + 2 * it * t * mz2 + t * t * dst.z);
      dmy.rotation.set(0, 0, 0); dmy.scale.setScalar(.25 + Math.sin(t * Math.PI) * 1.1); dmy.updateMatrix(); streams.setMatrixAt(i, dmy.matrix);
    }
    streams.instanceMatrix.needsUpdate = true;
  }

  /* 09 books */
  lapScreen.getWorldPosition(tA);
  sheets.forEach((m, j) => {
    const e = smooth(clamp01(S.sheets * 1.45 - j * .15)), st = smooth(S.stack), out = S.sheetsOut;
    m.visible = e > .01 && out < .99;
    sheetOp[j] = e * (1 - st) * (1 - out);
    if (!m.visible) return;
    m.position.lerpVectors(tA, m.userData.fan, e).lerp(m.userData.stack, st);
    if (out > 0) m.position.lerp(tA, out);
    m.scale.setScalar(Math.max(.001, (.2 + .8 * e) * (1 - out)));
    m.rotation.set(lerp(0, -1.15, st), lerp(.12, .3, st), lerp(m.userData.frz, m.userData.srz, st));
  });

  /* 10 security */
  shield.visible = S.shield > .002;
  if (shield.visible) {
    shield.scale.setScalar(SHIELD_R * Math.max(.001, S.shield));
    shieldU.uOp.value = Math.min(1, S.shield * 1.4); shieldWireMat.opacity = .09 * Math.min(1, S.shield * 1.4);
    const ph = (time * .22) % 1 * Math.PI / 2; sweep.position.y = Math.sin(ph); sweep.scale.setScalar(Math.max(.001, Math.cos(ph))); sweep.material.opacity = Math.min(1, S.shield * 1.4) * (1 - ph / (Math.PI / 2));
  }

  /* 11 voice */
  ownPhone.getWorldPosition(tA);
  vRings.forEach((r, i) => {
    r.visible = S.voice > .01 && devices.visible;
    if (!r.visible) return;
    const ph = (time * .6 + i / 4) % 1;
    r.position.copy(tA); r.lookAt(camera.position); r.scale.setScalar(1.3 + ph * 2.8); r.material.opacity = (1 - ph) * Math.min(1, S.voice * 4) * .9;
  });
  if (vs) {
    const q = vs.q, ph = vs.p < V_LISTEN ? 'listen' : vs.p < V_THINK ? 'think' : 'ans';
    if (q !== capQ) { capQ = q; capLang.textContent = q.lang; capGloss.textContent = q.en ? `“${q.en}”` : ''; capGloss.hidden = !q.en; if (!reduce && !live.listening) gsap.fromTo(capLine, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .4 }); }
    if (q.q !== capTxt) { capTxt = q.q; capLine.textContent = q.q; }
    if (capReply.textContent !== (q.a || '')) capReply.textContent = q.a || '';
    if (ph !== capPh) { capPh = ph; capLab.el.classList.toggle('think', ph === 'think'); capLab.el.classList.toggle('ans', ph === 'ans'); }
    if (vs.live && ph === 'ans' && !live.spoken) { live.spoken = true; sayAloud(q.a); }
  }

  /* labels */
  for (const L of LABELS) {
    const o = L.op();
    if (o < .01) { if (L.shown) { L.el.style.opacity = 0; L.shown = false; } continue; }
    const p = typeof L.pos === 'function' ? L.pos() : L.pos;
    tC.copy(p).project(camera);
    if (tC.z > 1 || Math.abs(tC.x) > 1.3 || Math.abs(tC.y) > 1.3) { if (L.shown) { L.el.style.opacity = 0; L.shown = false; } continue; }
    L.el.style.transform = `translate3d(${(tC.x * .5 + .5) * W}px,${(-tC.y * .5 + .5) * H}px,0)`;
    L.el.style.opacity = o; L.shown = true;
  }
}

/* Realistic / Classic switch */
const LOOK_KEY = 'rt-look';
let look = 'real';
const WHITE = new THREE.Color(1, 1, 1);
function applyLook(mode) {
  look = mode === 'classic' ? 'classic' : 'real'; const cl = look === 'classic';
  for (const { m, real, classic } of LOOKS) { const v = cl ? classic : real; for (const k in v) { if (m[k] && m[k].isColor) m[k].setHex(v[k]); else m[k] = v[k]; } if (m.isMaterial) m.needsUpdate = true; }
  for (const [c, r, k] of LOOKC) c.setHex(cl ? k : r);
  HEMI_K = cl ? 1.15 : 1.0;
  if (has3D) { scene.environment = cl ? ENV_CLASSIC : ENV_REAL; scene.environmentIntensity = cl ? .28 : .5; renderer.shadowMap.needsUpdate = true; }
  for (const o of LOOK_REAL) o.visible = !cl;
  for (const o of LOOK_CLASSIC) o.visible = cl;
  stockSlots.forEach((s, i) => stock.setColorAt(i, cl ? new THREE.Color(PROD_COLS[i % PROD_COLS.length]) : WHITE)); stock.instanceColor.needsUpdate = true;
  streaks.mat.visible = !cl;
  root.classList.toggle('look-classic', cl);
  const sw = document.querySelector('.look');
  if (sw) { sw.setAttribute('aria-checked', String(!cl)); sw.querySelector('.look-t').textContent = cl ? 'Classic' : 'Realistic'; sw.title = cl ? 'Switch to the realistic look' : 'Switch to the classic look'; }
}
LOOK_REAL.push(...crowd.meshes, ...skyX.objects);
{
  let saved = null; try { saved = localStorage.getItem(LOOK_KEY); } catch {}
  applyLook(saved || 'real');
  document.querySelector('.look')?.addEventListener('click', () => {
    applyLook(look === 'real' ? 'classic' : 'real');
    try { localStorage.setItem(LOOK_KEY, look); } catch {}
  });
}

/* Festival night picker: Onam, Diwali, Christmas, New Year (or off). Saved per visitor; the default can be set on .fest in main.html */
{
  const box = document.querySelector('.fest');
  if (box && has3D) {
    box.hidden = false;
    const btn = box.querySelector('.fest-btn'), menu = box.querySelector('.fest-menu'), items = [...menu.querySelectorAll('[data-f]')];
    const toast = document.createElement('div'); toast.className = 'fest-toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast);
    let tt = 0;
    const setF = (k, announce) => {
      if (FESTS[k]) sound.prepFest();
      fest.set(k); const F = FESTS[k];
      items.forEach(it => it.setAttribute('aria-checked', String(it.dataset.f === (F ? k : 'off'))));
      btn.classList.toggle('on', !!F); btn.setAttribute('aria-label', `Festival night: ${F ? F.name : 'off'}`);
      btn.querySelector('.fest-t').textContent = F ? F.name : 'Festival';
      root.dataset.fest = F ? k : '';
      if (!announce) return;
      try { localStorage.setItem('rt-fest', F ? k : 'off'); } catch {}
      toast.textContent = F ? F.greet : 'Festival lights off';
      const sndBtn = document.querySelector('.snd');
      if (F && !sound.on) {   // the pattas need Sound on: say so, and point at the button
        const hint = document.createElement('small'); hint.textContent = 'Turn on Sound to hear the pattas'; toast.appendChild(hint);
        sndBtn?.classList.remove('fest-nudge'); void sndBtn?.offsetWidth; sndBtn?.classList.add('fest-nudge');
      }
      toast.classList.add('show');
      clearTimeout(tt); tt = setTimeout(() => { toast.classList.remove('show'); sndBtn?.classList.remove('fest-nudge'); }, F && !sound.on ? 4200 : 2800);
    };
    const open = o => {
      menu.hidden = !o; btn.setAttribute('aria-expanded', String(o));
      if (o) (items.find(it => it.getAttribute('aria-checked') === 'true') || items[0]).focus({ preventScroll: true });
    };
    btn.addEventListener('click', () => open(menu.hidden));
    items.forEach(it => it.addEventListener('click', () => { setF(it.dataset.f, true); open(false); btn.focus({ preventScroll: true }); }));
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !box.contains(e.target)) open(false); });
    box.addEventListener('keydown', e => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { open(false); btn.focus({ preventScroll: true }); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = items.indexOf(document.activeElement); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1) + items.length) % items.length].focus({ preventScroll: true }); }
    });
    let saved = null; try { saved = localStorage.getItem('rt-fest'); } catch {}
    setF(saved || box.dataset.default || 'off', false);
  }
}

/* adaptive quality: if frames are slow on this device, drop bloom, then shadows */
let qN = 0, qSum = 0, qLevel = 0, qWarm = 0, qSlow = 0;
function quality(ms) {
  if (qLevel >= 2 || document.visibilityState !== 'visible' || ms > 250) return;
  if (qWarm < 150) { qWarm++; return; }   // skip the first frames: shaders are still compiling and the intro is loading
  qN++; qSum += ms;
  if (qN < 45) return;
  const avg = qSum / qN; qN = 0; qSum = 0;
  if (avg < 26) { qSlow = 0; return; }
  if (++qSlow < 2) return;   // only step down after two slow stretches in a row, not one hiccup
  qSlow = 0;
  qLevel++;
  if (qLevel === 1 && composer) { composer = null; }
  else if (has3D) { renderer.shadowMap.enabled = false; moon.castShadow = false; renderer.setPixelRatio(1); renderer.setSize(W, H); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); qLevel = 2; }
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last, dt = Math.min(raw / 1000, .05); last = now; time += dt * (reduce ? .25 : 1);
  if (!storyOn) return;
  quality(raw);
  update(dt, now);
  if (!has3D) return;
  if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = (shadowTick = !shadowTick);
  if (composer) composer.render(); else renderer.render(scene, camera);
}
let shadowTick = false;
requestAnimationFrame(frame);
window.__S = S;
window.__dbg = { renderer, scene, camera, scan: SCAN, pay: PAY, sound, get composer() { return composer; }, set composer(v) { composer = v; }, moon, update,
  snap(n = 40) { for (let i = 0; i < n; i++) { time += .1; lastDash = 0; update(.1, performance.now() + i * 100); } renderer.shadowMap.needsUpdate = true; if (composer) composer.render(); else renderer.render(scene, camera); } };

addEventListener('resize', () => {
  W = innerWidth; H = innerHeight; portrait = W / H < .9;
  camera.aspect = W / H; camera.updateProjectionMatrix();
  if (has3D) { renderer.setSize(W, H); if (composer) { composer.setSize(W, H); bloom.resolution.set(W / 2, H / 2); } }
});

/* ------------------------------------------------------------------ */
/* Apps: pinned horizontal scroll, devices rotate into view            */
/* ------------------------------------------------------------------ */
{
  const mqr = document.querySelector('.mqr'), r = mulberry32(5); let svg = '<svg viewBox="0 0 25 25" shape-rendering="crispEdges">';
  for (let i = 0; i < 25; i++) for (let j = 0; j < 25; j++) {
    const inF = (i < 8 && j < 8) || (i > 16 && j < 8) || (i < 8 && j > 16);
    if (!inF && r() < .5) svg += `<rect x="${i}" y="${j}" width="1" height="1" fill="#0b0d2a"/>`;
  }
  for (const [fx, fy] of [[0, 0], [18, 0], [0, 18]]) svg += `<rect x="${fx}" y="${fy}" width="7" height="7" fill="#0b0d2a"/><rect x="${fx + 1}" y="${fy + 1}" width="5" height="5" fill="#fff"/><rect x="${fx + 2}" y="${fy + 2}" width="3" height="3" fill="#0b0d2a"/>`;
  if (mqr) mqr.innerHTML = svg + '</svg>';
}
const track = document.querySelector('.apps-track');
const appEls = [...document.querySelectorAll('.app')];
/* The track slides sideways as you scroll, but pauses on some panels for a few scroll steps while
   that panel's screen walks through its bullets (Owner: guided zoom; Outlet: the till acts them out).
   One scroll value drives it all, mapped by hand: [slide][hold][slide][hold][slide]. */
const holds = [['owner', ownerGuide], ['wh', whGuide], ['till', tillGuide], ['web', webGuide]].map(([k, make]) => {
  const a = document.querySelector(`.app[data-app="${k}"]`), g = a && make(a);
  return g ? { a, g } : null;
}).filter(Boolean);
const AP = { p: 0 };
const travel = () => Math.max(0, track.scrollWidth - innerWidth);
const holdLen = h => innerHeight * h.g.steps * .6;
const holdsTotal = () => holds.reduce((t, h) => t + holdLen(h), 0);
const panelX = a => Math.min(a.offsetLeft - track.offsetLeft, travel());
function mapScroll(s) {
  let acc = 0, x = null;
  for (const h of holds) {
    const O = panelX(h.a), H = holdLen(h), start = O + acc;
    if (x === null) { if (s < start) x = s - acc; else if (s < start + H) x = O; }
    h.g.set(H ? clamp01((s - start) / H) : 0);
    acc += H;
  }
  return x ?? s - acc;
}
const appFx = appEls.map(a => {
  const dev = a.querySelector('.dev'), lid = a.querySelector('.laptop .scr');
  return {
    a,
    dev: gsap.fromTo(dev, { rotateY: -42, rotateX: 16, scale: .74, opacity: .15, x: 120 }, { rotateY: 0, rotateX: 0, scale: 1, opacity: 1, x: 0, ease: 'none', paused: true }),
    copy: gsap.from(a.querySelectorAll('.app-copy > p, .app-copy > h3, .app-copy li'), { y: 22, opacity: 0, stagger: .05, ease: 'power2.out', paused: true }),
    // the laptop lid opens from shut as the panel slides in, then the screen powers on
    lid: lid ? gsap.fromTo(lid, { rotateX: -86 }, { rotateX: 0, ease: 'power1.out', paused: true }) : null,
    lidEl: lid,
  };
});
/* each panel has its own colours; as the track slides, the background blends from one panel's palette to the next */
const appsSec = document.querySelector('.apps');
const APAL = {
  intro: { b1: '#0b0836', b2: '#1d1270', g1: '#4264d6', g2: '#10ccf9', gx: 26, gy: 40 },
  owner: { b1: '#0a1452', b2: '#2442a8', g1: '#4264d6', g2: '#10ccf9', gx: 70, gy: 46 },
  wh:    { b1: '#03222a', b2: '#0f5566', g1: '#267d95', g2: '#10ccf9', gx: 70, gy: 46 },
  till:  { b1: '#04210f', b2: '#0b5525', g1: '#0baa16', g2: '#f4da07', gx: 70, gy: 46 },
  web:   { b1: '#150a4a', b2: '#123f86', g1: '#10ccf9', g2: '#f4da07', gx: 70, gy: 46 },
};
const panels = [document.querySelector('.app-intro'), ...appEls];
const pals = panels.map(p => APAL[p.dataset.app || 'intro'] || APAL.intro);
let lastPal = '';
function paintApps(x) {
  // a panel keeps its colours while it fills the screen; the blend runs while the next one crosses the right half
  const half = innerWidth / 2;
  let i = 0, t = 0;
  for (let k = 1; k < panels.length; k++) {
    const u = clamp01((half - (panels[k].offsetLeft - track.offsetLeft - x)) / half);
    if (u > 0) { i = k - 1; t = u * u * (3 - 2 * u); }
  }
  const key = i + ':' + t.toFixed(3);
  if (key === lastPal) return; lastPal = key;
  const c = gsap.utils.interpolate(pals[i], pals[i + 1], t);
  for (const k of ['b1', 'b2', 'g1', 'g2']) appsSec.style.setProperty('--' + k, c[k]);
  appsSec.style.setProperty('--gx', c.gx + '%'); appsSec.style.setProperty('--gy', c.gy + '%');
  appsSec.dataset.on = panels[t < .5 ? i : i + 1].dataset.app || 'intro';
}
function syncApps() {
  const vw = innerWidth, x = mapScroll(AP.p * (travel() + holdsTotal()));
  gsap.set(track, { x: -x });
  paintApps(x);
  for (const f of appFx) {
    const left = f.a.offsetLeft - track.offsetLeft - x;
    f.dev.progress(clamp01((vw - left) / (.8 * vw)));
    f.copy.progress(clamp01((.8 * vw - left) / (.5 * vw)));
    if (f.lid) {
      const lp = clamp01((.45 * vw - left) / (.4 * vw));
      f.lid.progress(lp);
      f.lidEl.classList.toggle('powered', lp > .94);
    }
    f.a.classList.toggle('is-live', left < .55 * vw && left + f.a.offsetWidth > .45 * vw);
  }
}
const appsTween = gsap.to(AP, {
  p: 1, ease: 'none', onUpdate: syncApps,
  scrollTrigger: { trigger: '.apps', start: 'top top', end: () => '+=' + (travel() + holdsTotal()), pin: true, scrub: reduce ? true : 1, invalidateOnRefresh: true, onRefresh: syncApps },
});
// clicking a bullet scrolls to its step
holds.forEach((h, k) => h.g.onPick(i => {
  const st = appsTween.scrollTrigger, before = holds.slice(0, k).reduce((t, o) => t + holdLen(o), 0);
  const s = panelX(h.a) + before + holdLen(h) * (i + .55) / h.g.steps;
  const y = st.start + s / (travel() + holdsTotal()) * (st.end - st.start);
  lenis ? lenis.scrollTo(y, { duration: 1.1 }) : scrollTo({ top: y });
}));
// clicking or tabbing to a button inside the strip must not scroll the clipped strip itself (older browsers without overflow:clip)
document.querySelector('.apps')?.addEventListener('scroll', e => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; });
gsap.from(splitWords(document.querySelector('.app-intro h2')), { yPercent: 110, stagger: .06, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.apps', start: 'top 70%' } });

/* the bullets of a guided panel become buttons that jump to their step */
function stepBullets(app) {
  const lis = [...app.querySelectorAll('.app-copy li')];
  let pick = null, active = -2;
  lis.forEach((li, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'gstep'; b.append(...li.childNodes); li.append(b); b.addEventListener('click', () => pick?.(i)); });
  app.classList.add('guided');
  return {
    lis, onPick(fn) { pick = fn; },
    show(on) { // returns true when the active step changed
      if (on === active) return false;
      active = on;
      lis.forEach((li, k) => { li.classList.toggle('on', k === on); li.querySelector('.gstep').setAttribute('aria-current', k === on ? 'step' : 'false'); });
      return true;
    },
  };
}
function box(el, [x0, y0, x1, y1], W, H) { Object.assign(el.style, { left: x0 / W * 100 + "%", top: y0 / H * 100 + "%", width: (x1 - x0) / W * 100 + "%", height: (y1 - y0) / H * 100 + "%" }); }

/* Owner panel: each scroll step lights the toolbar button where that job lives in the real Owner App,
   dims the screen and opens a small live panel acting the bullet out: the dashboard ticking up,
   a new computer being approved, an offer, a purchase order and a dues reminder going out, the week's
   attendance filling in, the GST and bank work getting ready. Ring positions are pixels in the
   1600x899 screenshot (public/screens/owner-home.webp). The numbers are sample data. */
function ownerGuide(app) {
  const scr = app.querySelector('.scr.shot'), img = scr?.querySelector('img');
  if (!img || !app.querySelector('.app-copy li')) return null;
  const W = 1600, Hh = 899;
  const bl = stepBullets(app);
  const inner = document.createElement('div'); inner.className = 'shot-in owner-fx';
  img.replaceWith(inner); inner.append(img);
  const RINGS = [
    [[10, 33, 87, 103], [1446, 869, 1519, 898]],                                       // Home + Live
    [[328, 33, 405, 103], [408, 33, 485, 103]],                                        // Approvals + Branches
    [[249, 33, 326, 103], [645, 33, 722, 103], [725, 33, 802, 103]],                   // Product, Purchase, Customers
    [[487, 33, 564, 103], [566, 33, 643, 103]],                                        // Staff + Attendance
    [[884, 33, 961, 103], [963, 33, 1040, 103], [1446, 52, 1591, 85]],                 // Financials, Reports, GSTIN
  ];
  const days = ['M', 'T', 'W', 'T', 'F', 'S'], staff = ['Anu', 'Rahul', 'Fathima', 'Joseph'];
  const LEAVE = new Set(['1-3', '3-1']);
  const fx = document.createElement('div'); fx.className = 'ofx'; fx.setAttribute('aria-hidden', 'true');
  fx.innerHTML = `<div class="odim"></div>
    <div class="op op-dash" data-step="0"><header><b>All branches · Today</b><span class="op-live">LIVE</span></header>
      <div class="op-kpis"><div><small>Sales</small><b>₹<span data-k="sales">0</span></b></div><div><small>Bills</small><b data-k="bills">0</b></div><div><small>Outlets live</small><b><span data-k="live">0</span>/12</b></div></div>
      <div class="op-bars">${[['Vaikom', .92], ['Kottayam', .74], ['Pala', .58], ['Ettumanoor', .46], ['Warehouse', .3]].map(([n, v]) => `<p><span>${n}</span><i style="--v:${v}"></i></p>`).join('')}</div></div>
    <div class="op op-appr" data-step="1"><header><b>Approvals</b><small>1 waiting</small></header>
      <div class="op-req"><span class="op-pc"></span><div><b>New computer wants to join</b><small>Counter 3 · Vaikom outlet</small></div><em class="op-btn">Approve</em></div>
      <div class="op-tree"><span>Head office</span><span>Vaikom outlet</span><span class="op-leaf">Counter 1</span><span class="op-leaf">Counter 2</span><span class="op-leaf op-new">Counter 3</span></div></div>
    <div class="op op-cat" data-step="2"><header><b>Today's jobs</b></header>
      <p><em class="t1">Offer</em><span>Buy 2 get 1 on biscuits, live in 12 outlets</span></p>
      <p><em class="t2">Purchase</em><span>PO-218 sent to supplier · 40 items</span></p>
      <p><em class="t3">Dues</em><span>Ramesh Stores owes ₹12,400 · reminder sent</span></p></div>
    <div class="op op-staff" data-step="3"><header><b>Attendance · this week</b></header>
      <div class="op-grid"><span></span>${days.map(d => `<small>${d}</small>`).join('')}
      ${staff.map((s, r) => `<span>${s}</span>${days.map((_, c) => `<i data-c="${c}"${LEAVE.has(r + '-' + c) ? ' class="lv"' : ''}></i>`).join('')}`).join('')}</div>
      <p class="op-pay">Payroll ready for 24 staff</p></div>
    <div class="op op-fin" data-step="4"><header><b>GST filing centre</b></header>
      <p><span>GST return · November</span><em data-r="0">Preparing</em></p>
      <p><span>TDS · this quarter</span><em data-r="1">Preparing</em></p>
      <div class="op-bank"><span>Bank reconciliation</span><b><span data-k="bank">0</span> of 150 matched</b><i><s></s></i></div></div>`;
  inner.append(fx);
  RINGS.forEach((rs, i) => rs.forEach(b => { const r = document.createElement('i'); r.className = 'hl'; r.dataset.step = i; box(r, b, W, Hh); fx.append(r); }));
  const boot = document.createElement('div'); boot.className = 'boot'; boot.setAttribute('aria-hidden', 'true'); boot.innerHTML = '<span>RT</span>';
  scr.append(boot);
  const parts = [...fx.querySelectorAll('[data-step]')], k = n => fx.querySelector(`[data-k="${n}"]`);
  const inr = n => Math.round(n).toLocaleString('en-IN');
  const appr = fx.querySelector('.op-appr'), apprBtn = appr.querySelector('.op-btn'), cats = [...fx.querySelectorAll('.op-cat p')];
  const cells = [...fx.querySelectorAll('.op-grid i')], pay = fx.querySelector('.op-pay');
  const fin = [...fx.querySelectorAll('.op-fin em')], bankBar = fx.querySelector('.op-bank s');
  const n = Math.min(RINGS.length, bl.lis.length);
  return {
    steps: n, onPick: bl.onPick,
    set(g) {
      const f = Math.min(n - .001, g * n), i = g <= 0 ? -1 : Math.floor(f), t = clamp01(f - Math.max(0, i));
      if (bl.show(i)) { parts.forEach(p => p.classList.toggle('on', +p.dataset.step === i)); inner.classList.toggle('dim', i >= 0); }
      const e = clamp01(t / .75);
      if (i === 0) { k('sales').textContent = inr(482560 * e); k('bills').textContent = inr(1286 * e); k('live').textContent = Math.round(12 * e); fx.querySelector('.op-dash').style.setProperty('--g', e); }
      if (i === 1) { const ok = t > .45; appr.classList.toggle('ok', ok); apprBtn.textContent = ok ? '✓ Approved' : 'Approve'; }
      if (i === 2) cats.forEach((p, j) => p.classList.toggle('in', t > .08 + j * .22));
      if (i === 3) { const c = Math.floor(e * 6.99); cells.forEach(x => x.classList.toggle('on', +x.dataset.c < c)); pay.classList.toggle('in', t > .8); }
      if (i === 4) { fin.forEach((x, j) => { const r = t > .2 + j * .2; x.textContent = r ? 'Ready to file' : 'Preparing'; x.classList.toggle('ok', r); }); const b = clamp01((t - .3) / .55); k('bank').textContent = Math.round(148 * b); bankBar.style.width = b * 148 / 150 * 100 + '%'; }
    },
  };
}

/* Warehouse panel: each scroll step lights the toolbar button where that job lives in the real
   Warehouse Daddy screen (1920x1032, public/screens/warehouse-home.webp), dims the screen and opens a
   small panel acting the bullet out: a purchase received, put away and counted; a transfer picked and
   delivered; outlet requests answered; labels, an expense, a report and a notification; and a role the
   owner set, with one action it is not allowed. Products, codes and numbers are sample data. */
function whGuide(app) {
  const scr = app.querySelector('.scr.shot'), img = scr?.querySelector('img');
  if (!img || !app.querySelector('.app-copy li')) return null;
  const W = 1920, Hh = 1032;
  const bl = stepBullets(app);
  const inner = document.createElement('div'); inner.className = 'shot-in wh-fx';
  img.replaceWith(inner); inner.append(img);
  const RINGS = [
    [[476, 90, 558, 168], [197, 90, 279, 168]],                        // Purchase entry + Inventory
    [[662, 90, 744, 168]],                                              // Transfer
    [[755, 90, 837, 168]],                                              // Requests
    [[569, 90, 651, 168], [383, 90, 465, 168], [1624, 34, 1666, 74]],   // Expenses, Reports, notifications
    [[1716, 34, 1902, 76], [140, 1003, 324, 1027]],                     // signed-in role, status bar role
  ];
  const ITEMS = [['Basmati rice 5 kg', 40], ['Toor dal 1 kg', 60], ['Sunflower oil 1 L', 48]];
  const STAGES = ['Picked', 'Packed', 'Sent', 'Delivered'];
  const fx = document.createElement('div'); fx.className = 'ofx wfx'; fx.setAttribute('aria-hidden', 'true');
  fx.innerHTML = `<div class="odim"></div>
    <div class="op wp-recv" data-step="0"><header><b>Purchase entry · PE-0412</b><small>Receiving</small></header>
      <div class="wp-rows">${ITEMS.map(([n, q]) => `<p data-q="${q}"><span>${n}</span><b><span>0</span>/${q}</b></p>`).join('')}</div>
      <p class="wp-tag"><span>Put away</span><b>Rack B-04</b></p>
      <p class="wp-tag g"><span>Stock count · Aisle 3</span><b><span data-k="count">0</span> counted · 0 missing</b></p></div>
    <div class="op wp-tr" data-step="1"><header><b>Transfer TR-118</b><small>To Vaikom outlet</small></header>
      <div class="wp-pipe"><s></s><i class="wp-van"></i>${STAGES.map(s => `<span>${s}</span>`).join('')}</div>
      <div class="wp-rows"><p><span>Items</span><b>86</b></p><p><span>Cartons</span><b>6</b></p></div></div>
    <div class="op wp-req" data-step="2"><header><b>Requests from outlets</b><small><span data-k="open">2</span> open</small></header>
      <div class="wp-rq"><div><b>Kottayam 1</b><small>Sugar 1 kg × 24</small></div><em class="op-btn">Send</em></div>
      <div class="wp-rq"><div><b>Pala</b><small>Tea 500 g × 12</small></div><em class="op-btn">Send</em></div></div>
    <div class="op wp-back" data-step="3"><header><b>Back office</b></header>
      <div class="wp-list"><p><em class="t1">Labels</em><span>Printing 24 barcode labels</span></p>
      <div class="wp-labels"><i></i><i></i><i></i><i></i></div>
      <p><em class="t2">Expense</em><span>Loading charges · ₹850 added</span></p>
      <p><em class="t3">Report</em><span>Stock value report is ready</span></p>
      <p><em class="t4">Alert</em><span>New stock request from Ettumanoor</span></p></div></div>
    <div class="op wp-role" data-step="4"><header><b>Your role · Warehouse manager</b><small>Set by the owner</small></header>
      <div class="wp-perm"><p><span>Receive stock</span><em class="y">Allowed</em></p><p><span>Send transfers</span><em class="y">Allowed</em></p>
      <p><span>Answer requests</span><em class="y">Allowed</em></p><p class="wp-x"><span>Change selling prices</span><em class="n">Owner only</em></p></div>
      <p class="wp-note">Not allowed for this role</p></div>`;
  inner.append(fx);
  RINGS.forEach((rs, i) => rs.forEach(b => { const r = document.createElement('i'); r.className = 'hl'; r.dataset.step = i; box(r, b, W, Hh); fx.append(r); }));
  const parts = [...fx.querySelectorAll('[data-step]')], k = n => fx.querySelector(`[data-k="${n}"]`);
  const rows = [...fx.querySelectorAll('.wp-recv .wp-rows p')], tags = [...fx.querySelectorAll('.wp-recv .wp-tag')];
  const pipe = fx.querySelector('.wp-pipe'), stages = [...pipe.querySelectorAll('span')];
  const rqs = [...fx.querySelectorAll('.wp-rq')], back = [...fx.querySelectorAll('.wp-list p')], labels = [...fx.querySelectorAll('.wp-labels i')];
  const deny = fx.querySelector('.wp-x'), note = fx.querySelector('.wp-note');
  const n = Math.min(RINGS.length, bl.lis.length);
  return {
    steps: n, onPick: bl.onPick,
    set(g) {
      const f = Math.min(n - .001, g * n), i = g <= 0 ? -1 : Math.floor(f), t = clamp01(f - Math.max(0, i));
      if (bl.show(i)) { parts.forEach(p => p.classList.toggle('on', +p.dataset.step === i)); inner.classList.toggle('dim', i >= 0); }
      if (i === 0) {
        rows.forEach((r, j) => { const e = clamp01((t - j * .14) / .16), q = +r.dataset.q; r.querySelector('b span').textContent = Math.round(q * e); r.classList.toggle('ok', e >= 1); });
        tags[0].classList.toggle('in', t > .5); tags[1].classList.toggle('in', t > .66);
        k('count').textContent = Math.round(312 * clamp01((t - .66) / .2));
      }
      if (i === 1) { const p = clamp01(t / .8); pipe.style.setProperty('--p', p); stages.forEach((s, j) => s.classList.toggle('on', p >= j / 3 - .001)); }
      if (i === 2) { rqs.forEach((r, j) => { const ok = t > .3 + j * .3; r.classList.toggle('ok', ok); r.querySelector('.op-btn').textContent = ok ? `✓ On TR-${119 + j}` : 'Send'; }); k('open').textContent = rqs.filter(r => !r.classList.contains('ok')).length; }
      if (i === 3) { back.forEach((p, j) => p.classList.toggle('in', t > .05 + j * .18)); labels.forEach((l, j) => l.classList.toggle('in', t > .1 + j * .05)); }
      if (i === 4) { const tried = t > .5; deny.classList.toggle('try', tried); note.classList.toggle('in', tried); }
    },
  };
}

/* Web console panel: a live business tree in the browser that visitors can click (any node opens its
   numbers), plus three scroll steps: the tree loads with the plan overview, a sign-in on a borrowed
   laptop with nothing to install, and one sale showing up on web, desktop and mobile at once.
   All names and numbers are sample data. */
function webGuide(app) {
  const scr = app.querySelector('.browser .scr');
  if (!scr || !app.querySelector('.app-copy li')) return null;
  const bl = stepBullets(app);
  const N = [ // id, label, kind, sales, x/y centre in the 600x300 tree, width, parent
    ['biz', 'Your business', 'Business', 482560, 300, 39, 176, null],
    ['vk', 'Vaikom', 'Branch', 192300, 130, 151, 132, 'biz'],
    ['kt', 'Kottayam', 'Branch', 154820, 300, 151, 132, 'biz'],
    ['wh', 'Warehouse', 'Warehouse', 135440, 470, 151, 132, 'biz'],
    ['vk1', 'Vaikom 1', 'Outlet', 102100, 75, 238, 102, 'vk'],
    ['vk2', 'Vaikom 2', 'Outlet', 90200, 185, 238, 102, 'vk'],
    ['kt1', 'Kottayam 1', 'Outlet', 154820, 300, 238, 102, 'kt'],
    ['pl', 'Pala', 'Outlet', 78640, 415, 238, 102, 'wh'],
    ['et', 'Ettumanoor', 'Outlet', 56800, 525, 238, 102, 'wh'],
  ].map(([id, name, kind, sales, x, y, w, parent], i) => ({ id, name, kind, sales, x, y, w, parent, lvl: parent == null ? 0 : parent === 'biz' ? 1 : 2, i }));
  const byId = Object.fromEntries(N.map(n => [n.id, n]));
  const inr = v => '₹' + Math.round(v).toLocaleString('en-IN');
  const lines = N.filter(n => n.parent).map(n => { const p = byId[n.parent]; const y1 = p.y + 23, y2 = n.y - 23, ym = (y1 + y2) / 2; return `<path data-id="${n.id}" d="M${p.x} ${y1} V${ym} H${n.x} V${y2}"/>`; }).join('');
  scr.querySelector('.tree')?.remove(); scr.querySelector('.rec')?.remove();
  scr.querySelector('.bar b').innerHTML = '<span class="wb-lock"></span><span class="wb-url">RainTech Web Console</span><em class="wb-guest">Guest window</em>';
  const ui = document.createElement('div'); ui.className = 'wcon';
  ui.innerHTML = `
    <div class="wc-load" aria-hidden="true"><span></span>Loading your business…</div>
    <header class="wc-top"><b>Overview</b><span class="wc-plan">Plan · <em>2 branches</em><em>1 warehouse</em><em>5 outlets</em></span><span class="wc-live">LIVE</span></header>
    <div class="wc-tree"><svg viewBox="0 0 600 300" aria-hidden="true"><g>${lines}</g></svg>
      ${N.map(n => `<button type="button" class="wn wn-l${n.lvl}" data-id="${n.id}" style="left:${(n.x - n.w / 2) / 6}%;top:${(n.y - 23) / 3}%;width:${n.w / 6}%"><b>${n.name}</b><span>${inr(n.sales)}</span></button>`).join('')}
      <p class="wc-hint">Click any branch or outlet</p></div>
    <div class="wc-card" aria-live="polite"></div>
    <div class="wc-sign" aria-hidden="true"><div><b>Open your business on any computer</b>
      <p class="ws-r"><span>Nothing to download</span><i></i></p><p class="ws-r"><span>Nothing to install</span><i></i></p>
      <p class="ws-pin"><span>Owner PIN</span><em><i></i><i></i><i></i><i></i></em></p><p class="ws-ok">Signed in</p></div></div>
    <div class="wc-sync" aria-hidden="true"><p class="wc-sale">New sale · Vaikom 2 · ₹1,268</p>
      <div>${['Web console', 'Desktop app', 'Mobile app'].map(d => `<span><small>${d}</small><b>${inr(482560)}</b></span>`).join('')}</div></div>`;
  scr.append(ui);
  const nodes = [...ui.querySelectorAll('.wn')], paths = [...ui.querySelectorAll('.wc-tree path')], card = ui.querySelector('.wc-card');
  let sale = 0, picked = null, userPicked = false;
  const salesOf = n => n.sales + (['vk2', 'vk', 'biz'].includes(n.id) ? sale : 0);
  const path = id => { const out = []; for (let n = byId[id]; n; n = byId[n.parent]) out.push(n.id); return out; };
  function pick(id, byUser) {
    if (byUser) userPicked = true;
    picked = id; const n = byId[id], on = path(id);
    nodes.forEach(b => { b.classList.toggle('sel', b.dataset.id === id); b.classList.toggle('lit', on.includes(b.dataset.id)); b.setAttribute('aria-pressed', String(b.dataset.id === id)); });
    paths.forEach(p => p.classList.toggle('lit', on.includes(p.dataset.id)));
    const kids = N.filter(k => k.parent === id).length, s = salesOf(n);
    card.innerHTML = `<small>${n.kind}</small><b>${n.name}</b><p><span>Sales today</span><em>${inr(s)}</em></p><p><span>Bills</span><em>${Math.round(s / 375).toLocaleString('en-IN')}</em></p>${kids ? `<p><span>${n.id === 'biz' ? 'Branches and warehouse' : 'Outlets'}</span><em>${kids}</em></p>` : '<p><span>Counters online</span><em>2 of 2</em></p>'}`;
    card.classList.add('on');
  }
  nodes.forEach(b => b.addEventListener('click', () => pick(b.dataset.id, true)));
  const amounts = () => { nodes.forEach(b => { b.querySelector('span').textContent = inr(salesOf(byId[b.dataset.id])); }); ui.querySelectorAll('.wc-sync b').forEach(b => { b.textContent = inr(482560 + sale); }); if (picked) pick(picked); };
  const n = bl.lis.length;
  let lastSale = -1;
  return {
    steps: n, onPick: bl.onPick,
    set(g) {
      const f = Math.min(n - .001, g * n), i = g <= 0 ? -1 : Math.floor(f), t = clamp01(f - Math.max(0, i));
      bl.show(i);
      ui.classList.toggle('loaded', i >= 0);
      // step 1: the tree grows level by level, then a branch opens on its own (unless the visitor already clicked one)
      const grow = i < 0 ? 0 : i > 0 ? 1 : clamp01(t / .6);
      nodes.forEach(b => b.classList.toggle('in', grow > [.05, .3, .55][byId[b.dataset.id].lvl]));
      paths.forEach(p => p.classList.toggle('in', grow > [0, .2, .45][byId[p.dataset.id].lvl]));
      ui.querySelector('.wc-top').classList.toggle('in', grow > .1);
      if (i === 0 && t > .45 && !userPicked && picked !== 'vk') pick('vk');
      // step 2: a borrowed laptop, nothing to install, just sign in
      const sign = ui.querySelector('.wc-sign');
      sign.classList.toggle('on', i === 1 && t < .85);
      app.querySelector('.wb-guest').classList.toggle('on', i === 1);
      if (i === 1) {
        sign.querySelectorAll('.ws-r').forEach((r, j) => r.classList.toggle('ok', t > .12 + j * .15));
        sign.querySelectorAll('.ws-pin i').forEach((d, j) => d.classList.toggle('on', t > .45 + j * .06));
        sign.querySelector('.ws-ok').classList.toggle('in', t > .72);
      }
      // step 3: one sale at Vaikom 2 lands on the web, desktop and mobile apps together
      const sync = ui.querySelector('.wc-sync');
      sync.classList.toggle('on', i === 2);
      const s = i === 2 && t > .35 ? 1268 : 0;
      sync.classList.toggle('hit', s > 0);
      ui.querySelector('[data-id="vk2"]').classList.toggle('ping', i === 2 && t > .35 && t < .7);
      if (s !== lastSale) { lastSale = s; sale = s; amounts(); }
    },
  };
}

/* Outlet panel: the screen stays put and the till acts out each bullet on top of the real screenshot
   (1920x1032, public/screens/outlet-home.webp): a search, a UPI QR that turns to paid, the line going
   down and bills queueing, a Z report printing, a PIN sign-in. Each scroll step plays one. */
function tillGuide(app) {
  const scr = app.querySelector('.scr.shot'), img = scr?.querySelector('img');
  if (!img || !app.querySelector('.app-copy li')) return null;
  const W = 1920, Hh = 1032;
  const bl = stepBullets(app);
  const inner = document.createElement('div'); inner.className = 'shot-in till-fx';
  img.replaceWith(inner); inner.append(img);
  const qr = (() => { const r = mulberry32(11); let s = '<svg viewBox="0 0 25 25" shape-rendering="crispEdges" aria-hidden="true">';
    for (let i = 0; i < 25; i++) for (let j = 0; j < 25; j++) { const f = (i < 8 && j < 8) || (i > 16 && j < 8) || (i < 8 && j > 16); if (!f && r() < .5) s += `<rect x="${i}" y="${j}" width="1" height="1" fill="#0b0d2a"/>`; }
    for (const [x, y] of [[0, 0], [18, 0], [0, 18]]) s += `<rect x="${x}" y="${y}" width="7" height="7" fill="#0b0d2a"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#0b0d2a"/>`;
    return s + '</svg>'; })();
  const fx = document.createElement('div'); fx.className = 'tfx'; fx.setAttribute('aria-hidden', 'true');
  fx.innerHTML = `
    <i class="hl tq-ring" data-step="0"></i>
    <div class="tq" data-step="0"><div class="tq-in"><span class="tq-typed">basmati</span><b class="tq-caret"></b></div>
      <p><span>Basmati Rice 5 kg</span><em>₹612</em></p><p><span>Basmati Rice 1 kg</span><em>₹128</em></p><p><span>Basmati Gold 10 kg</span><em>₹1,190</em></p>
      <small>From this till's own copy of the shelf</small></div>
    <div class="tqr" data-step="1"><div class="tqr-pay"><small>Scan to pay with UPI</small><div class="tqr-code">${qr}</div><b>₹1,268</b></div>
      <div class="tqr-ok"><span class="tqr-tick"></span><b>₹1,268 received</b><small>Confirmed by itself, no tapping</small></div></div>
    <div class="toffc" data-step="2"><b class="toffc-h">No internet. Still billing.</b><p><span>Bill 1043</span><em>₹420</em></p><p><span>Bill 1044</span><em>₹1,268</em></p><p><span>Bill 1045</span><em>₹96</em></p><small>Saved on this till, sent when the line is back</small></div>
    <div class="toff" data-step="2"><span class="toff-dot"></span><span class="toff-t">Offline · <b>0</b> bills waiting</span></div>
    <div class="trc" data-step="3"><div class="trc-in"><b>Z REPORT</b><small>Counter 1 · shift closed</small><hr>
      <p><span>Bills</span><span>142</span></p><p><span>Cash</span><span>₹48,210</span></p><p><span>UPI</span><span>₹63,940</span></p><p><span>Credit notes</span><span>2</span></p><hr>
      <p><span>Drawer counted</span><span>✓</span></p></div></div>
    <div class="tpin" data-step="4"><div class="tpin-card"><span class="tpin-av">C1</span><b>Counter 1</b>
      <small class="tpin-key">Key activated · approved by the owner</small><div class="tpin-dots"><i></i><i></i><i></i><i></i></div><small class="tpin-ok">Signed in</small></div></div>`;
  inner.append(fx);
  box(fx.querySelector('.tq-ring'), [1238, 53, 1468, 98], W, Hh);
  const parts = [...fx.querySelectorAll('[data-step]')];
  const typed = fx.querySelector('.tq-typed'), qrBox = fx.querySelector('.tqr'), off = fx.querySelector('.toff'), offN = off.querySelector('b'), offT = off.querySelector('.toff-t');
  const offC = fx.querySelector('.toffc'), offRows = [...offC.querySelectorAll('p')], offH = offC.querySelector('.toffc-h');
  const rc = fx.querySelector('.trc-in'), pin = fx.querySelector('.tpin'), dots = [...pin.querySelectorAll('.tpin-dots i')];
  const n = bl.lis.length;
  return {
    steps: n, onPick: bl.onPick,
    set(g) {
      const f = Math.min(n - .001, g * n), i = g <= 0 ? -1 : Math.floor(f), t = f - Math.max(0, i);
      if (bl.show(i)) parts.forEach(p => p.classList.toggle('on', +p.dataset.step === i));
      inner.classList.toggle('is-off', i === 2 && t < .78);
      if (i === 0) typed.style.setProperty('--n', Math.round(clamp01(t / .5) * 7));
      if (i === 1) qrBox.classList.toggle('paid', t > .5);
      if (i === 2) {
        const back = t >= .78, k = back ? 3 : Math.min(3, Math.floor(t / .2));
        offN.textContent = k; off.classList.toggle('back', back); offC.classList.toggle('back', back);
        offRows.forEach((r, j) => r.classList.toggle('in', j < k));
        offH.textContent = back ? 'Back online. All 3 bills sent.' : 'No internet. Still billing.';
        offT.innerHTML = back ? 'Back online · <b>3</b> bills synced' : `Offline · <b>${k}</b> bill${k === 1 ? '' : 's'} waiting`;
      }
      if (i === 3) rc.style.setProperty('--r', clamp01(t / .7));
      if (i === 4) { const k = Math.floor(clamp01(t / .7) * 4.999); dots.forEach((d, j) => d.classList.toggle('on', j < k)); pin.classList.toggle('in', t > .78); }
    },
  };
}

/* scroll-blended section colours: a .sbg layer behind the section paints from --b1 --b2 --g1 --g2.
   As p goes 0 to 1 the palette steps through the stops, holding each one and blending between them. */
function colourBlend(sec, stops) {
  const bg = document.createElement('div'); bg.className = 'sbg'; bg.setAttribute('aria-hidden', 'true'); sec.prepend(bg);
  let last = '';
  const set = p => {
    const n = stops.length - 1, s = clamp01(p) * n, i = Math.min(n - 1, Math.floor(s));
    let u = clamp01((s - i - .25) / .5); u = u * u * (3 - 2 * u);
    const key = i + ':' + u.toFixed(3); if (key === last) return; last = key;
    const c = gsap.utils.interpolate(stops[i], stops[i + 1], u);
    for (const k in c) sec.style.setProperty('--' + k, c[k]);
  };
  set(0);
  return set;
}

/* ------------------------------------------------------------------ */
/* Payments: a coin travels the UPI flow, safety nets slide in         */
/* ------------------------------------------------------------------ */
{
  const nodes = [...document.querySelectorAll('.pnode')], coinEl = document.querySelector('.pcoin'), ptrack = document.querySelector('.ptrack'), pcap = document.querySelector('.pcap');
  const pay = { p: 0 };
  /* the till and the customer's phone act out each step the coin reaches (scroll), and each safety net
     has a "Try it" button that plays its failure case on the same devices. Sample data: ₹1,268, Bill #1046. */
  const ps = document.querySelector('.ps'), sr = document.querySelector('.ps-sr');
  const tillD = ps.querySelector('.pt-demo'), phoneD = ps.querySelector('.pp-demo'), toastD = ps.querySelector('.t-demo');
  const qrSvg = (() => { const q = qrcode(0, 'L'); q.addData('RainTech demo - sample QR'); q.make(); const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`; return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; })();
  ps.querySelector('.pt-qrimg').innerHTML = qrSvg;
  let step = -1, demo = null;
  const render = i => { step = i; if (demo) return; for (let n = 0; n < 7; n++) ps.classList.toggle('a' + n, n <= i); };
  const I = {
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>', tick: '<path d="M5 12.5l4.5 4.5L19 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    warn: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20a2 2 0 004 0"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>', off: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M3 3l18 18"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M9 21l3-7 3 3v5M7 12l3-4 4 1 2 3"/>', bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>', rupee: '<path d="M6 4h12M6 9h12M9 4c4 0 6 2 6 5s-2 5-6 5H6l8 7"/>',
  };
  const D = (st, ic, b, s = '', extra = '') => `<div class="dm ${st}"><i class="dm-i">${ic === 'spin' ? '<span class="spin"></span>' : `<svg viewBox="0 0 24 24">${I[ic]}</svg>`}</i><b>${b}</b>${s ? `<small>${s}</small>` : ''}${extra}</div>`;
  const T = (st, ic, b, s) => `<i class="${st}"><svg viewBox="0 0 24 24">${I[ic]}</svg></i><span><b>${b}</b>${s}</span>`;
  const DEMOS = [
    { say: 'The QR expired after 10 minutes, so no payment can go through it.', frames: [
      { t: 0, till: `<div class="dm"><div class="dm-qr">${qrSvg}</div><b class="dm-timer">10:00</b><small>This QR is valid for 10 minutes</small></div>`, phone: D('info', 'walk', 'Customer walks away', 'without paying'), count: 2.6 },
      { t: 2.9, till: D('bad', 'x', 'QR closed', 'Start a new one when the customer is ready'), phone: D('bad', 'x', 'This QR has expired', 'No payment can go through it') } ] },
    { say: 'The payment app closed before confirming. The platform checked with Razorpay on its own and marked the bill paid.', frames: [
      { t: 0, till: D('wait', 'clock', 'Waiting for payment', 'Bill #1046 · ₹1,268'), phone: D('info', 'rupee', 'Paying ₹1,268…', 'to Your shop', '<i class="dm-bar"></i>') },
      { t: 1.5, phone: D('dark', 'off', 'App closed', 'before the confirmation came back'), till: D('wait', 'clock', 'No confirmation yet', 'Bill #1046 is still open') },
      { t: 2.9, till: D('info', 'spin', 'Checking with Razorpay…', 'The platform asks on its own') },
      { t: 4.4, till: D('ok', 'tick', 'Paid', 'Confirmed by the check · bill closed'), toast: T('ok', 'bill', 'Bill #1046', 'Marked paid, nobody had to chase it') } ] },
    { say: 'A ₹500 payment arrived without a bill. After 30 minutes it was reported to the owner.', frames: [
      { t: 0, till: D('idle', 'bill', 'No open bill', 'Counter 2 is free'), phone: D('info', 'rupee', 'Paying ₹500', 'to Your shop · no bill') },
      { t: 1.4, phone: D('ok', 'tick', '₹500 paid', 'to Your shop'), till: D('wait', 'warn', 'Not attached to a bill', 'Staff can still attach it'), toast: T('wait', 'rupee', 'Your bank', '₹500 received · no bill attached') },
      { t: 3.0, till: D('wait', 'clock', '30 minutes later…', 'Still not attached'), },
      { t: 4.2, till: D('warn', 'bell', 'Reported to the owner', 'Nothing slips through'), toast: T('warn', 'bell', "Owner's phone", '₹500 not attached to a bill') } ] },
    { say: "A payment message signed for another shop was rejected. Bill #1046 stays open until its own payment arrives.", frames: [
      { t: 0, till: D('wait', 'clock', 'Waiting for payment', 'Bill #1046 · ₹1,268'), phone: D('info', 'rupee', 'Another shop', '₹1,268 paid there, signed with its own secret') },
      { t: 1.6, till: D('bad', 'x', 'Rejected', "Wrong shop secret · this bill stays open"), toast: T('bad', 'lock', 'Not your payment', 'Only your own signed payments close your bills') },
      { t: 3.4, till: D('ok', 'lock', 'Your money stays yours', 'Each business has its own secret') } ] },
  ];
  const nets = [...document.querySelectorAll('.net')], tries = [...document.querySelectorAll('.net-try')];
  const swap = (el, html) => { el.innerHTML = html; if (!reduce) gsap.fromTo(el.firstElementChild, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .3, ease: 'power2.out' }); };
  const stopDemo = () => {
    if (!demo) return;
    demo.tl.kill(); clearTimeout(demo.end); demo = null;
    ps.classList.remove('demo'); toastD.classList.remove('on');
    nets.forEach(n => n.classList.remove('live')); tries.forEach(b => b.setAttribute('aria-pressed', 'false'));
    render(step);
  };
  tries.forEach(btn => btn.addEventListener('click', () => {
    const k = +btn.dataset.demo, d = DEMOS[k];
    stopDemo();
    tillD.innerHTML = phoneD.innerHTML = toastD.innerHTML = ''; toastD.classList.remove('on');
    ps.classList.add('demo'); nets.forEach((n, j) => n.classList.toggle('live', j === k)); btn.setAttribute('aria-pressed', 'true');
    sr.textContent = '';
    const tl = gsap.timeline();
    d.frames.forEach(f => tl.call(() => {
      if (f.till) swap(tillD, f.till);
      if (f.phone) swap(phoneD, f.phone);
      if (f.toast) { toastD.innerHTML = f.toast; toastD.classList.remove('on'); void toastD.offsetWidth; toastD.classList.add('on'); }
      if (f.count) { const el = tillD.querySelector('.dm-timer'), o = { v: 600 }; gsap.to(o, { v: 0, duration: reduce ? 0 : f.count, ease: 'none', onUpdate: () => { const s = Math.round(o.v); el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); } }); }
    }, null, reduce ? f.t * .4 : f.t));
    tl.call(() => { nets[k].classList.add('caught'); sr.textContent = d.say; if (demo) demo.end = setTimeout(stopDemo, 3200); });
    demo = { tl, end: 0 };
  }));
  // the background follows the coin: indigo at the till, blue at the phone, green once paid, teal when the bill closes
  const payBg = colourBlend(document.querySelector('.pay'), [
    { b1: '#0d0840', b2: '#2a1c8f', g1: '#4264d6', g2: '#10ccf9' },
    { b1: '#06143f', b2: '#1a4bb0', g1: '#10ccf9', g2: '#4264d6' },
    { b1: '#03200f', b2: '#0b5a28', g1: '#1ed62b', g2: '#10ccf9' },
    { b1: '#03212a', b2: '#0f5a6b', g1: '#10ccf9', g2: '#f4da07' },
  ]);
  const place = () => {
    const tr = ptrack.getBoundingClientRect();
    const c = nodes.map(n => { const r = n.querySelector('.pi').getBoundingClientRect(); return [r.left + r.width / 2 - tr.left, r.top + r.height / 2 - tr.top]; });
    const f = pay.p * (nodes.length - 1), i = Math.min(nodes.length - 2, Math.floor(f)), t = f - i;
    coinEl.style.transform = `translate(${lerp(c[i][0], c[i + 1][0], t)}px,${lerp(c[i][1], c[i + 1][1], t)}px) rotate(${pay.p * 720}deg)`;
    ptrack.style.setProperty('--p', pay.p);
    let act = 0; nodes.forEach((n, kk) => { const on = kk <= f + .02; if (n.classList.contains('on') !== on) n.classList.toggle('on', on); if (on) act = kk; });
    const b = nodes[act].querySelector('b').textContent; if (pcap.textContent !== b) pcap.textContent = b;
    if (act !== step) render(act);
    payBg(pay.p);
  };
  const ptl = gsap.timeline({ scrollTrigger: { trigger: '.pay', start: 'top top', end: '+=230%', pin: true, scrub: reduce ? false : .6, onRefresh: place, onLeave: stopDemo, onLeaveBack: stopDemo } });
  ptl.from(splitWords(document.querySelector('.pay h2')), { yPercent: 110, stagger: .03, duration: .3, ease: 'power3.out' }, 0)
     .from(['.pay .eyebrow', '.pay .lead'], { y: 20, opacity: 0, duration: .25, stagger: .05 }, .05)
     .from('.pnode', { y: 30, opacity: 0, stagger: .04, duration: .25 }, .1)
     .from('.ps', { x: 60, opacity: 0, duration: .3, ease: 'power2.out' }, .12)
     .to(pay, { p: 1, duration: 1.4, ease: 'none', onUpdate: place }, .4)
     .from('.lane-t', { opacity: 0, y: 20, duration: .2 }, .7)
     .from('.net', { x: 160, opacity: 0, stagger: .12, duration: .5, ease: 'power2.out' }, .75)
     .from('.methods > *', { y: 20, opacity: 0, stagger: .04, duration: .2 }, 1.4)
     .to({}, { duration: .3 });
  place();
}
/* two money flows */
gsap.from(splitWords(document.querySelector('.streams h2')), { yPercent: 110, stagger: .05, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.streams', start: 'top 70%' } });
/* two money flows. Desktop: the cards are pinned while one "money in your business" card cracks in two,
   the halves slide out into Flow 1 and Flow 2, a wall rises between them and each card draws its own road
   with coins that never cross it. Phones and reduced motion: the same pieces, revealed as they scroll in.
   Flow 1 also has a "Customer pays ₹1,268" button: a coin runs the road into the shop's own account,
   and RainTech's total stays at ₹0. */
{
  const sec = document.querySelector('.streams'), wrap = sec.querySelector('.streams-in');
  const s1 = sec.querySelector('.s1'), s2 = sec.querySelector('.s2'), wall = sec.querySelector('.wall');
  const roads = [...sec.querySelectorAll('.road')];
  const showRoads = on => roads.forEach(r => r.classList.toggle('on', on));
  // one indigo while the card is whole; once it splits, your side turns teal then green, RainTech's side stays blue
  const flowBg = colourBlend(sec, [
    { b1: '#120a45', b2: '#120a45', g1: '#4264d6', g2: '#4264d6' },
    { b1: '#052a3c', b2: '#1c1580', g1: '#10ccf9', g2: '#4264d6' },
    { b1: '#03301a', b2: '#1f1890', g1: '#1ed62b', g2: '#6b8cff' },
  ]);
  const mm = gsap.matchMedia();
  mm.add({ big: '(min-width: 821px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)', small: '(max-width: 820px), (max-height: 699px), (prefers-reduced-motion: reduce)' }, ctx => {
    if (ctx.conditions.big) {
      sec.classList.add('split-on');
      const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: () => 'top+=' + (sec.querySelector('h2').offsetTop - 92) + ' top', end: '+=130%', pin: true, scrub: .6, invalidateOnRefresh: true, onUpdate: st => { showRoads(st.progress > .6); flowBg(st.progress); } } });
      tl.fromTo([s1, s2], { x: i => i ? 50 : -50, scale: .94, opacity: 0 }, { x: 0, scale: 1, opacity: 1, duration: .28, ease: 'power2.out' }, .38)
        .fromTo('.one-l', { x: 0, rotate: 0 }, { x: -10, rotate: -1.5, duration: .08, ease: 'power1.out' }, .12)
        .fromTo('.one-r', { x: 0, rotate: 0 }, { x: 10, rotate: 1.5, duration: .08, ease: 'power1.out' }, .12)
        .to('.one-l', { x: () => -wrap.clientWidth * .24, rotate: -4, opacity: 0, duration: .2, ease: 'power1.in' }, .18)
        .to('.one-r', { x: () => wrap.clientWidth * .24, rotate: 4, opacity: 0, duration: .2, ease: 'power1.in' }, .18)
        .fromTo(wall, { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: .25, ease: 'power2.out' }, .55)
        .fromTo('.road-fill', { scaleX: 0 }, { scaleX: 1, duration: .25, stagger: .08, ease: 'none' }, .66)
        .to({}, { duration: .3 });
      return () => { sec.classList.remove('split-on'); showRoads(false); };
    }
    ScrollTrigger.create({ trigger: sec, start: 'top 60%', end: 'bottom 60%', onUpdate: st => flowBg(st.progress), onRefresh: st => flowBg(st.progress) });
    gsap.from(s1, { y: 40, opacity: 0, ease: 'power2.out', scrollTrigger: { trigger: s1, start: 'top 90%', end: 'top 60%', scrub: !reduce } });
    gsap.from(s2, { y: 40, opacity: 0, ease: 'power2.out', scrollTrigger: { trigger: s2, start: 'top 90%', end: 'top 60%', scrub: !reduce } });
    roads.forEach(r => ScrollTrigger.create({ trigger: r, start: 'top 85%', onEnter: () => r.classList.add('on') }));
    gsap.set('.road-fill', { scaleX: 1 });
  });

  // tap to pay
  const go = sec.querySelector('.pay-go'), r1 = sec.querySelector('.r1'), line = r1.querySelector('.road-line');
  const nodes = [...r1.querySelectorAll('.rn')], you = sec.querySelector('.lg-you'), rt = sec.querySelector('.lg-rt');
  let total = 0;
  const inr = v => '₹' + Math.round(v).toLocaleString('en-IN');
  go.addEventListener('click', () => {
    r1.classList.add('on');
    const coin = document.createElement('b'); coin.className = 'pay-coin'; coin.textContent = '₹'; line.append(coin);
    const pos = { p: 0 };
    gsap.to(pos, { p: 1, duration: reduce ? 0 : 1.6, ease: 'power1.inOut',
      onUpdate: () => { coin.style.left = pos.p * 100 + '%'; nodes.forEach((n, i) => { if (pos.p >= i / (nodes.length - 1) - .02 && !n.classList.contains('hit')) { n.classList.add('hit'); setTimeout(() => n.classList.remove('hit'), 700); } }); },
      onComplete: () => {
        coin.remove();
        const from = total; total += 1268;
        gsap.to({ v: from }, { v: total, duration: reduce ? 0 : .6, ease: 'power2.out', onUpdate() { you.textContent = inr(this.targets()[0].v); } });
        you.parentElement.classList.remove('bump'); void you.offsetWidth; you.parentElement.classList.add('bump');
        rt.classList.remove('still'); void rt.offsetWidth; rt.classList.add('still');
        sound.cue('paid');
      } });
  });
}

/* ------------------------------------------------------------------ */
/* Features, industries, footer                                        */
/* ------------------------------------------------------------------ */
gsap.from(splitWords(document.querySelector('.feats-head h2')), { yPercent: 110, stagger: .04, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.feats', start: 'top 65%' } });
gsap.from('.feats-head .eyebrow', { y: 20, opacity: 0, duration: .8, scrollTrigger: { trigger: '.feats', start: 'top 70%' } });
// features: indigo, royal blue, teal, then back to brand indigo with a warm glow as you scroll down the grid
{
  const featBg = colourBlend(document.querySelector('.feats'), [
    { b1: '#120a4a', b2: '#1b1475', g1: '#4264d6', g2: '#10ccf9' },
    { b1: '#0a1452', b2: '#2442a8', g1: '#10ccf9', g2: '#4264d6' },
    { b1: '#03222a', b2: '#0f5566', g1: '#267d95', g2: '#10ccf9' },
    { b1: '#0d0840', b2: '#20136f', g1: '#4264d6', g2: '#f4da07' },
  ]);
  ScrollTrigger.create({ trigger: '.feats', start: 'top 70%', end: 'bottom 30%', onUpdate: st => featBg(st.progress), onRefresh: st => featBg(st.progress) });
}
gsap.to('.feats .ghost', { xPercent: -30, ease: 'none', scrollTrigger: { trigger: '.feats', start: 'top bottom', end: 'bottom top', scrub: true } });
/* features: a bento grid. Each card plays a short loop of what it does while it is on screen
   (all figures are sample data), and a role filter brings the cards that matter most to an owner,
   cashier, store manager or accountant to the front, each with a one-line reason. */
{
  const grid = document.querySelector('.fgrid'), original = [...grid.querySelectorAll('.feat')];
  const inr = v => '₹' + Math.round(v).toLocaleString('en-IN');
  const svg = (d, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24">${d}</svg>`;
  const qrSvg = (() => { const q = qrcode(0, 'L'); q.addData('RainTech demo - sample QR'); q.make(); const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`; return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; })();
  const FX = {
    structure: {
      html: `<div class="x-tree"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path pathLength="1" d="M50 16V33H25V50M50 33H75V50M25 50V67H12V84M25 67H38V84M75 50V67H62V84M75 67H88V84"/></svg><b class="t0" style="left:50%;top:16%">Your business</b><b class="t1" style="left:25%;top:50%">Branch</b><b class="t1" style="left:75%;top:50%">Branch</b><b class="t2" style="left:12%;top:84%">Outlet</b><b class="t2" style="left:38%;top:84%">Outlet</b><b class="t2" style="left:62%;top:84%">Outlet</b><b class="t2" style="left:88%;top:84%">Outlet</b></div>`,
      tl: (tl, $) => tl.fromTo($('path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, ease: 'power1.inOut' }, .2)
        .from($('.t0'), { scale: 0, duration: .4, ease: 'back.out(2)' }, .1)
        .from($('.t1'), { scale: 0, stagger: .15, duration: .4, ease: 'back.out(2)' }, .55)
        .from($('.t2'), { scale: 0, stagger: .12, duration: .35, ease: 'back.out(2)' }, 1.0),
    },
    billing: {
      html: `<div class="x-pos"><div class="x-scan"><i class="x-bc"></i><i class="x-beam"></i><span class="x-sku">8 901234 567890</span></div><div class="x-bill"><ul class="x-lines"><li><span>Basmati rice 5 kg</span><b>₹612</b></li><li><span>Sunflower oil 1 L</span><b>₹128</b></li><li><span>Toor dal 1 kg</span><b>₹168</b></li><li><span>Tea 500 g</span><b>₹240</b></li><li><span>Sugar 1 kg</span><b>₹48</b></li><li><span>Salt 1 kg</span><b>₹28</b></li><li><span>Biscuits</span><b>₹44</b></li></ul><p class="x-tot"><span>Total · 7 items</span><b>₹1,268</b></p><div class="x-split"><i>UPI ₹1,000</i><i>Cash ₹268</i><i class="x-paidc">Paid</i></div></div></div>`,
      tl: (tl, $) => {
        const tot = $('.x-tot b')[0], o = { v: 0 }, run = [612, 740, 908, 1148, 1196, 1224, 1268];
        tl.call(() => { tot.textContent = '₹0'; }, null, .01);
        $('.x-lines li').forEach((li, i) => {
          const t = .3 + i * .55;
          tl.fromTo($('.x-beam'), { y: -24 }, { y: 24, duration: .2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, t)
            .from(li, { x: 16, opacity: 0, duration: .3 }, t + .45)
            .fromTo(o, { v: i ? run[i - 1] : 0 }, { v: run[i], duration: .35, onUpdate: () => { tot.textContent = inr(o.v); } }, t + .45);
        });
        tl.from($('.x-split i'), { y: 8, opacity: 0, stagger: .2, duration: .3 }, 4.4);
      },
    },
    offline: {
      html: `<div class="x-off"><span class="x-net">${svg('<path d="M2 8.8a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M12 19.5h.01"/><path class="x-slash" d="M3 3l18 18"/>')}</span><div class="x-q"><i>Bill #1043</i><i>Bill #1044</i><i>Bill #1045</i></div><span class="x-cloud">${svg('<path d="M7 18h10a4 4 0 000-8 6 6 0 00-11.5 1.5A3.5 3.5 0 007 18z"/>')}<em>✓</em></span></div><p class="x-st"><b class="s-off">No internet · still billing</b><b class="s-on">Back online · 3 bills sent</b></p>`,
      tl: (tl, $) => {
        const net = $('.x-net')[0], chips = $('.x-q i');
        tl.call(() => net.classList.add('up'), null, .01)
          .call(() => net.classList.remove('up'), null, .7)
          .fromTo($('.s-off'), { opacity: 0 }, { opacity: 1, duration: .3 }, .75)
          .from(chips, { y: 10, opacity: 0, stagger: .45, duration: .3 }, 1.0)
          .call(() => net.classList.add('up'), null, 2.9)
          .to($('.s-off'), { opacity: 0, duration: .25 }, 2.9)
          .fromTo($('.s-on'), { opacity: 0 }, { opacity: 1, duration: .3 }, 3.1)
          .to(chips, { x: 60, opacity: 0, stagger: .15, duration: .4, ease: 'power2.in' }, 3.1)
          .fromTo($('.x-cloud em'), { scale: 0 }, { scale: 1, duration: .3, ease: 'back.out(3)' }, 3.8);
      },
    },
    payments: {
      html: `<div class="x-pay"><div class="x-qr paid">${qrSvg}<i class="x-sl"></i></div><div class="x-pp"><span>Scan to pay</span><b>₹1,268</b><em class="x-paid">✓ Paid</em></div></div>`,
      tl: (tl, $) => {
        const qr = $('.x-qr')[0];
        tl.call(() => qr.classList.remove('paid'), null, .01)
          .from(qr, { scale: .8, opacity: 0, duration: .4, ease: 'back.out(2)' }, .05)
          .from($('.x-pp b'), { opacity: 0, y: 6, duration: .3 }, .35)
          .fromTo($('.x-sl'), { top: '4%', opacity: 1 }, { top: '94%', duration: .8, ease: 'sine.inOut', yoyo: true, repeat: 1 }, .6)
          .to($('.x-sl'), { opacity: 0, duration: .2 }, 2.2)
          .call(() => qr.classList.add('paid'), null, 2.3)
          .from($('.x-paid'), { scale: 0, duration: .35, ease: 'back.out(3)' }, 2.3);
      },
    },
    inventory: {
      html: `<div class="x-inv"><p><span>Warehouse</span><i><u style="--w:.56"></u></i><b>560</b></p><p><span>Vaikom</span><i><u style="--w:.42"></u></i><b>420</b></p><p><span>Pala</span><i><u style="--w:.32"></u></i><b>320</b></p><em class="x-mv">Transfer · 240 units to 2 outlets</em></div>`,
      tl: (tl, $) => {
        const a = [.8, .3, .2], z = [.56, .42, .32], bs = $('.x-inv b');
        tl.call(() => bs.forEach((b, i) => { b.textContent = a[i] * 1000; }), null, .01).from($('.x-mv'), { opacity: 0, y: 6, duration: .3 }, .4);
        $('.x-inv u').forEach((u, i) => {
          const o = { v: 0 };
          tl.fromTo(u, { scaleX: a[i] }, { scaleX: z[i], duration: 1.2, ease: 'power2.inOut' }, .9)
            .fromTo(o, { v: a[i] * 1000 }, { v: z[i] * 1000, duration: 1.2, ease: 'power2.inOut', onUpdate: () => { bs[i].textContent = Math.round(o.v); } }, .9);
        });
      },
    },
    purchasing: {
      html: `<div class="x-po"><div class="x-doc"><b>PO-0142</b><span>Supplier · 18 items</span><em class="x-stamp">Billed</em></div><ol><li class="on">Ordered</li><li class="on">Received</li><li class="on">Billed</li></ol></div>`,
      tl: (tl, $) => {
        const lis = $('li');
        tl.call(() => lis.forEach(l => l.classList.remove('on')), null, .01).from($('.x-doc'), { y: -8, opacity: 0, duration: .35 }, .05);
        lis.forEach((l, i) => tl.call(() => l.classList.add('on'), null, .7 + i * .7));
        tl.from($('.x-stamp'), { scale: 2.2, opacity: 0, duration: .3, ease: 'power3.in' }, 2.2);
      },
    },
    customers: {
      html: `<div class="x-cus"><span class="x-av">${svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>')}</span><div class="x-cd"><b>Customer #208</b><span class="x-due">Dues <em>₹0</em></span><i><u></u></i></div><em class="x-clr">✓ Cleared</em></div>`,
      tl: (tl, $) => {
        const em = $('.x-due em')[0], o = { v: 2400 };
        tl.call(() => { em.textContent = inr(2400); }, null, .01)
          .fromTo(o, { v: 2400 }, { v: 0, duration: 1.3, ease: 'power2.inOut', onUpdate: () => { em.textContent = inr(o.v); } }, .9)
          .fromTo($('.x-cd u'), { scaleX: 1 }, { scaleX: 0, duration: 1.3, ease: 'power2.inOut' }, .9)
          .from($('.x-clr'), { scale: 0, duration: .35, ease: 'back.out(3)' }, 2.3);
      },
    },
    tax: {
      html: `<div class="x-tax"><b class="x-b">Bill ₹1,180</b><div class="x-parts"><i>Taxable<b>₹1,000</b></i><i>CGST<b>₹90</b></i><i>SGST<b>₹90</b></i></div><em class="x-file">✓ Ready for the GST return</em></div>`,
      tl: (tl, $) => tl.from($('.x-b'), { scale: .6, opacity: 0, duration: .35, ease: 'back.out(2)' }, .05)
        .from($('.x-parts i'), { y: -22, opacity: 0, scale: .5, stagger: .2, duration: .45, ease: 'back.out(1.6)' }, .7)
        .from($('.x-file'), { opacity: 0, y: 6, duration: .3 }, 1.9),
    },
    staff: {
      html: `<div class="x-att"><div class="x-grid">${Array.from({ length: 28 }, (_, i) => `<i class="${i === 9 || i === 20 ? 'l' : i % 7 === 6 ? 'o' : ''}"></i>`).join('')}</div><div class="x-slip"><b>Payslip</b><span>Ready for 24 staff</span></div></div>`,
      tl: (tl, $) => tl.from($('.x-grid i'), { scale: 0, stagger: .03, duration: .2, ease: 'back.out(2)' }, .1)
        .from($('.x-slip'), { x: 24, opacity: 0, duration: .4 }, 1.1),
    },
    messaging: {
      html: `<div class="x-msg"><p class="m1"><i>SMS</i>Your bill: ₹1,268</p><p class="m2"><i>WhatsApp</i>Weekend offer is live</p><p class="m3"><i>Email</i>Your monthly statement</p><div class="x-wal"><span>Wallet</span><i><u></u></i></div></div>`,
      tl: (tl, $) => tl.from($('.x-msg p'), { scale: .6, opacity: 0, transformOrigin: '0% 50%', stagger: .55, duration: .35, ease: 'back.out(2)' }, .2)
        .fromTo($('.x-wal u'), { scaleX: .9 }, { scaleX: .84, duration: .3 }, .4).to($('.x-wal u'), { scaleX: .78, duration: .3 }, .95).to($('.x-wal u'), { scaleX: .72, duration: .3 }, 1.5),
    },
    reports: {
      html: (() => { const h = [20, 30, 25, 38, 33, 46]; return `<svg class="x-rep" viewBox="0 0 120 56" preserveAspectRatio="none">${h.map((v, i) => `<rect x="${6 + i * 19}" y="${54 - v}" width="12" height="${v}" rx="2"/>`).join('')}<path pathLength="1" d="${h.map((v, i) => `${i ? 'L' : 'M'}${12 + i * 19} ${50 - v}`).join(' ')}"/></svg>`; })(),
      tl: (tl, $) => tl.from($('rect'), { scaleY: 0, transformOrigin: '50% 100%', stagger: .1, duration: .5, ease: 'power2.out' }, .1)
        .fromTo($('path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, ease: 'power1.inOut' }, .7),
    },
    realtime: {
      html: `<div class="x-rt"><i class="x-line"></i><i class="x-dot"></i><span class="x-dv"><b>Till 3</b><span>New sale ₹1,268</span></span><span class="x-dv"><b>Owner</b><span class="x-ow">Today ₹4,83,828</span></span><span class="x-dv"><b>Warehouse</b><span>Stock updated</span></span></div><em class="x-nr">No refresh</em>`,
      tl: (tl, $) => {
        const dv = $('.x-dv'), ow = $('.x-ow')[0], o = { v: 0 };
        tl.call(() => { dv.forEach(d => d.classList.remove('hit')); ow.textContent = 'Today ' + inr(482560); }, null, .01)
          .call(() => dv[0].classList.add('hit'), null, .4)
          .fromTo($('.x-dot'), { left: '12%', opacity: 1 }, { left: '50%', duration: .7, ease: 'power1.inOut' }, .6)
          .call(() => dv[1].classList.add('hit'), null, 1.3)
          .fromTo(o, { v: 482560 }, { v: 483828, duration: .5, onUpdate: () => { ow.textContent = 'Today ' + inr(o.v); } }, 1.3)
          .to($('.x-dot'), { left: '88%', duration: .7, ease: 'power1.inOut' }, 1.35)
          .call(() => dv[2].classList.add('hit'), null, 2.05)
          .to($('.x-dot'), { opacity: 0, duration: .2 }, 2.05);
      },
    },
    security: {
      html: `<div class="x-sec"><div class="x-req"><span>New device</span><b>Counter 3 wants to sign in</b><em class="x-btn ok">Approved ✓</em></div><div class="x-pin"><span>Staff PIN</span><i></i><i></i><i></i><i></i><em class="x-in">Signed in</em></div></div>`,
      tl: (tl, $) => {
        const btn = $('.x-btn')[0];
        tl.call(() => { btn.classList.remove('ok'); btn.textContent = 'Approve'; }, null, .01)
          .from($('.x-req'), { y: -10, opacity: 0, duration: .35 }, .05)
          .to(btn, { scale: .86, duration: .12, yoyo: true, repeat: 1 }, 1.1)
          .call(() => { btn.classList.add('ok'); btn.textContent = 'Approved ✓'; }, null, 1.35)
          .from($('.x-pin i'), { scale: 0, stagger: .18, duration: .25, ease: 'back.out(3)' }, 1.7)
          .from($('.x-in'), { opacity: 0, x: -6, duration: .3 }, 2.6);
      },
    },
    reliability: {
      html: `<div class="x-rel"><p><span>Backup</span><i><u></u></i><b>100%</b></p><p><span>Test mode</span><small>Practise on sample data</small><i class="x-tg on"></i></p><em class="x-ok">✓ Backup done</em></div>`,
      tl: (tl, $) => {
        const pc = $('.x-rel b')[0], tg = $('.x-tg')[0], o = { v: 0 };
        tl.call(() => tg.classList.remove('on'), null, .01)
          .fromTo($('.x-rel u'), { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power1.inOut' }, .2)
          .fromTo(o, { v: 0 }, { v: 100, duration: 1.4, ease: 'power1.inOut', onUpdate: () => { pc.textContent = Math.round(o.v) + '%'; } }, .2)
          .from($('.x-ok'), { opacity: 0, y: 6, duration: .3 }, 1.7)
          .call(() => tg.classList.add('on'), null, 2.3);
      },
    },
    help: {
      html: `<div class="x-help"><span class="x-mic">${svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>')}</span><span class="x-wave">${'<i></i>'.repeat(9)}</span><p class="x-q1">“Show today's sales”</p><p class="x-a1">₹4,82,560 across 5 outlets</p></div>`,
      tl: (tl, $) => tl.fromTo($('.x-wave i'), { scaleY: .3 }, { scaleY: () => gsap.utils.random(.5, 1), duration: .14, stagger: { each: .04, repeat: 7, yoyo: true }, ease: 'sine.inOut' }, .1)
        .from($('.x-q1'), { opacity: 0, y: 6, duration: .3 }, .5)
        .from($('.x-a1'), { opacity: 0, y: 6, duration: .35 }, 1.9),
    },
  };
  original.forEach(card => {
    const f = FX[card.dataset.f];
    const why = document.createElement('p'); why.className = 'why'; card.append(why);
    if (!f) return;
    const fx = document.createElement('div'); fx.className = 'fx'; fx.setAttribute('aria-hidden', 'true'); fx.innerHTML = f.html; card.prepend(fx);
    if (reduce) return;
    const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: .2 });
    tl.fromTo(fx.children, { opacity: 0 }, { opacity: 1, duration: .3 }, 0);
    f.tl(tl, gsap.utils.selector(fx));
    tl.to(fx.children, { opacity: 0, duration: .3 }, tl.duration() + 3);
    ScrollTrigger.create({ trigger: card, start: 'top bottom', end: 'bottom top', onToggle: s => (s.isActive ? tl.play() : tl.pause()) });
  });

  // who are you? the cards for that role come to the front
  const ROLES = {
    owner: { name: 'an owner', why: { structure: 'Set up every branch, outlet and counter', realtime: 'Live updates from every till, no refresh', payments: 'Customer UPI lands in your own account', security: 'Approve every new device', staff: 'Roles, attendance and payroll', reports: 'Sales, stock and money in saved views' } },
    cashier: { name: 'a cashier', why: { billing: 'Scan, search, hold and split bills', offline: 'Keep billing when the internet drops', payments: 'UPI payments confirm by themselves', customers: 'Collect dues and give store credit', security: 'Sign in with your own PIN', help: 'Ask the voice assistant when stuck' } },
    manager: { name: 'a store manager', why: { inventory: 'Transfers, requests, deliveries and counts', purchasing: 'Purchase orders, goods receipts and returns', staff: 'Shifts, attendance and leave', offline: 'Check the exceptions list after an outage', reports: 'Stock and sales reports', messaging: 'Message customers by SMS, WhatsApp or email' } },
    accountant: { name: 'an accountant', why: { tax: 'GST filing centre, TDS and journal vouchers', payments: 'Reconciliation and unattached-payment alerts', purchasing: 'Purchase bills, debit and credit notes', customers: 'Customer ledgers and dues', reports: 'Tax and money reports, with exports', reliability: 'Test mode to practise without touching real data' } },
  };
  const tabs = [...document.querySelectorAll('.roles button')], note = document.querySelector('.roles-note');
  tabs.forEach(b => b.addEventListener('click', () => {
    const R = ROLES[b.dataset.role];
    tabs.forEach(t => t.setAttribute('aria-pressed', String(t === b)));
    const state = Flip.getState(original);
    const lit = R ? Object.keys(R.why).map(k => grid.querySelector(`.feat[data-f="${k}"]`)) : [];
    grid.classList.toggle('filtered', !!R);
    original.forEach(c => { const on = lit.includes(c); c.classList.toggle('for', on); c.querySelector('.why').textContent = on ? R.why[c.dataset.f] : ''; });
    (R ? [...lit, ...original.filter(c => !lit.includes(c))] : original).forEach(c => grid.append(c));
    note.textContent = R ? `${lit.length} features matter most to ${R.name}. They've moved to the front.` : '';
    if (reduce) ScrollTrigger.refresh();
    else Flip.from(state, { duration: .7, ease: 'power3.inOut', stagger: .015, onComplete: () => ScrollTrigger.refresh() });
  }));
}
if (!reduce) {
  gsap.set('.feat', { opacity: 0, y: 70, rotateX: -22 });
  ScrollTrigger.batch('.feat', { start: 'top 90%', once: true, onEnter: els => gsap.to(els, { opacity: 1, y: 0, rotateX: 0, stagger: .09, duration: 1, ease: 'power3.out', overwrite: true }) });
  if (!mobileQ.matches) document.querySelectorAll('.feat').forEach(f => {
    const rx = gsap.quickTo(f, 'rotateX', { duration: .5, ease: 'power3.out' }), ry = gsap.quickTo(f, 'rotateY', { duration: .5, ease: 'power3.out' });
    f.addEventListener('pointermove', e => { const r = f.getBoundingClientRect(); ry(((e.clientX - r.left) / r.width - .5) * 10); rx(-((e.clientY - r.top) / r.height - .5) * 10); });
    f.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
}
const mqRows = gsap.utils.toArray('.mq');
const mqs = mqRows.map((row, i) => { const t = gsap.to(row, { xPercent: -50, repeat: -1, duration: 30 + i * 8, ease: 'none' }); t.totalTime(t.duration() * 1000); return t; });
if (reduce) mqs.forEach(t => t.pause());
else {
  const skewTo = gsap.quickTo('.mq span', 'skewX', { duration: .4, ease: 'power3.out' });
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: st => {
    const v = st.getVelocity(), vel = Math.min(Math.abs(v) / 300, 6);
    mqs.forEach((t, i) => { const d = st.direction * (i ? -1 : 1); gsap.to(t, { timeScale: d * (1 + vel), duration: .25, overwrite: true }); gsap.to(t, { timeScale: d, duration: 1.4, delay: .25 }); });
    skewTo(gsap.utils.clamp(-14, 14, -v / 250)); gsap.delayedCall(.15, () => skewTo(0));
  } });
}
const fw = document.querySelector('.f-word');
fw.innerHTML = [...fw.textContent].map(c => `<span>${c}</span>`).join('');
gsap.from('.f-word span', { yPercent: 100, opacity: 0, stagger: .05, ease: 'power3.out', scrollTrigger: { trigger: 'footer', start: 'top 85%', end: 'bottom bottom', scrub: true } });

/* progress bar, nav colour, magnetic buttons */
gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } });
const navEl = document.querySelector('.nav'), navSecs = [...document.querySelectorAll('[data-nav]')];
gsap.ticker.add(() => {
  const sec = navSecs.find(sc => { const r = sc.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; });
  const m = sec ? sec.dataset.nav : 'paper';
  if (!navEl.classList.contains(m)) { navEl.classList.toggle('ink', m === 'ink'); navEl.classList.toggle('paper', m === 'paper'); }
});
if (!reduce && !mobileQ.matches) document.querySelectorAll('.magnet').forEach(b => {
  const xT = gsap.quickTo(b, 'x', { duration: .5, ease: 'power3.out' }), yT = gsap.quickTo(b, 'y', { duration: .5, ease: 'power3.out' });
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); xT((e.clientX - r.left - r.width / 2) * .3); yT((e.clientY - r.top - r.height / 2) * .4); });
  b.addEventListener('pointerleave', () => { xT(0); yT(0); });
});

ScrollTrigger.sort();
ScrollTrigger.refresh();
}
