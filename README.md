# HIPAA audit skill for Claude Code

Point it at the code of a healthcare app. It checks 49 controls from the HIPAA Security, Privacy and Breach Notification Rules, looks up whether each vendor signs a BAA, and writes two reports in English and Ukrainian: a page with the evidence for the people who fix the code, and a shorter document with a staged plan for the people who decide.

![The report for a made-up app](examples/report.png)

> **This is a gap assessment, not a certification and not legal advice.** An AI model reads the code, so it can miss things or be too strict. Have a person check the findings before you act on them.

## What the report holds

- A verdict and a scorecard: passes, partial, fails, unknown, or a question for the client.
- For each control: what was found, the file and line, the fix and its size, how bad it is, and whether it was seen in a running app or only read in code.
- What was reviewed and what was not, and the tickets that already cover a gap.
- Every outside service, whether it can receive patient data, and its BAA position with a link to the vendor's page.
- The work left, in order, and what changed since the previous version of the report.

The report in the picture is for an app that does not exist: [`examples/report.html`](examples/report.html). The client document for the same app: [English](examples/hipaa-report.en.md), [Ukrainian](examples/hipaa-report.uk.md).

## How well it works

We planted 24 problems and 8 false trails in a small made-up app and ran the skill on it without the answers. The app, the answers, the results and what they do not prove are in [`bench`](bench/README.md).

Some controls cannot be seen in code: training, signed BAAs, policies, a restore that was really tested. The skill asks about them and never guesses a pass.

## Install

In Claude Code:

```
/plugin marketplace add mev-llc/hipaa-audit-skill
/plugin install hipaa-audit@mev-hipaa
```

Or copy the folders in `skills` into `~/.claude/skills/`. The report script needs Node.js and nothing else.

## Use

Open the app's folder in Claude Code and ask:

```
Audit this app for HIPAA
```

It first asks about things the code cannot show: real patients, signed BAAs, backups, training. "I don't know" is a fine answer, and it becomes a question in the report.

## While you build

The plugin has a second skill, `hipaa-dev`: short rules for planning, writing, testing and reviewing code that touches patient data, and small guard tests to copy into a project. Claude Code loads it when the work calls for it, or ask:

```
Plan this feature by the HIPAA rules
```

The tests send a made-up patient through your code and fail when the name shows up in a log, an address, a message or somebody else's screen. They catch common mistakes; they do not prove that an app is safe.

## What it does with your code

- The skill tells Claude to read only: not to edit, install or run the audited app, and not to open real `.env` files.
- Claude Code sends the code it reads to the model you use. Do not run it on a folder that holds real patient data.
- The report lists weak points. If Claude has an artifact tool, the page is created there, private to you; otherwise it is a local file. Share it with care.

## Change it

| File | What it holds |
|---|---|
| `skills/hipaa-audit/SKILL.md` | the steps |
| `skills/hipaa-audit/rules.json` | the 49 controls |
| `skills/hipaa-audit/intake.json` | the questions asked first |
| `skills/hipaa-audit/render.mjs` | checks the findings and builds the page |
| `skills/hipaa-audit/document.mjs` | writes the client document |
| `bench` | a made-up app to test the skill on |
| `skills/hipaa-dev/rules.md` | the rules for building |
| `skills/hipaa-dev/tests` | the guard tests and a sample |

Some numbers, such as 15 idle minutes and 12-character passwords, are this catalog's choice. HIPAA does not name them.

Run the tests with `node --test test/*.test.mjs skills/hipaa-dev/tests/*.test.mjs`.

## Who made it

This tool was developed by [MEV](https://mev.com), a custom software engineering company with 20 years of [healthcare software development](https://mev.com/solutions/healthcare-software-development) experience.

MEV uses the tool as part of its [vibe-coded healthcare app hardening and migration services](https://mev.com/solutions/healthcare-software-development/vibe-coded-healthcare-app-to-production) to assess technical risks and scope the engineering work needed before production.

## License

MIT. See [LICENSE](LICENSE).
