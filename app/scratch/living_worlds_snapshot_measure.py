"""Measure retained World session JSON without modifying the fixture."""
import json
import gzip
import sys
from pathlib import Path


def size(value):
    return len(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


for name in sys.argv[1:]:
    path = Path(name)
    data = json.loads(gzip.open(path, 'rt', encoding='utf-8').read()
                      if path.suffix == '.gz' else path.read_text(encoding='utf-8'))
    history = data.get('history') or []
    snapshots = [(entry.get('turnSnapshot'), entry.get('versionSnapshots'), entry.get('postSnapshot'))
                 for entry in history if entry.get('role') == 'dm']
    turn_bytes = sum(size(before) for before, _, _ in snapshots if before)
    after_bytes = sum(size(after) for _, versions, post in snapshots
                      for after in ((versions or []) + ([post] if post else [])) if after)
    without_snapshots = json.loads(json.dumps(data))
    for entry in without_snapshots.get('history') or []:
        for field in ('turnSnapshot', 'versionSnapshots', 'postSnapshot'):
            entry.pop(field, None)
    print(json.dumps({
        'file': str(path), 'turns': len(snapshots), 'history_entries': len(history),
        'formatted_file_bytes': path.stat().st_size, 'serialized_bytes': size(data),
        'current_without_technical_snapshots_bytes': size(without_snapshots),
        'before_snapshot_count': sum(bool(before) for before, _, _ in snapshots),
        'after_snapshot_count': sum(len(versions or []) + bool(post) for _, versions, post in snapshots),
        'before_snapshot_bytes': turn_bytes, 'after_snapshot_bytes': after_bytes,
        'entity_states_bytes': size(data.get('entityStates')),
        'receipts_bytes': size(data.get('worldTurnReceipts')),
        'history_without_snapshots_bytes': size(without_snapshots.get('history')),
    }, ensure_ascii=False))
