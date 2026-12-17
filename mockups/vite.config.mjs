import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Stakeholder mock-ups of reports as they would look inside ADAPT. They are
// separate from the docs site. Each page puts its report between the shared
// ADAPT frame's two halves.
export const root = fileURLToPath(new URL('.', import.meta.url));
const packages = fileURLToPath(new URL('../packages/', import.meta.url));

const frame = (name) => readFileSync(new URL(`shared/${name}.html`, import.meta.url), 'utf8');

export const addFrame = (html) =>
  html
    .replace(/<!-- adapt:start (.*?) -->/, (_, breadcrumb) =>
      frame('frame-start').replace('{{breadcrumb}}', () => breadcrumb),
    )
    .replace('<!-- adapt:end -->', () => frame('frame-end'));

export default {
  root,
  server: { host: 'localhost', port: 4333, strictPort: true, fs: { allow: ['..'] } },
  // The chart packages' own builds, as published.
  resolve: {
    alias: [
      { find: /^@mzebley-aem\/([\w-]+)\/styles\.css$/, replacement: `${packages}$1/dist/styles.css` },
      { find: /^@mzebley-aem\/([\w-]+)\/define$/, replacement: `${packages}$1/dist/define.js` },
    ],
  },
  plugins: [
    { name: 'adapt-frame', transformIndexHtml: { order: 'pre', handler: addFrame } },
  ],
};
