# python3 tools/league/score.py   reads raw.json and writes data/ai-league.json, by the rules in PLAN.md
import json, os, random, collections, statistics
from urllib.parse import urlparse
from colleges import names
H = os.path.dirname(os.path.abspath(__file__)); Q = json.load(open(H + '/questions.json')); raw = json.load(open(H + '/raw.json'))
TOOLS, NQ, NR = list(Q['tools']), len(Q['questions']), Q['runs']
from datetime import datetime, timedelta
ist = lambda t: (datetime.fromisoformat(t[:19]) + timedelta(hours=5.5)).date().isoformat()
A = {(r['tool'], r['q'], r['run']): [c for c, _ in sorted(names(r['text'])[0].items(), key=lambda x: x[1])] for r in raw}
assert len(A) == len(raw) == 120
ALL = sorted({c for v in A.values() for c in v})
# hits[college][tool][question] = how many of the three runs name it
hits = {c: {t: [sum(c in A[t, q, k] for k in range(1, NR + 1)) for q in range(1, NQ + 1)] for t in TOOLS} for c in ALL}
share = lambda c, qs: sum(sum(hits[c][t][i] for i in qs) / (len(qs) * NR) for t in TOOLS) / len(TOOLS)
random.seed(2026); BOOT = [[random.randrange(NQ) for _ in range(NQ)] for _ in range(10000)]
rows = []
for c in ALL:
    b = sorted(share(c, qs) for qs in BOOT); place = [v.index(c) + 1 for v in A.values() if c in v]
    rows.append(dict(name=c, share=round(100 * share(c, range(NQ)), 1), low=round(100 * b[249], 1), high=round(100 * b[9749], 1), answers=len(place), place=round(statistics.mean(place), 2),
        tools={t: round(100 * sum(hits[c][t]) / (NQ * NR)) for t in TOOLS}, questions=[sum(hits[c][t][i] for t in TOOLS) for i in range(NQ)]))
rows.sort(key=lambda r: (-r['share'], r['place'], r['name']))
for i, r in enumerate(rows): p = rows[i - 1] if i else None; r['rank'] = p['rank'] if p and (p['share'], p['place']) == (r['share'], r['place']) else i + 1
J = {t: statistics.mean(len(set(A[t, q, a]) & set(A[t, q, b])) / len(set(A[t, q, a]) | set(A[t, q, b])) for q in range(1, NQ + 1) for a, b in ((1, 2), (1, 3), (2, 3))) for t in TOOLS}
dom = collections.Counter(); 
for r in raw: dom.update({(urlparse(u).hostname or '').removeprefix('www.') for u in r['sources'] if u} - {''})
nsrc = sum(1 for r in raw if r['sources'])
out = dict(sector=Q['sector'], collected=[ist(min(r['at'] for r in raw)), ist(max(r['at'] for r in raw))], answers=len(raw), tools=TOOLS, runs=NR, questions=Q['questions'], colleges=rows,
    perAnswer=round(statistics.mean(len(v) for v in A.values()), 1), overlap={t: round(100 * v) for t, v in J.items()}, overlapAll=round(100 * statistics.mean(J.values())), withSources=nsrc, sources=[dict(site=d, answers=n) for d, n in dom.most_common(15)],
    named=[dict(tool=t, q=q, run=k, colleges=A[t, q, k]) for t, q, k in sorted(A, key=lambda x: (x[2], x[1], TOOLS.index(x[0])))])
json.dump(out, open(H + '/../../data/ai-league.json', 'w'), ensure_ascii=False, indent=0)
for r in rows: print(r['rank'], r['name'], r['share'], f"{r['low']}-{r['high']}", r['place'], r['tools'], r['questions'])
print({k: v for k, v in out.items() if k not in ('colleges', 'named', 'questions')})
