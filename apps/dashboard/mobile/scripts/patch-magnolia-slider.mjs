// Magnolia RN 2.0.0 hardcodes the Slider root at 240pt and has no style prop.
// Keep its artwork, input and accessibility; remove this patch once upstream supports fluid sizing.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../node_modules/@highlanderrobotics/magnolia-react-native/', import.meta.url);
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
if (version !== '2.0.0') throw new Error('Recheck the full-width Slider patch for this Magnolia version.');

const file = new URL('dist/v2-slider.js', root);
const fixed = "style: { width: 240, maxWidth: '100%', gap: s['gap/slider'] }";
const fluid = "style: { width: '100%', gap: s['gap/slider'] }";
const source = await readFile(file, 'utf8');
if (source.split(fluid).length === 2 && !source.includes(fixed)) process.exit(0);
if (source.split(fixed).length !== 2 || source.includes(fluid)) throw new Error('Magnolia Slider layout did not match the pinned patch.');
await writeFile(file, source.replace(fixed, fluid));
