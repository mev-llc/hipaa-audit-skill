import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { document as clientDocument } from '../skills/hipaa-audit/document.mjs';
import { render, validate } from '../skills/hipaa-audit/render.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const skill = '../skills/hipaa-audit/';
const [catalog, titles, intake] = ['rules', 'titles', 'intake'].map((name) => json(`${skill}${name}.json`));
const example = () => json('../examples/audit.json');

test('the example passes the checks', () => assert.deepEqual(validate(example(), catalog, titles, intake), []));

test('a missing rule and a wrong verdict are refused', () => {
  const missing = example();
  missing.rules = missing.rules.filter((rule) => rule.id !== 'breach-notification');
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

test('an audit made with an older catalog is not asked for the rules added later', () => {
  const later = new Set(catalog.rules.filter((rule) => rule.since).map((rule) => rule.id));
  assert.ok(later.size > 0);
  const old = { ...example(), catalog: '2026-01-01' };
  old.rules = old.rules.filter((rule) => !later.has(rule.id));
  assert.deepEqual(validate(old, catalog, titles, intake), []);
});

test('a ticket that covers a part must say what is left', () => {
  const audit = example();
  const ticket = { key: 'APP-1', title: 'A ticket', url: 'https://example.com/APP-1', covers: 'part' };
  audit.rules[0].tracked = [ticket];
  assert.match(validate(audit, catalog, titles, intake).join('\n'), /tracked\[0\]\.left/);
  audit.rules[0].tracked = [{ ...ticket, left: { en: 'The rest.', uk: 'Решта.' } }];
  assert.deepEqual(validate(audit, catalog, titles, intake), []);
});

test('reading code does not count as a live check', () => {
  const audit = example();
  audit.rules[0].liveCheck = { state: 'code-only', date: '2026-12-29' };
  assert.match(validate(audit, catalog, titles, intake).join('\n'), /reading code is not a live check/);
});

test('a control seen in a running environment needs no evidence from the code', () => {
  const audit = example();
  const rule = audit.rules.find((r) => r.id === 'transmission-security');
  rule.evidence = [];
  assert.match(validate(audit, catalog, titles, intake).join('\n'), /transmission-security.*needs evidence/);
  const words = { en: 'Seen.', uk: 'Перевірено.' };
  rule.liveCheck = { state: 'seen', where: words, note: words, date: '2026-12-29' };
  assert.deepEqual(validate(audit, catalog, titles, intake), []);
});

test('the committed client documents are up to date and hold every finding', () => {
  for (const lang of ['en', 'uk']) {
    const text = clientDocument(example(), catalog, titles, intake, lang);
    assert.equal(readFileSync(new URL(`../examples/hipaa-report.${lang}.md`, import.meta.url), 'utf8'), text);
    for (const rule of example().rules.filter((r) => ['fail', 'partial'].includes(r.status))) assert.ok(text.includes(rule.finding[lang].slice(0, 20)), rule.id);
    for (const rule of example().rules.filter((r) => ['unknown', 'ask'].includes(r.status))) assert.ok(text.includes(rule.fix[lang].slice(0, 20)), rule.id);
  }
});

test('text from the audited app cannot break the client document', () => {
  const audit = example();
  audit.vendors[0].name = 'A | [b](https://evil.example)\n# c';
  assert.ok(clientDocument(audit, catalog, titles, intake, 'en').includes('**A \\| \\[b\\](https://evil.example) \\# c**'));
});

test('a gap needs a severity', () => {
  const audit = example();
  delete audit.rules.find((r) => r.status === 'fail').severity;
  assert.match(validate(audit, catalog, titles, intake).join('\n'), /needs a severity/);
});

test('a lab that treats the patient needs no BAA, and no other vendor can claim that', () => {
  const words = { en: 'It treats the patient.', uk: 'Вона лікує пацієнта.' };
  const lab = { name: 'Example Lab', purpose: words, seesPhi: 'yes', baa: 'not-needed', exempt: 'treatment', note: words, action: words };
  const audit = example();
  audit.vendors.push(lab);
  assert.deepEqual(validate(audit, catalog, titles, intake), []);
  assert.match(draw(audit), /2 of 2 vendors/);
  audit.vendors.push({ ...lab, exempt: 'conduit' });
  assert.match(validate(audit, catalog, titles, intake).join('\n'), /exempt is only "treatment"/);
});

test('the README and the plugin name the real number of controls', () => {
  for (const file of ['../README.md', '../.claude-plugin/plugin.json', `${skill}SKILL.md`])
    assert.match(readFileSync(new URL(file, import.meta.url), 'utf8'), new RegExp(`\\b${catalog.rules.length} (HIPAA )?controls`), file);
});
