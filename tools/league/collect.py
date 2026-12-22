# python3 collect.py add RESULT.json RUN   saves finished answers from a Firecrawl job into raw.json (RUN is only a hint: each answer fills the first empty run)
# python3 collect.py next 19              prints the next jobs to send, as JSON
import json, sys, os
H = os.path.dirname(os.path.abspath(__file__)); Q = json.load(open(H + '/questions.json')); F = H + '/raw.json'
raw = json.load(open(F)) if os.path.exists(F) else []
have = {(r['run'], r['q'], r['tool']) for r in raw}; back = {v: k for k, v in Q['tools'].items()}
if sys.argv[1] == 'add':
    s = open(sys.argv[2]).read(); d = json.JSONDecoder().raw_decode(s[s.index('{'):])[0]; ids = {r['id'] for r in raw}; n = 0
    for o in d['ops']:
        if o['status'] != 'completed' or o['id'] in ids: continue
        res = o['data']['results'][0]['data'].get('result') or {}; text = (res.get('text') or '').strip()
        if not text: print('empty', o['tag'], o['target']); continue
        q, tool = int(o['tag'][1:]), back[o['target'].split('/', 1)[1]]
        run = next((k for k in range(1, Q['runs'] + 1) if (k, q, tool) not in have), None)
        if run is None: continue
        have.add((run, q, tool)); n += 1
        raw.append(dict(id=o['id'], run=run, q=q, tool=tool, at=o['completedAt'], text=text, sources=[x.get('url') or x.get('link') for x in res.get('sources') or []]))
    raw.sort(key=lambda r: (r['run'], r['q'], list(Q['tools']).index(r['tool']))); json.dump(raw, open(F, 'w'), ensure_ascii=False, indent=0); print('added', n, 'total', len(raw), 'of', Q['runs'] * len(Q['questions']) * len(Q['tools']))
else:
    todo = [(k, q, t) for k in range(1, Q['runs'] + 1) for q in range(1, len(Q['questions']) + 1) for t in Q['tools'] if (k, q, t) not in have][:int(sys.argv[2])]
    print(json.dumps([dict(op='alexandria', provider='cloro', tool=Q['tools'][t], tag=f'q{q}', args=dict(prompt=Q['questions'][q - 1], **(dict(gl=Q['country'], hl='en') if t == 'aimode' else dict(country=Q['country'])))) for _, q, t in todo], ensure_ascii=False))
