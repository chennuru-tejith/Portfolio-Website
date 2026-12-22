# python3 sample.py DATA_DIR > urls.json   (DATA_DIR holds the two cloned repositories)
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
g = C.defaultdict(list)
for (e, q, u), v in seen.items(): g[e, q, sum(v) * 2 >= len(v)].append(dict(set=e, q=q, url=u, runs=len(v), hit=sum(v)))
for k in sorted(g): rows += random.sample(g[k], min(2, len(g[k])))
json.dump(rows, sys.stdout, indent=0)
