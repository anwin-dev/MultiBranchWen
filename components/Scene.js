'use client';
import { useEffect } from 'react';

const scenes = {
  main: () => import('../scenes/main.js'),
  v2: () => import('../scenes/v2.js'),
  site: () => import('../scenes/site.js'),
  clients: () => import('../scenes/clients.js'),
};

// Runs the page's original scroll / WebGL script once, after the markup is in the DOM.
export default function Scene({ name }) {
  useEffect(() => {
    if (window.__rdScene) return; // never initialise twice
    window.__rdScene = name;
    scenes[name]().then(m => m.default()).catch(err => console.error(err));
  }, [name]);
  return null;
}
