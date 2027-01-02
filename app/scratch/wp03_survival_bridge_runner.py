"""Run the Phase 3.4 browser survival audit with a private local bridge.

Arguments after this script are passed to phase34_survival_browser.test.js.
Only this process's bridge and configuration directory are cleaned up.
"""
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request


ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRATCH = ROOT / "scratch"


def run():
    with socket.socket() as probe:
        probe.settimeout(1)
        if probe.connect_ex(("127.0.0.1", 43127)) == 0:
            raise RuntimeError("Port 43127 is already occupied; no bridge was started")
    home = pathlib.Path(tempfile.mkdtemp(prefix="wp03-survival-", dir=SCRATCH))
    bridge = None
    test = None
    try:
        env = os.environ.copy()
        env.update(HORDE_CONFIG_DIR=str(home), HORDE_SERVER_PORT="43127",
                   HORDE_SERVER_LISTEN_HOST="127.0.0.1",
                   HORDE_KOKORO_TTS_DISABLED="1", ELEVENLABS_API_KEY="")
        with (home / "bridge.log").open("w", encoding="utf-8") as log:
            bridge = subprocess.Popen([sys.executable, "horde_mcp_bridge.py"], cwd=ROOT,
                                      env=env, stdout=log, stderr=subprocess.STDOUT,
                                      creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if bridge.poll() is not None:
                    raise RuntimeError("Bridge exited: " +
                                       (home / "bridge.log").read_text(encoding="utf-8", errors="replace")[-1000:])
                try:
                    with urllib.request.urlopen("http://127.0.0.1:43127/", timeout=2) as response:
                        if response.status == 200:
                            break
                except Exception:
                    time.sleep(.4)
            else:
                raise RuntimeError("Isolated bridge did not start")
            print("Isolated survival bridge ready on 43127", flush=True)
            test = subprocess.Popen(["node", "worlds/tests/phase34_survival_browser.test.js",
                                     *sys.argv[1:]], cwd=ROOT, env=env, stdout=subprocess.PIPE,
                                    stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                                    errors="replace", bufsize=1,
                                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            for line in test.stdout:
                print(line, end="", flush=True)
            return test.wait(timeout=1800)
    finally:
        if test is not None and test.poll() is None:
            test.terminate()
            try:
                test.wait(timeout=10)
            except subprocess.TimeoutExpired:
                test.kill()
                test.wait(timeout=5)
        if bridge is not None and bridge.poll() is None:
            bridge.terminate()
            try:
                bridge.wait(timeout=10)
            except subprocess.TimeoutExpired:
                bridge.kill()
                bridge.wait(timeout=5)
        if home.resolve().is_relative_to(SCRATCH.resolve()):
            shutil.rmtree(home)


if __name__ == "__main__":
    sys.exit(run())
