# HIPAA assessment: Riverside Intake (made-up example)

2026-12-29 · Version 1

## Executive summary

Not ready for patient data. One endpoint exports appointments to anyone, a patient can open another patient's form, whole forms land in the logs, and nothing records who opened a record. No BAA is signed. This is a made-up example that shows what the report looks like.

PHI is patient data that HIPAA protects. A BAA is the contract that lets a service handle it.

### What we found

| Result | Controls |
| --- | --- |
| Fails | 21 |
| Partly in place | 13 |
| Not visible in the code | 1 |
| Needs your answer | 9 |
| In place | 5 |

### What to do first

1. Close the open export, check whose record is opened and who may change roles, and stop logging forms.

### How we will do it

| Stage | Goal | Work items |
| --- | --- | --- |
| 1. Close access to outsiders | Nobody without a right to patient data can reach it | 1 |
| 2. Close the gaps | Every control HIPAA asks for is in place | 2 |
| 3. Prove it | Papers, tests and records that an auditor can read | 1 |

## The app today

Patients fill in a form before a visit; staff review it.

React, Node.js API, hosted PostgreSQL. This app does not exist.

## What already works

- **Each person has their own account.** Each person has an account with a unique email.
- **Passwords are stored as slow hashes.** Passwords are stored as bcrypt hashes.
- **Data travels only over TLS.** All addresses use https and cookies are Secure.
- **Seed and test data are synthetic.** Seed data is clearly invented.
- **No secrets in the code.** No keys were found, and env files are ignored.

## What has to change

### High: patient data can reach somebody without a right to it

| What we found | What to do | Effort |
| --- | --- | --- |
| The summary button sends the full form to a model provider with no BAA. | Use a provider under a BAA, or remove the feature. | days |
| The endpoint that exports appointments answers without a session. | Require a session on every route and add a test that catches an open one. | under a day |
| Staff and patients are separated, but any staff member can open any clinic's patients. | Check the caller's clinic on every patient query. | days |
| Nothing records who opened a patient's record. | Record every read and change: who, which record, when. | days |
| The intake handler logs the whole form. | Log an id and a result, never the form. | under a day |
| The client says no BAA is signed. | Sign with every vendor that receives patient data, or replace it. | days |
| Any signed-in patient can open another patient's form by changing its id. | Check on the server that the form belongs to the caller. | under a day |
| Forms are filtered by clinic, but appointments are not. | Take the clinic from the session in every query. | days |
| The reminder job checks a shared secret; the scheduling webhook accepts any caller. | Verify the signature of each webhook. | under a day |
| The reminder email names the patient and the reason for the visit. | Send a neutral text with a link that needs a sign-in. | under a day |
| An analytics tag runs on the intake form and sends page addresses. | Remove the tag from every page that a patient sees after sign-in or booking. | under a day |
| Any staff member can make themselves an administrator. | Let only administrators change roles, never their own, and record each change. | under a day |

### Medium: a required safeguard is missing

