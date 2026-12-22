# Does the GEO Check score go with being cited? Analysis plan

Written 22 December 2026, before any page in this test was scored.

## Question
When an AI tool has several pages in front of it for the same question, does it cite the ones with a higher GEO Check score?

## Data (collected by others, CC BY 4.0)
1. **Claude.** Minel Gunesoglu, The Claude Retrieval and Citation Study. 50 questions, 3 runs each, 7 September 2026. Every URL the search returned, marked cited or not. See the change below for how many are scored.
2. **Copilot Search and Gemini.** OrganikPI, AI citation rate. 160 "best X" questions, 3 runs each, 2 December 2026. Every source the answer listed, marked linked in the answer or not. Only sources with one page. For each engine and question, pages are drawn at random (seed 20261222), as set out below.

## Outcome
A page counts as cited (or linked) for a question if that happened in at least half of the runs in which it was returned (or listed).

## Score
The readiness score out of 12, from the live checker, on 22 December 2026. Pages the checker can't open or score are left out, and counted by outcome.

## Main test
For each data set, conditional logistic regression with one group per question, so a page is only compared with other pages offered for the same question. Reported as the odds ratio for one extra point, with a 95% interval that allows for pages of one question being related. Also reported: how often the cited page has the higher score in a cited/uncited pair for the same question (50% is a coin toss).

A link is claimed only if the 95% interval leaves out 1.

## Other tests
- The same model with search position (Claude only) and page length added.
- The SEO basics score.
- Each of the six items, with Holm's correction for six tests.
- Leaving out home pages.

## Known limits
- The pages were scored weeks or months after the answers were collected, so some have changed.
- It is a comparison, not an experiment. It can't show that raising a score causes citations.
- Pages the search never returned are not in the data.

## Change made before scoring
The live checker allows 40 checks in ten minutes, and the test keeps to that. So the sample is smaller than first planned: from the Claude data, up to 5 cited and 5 uncited pages for each question that has both; from Copilot Search and Gemini, 1 linked and 1 unlinked page for each of 50 random questions that have both. No page had been scored when this was decided. Questions are checked in random order, so an early stop would still leave a fair sample.

## Notes added after the run
- 475 of 594 pages were scored. 113 refused, 4 timed out and 2 could not be reached.
- Main result: Claude 1.16 (0.94 to 1.44); Copilot Search and Gemini together 1.23 (0.92 to 1.65). No link is claimed.
- Not planned: two pages came back with fewer than 50 words. Leaving them out gives Claude 1.27 (1.01 to 1.59), and Copilot Search and Gemini 1.19 (0.86 to 1.66).
- Not planned: `analyse.py` now drops an item where every differing pair points the same way, because no odds ratio can be estimated for it.
