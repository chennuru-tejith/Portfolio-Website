# Campus Connect

`connect.html` is a demo: made-up people, nothing sent or saved. `schema.sql` holds the real rules, and `test-schema.mjs` tries to break them.

## Before real sign-in opens
1. Ask JGU (student affairs or IT) whether students may run this, and what they need on privacy. Agree on two or three moderators.
2. Create a Supabase project. Run `schema.sql` in the SQL Editor.
3. Authentication > Hooks > Before User Created: choose `public.only_jgu`.
4. Connect an email sender on a domain you own, and put the code (`{{ .Token }}`) in the sign-in email.
5. Connect `js/connect.js` to the project and test it with two real JGU inboxes. Only the public (anon) key goes in the page, never the service key.
6. Host it on its own address. The admin page keeps a GitHub key in the browser, so an app where strangers type should not share its address.
7. Publish a privacy notice: what is kept, who can see it, how to delete it, and whom to contact.
8. Invite about 30 people first.
