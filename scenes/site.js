/* eslint-disable */
// Scroll / WebGL choreography for this page, copied verbatim from retail-daddy-site/index.html.
// The CDN globals (gsap, ScrollTrigger, Lenis, THREE) are now npm imports;
// the code body below is unchanged from the original <script> tags.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import * as THREE from 'three';

export default async function init() {
// Expose the globals exactly as the CDN <script> tags did (some code checks window.Lenis etc.)
Object.assign(window, { gsap, ScrollTrigger, Lenis });

// ---- original classic <script> #1 ----
(function () {
(() => {
  // Shared state read by the WebGL particle scene below.
  window.RD = { p: 0, alpha: 0.9 };
  if (!window.gsap || !window.ScrollTrigger) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  // ---- smooth scrolling
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.09 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    const el = id.length > 1 && document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.6 }) : el.scrollIntoView({ behavior: 'smooth' });
  }));

  // ---- nav: hide on scroll down, show on scroll up
  const nav = document.querySelector('.nav');
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: s => {
      const y = s.scroll();
      nav.classList.toggle('scrolled', y > 40);
      nav.classList.toggle('hidden', s.direction === 1 && y > 300);
    }
  });

  // ---- hero intro + exit
  gsap.from('.hero-title .line > span', { yPercent: 115, duration: 1.3, ease: 'expo.out', stagger: 0.12, delay: 0.15 });
  gsap.from(['.hero .eyebrow', '.hero-sub', '.hero-cta', '.scroll-hint'], { y: 30, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.08, delay: 0.55 });
  gsap.to('.hero-inner', { yPercent: -25, opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // ---- particle story: each step morphs the particles to the next shape
  const steps = gsap.utils.toArray('.step');
  const prog = [0, 0, 0, 0, 0];
  const sync = () => {
    RD.p = prog.reduce((a, b) => a + b, 0);
    RD.alpha = 0.9 - 0.6 * prog[4];
  };
  const track = i => s => { prog[i] = s.progress; sync(); };
  steps.forEach((el, i) => {
    ScrollTrigger.create({ trigger: el, start: 'top 100%', end: 'top 35%', onUpdate: track(i), onToggle: track(i), onRefresh: track(i) });
    gsap.from(el.querySelectorAll('.step-body > *'), { y: 60, opacity: 0, stagger: 0.1, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 75%', end: 'top 30%', scrub: 1 } });
  });
  ScrollTrigger.create({ trigger: '.hscroll', start: 'top 95%', end: 'top 15%', onUpdate: track(4), onToggle: track(4), onRefresh: track(4) });

  // step counter
  const counter = document.querySelector('.step-counter');
  const scNum = counter.querySelector('.sc-current');
  const scBar = counter.querySelector('.sc-bar i');
  ScrollTrigger.create({ trigger: '.steps', start: 'top center', end: 'bottom center',
    toggleClass: { targets: counter, className: 'on' },
    onUpdate: s => gsap.set(scBar, { scaleX: s.progress }) });
  steps.forEach((el, i) => ScrollTrigger.create({ trigger: el, start: 'top center', end: 'bottom center',
    onToggle: s => { if (s.isActive) scNum.textContent = String(i + 1).padStart(2, '0'); } }));

  // ---- horizontal feature scroll (pinned)
  const hTrack = document.querySelector('.hs-track');
  const dist = () => Math.max(0, hTrack.scrollWidth - innerWidth);
  const hTween = gsap.to(hTrack, { x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: '.hscroll', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
      onUpdate: s => gsap.set('.hs-progress i', { scaleX: s.progress }) } });
  gsap.utils.toArray('.card').forEach(card => {
    gsap.from(card, { y: 90, rotate: 5, opacity: 0.2, ease: 'power2.out',
      scrollTrigger: { trigger: card, containerAnimation: hTween, start: 'left 100%', end: 'left 65%', scrub: true } });
    gsap.from(card.querySelector('.card-icon'), { rotate: -90, scale: 0.4, ease: 'back.out(2)',
      scrollTrigger: { trigger: card, containerAnimation: hTween, start: 'left 95%', end: 'left 60%', scrub: true } });
  });

  // ---- live receipt (pinned, scrubbed)
  const subEl = document.querySelector('.r-sub'), cgEl = document.querySelector('.r-cgst'),
        sgEl = document.querySelector('.r-sgst'), roEl = document.querySelector('.r-round'), grEl = document.querySelector('.r-grand');
  const money = n => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bill = { sub: 0 };
  const renderBill = () => {
    const sub = Math.round(bill.sub * 100) / 100;
    const g = Math.round(sub * 2.5) / 100;          // 2.5% each for CGST and SGST
    const raw = sub + 2 * g, total = Math.round(raw), ro = total - raw;
    subEl.textContent = money(sub); cgEl.textContent = money(g); sgEl.textContent = money(g);
    roEl.textContent = (ro < 0 ? '−' : '+') + Math.abs(ro).toFixed(2);
    grEl.textContent = '₹' + total.toLocaleString('en-IN');
  };
  renderBill();
  const points = gsap.utils.toArray('.b-points li');
  gsap.set('.r-paid', { rotate: -10, xPercent: -50 });
  const btl = gsap.timeline({ defaults: { ease: 'none' },
    scrollTrigger: { trigger: '.billing', start: 'top top', end: '+=260%', pin: true, scrub: 0.8 } });
  btl.from('.receipt', { yPercent: 25, rotate: -5, opacity: 0, duration: 1, ease: 'power2.out' })
     .to(points[0], { opacity: 1, duration: 0.3 }, '-=0.3');
  let acc = 0;
  gsap.utils.toArray('.r-items li').forEach(li => {
    acc += +li.dataset.amount;
    btl.from(li, { opacity: 0, x: -24, duration: 0.4, ease: 'power2.out' })
       .to(bill, { sub: acc, duration: 0.4, onUpdate: renderBill }, '<');
  });
  btl.to(points[1], { opacity: 1, duration: 0.3 })
     .from('.r-tax', { opacity: 0.15, stagger: 0.12, duration: 0.3 }, '<')
     .to(points[2], { opacity: 1, duration: 0.3 })
     .fromTo('.r-paid', { opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)' }, '<')
     .to(points[3], { opacity: 1, duration: 0.3 })
     .fromTo('.wa-chip', { opacity: 0, y: 30, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.8)' }, '<')
     .to({}, { duration: 0.6 });

  // ---- manifesto: word-by-word highlight
  const mf = document.querySelector('.mf-text');
  const nodes = [...mf.childNodes];
  mf.textContent = '';
  nodes.forEach(n => {
    const accent = n.nodeType === 1;
    n.textContent.split(/(\s+)/).forEach(part => {
      if (!part) return;
      if (/^\s+$/.test(part)) { mf.append(' '); return; }
      const s = document.createElement('span');
      s.className = 'w' + (accent ? ' w-accent' : '');
      s.textContent = part;
      mf.append(s);
    });
  });
  gsap.to('.mf-text .w', { opacity: 1, stagger: 0.1, ease: 'none',
    scrollTrigger: { trigger: '.manifesto', start: 'top 65%', end: 'bottom 75%', scrub: true } });

  // ---- marquee that speeds up / reverses with scroll velocity
  const mq = gsap.to('.mq-track', { xPercent: -50, repeat: -1, duration: 30, ease: 'none' });
  mq.totalTime(mq.duration() * 1000);
  if (reduce) mq.pause();
  else ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => {
    const v = Math.min(Math.abs(s.getVelocity()) / 350, 6);
    gsap.to(mq, { timeScale: s.direction * (1 + v), duration: 0.25, overwrite: true });
    gsap.to(mq, { timeScale: s.direction, duration: 1.4, delay: 0.25 });
  }});

  // ---- stacking cards
  const sCards = gsap.utils.toArray('.s-card');
  sCards.forEach((c, i) => {
    if (i === sCards.length - 1) return;
    gsap.to(c, { scale: 0.9, opacity: 0.45, ease: 'none',
      scrollTrigger: { trigger: sCards[i + 1], start: 'top bottom', end: 'top 15%', scrub: true } });
  });

  // ---- CTA circle reveal (pinned)
  gsap.timeline({ scrollTrigger: { trigger: '.cta', start: 'top top', end: '+=110%', pin: true, scrub: 0.8 } })
    .fromTo('.cta-circle', { clipPath: 'circle(0% at 50% 62%)' }, { clipPath: 'circle(150% at 50% 62%)', ease: 'power1.in', duration: 1 })
    .from('.cta-content > *', { y: 70, opacity: 0, stagger: 0.12, duration: 0.6, ease: 'power3.out' }, '-=0.45');

  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
}).call(window);

// ---- original <script type="module"> ----
const canvas = document.getElementById('gl');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
} catch (e) { canvas.remove(); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.z = 6;

const COUNT = innerWidth < 820 ? 4500 : 9000;
const SIZE = 200;   // sampling canvas resolution
const SPAN = 3.2;   // shape size in world units

// Deterministic random so shapes look the same every load
const rng = (seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(7);

// Draw a shape on a 2D canvas and sample its filled pixels into 3D points
function sample(draw) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  draw(ctx);
  const d = ctx.getImageData(0, 0, SIZE, SIZE).data, px = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (d[(y * SIZE + x) * 4 + 3] > 128) px.push(x, y);
  const out = new Float32Array(COUNT * 3), n = px.length / 2;
  for (let i = 0; i < COUNT; i++) {
    if (!n) { out.set([(rng() - .5) * 4, (rng() - .5) * 4, (rng() - .5) * 2], i * 3); continue; }
    const k = (rng() * n | 0) * 2;
    out[i * 3]     = ((px[k] + rng()) / SIZE - .5) * SPAN;
    out[i * 3 + 1] = -((px[k + 1] + rng()) / SIZE - .5) * SPAN;
    out[i * 3 + 2] = (rng() - .5) * 0.35;
  }
  return out;
}

const shapes = [
  // 0 — Rupee sign (hero)
  sample(ctx => { ctx.font = '700 190px "Segoe UI", "Noto Sans", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('₹', 100, 108); }),
  // 1 — Barcode (scan)
  sample(ctx => { let x = 26; while (x < 172) { const w = [2, 3, 4, 7][rng() * 4 | 0]; if (rng() > 0.3) ctx.fillRect(x, 40, w, 112); x += w + 3; }
                  ctx.fillRect(26, 160, 146, 4); }),
  // 2 — Receipt (bill)
  sample(ctx => { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(58, 22); ctx.lineTo(142, 22); ctx.lineTo(142, 172);
                  for (let x = 142, up = true; x > 58; x -= 7, up = !up) ctx.lineTo(x - 7, up ? 180 : 172);
                  ctx.closePath(); ctx.stroke();
                  ctx.fillRect(80, 34, 40, 6);
                  for (let y = 54; y < 132; y += 14) { ctx.fillRect(70, y, 26 + rng() * 22, 4); ctx.fillRect(116, y, 16, 4); }
                  ctx.fillRect(70, 146, 62, 7); }),
  // 3 — Rising bar chart (reports)
  sample(ctx => { [38, 60, 50, 88, 118].forEach((h, i) => ctx.fillRect(36 + i * 27, 160 - h, 18, h));
                  ctx.fillRect(28, 163, 148, 4); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath();
                  ctx.moveTo(40, 96); ctx.lineTo(80, 76); ctx.lineTo(110, 86); ctx.lineTo(166, 28); ctx.stroke();
                  ctx.beginPath(); ctx.moveTo(150, 28); ctx.lineTo(168, 26); ctx.lineTo(166, 44); ctx.stroke(); }),
  // 4 — Heart (loyalty)
  sample(ctx => { ctx.beginPath(); ctx.moveTo(100, 166); ctx.bezierCurveTo(26, 118, 16, 62, 58, 44); ctx.bezierCurveTo(80, 35, 96, 48, 100, 60);
                  ctx.bezierCurveTo(104, 48, 120, 35, 142, 44); ctx.bezierCurveTo(184, 62, 174, 118, 100, 166); ctx.fill(); }),
];
// 5 — Ambient dust field (intro start + after the story)
const dust = new Float32Array(COUNT * 3);
for (let i = 0; i < COUNT; i++) dust.set([(rng() - .5) * 16, (rng() - .5) * 9, -5 + rng() * 6], i * 3);
shapes.push(dust);

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(shapes[0].slice(), 3));
shapes.forEach((s, i) => geo.setAttribute('a' + i, new THREE.BufferAttribute(s, 3)));
const rand = new Float32Array(COUNT), dir = new Float32Array(COUNT * 3);
for (let i = 0; i < COUNT; i++) {
  rand[i] = rng();
  const th = rng() * Math.PI * 2, ph = Math.acos(2 * rng() - 1), r = 0.5 + rng();
  dir.set([Math.sin(ph) * Math.cos(th) * r, Math.sin(ph) * Math.sin(th) * r, Math.cos(ph) * r], i * 3);
}
geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));

