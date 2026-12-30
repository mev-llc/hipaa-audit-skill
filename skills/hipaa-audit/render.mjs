#!/usr/bin/env node
// Renders a HIPAA audit (audit.json, written by the hipaa-audit skill) into one self-contained bilingual HTML page.
//   node render.mjs <audit.json> <out.html> [<audit.json of the previous version>]
// Plain Node, no dependencies. Exits 1 with a list of problems when the findings file is incomplete.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STATUSES = ['fail', 'partial', 'unknown', 'ask', 'pass'];
const VERDICTS = ['not-ready', 'gaps', 'ready-to-confirm'];
const BAA = ['available', 'not-offered', 'unknown', 'not-needed'];
const SEES = ['yes', 'maybe', 'no'];
const SEVERITY = ['high', 'medium', 'low'];
const EFFORT = ['S', 'M', 'L'];
const SOURCES = ['brief', 'user', 'client', 'code'];
const SIGNED = ['yes', 'no', 'unknown'];
const COVERAGE = ['reviewed', 'partly', 'not-reviewed'];
const COVERS = ['full', 'part'];
const LIVE = ['seen', 'code-only', 'not-checked'];
const CLAIM = ['refuted', 'unsure'];

// An audit made with an older catalog is judged by the rules that existed then.
export const rulesFor = (audit, catalog) => catalog.rules.filter((r) => !r.since || r.since <= (audit.catalog ?? catalog.version));
const inScope = (x) => x.deployment !== 'other';
// Files made before `signed` existed are judged on what the vendor offers.
const covered = (v) => v.baa === 'available' && (v.signed === undefined || v.signed === 'yes');

// The verdict follows from the findings; the validator refuses a file whose verdict says otherwise.
export function expectedVerdict(audit, catalog) {
  const req = new Set(rulesFor(audit, catalog).filter((r) => r.required).map((r) => r.id));
  const rs = audit.rules ?? [], vs = (audit.vendors ?? []).filter(inScope);
  if (rs.some((r) => r.status === 'fail' && req.has(r.id)) ||
      vs.some((v) => v.seesPhi === 'yes' && v.contract !== 'customer' && !v.exempt && v.baa !== 'available'))
    return 'not-ready';
  if (rs.some((r) => ['fail', 'partial', 'unknown'].includes(r.status)) ||
      vs.some((v) => v.seesPhi !== 'no' && !v.exempt && !covered(v)) ||
      (audit.extra ?? []).some((x) => inScope(x) && x.severity === 'high'))
    return 'gaps';
  return 'ready-to-confirm';
}

