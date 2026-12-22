# python3 analyse.py ../../data/citation-sample.json ../../data/citation-scores.json     (needs numpy and scipy)
import json, sys, collections as C
import numpy as np
from scipy.optimize import minimize
from scipy.stats import norm
ITEMS = ['B1', 'C1', 'C2', 'C3', 'C4', 'C5']

def strata(rows, cols):
    g = C.defaultdict(list)
    for r in rows: g[r['q']].append(r)
    out = []
    for rs in g.values():
        y = np.array([r['y'] for r in rs]); X = np.array([[float(r[c]) for c in cols] for r in rs])
        if 0 < y.sum() < len(y): out.append((y, X))
    return out

def ll_one(b, y, X):  # exact conditional likelihood of one question
    e = X @ b; m = e.max(); w = np.exp(e - m); k = int(y.sum()); f = np.zeros(k + 1); f[0] = 1
    for v in w: f[1:] = f[1:] + v * f[:-1]
    return (e[y == 1] - m).sum() - np.log(f[k])

def clogit(rows, cols):
    S = strata(rows, cols); X = np.vstack([x for _, x in S]); mu, sd = X.mean(0), X.std(0)
    if (sd == 0).any(): return None
    S = [(y, (x - mu) / sd) for y, x in S]; p = len(cols)
    b = minimize(lambda b: -sum(ll_one(b, *s) for s in S), np.zeros(p), method='BFGS').x
    h = 1e-4; I = np.eye(p) * h
    U = np.array([[(ll_one(b + I[j], *s) - ll_one(b - I[j], *s)) / (2 * h) for j in range(p)] for s in S])
    f = lambda b: sum(ll_one(b, *s) for s in S)
    H = np.array([[(f(b + I[i] + I[j]) - f(b + I[i] - I[j]) - f(b - I[i] + I[j]) + f(b - I[i] - I[j])) / (4 * h * h) for j in range(p)] for i in range(p)])
    n = len(S); inv = np.linalg.inv(-H); V = inv @ (U.T @ U) @ inv * n / (n - 1); se = np.sqrt(np.diag(V))
    return {c: dict(OR=round(float(np.exp(b[j] / sd[j])), 3), lo=round(float(np.exp((b[j] - 1.96 * se[j]) / sd[j])), 3), hi=round(float(np.exp((b[j] + 1.96 * se[j]) / sd[j])), 3), p=round(float(2 * norm.sf(abs(b[j] / se[j]))), 4)) for j, c in enumerate(cols)} | dict(questions=n, pages=sum(len(y) for y, _ in S), cited=int(sum(y.sum() for y, _ in S)))

def pairs(rows, col, B=4000):  # share of cited/uncited pairs where the cited page scores higher; ties count half
    per = []
    for y, X in strata(rows, [col]):
        a, b = X[y == 1, 0], X[y == 0, 0]; d = a[:, None] - b[None, :]; per.append(((d > 0).sum() + .5 * (d == 0).sum(), d.size))
    per = np.array(per, float); rng = np.random.default_rng(1); i = rng.integers(0, len(per), (B, len(per))); s = per[i].sum(1); t = s[:, 0] / s[:, 1]
    return [round(float(x), 3) for x in (per[:, 0].sum() / per[:, 1].sum(), *np.percentile(t, [2.5, 97.5]))]

def main(sample, scores):
    raw = json.load(open(sample)); sc = json.load(open(scores)); out = {}
    for name in ('claude', 'copilot', 'gemini', 'copilot+gemini'):
        sel = [r for r in raw if r['set'] in name.split('+')]; rows = []; lost = C.Counter()
        for r in sel:
            y = int(r['hit'] * 2 >= r['runs']); s = sc.get(r['url'])
            if not s or 'e' in s: lost[y, (s or {}).get('e', 'not checked')] += 1; continue
            rows.append(dict(q=r['set'] + r['q'], y=y, url=r['url'], score=s['s'], seo10=s['seo'] / 10, logw=np.log1p(s['w']), pos=r.get('pos', 0), **dict(zip(ITEMS, s['i']))))
        if not rows: continue
        m = lambda y: [r['score'] for r in rows if r['y'] == y]
        d = dict(sampled=len(sel), scored=len(rows), lost={f"{'cited' if k[0] else 'uncited'}: {k[1]}": v for k, v in sorted(lost.items())}, mean_cited=round(float(np.mean(m(1))), 2), mean_uncited=round(float(np.mean(m(0))), 2), sd=round(float(np.std(m(0) + m(1))), 2))
        d['main'] = clogit(rows, ['score']); d['pairs'] = pairs(rows, 'score')
        d['adjusted'] = clogit(rows, ['score', 'logw'] + (['pos'] if name == 'claude' else []))
        d['seo'] = clogit(rows, ['seo10']); d['seo_pairs'] = pairs(rows, 'seo10')
        it = {c: clogit(rows, [c]) for c in ITEMS}
        it = {c: v for c, v in it.items() if v and .002 < v[c]['OR'] < 500}
        # items where every differing pair points one way have no usable estimate, so they are left out
        ok = sorted((v[c]['p'], c) for c, v in it.items() if v); worst = 0
        d['items'] = {}
        for i, (p, c) in enumerate(ok): worst = max(worst, min(1, p * (len(ok) - i))); d['items'][c] = {**it[c][c], 'holm': round(worst, 4)}
        d['no_home'] = clogit([r for r in rows if r['url'].split('/', 3)[3:] not in ([], [''])], ['score'])
        out[name] = d
    print(json.dumps(out, indent=1))
if __name__ == '__main__': main(*sys.argv[1:3])
