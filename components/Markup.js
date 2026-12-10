import fs from 'fs';
import path from 'path';

// Renders a page's original HTML markup unchanged (server-side, at build time), so every
// class, id and data-attribute the GSAP / ScrollTrigger code targets stays exactly as before.
// `display: contents` means this wrapper creates no box and does not affect layout.
export default function Markup({ name }) {
  const html = fs.readFileSync(path.join(process.cwd(), 'content', `${name}.html`), 'utf8');
  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
