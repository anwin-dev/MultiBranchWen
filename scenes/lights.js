/* eslint-disable */
// "87,000+ clients", told with 87,000 lights. One light is one RainTech client.
// Scroll: one shop -> its street -> the whole town -> the lights fly up and spell 87,000+ -> a green light,
// the visitor's shop, lands on the "+".
// Used twice: as a section of the main page (after the demo) and as the whole /clients page.
// root is the .lt block: .lt-stage (sticky, holds the canvas and the counter) and .lt-story (the chapters).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { createLightsSound } from './lightsSound.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CLIENTS = 87000;
const PITCH = 8, BLOCK = 6, PER_SIDE = 6;        // town grid: street pitch, block size, shops per block side
const TEXT_W = 360, TEXT_Y = 112, TEXT_Z = -150;  // where "87,000+" hangs in the sky, in world units

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
const lerp = THREE.MathUtils.lerp;

export async function mountLights({ root, sound = null, onProgress = null }) {
  gsap.registerPlugin(ScrollTrigger);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = root.querySelector('.lt-stage'), story = root.querySelector('.lt-story');
  const canvas = root.querySelector('.lt-canvas');
  const hud = root.querySelector('.cl-hud'), hudN = hud.querySelector('b'), hudL = hud.querySelector('span');
  const sections = [...root.querySelectorAll('.cl-ch')];

  // text panels fade in as they reach the middle of the screen
  const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('on', e.isIntersecting)), { rootMargin: '-46% 0px -46% 0px' });
  sections.forEach(s => io.observe(s));

  let renderer = null;
  if (!reduce) { try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch {} }
  if (!renderer) { root.classList.add('no3d'); sections.forEach(s => s.classList.add('on')); return; }

  const PR = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(PR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .05, 6000);
  scene.fog = new THREE.FogExp2(0x07061f, .0011);

  /* ---------- the town: one light per client, nearest first ---------- */
  const rnd = mulberry32(87);
  const cand = [];
  const R = 50;
  for (let bx = -R; bx < R; bx++) for (let bz = -R; bz < R; bz++) {
    if (rnd() < .07) continue;                                   // a park or an empty plot
    const cx = bx * PITCH + PITCH / 2, cz = bz * PITCH + PITCH / 2, th = Math.atan2(cz, cx);
    // an uneven town edge, so it grows like a real place rather than a square
    const bend = 1 + .22 * Math.sin(3 * th + 1.3) + .12 * Math.sin(7 * th + .4) + (rnd() - .5) * .25;
    const bd = Math.hypot(cx, cz) * bend;
    const x0 = bx * PITCH + 1, z0 = bz * PITCH + 1;
    for (let s = 0; s < 4; s++) for (let k = 0; k < PER_SIDE; k++) {
      if (rnd() < .06) continue;                                 // a gap between shops
      const t = (k + .5) / PER_SIDE * BLOCK;
      let x, z;
      if (s === 0) { x = x0 + t; z = z0 + BLOCK + .15; } else if (s === 1) { x = x0 + t; z = z0 - .15; }
      else if (s === 2) { x = x0 - .15; z = z0 + t; } else { x = x0 + BLOCK + .15; z = z0 + t; }
      cand.push({ x, y: .25 + rnd() * .4, z, s, d: bd + rnd() * 2.5 });
    }
  }
  cand.sort((a, b) => a.d - b.d);
  const shops = cand.slice(0, CLIENTS);
  const first = shops.find(p => p.s === 0) || shops[0];          // the opening shop faces the camera
  shops.splice(shops.indexOf(first), 1); shops.unshift(first);
  const ox = first.x, oz = first.z;
  const radiusAt = new Float32Array(CLIENTS);                     // how far the town reaches once i shops are lit
  let far = 0;
  shops.forEach((p, i) => { p.x -= ox; p.z -= oz; far = Math.max(far, Math.hypot(p.x, p.z)); radiusAt[i] = far; });

  /* ---------- "87,000+" in lights ---------- */
  try { await Promise.race([document.fonts.load('800 400px "Plus Jakarta Sans"'), new Promise(r => setTimeout(r, 2500))]); } catch {}
  const TW = 2400, TH = 620, tc = document.createElement('canvas'); tc.width = TW; tc.height = TH;
  const tx = tc.getContext('2d', { willReadFrequently: true });
  const label = '87,000+';
  let fs = 480; tx.font = `800 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const fit = TW * .95 / tx.measureText(label).width; if (fit < 1) { fs *= fit; tx.font = `800 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`; }
  tx.fillStyle = '#fff'; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText(label, TW / 2, TH / 2);
  const lw = tx.measureText(label).width, pw = tx.measureText('+').width;
  const px = []; { const d = tx.getImageData(0, 0, TW, TH).data; for (let j = 0; j < TH; j += 2) for (let i = 0; i < TW; i += 2) if (d[(j * TW + i) * 4 + 3] > 140) px.push(i, j); }
  const S2W = TEXT_W / TW;
  const plusAt = new THREE.Vector3((TW / 2 + lw / 2 - pw / 2 - TW / 2) * S2W, TEXT_Y, TEXT_Z + 2);
  const textPts = [];
  for (let k = 0; k < CLIENTS; k++) {
    const m = (rnd() * px.length / 2 | 0) * 2;
    textPts.push([(px[m] + rnd() * 2 - TW / 2) * S2W, TEXT_Y + (TH / 2 - px[m + 1] - rnd() * 2) * S2W, TEXT_Z + (rnd() - .5) * 4]);
  }
  // pair town and number left-to-right, so the lights stream up in one sweep instead of crossing
  const byX = shops.map((p, i) => i).sort((a, b) => shops[a].x - shops[b].x);
  textPts.sort((a, b) => a[0] - b[0]);

  /* ---------- the points ---------- */
  const pos = new Float32Array(CLIENTS * 3), txt = new Float32Array(CLIENTS * 3), dat = new Float32Array(CLIENTS * 4), col = new Float32Array(CLIENTS * 3);
  const PAL = [[1, .86, .62], [1, .86, .62], [1, .93, .8], [.06, .8, .98], [.96, .85, .03], [.26, .39, .84], [1, .7, .45]];
  shops.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    const c = PAL[rnd() * PAL.length | 0]; col.set(c, i * 3);
    dat.set([i, rnd(), .55 + rnd() * .7, 10 + rnd() * 45], i * 4);
  });
  byX.forEach((i, k) => txt.set(textPts[k], i * 3));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aText', new THREE.BufferAttribute(txt, 3));
  geo.setAttribute('aData', new THREE.BufferAttribute(dat, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 60, 0), 1200);
  const U = { uCount: { value: 1 }, uForm: { value: 0 }, uTime: { value: 0 }, uPR: { value: PR }, uScale: { value: 600 }, uFirst: { value: 1 }, uDim: { value: 1 } };
  const pointsMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `
      attribute vec3 aText; attribute vec4 aData;
      uniform float uCount, uForm, uTime, uPR, uScale, uFirst, uDim;
      varying vec3 vCol; varying float vA, vSoft;
      void main() {
        float on = clamp(uCount - aData.x, 0., 1.);
        if (aData.x < .5) on *= 1. - uFirst;                       // the opening shop's own window does the glowing
        float t = clamp(uForm * 1.75 - aData.y * .75, 0., 1.);
        float e = t * t * (3. - 2. * t);
        vec3 p = mix(position, aText, e);
        p.y += sin(e * 3.14159) * aData.w;                         // an arc, like a firefly
        p.x += sin(e * 3.14159) * sin(aData.y * 40.) * 12.;
        float tw = .82 + .18 * sin(uTime * (1.5 + aData.y * 3.) + aData.y * 50.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float sz = aData.z * uScale / -mv.z * mix(1., .55, e);
        float ps = clamp(sz, 1.8, 30.) * uPR;
        gl_PointSize = on > 0. ? ps : 0.;
        vSoft = clamp((ps - 3.) / 9., 0., 1.);
        vec3 grad = mix(vec3(.06, .8, .98), vec3(1., .95, .82), smoothstep(-170., 170., aText.x));
        vCol = mix(color, grad, e * .8);
        vA = on * tw * clamp(sz / 1.6, .55, 1.) * mix(1., .34 * uDim, e);   // the number packs lights tight, so each one dims
      }`,
    fragmentShader: `
      varying vec3 vCol; varying float vA, vSoft;
      void main() {
        float d = length(gl_PointCoord - .5);
        // tiny far-off lights keep a solid core; big close ones get a soft glow
        float a = mix(1. - smoothstep(.3, .5, d), pow(smoothstep(.5, 0., d), 2.), vSoft);
        gl_FragColor = vec4(vCol * a * vA * 1.6, 1.);
      }`,
  });
  const lights = new THREE.Points(geo, pointsMat); lights.frustumCulled = false; scene.add(lights);

  /* ---------- the streets under the lights ---------- */
  const groundU = { uR: { value: 4 }, uFade: { value: 1 }, uOff: { value: new THREE.Vector2(ox, oz) } };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
    uniforms: groundU, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uR, uFade; uniform vec2 uOff; varying vec2 vW;
      void main(){
        vec2 g = mod(vW + uOff, ${PITCH.toFixed(1)});
        float road = 1. - step(1., g.x) * step(g.x, ${(PITCH - 1).toFixed(1)}) * step(1., g.y) * step(g.y, ${(PITCH - 1).toFixed(1)});
        float r = length(vW);
        float near = smoothstep(uR * 1.12 + 6., uR * .85, r);
        vec3 c = mix(vec3(.002, .002, .008), vec3(.006, .008, .03), road);
        gl_FragColor = vec4(c, near * uFade * (.7 + road * .3));
      }`,
  }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  /* ---------- the opening shop ---------- */
  const shop = new THREE.Group(); scene.add(shop);
  {
    const wall = new THREE.MeshStandardMaterial({ color: 0x8e97bd, roughness: .85 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x2c4155, roughness: .6 });
    const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); shop.add(o); return o; };
    add(new THREE.BoxGeometry(.92, .62, .8), wall, 0, .31, -.42);
    add(new THREE.BoxGeometry(1.0, .06, .9), trim, 0, .65, -.42);
    add(new THREE.PlaneGeometry(.64, .3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .83, .58).multiplyScalar(.85), toneMapped: false }), 0, .26, -.015);
    add(new THREE.PlaneGeometry(.5, .07), new THREE.MeshBasicMaterial({ color: new THREE.Color(.06, .8, .98).multiplyScalar(1.5), toneMapped: false }), 0, .55, -.012);
    const sc = document.createElement('canvas'); sc.width = 128; sc.height = 16; const sx = sc.getContext('2d');
    for (let i = 0; i < 8; i++) { sx.fillStyle = i % 2 ? '#ffffff' : '#4264D6'; sx.fillRect(i * 16, 0, 16, 16); }
    const awTex = new THREE.CanvasTexture(sc); awTex.colorSpace = THREE.SRGBColorSpace;
    const aw = add(new THREE.PlaneGeometry(.86, .2), new THREE.MeshStandardMaterial({ map: awTex, side: THREE.DoubleSide, roughness: .7 }), 0, .46, .06);
    aw.rotation.x = -1.0;
    add(new THREE.BoxGeometry(.3, .12, .14), trim, .22, .06, .08);                 // a crate of stock at the door
    const pad = add(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ color: 0x181d4a, roughness: 1 }), 0, .002, .1);
    pad.rotation.x = -Math.PI / 2;
    const warm = new THREE.PointLight(0xffc98a, 1.1, 3, 1.6); warm.position.set(0, .3, .35); shop.add(warm);
  }
  shop.position.set(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0x9fb2ff, 0x0b0930, .45));
  const moon = new THREE.DirectionalLight(0xbfd0ff, .35); moon.position.set(-3, 6, 4); scene.add(moon);

  /* ---------- your shop: one more light ---------- */
  const youMat = new THREE.SpriteMaterial({ color: new THREE.Color(.12, .84, .17).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); youMat.map = new THREE.CanvasTexture(c);
  }
  const you = new THREE.Sprite(youMat); you.visible = false; scene.add(you);
  const youCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(30, 2, 170), new THREE.Vector3(60, 160, 60), plusAt);

  /* ---------- post ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .9, .5, .62);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  /* ---------- scroll ---------- */
  const S = { logn: 0, tilt: 0, form: 0, you: 0, shift: 1, end: 0 };
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  tl.to(S, { logn: Math.log(320), duration: 1.3, ease: 'power1.in' }, .75)
    .to(S, { tilt: .42, duration: 1.3, ease: 'power1.inOut' }, .75)
    .to(S, { logn: Math.log(CLIENTS), duration: 1.4 }, 2.1)
    .to(S, { tilt: 1, duration: 1.4, ease: 'power1.inOut' }, 2.1)
    .to(S, { form: 1, shift: 0, duration: 1.2, ease: 'power1.inOut' }, 3.55)
    .to(S, { you: 1, duration: .8, ease: 'power1.inOut' }, 4.55)
    .to(S, { end: 1, duration: .6, ease: 'power1.inOut' }, 4.5)
    .to({}, { duration: .15 }, 5.35);
  ScrollTrigger.create({ trigger: story, start: 'top top', end: 'bottom bottom', scrub: true, animation: tl, onUpdate: st => onProgress?.(st.progress) });
  // draw only while the section is on screen
  let visible = false;
  ScrollTrigger.create({ trigger: root, start: 'top bottom', end: 'bottom top', onToggle: st => { visible = st.isActive; } });
  const audio = sound ? createLightsSound(sound) : null;

  /* ---------- camera ---------- */
  const FACE = Math.atan2(0, 1);                                   // the opening shop faces +z
  const cPos = new THREE.Vector3(), cLook = new THREE.Vector3(), tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
  let W = 0, H = 0, wide = true;
  function resize() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight; wide = W > 820;
    renderer.setSize(W, H, false); composer.setSize(W, H);
    bloom.resolution.set(W / 2, H / 2);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    U.uScale.value = H * .55;
  }
  resize(); addEventListener('resize', resize);

  const clock = new THREE.Clock(); let time = 0, lastHud = '';
  function frame() {
    const dt = Math.min(clock.getDelta(), .1); time += dt;
    if (!visible) { audio?.update({ n: Math.exp(S.logn), form: S.form, you: S.you, visible }); requestAnimationFrame(frame); return; }
    const n = Math.min(CLIENTS, Math.exp(S.logn));
    const form = smooth(clamp01(S.form)), portrait = Math.max(1, 1.15 / camera.aspect);

    U.uCount.value = n; U.uForm.value = S.form; U.uTime.value = time;
    const modelK = 1 - smooth(clamp01((n - 2) / 22));
    U.uFirst.value = modelK;
    shop.visible = modelK > .002; shop.scale.setScalar(Math.max(.001, modelK));
    groundU.uR.value = Math.max(3, radiusAt[Math.max(0, Math.ceil(n) - 1)]); groundU.uFade.value = 1 - form;

    // over the town: distance grows with the square root of the shops lit, so the town always fills the view
    const d = (2.5 + 1.2 * Math.sqrt(n)) * portrait;
    const el = lerp(.2, .8, smooth(clamp01(S.tilt)));
    const az = lerp(FACE + .35, .2, smooth(clamp01(S.tilt))) + Math.sin(time * .12) * .05;
    cPos.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d + .25, Math.cos(az) * Math.cos(el) * d);
    cLook.set(0, lerp(.32, 0, clamp01(S.tilt * 2)), 0);
    // facing the number in the sky
    const fov = THREE.MathUtils.degToRad(camera.fov), half = TEXT_W * .6;
    const dText = Math.max(half / Math.tan(fov / 2) / camera.aspect, 70 / Math.tan(fov / 2));
    tLook.set(0, TEXT_Y + (wide ? -6 : 0), TEXT_Z);
    // last chapter: make room for the call to action (number to the right on wide screens, up on phones)
    const end = smooth(clamp01(S.end)), dEnd = dText * (1 + (wide ? .5 : .15) * end), pan = wide ? 0 : end * dEnd * Math.tan(fov / 2) * .42;
    tLook.y -= pan;
    // the smaller the number sits on screen, the tighter its lights pack: dim each one to match
    const numW = W * TEXT_W * .95 / (2 * dEnd * Math.tan(fov / 2) * camera.aspect);
    U.uDim.value = Math.min(1, Math.max(.4, Math.pow(numW / 1150, 1.3)));
    bloom.strength = lerp(.9, .5 + .4 * U.uDim.value, form);
    tPos.set(Math.sin(time * .15) * 6 * (1 - S.you), TEXT_Y + 8 - pan, TEXT_Z + dEnd);
    camera.position.lerpVectors(cPos, tPos, form);
    cLook.lerp(tLook, form);
    camera.lookAt(cLook);
    // keep the scene clear of the text column on wide screens
    const sh = wide ? S.shift * .14 + end * .2 : 0;
    // on phones the copy sits low, so the town rides in the top half instead
    const up = wide ? 0 : .2 * (1 - form) * smooth(clamp01(S.logn / 2));
    if (sh > .001 || up > .001) camera.setViewOffset(W, H, -W * sh, H * up, W, H); else camera.clearViewOffset();

    // your shop's light
    you.visible = S.you > .001;
    if (you.visible) {
      const e = smooth(clamp01(S.you)); youCurve.getPoint(e, you.position);
      const pulse = 1 + .25 * Math.sin(time * 5);
      you.scale.setScalar((e > .98 ? 34 * pulse : 10 + 24 * e) * (1 + .5 * (1 - form)));
    }

    // the counter
    const shown = Math.round(n), txtN = shown.toLocaleString('en-IN');
    if (txtN !== lastHud) { lastHud = txtN; hudN.textContent = txtN; hudL.textContent = shown === 1 ? 'client' : 'clients'; }
    hud.style.opacity = String(clamp01(1 - S.form * 3));
    const formed = S.form > .6; if (formed !== root.classList.contains('formed')) root.classList.toggle('formed', formed);

    audio?.update({ n, form: S.form, you: S.you, visible });
    if (visible) composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__cl = { S, tl, camera, scene, renderer, get visible() { return visible; } };
}
