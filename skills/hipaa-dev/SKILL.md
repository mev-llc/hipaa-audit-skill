---
name: hipaa-dev
description: Rules and ready guard tests for building an app that holds patient data (PHI) under HIPAA. Use when planning, writing, testing or reviewing code in a healthcare app - patient records, access checks, audit log, exports, emails and notifications, logs, URLs, browser or phone storage, file uploads, a new outside service, a migration from an old system - or when someone asks "how do I build this so it is HIPAA compliant", "як зробити це за HIPAA". To assess an existing app and get a report, use hipaa-audit instead.
---

# Building for HIPAA

`rules.md` holds the rules, in four parts. Read only the part for the work at hand:

| Work | Part |
|---|---|
| a design, a plan, a new module or service | Plan |
| code or a fix | Write |
| tests, or a check that should stay | Test |
| a review of somebody's change or your own | Write, then Review |
| a new project, a move from an old system | Start and move |

1. Say which rules the change touches. Most changes touch two or three; do not list the rest.
2. Follow them. When the project's own rules are stricter, those win. When they are looser, say so and ask.
3. When a rule cannot be met in this change, name the gap and its ticket. Never leave it silent.

`tests/guards.mjs` has small checks without dependencies, and `tests/guards.sample.test.mjs` shows each on a made-up app.
Copy both into the project and connect them to its real routes and messages.

Never use real patient data in code, tests, tickets or prompts. This is engineering help, not legal advice.
