# Chennuru Tejith: Portfolio

An editorial portfolio in midnight blue and antique bronze (obsidian #03071E, midnight #07133B, bronze #B58A57, linen #EADCC5) with soft rounded corners, set in Bell MT, Times New Roman and Pinyon Script split into five pages: Home, About, Work, Research and Contact (`#about`, `#work`…). Old links such as `#arenas` and `#ask` still land on the right section. There is also a recruiter résumé view (`?view=resume`), a press kit (`press.html`) and a plain text profile (`profile.html`).

## Edit content
Everything lives in `js/data.js`:

| Field | What it controls |
|---|---|
| `profile` | Name, summary, stats, email, links, loyalty quote |
| `gyms` | The five disciplines (credential, evidence, skills, optional `referee`) |
| `experience`, `leadership` | Experience timeline |
| `outcomes` | Before and after block on each internship |
| `cases` | Case-study reader for each internship (`takeaway` is a draft, edit freely) |
| `projects` | Projects (first one is featured; `live` / `repo` links) |
| `writing` | Papers and essays; add `status: "In progress"` for unpublished work (no link needed) |
| `recommendations` | Only real, permission-given recommendations, with a LinkedIn `link` |
| `currently` | "Working on / Reading / Learning" line in the hero (empty fields are hidden) |
| `books` | Bookshelf (section stays hidden until you add a book) |
| `documents` | Documents vault (CV, certificates…) |
| `offClock` | The "Off the clock" line |
| `availability`, `programme`, `places`, `faq` | Availability panel, progress bar, India map, Q&A |
| `photo`, `signature`, `voice`, `homeNote` | Hero portrait, written signature, voice clip, hometown line on the map |
| `updates`, `geoStage`, `decision`, `notes`, `seasons`, `details` | "Now" strip, GEO tracker, decision, field notes, seasonal greetings, hidden details |
| `bios`, `changelog` | Short and long bio (press kit, llms.txt, Ask page), monthly change log |
| `bookingUrl`, `goatcounter` | Call booking link, optional visitor counter |

## What I still need
See [CHECKLIST.md](CHECKLIST.md).

## Testing motion
Add `?motion=1` to the URL to force full animations even if your system asks for reduced motion.

## After editing
1. Edit `css/style.css` (never `style.min.css`), then run `node build.js`. It also writes the compressed `css/style.min.css` that the site loads, and It rewrites `profile.html`, `press.html`, `llms.txt`, the structured data and the static résumé from `js/data.js`, so AI crawlers (which don't run JavaScript) see current facts.
2. Bump the `?v=` number on the css/js links in `index.html` so returning visitors get the new files.

## Admin page
`admin.html` edits the site from the browser: gallery, recommendations, internships, papers and the rest.
- Sign in with a fine-grained GitHub key limited to this repository, with Contents set to Read and write. The key is sent only to GitHub. There is no server password and nothing secret in the code.
- Publish saves one commit: `content/site.json` plus any uploads in `assets/uploads/`. Vercel then runs `node build.js`, which puts those edits on top of `js/data.js` and rewrites the generated pages.
- If a section is in `content/site.json`, it wins over the same section in `js/data.js`. Edit it on the admin page or in `site.json`.
- Deleting a photo takes it off the site, but older versions stay in the repository's history.

## Ask page
The Ask page answers visitors' questions in the browser from `js/data.js` (matching common interview questions, then searching the site). No API, no cost, nothing is sent anywhere.

## GEO Check
`geo-check.html` is the free report tool. The page is `css/geo-check.css` and `js/geo-check.js`; the checking happens in `api/geo-check.js`, a Vercel function with no paid services and no keys.
- `api/_analyse.js`: the GEO-CER rubric (Table 9 of the paper), the separate SEO basics, and the advice. If the rubric changes in the paper, change it here and in the table in `geo-check.html`.
- B2 and B3 are scored by the visitor. S items are listed and never scored.
- `api/_fetch.js`: opens the website safely (public addresses only, with time and size limits).
- `geo-track.html` is the citation tracker (Phase 1 of GEO-BAF). The page is `js/geo-track.js`, the sums are in `js/geo-stats.js`, and the runs stay in the visitor's browser.
- `geo-tests.html` holds the reliability results. Update it when you rerun the tests.
- Tests: `node --test tools/test-geo.js`
- Run it on your computer: `node tools/dev-server.js` (the Python server below can't run the checker)

## GEO (being found by AI assistants)
- `profile.html`: a plain, question-led, no-JavaScript profile page
- `llms.txt`: a short summary for AI tools
- Structured data: ProfilePage + Person + FAQPage (JSON-LD)
- `robots.txt` explicitly allows GPTBot, ClaudeBot, PerplexityBot, Google-Extended and others
- Set `siteUrl` in `js/data.js` once live, then run `node build.js` for absolute URLs and `sitemap.xml`

## Link previews
Each page has a share page (`work.html`, `research.html`…) with its own preview image, so a link to Work shows the Work card on LinkedIn or WhatsApp. The Share button uses them automatically. To redraw the images: `python tools/make-og.py`.

`assets/og.png` is the share image. Once the site has a domain, change `og:image` and `twitter:image` in `index.html` to the full URL (e.g. `https://tejith.in/assets/og.png`); LinkedIn and WhatsApp need absolute URLs.

## Printing
Ctrl+P (or "Print / save" on the résumé) always prints the clean one-page résumé.

## Motion libraries
- `js/vendor/lenis.min.js`: Lenis 1.1.13 (MIT) gives smooth scrolling on desktop.
- Lenis is stored locally because the Content-Security-Policy only allows the site's own scripts. Animations otherwise use plain CSS.
- Portrait: `python tools/make-portrait.py photo.jpg` removes a plain white background.

## Security & speed
- Content-Security-Policy in `index.html`; `_headers` (Netlify) and `vercel.json` (Vercel) add HSTS, clickjacking protection, nosniff and caching.
- External links use `rel="noopener noreferrer"`; all content is HTML-escaped; the email address is assembled at runtime.
- India map: simplified from DataMeet `india-composite` (CC-0, official boundary incl. J&K and Ladakh).

## Run locally
    python -m http.server 5173

## Deploy
Import the GitHub repo in Vercel (recommended, applies the security headers) or drag the folder onto app.netlify.com/drop.

## Pages
- `index.html`, `css/home.css`, `js/home.js`: the home page (driver, timeline, tools). The timeline stops are the plain list `#stops` in `index.html`.
- `pages.html`, `css/style.css`, `js/app.js`: About, Work, Research, Contact and the résumé. Old links such as `./#work` are forwarded there by `js/old-links.js`.
- Photos added on the admin page with a "Place on the timeline" show at that stop.
