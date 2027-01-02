"""Offline checks for portable reproducibility and exclusion of local state."""
import importlib.util
import os
from pathlib import Path
import stat
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from contextlib import contextmanager
from unittest import mock

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/portable-package.py'
SPEC = importlib.util.spec_from_file_location('portable_package', SCRIPT)
package = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(package)


@contextmanager
def symlink_fixture(link, target):
    try:
        link.symlink_to(target)
    except OSError as error:
        if getattr(error, 'winerror', None) != 1314:
            raise
        # Windows without SeCreateSymbolicLinkPrivilege: exercise the same
        # rejection branch without requiring a privileged filesystem change.
        link.write_text('fixture')
        original = Path.is_symlink
        with mock.patch.object(Path, 'is_symlink',
                               lambda path: path == link or original(path)):
            yield
    else:
        yield


class PortableReleaseAudit(unittest.TestCase):
    def test_runtime_staging_excludes_private_state_and_keeps_public_env_template(self):
        with tempfile.TemporaryDirectory() as directory:
            source, target = Path(directory) / 'source', Path(directory) / 'staged'
            source.mkdir()
            for name in ('public.js', '.env.example', '.env', '.env.local', 'mcp-auth.json',
                         'always-on-queue.json', 'life.sqlite', 'life.sqlite-wal', '.DS_Store'):
                (source / name).write_text('fixture')
            for name in ('node_modules', '.wrangler', '__pycache__', '.git'):
                folder = source / name; folder.mkdir(); (folder / 'private.json').write_text('fixture')
            package.stage_tree(source, target)
            self.assertEqual({path.name for path in target.iterdir()}, {'public.js', '.env.example'})

    def test_runtime_staging_rejects_links_outside_the_source_tree(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); source = root / 'source'; source.mkdir()
            (root / 'private.txt').write_text('fixture')
            with symlink_fixture(source / 'linked.js', root / 'private.txt'):
                with self.assertRaisesRegex(ValueError, 'symlinks'):
                    package.stage_tree(source, root / 'staged')
            self.assertFalse((root / 'staged').exists())

    def test_zip_is_reproducible_across_mtimes_and_preserves_launcher_modes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); staging = root / 'staging'; app = staging / 'Horde Studio/app'; app.mkdir(parents=True)
            (app / 'script.js').write_text('console.log("旅行 🐉");', encoding='utf-8')
            launcher = app.parent / 'Start Horde Studio.command'; launcher.write_text('#!/bin/sh\nexit 0\n')
            runtime = app / 'runtime/linux-x86_64/node'; runtime.parent.mkdir(parents=True); runtime.write_bytes(b'node fixture')
            first, second = root / 'first.zip', root / 'second.zip'
            package.write_archive(staging, first, epoch=315532800)
            for path in (launcher, runtime, app / 'script.js'):
                os.utime(path, (1800000000, 1800000000)); path.chmod(0o600)
            package.write_archive(staging, second, epoch=315532800)
            self.assertEqual(first.read_bytes(), second.read_bytes())
            with zipfile.ZipFile(first) as archive:
                self.assertIsNone(archive.testzip())
                for name in ('Horde Studio/Start Horde Studio.command', 'Horde Studio/app/runtime/linux-x86_64/node'):
                    self.assertEqual(stat.S_IMODE(archive.getinfo(name).external_attr >> 16), 0o755)
                self.assertEqual(stat.S_IMODE(archive.getinfo('Horde Studio/app/script.js').external_attr >> 16), 0o644)

    def test_builder_verification_does_not_generate_staged_bytecode(self):
        builder = SCRIPT.with_name('build-portable.sh')
        with tempfile.TemporaryDirectory() as directory:
            project = Path(directory)
            root = project / 'app'
            scripts = root / 'scripts'
            scripts.mkdir(parents=True)
            shutil.copyfile(builder, scripts / builder.name)
            shutil.copyfile(SCRIPT, scripts / SCRIPT.name)
            # Exercise the actual shell builder with small runtime fixtures;
            # verifier imports deliberately reproduce Python's cache writes.
            files = builder.read_text().split('for file in ', 1)[1].split('\ndo\n', 1)[0]
            for name in shlex.split(files.replace(chr(92) + chr(10), ' ')):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('fixture')
            for tree in package.TREES:
                (root / tree).mkdir(parents=True, exist_ok=True)
            (root / 'virtual_humans/probe.py').write_text('VALUE = 42\n')
            (scripts / 'stage-node-runtimes.py').write_text('pass\n')
            verifier = """import importlib.util, pathlib, sys
p = pathlib.Path(sys.argv[1]) / 'virtual_humans/probe.py'
spec = importlib.util.spec_from_file_location('probe', p)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
assert m.VALUE == 42
"""
            for name in ('verify-portable-vh2.py', 'verify-portable-humans.py'):
                (scripts / name).write_text(verifier)
            (scripts / 'verify-portable-package.py').write_text('pass\n')
            for name in ('docs/multiplayer.md', 'docs/version.json', 'docs/vh2/START-HERE.md',
                         'scripts/portable/START HERE.txt'):
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('fixture')
            for name in ('Start Horde Studio.command', 'Start Horde Studio.bat',
                         'start-horde-studio.sh'):
                (project / name).write_text('fixture')
            subprocess.run(['git', 'init', '-b', 'main', str(project)], check=True,
                           capture_output=True)
            subprocess.run(['git', '-C', str(project), 'add', '--', 'app'], check=True,
                           capture_output=True)
            commit_env = {**os.environ, 'GIT_AUTHOR_NAME': 'Test',
                          'GIT_AUTHOR_EMAIL': 'test@example.invalid',
                          'GIT_COMMITTER_NAME': 'Test',
                          'GIT_COMMITTER_EMAIL': 'test@example.invalid'}
            subprocess.run(['git', '-C', str(project), 'commit', '-m', 'fixture'],
                           env=commit_env, check=True, capture_output=True)
            env = dict(os.environ)
            env['PATH'] = str(Path(sys.executable).parent) + os.pathsep + env.get('PATH', '')
            env.pop('PYTHONDONTWRITEBYTECODE', None)
            env.pop('PYTHONPYCACHEPREFIX', None)
            shell = shutil.which('sh')
            if not shell and shutil.which('git'):
                git_root = Path(shutil.which('git')).parent.parent
                candidate = git_root / 'usr/bin/sh.exe'
                if candidate.is_file(): shell = str(candidate)
            if not shell:
                self.fail('A POSIX shell is required to exercise the portable builder')
            env['PATH'] = str(Path(shell).parent) + os.pathsep + env['PATH']
            result = subprocess.run([shell, str(scripts / builder.name), 'fixture'],
                                    env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            with zipfile.ZipFile(project / 'dist/Horde-Studio-vfixture-portable.zip') as archive:
                self.assertIn('Horde Studio/app/virtual_humans/probe.py', archive.namelist())
                self.assertFalse(any('__pycache__' in name or name.endswith('.pyc')
                                     for name in archive.namelist()))

    def test_archive_refuses_private_files_links_and_overwrite(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); staging = root / 'staging'; app = staging / 'Horde Studio/app'; app.mkdir(parents=True)
            output = root / 'package.zip'; secret = app / '.env'; secret.write_text('fixture')
            with self.assertRaisesRegex(ValueError, 'Non-public'):
                package.write_archive(staging, output)
            self.assertFalse(output.exists()); secret.unlink()
            (app / 'code.js').write_text('fixture')
            link = app / 'linked.js'
            with symlink_fixture(link, app / 'code.js'):
                with self.assertRaisesRegex(ValueError, 'Non-public'):
                    package.write_archive(staging, output)
            link.unlink(); package.write_archive(staging, output)
            before = output.read_bytes()
            with self.assertRaises(FileExistsError): package.write_archive(staging, output)
            self.assertEqual(before, output.read_bytes())
            self.assertEqual(list(root.glob('.horde-package-*.zip')), [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
