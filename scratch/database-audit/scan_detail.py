#!/usr/bin/env python3
import pathlib, re, json, collections
ROOT=pathlib.Path(__file__).resolve().parents[2]; OUT=pathlib.Path(__file__).resolve().parent
EXC={".git","node_modules",".venv","__pycache__","scratch",".tts","assets"}
def files(exts):
    for p in ROOT.rglob("*"):
        if p.is_file() and p.suffix in exts and not (set(p.relative_to(ROOT).parts[:-1]) & EXC):
            yield p
def rel(p): return str(p.relative_to(ROOT))
def grep(pat, exts, limit=200):
    out=[]
    for p in files(exts):
        try: txt=p.read_text(encoding="utf-8",errors="ignore")
        except: continue
        for i,line in enumerate(txt.splitlines(),1):
            if re.search(pat,line): out.append({"file":rel(p),"line":i,"text":line.strip()[:240]})
            if len(out)>=limit: return out
    return out

res={}
res["localStorage_all"]=grep(r"localStorage\.",{".js",".html"})
res["sessionStorage_all"]=grep(r"sessionStorage\.",{".js",".html"})
res["HordeDB_get_set"]=grep(r"HordeDB\)?\.?(get|set|setMultiple|delete|prefetch)\s*\(|HordeDB\.(get|set|delete)",{".js"})
res["bridge_routes_py"]=grep(r"self\.path\s*==|path\.startswith|'/living-worlds|\"/living-worlds|'/vh2|\"/vh2|'/multiplayer|'/api/|def do_(GET|POST|PUT|DELETE)",{".py"},limit=300)
res["vh2_schemas"]=grep(r"SCHEMA\s*=|CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX|CREATE VIRTUAL TABLE|FTS",{".py"},limit=300)
res["python_json"]=grep(r"json\.(loads|dumps|load|dump)\(",{".py"},limit=200)
res["js_hot_loops"]=grep(r"for\s*\(\s*(const|let|var)\s+\w+\s+of|while\s*\(|\.filter\(|\.map\(|\.find\(|forEach",{".js"},limit=50)
res["save_calls_by_file"]=collections.Counter()
for p in files({".js"}):
    t=p.read_text(encoding="utf-8",errors="ignore")
    c=len(re.findall(r"\bsaveState\s*\(|\bsaveWorldsState\s*\(|\bsaveVirtualHumansState\s*\(|\bsaveCompanionTemplatesState\s*\(",t))
    if c: res["save_calls_by_file"][rel(p)]=c
res["save_calls_by_file"]=dict(res["save_calls_by_file"].most_common(40))
res["stringify_by_file"]=collections.Counter()
for p in files({".js",".py"}):
    t=p.read_text(encoding="utf-8",errors="ignore")
    c=len(re.findall(r"JSON\.stringify\(|json\.dumps\(",t))
    if c: res["stringify_by_file"][rel(p)]=c
res["stringify_by_file"]=dict(res["stringify_by_file"].most_common(30))
res["indexedDB_all"]=grep(r"indexedDB|IndexDB|idb",{".js",".html"})
res["horde_world_refs"]=grep(r"horde_world|liv_world|\.horde_campaign",{".js",".py",".md"},limit=120)
res["horde_world_refs"]=[x for x in res["horde_world_refs"] if "docs/" not in x["file"]]
(OUT/"detail_scan.json").write_text(json.dumps(res,indent=2),encoding="utf-8")
for k,v in res.items():
    if isinstance(v,list): print(k,len(v))
    else: print(k, "counter", len(v))
print("localStorage sample", res["localStorage_all"][:12])
print("vh2_schemas sample", res["vh2_schemas"][:20])