| What we found | What to do | Effort |
| --- | --- | --- |
| Sessions last seven days with no idle limit. | End idle sessions after 15 minutes, on the server and in the browser. | under a day |
| There is no log to review. | Add a review screen once the log exists. | days |
| There is no log to protect. | Give the app rights only to add and read log rows. | under a day |
| There is no second factor. | Add an authenticator app for staff. | days |
| A password reset link works once, but it never expires. | End the link after an hour. | under a day |
| Patient search puts the name in the address. | Send the search in the request body. | under a day |
| The form's draft, birth date included, stays in localStorage. | Keep drafts on the server or in memory. | under a day |
| The client says none was done. | Write a dated risk analysis before adding patients. | days |
| With no risk analysis, no risk has an owner or a date. | Give each risk an owner, a date and an outcome. | under a day |
| The client says staff were not trained. | Train everyone with access and keep the record. | under a day |
| Backups run daily; a restore was never tested. | Test one restore and write down the steps. | under a day |
| The patient list returns whole forms, although the screen shows only names. | Return only the fields the list shows. | under a day |
| A deactivated person keeps working until the session ends, up to seven days. | Check the account on each request, or end its sessions when it is deactivated. | under a day |
| The export leaves no record. | Limit exports to one role and record who took what. | under a day |
| Cookies are protected, but the database holds the tokens as they are. | Store only a hash of the token. | under a day |
| Uploads are limited by size, not by type, and nothing scans them. | Allow the expected types only and scan each file before staff open it. | days |
| Sign-in accepts any number of attempts. | Slow down repeated failures by account and by address. | under a day |
| Nothing is ever deleted, and no period is set. | Agree the periods with the client and dispose of data on schedule. | days |
| Only staff can edit a form, but an edit replaces the earlier answers without a trace. | Keep the old value, the person and the time of each change. | days |
| The "anonymous" statistics file has no names but keeps birth dates and postcodes. | Remove or generalise all 18 identifiers, or treat the file as patient data. | under a day |

### Low: hardening

| What we found | What to do | Effort |
| --- | --- | --- |
| The minimum is 8 characters. | Raise the minimum to 12. | under a day |
| No security headers are set. | Set HSTS, nosniff, a framing rule and a content policy. | under a day |
| Database errors reach the user as they are. | Return a fixed message. | under a day |

## Services that can receive patient data

| Service | BAA | What to do |
| --- | --- | --- |
| **Example Hosting**: App and database | Not signed; the vendor's position is unclear | Ask whether your plan includes a BAA. |
| **Example AI**: Form summaries | Not signed; the vendor's position is unclear | Sign a BAA or replace it. |

## Roadmap

### Stage 1. Close access to outsiders

**Goal:** Nobody without a right to patient data can reach it.

| Work | Effort |
| --- | --- |
| Close the open export, check whose record is opened and who may change roles, and stop logging forms. | under a day |

### Stage 2. Close the gaps

**Goal:** Every control HIPAA asks for is in place.

| Work | Effort |
| --- | --- |
| Move to hosting and an AI provider under a BAA. | a week or more |
| Add the access log, a second factor and idle sign-out. | days |

### Stage 3. Prove it

**Goal:** Papers, tests and records that an auditor can read.

| Work | Effort |
| --- | --- |
| Write the risk analysis and the incident plan, train the staff and test one restore. | days |

## What we need from you

Each answer settles a control or changes the plan.

1. Who signs in (patients, clinic staff, admins), and roughly how many of each?
2. Is the client a provider, clinic or health plan (covered entity), or a company serving them (business associate)?
3. How many patient records are there now, and is there history to migrate?
4. Does it connect to an EHR or other systems (Epic, Cerner, labs, pharmacies, billing)?
5. What is it built and hosted on, and on which plan (for example Base44, Supabase or Firebase, and the tier)?
6. Which tools outside the app touch patient data: Zapier or Make, email marketing, Google Forms or Sheets, CSV exports, support chat, AI tools staff paste into?
7. Where should it run after the move: your own cloud (which), another platform, or no preference?
8. Is there a deadline or event driving this (a contract, a clinic launch, an audit)?
9. Do you have a written procedure for reaching records in an emergency?
10. Ask the host for its encryption statement for your plan.
11. Who decides on a breach, and how are patients told within 60 days?
12. Who is responsible for security, by name?
13. When was security last evaluated, and when is the next time?
14. Are laptops and phones that open the app encrypted and locked, and how are they disposed of?
15. Who answers a request for a copy or a correction, and how fast?
16. Will patient contacts be used for marketing or reviews, and where is the permission kept?
17. Which written security policies exist, and when were they last reviewed?
18. Who is told when something looks wrong, and what do they do first?

## How we checked, and the limits

An AI model read the source code against a catalog of 49 controls taken from the HIPAA Security, Privacy and Breach Notification Rules, and people should confirm its findings. This is a gap assessment, not a certification and not legal advice.
