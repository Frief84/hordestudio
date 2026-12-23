"""Serve the shared utility through an isolated local Bridge process."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

root = Path(__file__).resolve().parents[1]
source = root / 'infrastructure/utilities/value-shapes.js'
with socket.socket() as listener:
    listener.bind(('127.0.0.1', 0))
    port = listener.getsockname()[1]

with tempfile.TemporaryDirectory(prefix='horde-phase3-route-') as config:
    env = {**os.environ, 'HORDE_CONFIG_DIR': config, 'HORDE_SERVER_PORT': str(port),
           'HORDE_SERVER_HOST': '127.0.0.1', 'HORDE_SERVER_LISTEN_HOST': '127.0.0.1'}
    with open(Path(config) / 'bridge.log', 'wb') as log:
        process = subprocess.Popen([sys.executable, '-u', 'horde_mcp_bridge.py'], cwd=root,
                                   env=env, stdout=log, stderr=subprocess.STDOUT,
                                   creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        try:
            address = f'http://127.0.0.1:{port}/infrastructure/utilities/value-shapes.js'
            for attempt in range(100):
                try:
                    with urllib.request.urlopen(address, timeout=2) as response:
                        assert response.status == 200
                        assert 'javascript' in response.headers['Content-Type']
                        assert response.read() == source.read_bytes()
                    print('PASS value_shapes_route_audit')
                    break
                except OSError:
                    if process.poll() is not None:
                        raise RuntimeError('Bridge exited during startup')
                    time.sleep(0.1)
            else:
                raise TimeoutError('Bridge route did not become available')
        finally:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill(); process.wait(timeout=5)
