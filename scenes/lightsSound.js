/* Sound for the 87,000 lights. Every client that lights up plays a note:
   - the first few lights each ring one note of a rising A-major pentatonic scale, like a music box;
   - as the town grows the notes turn into a shimmering rain of glass, over a chord that swells and opens up;
   - when the lights lift off, a rising harp glissando and a rush of air;
   - when they settle into "87,000+", a bloom: a deep pulse, a bell chord and falling sparkles;
   - when the green light (your shop) lands on the "+", its own two-note chime.
   It rides on the page's sound engine (scenes/audio.js), so the Sound button turns it on and off.
   All synthesised with Web Audio, in the same key (A) as the main page's ambient chord. */

const A3 = 220;
const PENT = [0, 2, 4, 7, 9];                       // major pentatonic, in semitones
const note = (k, base = A3) => base * Math.pow(2, (PENT[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5)) / 12);
const hz = st => A3 * Math.pow(2, st / 12);
const LOG_MAX = Math.log(87000);

export function createLightsSound(sound) {
  let ctx = null, bus, out, drone, droneF, air, white;
  const prev = { n: 1, form: 0, you: 0 };
  let budget = 0, shopRung = false, wasVis = null;

  function build() {
    ctx = sound.ctx;
    out = ctx.createGain(); out.gain.value = .9; out.connect(sound.bus);
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(out);

    // a long, airy hall: every note hangs in the air a little, like lights in a night sky
    const len = Math.floor(ctx.sampleRate * 3.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const hall = ctx.createConvolver(); hall.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = .5;
    bus.connect(hall); hall.connect(wet).connect(out);

    white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wd = white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

    // the town's chord: A add9, soft detuned saws through a filter that opens as the town grows
    droneF = ctx.createBiquadFilter(); droneF.type = 'lowpass'; droneF.frequency.value = 200; droneF.Q.value = .6;
    drone = ctx.createGain(); drone.gain.value = 0;
    droneF.connect(drone).connect(bus);
    [55, 82.41, 110, 138.59, 164.81, 246.94, 329.63].forEach((f, i) => {
      [-7, 7].forEach(cents => {
        const o = ctx.createOscillator(); o.type = i < 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
        const g = ctx.createGain(); g.gain.value = (i < 2 ? .5 : .16) / (1 + i * .25);
        o.connect(g).connect(droneF); o.start();
      });
    });
    // air: a soft high shimmer that thickens with the number of lights
    const as = ctx.createBufferSource(); as.buffer = white; as.loop = true;
    const af = ctx.createBiquadFilter(); af.type = 'bandpass'; af.frequency.value = 7000; af.Q.value = .8;
    air = ctx.createGain(); air.gain.value = 0;
    as.connect(af).connect(air).connect(bus); as.start();
  }

  /* ---------- voices ---------- */
  function panned(p) {
    if (!p || !ctx.createStereoPanner) return bus;
    const n = ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(bus); return n;
  }
  function env(g, t0, peak, attack, dur) {
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + attack); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  }
  // a glass "plink": a sine with a faint, slightly sharp overtone
  function plink(f, t0, gain = .06, pan = 0, dur = 1.4) {
    const dest = panned(pan);
    [[1, 1, 'sine'], [2.005, .28, 'sine'], [3.01, .08, 'triangle']].forEach(([m, a, type]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f * m;
      env(g, t0, gain * a, .004, dur / Math.sqrt(m)); o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + .05);
    });
  }
  // a struck bell: a few inharmonic partials
  function bell(f, t0, gain = .1, pan = 0) {
    const dest = panned(pan);
    [[1, 1], [2.76, .45], [5.4, .22], [8.93, .1]].forEach(([m, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
      env(g, t0, gain * a, .002, 2.6 / Math.sqrt(m)); o.connect(g).connect(dest); o.start(t0); o.stop(t0 + 2.7);
    });
  }
  function rush(t0, dur, from, to, gain) {
    const s = ctx.createBufferSource(); s.buffer = white;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    s.connect(f).connect(g).connect(bus); s.start(t0, Math.random()); s.stop(t0 + dur + .05);
  }
  function glide(f0, f1, t0, dur, gain, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * .4); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + .05);
  }
  function pad(freqs, t0, gain, attack, dur) {
    freqs.forEach((f, i) => [-5, 5].forEach(c => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = c;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain / (1 + i * .3), t0 + attack); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + .05);
    }));
  }

  /* ---------- moments ---------- */
  const FX = {
    // the opening shop switches on: a shop-door bell
    shop(t) { bell(hz(7) * 2, t, .09, -.2); bell(hz(4) * 2, t + .28, .08, .2); },
    // lift-off: the lights rise as a harp glissando, with a rush of air underneath
    lift(t) {
      rush(t, 2.4, 260, 7000, .11);
      for (let i = 0; i < 22; i++) plink(note(i, A3 / 2), t + i * .07 + Math.random() * .02, .05 + i * .0016, (i % 2 ? 1 : -1) * (.2 + i * .03), 1.6);
    },
    // "87,000+" forms: a deep pulse, a bell chord and falling sparkles
    bloom(t) {
      glide(110, 46, t, 1.4, .26);
      pad([hz(-12), hz(-5), hz(0), hz(4), hz(7), hz(14)], t, .045, .5, 4.5);
      [0, 4, 7, 12, 16, 19].forEach((st, i) => bell(hz(st) * 2, t + .05 + i * .06, .07, (i - 2.5) * .25));
      for (let i = 0; i < 12; i++) plink(note(19 - i, A3 * 2), t + .5 + i * .09, .03, Math.random() * 1.6 - .8, 1.2);
    },
    // all 87,000 lit: a small rising triad
    full(t) { [0, 4, 7].forEach((st, i) => bell(hz(st + 12) * 2, t + i * .11, .05, (i - 1) * .4)); },
    // your shop's light sets off
    launch(t) { glide(440, 1760, t, 1.1, .045); rush(t, .9, 1200, 5200, .03); },
    // and lands on the "+": its own bright two-note chime, a shimmer and a warm thump
    land(t) {
      glide(150, 60, t, .5, .2);
      bell(hz(19) * 2, t, .12, .3); bell(hz(24) * 2, t + .14, .12, .3);
      for (let i = 0; i < 7; i++) plink(hz(24 + PENT[i % 5]) * 2 * (i > 4 ? 2 : 1), t + .25 + i * .045, .022, .3 + Math.random() * .4, .6);
      pad([hz(0), hz(4), hz(7), hz(11)], t + .1, .03, .3, 3);
    },
  };

  /* ---------- per frame ---------- */
  function update({ n, form, you, visible }) {
    if (!sound.live) { prev.n = n; prev.form = form; prev.you = you; return; }
    if (!ctx) build();
    const t = ctx.currentTime;
    const lv = Math.log(Math.max(1, n)) / LOG_MAX;
    const v = visible ? 1 : 0;
    // on the main page, the city ambience steps back while the lights play
    if (visible !== wasVis) { wasVis = visible; sound.bed?.(visible ? .3 : 1); }

    drone.gain.setTargetAtTime(v * (.008 + .04 * lv * (1 - form) + .03 * form), t, .6);
    droneF.frequency.setTargetAtTime(160 + 2400 * lv * (1 - form) + 1600 * form, t, .5);
    air.gain.setTargetAtTime(v * .05 * lv * lv * (1 - form), t, .6);

    if (visible) {
      const jumps = [];   // a jump across chapters (a link, a fast fling) fires only the last moment
      if (!shopRung && n > 1.02) { shopRung = true; jumps.push('shop'); }
      if (n <= 1.01) shopRung = false;

      // each new light plays a note
      if (n > prev.n && form < .05) {
        if (n < 40) {
          const from = Math.floor(prev.n), to = Math.min(Math.floor(n), from + 4);
          for (let k = from + 1; k <= to; k++) plink(note(k + 4), t + (k - from - 1) * .07, .07, Math.sin(k * 1.7) * .7, 1.8);
        } else {
          budget += (Math.log(n) - Math.log(Math.max(1, prev.n))) * 26;
          let c = 0;
          while (budget >= 1 && c < 4) {
            budget -= 1; c++;
            const k = 5 + Math.floor(Math.random() * (6 + lv * 8));
            plink(note(k), t + Math.random() * .08, .05 - .028 * lv, Math.random() * 1.8 - .9, 1.1);
          }
        }
        if (prev.n < 86999 && n >= 86999) jumps.push('full');
      }
      if (prev.form < .03 && form >= .03) jumps.push('lift');
      if (prev.form < .97 && form >= .97) jumps.push('bloom');
      if (prev.you < .05 && you >= .05) jumps.push('launch');
      if (prev.you < .97 && you >= .97) jumps.push('land');
      if (jumps.length) FX[jumps[jumps.length - 1]](t + .02);
    }
    prev.n = n; prev.form = form; prev.you = you;
  }

  return { update };
}
