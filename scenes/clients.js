/* eslint-disable */
// /clients: the 87,000 lights (scenes/lights.js) as a page of its own, with the main site's header and Sound button.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createSound } from './audio.js';
import { mountLights } from './lights.js';
import { createTour, lightsStops } from './tour.js';

export default async function init() {
  gsap.registerPlugin(ScrollTrigger);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    window.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  }
  const sound = createSound({ button: document.querySelector('.snd'), narration: false, ambience: false, askText: 'Every light that switches on plays a note.' });
  window.__sound = sound;   // for debugging in the console
  const bar = document.querySelector('.cl-progress i');
  const lt = document.querySelector('.lt');
  createTour({ button: document.querySelector('.tour'), lenis: window.lenis || null, sound, stops: () => lightsStops(lt) });
  await mountLights({ root: document.querySelector('.lt'), sound, onProgress: p => { bar.style.width = (p * 100).toFixed(2) + '%'; } });
}
