#!/usr/bin/env node
// Writes the client document of an audit as Markdown, one file per language: what was found, what to do first, the plan and
// what the client has to provide. The page from render.mjs stays the place for the evidence.
//   node document.mjs <audit.json> <out folder> [<link to the page>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rulesFor, validate } from './render.mjs';

export const STAGES = ['stop', 'close', 'prove'];
const T = {
  en: {
    title: 'HIPAA assessment', version: 'Version', summary: 'Executive summary', count: 'What we found', result: 'Result', controls: 'Controls',
    st: { fail: 'Fails', partial: 'Partly in place', unknown: 'Not visible in the code', ask: 'Needs your answer', pass: 'In place' },
    first: 'What to do first', firstNone: 'Nothing we found needs action before the planned work.',
    terms: 'PHI is patient data that HIPAA protects. A BAA is the contract that lets a service handle it.',
    gaps: { high: 'High: patient data can reach somebody without a right to it', medium: 'Medium: a required safeguard is missing', low: 'Low: hardening', none: 'Not rated' }, how: 'How we will do it', stage: 'Stage', goal: 'Goal', work: 'Work', effort: 'Effort', items: 'Work items',
    stages: { stop: ['Close access to outsiders', 'Nobody without a right to patient data can reach it'], close: ['Close the gaps', 'Every control HIPAA asks for is in place'], prove: ['Prove it', 'Papers, tests and records that an auditor can read'] },
    today: 'The app today', works: 'What already works', worksNone: 'No control was confirmed as fully in place.', change: 'What has to change', found: 'What we found', fix: 'What to do',
    vendors: 'Services that can receive patient data', service: 'Service', baa: 'BAA', action: 'What to do',
    signed: { yes: 'Signed', no: 'Not signed', unknown: 'Not confirmed' }, offers: { available: 'offered', 'not-offered': 'not offered by the vendor', unknown: 'the vendor\'s position is unclear', 'not-needed': 'not needed' },
    plan: 'Roadmap', later: 'Not placed in a stage', E: { S: 'under a day', M: 'days', L: 'a week or more' }, need: 'What we need from you', needSub: 'Each answer settles a control or changes the plan.',
    limits: 'How we checked, and the limits', reviewed: { reviewed: 'reviewed', partly: 'partly reviewed', 'not-reviewed': 'not reviewed' },
    fine: 'An AI model read the source code against a catalog of {n} controls taken from the HIPAA Security, Privacy and Breach Notification Rules, and people should confirm its findings. This is a gap assessment, not a certification and not legal advice.',
    page: 'The evidence for every finding, with the file and the line', live: 'Real patient data is in the app today, so the first stage is urgent.', none: 'None.',
  },
  uk: {
    title: 'Оцінка відповідності HIPAA', version: 'Версія', summary: 'Головне', count: 'Що ми знайшли', result: 'Результат', controls: 'Контролі',
    st: { fail: 'Не виконано', partial: 'Виконано частково', unknown: 'Не видно в коді', ask: 'Потрібна ваша відповідь', pass: 'Виконано' },
    first: 'Що зробити спершу', firstNone: 'Нічого зі знайденого не потребує дій раніше за планові роботи.',
    terms: 'PHI — це дані пацієнтів, які захищає HIPAA. BAA — договір, який дозволяє сервісу з ними працювати.',
    gaps: { high: 'Висока критичність: дані пацієнтів може отримати той, хто не має на них права', medium: 'Середня критичність: бракує обов\'язкового захисту', low: 'Низька критичність: додаткове зміцнення', none: 'Без оцінки' }, how: 'Як ми це зробимо', stage: 'Етап', goal: 'Мета', work: 'Робота', effort: 'Обсяг', items: 'Кількість робіт',
    stages: { stop: ['Закрити доступ стороннім', 'Ніхто без права на дані пацієнтів не може їх отримати'], close: ['Закрити прогалини', 'Кожен контроль, якого вимагає HIPAA, на місці'], prove: ['Довести', 'Документи, перевірки й записи, які може прочитати аудитор'] },
    today: 'Застосунок сьогодні', works: 'Що вже працює', worksNone: 'Жоден контроль не підтверджено як повністю виконаний.', change: 'Що треба змінити', found: 'Що знайдено', fix: 'Що зробити',
    vendors: 'Сервіси, які можуть отримати дані пацієнтів', service: 'Сервіс', baa: 'BAA', action: 'Що зробити',
    signed: { yes: 'Підписано', no: 'Не підписано', unknown: 'Не підтверджено' }, offers: { available: 'постачальник підписує', 'not-offered': 'постачальник не підписує', unknown: 'позиція постачальника неясна', 'not-needed': 'не потрібен' },
    plan: 'План робіт', later: 'Поза етапами', E: { S: 'до дня', M: 'кілька днів', L: 'тиждень і більше' }, need: 'Що потрібно від вас', needSub: 'Кожна відповідь закриває контроль або змінює план.',
    limits: 'Як ми перевіряли і які є обмеження', reviewed: { reviewed: 'переглянуто', partly: 'переглянуто частково', 'not-reviewed': 'не переглянуто' },
    fine: 'AI-модель прочитала код за каталогом із {n} контролів, узятих із правил HIPAA Security, Privacy і Breach Notification; її знахідки має підтвердити людина. Це оцінка прогалин, а не сертифікація і не юридична порада.',
    page: 'Докази до кожної знахідки, з файлом і рядком', live: 'У застосунку вже є реальні дані пацієнтів, тому перший етап терміновий.', none: 'Немає.',
  },
};

// Text comes from an audited app and its vendors: it must not break a table or turn into markup.
const plain = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>|~#]/g, '\\$&');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const RANK = { high: 0, medium: 1, low: 2 };

