/* eslint-disable */
// Festival night: string lights on every shop, a pookalam or rangoli at the first outlet, lanterns,
// diyas, a Christmas tree and fireworks over the skyline. Nothing here is visible until set(kind) is called.
import * as THREE from 'three';

export const FESTS = {
  onam: {
    name: 'Onam', greet: 'Happy Onam · ഓണാശംസകൾ',
    bulbs: [0xffc21a, 0xff8a1a, 0xfff0a0, 0xffd84a], fw: .22, fwCols: [0xffc21a, 0xff8a1a, 0xffffff],
    ground: 'pookalam', lantern: null, diya: false, tree: false, pattas: 22,
  },
  diwali: {
    name: 'Diwali', greet: 'Happy Diwali · शुभ दीपावली',
    bulbs: [0xffb02e, 0xff6a1f, 0xffe27a, 0xff3d7f], fw: .75, fwCols: [0xffb02e, 0xff3d7f, 0x9b6bff, 0x3fd2ff, 0x7dff6a],
    ground: 'rangoli', lantern: 'kandil', diya: true, tree: false, pattas: 11,
  },
  christmas: {
    name: 'Christmas', greet: 'Merry Christmas',
    bulbs: [0xff2a3a, 0x29e04a, 0xfff4d6, 0xffd23a], fw: .16, fwCols: [0xff2a3a, 0x29e04a, 0xffffff],
    ground: null, lantern: 'star', diya: false, tree: true,
  },
  newyear: {
    name: 'New Year', greet: 'Happy New Year',
    bulbs: [0xffd54a, 0x10ccf9, 0xff4fd8, 0xfff4d6], fw: .95, fwCols: [0xffd54a, 0x10ccf9, 0xff4fd8, 0xffffff, 0x7dff6a],
    ground: null, lantern: null, diya: false, tree: false, pattas: 9,
  },
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- shaders ---------- */
const BULB_VS = /* glsl */`
  attribute float aSeed;
  uniform float uTime, uScale, uSize, uTw;
  uniform vec3 uC0, uC1, uC2, uC3;
  varying vec3 vCol; varying float vB;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    float ci = mod(floor(aSeed * 97.), 4.);
    vCol = ci < .5 ? uC0 : ci < 1.5 ? uC1 : ci < 2.5 ? uC2 : uC3;
    vB = mix(1., .45 + .55 * (.5 + .5 * sin(uTime * 2.4 + aSeed * 41.)), uTw);
    gl_PointSize = clamp(uSize * uScale / -mv.z, 2.6, 22.);
  }`;
const BULB_FS = /* glsl */`
  varying vec3 vCol; varying float vB;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard;
    float a = smoothstep(1., .1, r), core = smoothstep(.3, 0., r);
    gl_FragColor = vec4(vCol * (1.6 + core * 2.4) * vB, a);
  }`;
const FLAME_VS = /* glsl */`
  attribute float aSeed;
  uniform float uTime, uScale, uTw;
  varying float vB;
  void main() {
    vec3 p = position; p.y += .015 * sin(uTime * 9. + aSeed * 30.) * uTw;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    vB = mix(1., .75 + .25 * sin(uTime * 13. + aSeed * 17.), uTw);
    gl_PointSize = clamp(.075 * uScale / -mv.z, 1.5, 18.);
  }`;
const FLAME_FS = /* glsl */`
  varying float vB;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.; p.y *= .7; float r = dot(p, p); if (r > 1.) discard;
    vec3 c = mix(vec3(1., .42, .08), vec3(1., .93, .6), smoothstep(.6, 0., r));
    gl_FragColor = vec4(c * 2.4 * vB, smoothstep(1., .2, r));
  }`;
const FW_MAX = 12, FW_SEG = 4, FW_RISE = 1.25;
/* Fireworks are drawn like a long-exposure photo: every spark is a thin glowing streak (a short line
   that follows its own fall) with a bright head, and each burst leaves a slow cloud of smoke.
   Burst types: 0 peony, 1 chrysanthemum, 2 gold willow, 3 ring, 4 glitter, 5 palm. */
const FW_COMMON = /* glsl */`
  attribute vec3 aDir; attribute float aB, aR, aS, aI;
  uniform vec4 uO[${FW_MAX}]; uniform vec3 uC[${FW_MAX}]; uniform vec3 uD[${FW_MAX}]; uniform float uT[${FW_MAX}];
  uniform float uTime, uScale;
  varying vec3 vCol; varying float vA;
  vec3 fib(float i, float n) { float y = 1. - (i + .5) / n * 1.25; float r = sqrt(max(0., 1. - y * y)); float a = i * 2.39996; return vec3(cos(a) * r, y, sin(a) * r); }
  /* position of a spark te seconds after the burst: air drag slows it, gravity pulls it to a gentle terminal fall */
  vec3 sparkAt(vec3 o, vec3 d, float s, float drag, float grav, float te) {
    te = max(te, 0.);
    vec3 p = o + d * s * (1. - exp(-drag * te)) / drag;
    p.y -= grav / .8 * (te - (1. - exp(-.8 * te)) / .8);
    return p;
  }
  void spark(out vec3 p, out float a, out vec3 col) {
    int b = int(aB); vec4 o = uO[b]; float type = uT[b];
    float t = uTime - o.w; p = o.xyz; a = 0.; col = uC[b];
    if (t <= 0.) return;
    if (t < ${FW_RISE.toFixed(2)}) {            /* the rocket: one spark per shell climbs with a short fiery tail */
      if (aI > 0.) return;
      float rt = max(0., t - aS * .22), e = rt / ${FW_RISE.toFixed(2)}; e = 1. - (1. - e) * (1. - e);
      p = vec3(o.x + sin(rt * 9. + o.w) * .15, mix(o.y - 30., o.y, e), o.z);
      a = (1. - aS) * .9; col = vec3(1., .72, .38);
      return;
    }
    float spd = 11., drag = 1.6, grav = 1.6, life = 2.3, trail = .32;
    if (type == 1.) { trail = .75; life = 2.6; }
    else if (type == 2.) { spd = 9.; drag = 1.05; grav = 3.2; life = 4.2; trail = 1.5; }
    else if (type == 3.) { spd = 12.5; trail = .28; }
    else if (type == 4.) { trail = .22; life = 2.7; }
    else if (type == 5.) { spd = 14.; drag = 1.25; grav = 2.6; life = 3.1; trail = 1.1; }
    vec3 d = aDir;
    if (type == 3.) { vec3 n = normalize(vec3(sin(o.w * 3.1), 1.6, cos(o.w * 2.3))); d = normalize(d - n * dot(d, n)); }
    if (type == 5.) d = normalize(fib(mod(aI, 9.), 9.) + aDir * .07);
    float sp = spd * ((type == 0. || type == 3.) ? (.93 + aR * .14) : (.55 + aR * .55));
    float te = t - ${FW_RISE.toFixed(2)};
    if (te > life) return;
    float ts = max(0., te - trail * aS);
    p = sparkAt(o.xyz, d, sp, drag, grav, ts);
    float lf = 1. - te / life;
    a = pow(lf, .9) * pow(1. - aS, 1.6) * smoothstep(0., .05, te);
    col = mix(uD[b], uC[b], smoothstep(.05, .5, te));
    if (type == 2. || type == 5.) col = mix(vec3(1., .82, .5), vec3(1., .48, .14), smoothstep(0., life * .8, te));
    col = mix(col, vec3(1., .96, .9), smoothstep(.12, 0., te) * .7);
    col *= mix(1., .55, aS);                               /* the tail of a streak burns cooler */
    if (type == 4. && te > life * .45) { col = vec3(1., .94, .82); a *= step(.7, fract(sin(aR * 91.7 + floor(te * 22.) * 7.3) * 43758.5)) * 1.6; }
    else if (te > life * .75) a *= .55 + .45 * step(0., sin(te * 40. + aR * 70.));
  }`;
const FW_LINE_VS = FW_COMMON + /* glsl */`
  void main() { vec3 p; float a; vec3 c; spark(p, a, c); vCol = c; vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const FW_LINE_FS = /* glsl */`
  varying vec3 vCol; varying float vA;
  void main() { if (vA <= .003) discard; gl_FragColor = vec4(vCol * 1.7, vA); }`;
const FW_HEAD_VS = FW_COMMON + /* glsl */`
  void main() {
    vec3 p; float a; vec3 c; spark(p, a, c); vCol = c; vA = a;
    vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
    gl_PointSize = a > .003 ? clamp(.2 * uScale / -mv.z, 1.5, 7.) : 0.;
  }`;
const FW_HEAD_FS = /* glsl */`
  varying vec3 vCol; varying float vA;
  void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1. || vA <= .003) discard; gl_FragColor = vec4(mix(vCol, vec3(1.), .35) * 2.2, vA * smoothstep(1., .1, r)); }`;
/* smoke: soft puffs left behind by each shell, lit by its colour for a moment, drifting with the breeze */
const FW_SMOKE_VS = /* glsl */`
  attribute vec3 aDir; attribute float aB, aR;
  uniform vec4 uO[${FW_MAX}]; uniform vec3 uC[${FW_MAX}]; uniform float uTime, uScale;
  varying vec3 vCol; varying float vA; varying float vR;
  void main() {
    int b = int(aB); vec4 o = uO[b]; float te = uTime - o.w - ${FW_RISE.toFixed(2)};
    vec3 p = o.xyz + aDir * (3. + aR * 4.) * (1. - exp(-1.4 * max(te, 0.))) + vec3(.35, .18, .1) * max(te, 0.);
    float sz = (3.5 + aR * 3.) * (1. + max(te, 0.) * .18);
    vA = te > 0. && te < 7. ? smoothstep(0., .35, te) * (1. - te / 7.) * .16 : 0.;
    vCol = mix(vec3(.2, .22, .28), uC[b] * .8, exp(-te * 2.2));
    vR = aR;
    vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
    gl_PointSize = vA > 0. ? min(sz * uScale / -mv.z, 220.) : 0.;
  }`;
const FW_SMOKE_FS = /* glsl */`
  varying vec3 vCol; varying float vA; varying float vR;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  void main() {
    vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard;
    vec2 u = q * 2.2 + vR * 17.;
    float m = n(u) * .6 + n(u * 2.1) * .3 + n(u * 4.3) * .1;
    gl_FragColor = vec4(vCol, vA * smoothstep(1., .25, r) * (.45 + m));
  }`;

/* ground crackers: a flash and a spray of sparks per pop */
const POP_MAX = 48, POP_S = 12;
const POP_VS = /* glsl */`
  attribute vec3 aDir; attribute float aR, aI;
  uniform vec4 uP[${POP_MAX}]; uniform float uTime, uScale;
  varying vec3 vCol; varying float vA;
  void main() {
    vec4 o = uP[int(aI)]; float t = uTime - o.w; vec3 p = o.xyz; float sz = 0.; vA = 0.; vCol = vec3(1., .9, .65);
    if (t > 0. && t < .5) {
      if (aR < .09) { vA = t < .05 ? .9 : max(0., .25 - t); sz = t < .05 ? .45 : .22; p.y += .12; }
      else {
        vec3 d = normalize(aDir + vec3(0., 1., 0.));
        p += d * t * (2. + aR * 3.5); p.y = max(.03, p.y - 5. * t * t);
        vA = pow(1. - t / .5, 1.4); sz = .08 + aR * .05; vCol = mix(vec3(1., .9, .6), vec3(1., .45, .1), t / .5);
      }
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vA > 0. ? clamp(sz * uScale / -mv.z, 1., 16.) : 0.;
  }`;
const POP_FS = /* glsl */`
  varying vec3 vCol; varying float vA;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1. || vA <= 0.) discard;
    gl_FragColor = vec4(vCol * 2.6, vA * smoothstep(1., 0., r));
  }`;

/* ---------- textures: pookalam and rangoli ---------- */
function floorArt(kind) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), C = S / 2;
  x.translate(C, C);
  const ring = (r0, r1, n, cols, shape) => {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
      x.fillStyle = cols[i % cols.length]; x.beginPath();
      if (shape === 'petal') {
        x.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
        x.quadraticCurveTo(Math.cos(am) * (r1 * 1.08), Math.sin(am) * (r1 * 1.08), Math.cos(a1) * r0, Math.sin(a1) * r0);
      } else { x.arc(0, 0, r1, a0, a1); x.arc(0, 0, r0, a1, a0, true); }
      x.closePath(); x.fill();
    }
  };
  const dots = (r, n, col, s) => { x.fillStyle = col; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, s, 0, 7); x.fill(); } };
  if (kind === 'pookalam') {
    // flower carpet: marigold, chethi red, white jasmine, purple, green leaves
    ring(214, 250, 24, ['#2f8a3a', '#3fa24a'], 'petal');
    ring(190, 222, 24, ['#ff8c00', '#ffd000'], 'petal');
    ring(160, 190, 16, ['#d7261e', '#ffffff', '#7b2fa8', '#ffffff'], 'wedge');
    ring(128, 160, 12, ['#ffd000', '#ff8c00'], 'petal');
    ring(96, 128, 8, ['#ffffff', '#d7261e'], 'wedge');
    ring(64, 98, 16, ['#7b2fa8', '#ff5fa2'], 'petal');
    ring(34, 64, 8, ['#ffd000', '#ff8c00'], 'petal');
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill();
    x.fillStyle = '#d7261e'; x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fill();
  } else {
    // rangoli: lotus petals, dotted rings, a diya at the centre
    x.fillStyle = '#26124a'; x.beginPath(); x.arc(0, 0, 250, 0, 7); x.fill();
    ring(196, 246, 16, ['#ff2d7a', '#ffcf00'], 'petal');
    dots(186, 48, '#ffffff', 5);
    ring(140, 176, 12, ['#00b3ff', '#7c3aed', '#00b3ff', '#22c55e'], 'petal');
    ring(118, 140, 24, ['#ffffff', '#ff7a00'], 'wedge');
    ring(70, 116, 8, ['#ff2d7a', '#ffcf00'], 'petal');
    dots(62, 16, '#ffffff', 4);
    x.fillStyle = '#ff7a00'; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.fill();
    x.fillStyle = '#ffcf00'; x.beginPath(); x.moveTo(0, -34); x.quadraticCurveTo(22, 0, 0, 20); x.quadraticCurveTo(-22, 0, 0, -34); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ---------- builder ---------- */
export function buildFestival(scene, { outlet, shops, lowPower = false, reduce = false, onBoom = null, onLaunch = null, onPattas = null }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const U = {
    uTime: { value: 0 }, uScale: { value: 800 }, uSize: { value: .15 }, uTw: { value: reduce ? 0 : 1 },
    uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() },
  };
  const pointMat = (vs, fs, u = U) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const bulbMat = pointMat(BULB_VS, BULB_FS), flameMat = pointMat(FLAME_VS, FLAME_FS);
  const all = [];           // every festival object, with the kinds it belongs to
  const add = (o, kinds = null) => { o.visible = false; all.push([o, kinds]); return o; };

  /* string lights: swags of bulbs along edges */
  function bulbs(parent, spans) {
    const pts = [], seeds = [];
    for (const [a, b, sag, n] of spans) for (let i = 0; i <= n; i++) {
      const t = i / n, p = a.clone().lerp(b, t); p.y -= sag * Math.sin(Math.PI * t); pts.push(p.x, p.y, p.z); seeds.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    const m = new THREE.Points(g, bulbMat); m.frustumCulled = false; parent.add(m); return add(m);
  }
  function swags(y, z, x0, x1, k, sag, per) { const out = [], w = (x1 - x0) / k; for (let i = 0; i < k; i++) out.push([V(x0 + i * w, y, z), V(x0 + (i + 1) * w, y, z), sag, per]); return out; }

  /* lanterns (shared geometry) */
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? .17 : .42, a = i / 10 * Math.PI * 2 + Math.PI / 2; const px = Math.cos(a) * r, py = Math.sin(a) * r; i ? starShape.lineTo(px, py) : starShape.moveTo(px, py); }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: .12, bevelEnabled: true, bevelSize: .025, bevelThickness: .03, bevelSegments: 1 }); starGeo.center();
  const kandilGeo = new THREE.LatheGeometry([V(0, -.36), V(.2, -.2), V(.24, 0), V(.2, .2), V(0, .32)], 8);
  const tasselGeo = new THREE.CylinderGeometry(.012, .03, .3, 6); tasselGeo.translate(0, -.5, 0);
  const cordGeo = new THREE.CylinderGeometry(.006, .006, 1, 4); cordGeo.translate(0, .5, 0);
  const cordMat = new THREE.MeshBasicMaterial({ color: 0x2a2620 });
  const lanternMats = { star: [0xfff1c4, 0xff5a4a, 0x7ad0ff, 0xffd23a], kandil: [0xff8a2a, 0xff3d7f, 0xffc93a, 0xb86bff] };
  const lmat = {};
  const lanternMat = (kind, i) => lmat[kind + i] ||= new THREE.MeshStandardMaterial({ color: 0x221a10, emissive: lanternMats[kind][i % 4], emissiveIntensity: kind === 'star' ? 1.25 : .95, roughness: .6 });
  function lantern(parent, kind, pos, i, cord = .6) {
    const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
    const body = new THREE.Mesh(kind === 'star' ? starGeo : kandilGeo, lanternMat(kind, i)); g.add(body);
    if (kind === 'kandil') g.add(new THREE.Mesh(tasselGeo, lanternMat(kind, i)));
    const c = new THREE.Mesh(cordGeo, cordMat); c.scale.y = cord; c.position.y = kind === 'star' ? .42 : .32; g.add(c);
    g.userData.sway = Math.random() * 6; swayers.push(g);
    return add(g, [kind === 'star' ? 'christmas' : 'diwali']);
  }
  const swayers = [];

  /* diyas: clay cups with flickering flames */
  const cupGeo = new THREE.CylinderGeometry(.05, .03, .04, 10), cupMat = new THREE.MeshStandardMaterial({ color: 0x9a4a22, roughness: .9 });
  function diyas(parent, y, z, x0, x1, n) {
    const cups = new THREE.InstancedMesh(cupGeo, cupMat, n), m4 = new THREE.Matrix4(), pts = [], seeds = [];
    for (let i = 0; i < n; i++) { const px = x0 + (x1 - x0) * i / (n - 1); m4.makeTranslation(px, y + .02, z); cups.setMatrixAt(i, m4); pts.push(px, y + .075, z); seeds.push(Math.random()); }
    parent.add(cups); add(cups, ['diwali']);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    const f = new THREE.Points(g, flameMat); f.frustumCulled = false; parent.add(f); add(f, ['diwali']);
  }

  /* the first outlet */
  bulbs(outlet, [...swags(2.74, 2.98, -3.95, 3.95, 4, .2, 16), [V(-3.97, 2.74, 2.98), V(-3.97, 2.74, -2.9), 0, 22], [V(3.97, 2.74, 2.98), V(3.97, 2.74, -2.9), 0, 22], [V(-3.97, 2.74, 2.98), V(-3.97, .7, 2.98), 0, 9], [V(3.97, 2.74, 2.98), V(3.97, .7, 2.98), 0, 9]]);
  for (const [i, px] of [[0, -2.6], [1, 2.6]]) { lantern(outlet, 'star', V(px, 2.2, 3.05), i); lantern(outlet, 'kandil', V(px, 2.2, 3.05), i); }
  diyas(outlet, .2, 2.86, -3.4, 3.4, 15);
  /* pookalam / rangoli in front of the entrance */
  const art = {};
  for (const kind of ['pookalam', 'rangoli']) {
    const t = floorArt(kind);
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.05, 48), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set(1.55, .035, 4.05); outlet.add(m); art[kind] = m;
    add(m, [kind === 'pookalam' ? 'onam' : 'diwali']);
  }
  /* Christmas tree beside the outlet */
  {
    const tree = new THREE.Group(); tree.position.set(1.7, 0, 4.15); outlet.add(tree);
    const green = new THREE.MeshStandardMaterial({ color: 0x1d5a2c, roughness: .8 });
    [[1.0, 1.1, .75], [.8, .95, 1.4], [.56, .8, 2.0]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), green); c.position.y = y; tree.add(c); });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .4, 8), new THREE.MeshStandardMaterial({ color: 0x5a3a22 })); trunk.position.y = .2; tree.add(trunk);
    const top = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: 0x332a00, emissive: 0xffd23a, emissiveIntensity: 2.6 })); top.scale.setScalar(.55); top.position.y = 2.52; tree.add(top);
    const spans = []; for (let k = 0; k < 3; k++) { const y0 = .45 + k * .62; spans.push(...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, r = 1 - k * .24 - .05; return [V(Math.cos(a) * r, y0, Math.sin(a) * r), V(Math.cos(a + .63) * (r - .2), y0 + .35, Math.sin(a + .63) * (r - .2)), 0, 3]; })); }
    bulbs(tree, spans);
    add(tree, ['christmas']);
    /* gifts under the tree */
    [[.62, .12, .5, 0xd7261e, 0xffd23a], [-.55, .1, .6, 0x2f6fd6, 0xffffff], [.15, .09, .85, 0x29a04a, 0xff2a3a]].forEach(([gx, s, gz, c, rb]) => {
      const b = new THREE.Group(); b.position.set(gx, s, gz); b.rotation.y = gx; tree.add(b);
      b.add(new THREE.Mesh(new THREE.BoxGeometry(s * 2, s * 2, s * 2), new THREE.MeshStandardMaterial({ color: c, roughness: .5 })));
      const r = new THREE.MeshStandardMaterial({ color: rb, roughness: .4 });
      b.add(new THREE.Mesh(new THREE.BoxGeometry(s * 2.04, s * 2.04, s * .4), r), new THREE.Mesh(new THREE.BoxGeometry(s * .4, s * 2.04, s * 2.04), r));
    });
  }

  /* Christmas Pappa: Kerala's Santa, waving and dancing a little beside the tree */
  const pappa = new THREE.Group(), PP = {};
  {
    pappa.position.set(3.05, 0, 4.0); pappa.rotation.y = .35; pappa.scale.setScalar(1.15); outlet.add(pappa);
    const red = new THREE.MeshStandardMaterial({ color: 0xc8161e, roughness: .55, emissive: 0x3a0306, emissiveIntensity: 1 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: .85, emissive: 0x222222 });
    const black = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .4 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xf0b89a, roughness: .7 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: .8, roughness: .3 });
    const M = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const body = new THREE.Group(); pappa.add(body); PP.body = body;
    for (const sx of [-.1, .1]) { M(new THREE.CylinderGeometry(.075, .07, .34, 10), red, sx, .36, 0); M(new THREE.CylinderGeometry(.085, .09, .16, 10), black, sx, .08, .02); M(new THREE.BoxGeometry(.15, .06, .22), black, sx, .03, .05); }
    M(new THREE.CylinderGeometry(.2, .29, .58, 16), red, 0, .82, 0);                       // coat
    M(new THREE.TorusGeometry(.285, .045, 8, 24), white, 0, .55, 0).rotation.x = Math.PI / 2;  // fur hem
    M(new THREE.BoxGeometry(.07, .5, .04), white, 0, .82, .245).rotation.x = -.13;         // front fur
    M(new THREE.CylinderGeometry(.255, .265, .07, 16), black, 0, .74, 0);                  // belt
    M(new THREE.BoxGeometry(.1, .08, .03), gold, 0, .74, .265);
    const head = new THREE.Group(); head.position.y = 1.2; body.add(head); PP.head = head;
    M(new THREE.SphereGeometry(.15, 16, 12), skin, 0, 0, 0, head);
    const beard = M(new THREE.SphereGeometry(.16, 14, 10), white, 0, -.09, .06, head); beard.scale.set(1, 1.15, .8);
    M(new THREE.SphereGeometry(.05, 10, 8), white, -.045, -.02, .135, head).scale.set(1.2, .6, .6);
    M(new THREE.SphereGeometry(.05, 10, 8), white, .045, -.02, .135, head).scale.set(1.2, .6, .6);
    M(new THREE.SphereGeometry(.028, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe0705a }), 0, .02, .15, head);
    for (const ex of [-.05, .05]) M(new THREE.SphereGeometry(.016, 6, 5), black, ex, .06, .13, head);
    const hat = M(new THREE.ConeGeometry(.15, .34, 14), red, .02, .24, -.02, head); hat.rotation.z = -.35;
    M(new THREE.TorusGeometry(.145, .04, 8, 20), white, 0, .09, 0, head).rotation.x = Math.PI / 2;
    M(new THREE.SphereGeometry(.05, 10, 8), white, .09, .38, -.02, head);
    const arm = (side) => {
      const g = new THREE.Group(); g.position.set(side * .25, 1.0, 0); body.add(g);
      M(new THREE.CylinderGeometry(.06, .055, .4, 10), red, 0, -.2, 0, g);
      M(new THREE.CylinderGeometry(.065, .065, .06, 10), white, 0, -.4, 0, g);
      M(new THREE.SphereGeometry(.06, 10, 8), black, 0, -.46, 0, g);
      return g;
    };
    PP.armR = arm(1); PP.armL = arm(-1);
    PP.armL.rotation.set(.35, 0, .25);
    const sack = M(new THREE.SphereGeometry(.24, 14, 10), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: .9 }), -.32, .62, -.2); sack.scale.set(.9, 1.1, .9);
    M(new THREE.CylinderGeometry(.06, .09, .1, 10), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: .9 }), -.32, .9, -.2);
    add(pappa, ['christmas']);
  }
  function animatePappa(t) {
    if (reduce) { PP.armR.rotation.z = 2.5; return; }
    PP.body.position.y = Math.abs(Math.sin(t * 3.2)) * .05;
    PP.body.rotation.y = Math.sin(t * 1.6) * .18;
    PP.armR.rotation.z = 2.45 + Math.sin(t * 7) * .32;
    PP.head.rotation.z = Math.sin(t * 3.2) * .08;
  }

  /* every shop (including ones the setup builder adds later) */
  const dressed = new Set();
  function dressShop(g) {
    dressed.add(g);
    const { h } = g.userData, w = 5, d = 4, top = .36 + h;
    bulbs(g, [...swags(top, d / 2 + .06, -w / 2, w / 2, 3, .14, 12), [V(-w / 2, top, d / 2), V(-w / 2, top, -d / 2), 0, 12], [V(w / 2, top, d / 2), V(w / 2, top, -d / 2), 0, 12]]);
    for (const [i, px] of [[2, -w / 2 - .2], [3, w / 2 + .2]]) { lantern(g, 'star', V(px, 1.75, d / 2 + .3), i, .9); lantern(g, 'kandil', V(px, 1.75, d / 2 + .3), i, .9); }
    diyas(g, .17, d / 2 + .72, -w / 2 + .1, w / 2 - .1, 9);
    if (cur) refresh();
  }

  /* fireworks: GPU sparks drawn as glowing streaks with bright heads, plus smoke; launched into the top of whatever the camera sees */
  const P = lowPower ? 80 : 160, NS = FW_MAX * P;
  const sDir = new Float32Array(NS * 3), sB = new Float32Array(NS), sR = new Float32Array(NS), sI = new Float32Array(NS);
  for (let b = 0, i = 0; b < FW_MAX; b++) for (let j = 0; j < P; j++, i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    sDir.set([Math.cos(a) * r, u, Math.sin(a) * r], i * 3); sB[i] = b; sR[i] = Math.random(); sI[i] = j;
  }
  const FU = {
    uTime: U.uTime, uScale: U.uScale,
    uO: { value: Array.from({ length: FW_MAX }, () => new THREE.Vector4(0, 0, 0, -99)) },
    uC: { value: Array.from({ length: FW_MAX }, () => new THREE.Color()) }, uD: { value: Array.from({ length: FW_MAX }, () => new THREE.Color()) },
    uT: { value: new Array(FW_MAX).fill(0) },
  };
  // streaks: FW_SEG line segments per spark, from the head (aS 0) back along its path (aS 1)
  const NV = NS * FW_SEG * 2, lDir = new Float32Array(NV * 3), lB = new Float32Array(NV), lR = new Float32Array(NV), lI = new Float32Array(NV), lS = new Float32Array(NV);
  for (let i = 0, v = 0; i < NS; i++) for (let k = 0; k < FW_SEG; k++) for (const e of [k, k + 1]) {
    lDir.set(sDir.subarray(i * 3, i * 3 + 3), v * 3); lB[v] = sB[i]; lR[v] = sR[i]; lI[v] = sI[i]; lS[v] = e / FW_SEG; v++;
  }
  const geo = (n, attrs) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(attrs[k], k === 'aDir' ? 3 : 1)); return g; };
  const fw = new THREE.Group(); scene.add(fw); fw.visible = false;
  const lines = new THREE.LineSegments(geo(NV, { aDir: lDir, aB: lB, aR: lR, aI: lI, aS: lS }), pointMat(FW_LINE_VS, FW_LINE_FS, FU));
  const heads = new THREE.Points(geo(NS, { aDir: sDir, aB: sB, aR: sR, aI: sI, aS: new Float32Array(NS) }), pointMat(FW_HEAD_VS, FW_HEAD_FS, FU));
  const SM = lowPower ? 6 : 10, NSM = FW_MAX * SM, mDir = new Float32Array(NSM * 3), mB = new Float32Array(NSM), mR = new Float32Array(NSM);
  for (let i = 0; i < NSM; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); mDir.set([Math.cos(a) * r, u * .7, Math.sin(a) * r], i * 3); mB[i] = Math.floor(i / SM); mR[i] = Math.random(); }
  const smoke = new THREE.Points(geo(NSM, { aDir: mDir, aB: mB, aR: mR }), new THREE.ShaderMaterial({ uniforms: FU, vertexShader: FW_SMOKE_VS, fragmentShader: FW_SMOKE_FS, transparent: true, depthWrite: false }));
  smoke.renderOrder = 1; lines.renderOrder = heads.renderOrder = 2;
  for (const o of [lines, heads, smoke]) { o.frustumCulled = false; fw.add(o); }
  /* ground crackers */
  const PN = POP_MAX * POP_S, pd = new Float32Array(PN * 3), pr = new Float32Array(PN), pi = new Float32Array(PN);
  for (let i = 0; i < PN; i++) { const a = Math.random() * Math.PI * 2, u = Math.random(); pd.set([Math.cos(a) * (1 - u), u * .6, Math.sin(a) * (1 - u)], i * 3); pr[i] = Math.random(); pi[i] = Math.floor(i / POP_S); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(PN * 3), 3));
  pg.setAttribute('aDir', new THREE.BufferAttribute(pd, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(pr, 1)); pg.setAttribute('aI', new THREE.BufferAttribute(pi, 1));
  const PU = { uTime: U.uTime, uScale: U.uScale, uP: { value: Array.from({ length: POP_MAX }, () => new THREE.Vector4(0, 0, 0, -99)) } };
  const pops = new THREE.Points(pg, pointMat(POP_VS, POP_FS, PU)); pops.frustumCulled = false; scene.add(pops); pops.visible = false;
  let slot = 0, pslot = 0, nextFw = 0, nextPattas = 0;
  const booms = [], fwd = V(), gp = V();
  const TYPES = { onam: [0, 2, 2, 5, 1], diwali: [4, 2, 1, 0, 4, 5, 1], christmas: [0, 1, 1, 4], newyear: [0, 1, 1, 4, 5, 2, 0] };   // type 3 (ring) reads as a neon hoop, so it is left out
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function launch(time, camera, delay = 0) {
    let o = null, dist = 0;
    for (let tries = 0; tries < 6 && !o; tries++) {
      fwd.set(Math.random() * 1.5 - .75, .3 + Math.random() * .55, .5).unproject(camera).sub(camera.position).normalize();
      let t = 55 + Math.random() * 55;
      if (fwd.y < 0) t = Math.min(t, (camera.position.y - 20) / -fwd.y);
      if (t < 30) continue;
      dist = t;
      o = FU.uO.value[slot].set(camera.position.x + fwd.x * t, Math.max(20, camera.position.y + fwd.y * t), camera.position.z + fwd.z * t, time + delay);
    }
    if (!o) return;
    const cols = FESTS[cur].fwCols, c = pick(cols), type = pick(TYPES[cur]);
    FU.uC.value[slot].setHex(c); FU.uD.value[slot].setHex(Math.random() < .5 ? 0xfff2d0 : pick(cols)); FU.uT.value[slot] = type;
    const rocket = Math.random() < .4;          // some shells are heard from the launch: whoosh, whistle, bang
    booms.push({ at: time + delay + FW_RISE, dist, type, col: c, rocket });
    booms.sort((a, b) => a.at - b.at);
    slot = (slot + 1) % FW_MAX;
    if (rocket) setTimeout(() => onLaunch && onLaunch(dist, FW_RISE), delay * 1000);
  }
  /* a string of ground crackers, laid on the ground somewhere in view; the same timings drive the sound */
  function pattas(time, camera) {
    let ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      fwd.set(Math.random() * 1.2 - .6, -.7 + Math.random() * .5, .5).unproject(camera).sub(camera.position).normalize();
      if (fwd.y > -.05) continue;
      const t = camera.position.y / -fwd.y; if (t < 8 || t > 80) continue;
      gp.copy(camera.position).addScaledVector(fwd, t); gp.y = 0;
      if (Math.abs(gp.x) < 4.6 && Math.abs(gp.z) < 3.6) continue;   // never inside the first outlet
      ok = true;
    }
    if (!ok) return;
    const ang = Math.random() * Math.PI, ax = Math.cos(ang), az = Math.sin(ang);
    // with sound on, the recording decides when each cracker pops; otherwise make up a string
    let plan = onPattas ? onPattas(camera.position.distanceTo(gp)) : null;
    if (!plan) {
      plan = { offs: [], bigs: [] }; let tt = .05;
      const n = 16 + Math.floor(Math.random() * 20);
      for (let i = 0; i < n; i++) { plan.offs.push(tt); plan.bigs.push(Math.random() < .12); tt += Math.random() < .2 ? .02 : .035 + Math.random() * .07; }
    }
    const n = plan.offs.length;
    plan.offs.forEach((tt, i) => {
      const f = i / n * 2.6;
      PU.uP.value[pslot].set(gp.x + ax * f + (Math.random() - .5) * .3, .05, gp.z + az * f + (Math.random() - .5) * .3, time + tt);
      pslot = (pslot + 1) % POP_MAX;
    });
  }

  let cur = null;
  function refresh() {
    const F = cur && FESTS[cur];
    for (const [o, kinds] of all) o.visible = !!F && (!kinds || kinds.includes(cur));
    root.visible = !!F; fw.visible = pops.visible = !!F && !reduce;
  }
  return {
    FESTS,
    get kind() { return cur; },
    set(kind) {
      cur = FESTS[kind] ? kind : null;
      if (cur) { const c = FESTS[cur].bulbs; U.uC0.value.setHex(c[0]); U.uC1.value.setHex(c[1]); U.uC2.value.setHex(c[2]); U.uC3.value.setHex(c[3]); }
      FU.uO.value.forEach(o => { o.w = -99; }); PU.uP.value.forEach(o => { o.w = -99; }); booms.length = 0; nextFw = 0; nextPattas = 0;
      refresh();
    },
    update(time, camera, H) {
      for (const g of shops) if (!dressed.has(g)) dressShop(g);
      if (!cur) return;
      U.uTime.value = time;
      U.uScale.value = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      if (!reduce) for (const g of swayers) if (g.visible) g.rotation.z = Math.sin(time * 1.3 + g.userData.sway) * .06;
      if (reduce) return;
      const rate = FESTS[cur].fw;
      if (!nextFw) nextFw = time + .6;
      if (time > nextFw) {
        launch(time, camera);
        if (Math.random() < (cur === 'newyear' ? .3 : .15)) { launch(time, camera, .18 + Math.random() * .2); if (Math.random() < .5) launch(time, camera, .4 + Math.random() * .3); }   // a salvo
        nextFw = time + .3 + (-Math.log(1 - Math.random()) / rate);
      }
      while (booms.length && time >= booms[0].at) { const b = booms.shift(); onBoom && onBoom(b); }
      /* ground crackers now and then (Onam, Diwali, New Year) */
      if (FESTS[cur].pattas) {
        if (!nextPattas) nextPattas = time + 3 + Math.random() * 4;
        if (time > nextPattas) { pattas(time, camera); nextPattas = time + FESTS[cur].pattas * (.7 + Math.random() * .8); }
      }
      if (cur === 'christmas') animatePappa(time);
    },
  };
}