export function validate(audit, catalog, titles, intake) {
  const errs = [];
  const text = (v, where, optional = false) => {
    if (v === undefined && optional) return;
    if (!v || typeof v.en !== 'string' || typeof v.uk !== 'string' || !v.en.trim() || !v.uk.trim())
      errs.push(`${where}: needs { "en": "...", "uk": "..." } with both filled`);
  };
  const oneOf = (v, list, where) => {
    if (!list.includes(v)) errs.push(`${where}: "${v}" is not one of ${list.join(', ')}`);
  };
  // The intake: every question has one entry; an answer names where it came from and when.
  const qs = new Map((intake?.questions ?? []).map((q) => [q.id, q]));
  const ctx = new Map();
  for (const [i, c] of (audit.context ?? []).entries()) {
    const w = `context[${i}] (${c?.id})`;
    if (!qs.has(c?.id)) { errs.push(`${w}: not a question in intake.json`); continue; }
    if (ctx.has(c.id)) errs.push(`${w}: listed twice`);
    ctx.set(c.id, c);
    const q = qs.get(c.id);
    if (c.answer === undefined && c.choice === undefined) continue; // still open: goes to the client questionnaire
    text(c.open, `${w}.open`, true);
    text(c.answer, `${w}.answer`);
    if (q.choices) oneOf(c.choice, q.choices, `${w}.choice`);
    else if (c.choice !== undefined) errs.push(`${w}: this question has no choices`);
    oneOf(c.source, SOURCES, `${w}.source`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date ?? '')) errs.push(`${w}: date (YYYY-MM-DD) is missing`);
  }
  for (const id of qs.keys()) if (!ctx.has(id)) errs.push(`context has no entry for intake question ${id} (leave out answer to keep it open)`);
  const answered = (id) => ctx.get(id)?.answer !== undefined;
  const evidence = (list, where) => {
    for (const [j, e] of (list ?? []).entries()) {
      if (!e || (typeof e.file !== 'string' && typeof e.searched !== 'string' && typeof e.stated !== 'string'))
        errs.push(`${where}.evidence[${j}]: needs "file" (with "line"), "searched" (the pattern that found nothing) or "stated" (an answered intake id)`);
      else if (typeof e.stated === 'string' && !answered(e.stated))
        errs.push(`${where}.evidence[${j}]: stated "${e.stated}" is not an answered intake question`);
      if (e?.note !== undefined && typeof e.note !== 'string') text(e.note, `${where}.evidence[${j}].note`);
    }
    return (list ?? []).filter((e) => e && (e.file || e.searched || (e.stated && answered(e.stated))));
  };
  if (!audit.app?.name) errs.push('app.name is missing');
  if (!audit.app?.date) errs.push('app.date is missing');
  text(audit.app?.stack, 'app.stack');
  if (!Number.isInteger(audit.app?.version) || audit.app.version < 1) errs.push('app.version: needs a whole number, 1 for the first report');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(audit.app?.at ?? '')) errs.push('app.at: needs the time of the audit with its offset, like 2026-12-29T12:40+02:00');
  text(audit.app?.otherDeployment, 'app.otherDeployment', true);
  const versions = new Set([audit.app?.version]);
  for (const [i, v] of (audit.versions ?? []).entries()) {
    const w = `versions[${i}]`;
    if (!Number.isInteger(v.version) || versions.has(v.version)) errs.push(`${w}: version must be a whole number that no other entry uses`);
    versions.add(v.version);
    if (!v.at) errs.push(`${w}: at is missing`);
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(v.url ?? '')) errs.push(`${w}: url must be an https link to that report`);
    oneOf(v.verdict, VERDICTS, `${w}.verdict`);
  }
  for (const [i, x] of (audit.coverage ?? []).entries()) {
    text(x.surface, `coverage[${i}].surface`);
    oneOf(x.state, COVERAGE, `coverage[${i}].state`);
    text(x.note, `coverage[${i}].note`, x.state === 'reviewed');
  }
  const tracked = (x, where) => {
    if (x.tracked === undefined) return;
    if (!Array.isArray(x.tracked)) return errs.push(`${where}.tracked: needs a list; an empty one means no ticket was found`);
    for (const [j, k] of x.tracked.entries()) {
      if (!k?.key || !k?.title || !/^https:\/\//.test(k?.url ?? '')) errs.push(`${where}.tracked: each ticket needs key, title and an https url`);
      if (k?.covers !== undefined) oneOf(k.covers, COVERS, `${where}.tracked[${j}].covers`);
      if (k?.covers === 'part') text(k.left, `${where}.tracked[${j}].left`);
      else if (k?.left !== undefined) errs.push(`${where}.tracked[${j}]: left (what the ticket does not cover) needs covers "part"`);
    }
  };
  const deployment = (x, where) => {
    if (x.deployment === undefined) return;
    oneOf(x.deployment, ['audited', 'other'], `${where}.deployment`);
    if (x.deployment === 'other' && !audit.app?.otherDeployment) errs.push(`${where}: app.otherDeployment must name the other deployment`);
  };
  const liveCheck = (r, where, ev) => {
    const c = r.liveCheck;
    if (c === undefined) return;
    const at = `${where}.liveCheck`;
    oneOf(c?.state, LIVE, `${at}.state`);
    if (c?.state === 'seen') {
      text(c.where, `${at}.where`);
      text(c.note, `${at}.note`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date ?? '')) errs.push(`${at}: date (YYYY-MM-DD) is missing`);
      if (['unknown', 'ask'].includes(r.status)) errs.push(`${at}: a control seen in a running environment is judged pass, partial or fail, not "${r.status}"`);
    } else {
      text(c?.note, `${at}.note`, true);
      if (c?.where !== undefined || c?.date !== undefined) errs.push(`${at}: where and date belong only to state "seen"; reading code is not a live check`);
      if (c?.state === 'code-only' && !ev.some((e) => e.file || e.searched)) errs.push(`${at}: "code-only" needs evidence from the code (file or searched)`);
    }
  };
  oneOf(audit.verdict, VERDICTS, 'verdict');
  text(audit.summary, 'summary');

  const active = rulesFor(audit, catalog);
  const ids = active.map((r) => r.id);
  const manual = new Set(active.filter((r) => r.check?.type === 'manual').map((r) => r.id));
  for (const id of ids) if (!titles?.[id]?.en || !titles?.[id]?.uk) errs.push(`titles.json has no en/uk title for ${id}`);
  const seen = new Map();
  for (const [i, r] of (audit.rules ?? []).entries()) {
    const w = `rules[${i}] (${r.id})`;
    if (!ids.includes(r.id)) errs.push(`${w}: not a rule in rules.json`);
    if (seen.has(r.id)) errs.push(`${w}: listed twice`);
    seen.set(r.id, r);
    oneOf(r.status, STATUSES, `${w}.status`);
    text(r.finding, `${w}.finding`);
    if (r.status === 'pass') {
      if (r.effort) errs.push(`${w}: a pass has no effort`);
    } else {
      text(r.fix, `${w}.fix`);
      if (r.status !== 'ask') oneOf(r.effort, EFFORT, `${w}.effort`);
    }
    if (r.severity === undefined && ['fail', 'partial'].includes(r.status) && (audit.catalog ?? catalog.version) >= '2026-12-30')
      errs.push(`${w}: a ${r.status} needs a severity: ${SEVERITY.join(', ')}`);
    if (r.severity !== undefined) {
      oneOf(r.severity, SEVERITY, `${w}.severity`);
      if (['pass', 'ask'].includes(r.status)) errs.push(`${w}: a "${r.status}" has no severity`);
    }
    tracked(r, w);
    const ev = evidence(r.evidence, w);
    liveCheck(r, w, ev);
    if (['pass', 'partial', 'fail'].includes(r.status) && !ev.length && r.liveCheck?.state !== 'seen')
      errs.push(`${w}: a ${r.status} needs evidence: a file and line, the pattern searched, or a live check that was seen`);
    if (r.status === 'pass' && manual.has(r.id) && !ev.some((e) => e.file || e.stated) && r.liveCheck?.state !== 'seen')
      errs.push(`${w}: a manual rule passes only on code that shows it (a file) or an answer (stated), else it is "ask"`);
    if (r.status === 'ask' && ev.some((e) => e.stated))
      errs.push(`${w}: an answered question is no longer "ask": judge it pass, partial or fail on the answer`);
  }
  for (const id of ids) if (!seen.has(id)) errs.push(`rule ${id} has no result`);

  for (const [i, x] of (audit.extra ?? []).entries()) {
    text(x.title, `extra[${i}].title`);
    text(x.finding, `extra[${i}].finding`);
    text(x.fix, `extra[${i}].fix`);
    oneOf(x.severity, SEVERITY, `extra[${i}].severity`);
    tracked(x, `extra[${i}]`);
    deployment(x, `extra[${i}]`);
    if (!evidence(x.evidence, `extra[${i}]`).length) errs.push(`extra[${i}]: needs evidence`);
  }
  for (const [i, c] of (audit.claims ?? []).entries()) {
    const w = `claims[${i}]`;
    text(c.claim, `${w}.claim`);
    oneOf(c.result, CLAIM, `${w}.result`);
    text(c.reason, `${w}.reason`);
    if (c.rule !== undefined && !ids.includes(c.rule)) errs.push(`${w}: "${c.rule}" is not a rule in rules.json`);
    evidence(c.evidence, w);
  }
  for (const [i, v] of (audit.vendors ?? []).entries()) {
    const w = `vendors[${i}] (${v.name})`;
    if (!v.name) errs.push(`${w}: name is missing`);
    text(v.purpose, `${w}.purpose`);
    oneOf(v.seesPhi, SEES, `${w}.seesPhi`);
    oneOf(v.baa, BAA, `${w}.baa`);
    deployment(v, w);
    if (v.seesPhi !== 'no' && !v.exempt && (v.signed !== undefined || (audit.catalog ?? catalog.version) >= '2026-12-29')) oneOf(v.signed, SIGNED, `${w}.signed`);
    if (v.signed === 'yes' && !v.signedSource) errs.push(`${w}: signed "yes" needs signedSource: who said so or which document shows it`);
    if (v.contract !== undefined) oneOf(v.contract, ['us', 'customer'], `${w}.contract`);
    if (v.exempt !== undefined && (v.exempt !== 'treatment' || v.baa !== 'not-needed' || !v.note)) errs.push(`${w}: exempt is only "treatment", with baa "not-needed" and a note that says why`);
    if (v.seesPhi !== 'no' && v.baa === 'not-needed' && !v.exempt) errs.push(`${w}: not-needed is only for seesPhi "no", or with exempt "treatment"`);
    const url = v.baaSource?.url ?? '';
    if (url && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(url)) errs.push(`${w}: baaSource.url "${url}" is not an https URL`);
    if (['available', 'not-offered'].includes(v.baa) && !url) errs.push(`${w}: baa "${v.baa}" needs baaSource.url`);
    if (url && !v.baaSource?.checked) errs.push(`${w}: baaSource.checked (the date) is missing`);
    if (v.evidence !== undefined && !Array.isArray(v.evidence)) errs.push(`${w}.evidence: needs a list`);
    text(v.note, `${w}.note`, true);
    text(v.action, `${w}.action`, v.seesPhi === 'no');
  }
  for (const [i, m] of (audit.migration ?? []).entries()) {
    text(m.text, `migration[${i}].text`);
    oneOf(m.effort, EFFORT, `migration[${i}].effort`);
    if (m.stage !== undefined) oneOf(m.stage, ['stop', 'close', 'prove'], `migration[${i}].stage`);
  }
  if (!errs.length) {
    const want = expectedVerdict(audit, catalog);
    if (audit.verdict !== want) errs.push(`verdict is "${audit.verdict}" but the findings make it "${want}" (see SKILL.md step 4)`);
  }
  return errs;
}

