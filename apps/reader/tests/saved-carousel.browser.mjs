import {testModuleSpecifier} from './esm-module-specifier.mjs';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const {chromium} = await import(testModuleSpecifier(process.env.THREADSHELF_PLAYWRIGHT_MODULE || 'playwright'));
const browser = await chromium.launch({headless: true, executablePath: process.env.READER_CHROMIUM || undefined});
try {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/saved-carousel.mjs', import.meta.url))],
    outdir: 'out', bundle: true, format: 'iife', globalName: 'carouselRegression', write: false,
    loader: {'.css': 'empty'},
  });
  const page = await browser.newPage();
  await page.route(/^https?:\/\//, route => route.abort());
  await page.addScriptTag({content: result.outputFiles[0].text});
  console.log(await page.evaluate(() => carouselRegression.exerciseCarousels()));
} finally {
  await browser.close();
}
