# Campazz

Campus + compass. Always write it as Campazz, and never with a "u".

The idea: what you want to do next, someone has already done, so talk to them. People add what they want to do (`profiles.goals`) and what they've done (`experiences`, one row each, with a `kind`), and `app.js` matches the two by the words they share.

A student network, live at https://campazz.vercel.app/ and open to anyone with an email address at a listed university. (It was called Campus Connect, then Campus Konnect; the old links redirect.)
The app lives in `campus/` and has its own Vercel project, `campus-connect`. It shares this repository with the portfolio but not its address, because the portfolio's admin page can keep a GitHub key in the browser. Pushing to `main` publishes both.

- `campus/js/app.js`: every screen. `campus/js/api.js`: talks to Supabase with the public key only. `campus/css/app.css`: the design.
- `campus/rules.html`, `campus/privacy.html`: not yet checked by a lawyer. If the app starts keeping something new about people, change the privacy page too.
- `campus/vercel.json`: security rules and redirects.
- `schema.sql`, then `social.sql`, then `paths.sql`, then `proof.sql`, then `circles.sql`, `company.sql` and `sprints.sql`: every rule, enforced in the database. Then `cv.sql`, `talks.sql`, `drop.sql`, `care.sql`, `drop-cron.sql`, `law.sql`, `india.sql`, `look.sql` and `audit.sql` (`audit.sql` isn't on the live database yet: it needs Tejith's approval). All of them, and `remind-cron.sql`, are already applied to the live project.
- There are no made-up people or posts in the app. Don't add any.

## Is it real?
- `confirmations`: someone can confirm another person's work, startup, club or research only if they list the same place (`app.place` ignores "Pvt Ltd" and anything after a comma; `place` in `app.js` must match it) for a time that overlaps. If they remove their own entry, their confirmation stops counting.
- This can still be cheated by two friends who invent the same company. That's why the app shows who confirmed, and never says "verified" or "fake".
- `reviews` are the reality checks. Nobody reads that table directly: `reality()` hands them out and leaves out the name, role and exact date of unnamed ones. Never add anything there that could give a writer away.
- Not built yet: a "company email checked" label. It needs the email sender first.

## The company confirms it
- A student types their manager's work email. The `ask-company` function (in `functions/`) emails one question with a private link, and `campus/confirm.html` takes the answer. The student never sees the link. The address and the link are stored only as scrambled copies.
- The label names the email domain, not "the company", because that is all we really know.
- "I doubt this" sends an entry to the moderators. Taking a false one off also removes everything that person confirmed for others.

### To switch it on
1. Verify campazz.com in Resend.
2. In Supabase, Edge Functions, Secrets, add `RESEND_API_KEY` and `MAIL_FROM` (such as `Campazz <confirm@campazz.com>`). The owner pastes the key himself.
3. If the site has moved to campazz.com, change `SITE` in the function and deploy it again.
4. Set `COMPANY = true` in `campus/js/api.js`.
5. Update three texts that say we don't check with companies: the FAQ in `app.js`, "What confirmed means" on the Rules page, and the Privacy page (what is kept about a check, and Resend as a company involved).
6. Send one to an address of your own first.

## Sprints and the daily reminder
- A sprint (`sprints`) is a group working on the same thing from the same day. Being in one is a journey with `sprint` set, so daily lines, "Well done" and reports work as usual. Lines count only on the sprint's own days. Joining closes three days after the start.
- The reminder: every 5 minutes `remind-cron.sql` looks for people who are due (`app.due()`) and, only if there are any, calls the `remind` function. It sends a push with no words in it; the words are in `campus/sw.js`. It goes quiet after a week without a line.
- The push keys are made by the function on its first run and kept in `app.push`. Don't delete that row, or every device has to turn reminders on again. Moving the site to a new address also means turning them on again.

## Circles, teams and Today
- A circle is a label on a post (`posts.circle`). The `campus` circle is one row for everybody: posts in it are forced to `audience = 'campus'`, so each university sees only its own.
- "Find a team" is the `project` kind of post, with who is needed and how many spots. `joins` holds the requests. Saying yes (`answer_join`) also opens a one-to-one chat.
- Today: `journeys` is what someone is working on (one per circle), `days` is one line a day, `cheers` is "Well done". Missing a day never resets anything.
- Only moderators open or close circles, from the Circles page.

## The Friday Drop
- Every Friday at 14:30 UTC (8 pm in India) `drop-cron.sql` runs `app.run_drop()`: it gives each person in `drop_members` one person who has done what they want to do, or else someone who wants the same thing. `seats` is how many students a week someone is willing to be given to.
- Matching is by shared words, like `words` and `done` in `app.js`. The list of skipped words is in both `app.js` and `drop.sql`; a test fails if they differ.
- `my_drops()` never says what the other person answered unless both said yes. Keep it that way.
- Two people never get each other twice. Two unanswered Drops in a row pause someone.

