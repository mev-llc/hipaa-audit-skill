# Rules for building with patient data

PHI is anything that ties a person to their health or care: a name beside an appointment is enough. The names in brackets are
controls of the `hipaa-audit` catalog. The numbers are common choices, not HIPAA's: agree them with the client.

## Plan

Decide these before the first screen. Added later, each one touches every route.

- **Who may open which record.** A role is not enough: name the rule that ties a person to a record, and check it on the
  server. In a product for several customers, the customer comes from the session, and a missing one finds no rows. [record-ownership, tenant-isolation]
- **One place that reads PHI.** Reads and changes go through one layer that checks access and writes the audit row in the same
  transaction. No row, no answer. [audit-controls]
- **What the audit row holds.** Who, what action, which records (a list or an export names every patient in it), when, and
  whether it was refused. No PHI beyond ids. The app's own database role can add rows but not change or delete them. [audit-integrity]
- **Who reads the log.** Plan the review screen or report together with the log. [activity-review]
- **How access ends.** Deactivation and a changed role stop the next request, not the next sign-in. The server ends an idle
  session, and the screen hides the record at the same time. [access-ends, auto-logoff]
- **Where PHI leaves.** Draw every exit: email, push, SMS, files, logs, error tracking, analytics, AI, webhooks. Each outside
  service that can receive PHI needs a signed BAA first. "The vendor offers one" is not signed. [business-associates]
- **How data changes and ends.** Keep the old value of an edit, mark as deleted before removing, and set a retention period. [phi-integrity, retention-disposal]

## Write

- **Deny by default.** A new route is closed until it names its check. An id from the caller proves nothing. [access-default-deny]
- **Return only what the screen shows.** A field hidden on the screen is still disclosed. [minimum-necessary]
- **Keep PHI out of addresses.** Search by name, phone or birth date goes in the request body. Links carry a random id. [no-phi-in-urls]
- **Keep PHI off the device.** No drafts, queues or caches of records in `localStorage`, IndexedDB or a phone's plain storage. If the
  product must work offline, encrypt them, clear them at sign-out and turn device backup off. [no-phi-in-browser-storage]
- **Log ids and codes.** Never a request body, a whole error object or a vendor's reply: they quote the data. [no-phi-in-logs]
- **Messages say nothing.** Email, SMS and push carry a neutral text and a link that needs a sign-in. This includes the subject, the
  attachment's name and the lock screen. [no-phi-in-messages]
- **Fixed error texts.** The reply has a code and a fixed sentence, never the database's or the vendor's own words. [no-error-leakage]
- **Exports are an event.** A separate permission, a limit and an audit row. [exports-recorded]
- **Same field, same right.** Every path that writes a field asks for the same permission, imports and "create" forms included. [access-rbac]
- **Callers prove themselves.** Webhooks are checked by signature, jobs and services by their own identity. [service-boundary]
- **Sign-in resists guessing.** Limit repeated attempts. Every sign-in path, the old one and the social one included, asks for the
  second factor. [abuse-protection, mfa]
- **"Anonymous" needs proof.** Without a name, dates, places and groups of one or two still point to a person. [deidentification]
- **Invented people only** in seeds, tests, screenshots and prompts. [synthetic-data-only]

## Test

A rule that a test holds stays true after the next change. Start with the first three.

1. Every registered route refuses a caller without a session. The list of routes comes from the app, so a new route is covered by itself.
2. For each kind of record, a person with a valid session and the wrong record gets a refusal, for reading and for writing.
3. A made-up patient with unmistakable values goes through the real code, and those values appear in no log, address, message or error.
4. A refused or failed audit write refuses the read.
5. A deactivated person is refused on the next request.

Check each guard once by breaking the code on purpose. A guard that has never failed proves nothing.

## Review

Ask these of the change, and answer with a file and line:

- Does an error, a timeout or a missing value on an access decision end in "no"?
- Can the caller change an id, a role or a customer in the request and get more?
- Does a new or changed route appear in the route test, and does it write an audit row?
- Did PHI get a new exit: a log line, an address, a message, a file, a service?
- Does a new field in a reply appear on the screen? If not, why is it sent?
- Does the change make a restriction weaker for an old client, an old session or an old sign-in?

A finding that shows PHI to somebody without a right to it blocks the change.

## Start and move

- **Before real patients:** signed BAAs with every service that gets PHI, a dated risk analysis, a named person responsible for
  security, trained staff with a record of it, a written plan for incidents, and one restore that was really tested. [risk-analysis,
  security-official, workforce-training, incident-response, contingency-backup]
- **Keep the proof.** A setting in a cloud console or a signed paper that nobody can show does not count.
- **An old system stays a risk until it is off.** List its exports, scheduled emails, keys and accounts. Give it a date to be switched
  off and an owner, then delete its data. The same goes for an old sign-in kept "for now". [retention-disposal]
- **Move real records** outside any builder or preview tool, and record who moved them.
