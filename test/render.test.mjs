import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { render, validate } from '../skills/hipaa-audit/render.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const skill = '../skills/hipaa-audit/';
const [catalog, titles, intake] = ['rules', 'titles', 'intake'].map((name) => json(`${skill}${name}.json`));
const example = () => json('../examples/audit.json');

test('the example passes the checks', () => assert.deepEqual(validate(example(), catalog, titles, intake), []));

test('a missing rule and a wrong verdict are refused', () => {
  const missing = example();
  missing.rules.pop();
  assert.match(validate(missing, catalog, titles, intake).join('\n'), /breach-notification has no result/);
  assert.match(validate({ ...example(), verdict: 'gaps' }, catalog, titles, intake).join('\n'), /verdict is "gaps"/);
});

test('the committed example page is up to date', () =>
  assert.equal(readFileSync(new URL('../examples/report.html', import.meta.url), 'utf8'), render(example(), catalog, titles, intake)));

// Runs the page's own script against a minimal document, so a script that does not parse or throws fails here.
function draw(audit) {
  const html = render(audit, catalog, titles, intake);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const data = html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1];
  const app = { innerHTML: '' };
  const document = {
    documentElement: {},
    getElementById: (id) => (id === 'data' ? { textContent: data } : id === 'app' ? app : null),
    querySelectorAll: () => [],
  };
  new Function('document', 'location', 'localStorage', 'navigator', script)(document, { hash: '' }, { getItem: () => null }, {});
  return app.innerHTML;
}

test('the page draws every rule', () => {
  const page = draw(example());
  for (const rule of catalog.rules) assert.ok(page.includes(`id="r-${rule.id}"`), rule.id);
});

test('evidence that comes from an answer is shown', () => assert.match(draw(example()), /stated \(client, 2026-12-29\)/));
