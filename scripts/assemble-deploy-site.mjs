import { copyFile, cp, mkdir, rm, stat } from 'node:fs/promises';

// The deployed site: the docs (including the examples) at the root, each
// package's self-contained standalone demo under /demo/, and the stakeholder
// mock-ups under /reports/, which nothing in the docs links to. Run after the
// docs build (docs/dist), each package's `demo:build`, and `mockups/build.mjs`.
const root = new URL('../', import.meta.url);
const output = new URL('dist/site/', root);
const docs = new URL('docs/dist/', root);
const demos = [
	[new URL('packages/target-line-chart/demo/index.html', root), 'target-line-chart.html'],
	[new URL('packages/bar-chart/demo/index.html', root), 'bar-chart.html'],
];
const mockups = [
	['spp-apr-part-b.html', 'spp-apr'],
	['spp-apr-part-c.html', 'spp-apr-part-c'],
];

try {
	await stat(docs);
} catch {
	throw new Error(`Missing docs build at ${docs.pathname}. Run \`npm run deploy:build\`.`);
}

await rm(output, { recursive: true, force: true });
await cp(docs, output, { recursive: true });
await mkdir(new URL('demo/', output), { recursive: true });
for (const [source, name] of demos) await copyFile(source, new URL(`demo/${name}`, output));
for (const [name, page] of mockups) {
	await mkdir(new URL(`reports/${page}/`, output), { recursive: true });
	await copyFile(new URL(`dist/mockups/${name}`, root), new URL(`reports/${page}/index.html`, output));
}
