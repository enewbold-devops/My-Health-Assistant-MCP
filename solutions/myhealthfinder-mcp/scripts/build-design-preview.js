import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

// This fixture-only artifact is separate from the registered MCP widget.
const target = process.argv[2] || '/workspace/myhealthfinder-discovery-preview.html';
const result = await build({ entryPoints: ['ui/design/preview.jsx'], bundle: true, write: false, minify: true, format: 'iife', outdir: 'ui/design/build', loader: { '.jsx': 'jsx' } });
const js = result.outputFiles.find(file => file.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = result.outputFiles.find(file => file.path.endsWith('.css')).text.replaceAll('</style', '<\\/style');
await writeFile(target, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyHealthfinder Discovery Card Preview</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n`);
console.log(`Fixture-only design preview: ${target}`);
