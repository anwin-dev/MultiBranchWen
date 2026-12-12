/* Auto-scroll: a button that plays the scroll story for visitors who would rather watch.
   It glides to each stop (a chapter's resting point), waits there for the narrator's line to finish
   (or long enough to read the text when sound is off), then moves on. It stops at the last stop.
   The visitor stays in charge: any wheel, touch, key press or click elsewhere stops it at once,
   and the button stops and restarts it. It never starts by itself. */

const sleep = ms => new Promise(r => setTimeout(r, ms));
const ease = t => -(Math.cos(Math.PI * t) - 1) / 2;
// only the heading and the main paragraphs count, not the try-it boxes inside a chapter
const words = el => !el ? 0 : [...el.querySelectorAll(':scope > h1, :scope > h2, :scope > p')].map(e => e.textContent).join(' ').trim().split(/\s+/).filter(Boolean).length;
// time to read a stop's text: a normal reading pace (about 4.5 words a second), with a floor and a ceiling
export const readTime = el => Math.min(8, Math.max(3.5, 1 + words(el) / 4.5));

// stops for the 87,000 lights block: one per stage of the lights timeline (see scenes/lights.js)
export function lightsStops(lt) {
  const story = lt.querySelector('.lt-story'), chs = [...lt.querySelectorAll('.cl-ch .cl-in')];
  const at = t => () => lt.getBoundingClientRect().top + scrollY + t / 5.5 * (story.offsetHeight - innerHeight);
  // [timeline position, chapter text shown there]
  return [[.55, 0], [2.1, 1], [3.5, 2], [4.6, 3], [5.5, 4]].map(([t, c]) => ({ y: at(t), text: chs[c], pace: 4 }));   // slower here: the growth is the show
}

export function createTour({ button, stops, lenis = null, sound = null }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let run = 0, playing = false;
  const label = button.querySelector('.tour-t');

  function render() {
    button.classList.toggle('on', playing);
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? 'Stop auto-scroll' : 'Auto-scroll: play the story for me');
    button.title = playing ? 'Stop auto-scroll (or just scroll)' : 'Play the story for me';
    if (label) label.textContent = playing ? 'Stop' : 'Auto-scroll';
  }

  function glide(y, pace, my) {
    const dist = Math.abs(y - scrollY) / innerHeight;
    if (dist < .01) return Promise.resolve();
    if (reduce || !lenis) { scrollTo({ top: y, behavior: 'auto' }); return sleep(400); }
    const dur = Math.min(9, Math.max(1.2, dist * pace));
    return new Promise(res => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      lenis.scrollTo(y, { duration: dur, easing: ease, force: true, onComplete: fin });
      // also finish on time, in case the glide is cut short; and bail out early if stopped
      const t0 = performance.now();
      (async () => { while (!done && run === my && performance.now() - t0 < dur * 1000 + 600) await sleep(100); fin(); })();
    });
  }

  async function hold(stop, my, heardLine) {
    const t0 = performance.now(), min = readTime(stop.text) * 1000;
    const vo = stop.vo;
    if (vo != null && sound?.narrates?.()) {
      // the narrator's line for this chapter: give it a moment to start, then let it finish
      let heard = heardLine;
      while (run === my && !heard && performance.now() - t0 < 2200) { if (sound.voBusy(vo)) heard = true; await sleep(150); }
      while (run === my && sound.voBusy(vo) && performance.now() - t0 < 40000) await sleep(200);
      if (heard) { await sleep(900); return; }
    }
    while (run === my && performance.now() - t0 < min) await sleep(150);
  }

  async function play() {
    const my = ++run; playing = true; render();
    const list = stops();
    let i = list.findIndex(s => s.y() > scrollY + innerHeight * .05);
    if (i < 0) { i = 0; }                       // at the end already: start again from the top
    for (; i < list.length; i++) {
      const st = list[i];
      // note whether this chapter's line starts while we are still gliding in
      let heard = false;
      const watch = st.vo != null && sound ? setInterval(() => { if (sound.voBusy(st.vo)) heard = true; }, 150) : 0;
      await glide(st.y(), st.pace || 2.4, my);
      clearInterval(watch);
      if (run !== my) return;
      if (i === list.length - 1) break;           // the last stop is the call to action: stop there
      await hold(st, my, heard);
      if (run !== my) return;
    }
    if (run === my) { playing = false; render(); }
  }

  function stop() {
    if (!playing) return;
    run++; playing = false; render();
    lenis?.reset?.();                             // drop the rest of the glide where it is
  }

  button.addEventListener('click', () => (playing ? stop() : play()));
  // the visitor takes over: anything that scrolls or interacts stops the tour
  const takeOver = e => { if (playing && !(e.target instanceof Element && e.target.closest('.tour'))) stop(); };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(n => window.addEventListener(n, takeOver, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  render();
  return { play, stop, get playing() { return playing; } };
}
