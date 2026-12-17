import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import config, { addFrame, root } from './vite.config.mjs';

// Builds each mock-up to one HTML file with its scripts, styles and fonts
// inside, so it can be sent to someone and opened without a server.
const require = createRequire(new URL('../packages/target-line-chart/package.json', import.meta.url));
const { build } = await import(pathToFileURL(require.resolve('vite')).href);

const output = new URL('../dist/mockups/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const name of ['spp-apr-part-b', 'spp-apr-part-c']) {
  const result = await build({
    ...config,
    configFile: false,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      target: 'es2022',
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      lib: { entry: `${root}${name}/main.ts`, formats: ['iife'], name: 'Mockup', cssFileName: 'mockup' },
    },
  });
  const files = [result].flat().flatMap((bundle) => bundle.output);
  const script = files.find((file) => file.type === 'chunk').code;
  const styles = String(files.find((file) => file.fileName.endsWith('.css')).source);
  const tag = '<script type="module" src="./main.ts"></script>';
  const page = addFrame(await readFile(`${root}${name}/index.html`, 'utf8'));
  if (!page.includes(tag)) throw new Error(`${name}/index.html does not load ./main.ts.`);
  const html = page
    .replace('</head>', () => `<style>${styles.replaceAll('</style', '<\\/style')}</style>\n  </head>`)
    .replace(tag, () => `<script>${script.replaceAll('</script', '<\\/script')}</script>`);
  await writeFile(new URL(`${name}.html`, output), html);
  console.log(`dist/mockups/${name}.html  ${(html.length / 1e6).toFixed(1)} MB`);
}
