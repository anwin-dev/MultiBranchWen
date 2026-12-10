// Inline <head> script copied from the original pages: hides hero copy until the 3D intro
// finishes (failsafe reveal after 8s) and always opens the story at the top.
// It runs during HTML parsing, before React hydrates, exactly as before.
const code = `document.documentElement.classList.add('pre');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
setTimeout(() => document.documentElement.classList.remove('pre'), 8000);`;

export default function PreIntro() {
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
