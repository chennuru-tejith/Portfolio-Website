# Campus Connect

The site lives in `campus/` and has its own Vercel project, `campus-connect`: https://campus-connect-xi-ivory.vercel.app/
It shares this repository with the portfolio but not its address, because the portfolio's admin page can keep a GitHub key in the browser. Pushing to `main` publishes both. The portfolio's old `connect.html` and `connect-beta.html` links redirect to the new site.

- `campus/index.html` is the demo: made-up people, nothing sent or saved.
- `campus/beta.html` is the private test page. It uses the same screens with the real Supabase project (`campus/js/connect-live.js`), and only JGU addresses are open.
- `campus/rules.html` and `campus/privacy.html` are drafts. If the site starts keeping something new about people, change the privacy page too.
- `campus/vercel.json` holds the security rules for the pages.

## Tests
`schema.sql` holds the real rules, and `test-schema.mjs` tries to break them. For the browser tests, start `serve.mjs` and `fake-server.mjs`, then run `test-demo.py`, `test-live.py` and `test-human.py`. `make-universities.py` builds the list of university addresses.

## To open another university
Add it to the `universities` table AND to the `open` list in `campus/js/connect-live.js`.

## To switch on the human check
1. Make a free Cloudflare Turnstile widget for the site's address. It gives a site key (public) and a secret key.
2. Paste the site key into `HUMAN` in `campus/js/connect-live.js` and push.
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
