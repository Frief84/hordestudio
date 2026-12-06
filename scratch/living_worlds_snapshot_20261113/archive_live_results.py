"""Manifest and losslessly archive completed 20/200-turn snapshot live runs."""
import gzip
import hashlib
import json
import sys
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
ROOT = APP / 'scratch/living_worlds_core_consistency_20261113'
RUNS = {
    'live_long_snapshot_live_v6': 'live_20',
    'live_long_snapshot_200_v6': 'live_200',
}
MANIFEST = OUT / 'live_cleanup_manifest.json'


def digest(path):
    hash_value = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            hash_value.update(block)
    return hash_value.hexdigest()


def plan():
    entries = []
    for folder, label in RUNS.items():
        source = ROOT / folder
        for path in sorted(source.iterdir()):
            if not path.is_file() or not path.resolve().is_relative_to(source.resolve()):
                raise RuntimeError(f'Unexpected path in live audit: {path}')
            name = path.name
            action = ('gzip_fixture' if name.startswith('full_session_checkpoint_')
                      else 'archive_zip' if name in {'turns.jsonl', 'model_traces.jsonl'}
                      else 'keep')
            turn = name.removeprefix('full_session_checkpoint_').removesuffix('.json')
            entries.append({
                'path': path.relative_to(APP).as_posix(), 'bytes': path.stat().st_size,
                'sha256': digest(path), 'content':
                    'complete compact session checkpoint' if action == 'gzip_fixture'
                    else 'raw model and turn trace' if action == 'archive_zip'
                    else 'summary, small state comparison or reload evidence',
                'dependencies': ['restore from compressed fixture for regression']
                    if action == 'gzip_fixture' else ['extract from verified archive if needed']
                    if action == 'archive_zip' else ['retained audit evidence'],
                'action': action,
                **({'fixture': f'{label}_session_{turn}.json.gz'} if action == 'gzip_fixture' else {}),
                **({'archive': f'{label}_raw.zip', 'member': name} if action == 'archive_zip' else {})
            })
    MANIFEST.write_text(json.dumps({'format': 1, 'entries': entries}, indent=2), encoding='utf-8')
    print(json.dumps({'manifest': str(MANIFEST), 'actions': {
        action: sum(item['bytes'] for item in entries if item['action'] == action)
        for action in {'keep', 'gzip_fixture', 'archive_zip'}}}))


def apply():
    entries = json.loads(MANIFEST.read_text(encoding='utf-8'))['entries']
    candidates = [item for item in entries if item['action'] != 'keep']
    for item in candidates:
        path = (APP / item['path']).resolve()
        if not any(path.is_relative_to((ROOT / folder).resolve()) for folder in RUNS):
            raise RuntimeError(f'Outside approved live audit folders: {path}')
        if not path.is_file() or path.stat().st_size != item['bytes'] or digest(path) != item['sha256']:
            raise RuntimeError(f'Live audit changed after manifest: {path}')
    for archive_name in sorted({item['archive'] for item in candidates if item['action'] == 'archive_zip'}):
        staged = OUT / (archive_name + '.tmp')
        members = [item for item in candidates if item.get('archive') == archive_name]
        with zipfile.ZipFile(staged, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zipped:
            for item in members:
                zipped.write(APP / item['path'], arcname=item['member'])
        with zipfile.ZipFile(staged) as zipped:
            if zipped.testzip() is not None:
                raise RuntimeError(f'Archive CRC failed: {staged}')
            for item in members:
                if hashlib.sha256(zipped.read(item['member'])).hexdigest() != item['sha256']:
                    raise RuntimeError(f'Archive member hash failed: {item["path"]}')
        staged.replace(OUT / archive_name)
    for item in candidates:
        if item['action'] != 'gzip_fixture':
            continue
        staged = OUT / (item['fixture'] + '.tmp')
        with (APP / item['path']).open('rb') as source, gzip.open(staged, 'wb', compresslevel=9) as dest:
            for block in iter(lambda: source.read(1024 * 1024), b''):
                dest.write(block)
        with gzip.open(staged, 'rb') as restored:
            if hashlib.sha256(restored.read()).hexdigest() != item['sha256']:
                raise RuntimeError(f'Compressed fixture hash failed: {item["path"]}')
        staged.replace(OUT / item['fixture'])
    for item in candidates:
        (APP / item['path']).unlink()
    removed = sum(item['bytes'] for item in candidates)
    retained = sum((OUT / item['fixture']).stat().st_size if item['action'] == 'gzip_fixture'
                   else 0 for item in candidates) + sum((OUT / name).stat().st_size
                   for name in {item['archive'] for item in candidates if item['action'] == 'archive_zip'})
    result = {'removed_files': len(candidates), 'removed_bytes': removed,
              'retained_archive_and_fixture_bytes': retained, 'net_saved_bytes': removed - retained}
    (OUT / 'live_cleanup_result.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result))


if __name__ == '__main__':
    apply() if sys.argv[1:] == ['--apply'] else plan()