// What moved since the previous version. A rule the previous catalog did not have is new, not worse.
export function changes(audit, previous) {
  if (!previous) return null;
  const was = new Map((previous.rules ?? []).map((r) => [r.id, r.status]));
  return {
    version: previous.app.version,
    moved: audit.rules.filter((r) => was.has(r.id) && was.get(r.id) !== r.status).map((r) => ({ id: r.id, from: was.get(r.id), to: r.status })),
    added: audit.rules.filter((r) => !was.has(r.id)).map((r) => r.id),
  };
}

export function render(audit, catalog, titles, intake, previous) {
  const rules = rulesFor(audit, catalog).map((r) => ({ id: r.id, cfr: r.cfr, safeguard: r.safeguard, title: titles[r.id] }));
  const data = JSON.stringify({ audit, rules, intake, changes: changes(audit, previous) }).replace(/</g, '\\u003c');
  const title = `HIPAA audit: ${audit.app.name}`.replace(/[<>&"]/g, '');
  return PAGE.replace('__TITLE__', () => title).replace('__DATA__', () => data);
}

const PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>__TITLE__</title>
<meta name="claude:search" content="A HIPAA gap assessment of an existing healthcare app: a scorecard of controls from the HIPAA Security, Privacy and Breach Notification Rules, each with code evidence, the fix and its effort, plus third-party vendors and whether they sign a BAA, and the work a migration needs. Newspaper-style report in English with a Ukrainian toggle. Also called a compliance audit or readiness report.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
/* VOICE: an inspector's report, calm and exact; the verdict first, evidence under every claim.
   IDEA: the printed audit scorecard a compliance officer pins to the wall, one box per control.
   PICTURE: the control scorecard grouped by safeguard, each box filled by its status, with the tally bar.
   COLOUR and TYPE: white, ink, one red for failures, slate for passes, pale panels; Source Serif 4 heads, Inter text.
   LAYOUT: red tab, verdict headline full width, scorecard band, then gaps, questions, vendors, migration, method. */
:root{color-scheme:light dark;--bg:light-dark(#fff,#10191e);--ink:light-dark(#121212,#e8edf0);--mute:light-dark(#5b6670,#9aa7b0);
--red:light-dark(#e3120b,#ff5a4f);--slate:light-dark(#2e6f8e,#6fb3d2);--panel:light-dark(#e3ecf0,#1a2830);--rule:light-dark(#d5dde1,#2a3a43);
--part:light-dark(#f2a07b,#c4704c);--unk:light-dark(#b9c2c8,#55636c)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
.band{padding:clamp(24px,4vw,56px) max(5vw,16px)}.wrap{max-width:1240px;margin:0 auto}
h1,h2,h3{font-family:"Source Serif 4",Georgia,serif;font-weight:600;line-height:1.08;text-wrap:balance;margin:0}
h1{font-size:clamp(30px,4.4vw,48px);max-width:24ch}h2{font-size:clamp(24px,2.6vw,32px);margin-bottom:6px}h3{font-size:19px}
.tab{display:inline-block;background:var(--red);color:#fff;font-weight:600;font-size:14px;padding:6px 12px;margin-bottom:18px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}
.ver{margin:18px 0 0;font-size:16px}.ver a,#changes a,.item p a,.trk a{color:var(--slate)}.trk{margin:0 0 8px;padding-left:18px}#changes li,#method li{margin:6px 0}.meta{color:var(--mute);font-size:14px;margin-top:12px}.lead{font-size:18px;max-width:68ch;margin:16px 0 0}
.lang{display:flex;border:1px solid var(--rule)}.lang button{font:600 14px Inter,sans-serif;min-width:48px;min-height:44px;border:0;background:none;color:var(--ink);cursor:pointer}
.lang button[aria-pressed=true]{background:var(--ink);color:var(--bg)}button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--slate);outline-offset:2px}
nav.scroll{display:flex;gap:18px;border-block:1px solid var(--rule);padding:10px max(5vw,16px);white-space:nowrap;font-size:14px}
nav a{color:var(--ink);text-decoration:none}nav a:hover{text-decoration:underline}
@media(min-width:900px){nav.scroll{position:sticky;top:0;background:var(--bg);z-index:2}}
.pane{background:var(--panel)}.sub{color:var(--mute);margin:0 0 20px;max-width:70ch}
.tally{display:flex;height:14px;margin:6px 0 10px}.tally i{display:block;height:100%}
.hero{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:24px 56px;align-items:end}@media(max-width:860px){.hero{grid-template-columns:1fr}}
.count{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;margin-top:10px}.count a{display:block;color:var(--ink);text-decoration:none;border-top:5px solid;padding:8px 0 0;font-size:13px;color:var(--mute)}
.count b{display:block;font:600 clamp(28px,3.4vw,42px)/1 'Source Serif 4',Georgia,serif;color:var(--ink);font-variant-numeric:tabular-nums}
.ctx{margin:0}.ctx dt{font-size:14px;color:var(--mute);margin-top:12px}.ctx dd{margin:2px 0 0}.src{font-size:12px;color:var(--mute);white-space:nowrap;border:1px solid var(--rule);padding:0 6px;margin-left:4px}
.urgent{border-left:5px solid var(--red);padding:8px 14px;font-weight:600;margin:16px 0 0;max-width:68ch}
.copy{font:600 14px Inter,sans-serif;min-height:44px;padding:0 16px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);cursor:pointer}
.vp{font-size:14px;color:var(--mute);margin:14px 0 0}
.dot{display:inline-block;width:11px;height:11px;margin-right:6px;vertical-align:-1px}
.groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:28px;margin-top:26px}
.group h3{font-size:15px;font-family:Inter,sans-serif;color:var(--mute);font-weight:600;border-bottom:1px solid var(--rule);padding-bottom:6px;margin-bottom:10px}
.cells{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:6px}
.cell{display:block;text-decoration:none;color:var(--ink);padding:9px 10px 10px;min-height:76px;border-top:5px solid;background:var(--bg);font-size:13px;line-height:1.3}
.cell small{display:block;color:var(--mute);font-size:12px;margin-bottom:4px}.s-fail{border-color:var(--red)}.s-partial{border-color:var(--part)}.s-unknown{border-color:var(--unk)}.s-ask{border-color:var(--slate);border-top-style:dashed}.s-pass{border-color:var(--slate)}
.item{border-top:1px solid var(--rule);padding:18px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:8px 32px}
.item:target{background:var(--panel);outline:8px solid var(--panel)}
.item h3 a{color:inherit;text-decoration:none}.badges{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:13px}
.badge{border:1px solid var(--rule);padding:2px 8px;white-space:nowrap}.badge.st{color:#fff;border:0}
.b-fail{background:var(--red)}.b-partial{background:var(--part);color:#121212!important}.b-unknown{background:var(--unk);color:#121212!important}.b-ask,.b-pass{background:var(--slate)}
.item p{margin:0 0 8px}.lbl{font-weight:600}.ev{font-size:13px;color:var(--mute);margin:6px 0 0;padding-left:18px}
code{font-size:13px;overflow-wrap:anywhere;background:var(--panel);padding:1px 4px}
@media(max-width:700px){.item{grid-template-columns:1fr}}
table{width:100%;border-collapse:collapse;font-size:15px}th{text-align:left;font-size:13px;color:var(--mute);font-weight:600;border-bottom:2px solid var(--ink);padding:8px 10px 8px 0}
td{border-bottom:1px solid var(--rule);padding:12px 10px 12px 0;vertical-align:top}td a{color:var(--slate)}
.baa-not-offered{color:var(--red);font-weight:600}.baa-unknown{color:var(--mute);font-weight:600}.baa-available{color:var(--slate);font-weight:600}
ol.mig{padding-left:22px;max-width:80ch}ol.mig li{padding:6px 0;border-bottom:1px solid var(--rule)}
details{border-top:1px solid var(--rule);padding:12px 0}summary{cursor:pointer;font-weight:600;min-height:28px}
.fine{font-size:14px;color:var(--mute);max-width:80ch}.empty{color:var(--mute)}
pre,.scroll{overflow-x:auto}.scroll a{flex:none}html{scroll-padding-top:72px}
@media(max-width:600px){table{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:8em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:7.5em;margin-inline-start:-8em;white-space:normal;color:var(--mute)}.stack td:empty{display:none}}
@media(prefers-reduced-motion:no-preference){.cell{transition:transform .15s}.cell:hover{transform:translateY(-2px)}}
</style>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>
</head><body>
<div id="app"><div class="band"><p>HIPAA audit</p></div></div>
<script id="data" type="application/json">__DATA__</script>
<script>{
const D=JSON.parse(document.getElementById('data').textContent);
const A=D.audit,R=Object.fromEntries(D.rules.map(r=>[r.id,r]));
const T={
en:{tab:'HIPAA gap assessment',commit:'commit',stack:'Stack',score:'Scorecard',scoreSub:n=>n+' controls from the HIPAA Security, Privacy and Breach Notification Rules. Click a box for the evidence.',
gaps:'Gaps to fix',gapsSub:'Failing controls first, then partial ones.',gapsSev:'High severity first, low severity last; at the same severity, failing controls come before partial ones.',searched:'searched for',vtally:(a,b)=>a+' of '+b+' vendors that can receive PHI have no confirmed BAA.',nomatch:'no matches',via:'via',unk:'Not visible in the code',unkSub:'Controls that live outside the code we read: the hosting platform, database settings or cloud console.',
ask:'Questions for the client',askSub:'What the code cannot show and nobody has answered yet. Copy the list and send it; the answers go into the next run of this audit.',copy:'Copy the questions',copied:'Copied',about:'About the app',aboutSub:'What we know beyond the code, and where it came from.',src:{brief:'brief',user:'from us',client:'client',code:'from the code'},stated:'stated',urgent:'Real patient data is in the app today, so these gaps are live exposure, not a plan.',openQ:'Open questions about the app',ruleQ:'Controls to confirm',pass:'In place',passSub:'Controls the code shows in place.',
extra:'Other findings',vend:'Vendors and BAAs',vendSub:'Every outside service the app talks to, whether it can receive PHI, and whether the vendor signs a Business Associate Agreement.',
mig:'Migration scope',method:'Method and limits',
st:{fail:'Fails',partial:'Partial',unknown:'Unknown',ask:'Ask client',pass:'Passes'},
sg:{technical:'Technical safeguards',administrative:'Administrative safeguards',physical:'Physical safeguards',privacy:'Privacy Rule',breach:'Breach notification'},
ver:'Version',vers:'All versions',prev:'Previous',next:'Next',thisv:'this report',vth:['Version','Date','Commit','Verdict','Report'],chg:'What changed since version',chgNone:'No control changed its status.',chgNew:'New controls in this version',cov:'What was covered',covst:{reviewed:'Reviewed',partly:'Partly','not-reviewed':'Not reviewed'},planned:'Planned',unplanned:'No ticket found',signed:{yes:'Signed',no:'Not signed',unknown:'Signature not confirmed'},cust:'The customer holds this contract',left:'still open',
v:{'not-ready':'Not ready','gaps':'Gaps remain','ready-to-confirm':'Ready to confirm'},
finding:'Finding',fix:'Fix',effort:'Effort',ev:'Evidence',
E:{S:'S · under a day',M:'M · days',L:'L · a week or more'},sev:{high:'High',medium:'Medium',low:'Low'},rsev:{high:'High severity',medium:'Medium severity',low:'Low severity'},
covers:{full:'covers the whole finding',part:'covers only a part. Still to do'},
live:{seen:'Checked live','code-only':'Read in code, not seen running','not-checked':'Not checked',none:'Not recorded'},liveL:'Live check',
liveFine:'Only controls marked “Checked live” were tried in a running environment, the one named beside them. All others were judged without seeing them run.',
claims:'Checked and not reported as gaps',claimsSub:'Claims that came up during the audit and were refuted, or could not be settled either way. One that is not settled is not cleared.',claim:{refuted:'Refuted',unsure:'Not settled'},reason:'Reason',ctl:'Control',
th:['Vendor','Used for','Gets PHI','BAA','What to do'],sees:{yes:'Yes',maybe:'Maybe',no:'No'},
baa:{available:'Available','not-offered':'Not offered',unknown:'Unknown','not-needed':'Not needed'},checked:'checked',
none:'None.',
fine:'This is a static review of the code at the commit above, made with the rule catalog of the hipaa-audit skill (45 CFR Part 164 Subparts C, D and E, NIST SP 800-66r2). It is a gap assessment, not a certification or legal advice. Controls outside the code are marked unknown; administrative controls need the organisation’s answers. BAA positions were read from each vendor’s own pages on the date shown and can change.'},
uk:{tab:'Аудит відповідності HIPAA',commit:'коміт',stack:'Стек',score:'Табло',scoreSub:n=>'Контролі ('+n+') із правил HIPAA: Security, Privacy і Breach Notification. Натисніть на клітинку, щоб побачити докази.',
gaps:'Що виправити',gapsSub:'Спершу невиконані контролі, потім частково виконані.',gapsSev:'Спершу висока критичність, наприкінці низька; за однакової критичності невиконані контролі йдуть перед частково виконаними.',searched:'пошук',vtally:(a,b)=>a+' з '+b+' сервісів, що можуть отримати PHI, не мають підтвердженого BAA.',nomatch:'збігів немає',via:'через',unk:'Не видно в коді',unkSub:'Контролі поза кодом, який ми читали: хостинг-платформа, налаштування бази чи хмарна консоль.',
ask:'Питання до клієнта',askSub:'Те, чого не видно в коді і на що ще ніхто не відповів. Скопіюйте список і надішліть; відповіді підуть у наступний прогін аудиту.',copy:'Скопіювати питання',copied:'Скопійовано',about:'Про застосунок',aboutSub:'Що ми знаємо поза кодом і звідки.',src:{brief:'бриф',user:'від нас',client:'клієнт',code:'з коду'},stated:'зі слів',urgent:'У застосунку вже є реальні дані пацієнтів, тож ці прогалини — реальний ризик сьогодні, а не план.',openQ:'Відкриті питання про застосунок',ruleQ:'Контролі, які треба підтвердити',pass:'Виконано',passSub:'Контролі, які код показує виконаними.',
extra:'Інші знахідки',vend:'Сервіси та BAA',vendSub:'Кожен зовнішній сервіс, з яким працює апка: чи може він отримати PHI і чи підписує постачальник Business Associate Agreement.',
mig:'Обсяг міграції',method:'Метод і обмеження',
st:{fail:'Не виконано',partial:'Частково',unknown:'Невідомо',ask:'Спитати',pass:'Виконано'},
sg:{technical:'Технічні заходи',administrative:'Адміністративні заходи',physical:'Фізичні заходи',privacy:'Правило приватності',breach:'Повідомлення про витік'},
ver:'Версія',vers:'Усі версії',prev:'Попередня',next:'Наступна',thisv:'цей звіт',vth:['Версія','Дата','Коміт','Вердикт','Звіт'],chg:'Що змінилося від версії',chgNone:'Жоден контроль не змінив стан.',chgNew:'Нові контролі в цій версії',cov:'Що охоплено',covst:{reviewed:'Переглянуто',partly:'Частково','not-reviewed':'Не переглянуто'},planned:'Заплановано',unplanned:'Задачі не знайдено',signed:{yes:'Підписано',no:'Не підписано',unknown:'Підпис не підтверджено'},cust:'Договір тримає сам клієнт',left:'ще відкрито',
v:{'not-ready':'Не готово','gaps':'Є прогалини','ready-to-confirm':'Готово до підтвердження'},
finding:'Що знайдено',fix:'Виправлення',effort:'Обсяг',ev:'Докази',
E:{S:'S · до дня',M:'M · кілька днів',L:'L · тиждень і більше'},sev:{high:'Високий',medium:'Середній',low:'Низький'},rsev:{high:'Висока критичність',medium:'Середня критичність',low:'Низька критичність'},
covers:{full:'покриває всю знахідку',part:'покриває лише частину. Лишається'},
live:{seen:'Перевірено наживо','code-only':'Прочитано в коді, у роботі не бачили','not-checked':'Не перевірено',none:'Не зазначено'},liveL:'Перевірка наживо',
liveFine:'Лише контролі з позначкою «Перевірено наживо» випробувано в робочому середовищі, вказаному поруч. Решту оцінено без перегляду в роботі.',
claims:'Перевірено і не внесено до прогалин',claimsSub:'Твердження, які виникли під час аудиту і були спростовані або які не вдалося ні підтвердити, ні спростувати. Нез’ясоване не означає, що проблеми немає.',claim:{refuted:'Спростовано',unsure:'Не з’ясовано'},reason:'Причина',ctl:'Контроль',
th:['Сервіс','Для чого','Отримує PHI','BAA','Що зробити'],sees:{yes:'Так',maybe:'Можливо',no:'Ні'},
baa:{available:'Є','not-offered':'Не підписує',unknown:'Невідомо','not-needed':'Не потрібен'},checked:'перевірено',
none:'Немає.',
fine:'Це статичний огляд коду на зазначеному коміті за каталогом правил скіла hipaa-audit (45 CFR Part 164, підрозділи C, D і E; NIST SP 800-66r2). Це оцінка прогалин, а не сертифікація чи юридична порада. Контролі поза кодом позначені як невідомі; адміністративні контролі потребують відповідей організації. Позиції щодо BAA взято зі сторінок самих постачальників на вказану дату, вони можуть змінитися.'}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let L='en';try{if(localStorage.getItem('hab-audit-lang')==='uk')L='uk'}catch(e){}
const tx=v=>esc(v?.[L]??v?.en??'');
const rules=D.rules.map(r=>({...r,...(A.rules.find(x=>x.id===r.id)||{})}));
const by=s=>rules.filter(r=>r.status===s);
const color={fail:'var(--red)',partial:'var(--part)',unknown:'var(--unk)',ask:'var(--slate)',pass:'var(--slate)'};
function ev(r){const e=(r.evidence||[]).filter(x=>x&&(x.file||x.searched||x.stated));if(!e.length)return'';const t=T[L];
return '<p class="lbl" style="margin-top:8px">'+t.ev+'</p><ul class="ev">'+e.map(x=>'<li>'+(x.file?'<code>'+esc(x.file)+(x.line?':'+esc(x.line):'')+'</code>':x.stated?stated(x.stated):t.searched+' <code>'+esc(x.searched)+'</code>: '+t.nomatch)+(x.note?' '+(typeof x.note==='string'?esc(x.note):tx(x.note)):'')+'</li>').join('')+'</ul>'}
const Q=Object.fromEntries((D.intake?.questions||[]).map(q=>[q.id,q])),C=Object.fromEntries((A.context||[]).map(c=>[c.id,c]));
const isAns=c=>c&&(c.answer!==undefined||c.choice!==undefined);
function stated(id){const c=C[id],t=T[L];return '<a href="#about">'+t.stated+' ('+t.src[c?.source]+', '+esc(c?.date||'')+')</a>: '+tx(Q[id]?.q)}
function about(){const t=T[L],G=D.intake?.groups||[];const rows=G.map(g=>{const qs=(D.intake.questions||[]).filter(q=>q.group===g.id&&isAns(C[q.id]));if(!qs.length)return'';
return '<div class="group"><h3>'+tx(g.title)+'</h3><dl class="ctx">'+qs.map(q=>{const c=C[q.id];return '<dt>'+tx(q.q)+'</dt><dd>'+tx(c.answer)+' <span class="src">'+t.src[c.source]+', '+esc(c.date)+'</span></dd>'}).join('')+'</dl></div>'}).join('');
return rows?'<div class="groups">'+rows+'</div>':'<p class="empty">'+t.none+'</p>'}
function openQs(){return (D.intake?.questions||[]).filter(q=>!isAns(C[q.id])||C[q.id].open).map(q=>C[q.id]?.open?{...q,q:C[q.id].open}:q)}
const when=s=>esc(String(s||'').replace('T',' ').replace(/(:\\d{2})(?::\\d{2})?(Z|[+-]\\d{2}:\\d{2})$/,(m,a,z)=>a+' '+(z==='Z'?'UTC':'UTC'+z)));
const VS=(A.versions||[]).slice().sort((a,b)=>a.version-b.version),me=A.app.version;
function vlink(v,label){return '<a href="'+esc(v.url)+'">'+label+' '+T[L].ver.toLowerCase()+' '+v.version+'</a>'}
function verNav(){const t=T[L],p=VS.filter(v=>v.version<me).pop(),n=VS.find(v=>v.version>me);
return '<p class="ver"><b>'+t.ver+' '+me+'</b> · '+when(A.app.at)+(p?' · ← '+vlink(p,t.prev):'')+(n?' · '+vlink(n,t.next)+' →':'')+'</p>'}
function verTable(){const t=T[L];if(!VS.length)return'';const all=[...VS,{version:me,at:A.app.at,commit:A.app.commit,verdict:A.verdict}].sort((a,b)=>b.version-a.version);
return '<h3 style="margin:28px 0 6px">'+t.vers+'</h3><table class="stack"><thead><tr>'+t.vth.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+all.map(v=>'<tr><td>'+v.version+'</td><td>'+when(v.at)+'</td><td><code>'+esc(v.commit||'')+'</code></td><td>'+t.v[v.verdict]+'</td><td>'+(v.url?vlink(v,''):t.thisv)+'</td></tr>').join('')+'</tbody></table>'}
function chg(){const t=T[L],c=D.changes;if(!c)return'';const nm=id=>'<a href="#r-'+esc(id)+'">'+tx(R[id].title)+'</a>';
return '<section class="band" id="changes"><div class="wrap"><h2>'+t.chg+' '+c.version+'</h2>'+(c.moved.length?'<ul>'+c.moved.map(m=>'<li>'+nm(m.id)+': '+t.st[m.from]+' → <b>'+t.st[m.to]+'</b></li>').join('')+'</ul>':'<p>'+t.chgNone+'</p>')+(c.added.length?'<h3 style="margin:18px 0 6px">'+t.chgNew+' ('+c.added.length+')</h3><ul>'+c.added.map(id=>'<li>'+nm(id)+': <b>'+t.st[rules.find(r=>r.id===id).status]+'</b></li>').join('')+'</ul>':'')+'</div></section>'}
function cover(){const t=T[L],v=A.coverage||[];return v.length?'<h3 style="margin:24px 0 6px">'+t.cov+'</h3><ul>'+v.map(x=>'<li><b>'+tx(x.surface)+':</b> '+t.covst[x.state]+(x.note?'. '+tx(x.note):'')+'</li>').join('')+'</ul>':''}
function trk(x){const t=T[L];if(!Array.isArray(x.tracked))return'';
if(x.tracked.some(k=>k.covers))return '<p class="lbl">'+t.planned+':</p><ul class="trk">'+x.tracked.map(k=>'<li><a href="'+esc(k.url)+'">'+esc(k.key)+'</a> ('+esc(k.title)+')'+(k.covers?': '+t.covers[k.covers]+(k.covers==='part'?': '+tx(k.left):''):'')+'</li>').join('')+'</ul>';
return '<p><span class="lbl">'+(x.tracked.length?t.planned+':</span> '+x.tracked.map(k=>'<a href="'+esc(k.url)+'">'+esc(k.key)+'</a> ('+esc(k.title)+')').join(', '):t.unplanned+'.</span>')+'</p>'}
const sevB={high:'fail',medium:'partial',low:'unknown'};
// No severity sorts with medium, so a file without severities keeps its order.
const sevN=r=>({high:0,low:2})[r.severity]??1;
function live(r){const t=T[L],c=r.liveCheck;if(!c||(c.state!=='seen'&&!c.note))return'';
return '<p><span class="lbl">'+(c.state==='seen'?t.liveL+' ('+tx(c.where)+', '+esc(c.date)+')':t.live[c.state])+'.</span> '+tx(c.note)+'</p>'}
function liveTally(){const t=T[L];if(!rules.some(r=>r.liveCheck))return'';
return '<p class="sub">'+['seen','code-only','not-checked','none'].map(s=>[s,rules.filter(r=>(r.liveCheck?.state||'none')===s).length]).filter(([s,n])=>n||s==='seen').map(([s,n])=>t.live[s]+': <b>'+n+'</b>').join(' · ')+'</p>'}
function claims(){const t=T[L];return (A.claims||[]).map(c=>'<div class="item"><div><h3>'+tx(c.claim)+'</h3><div class="badges"><span class="badge">'+t.claim[c.result]+'</span></div></div><div><p><span class="lbl">'+t.reason+'.</span> '+tx(c.reason)+'</p>'+(c.rule?'<p><span class="lbl">'+t.ctl+':</span> <a href="#r-'+esc(c.rule)+'">'+tx(R[c.rule].title)+'</a></p>':'')+ev(c)+'</div></div>').join('')}
const dep=x=>x.deployment==='other'?' <span class="badge" style="white-space:normal">'+tx(A.app.otherDeployment)+'</span>':'';
function qText(){const t=T[L];const a=openQs().map((q,i)=>(i+1)+'. '+(q.q?.[L]||q.q?.en));const b=by('ask').map((r,i)=>(i+1)+'. '+(r.fix?.[L]||r.fix?.en));
return [A.app.name,'',...(a.length?[t.openQ,...a,'']:[]),...(b.length?[t.ruleQ,...b]:[])].join('\\n')}
function host(u){try{return new URL(u).hostname}catch(e){return ''}}
function item(r){const t=T[L];
return '<div class="item" id="r-'+esc(r.id)+'"><div><h3>'+tx(r.title)+'</h3><div class="badges"><span class="badge st b-'+r.status+'">'+t.st[r.status]+'</span><span class="badge">'+esc(r.cfr)+'</span>'+(r.severity?'<span class="badge st b-'+sevB[r.severity]+'">'+t.rsev[r.severity]+'</span>':'')+(r.effort?'<span class="badge">'+t.E[r.effort]+'</span>':'')+(r.liveCheck?'<span class="badge">'+t.live[r.liveCheck.state]+'</span>':'')+'</div></div>'
+'<div><p><span class="lbl">'+t.finding+'.</span> '+tx(r.finding)+'</p>'+(r.fix?'<p><span class="lbl">'+t.fix+'.</span> '+tx(r.fix)+'</p>':'')+trk(r)+live(r)+ev(r)+'</div></div>'}
function list(rs){return rs.length?rs.map(item).join(''):'<p class="empty">'+T[L].none+'</p>'}
function draw(){const t=T[L];document.documentElement.lang=L==='uk'?'uk':'en';
const gaps=[...by('fail'),...by('partial')].sort((a,b)=>sevN(a)-sevN(b));
const n=s=>by(s).length;
const groups=['technical','administrative','physical','privacy','breach'].map(g=>{const rs=rules.filter(r=>r.safeguard===g);if(!rs.length)return'';
return '<div class="group"><h3>'+t.sg[g]+'</h3><div class="cells">'+rs.map(r=>'<a class="cell s-'+r.status+'" href="#r-'+esc(r.id)+'"><small>'+t.st[r.status]+(r.severity==='high'?' · <b>'+t.rsev.high+'</b>':'')+'</small>'+tx(r.title)+'</a>').join('')+'</div></div>'}).join('');
const V=(A.vendors||[]).slice().sort((a,b)=>['yes','maybe','no'].indexOf(a.seesPhi)-['yes','maybe','no'].indexOf(b.seesPhi));
const vend=V.length?'<table class="stack"><thead><tr>'+t.th.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+V.map(v=>'<tr><td><b>'+esc(v.name)+'</b>'+dep(v)+(v.via?'<br>'+t.via+' '+esc(v.via):'')+(v.evidence||[]).map(x=>'<br><code>'+esc(typeof x==='string'?x:(x.file||'')+(x.line?':'+x.line:''))+'</code>').join('')+'</td><td>'+tx(v.purpose)+'</td><td>'+t.sees[v.seesPhi]+'</td><td><span class="baa-'+v.baa+'">'+t.baa[v.baa]+'</span>'+(v.seesPhi!=='no'&&!v.exempt&&v.signed?'<br><b>'+t.signed[v.signed]+'</b>':'')+(v.contract==='customer'?'<br>'+t.cust:'')+(v.note?'<br>'+tx(v.note):'')+(host(v.baaSource?.url)?'<br><a href="'+esc(v.baaSource.url)+'" rel="noopener">'+esc(host(v.baaSource.url))+'</a>, '+t.checked+' '+esc(v.baaSource.checked||''):'')+'</td><td>'+tx(v.action)+'</td></tr>').join('')+'</tbody></table>':'<p class="empty">'+t.none+'</p>';
const extra=(A.extra||[]).map(x=>'<div class="item"><div><h3>'+tx(x.title)+'</h3><div class="badges"><span class="badge st b-'+(x.severity==='high'?'fail':x.severity==='medium'?'partial':'unknown')+'">'+t.sev[x.severity]+'</span>'+dep(x)+'</div></div><div>'+(x.finding?'<p>'+tx(x.finding)+'</p>':'')+'<p><span class="lbl">'+t.fix+'.</span> '+tx(x.fix)+'</p>'+trk(x)+ev(x)+'</div></div>').join('');
const sec=[['about',t.about],['gaps',t.gaps],['unknown',t.unk],['ask',t.ask],...(extra?[['extra',t.extra]]:[]),...(A.claims?.length?[['claims',t.claims]]:[]),['vendors',t.vend],['migration',t.mig],['pass',t.pass],['method',t.method]];
document.getElementById('app').innerHTML=
'<header class="band"><div class="wrap"><div class="top"><span class="tab">'+t.tab+'</span><div class="lang" role="group" aria-label="Language"><button data-l="en" aria-pressed="'+(L==='en')+'">EN</button><button data-l="uk" aria-pressed="'+(L==='uk')+'">UK</button></div></div>'
+'<div class="hero"><div><h1>'+esc(A.app.name)+': '+t.v[A.verdict].toLowerCase()+'</h1><p class="lead">'+tx(A.summary)+'</p>'+(C.realPhi?.choice==='yes'&&A.verdict!=='ready-to-confirm'?'<p class="urgent">'+t.urgent+'</p>':'')+'</div>'
+'<div><div class="tally" role="img" aria-label="'+STATUSES_TXT()+'">'+['fail','partial','unknown','ask','pass'].map(s=>n(s)?'<i style="width:'+(n(s)/rules.length*100)+'%;background:'+color[s]+(s==='ask'?';opacity:.45':'')+'"></i>':'').join('')+'</div>'
+'<div class="count">'+['fail','partial','unknown','ask','pass'].map(s=>'<a href="#'+({fail:'gaps',partial:'gaps',unknown:'unknown',ask:'ask',pass:'pass'})[s]+'" style="border-color:'+color[s]+'"><b>'+n(s)+'</b>'+t.st[s]+'</a>').join('')+'</div>'
+'<p class="vp">'+t.vtally(V.filter(v=>v.deployment!=='other'&&v.seesPhi!=='no'&&!v.exempt&&!(v.baa==='available'&&(v.signed===undefined||v.signed==='yes'))).length,V.filter(v=>v.deployment!=='other'&&v.seesPhi!=='no'&&!v.exempt).length)+'</p></div></div>'
+verNav()+'<p class="meta">'+esc(A.app.date)+(A.app.commit?' · '+t.commit+' <code>'+esc(A.app.commit)+'</code>':'')+' · '+t.stack+': '+tx(A.app.stack)+'</p></div></header>'
+'<nav class="scroll" aria-label="Sections">'+sec.map(([id,l])=>'<a href="#'+id+'">'+l+'</a>').join('')+'</nav>'
+'<section class="band pane"><div class="wrap"><h2>'+t.score+'</h2><p class="sub">'+t.scoreSub(rules.length)+'</p>'+liveTally()
+'<div class="groups">'+groups+'</div></div></section>'
+'<section class="band" id="about"><div class="wrap"><h2>'+t.about+'</h2><p class="sub">'+t.aboutSub+'</p>'+about()+'</div></section>'
+chg()+'<section class="band" id="gaps"><div class="wrap"><h2>'+t.gaps+'</h2><p class="sub">'+(gaps.some(r=>r.severity)?t.gapsSev:t.gapsSub)+'</p>'+list(gaps)+'</div></section>'
+'<section class="band" id="unknown"><div class="wrap"><h2>'+t.unk+'</h2><p class="sub">'+t.unkSub+'</p>'+list(by('unknown').sort((a,b)=>sevN(a)-sevN(b)))+'</div></section>'
+'<section class="band" id="ask"><div class="wrap"><div class="top"><h2>'+t.ask+'</h2>'+((openQs().length||n('ask'))?'<button class="copy" id="copyq">'+t.copy+'</button>':'')+'</div><p class="sub">'+t.askSub+'</p>'
+(openQs().length?'<h3 style="margin:8px 0 6px">'+t.openQ+'</h3><ol class="mig">'+openQs().map(q=>'<li>'+tx(q.q)+'</li>').join('')+'</ol><h3 style="margin:24px 0 0">'+t.ruleQ+'</h3>':'')+list(by('ask'))+'</div></section>'
+(extra?'<section class="band" id="extra"><div class="wrap"><h2>'+t.extra+'</h2>'+extra+'</div></section>':'')
+(A.claims?.length?'<section class="band" id="claims"><div class="wrap"><h2>'+t.claims+'</h2><p class="sub">'+t.claimsSub+'</p>'+claims()+'</div></section>':'')
+'<section class="band pane" id="vendors"><div class="wrap"><h2>'+t.vend+'</h2><p class="sub">'+t.vendSub+'</p>'+vend+'</div></section>'
+'<section class="band" id="migration"><div class="wrap"><h2>'+t.mig+'</h2>'+((A.migration||[]).length?'<ol class="mig">'+A.migration.map(m=>'<li>'+tx(m.text)+' <span class="badge">'+t.E[m.effort]+'</span></li>').join('')+'</ol>':'<p class="empty">'+t.none+'</p>')+'</div></section>'
+'<section class="band" id="pass"><div class="wrap"><details><summary>'+t.pass+' ('+n('pass')+')</summary><p class="sub" style="margin-top:10px">'+t.passSub+'</p>'+list(by('pass'))+'</details></div></section>'
+'<footer class="band pane" id="method"><div class="wrap"><h2>'+t.method+'</h2><p class="fine">'+t.fine+(rules.some(r=>r.liveCheck)?' '+t.liveFine:'')+'</p>'+cover()+verTable()+'</div></footer>';
const cq=document.getElementById('copyq');if(cq)cq.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(qText());cq.textContent=T[L].copied}catch(e){cq.textContent='—'}});
for(const b of document.querySelectorAll('.lang button'))b.addEventListener('click',()=>{L=b.dataset.l;try{localStorage.setItem('hab-audit-lang',L)}catch(e){}draw()});
if(location.hash){const el=document.getElementById(location.hash.slice(1));if(el)el.scrollIntoView()}}
function STATUSES_TXT(){const t=T[L];return ['fail','partial','unknown','ask','pass'].map(s=>by(s).length+' '+t.st[s]).join(', ')}
draw();
}</script>
</body></html>
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, output, before] = process.argv.slice(2);
  if (!input || !output) {
    console.error('usage: node render.mjs <audit.json> <out.html> [<previous audit.json>]');
    process.exit(2);
  }
  const catalog = JSON.parse(readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
  const audit = JSON.parse(readFileSync(input, 'utf8'));
  const titles = JSON.parse(readFileSync(new URL('./titles.json', import.meta.url), 'utf8'));
  const intake = JSON.parse(readFileSync(new URL('./intake.json', import.meta.url), 'utf8'));
  const errs = validate(audit, catalog, titles, intake);
  if (errs.length) {
    console.error(`audit.json has ${errs.length} problem(s):\n- ` + errs.join('\n- '));
    process.exit(1);
  }
  const previous = before ? JSON.parse(readFileSync(before, 'utf8')) : null;
  if (previous && !(previous.app?.version < audit.app.version)) {
    console.error('the previous audit.json must have a lower app.version');
    process.exit(1);
  }
  writeFileSync(output, render(audit, catalog, titles, intake, previous));
  console.log(`wrote ${output}`);
}
