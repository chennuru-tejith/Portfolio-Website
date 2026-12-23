"""Builds the list of university email domains, for Supabase (universities.csv) and the app (campus/data/universities.json).

    git clone --depth 1 https://github.com/Hipo/university-domains-list
    git clone --depth 1 https://github.com/JetBrains/swot
    python3 make-universities.py university-domains-list swot

Both lists are MIT licensed. Hipo's is the base. From swot, only names that are clearly universities are added, because
swot also holds secondary schools. Domains on swot's stoplist are dropped from both. Its "abused" list is used only for swot's own
entries: it names real universities such as Penn State, whose students shouldn't be shut out.
"""
import csv, json, os, re, sys
from collections import defaultdict
hipo, swot = sys.argv[1], sys.argv[2]
root = os.path.join(swot, "lib", "domains"); here = os.path.dirname(os.path.abspath(__file__))
lines = lambda f: {x.strip().lower() for x in open(os.path.join(root, f), encoding="utf-8") if x.strip()}
stop = {x.lstrip("-") for x in lines("stoplist.txt")}; bad = lines("abused.txt") | stop
parents = lambda d: [".".join(d.split(".")[i:]) for i in range(len(d.split(".")) - 1)]
refused = lambda d: any(p in bad for p in parents(d))
clean = lambda s: re.sub(r"\s+", " ", s.replace("\ufeff", "")).strip()
RENAME = {"Korea, Republic of": "South Korea", "Korea, Democratic People's Republic of": "North Korea", "Russian Federation": "Russia", "Turkiye": "Türkiye", "Viet Nam": "Vietnam", "Iran, Islamic Republic of": "Iran", "Taiwan, Province of China": "Taiwan", "Syrian Arab Republic": "Syria", "Lao People's Democratic Republic": "Laos", "Tanzania, United Republic of": "Tanzania", "Moldova, Republic of": "Moldova", "Venezuela, Bolivarian Republic of": "Venezuela", "Bolivia, Plurinational State of": "Bolivia", "Palestine, State of": "Palestine", "Brunei Darussalam": "Brunei", "Congo, the Democratic Republic of the": "DR Congo", "Macedonia, the former Yugoslav Republic of": "North Macedonia"}
SCHOOL = re.compile(r"high school|secondary|elementary|primary|middle school|junior|gymnasium|gimn[aá]zium|lyc[eé]e|liceo|liceum|sixth form|preparatory|grammar school|k-?12|alumni|student union|hospital", re.I)
UNI = re.compile(r"\b(universit\w*|universid\w*|univerz\w*|uniwersytet\w*|üniversite\w*|yliopisto|ülikool|hochschule|fachhochschule|polytechnic|institutes? of (technology|management|science)\w*)\b", re.I)
out, code, dropped = {}, {}, []
for u in json.load(open(os.path.join(hipo, "world_universities_and_domains.json"), encoding="utf-8")):
    land = RENAME.get(clean(u["country"]), clean(u["country"])); code.setdefault(u["alpha_two_code"].lower(), land)
    for d in u["domains"]:
        d = d.strip().lower()
        if any(p in stop for p in parents(d)) or re.search(r"high school|secondary", u["name"], re.I): dropped.append(d); continue
        out.setdefault(d, (clean(u["name"]), land))
code["uk"] = code["gb"]; base = len(out)
for path, _, files in os.walk(root):
    for f in files:
        if path == root or not f.endswith(".txt"): continue
        d = ".".join([f[:-4]] + os.path.relpath(path, root).split(os.sep)[::-1]).lower()
        if refused(d) or any(p in out for p in parents(d)): continue
        name = clean((open(os.path.join(path, f), encoding="utf-8", errors="replace").read().strip().splitlines() or [""])[0])
        if not UNI.search(name) or SCHOOL.search(name) or not 3 < len(name) < 120: continue
        land = "United States" if d.endswith(".edu") else code.get(d.rsplit(".", 1)[1])
        if land: out[d] = (name, land)
# "edu.gy" is a whole country's schools, not one university
out = {d: v for d, v in out.items() if re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", d) and not re.fullmatch(r"(ac|edu|com|org|net|co|sch|gov)\.[a-z]{2}", d)}
# Indian institutions the filter above misses, checked by hand (schools for under-18s are left out)
out.update({d: (n, "India") for d, n in json.load(open(os.path.join(here, "india-extra.json"), encoding="utf-8")).items() if d not in out})
lands = sorted({v[1] for v in out.values()}); tree = defaultdict(lambda: defaultdict(list))
for d, (n, l) in sorted(out.items()): tree[l][n].append(d)
json.dump({l: {n: " ".join(ds) for n, ds in sorted(tree[l].items())} for l in lands}, open(os.path.join(here, "..", "..", "campus", "data", "universities.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(here, "universities.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["domain", "name", "country"]); w.writerows([d, *v] for d, v in sorted(out.items()))
print(len(out), "domains,", sum(len(v) for v in tree.values()), "universities,", len(lands), "countries;", len(out) - base, "added from swot;", len(dropped), "dropped")
