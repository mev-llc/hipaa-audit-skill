// A sample to copy. The app below is made up: replace it with your routes, your sign-in and your message builders.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CANARY, foreignRecordsServed, leaks, riskySource, routesOpenWithoutSession } from './guards.mjs';

const forms = { 'form-1': { owner: 'patient-a', ...CANARY } };
const logs = [];
const routes = [
  { method: 'GET', path: '/health' },
  { method: 'GET', path: '/forms/form-1' },
  { method: 'PUT', path: '/forms/form-1' },
];
function app({ method, path }, user) {
  if (path === '/health') return { status: 200, body: 'ok' };
  if (!user) return { status: 401 };
  const id = path.split('/').pop();
  logs.push(JSON.stringify({ user, method, id }));
  if (forms[id]?.owner !== user) return { status: 404, body: { error: 'Not found' } };
  return { status: 200, body: forms[id] };
}
const reminder = (id) => ({ subject: 'You have a new message', text: `Sign in to read it: https://app.example.test/forms/${id}` });

test('every route needs a session', async () =>
  assert.deepEqual(await routesOpenWithoutSession(routes, (route) => app(route), { 'GET /health': 'monitoring, returns no data' }), []));

test('a patient cannot open or change the form of another patient', async () => {
  const cases = routes.slice(1).map((route) => ({ who: 'patient-b', route }));
  assert.deepEqual(await foreignRecordsServed(cases, ({ who, route }) => app(route, who)), []);
});

test('the owner opens the form, and the log holds no patient data', () => {
  logs.length = 0;
  assert.equal(app(routes[1], 'patient-a').body.lastName, CANARY.lastName);
  assert.equal(logs.length, 1);
  assert.deepEqual(leaks(logs.join('\n')), []);
});

test('the reminder holds no patient data', () => assert.deepEqual(leaks(reminder('form-1')), []));

test('the source has none of the known risky forms', () => {
  // In a project, read the files of the source folder here.
  const files = [{ file: 'web/search.js', text: "fetch('/api/search', { method: 'POST', body })" }];
  assert.deepEqual(riskySource(files), []);
});
