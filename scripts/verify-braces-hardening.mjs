import assert from 'node:assert/strict';
import braces from 'braces';
import upstream from '../vendor/braces-hardened/upstream.cjs';
import { createRequire } from 'node:module';
import micromatch from 'micromatch';
const require = createRequire(import.meta.url);
const installed = JSON.parse(await (await import('node:fs/promises')).readFile(require.resolve('braces/package.json'), 'utf8'));
assert.equal(installed.name, '@teosfer/braces-hardened');
for (const consumer of ['micromatch', 'chokidar']) {
  const consumerRequire = createRequire(require.resolve(consumer));
  assert.equal(consumerRequire('braces'), braces, `${consumer} must use the guarded fork`);
}
const patterns = [
  'app/**/*.{js,ts,jsx,tsx,mdx}',
  './components/**/*.{js,ts,jsx,tsx,mdx}',
  'file-{1..10}.ts', 'file-{01..03}.ts', '{a,{b,c},d}',
  'a/{b,c}/d', '{a,b}{c,d}', 'plain', '', '\\{a,b\\}',
  'test/[a-z]/{one,two}', 'test/(a|b)/{one,two}',
  '{a', 'a}', '{a..z..2}', '{-2..2}',
];
for (let i = 0; i < 200; i++) patterns.push(`src/${i}/{a,b,{c,d}}/*.{ts,tsx}`);
for (const pattern of patterns) {
  for (const options of [{}, { expand: true }, { expand: true, nodupes: true, noempty: true }, { escapeInvalid: true }]) {
    assert.deepEqual(braces(pattern, options), upstream(pattern, options));
  }
  assert.equal(braces.compile(pattern), upstream.compile(pattern));
  assert.equal(braces.stringify(pattern), upstream.stringify(pattern));
}
const adversarial = [
  '{'.repeat(10000) + 'x' + '}'.repeat(10000),
  '('.repeat(10000) + 'x' + ')'.repeat(10000),
  '['.repeat(10000) + 'x' + ']'.repeat(10000),
  '{\\}'.repeat(10000),
  '{]'.repeat(10000),
];
const limited = (fn) => assert.throws(fn, (error) => error.code === 'TEOSFER_BRACES_LIMIT');
for (const pattern of adversarial) {
  limited(() => braces(pattern));
  limited(() => braces(['safe', pattern]));
  for (const method of ['parse', 'compile', 'expand', 'stringify', 'create']) {
    limited(() => braces[method](pattern, { maxLength: Infinity }));
  }
}
let ast = { type: 'text', value: 'x' };
for (let i = 0; i < 10000; i++) ast = { type: 'root', nodes: [ast] };
const cycle = { type: 'root', nodes: [] };
cycle.nodes.push(cycle);
for (const method of ['compile', 'expand', 'stringify']) {
  limited(() => braces[method](ast));
  limited(() => braces[method](cycle));
}
assert.deepEqual(micromatch(['a.ts', 'b.tsx', 'c.js'], '*.{ts,tsx}'), ['a.ts', 'b.tsx']);
console.log('PASS: guarded dependency installed; normal globs preserved; nested, escaped and cyclic inputs rejected.');
