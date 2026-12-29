"""Writes examples/audit.json: findings for "Riverside Intake", an app that does not exist."""
import json, pathlib
D = "2026-12-29"
t = lambda en, uk: {"en": en, "uk": uk}
F = lambda file, line, note: {"file": file, "line": line, "note": note}
N = lambda pattern, note: {"searched": pattern, "note": note}
C = lambda i, note: {"stated": i, "note": note}
def ctx(i, en, uk, choice=None):
    return {"id": i, "answer": t(en, uk), "source": "client", "date": D, **({"choice": choice} if choice else {})}
def rule(i, status, find, ev, fix=None, effort=None):
    return {"id": i, "status": status, "finding": t(*find), "evidence": ev, **({"fix": t(*fix)} if fix else {}), **({"effort": effort} if effort else {})}
rules = [
 rule("access-default-deny","fail",("The endpoint that exports appointments answers without a session.","Маршрут експорту записів на прийом відповідає без сесії."),[F("api/routes/export.ts",12,"no session check")],("Require a session on every route and add a test that catches an open one.","Вимагати сесію на кожному маршруті й додати тест, що ловить відкритий."),"S"),
 rule("access-rbac","partial",("Staff and patients are separated, but any staff member can open any clinic's patients.","Персонал і пацієнти розділені, але будь-який працівник відкриває пацієнтів будь-якої клініки."),[F("api/middleware/role.ts",20,"role only, no clinic check")],("Check the caller's clinic on every patient query.","Перевіряти клініку користувача в кожному запиті пацієнта."),"M"),
 rule("unique-user-id","pass",("Each person has an account with a unique email.","Кожна людина має акаунт з унікальним email."),[F("db/schema.sql",8,"unique email")]),
 rule("emergency-access","ask",("The code has no emergency access path.","У коді немає шляху екстреного доступу."),[N("break-glass|emergency access","nothing found")],("Do you have a written procedure for reaching records in an emergency?","Чи є у вас письмова процедура доступу до записів в екстреній ситуації?")),
 rule("auto-logoff","fail",("Sessions last seven days with no idle limit.","Сесії живуть сім днів без ліміту неактивності."),[F("api/session.ts",5,"seven-day session")],("End idle sessions after 15 minutes, on the server and in the browser.","Завершувати неактивні сесії через 15 хвилин, на сервері й у браузері."),"S"),
 rule("encryption-at-rest","unknown",("The database is hosted; the code does not show its disk encryption.","База на хостингу; шифрування диска в коді не видно."),[F("api/db.ts",3,"hosted database")],("Ask the host for its encryption statement for your plan.","Запитати в хостингу підтвердження шифрування для вашого тарифу."),"S"),
 rule("audit-controls","fail",("Nothing records who opened a patient's record.","Ніщо не записує, хто відкривав запис пацієнта."),[N("audit|access_log in api/ and db/","nothing found")],("Record every read and change: who, which record, when.","Записувати кожне читання і зміну: хто, який запис, коли."),"M"),
 rule("activity-review","fail",("There is no log to review.","Немає журналу, який можна переглядати."),[N("audit in web/","no screen")],("Add a review screen once the log exists.","Додати екран перегляду, коли з'явиться журнал."),"M"),
 rule("audit-integrity","fail",("There is no log to protect.","Немає журналу, який треба захищати."),[N("audit in db/","no table")],("Give the app rights only to add and read log rows.","Дати застосунку права лише додавати й читати записи журналу."),"S"),
 rule("person-authentication","pass",("Passwords are stored as bcrypt hashes.","Паролі зберігаються як bcrypt-хеші."),[F("api/auth.ts",31,"bcrypt")]),
 rule("password-policy","partial",("The minimum is 8 characters.","Мінімум — 8 символів."),[F("api/auth.ts",18,"length check")],("Raise the minimum to 12.","Підняти мінімум до 12."),"S"),
 rule("mfa","fail",("There is no second factor.","Другого фактора немає."),[N("totp|mfa|second factor","nothing found")],("Add an authenticator app for staff.","Додати застосунок-автентифікатор для персоналу."),"M"),
 rule("transmission-security","pass",("All addresses use https and cookies are Secure.","Усі адреси через https, cookie мають Secure."),[F("api/session.ts",9,"Secure, HttpOnly")]),
 rule("security-headers","fail",("No security headers are set.","Заголовків безпеки немає."),[N("Strict-Transport-Security|Content-Security-Policy","nothing found")],("Set HSTS, nosniff, a framing rule and a content policy.","Додати HSTS, nosniff, заборону вбудовування і політику вмісту."),"S"),
 rule("no-phi-in-logs","fail",("The intake handler logs the whole form.","Обробник анкети логує всю форму."),[F("api/routes/intake.ts",27,"console.log of the request body")],("Log an id and a result, never the form.","Логувати ідентифікатор і результат, ніколи не форму."),"S"),
 rule("no-phi-in-urls","partial",("Patient search puts the name in the address.","Пошук пацієнта кладе ім'я в адресу."),[F("web/src/Search.tsx",14,"name in the query string")],("Send the search in the request body.","Надсилати пошук у тілі запиту."),"S"),
 rule("no-phi-in-browser-storage","fail",("The form's draft, birth date included, stays in localStorage.","Чернетка форми разом із датою народження лишається в localStorage."),[F("web/src/Intake.tsx",48,"draft saved to localStorage")],("Keep drafts on the server or in memory.","Тримати чернетки на сервері або в пам'яті."),"S"),
 rule("no-error-leakage","partial",("Database errors reach the user as they are.","Помилки бази доходять до користувача як є."),[F("api/error.ts",6,"error text returned")],("Return a fixed message.","Повертати фіксоване повідомлення."),"S"),
 rule("synthetic-data-only","pass",("Seed data is clearly invented.","Тестові дані явно вигадані."),[F("db/seed.ts",3,"Test Patient 001")]),
 rule("secrets-not-committed","pass",("No keys were found, and env files are ignored.","Ключів не знайдено, env-файли ігноруються."),[F(".gitignore",2,".env*")]),
 rule("risk-analysis","fail",("The client says none was done.","Клієнт каже, що його не робили."),[C("security","no risk analysis")],("Write a dated risk analysis before adding patients.","Написати датований аналіз ризиків, перш ніж додавати пацієнтів."),"M"),
 rule("workforce-training","fail",("The client says staff were not trained.","Клієнт каже, що персонал не навчали."),[C("security","no training")],("Train everyone with access and keep the record.","Навчити всіх, хто має доступ, і зберегти запис."),"S"),
 rule("contingency-backup","partial",("Backups run daily; a restore was never tested.","Копії робляться щодня; відновлення не перевіряли."),[C("backups","daily, restore not tested")],("Test one restore and write down the steps.","Перевірити одне відновлення і записати кроки."),"S"),
 rule("business-associates","fail",("The client says no BAA is signed.","Клієнт каже, що жодного BAA не підписано."),[C("baas","none signed")],("Sign with every vendor that receives patient data, or replace it.","Підписати з кожним сервісом, що отримує дані пацієнтів, або замінити його."),"M"),
 rule("breach-notification","ask",("The code cannot show an incident procedure.","Код не може показати процедуру на випадок інциденту."),[],("Who decides on a breach, and how are patients told within 60 days?","Хто приймає рішення щодо витоку і як пацієнтів повідомляють протягом 60 днів?")),
]
audit = {
 "app": {"name": "Riverside Intake (made-up example)", "date": D, "stack": t("React, Node.js API, hosted PostgreSQL. This app does not exist.", "React, API на Node.js, PostgreSQL на хостингу. Цього застосунку не існує.")},
 "verdict": "not-ready",
 "summary": t("Not ready for patient data. One endpoint exports appointments to anyone, whole forms land in the logs, and nothing records who opened a record. No BAA is signed. This is a made-up example that shows what the report looks like.", "Не готово для даних пацієнтів. Один маршрут віддає записи на прийом будь-кому, цілі форми потрапляють у логи, і ніщо не записує, хто відкривав запис. Жодного BAA не підписано. Це вигаданий приклад, який показує, як виглядає звіт."),
 "context": [
  ctx("purpose","Patients fill in a form before a visit; staff review it.","Пацієнти заповнюють анкету перед візитом; персонал її переглядає."),
  ctx("phase","A prototype.","Прототип.","prototype"), ctx("realPhi","No, test data only.","Ні, лише тестові дані.","no"),
  ctx("dataKinds","Contacts, birth dates, symptoms, insurance.","Контакти, дати народження, симптоми, страховка."),
  ctx("baas","None.","Жодних."), ctx("security","No risk analysis and no training.","Немає ні аналізу ризиків, ні навчання."), ctx("backups","Daily; a restore was never tested.","Щодня; відновлення не перевіряли."),
  *({"id": i} for i in ("users","entity","volume","systems","platform","offCode","target","deadline"))],
 "rules": rules,
 "extra": [{"severity":"high","title":t("Symptoms are sent to an AI service","Симптоми надсилаються в AI-сервіс"),"finding":t("The summary button sends the full form to a model provider with no BAA.","Кнопка підсумку надсилає всю форму постачальнику моделі без BAA."),"fix":t("Use a provider under a BAA, or remove the feature.","Використати постачальника з BAA або прибрати функцію."),"evidence":[F("api/routes/summary.ts",22,"form placed in the prompt")]}],
 "vendors": [
  {"name":"Example Hosting","purpose":t("App and database","Застосунок і база"),"seesPhi":"yes","baa":"unknown","evidence":["api/db.ts:3"],"action":t("Ask whether your plan includes a BAA.","Запитати, чи ваш тариф містить BAA.")},
  {"name":"Example AI","purpose":t("Form summaries","Підсумки анкет"),"seesPhi":"yes","baa":"unknown","evidence":["api/routes/summary.ts:22"],"action":t("Sign a BAA or replace it.","Підписати BAA або замінити.")},
  {"name":"Example Fonts","purpose":t("Web fonts","Веб-шрифти"),"seesPhi":"no","baa":"not-needed"}],
 "migration": [
  {"text":t("Close the open export and stop logging forms.","Закрити відкритий експорт і перестати логувати форми."),"effort":"S"},
  {"text":t("Move to hosting and an AI provider under a BAA.","Перейти на хостинг і AI-постачальника з BAA."),"effort":"L"},
  {"text":t("Add the access log, a second factor and idle sign-out.","Додати журнал доступу, другий фактор і вихід за неактивності."),"effort":"M"}],
}
pathlib.Path(__file__).with_name("audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
