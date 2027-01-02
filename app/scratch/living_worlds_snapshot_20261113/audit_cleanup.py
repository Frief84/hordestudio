"""Plan and verify archival of redundant Living Worlds audit raw data.

Run without arguments to write the manifest. Run with --apply only after
reviewing it. Every archived member is hashed before its source is unlinked.
"""
import gzip
import hashlib
import json
import sys
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parents[2]
SCRATCH = (APP / 'scratch').resolve()
OUT = Path(__file__).resolve().parent
SOURCES = [
    SCRATCH / 'living_worlds_gameplay_audit_20261112',
    SCRATCH / 'living_worlds_gameplay_repair_20261113',
    SCRATCH / 'living_worlds_core_consistency_20261113',
]
MANIFEST = OUT / 'audit_cleanup_manifest.json'
ARCHIVES = {
    SOURCES[0].name: 'gameplay_audit_raw.zip',
    SOURCES[1].name: 'gameplay_repair_raw.zip',
    SOURCES[2].name: 'core_consistency_raw.zip',
}
BASELINE = {20, 50, 100, 200}


def sha256(path):
    value = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(block)
    return value.hexdigest()


def category(path):
    name = path.name.lower()
    if path.suffix in {'.js', '.py', '.ps1'}:
        return 'test or report source'
    if 'checkpoint' in name or name == 'final_state.json':
        return 'full historical test state'
    if name == 'model_traces.jsonl':
        return 'raw local model requests and responses'
    if name == 'turns.jsonl':
        return 'per-turn audit transcript and state'
    if 'failure' in name:
        return 'failure evidence'
    if name.endswith('.log'):
        return 'regression output'
    if path.suffix == '.zip':
        return 'existing audit archive'
    if name.endswith('.horde_world'):
        return 'isolated reproduction world fixture'
    return 'audit summary, fixture or metadata'


def action(source, path):
    rel = path.relative_to(source).as_posix()
    name = path.name
    if source.name == 'living_worlds_core_consistency_20261113':
        if rel.startswith(('live_long_snapshot_live_v6/', 'live_long_snapshot_200_v6/')):
            return 'keep_current_run'
        if rel == 'live_long_snapshot_smoke/full_session_checkpoint_20.json':
            return 'archive_zip'
        if rel.startswith('live_long_200_retry/full_session_checkpoint_'):
            turn = int(name.split('_')[-1].split('.')[0])
            return 'gzip_fixture' if turn in BASELINE else 'archive_zip'
    if name in {'turns.jsonl', 'model_traces.jsonl', 'final_state.json'} and '/' in rel:
        return 'archive_zip'
    if source.name == 'living_worlds_gameplay_audit_20261112' and name in {
        'state_diffs.json', 'test_matrix.json', 'failures.json', 'turns.jsonl', 'model_traces.jsonl'
    }:
        return 'archive_zip'
    if source.name == 'living_worlds_core_consistency_20261113' and rel.startswith('live_long_200/'):
        return 'archive_zip' if path.suffix in {'.json', '.jsonl'} else 'keep'
    return 'keep'


def dependencies(source, path, selected_action):
    rel = path.relative_to(source).as_posix()
    if selected_action == 'gzip_fixture':
        return ['world_snapshot_delta_regression.js', 'living_worlds_snapshot_measure.py',
                'make_compact_resume.js' if rel.endswith('_200.json') else 'baseline size comparison']
    if selected_action == 'archive_zip':
        return ['archived with exact member path and SHA-256; extract for old audit report reproduction']
    if path.suffix in {'.js', '.py', '.ps1'}:
        return ['retained runnable source']
    if 'failure_records' in path.name:
        return ['retained failure evidence referenced by repair reports']
    return ['retained in active audit workspace']