## People's data
- `my_data()` is the copy people download in Settings. If a new table keeps something about people, add it there, to the privacy page, and to `app.tidy()` if it should go after a while.
- `app.tidy()` runs every night and does what the "How long it stays" table on the privacy page promises.
- `make-pages.py` writes every page except the app, plus `vercel.json` and the sitemap. Change the words there, not in the HTML, and change the date (`WHEN`) with the terms or privacy page. `security.txt` expires in December 2027.
- The contact page names Tejith as grievance officer, with a reply in 24 hours and an answer in 7 days (India's IT Rules, as changed in February 2026).

## What India's rules ask for, and where it is
Checked on 27 December 2026 against the texts on meity.gov.in and cert-in.org.in. Not checked by a lawyer.
- **Rules, privacy page and terms on the site; a named grievance officer; a complaint form with deadlines** (IT Rules 3(1)(a), 3(2)): `make-pages.py`, `complain()` in `law.sql`. Legal deadlines: 2 hours for a private or sexual picture or an impersonation, 36 hours to remove other content that breaks the rules, 7 days for the rest. A written court or government order to remove something: 3 hours.
- **A reminder to members every 3 months** (3(1)(c)): `reminder()` in `care.js`.
- **Keep what was removed, and sign-up details of people who leave, for 180 days** (3(1)(g), (h)): the report keeps the words for a year, `app.left_us` keeps the details.
- **Security logs for 180 days, stored in India** (CERT-In 2022): `app.events`, in the Mumbai database.
- **The rules and the notice in an Indian language** (IT Rules 3(1)(a), DPDP Act section 5): `languages.html`, in Hindi and Telugu. Have someone who reads each well check it.
- **Sexual offences against children have to be reported** (POCSO Act): cybercrime.gov.in, the police on 112, or Childline on 1098. The moderator page says so next to such a complaint.
- **Only universities in India can join** for now (`app.open_to`), so other countries' laws matter less.
- **A written order to remove something** has to be followed within 3 hours, and one for information within 72 hours. Ask a lawyer at once, and keep the order.
- **A clear notice before consent, a copy, correction, deletion** (DPDP Rules, main duties from 13 May 2027): `notice()` in `care.js`, `app.agreed`, `my_data()`, `delete_me()`. When the terms or privacy page change in a way that matters, change `TERMS` in `care.js` and `WHEN` in `make-pages.py`, and everyone is asked again.
- Still to settle with a lawyer: whether the DPDP rule on keeping logs for a year applies here, and what is needed if students outside India join (the UK's Online Safety Act asks for a written risk assessment, for one).

## If something leaks or someone breaks in
1. Write down the time you noticed. The clock starts now.
2. Stop it: change the Supabase, Vercel, GitHub, Google and Cloudflare passwords, rotate the keys in Supabase, and take the site down if you have to.
3. **Within 6 hours:** report it to CERT-In, incident@cert-in.org.in or 1800-11-4949.
4. **Without delay:** tell the members affected what happened, what it means for them, what you've done, what they should do, and who to ask.
5. From 13 May 2027, also tell the Data Protection Board at once, with details within 72 hours.
6. Don't delete logs. `app.events` and Supabase's own logs show what happened.

## Phone alerts
- A trigger puts a word such as `drop` in `app.outbox` for people who turned alerts on. The `remind` function encrypts it for their browser, and `campus/sw.js` turns it into a sentence. Never put a name or a message in it.

## Tests
`test-schema.mjs` tries to break the database rules. For the browser tests, start `serve.mjs` and `fake-server.mjs`, then run `test-app.py` (three people use everything) and `test-human.py`. Restart `fake-server.mjs` before each run. `storage-stub.sql` is only for tests. `make-universities.py` builds the list of university addresses.

## To add a missing university
Check the domain on the institution's own site first, and never add a school for under-18s. Add it to `universities.csv`, `campus/data/universities.json`, `india-extra.json` (if it's Indian) and the live `universities` table. The page uses the JSON to give a helpful answer; the database makes the real decision.

## To switch on the human check
1. Make a free Cloudflare Turnstile widget for the site's address. It gives a site key (public) and a secret key.
2. Paste the site key into `HUMAN` in `campus/js/api.js` and push.
3. Put the secret key in Supabase > Authentication > Attack Protection. Never put it in the code.

Do steps 2 and 3 together: with only one of them, nobody can sign in. Then add Cloudflare to the privacy page.

## Before other students join
1. Supabase > Authentication > Hooks > Before User Created: choose `public.only_universities`.
2. Put the code (`{{ .Token }}`) in both the **Confirm signup** and **Magic Link** email templates, and connect an email sender on a domain you own.
3. Switch on the human check.
4. Get JGU's permission, and two or three moderators.
5. Have the rules and privacy pages checked, and name a grievance officer.
6. Move to Supabase Pro before a public launch: the free plan has no backups.
7. Invite about 30 people first.

## Reading a CV (`cv.sql`, `functions/read-cv`)

The PDF is read in the browser (`campus/js/cv.js`, with pdf.js in `campus/pdf/`), contact details are taken out, and the text goes to Cloudflare Workers AI. The upload box shows only when both secrets exist, so there is nothing to switch on in the code.

1. In Cloudflare: Workers AI > Use REST API > Create a Workers AI API Token. Copy the token and the Account ID.
2. In Supabase: Edge Functions > Secrets. Add `CF_AI_TOKEN` and `CF_ACCOUNT_ID`.

Stay on the Workers Free plan: it stops at 10,000 neurons a day instead of charging. `cv_turn()` allows 3 CVs a day each and 120 for everyone. If Cloudflare retires the model, set the secret `CF_AI_MODEL` to another one.

To check that the keys and the AI work, run this in the SQL editor, wait a few seconds, then look in `net._http_response`. It reads a made-up CV and stores nothing.

```sql
select net.http_post(url := 'https://ykvkrnykllnjumqtkksq.supabase.co/functions/v1/read-cv', body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-check', secret), timeout_milliseconds := 55000) from app.push;
```

## Talks, answers, teams, interviews (`talks.sql`, `functions/ask-help`)

Run `talks.sql` before publishing `campus/js/more.js`: the app loads these tables on every start. `ask-help` uses the same two secrets as `read-cv`, and `ask_turn()` allows 10 a day each and 150 for everyone.
