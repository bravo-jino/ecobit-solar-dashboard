import { copyFile, mkdir } from 'node:fs/promises';

const assets = [
 'index.html',
 'station-report.js',
 'station-data.js',
 'busan-district-boundaries.js',
 'terrain-data.js',
 'building-data.js',
 'osm-buildings.bin',
 'bridge-expanded.js',
 'tree-data.js'
];
const out = new URL('../worker-assets/', import.meta.url);
await mkdir(out, {recursive:true});
await Promise.all(assets.map(file => copyFile(new URL('../' + file, import.meta.url), new URL(file, out))));