def plan():
    entries = []
    for source in SOURCES:
        for path in sorted(p for p in source.rglob('*') if p.is_file()):
            resolved = path.resolve()
            if not resolved.is_relative_to(source.resolve()) or not resolved.is_relative_to(SCRATCH):
                raise RuntimeError(f'Unexpected path outside audit directories: {path}')
            selected = action(source, path)
            entries.append({
                'path': path.relative_to(APP).as_posix(),
                'bytes': path.stat().st_size,
                'sha256': sha256(path),
                'content': category(path),
                'dependencies': dependencies(source, path, selected),
                'action': selected,
                **({'archive': ARCHIVES[source.name],
                    'member': path.relative_to(source).as_posix()}
                   if selected == 'archive_zip' else {}),
                **({'fixture': f'baseline_session_{int(path.stem.split("_")[-1])}.json.gz'}
                   if selected == 'gzip_fixture' else {})
            })
    totals = {}
    for entry in entries:
        totals.setdefault(entry['action'], {'files': 0, 'bytes': 0})
        totals[entry['action']]['files'] += 1
        totals[entry['action']]['bytes'] += entry['bytes']
    data = {'format': 1, 'scope': [p.relative_to(APP).as_posix() for p in SOURCES],
            'entries': entries, 'totals': totals}
    OUT.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'manifest': str(MANIFEST), 'totals': totals}))


def apply():
    data = json.loads(MANIFEST.read_text(encoding='utf-8'))
    entries = data['entries']
    candidates = [entry for entry in entries if entry['action'] in {'archive_zip', 'gzip_fixture'}]
    for entry in candidates:
        path = (APP / entry['path']).resolve()
        if not path.is_relative_to(SCRATCH) or not any(path.is_relative_to(s.resolve()) for s in SOURCES):
            raise RuntimeError(f'Refusing path outside approved audit sources: {path}')
        if not path.is_file() or path.stat().st_size != entry['bytes'] or sha256(path) != entry['sha256']:
            raise RuntimeError(f'Audit source changed since manifest: {path}')
    for archive_name in sorted({entry['archive'] for entry in candidates if entry['action'] == 'archive_zip'}):
        archive = OUT / archive_name
        staged = OUT / (archive_name + '.tmp')
        members = [entry for entry in candidates if entry.get('archive') == archive_name]
        with zipfile.ZipFile(staged, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zipped:
            for entry in members:
                zipped.write(APP / entry['path'], arcname=entry['member'])
        with zipfile.ZipFile(staged) as zipped:
            if zipped.testzip() is not None:
                raise RuntimeError(f'CRC failure: {staged}')
            for entry in members:
                if hashlib.sha256(zipped.read(entry['member'])).hexdigest() != entry['sha256']:
                    raise RuntimeError(f'Archive hash mismatch: {entry["path"]}')
        staged.replace(archive)
    for entry in candidates:
        if entry['action'] != 'gzip_fixture':
            continue
        target = OUT / entry['fixture']
        staged = OUT / (entry['fixture'] + '.tmp')
        with (APP / entry['path']).open('rb') as source, gzip.open(staged, 'wb', compresslevel=9) as compressed:
            for block in iter(lambda: source.read(1024 * 1024), b''):
                compressed.write(block)
        with gzip.open(staged, 'rb') as restored:
            if hashlib.sha256(restored.read()).hexdigest() != entry['sha256']:
                raise RuntimeError(f'Fixture hash mismatch: {entry["path"]}')
        staged.replace(target)
    for entry in candidates:
        (APP / entry['path']).unlink()
    archive_bytes = sum((OUT / name).stat().st_size for name in ARCHIVES.values() if (OUT / name).exists())
    fixture_bytes = sum((OUT / entry['fixture']).stat().st_size for entry in candidates
                        if entry['action'] == 'gzip_fixture')
    result = {'removed_files': len(candidates), 'removed_bytes': sum(item['bytes'] for item in candidates),
              'archive_bytes': archive_bytes, 'fixture_bytes': fixture_bytes,
              'net_saved_bytes': sum(item['bytes'] for item in candidates) - archive_bytes - fixture_bytes}
    (OUT / 'audit_cleanup_result.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result))


if __name__ == '__main__':
    apply() if sys.argv[1:] == ['--apply'] else plan()
