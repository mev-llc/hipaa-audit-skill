import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CANARY, foreignRecordsServed, leaks, riskySource, routesOpenWithoutSession } from '../skills/hipaa-dev/tests/guards.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const route = { method: 'GET', path: '/forms/1' };

test('a leak is found in plain, encoded and reformatted text', () => {
  assert.deepEqual(leaks(`Hello ${CANARY.lastName.toUpperCase()}`), ['lastName']);
  assert.deepEqual(leaks('/search?phone=%2B1%20555%20010%204477'), ['phone']);
  assert.deepEqual(leaks('/search?phone=(555)+010-4477'), ['phone']);
  assert.deepEqual(leaks('born 02/27/1931'), ['birthDate']);
  for (const date of ['1931-02-27 08:15', '1931-02-27T00:00:00Z', '2/27/1931', '27.02.1931 10', '19310227', '02%2F27%2F1931'])
    assert.deepEqual(leaks(`born ${date}`), ['birthDate'], date);
  assert.deepEqual(leaks('50% off, /search?email=zyxandra.quillfeather%40example.test'), ['firstName', 'lastName', 'email']);
  assert.deepEqual(leaks('%E0%A4%A /search?name=%51uillfeather'), ['lastName']);
  assert.deepEqual(leaks('id 9193102271'), []);
  assert.deepEqual(leaks({ note: CANARY.note }), ['note']);
  assert.deepEqual(leaks('100% done, form 5550, 1044, 77'), []);
});

test('an open route, a stale exception and an empty list are reported', async () => {
  assert.deepEqual(await routesOpenWithoutSession([route], () => ({ status: 200 })), ['GET /forms/1 answered 200 without a session']);
  assert.match((await routesOpenWithoutSession([route], () => ({ status: 401 }), { 'GET /old': 'gone' })).join(), /GET \/old is listed as public but does not exist/);
  assert.match((await routesOpenWithoutSession([route], () => ({ status: 200 }), { 'GET /forms/1': ' ' })).join(), /without a reason/);
  assert.equal((await routesOpenWithoutSession([], () => ({ status: 401 }))).length, 1);
});

test("another person's record is reported by its status and by its content", async () => {
  const cases = [{ who: 'b', route }];
  assert.match((await foreignRecordsServed(cases, () => ({ status: 200, body: CANARY }))).join(), /answered 200.*shows firstName/);
  assert.match((await foreignRecordsServed(cases, () => ({ status: 404, body: `no access to ${CANARY.lastName}` }))).join(), /shows lastName/);
  assert.deepEqual(await foreignRecordsServed(cases, () => ({ status: 403 })), []);
  assert.equal((await foreignRecordsServed([], () => ({ status: 403 }))).length, 1);
});

test('risky source lines are reported, safe ones are not', () => {
  const found = (text) => riskySource([{ file: 'a.js', text }]).length;
  for (const bad of ["localStorage.setItem('draft', form)", "url.searchParams.set('phone', phone)", 'fetch(`/s?lastName=${q}`)', 'logger.info("saved", req.body)', 'console.log(patient)', 'console.log(`saved ${patient}`)', "console.log('patient', patient)"])
    assert.equal(found(bad), 1, bad);
  for (const good of ["localStorage.getItem('lang')", 'fetch(`/forms/${id}?page=2`)', 'logger.info("saved", patient.id)', 'logger.info("saved", patientId)', "console.error('[patient-intake] failed:', code)", 'console.warn(`patient list: ${count}`)'])
    assert.equal(found(good), 0, good);
});

test('an allowed line needs a reason and must still exist', () => {
  const files = [{ file: 'a.js', text: "localStorage.setItem('lang', 'en')" }];
  const key = `a.js: stored on the device: ${files[0].text}`;
  assert.deepEqual(riskySource(files, { [key]: 'the interface language' }), []);
  assert.ok(riskySource(files, { [key]: '' }).length > 0);
  const second = [{ file: 'a.js', text: `${files[0].text}\nlocalStorage.setItem('draft', form)` }];
  assert.deepEqual(riskySource(second, { [key]: 'the interface language' }), ['a.js:2 stored on the device']);
  assert.match(riskySource([{ file: 'a.js', text: '' }], { [key]: 'the interface language' }).join(), /no longer found/);
});

test('the rules name only controls of the audit catalog', () => {
  const ids = new Set(JSON.parse(read('../skills/hipaa-audit/rules.json')).rules.map((rule) => rule.id));
  const named = [...read('../skills/hipaa-dev/rules.md').matchAll(/\[([a-z][a-z\-,\s]+)\]/g)].flatMap((match) => match[1].split(',').map((id) => id.trim()));
  assert.ok(named.length > 20);
  assert.deepEqual(named.filter((id) => !ids.has(id)), []);
});
