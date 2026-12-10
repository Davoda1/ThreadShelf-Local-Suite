"""Run extracted Reader and Alternative adapters against both pinned 1.5.0 servers."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

PATCH = Path(__file__).resolve().parents[1]
SERVERS = [
    ("threadshelf", "ChrystianSchutz/ThreadShelf", "33b824901c19cc18628f525e656f86ef7fad61a0"),
    ("threadshelf-enhanced", "Davoda1/ThreadShelf-Enhanced", "fdd3f9b1a6ee902e7d218981a2ef405ea5f21875"),
]


def run(args, *, capture=False, env=None):
    result = subprocess.run(args, text=True, stdout=subprocess.PIPE if capture else None, env=env)
    if result.returncode and result.stdout:
        print(result.stdout, file=sys.stderr, flush=True)
    result.check_returncode()
    return result.stdout


def qualify(reader, alternative, report):
    env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1", "RAYON_NUM_THREADS": "2", "TOKIO_WORKER_THREADS": "2"}
    adapters = {
        "reader": hashlib.sha256((reader / "src/core/server.mjs").read_bytes()).hexdigest(),
        "alternative": hashlib.sha256((alternative / "core/server.cjs").read_bytes()).hexdigest(),
    }
    for app in [reader, alternative]:
        if json.loads((app / "package.json").read_text())["version"] != "1.5.0":
            raise ValueError(f"Expected extracted 1.5.0 application at {app}")
    receipts = []
    with tempfile.TemporaryDirectory(prefix="threadshelf-package-servers-") as directory:
        root = Path(directory)
        cache = root / "models"
        run(["python3", PATCH / "tests/prepare-model.py", cache], env=env)
        for name, repo, commit in SERVERS:
            checkout = root / name
            run(["git", "init", "-q", checkout])
            run(["git", "-C", checkout, "fetch", "-q", "--depth=1", f"https://github.com/{repo}.git", commit])
            run(["git", "-C", checkout, "checkout", "-q", "--detach", "FETCH_HEAD"])
            if run(["git", "-C", checkout, "rev-parse", "HEAD"], capture=True).strip() != commit:
                raise ValueError("Unexpected server commit")
            run(["node", PATCH / "stage-runtime.mjs", checkout], env=env)
            if name == "threadshelf":
                run(["node", PATCH / "manage.mjs", "install", checkout], env=env)
            log = run(["node", PATCH / "tests/full-server.mjs", checkout, "--model-cache", cache,
                       "--reader-app", reader, "--alternative-app", alternative], capture=True, env=env)
            print(log, flush=True)
            result = json.loads(next(line.removeprefix("# VALIDATION_SUMMARY ") for line in log.splitlines()
                                     if line.startswith("# VALIDATION_SUMMARY ")))
            if not (result["passed"] is True and result["stock"] is False and result["checks"] == 19
                    and result["passages"] == 210 and result["dimensions"] == 384
                    and result["upstreamVersion"] == "1.5.0" and result["serverPackage"] == name
                    and result["suite"]["artifact"] == "extracted package adapters"
                    and all(result["suite"][app]["sha256"] == digest for app, digest in adapters.items())):
                raise ValueError(f"Unexpected qualification result for {name}")
            receipts.append({"package": name, "version": result["upstreamVersion"], "commit": commit,
                             "checks": result["checks"], "adapters": result["suite"]["artifact"]})
            if name == "threadshelf":
                run(["node", PATCH / "manage.mjs", "uninstall", checkout], env=env)
                run(["git", "-C", checkout, "diff", "--exit-code"])
    report.write_text(json.dumps({"passed": True, "adapterSha256": adapters, "servers": receipts}, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reader", type=Path)
    parser.add_argument("alternative", type=Path)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    qualify(args.reader.resolve(), args.alternative.resolve(), args.report)
