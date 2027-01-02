#!/usr/bin/env python3
"""Read-only inventory scan. Writes only scratch/database-audit/*. Writes no app files."""
import os, re, json, collections, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).resolve().parent
EXCLUDE_DIRS = {".git","node_modules",".venv","__pycache__","scratch",".tts","assets"}
EXTS = {".js",".py",".html",".json",".md"}
PATTERNS = {
 "localStorage": r"\blocalStorage\b",
 "sessionStorage": r"\bsessionStorage\b",
 "indexedDB": r"\bindexedDB\b",
 "HordeDB": r"\bHordeDB\b",
 "JSON_parse": r"JSON\.parse\(",
 "JSON_stringify": r"JSON\.stringify\(",
 "fetch_": r"\bfetch\s*\(",
 "sqlite": r"(?i)\bsqlite3?\b",
 "duckdb": r"(?i)\bduckdb\b",
 "postgres": r"(?i)\bpostgres(?:ql)?\b",
 "FileSystemAccess/showSaveFile": r"showSaveFilePicker|showOpenFilePicker|showDirectoryPicker",
 "Blob_download": r"URL\.createObjectURL|download\s*=",
 "Cache_API": r"\bcaches\.open\b|CacheStorage",
 "localForage/dexie": r"(?i)localforage|dexie",
 "indexeddb_lib": r"(?i)idb\b",
 "openDB": r"\bopenDB\s*\(",
 "requestStorageEstimate": r"navigator\.storage",
 "crypto_subtle": r"crypto\.subtle",
 "WebSocket": r"\bWebSocket\b",
 "performance_timing": r"performance\.now|performance\.measure",
}
def iter_files():
    for p in ROOT.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in EXTS: continue
        parts=set(p.relative_to(ROOT).parts[:-1])
        if parts & EXCLUDE_DIRS: continue
        if "docs" in parts and p.suffix==".md": continue
        yield p

hits={k:collections.Counter() for k in PATTERNS}
examples={k:[] for k in PATTERNS}
file_counts=collections.Counter(); py_sqlite_files=[]; total_bytes=0
for p in iter_files():
    try: txt=p.read_text(encoding="utf-8",errors="ignore")
    except Exception: continue
    total_bytes+=len(txt); rel=str(p.relative_to(ROOT))
    for name,pat in PATTERNS.items():
        c=len(re.findall(pat,txt))
        if c: hits[name][rel]+=c; file_counts[rel]+=c
        if c and len(examples[name])<25: examples[name].append((rel,c))
    if p.suffix==".py" and "sqlite" in txt.lower(): py_sqlite_files.append(rel)

report={"root":str(ROOT),"total_scanned_bytes_text":total_bytes,
 "pattern_file_counts":{k:dict(v.most_common(40)) for k,v in hits.items()},
 "pattern_totals":{k:sum(v.values()) for k,v in hits.items()},
 "examples":{k:v for k,v in examples.items()},
 "top_files_by_hits":file_counts.most_common(40),
 "python_sqlite_files":sorted(py_sqlite_files)}
(OUT/"inventory_scan.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
print(json.dumps({"totals":report["pattern_totals"],"py_sqlite":report["python_sqlite_files"],"top":report["top_files_by_hits"][:15]},indent=2))
