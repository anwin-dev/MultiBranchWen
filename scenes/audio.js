/* Sound for the scroll story: a narrated tour, a soft city ambience and
   effects tied to the story state. Sound is on by default and starts as the
   page loads wherever the browser allows it; browsers that hold audio back
   until the visitor interacts get it on the first click, tap or key press.
   Turning it off with the Sound button lasts for the visit (this tab's session).
   The effects are synthesised with Web Audio; the voice lines are files. */

const VO_COUNT = 13;                     // one line per story chapter, public/audio/vo/00.mp3 … 12.mp3
const VO_URL = i => `/audio/vo/${String(i).padStart(2, '0')}.mp3`;
const UPI_URL = '/audio/fx/upi-received.mp3';   // speaker-box style "payment received" announcement
const PREF = 'rt-sound';
const PENTA = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];   // data blips stay in one key

// narration: false for pages without the voice tour; ambience: false drops the city hum and pad
export function createSound({ button, narration = true, ambience = true, askText = 'This tour has a narrator and sound effects.' }) {
  let ext = null, bedK = 1;
  let ctx = null, on = true, started = false, master, amb, sfx, vo, pad, padFilter, hum, engine, engFilter, noiseBuf, rainG, rainLow;
  const voBufs = new Array(VO_COUNT).fill(null);
  let upiBuf = null;
  let voSrc = null, voGain = null, voIdx = -1, chapter = -1, pending = 0;
  const prev = {};
  let lastTruck = 0, nextBlip = 0, saleTick = -1;
  // every visit starts with sound on; "off" only lasts for this tab's session
  try { localStorage.removeItem(PREF); on = sessionStorage.getItem(PREF) !== '0'; } catch {}


  /* ---------- graph ---------- */
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = 0;
    master.connect(comp).connect(ctx.destination);
    amb = ctx.createGain(); amb.gain.value = ambience ? .55 : 0; amb.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = .7; sfx.connect(master);
    vo = ctx.createGain(); vo.gain.value = 1.15; vo.connect(master);

    // shared noise buffer (brown-ish)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }

    // distant city hum
    hum = ctx.createBufferSource(); hum.buffer = noiseBuf; hum.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 520;
    const hg = ctx.createGain(); hg.gain.value = .22;
    hum.connect(hf).connect(hg).connect(amb); hum.start();

    // warm pad: a slow, open chord
    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 900; padFilter.Q.value = .4;
    pad = ctx.createGain(); pad.gain.value = .05;
    padFilter.connect(pad).connect(amb);
    [110, 164.81, 220.5, 277.18, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f;
      const lfo = ctx.createOscillator(); lfo.frequency.value = .05 + i * .021;
      const lg = ctx.createGain(); lg.gain.value = f * .004; lfo.connect(lg).connect(o.detune);
      const g = ctx.createGain(); g.gain.value = 1 / (1 + i * .6);
      o.connect(g).connect(padFilter); o.start(); lfo.start();
    });

    // truck engine: low saw + rumble, gain driven by truck motion
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 220;
    engine = ctx.createGain(); engine.gain.value = 0;
    engFilter.connect(engine).connect(sfx);
    const e1 = ctx.createOscillator(); e1.type = 'sawtooth'; e1.frequency.value = 42;
    const e2 = ctx.createOscillator(); e2.type = 'square'; e2.frequency.value = 21.3;
    const eg2 = ctx.createGain(); eg2.gain.value = .35;
    const en = ctx.createBufferSource(); en.buffer = noiseBuf; en.loop = true;
    const eng = ctx.createGain(); eng.gain.value = 1.6;
    e1.connect(engFilter); e2.connect(eg2).connect(engFilter); en.connect(eng).connect(engFilter);
    e1.start(); e2.start(); en.start();
    engine.userData = { e1, e2 };

    // monsoon rain: a soft hiss of white noise plus a lower patter, faded in by the story's rain level
    const white = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    rainG = ctx.createGain(); rainG.gain.value = 0; rainG.connect(amb);
    const rs = ctx.createBufferSource(); rs.buffer = white; rs.loop = true;
    const rh = ctx.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 900;
    const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 7500;
    rs.connect(rh).connect(rl).connect(rainG); rs.start();
    rainLow = ctx.createGain(); rainLow.gain.value = 0; rainLow.connect(amb);
    const rp = ctx.createBufferSource(); rp.buffer = noiseBuf; rp.loop = true;
    const rb = ctx.createBiquadFilter(); rb.type = 'bandpass'; rb.frequency.value = 420; rb.Q.value = .5;
    rp.connect(rb).connect(rainLow); rp.start();

    if (fwWanted) loadFw();
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
    });
  }

  /* ---------- little synth voices ---------- */
  function tone(freq, t0, dur, { type = 'sine', gain = .25, to = null, attack = .005, dest = sfx, pan = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    let out = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(dest); o.start(t0); o.stop(t0 + dur + .05);
  }
  function noise(t0, dur, { freq = 1200, q = .7, gain = .2, type = 'bandpass', sweep = null } = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * .3);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    s.connect(f).connect(g).connect(sfx); s.start(t0, Math.random()); s.stop(t0 + dur + .05);
  }
  /* ---------- fireworks: sharp transients through an outdoor reverb and a slap echo off the buildings ---------- */
  let fwBus = null, whiteBuf = null;
  const fall = d => Math.max(.3, Math.min(1, 55 / Math.max(1, d)));
  function fwInit() {
    if (fwBus) return;
    const sr = ctx.sampleRate;
    whiteBuf = ctx.createBuffer(1, sr * 2, sr); const w = whiteBuf.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    const len = Math.floor(sr * 2.6), ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4) * Math.min(1, i / (sr * .015)); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const vlp = ctx.createBiquadFilter(); vlp.type = 'lowpass'; vlp.frequency.value = 3200;
    const vg = ctx.createGain(); vg.gain.value = .5;
    const dry = ctx.createGain(); dry.gain.value = .85;
    const echo = ctx.createDelay(1.5); echo.delayTime.value = .42;
    const efb = ctx.createGain(); efb.gain.value = .28;
    const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1600;
    const eg = ctx.createGain(); eg.gain.value = .32;
    fwBus = ctx.createGain(); fwBus.gain.value = 1;
    fwBus.connect(dry).connect(sfx);
    fwBus.connect(vlp).connect(verb).connect(vg).connect(sfx);
    fwBus.connect(echo); echo.connect(elp).connect(eg).connect(sfx); elp.connect(efb).connect(echo);
  }
  function pan(v) { if (!ctx.createStereoPanner) return fwBus; const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, v)); p.connect(fwBus); return p; }
  // a burst of white noise with an instant attack: the building block of every bang, pop and crackle
  function hit(t, dur, { type = 'highpass', freq = 1000, q = .7, gain = .3, pan: pv = 0 } = {}) {
    const s = ctx.createBufferSource(); s.buffer = whiteBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f).connect(g).connect(pan(pv)); s.start(t, Math.random() * 1.5); s.stop(t + dur + .02);
  }
  // the low boom you feel more than hear
  function thump(t, gain, pv = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + .5);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + .7);
    o.connect(g).connect(pan(pv)); o.start(t); o.stop(t + .75);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(gain * 1.2, t); ng.gain.exponentialRampToValueAtTime(.0001, t + 1.1);
    s.connect(f).connect(ng).connect(pan(pv)); s.start(t, Math.random()); s.stop(t + 1.15);
  }
  /* recorded firework clips, analysed once so each can start right on its bang */
  const FW_CLIPS = { burst: ['burst-1', 'burst-2', 'burst-3'], rocket: ['rocket-1', 'rocket-2'], crackers: ['crackers-2', 'crackers-1'] };
  const fwBufs = { burst: [], rocket: [], crackers: [] };
  let fwWanted = false, fwLoading = false;
  function analyseFw(b) {
    const d = b.getChannelData(0), win = Math.floor(b.sampleRate * .01), env = [];
    for (let i = 0; i < d.length; i += win) { let m = 0; for (let j = i; j < i + win && j < d.length; j++) m = Math.max(m, Math.abs(d[j])); env.push(m); }
    const peakV = Math.max(...env), pk = env.indexOf(peakV);
    const onset = env.findIndex(v => v > peakV * .08) / 100;
    const end = (env.length - [...env].reverse().findIndex(v => v > peakV * .02)) / 100 + .1;
    const pops = [];
    for (let i = 3; i < env.length; i++) {
      const lo = Math.min(env[i - 1], env[i - 2], env[i - 3]);
      if (env[i] > peakV * .12 && env[i] > lo * 2.2 && (!pops.length || i / 100 - pops[pops.length - 1][0] > .03)) pops.push([i / 100, env[i] / peakV]);
    }
    return { b, onset, peak: pk / 100, end: Math.min(b.duration, end), pops };
  }
  function loadFw() {
    if (fwLoading || !ctx) return; fwLoading = true;
    for (const k in FW_CLIPS) for (const n of FW_CLIPS[k]) fetchBuf('/audio/fx/fw/' + n + '.mp3').then(b => { if (b) fwBufs[k].push(analyseFw(b)); });
  }
  const pickFw = k => { const a = fwBufs[k]; return a.length ? a[Math.floor(Math.random() * a.length)] : null; };
  function playFw(it, t, from, dur, gain, pv = 0) {
    const s = ctx.createBufferSource(); s.buffer = it.b;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.setValueAtTime(gain, t + Math.max(0, dur - .3)); g.gain.linearRampToValueAtTime(0, t + dur);
    let out = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pv; g.connect(p); out = p; }
    s.connect(g); out.connect(sfx); s.start(t, from); s.stop(t + dur + .05);
  }
  // a cracker string: plays a recording and returns its pop times, so the sparks on screen can follow the sound
  function pattas(dist = 30) {
    if (!on || !ctx || ctx.state !== 'running') return null;
    const it = pickFw('crackers');
    if (!it || it.pops.length < 3) return null;
    const from = Math.max(0, it.onset - .01), t = ctx.currentTime + .05;
    playFw(it, t, from, it.end - from, Math.min(1, fall(dist) * 1.5), Math.random() * 1.2 - .6);
    const pops = it.pops.filter(([pt]) => pt >= from).slice(0, 46);
    return { offs: pops.map(([pt]) => pt - from + .05), bigs: pops.map(([, v]) => v > .85) };
  }
  function bell(f, t0, gain = .18) {             // small struck bell: a few inharmonic partials
    [[1, 1], [2.76, .5], [5.4, .25], [8.93, .12]].forEach(([m, a]) => tone(f * m, t0, 1.6 / Math.sqrt(m), { gain: gain * a, attack: .002 }));
  }
  function coins(t0, n = 5, gain = .07) {        // a few coins landing
    for (let i = 0; i < n; i++) {
      const tt = t0 + i * (.05 + Math.random() * .05), f = 3200 + Math.random() * 1800;
      tone(f, tt, .18, { gain, attack: .001 }); tone(f * 1.48, tt, .12, { gain: gain * .5, attack: .001 });
    }
  }
  function playBuf(buf, t0, gain = 1) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = gain;
    s.buffer = buf; s.connect(g).connect(master); s.start(t0); return s;
  }
  const FX = {
    whoosh: () => { const t = ctx.currentTime; noise(t, .55, { freq: 300, sweep: 2400, q: 1.2, gain: .09 }); },
    beep: () => { const t = ctx.currentTime; tone(2350, t, .09, { type: 'square', gain: .05 }); },
    // festival pattas: see the "fireworks" section below for the voices
    whistleSynth: (dist = 80) => { fwInit(); const t = ctx.currentTime, f = 900 + Math.random() * 500, g = .07 * fall(dist); const o = ctx.createOscillator(), og = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.6, t + 1.15); lfo.frequency.value = 23; lg.gain.value = f * .02; lfo.connect(lg).connect(o.frequency); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(g, t + .15); og.gain.setValueAtTime(g, t + .95); og.gain.exponentialRampToValueAtTime(.0001, t + 1.2); o.connect(og).connect(pan(Math.random() * 1.2 - .6)); o.start(t); lfo.start(t); o.stop(t + 1.25); lfo.stop(t + 1.25); hit(t, 1.1, { type: 'bandpass', freq: 3000, q: 3, gain: g * .5 }); },
    fireworkSynth: (dist = 80, type = 0) => {
      fwInit();
      const t = ctx.currentTime + Math.min(.45, dist / 343), k = fall(dist), p = Math.random() * 1.4 - .7;
      hit(t, .018, { type: 'highpass', freq: 400, gain: 1.1 * k, pan: p });                          // the crack
      hit(t, .45, { type: 'lowpass', freq: 1100, gain: .55 * k, pan: p });                           // the body
      thump(t, .75 * k, p);                                                                          // the boom
      const crackle = type === 4 ? 70 : type === 1 || type === 2 ? 34 : type === 5 ? 18 : 10;
      for (let i = 0; i < crackle; i++) {
        const tt = t + .35 + Math.random() * (type === 2 ? 2.4 : 1.4);
        hit(tt, .004 + Math.random() * .006, { type: 'highpass', freq: 2500 + Math.random() * 4500, gain: (.12 + Math.random() * .2) * k, pan: p + (Math.random() - .5) * .6 });
      }
    },
    // recorded fireworks (public/audio/fx/fw): a rocket clip is started so its bang lands as the shell bursts
    whistle: (dist = 80, rise = 1.25) => {
      const it = pickFw('rocket'); if (!it) return FX.whistleSynth(dist);
      const t = ctx.currentTime, from = Math.max(0, it.peak - rise);
      playFw(it, t, from, it.end - from, .95 * fall(dist), Math.random() * 1.2 - .6);
    },
    firework: (dist = 80, type = 0, rocket = false) => {
      if (rocket && fwBufs.rocket.length) return;             // its rocket clip already carries the bang
      const it = pickFw('burst'); if (!it) return FX.fireworkSynth(dist, type);
      const t = ctx.currentTime + Math.min(.4, dist / 343), from = Math.max(0, it.onset - .015);
      playFw(it, t, from, it.end - from, 1.05 * fall(dist), Math.random() * 1.4 - .7);
    },
    // a string of ground crackers (maala padakkam): sharp pops timed with the sparks on screen
    pattasSynth: (offs = [], bigs = [], dist = 30) => {
      fwInit();
      const t0 = ctx.currentTime + Math.min(.25, dist / 343), k = Math.min(1, fall(dist) * 1.4), p = Math.random() * 1.2 - .6;
      offs.forEach((o, i) => {
        const tt = t0 + o, big = bigs[i];
        hit(tt, big ? .02 : .008, { type: 'highpass', freq: big ? 300 : 900, gain: (big ? 1.1 : .55 + Math.random() * .3) * k, pan: p + (Math.random() - .5) * .3 });
        hit(tt, big ? .22 : .07, { type: 'lowpass', freq: big ? 900 : 1600, gain: (big ? .5 : .22) * k, pan: p });
        if (big) thump(tt, .45 * k, p);
      });
    },
    screen: () => { const t = ctx.currentTime; tone(520, t, .25, { gain: .08, to: 1040 }); },
    qr: () => { const t = ctx.currentTime; tone(880, t, .18, { gain: .08 }); tone(1320, t + .09, .22, { gain: .07 }); },
    // customer's phone camera locks on to the QR
    phoneScan: () => { const t = ctx.currentTime; noise(t, .12, { freq: 5000, q: 2, gain: .05 }); tone(1760, t + .1, .08, { type: 'square', gain: .045 }); tone(2637, t + .2, .12, { type: 'square', gain: .045 }); },
    // UPI success: bright two-note chime, a coin shimmer, then the speaker-box announcement
    paid: () => {
      const t = ctx.currentTime;
      tone(1318.5, t, .5, { type: 'triangle', gain: .16 }); tone(1975.5, t + .12, .8, { type: 'triangle', gain: .15 });
      bell(2637, t + .12, .08); coins(t + .2, 6, .05);
      if (upiBuf) {
        const at = t + .75, end = at + upiBuf.duration;
        playBuf(upiBuf, at, 1.25);
        // let the announcement cut through the narrator
        vo.gain.cancelScheduledValues(t); vo.gain.setValueAtTime(vo.gain.value, t);
        vo.gain.linearRampToValueAtTime(.3, at); vo.gain.setValueAtTime(.3, end); vo.gain.linearRampToValueAtTime(1.15, end + .4);
      }
    },
    coinFly: () => { const t = ctx.currentTime; noise(t, .6, { freq: 1800, sweep: 7000, q: 4, gain: .05 }); [0, .08, .16, .24].forEach((d, i) => tone(2093 * (1 + i * .25), t + d, .25, { gain: .035 })); },
    vault: () => { const t = ctx.currentTime; tone(140, t, .25, { gain: .2, to: 70 }); noise(t, .1, { freq: 2500, q: 3, gain: .07 }); coins(t + .05, 8, .05); tone(1568, t + .3, .6, { type: 'triangle', gain: .06 }); },
    offline: () => { const t = ctx.currentTime; tone(660, t, .35, { type: 'triangle', gain: .1, to: 180 }); noise(t, .3, { freq: 900, gain: .04 }); },
    synced: () => { const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * .07, .4, { gain: .07, type: 'triangle' })); },
    ping: () => { const t = ctx.currentTime; tone(1046, t, .35, { gain: .1 }); tone(1568, t + .12, .45, { gain: .08 }); },
    approve: () => { const t = ctx.currentTime; tone(1400, t, .05, { type: 'square', gain: .05 }); tone(700, t + .05, .08, { gain: .06 }); },
    door: () => { const t = ctx.currentTime; noise(t, .9, { freq: 260, sweep: 520, q: 3, gain: .12 }); },
    horn: () => { const t = ctx.currentTime; [0, .22].forEach(d => { tone(392, t + d, .16, { type: 'sawtooth', gain: .045, attack: .01 }); tone(466, t + d, .16, { type: 'sawtooth', gain: .035, attack: .01 }); }); },
    delivery: () => { const t = ctx.currentTime; bell(1760, t, .14); bell(1760, t + .18, .12); },
    thud: () => { const t = ctx.currentTime; tone(110, t, .3, { gain: .2, to: 48 }); noise(t, .12, { freq: 400, gain: .06, type: 'lowpass' }); },
    // owner app: laptop and phone power up, data starts flowing, the dashboard fills
    devices: () => { const t = ctx.currentTime; tone(196, t, 1.1, { type: 'triangle', gain: .08, to: 392, attack: .25 }); tone(587, t + .35, .9, { gain: .05, attack: .1 }); tone(784, t + .5, 1, { gain: .045, attack: .1 }); },
    streamStart: () => { const t = ctx.currentTime; noise(t, 1.2, { freq: 600, sweep: 6000, q: 2.5, gain: .05 }); },
    blip: (k) => { const t = ctx.currentTime; tone(PENTA[Math.floor(Math.random() * PENTA.length)], t, .14, { gain: .022 + .02 * k, attack: .002, pan: Math.random() * 1.6 - .8 }); },
    sale: () => { const t = ctx.currentTime; tone(2793, t, .12, { gain: .035, attack: .001 }); tone(3729, t + .06, .2, { gain: .03, attack: .001 }); },
    dashReady: () => { const t = ctx.currentTime; [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, t + i * .06, .5, { type: 'triangle', gain: .05 })); },
    shield: () => { const t = ctx.currentTime; tone(220, t, 1.2, { type: 'triangle', gain: .07, to: 440, attack: .3 }); },
    voice: () => { const t = ctx.currentTime; tone(1175, t, .12, { gain: .07 }); tone(1568, t + .1, .18, { gain: .07 }); },
  };

  /* ---------- narration ---------- */
  async function fetchBuf(url) {
    try { const r = await fetch(url); if (!r.ok) return null; return await ctx.decodeAudioData(await r.arrayBuffer()); }
    catch { return null; }
  }
  async function loadVo(i) {
    if (voBufs[i] || !ctx) return voBufs[i];
    voBufs[i] = await fetchBuf(VO_URL(i));
    return voBufs[i];
  }
  function stopVo(fade = .35) {
    if (!voSrc) return;
    const t = ctx.currentTime;
    voGain.gain.cancelScheduledValues(t); voGain.gain.setValueAtTime(voGain.gain.value, t); voGain.gain.linearRampToValueAtTime(0, t + fade);
    voSrc.stop(t + fade + .02); voSrc = null; voIdx = -1;
    duck(false);
  }
  function duck(d) {
    const t = ctx.currentTime;
    amb.gain.cancelScheduledValues(t); amb.gain.setTargetAtTime(ambience ? (d ? .22 : .55) * bedK : 0, t, .25);
  }
  async function playVo(i) {
    const buf = await loadVo(i);
    if (!buf || !on || !started || chapter !== i || voIdx === i) return;
    stopVo(.25);
    voGain = ctx.createGain(); voGain.gain.value = 1; voGain.connect(vo);
    voSrc = ctx.createBufferSource(); voSrc.buffer = buf; voSrc.connect(voGain);
    const src = voSrc; voIdx = i;
    src.onended = () => { if (voSrc === src) { voSrc = null; voIdx = -1; duck(false); } };
    duck(true); src.start(ctx.currentTime + .05);
  }
  function setChapter(i) {
    if (i === chapter || !narration) return;
    chapter = i;
    if (!on || !started) return;
    FX.whoosh();
    clearTimeout(pending);
    // wait until the visitor settles on a chapter, so fast scrolling doesn't stack lines
    pending = setTimeout(() => { if (chapter === i) playVo(i); }, 650);
    if (voIdx !== -1 && voIdx !== i) stopVo(.45);
  }

  /* ---------- on / off ---------- */
  // where the browser holds sound back, a small prompt under the Sound button asks once per visit
  const ask = document.createElement('div');
  ask.className = 'snd-ask'; ask.setAttribute('role', 'dialog'); ask.setAttribute('aria-labelledby', 'snd-ask-t');
  ask.innerHTML = '<p class="snd-ask-t" id="snd-ask-t">Allow sound?</p>'
    + '<p class="snd-ask-d">' + askText + '</p>'
    + '<div class="snd-ask-b"><button class="btn pri sm snd-yes" type="button">Allow sound</button><button class="snd-no" type="button">Not now</button></div>';
  button.insertAdjacentElement('afterend', ask);
  let asking = false;
  ask.querySelector('.snd-yes').addEventListener('click', () => { asking = false; enable(); });
  ask.querySelector('.snd-no').addEventListener('click', () => { asking = false; disable(); });
  function render() {
    ask.classList.toggle('show', asking && on && !started);
    button.classList.toggle('on', on && started);
    button.classList.toggle('armed', on && !started);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Turn sound off' : narration ? 'Turn sound on for a narrated tour' : 'Turn sound on');
    const tx = button.querySelector('.snd-t'); if (tx) tx.textContent = on ? 'Sound on' : 'Sound off';
  }
  // runs once the browser is really playing: fade in and start this chapter's line
  function begin() {
    if (started || !on) return;
    started = true; render();
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(.9, t + 1.2);
    if (narration && chapter >= 0) playVo(chapter);
    if (narration) {
      if (!upiBuf) fetchBuf(UPI_URL).then(b => { upiBuf = b; });
      for (let i = 0; i < VO_COUNT; i++) loadVo(i);
    }
  }
  // ask the browser to play; where it holds audio back, this succeeds on the first click, tap or key press
  function start() {
    if (!ctx) { build(); ctx.addEventListener('statechange', () => { if (ctx.state === 'running') begin(); }); }
    ctx.resume().then(() => { if (ctx.state === 'running') begin(); }, () => {});
    if (ctx.state === 'running') begin();
  }
  function enable() {
    started = false;   // so begin() fades back in even if a fade-out was still running
    on = true;
    try { sessionStorage.setItem(PREF, '1'); } catch {}
    start();
  }
  function disable() {
    on = false; render();
    try { sessionStorage.setItem(PREF, '0'); } catch {}
    if (!ctx) return;
    stopVo(.2);
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + .4);
    setTimeout(() => { if (!on) { ctx.suspend(); started = false; render(); } }, 500);
  }
  let skipClick = false;
  button.addEventListener('click', () => {
    if (skipClick) { skipClick = false; return; }   // this press already started the sound
    on ? disable() : enable();
  });
  // sound is on by default: try to play straight away, and again on the first click, tap or key press
  const firstGesture = e => {
    if (!on || started) return;
    if (e.target && e.target.closest && e.target.closest('.snd-ask')) return;   // the prompt's own buttons decide
    if (e.target && e.target.closest && e.target.closest('.snd')) skipClick = e.type !== 'touchend';
    start();
  };
  ['pointerdown', 'keydown', 'touchend'].forEach(n => window.addEventListener(n, firstGesture, { capture: true, passive: true }));
  render();
  if (on) {
    start();
    // still silent a moment later means the browser is waiting for permission: ask
    setTimeout(() => { if (on && !started) { asking = true; render(); } }, 1400);
  }

  /* ---------- per-frame: edges in the story state trigger effects ---------- */
  const rise = (S, k, at = .5) => { const was = prev[k] ?? S[k]; prev[k] = S[k]; return was < at && S[k] >= at; };
  // effects for this frame are queued; a jump across chapters (a rail link, "skip") would fire many at once, so those are dropped
  const fire = [];
  const q = (name, ...a) => fire.push(() => FX[name](...a));
  function update(S, dt, info = {}) {
    if (!on || !ctx || ctx.state !== 'running') { for (const k in S) prev[k] = S[k]; lastTruck = S.truck; return; }
    const t = ctx.currentTime;

    // ambience brightens with the city, dims when the internet drops
    const city = info.city ?? 1;
    const rain = S.rain || 0;
    rainG.gain.setTargetAtTime(rain * .16, t, .5); rainLow.gain.setTargetAtTime(rain * .5, t, .6);
    padFilter.frequency.setTargetAtTime(380 + 1100 * city, t, .4);
    pad.gain.setTargetAtTime(.035 + .03 * city, t, .5);

    // 01–02 counter and UPI
    if (rise(S, 'screen')) q('screen');
    const was = prev.items ?? S.items; prev.items = S.items;
    if (Math.floor(S.items) > Math.floor(was)) q('beep');
    if (rise(S, 'qr', .3)) q('qr');
    if (rise(S, 'phone', .85)) q('phoneScan');
    if (rise(S, 'paid')) q('paid');
    if (rise(S, 'coin', .05)) q('coinFly');
    if (rise(S, 'vault', .6)) q('vault');
    // 03 offline
    if (rise(S, 'offline')) q('offline');
    if (rise(S, 'synced')) q('synced');
    // 06 warehouse
    if (rise(S, 'ping', .95)) q('ping');
    if (rise(S, 'approve')) q('approve');
    if (rise(S, 'door', .2)) q('door');
    if (rise(S, 'truck', .03)) q('horn');
    if (rise(S, 'restock')) q('delivery');
    // 07 growth
    for (const k of ['drop1', 'drop2', 'drop3']) if (k in S && rise(S, k, .95)) q('thud');
    // 08 owner app: devices power up, data streams in, every new sale ticks
    if (rise(S, 'devices', .4)) q('devices');
    if (rise(S, 'stream', .1)) q('streamStart');
    if (rise(S, 'dash', .95)) q('dashReady');
    if (S.devices > .5 && S.stream > .05) {
      const now = performance.now();
      if (now > nextBlip) { q('blip', S.stream); nextBlip = now + (140 + Math.random() * 220) / Math.max(.25, S.stream); }
    }
    if (S.devices > .5 && S.dash > .5 && S.stream > .5 && info.time != null) {
      const tick = Math.floor(info.time * 1.6);          // the laptop's sales figure steps at this rate
      if (saleTick !== -1 && tick !== saleTick) q('sale');
      saleTick = tick;
    } else saleTick = -1;
    // 10–11
    if ('shield' in S && rise(S, 'shield', .5)) q('shield');
    if (rise(S, 'voice', .2)) q('voice');

    if (fire.length <= 3) fire.forEach(f => f());
    fire.length = 0;

    // engine follows how fast the truck is moving along its route
    const v = Math.abs(S.truck - lastTruck) / Math.max(dt, 1 / 120); lastTruck = S.truck;
    const moving = S.truck > .005 && S.truck < .995;
    const target = moving ? Math.min(.55, .12 + v * .9) : (S.load > .05 && S.truck < .005 ? .06 : 0);
    engine.gain.setTargetAtTime(target, t, .15);
    engFilter.frequency.setTargetAtTime(180 + Math.min(500, v * 900), t, .15);
    engine.userData.e1.frequency.setTargetAtTime(38 + Math.min(40, v * 60), t, .2);
  }

  // thunder: a sharp crack for a near strike, then a long low roll
  function thunder(k = 1) {
    if (!on || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (k > .7) noise(t, .35, { freq: 2400, type: 'highpass', q: .3, gain: .12 * k });
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(90, t + 3.2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9 * k, t + .12 + (1 - k) * .5);
    g.gain.setTargetAtTime(.35 * k, t + .5, .4); g.gain.exponentialRampToValueAtTime(.0001, t + 4.2);
    s.connect(f).connect(g).connect(sfx); s.start(t, Math.random()); s.stop(t + 4.3);
  }

  // quiet the narrator, e.g. while the visitor talks to the assistant
  function hush() { if (ctx && voSrc) stopVo(.25); }

  const cue = (name, ...a) => { if (on && FX[name]) q(name, ...a); };
  // a festival is on: fetch the firework recordings now (or as soon as sound starts)
  function prepFest() { fwWanted = true; if (ctx) loadFw(); }
  // lower the city ambience (1 = normal), e.g. while another section brings its own sound
  function bed(k) { bedK = k; if (ctx && ambience) { const t = ctx.currentTime; amb.gain.cancelScheduledValues(t); amb.gain.setTargetAtTime((voSrc ? .22 : .55) * k, t, .6); } }
  return {
    update, setChapter, enable, disable, hush, thunder, cue, pattas, prepFest, bed, get on() { return on; },
    // narration status, for the auto-scroll tour: is chapter i's line playing?
    voBusy: i => !!voSrc && voIdx === i,
    narrates: () => narration && on && started,
    // for other sound makers on the page: they share this context and the on/off fade
    get ctx() { return ctx; },
    get live() { return on && started && !!ctx && ctx.state === 'running'; },
    get bus() { if (!ext) { ext = ctx.createGain(); ext.gain.value = 1; ext.connect(master); } return ext; },
  };
}
