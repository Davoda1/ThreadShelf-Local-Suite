"""Exercise the CI chroot's output boundary without provisioning a second OS."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / 'qualify-devuan.sh'
# Stub provisioning and exercise only. Directory creation, permissions, the final
# install, the cleanup trap and the runner's output folder remain real.
PROVISION = '''
curl() { echo key; }
gpg() {
  if [[ " $* " == *" --show-keys "* ]]; then
    echo 'pub:::::::::'; echo 'fpr:::::::::9F8D6C74DE661075FD171BE3B3982868D104092C'
  else cat; fi
}
mmdebstrap() {
  local arg packages=""
  [[ " $* " == *" --variant=apt "* ]] || return 92
  for arg in "$@"; do
    if [[ $arg == --include=* ]]; then packages=,${arg#--include=},; fi
  done
  for arg in openrc sysvinit-core passwd; do [[ $packages == *",$arg,"* ]] || return 93; done
  [[ $packages != *,sysv-rc,* ]] || return 94
  mkdir -p "$root/etc/apt/trusted.gpg.d" "$root/usr/local/bin"
}
mount() { [[ " $* " != *" $root/outputs "* ]]; }
mountpoint() { return 1; }
chown() { echo 'unexpected host ownership change' >&2; return 90; }
chroot() {
  case "$2" in
    useradd|install|/bin/sh) return 0 ;;
    runuser)
      case "$GATE" in
        success) echo '{"lane":"devuan-deb"}' > "$root/outputs/devuan-deb.json" ;;
        linked) ln -s /bin/true "$root/outputs/devuan-deb.json" ;;
        failure) return 7 ;;
      esac ;;
    *) return 91 ;;
  esac
}
source "$@"
'''


@unittest.skipUnless(sys.platform == 'linux' and shutil.which('bash'), 'Linux shell tools required')
class DevuanReceipt(unittest.TestCase):
    def test_only_successful_regular_receipt_leaves_chroot(self):
        for gate in ('success', 'failure', 'linked'):
            with self.subTest(gate=gate), tempfile.TemporaryDirectory() as name:
                root = Path(name)
                checkout, inputs, output = (root / n for n in ('checkout', 'input', 'output'))
                for directory in (checkout, inputs, output):
                    directory.mkdir()
                owner = (output.stat().st_uid, output.stat().st_gid)
                command = ['bash', '-c', PROVISION, 'fixture', str(SCRIPT), str(checkout), str(inputs),
                           str(output), '/bin/true', '1.5.0', 'a' * 40]
                result = subprocess.run(command, env={**os.environ, 'GATE': gate, 'TMPDIR': str(root)},
                                        capture_output=True, text=True, timeout=10)
                self.assertEqual((output.stat().st_uid, output.stat().st_gid), owner)
                self.assertTrue(all(path in (checkout, inputs, output) for path in root.iterdir()))
                if gate == 'success':
                    self.assertEqual(result.returncode, 0, result.stderr)
                    receipt = output / 'devuan-deb.json'
                    self.assertEqual(receipt.read_text(), '{"lane":"devuan-deb"}\n')
                    self.assertEqual((receipt.stat().st_uid, receipt.stat().st_gid), owner)
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(list(output.iterdir()), [])
