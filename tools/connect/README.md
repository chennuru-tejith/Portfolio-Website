# Campus Connect

`connect.html` is a demo: made-up people, nothing sent or saved. `schema.sql` holds the real rules, and `test-schema.mjs` tries to break them. `make-universities.py` builds the list of university addresses.

`connect-beta.html` is the private test page. It uses the same screens with the real Supabase project (`js/connect-live.js`), and only JGU addresses are open.

## Before real sign-in opens
1. Get advice on privacy law. Members in India, the EU, the UK and elsewhere each have rights over their data. Start with one or two universities, ask each whether students may run this, and agree on two or three moderators at each.
2. Create a Supabase project. Run `schema.sql` in the SQL Editor, then import `universities.csv` into `universities`.
3. Authentication > Hooks > Before User Created: choose `public.only_universities`.
4. Connect an email sender on a domain you own, and put the code (`{{ .Token }}`) in both the **Confirm signup** and **Magic Link** email templates.
5. Connect `js/connect.js` to the project and test it with real inboxes at two universities. Only the public (anon) key goes in the page, never the service key.
6. Host it on its own address. The admin page keeps a GitHub key in the browser, so an app where strangers type should not share its address.
7. Publish a privacy notice: what is kept, who can see it, how to delete it, and whom to contact.
8. Invite about 30 people first.
