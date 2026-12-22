# python3 sample.py DATA_DIR > ../../data/citation-sample.json   (DATA_DIR holds the two cloned repositories)
import csv, glob, json, random, sys, collections as C
D = sys.argv[1]; random.seed(20261222); rows = []
seen = C.defaultdict(list)
for f in sorted(glob.glob(D + '/claude-retrieval-citation-study/data/raw/r*/q*.json')):
    r = json.load(open(f)); cited = {c['url'] for c in r['cited']}; got = set()
    for x in r['retrieved']:
        if x['url'] in got: continue
        got.add(x['url']); seen[r['query'], x['url']].append((x['url'] in cited, len(got)))
for (q, u), v in seen.items():
    rows.append(dict(set='claude', q=q, url=u, runs=len(v), hit=sum(a for a, _ in v), pos=sum(b for _, b in v) / len(v)))
seen = C.defaultdict(list)
for x in csv.DictReader(open(D + '/ai-search-datasets/ai-citation-rate/organikpi-ai-citation-rate-2026-12.csv')):
    if x['status'] == 'ok' and x['linked'] in ('true', 'false') and x['pages'] and '|' not in x['pages']:
        seen[x['engine'].replace('_search', ''), x['query'], 'https://' + x['pages']].append(x['linked'] == 'true')
cl, rows = rows, []
def draw(items, per, most=None):
    g = C.defaultdict(lambda: {True: [], False: []})
    for x in items: g[x['q']][x['hit'] * 2 >= x['runs']].append(x)
    qs = sorted(q for q in g if g[q][True] and g[q][False])
    if most: qs = random.sample(qs, most)
    for q in qs:
        for side in (True, False): rows.extend(random.sample(g[q][side], min(per, len(g[q][side]))))
draw(cl, 5)
for e in ('copilot', 'gemini'):
    draw([dict(set=e, q=q, url=u, runs=len(v), hit=sum(v)) for (n, q, u), v in seen.items() if n == e], 1, 50)
order = sorted({(x['set'], x['q']) for x in rows}); random.shuffle(order)
rows.sort(key=lambda x: order.index((x['set'], x['q'])))
json.dump(rows, sys.stdout, separators=(',', ':'))
