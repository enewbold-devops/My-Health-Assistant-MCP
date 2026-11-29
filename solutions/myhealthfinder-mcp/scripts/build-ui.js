import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['ui/src/app.jsx'], bundle: true, write: false, minify: true,
  format: 'iife', outdir: 'ui/build', loader: { '.jsx': 'jsx' },
  // The SDK transport otherwise logs complete tool messages in the browser.
  pure: ['console.debug']
});
const js = result.outputFiles.find(file => file.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = result.outputFiles.find(file => file.path.endsWith('.css')).text.replaceAll('</style', '<\\/style');
await writeFile('ui/topics.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyHealthfinder</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n`);