const uniforms = {
  uP: { value: 0 }, uIntro: { value: reduce ? 1 : 0 }, uTime: { value: 0 }, uAlpha: { value: 0.9 },
  uSize: { value: innerWidth < 820 ? 15 : 18 }, uPR: { value: renderer.getPixelRatio() },
  uC1: { value: new THREE.Color('#ff6b2c') }, uC2: { value: new THREE.Color('#ffc24b') }, uC3: { value: new THREE.Color('#36e2a0') },
};

const material = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    attribute vec3 a0; attribute vec3 a1; attribute vec3 a2; attribute vec3 a3; attribute vec3 a4; attribute vec3 a5;
    attribute float aRand; attribute vec3 aDir;
    uniform float uP, uIntro, uTime, uSize, uPR;
    varying float vRand; varying float vMove;
    float ease(float t){ return t * t * (3.0 - 2.0 * t); }
    float seg(float p, float i){ return ease(clamp((p - i) * 1.4 - aRand * 0.4, 0.0, 1.0)); }
    void main(){
      float ti = ease(clamp(uIntro * 1.4 - aRand * 0.4, 0.0, 1.0));
      vec3 pos = mix(a5, a0, ti);
      float t1 = seg(uP, 0.0), t2 = seg(uP, 1.0), t3 = seg(uP, 2.0), t4 = seg(uP, 3.0), t5 = seg(uP, 4.0);
      pos = mix(pos, a1, t1); pos = mix(pos, a2, t2); pos = mix(pos, a3, t3); pos = mix(pos, a4, t4); pos = mix(pos, a5, t5);
      const float PI = 3.14159265;
      float move = sin(ti * PI) + sin(t1 * PI) + sin(t2 * PI) + sin(t3 * PI) + sin(t4 * PI) + sin(t5 * PI);
      pos += aDir * move * 0.7;
      pos += vec3(sin(uTime * 0.7 + aRand * 40.0), cos(uTime * 0.6 + aRand * 30.0), sin(uTime * 0.5 + aRand * 20.0)) * 0.018;
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uSize * uPR * (0.45 + aRand) * (1.0 + move * 0.5) / -mv.z;
      vRand = aRand; vMove = move;
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 uC1, uC2, uC3; uniform float uAlpha;
    varying float vRand; varying float vMove;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.0, d);
      vec3 col = vRand > 0.93 ? uC3 : mix(uC1, uC2, vRand / 0.93);
      col = mix(col, vec3(1.0), clamp(vMove * 0.25, 0.0, 0.45));
      gl_FragColor = vec4(col, a * uAlpha * 0.85);
    }`,
});

const points = new THREE.Points(geo, material);
points.frustumCulled = false;
const group = new THREE.Group();
group.add(points);
scene.add(group);

let baseX = 0, baseY = 0;
function layout() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const visW = visH * camera.aspect;
  const mobile = w < 820;
  baseX = mobile ? 0 : visW * 0.22;
  baseY = mobile ? visH * 0.2 : 0;
  group.scale.setScalar(mobile ? Math.min(1, visW / 3.8) : 1);
}
layout();
addEventListener('resize', layout);

let mx = 0, my = 0, rx = 0, ry = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });

const clock = new THREE.Clock();
function tick() {
  const t = clock.getElapsedTime();
  const RD = window.RD || { p: 0, alpha: 0.9 };
  if (!reduce) uniforms.uIntro.value = Math.min(Math.max((t - 0.2) / 2.4, 0), 1);
  uniforms.uP.value += (RD.p - uniforms.uP.value) * (reduce ? 1 : 0.09);
  uniforms.uAlpha.value += (RD.alpha - uniforms.uAlpha.value) * 0.08;
  uniforms.uTime.value = t;
  const k = Math.min(Math.max(uniforms.uP.value - 4, 0), 1);
  group.position.x = baseX * (1 - k);
  group.position.y = baseY * (1 - k);
  rx += (my * 0.2 - rx) * 0.05; ry += (mx * 0.35 - ry) * 0.05;
  group.rotation.x = rx;
  group.rotation.y = ry + (reduce ? 0 : Math.sin(t * 0.25) * 0.15);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
}
