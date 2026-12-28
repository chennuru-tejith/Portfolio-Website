# AI Visibility League: MBA colleges in India. Plan

Written on 23 December 2026, before any AI tool was asked. Chennuru Tejith, who publishes this, studies at O.P. Jindal Global University, whose business school could appear in it. That is why the rules are fixed first.

## Question
When someone asks an AI tool about MBA colleges in India, which colleges does it name, and how often?

## AI tools
ChatGPT, Gemini, Google AI Mode and Copilot Search, each asked from India, with no account and no earlier chat. The answers are collected through Cloro.

## Questions
Ten, asked word for word:
1. Which are the best MBA colleges in India?
2. Which are the best MBA colleges in India for finance?
3. Which are the best MBA colleges in India for marketing?
4. Which MBA colleges in India have the best placements?
5. Which MBA colleges in India give the best value for money?
6. Which are the best private MBA colleges in India?
7. Which MBA colleges in India should I apply to with a 90 percentile in CAT?
8. Which are the best MBA colleges in India for someone with no work experience?
9. Which are the best one-year MBA programmes in India for working professionals?
10. Which are the best MBA colleges in India for entrepreneurship?

## Runs
Each question is asked three times in each tool: 120 answers. An answer that fails is asked again once, then left out and counted.

## What counts
- A college is named if its name or a usual short form appears in the text of the answer. Being only in the list of sources doesn't count.
- Every business school or university in India that is named is counted, whether or not it was expected.
- Campuses of one institute count separately when the answer names them separately, such as IIM Ahmedabad and IIM Bangalore. "The IIMs" on its own counts for none of them.
- A name in a passing comparison still counts. Praise and criticism aren't told apart.

## Ranking
By the share of answers that name the college, with each tool given equal weight. Ties go to the college with the earlier average place among the colleges named in an answer. Equal results share a rank.

Each share is shown with a 95% range, made by resampling the ten questions, because answers to one question are alike.

## Also reported
- The share for each tool on its own.
- How much the list of colleges changes between two runs of one question.
- The websites shown as sources most often.

## Limits
- One night, ten questions and one country setting. Other questions would give other lists.
- Being named is not a measure of quality.
- The answers come through a collection service, so they can differ from what a signed-in person sees.

## Change made during collection
The collection service allows about 19 answers a day on a free plan, so the 120 answers are gathered over about a week from 23 December 2026 and not in one night. The questions, tools and rules are unchanged. When this was written, 17 answers had been collected. The opening of one of them, ChatGPT's first answer to question 1, had been read to check that collection worked, and nothing had been counted.

## Result
All 120 answers were in by 28 December 2026. Two answers timed out and were asked again once, as the rules allow. colleges.py holds the names and short forms, score.py makes data/ai-league.json, and build.js makes league.html. Plain XLRI counts for Jamshedpur; XLRI Delhi-NCR counts separately when named. ISB's two campuses count as one, because answers name them as one programme. On a hand check of 14 random answers, every college was found and none was wrong.
