"""Verify the new Chat modules through an isolated local Bridge."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

root = Path(__file__).resolve().parents[1]
modules = ['chat/library/library-ui.js', 'chat/personas/personas.js',
           'chat/rooms/rooms.js', 'chat/application/sessions.js',
           'chat/presets/preset-model.js']
with socket.socket() as listener:
    listener.bind(('127.0.0.1', 0))
    port = listener.getsockname()[1]

with tempfile.TemporaryDirectory(prefix='horde-phase4-route-') as config:
    env = {**os.environ, 'HORDE_CONFIG_DIR': config, 'HORDE_SERVER_PORT': str(port),
           'HORDE_SERVER_HOST': '127.0.0.1', 'HORDE_SERVER_LISTEN_HOST': '127.0.0.1'}
    with open(Path(config) / 'bridge.log', 'wb') as log:
        process = subprocess.Popen([sys.executable, '-u', 'horde_mcp_bridge.py'], cwd=root,
                                   env=env, stdout=log, stderr=subprocess.STDOUT,
                                   creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        try:
            for attempt in range(100):
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{port}/{modules[0]}', timeout=2):
                        break
                except OSError:
                    if process.poll() is not None:
                        raise RuntimeError('Bridge exited during startup')
                    time.sleep(0.1)
            else:
                raise TimeoutError('Bridge route did not become available')
            for module in modules:
                with urllib.request.urlopen(f'http://127.0.0.1:{port}/{module}', timeout=2) as response:
                    assert response.status == 200
                    assert 'javascript' in response.headers['Content-Type']
                    assert response.read() == (root / module).read_bytes()
            print('PASS Phase 4 Chat module Bridge routes and MIME types')
        finally:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill(); process.wait(timeout=5)
