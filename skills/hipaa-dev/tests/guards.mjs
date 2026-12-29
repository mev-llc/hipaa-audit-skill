// Guard checks for an app that holds patient data. Plain JavaScript, no dependencies: use them from any test runner.
// Each returns a list of problems; an empty list means these checks found none, not that the app is safe.

// A made-up patient. Send it through the real code, then look for it where it must not be.
export const CANARY = {
  firstName: 'Zyxandra',
  lastName: 'Quillfeather',
  birthDate: '1931-02-27',
  phone: '+1 555 010 4477',
  email: 'zyxandra.quillfeather@example.test',
  note: 'canary-note-7f3a',
};

// Each escaped run is decoded by itself: one stray "%" must not hide the rest of the text.
const decode = (text) =>
  text.replace(/\+/g, ' ').replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
const digits = (text) => text.replace(/\D/g, '');

// The names of the canary fields that show in a log line, an address, a message or a reply.
export function leaks(output, canary = CANARY) {
  const raw = typeof output === 'string' ? output : (JSON.stringify(output) ?? '');
  const text = `${raw}\n${decode(raw)}`.toLowerCase();
  // Numbers are compared per group, so that digits of unrelated ids do not join into a phone number.
  const numbers = (text.match(/\+?\d[\d\s().\-/]*/g) ?? []).map(digits);
  return Object.entries(canary)
    .filter(([field, value]) => {
      const wanted = String(value).toLowerCase();
      if (text.includes(wanted)) return true;
      if (field === 'phone') return numbers.some((n) => n.includes(digits(wanted).slice(-10)));
      if (field === 'birthDate') {
        const [y, m, d] = wanted.split('-').map((part) => `0?${Number(part)}`);
        const forms = [[y, m, d], [m, d, y], [d, m, y]].map((parts) => parts.join('\\D?'));
        return new RegExp(`(?<!\\d)(?:${forms.join('|')})(?!\\d)`).test(text);
      }
      return false;
    })
    .map(([field]) => field);
}

const name = (route) => `${route.method} ${route.path}`;

// Calls every route without a session. `call` is (route) => ({ status }). `open` maps "GET /health" to the reason it is public.
export async function routesOpenWithoutSession(routes, call, open = {}) {
  if (!routes.length) return ['no routes were given: the check looked at nothing'];
  const problems = [];
  for (const route of routes) {
    if (open[name(route)]) continue;
    const { status } = await call(route);
    if (status !== 401 && status !== 403) problems.push(`${name(route)} answered ${status} without a session`);
  }
  const known = new Set(routes.map(name));
  for (const [route, reason] of Object.entries(open)) {
    if (!known.has(route)) problems.push(`${route} is listed as public but does not exist`);
    if (!String(reason).trim()) problems.push(`${route} is public without a reason`);
  }
  return problems;
}

// Each case is a signed-in person and a record that is not theirs: { who, route }. `call` is (case) => ({ status, body }).
export async function foreignRecordsServed(cases, call, canary = CANARY) {
  if (!cases.length) return ['no cases were given: the check looked at nothing'];
  const problems = [];
  for (const item of cases) {
    const { status, body } = await call(item);
    const what = `${item.who}: ${name(item.route)}`;
    if (status !== 403 && status !== 404) problems.push(`${what} answered ${status}`);
    const seen = leaks(body ?? '', canary);
    if (seen.length) problems.push(`${what} shows ${seen.join(', ')}`);
  }
  return problems;
}

const FIELD = '(?:first_?name|last_?name|full_?name|patient_?name|dob|birth_?date|date_?of_?birth|phone|email|ssn|mrn|diagnosis)';
const PATTERNS = [
  ['stored on the device', /\b(?:localStorage|sessionStorage|AsyncStorage)\s*\.\s*setItem\s*\(|\bindexedDB\s*\.\s*open\s*\(/],
  ['patient field in an address', new RegExp(`[?&]${FIELD}=|searchParams\\s*\\.\\s*(?:set|append)\\s*\\(\\s*['"\`]${FIELD}['"\`]`, 'i')],
  ['whole object in a log', /\b(?:console|logger|log)\s*\.\s*(?:log|info|warn|error|debug)\s*\([^)]*\b(?:req(?:uest)?\.body|patient|formData)\b(?!\s*\??\.\s*id\b|Id\b)/i],
];

// A log line may mention a patient in its fixed text; only what is put into it counts.
const withoutFixedText = (line) =>
  line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''").replace(/`(?:[^`\\]|\\.)*`/g, (text) => (text.match(/\$\{[^}]*\}/g) ?? []).join(' '));

// Reads source lines for known risky forms. `files` is [{ file, text }]. `allow` maps "file: problem: the trimmed line" to the reason it is fine.
// It knows only these forms and cannot follow a value through variables: the canary checks above are the stronger ones.
export function riskySource(files, allow = {}) {
  if (!files.length) return ['no files were given: the check looked at nothing'];
  const problems = [];
  const used = new Set();
  for (const { file, text } of files)
    text.split('\n').forEach((line, i) => {
      for (const [problem, pattern] of PATTERNS) {
        if (!pattern.test(problem === 'whole object in a log' ? withoutFixedText(line) : line)) continue;
        const key = `${file}: ${problem}: ${line.trim()}`;
        if (String(allow[key] ?? '').trim()) used.add(key);
        else problems.push(`${file}:${i + 1} ${problem}`);
      }
    });
  for (const key of Object.keys(allow)) if (!used.has(key)) problems.push(`"${key}" is allowed but no longer found, or has no reason`);
  return problems;
}