export function document(audit, catalog, titles, intake, lang, page) {
  const t = T[lang];
  const tx = (v) => plain(v?.[lang]);
  const active = rulesFor(audit, catalog);
  const rules = active.map((rule) => ({ ...audit.rules.find((r) => r.id === rule.id), title: titles[rule.id] }));
  const by = (...states) => rules.filter((r) => states.includes(r.status));
  const extra = (audit.extra ?? []).filter((x) => x.deployment !== 'other');
  const gaps = [...extra, ...by('fail', 'partial')].sort((a, b) => (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3));
  const high = gaps.filter((g) => g.severity === 'high');
  const ctx = new Map((audit.context ?? []).map((c) => [c.id, c]));
  const work = (audit.migration ?? []);
  const inStage = (stage) => work.filter((m) => m.stage === stage);
  const loose = work.filter((m) => !STAGES.includes(m.stage));
  const items = (list) => table([t.work, t.effort], list.map((m) => [tx(m.text), t.E[m.effort]]));
  const open = [
    ...intake.questions.filter((q) => ctx.get(q.id)?.answer === undefined).map((q) => tx(q.q)),
    ...intake.questions.filter((q) => ctx.get(q.id)?.open).map((q) => tx(ctx.get(q.id).open)),
    ...by('unknown', 'ask').map((r) => tx(r.fix)),
  ];
  const vendors = (audit.vendors ?? []).filter((v) => v.seesPhi !== 'no' && v.deployment !== 'other');
  const out = [`# ${t.title}: ${plain(audit.app.name)}`, `${audit.app.date} · ${t.version} ${audit.app.version}`, `## ${t.summary}`, tx(audit.summary), t.terms];
  if (ctx.get('realPhi')?.choice === 'yes' && by('fail', 'partial').length) out.push(`**${t.live}**`);
  out.push(`### ${t.count}`, table([t.result, t.controls], Object.keys(t.st).map((s) => [t.st[s], by(s).length])));
  // The order here is the auditor's: the plan's first stage, or the high findings when no stage was set.
  const urgent = inStage('stop').length ? inStage('stop').map((m) => tx(m.text)) : high.map((g) => `${tx(g.finding)} ${tx(g.fix)}`);
  out.push(`### ${t.first}`, urgent.length ? urgent.map((x, i) => `${i + 1}. ${x}`).join('\n') : t.firstNone);
  const used = STAGES.filter((s) => inStage(s).length);
  if (used.length) out.push(`### ${t.how}`, table([t.stage, t.goal, t.items], used.map((s, i) => [`${i + 1}. ${t.stages[s][0]}`, t.stages[s][1], inStage(s).length])));
  out.push(`## ${t.today}`, [ctx.get('purpose')?.answer && tx(ctx.get('purpose').answer), tx(audit.app.stack)].filter(Boolean).join('\n\n'));
  out.push(`## ${t.works}`, by('pass').length ? by('pass').map((r) => `- **${tx(r.title)}.** ${tx(r.finding)}`).join('\n') : t.worksNone);
  out.push(`## ${t.change}`);
  for (const level of ['high', 'medium', 'low', 'none']) {
    const list = gaps.filter((g) => (g.severity ?? 'none') === level);
    if (list.length) out.push(`### ${t.gaps[level]}`, table([t.found, t.fix, t.effort], list.map((g) => [tx(g.finding), tx(g.fix), t.E[g.effort] ?? '—'])));
  }
  if (!gaps.length) out.push(t.none);
  out.push(`## ${t.vendors}`, vendors.length ? table([t.service, t.baa, t.action],
    vendors.map((v) => [`**${plain(v.name)}**: ${tx(v.purpose)}`, v.exempt ? t.offers['not-needed'] : `${t.signed[v.signed ?? 'unknown']}; ${t.offers[v.baa]}`, [tx(v.action), tx(v.note)].filter(Boolean).join(' ')])) : t.none);
  out.push(`## ${t.plan}`);
  used.forEach((s, i) => out.push(`### ${t.stage} ${i + 1}. ${t.stages[s][0]}`, `**${t.goal}:** ${t.stages[s][1]}.`, items(inStage(s))));
  if (loose.length) out.push(...(used.length ? [`### ${t.later}`] : []), items(loose));
  if (!work.length) out.push(t.none);
  out.push(`## ${t.need}`, open.length ? `${t.needSub}\n\n${open.map((q, i) => `${i + 1}. ${q}`).join('\n')}` : t.none);
  out.push(`## ${t.limits}`, t.fine.replace('{n}', active.length));
  if (audit.coverage?.length) out.push(audit.coverage.map((c) => `- ${tx(c.surface)}: ${t.reviewed[c.state]}${c.note ? `. ${tx(c.note)}` : ''}`).join('\n'));
  if (page) out.push(`[${t.page}](${page})`);
  return `${out.join('\n\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [auditPath, folder, page] = process.argv.slice(2);
  if (!auditPath || !folder || (page && !/^https:\/\/[^\s()<>]+$/.test(page))) {
    console.error('usage: node document.mjs <audit.json> <out folder> [<https link to the page>]');
    process.exit(1);
  }
  const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const [catalog, titles, intake] = ['rules', 'titles', 'intake'].map((name) => json(new URL(`./${name}.json`, import.meta.url)));
  const audit = json(auditPath);
  const errors = validate(audit, catalog, titles, intake);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  mkdirSync(folder, { recursive: true });
  for (const lang of ['en', 'uk']) writeFileSync(`${folder}/hipaa-report.${lang}.md`, document(audit, catalog, titles, intake, lang, page));
  console.log(`wrote hipaa-report.en.md and hipaa-report.uk.md to ${folder}`);
}
