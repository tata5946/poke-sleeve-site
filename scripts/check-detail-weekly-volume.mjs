import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const template = await readFile(path.join(root, 'detail.html'), 'utf8');
const source = [...template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
  .find(match => !/\bsrc=/.test(match[1]) && match[2].includes('function buildAiMarketDiagnosis'))[2];
const data = JSON.parse(await readFile(path.join(root, 'data.json'), 'utf8'));
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, { innerHTML: '', querySelector: () => null });
  return elements.get(id);
};
let mobile = false;
const context = createContext({
  console, URL, URLSearchParams, Date, Intl, setTimeout, clearTimeout,
  window: { matchMedia: () => ({ matches: mobile }), addEventListener() {}, common: null },
  document: { getElementById: element, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], baseURI: 'https://pokesuri-navi.com/' },
  location: { href: 'https://pokesuri-navi.com/', search: '', pathname: '/' },
  navigator: {}, localStorage: { getItem: () => null },
  fetch: () => { throw new Error('Chart verification must not request data'); }
});
runInContext(await readFile(path.join(root, 'assets/pricing.js'), 'utf8') + '\n' + source, context);
function render(points, mode) {
  context.points = points;
  context.mode = mode;
  runInContext('renderPriceAreaChart("weeklyChart", "価格推移", points, mode)', context);
  return element('weeklyChart').innerHTML;
}
const twoPoints = [
  { type: 'weekly', date: '2026-09-21', price: 1800, count: 8 },
  { type: 'weekly', date: '2026-09-28', price: 1777, count: 4 }
];
const periods = ['3m', 'monthly', 'all'];
const volumeCounts = chart => [...chart.matchAll(/data-volume-count="(\d+)"/g)]
  .map(match => Number(match[1]));

for (mobile of [false, true]) {
  for (const mode of periods) {
    const chart = render(twoPoints, mode);
    assert.deepEqual(volumeCounts(chart), [8, 4], `${mode}: both endpoints must have volume bars`);
    assert.match(chart, />8件<\/text>/);
    assert.match(chart, />4件<\/text>/);
    const uncounted = twoPoints.map(point => ({ ...point, count: null }));
    assert.doesNotMatch(render(uncounted, mode), /chart-volume-bar|\d+件|NaN/);

    context.mode = mode;
    context.point = twoPoints[0];
    runInContext('renderSinglePriceCard("weeklyChart", point, mode)', context);
    if (mode === '3m') assert.match(element('weeklyChart').innerHTML, /8件/);
    else assert.doesNotMatch(element('weeklyChart').innerHTML, /取引件数/);
  }
}
let checked = 0;
for (const sleeve of data.sleeves) {
  context.sleeve = sleeve;
  for (const mode of periods) {
    context.mode = mode;
    const points = runInContext('getSeriesForMode(sleeve, mode)', context);
    if (points.length < 2) continue;
    const chart = render(points, mode);
    assert.deepEqual(volumeCounts(chart), Array.from(points.filter(point => point.count > 0), point => point.count), `${sleeve.id}: ${mode}`);
    checked++;
  }
  const id = String(sleeve.id);
  const route = /^\d{6,7}$/.test(id) ? '4521329' + id : id;
  const page = await readFile(path.join(root, 'sleeve', route, 'index.html'), 'utf8');
  for (const [start, end] of [['renderSinglePriceCard', 'getSleeveCategoryTexts'], ['renderPriceAreaChart', 'getSeriesForMode']]) {
    const pattern = new RegExp(`    function ${start}\\([\\s\\S]*?(?=    function ${end}\\()`);
    assert.equal(page.match(pattern)?.[0], template.match(pattern)?.[0], `${id}: chart must match the template`);
  }
}
console.log(`PASS: desktop/mobile volume bars across all periods, weekly single-point counts; ${checked} real charts and ${data.sleeves.length} generated pages.`);
